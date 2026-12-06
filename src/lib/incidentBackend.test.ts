import {afterEach,describe,expect,it,vi} from 'vitest';
import {incidentRpc,submitLiveIncident,uploadIncidentFile,validateLiveIncident,type IncidentDraft} from './incidentBackend';
import type {AuthSession} from './supabaseAuth';
const session:AuthSession={access_token:'test-jwt',refresh_token:'test-refresh',expires_at:Date.now()/1000+3600,user:{id:'user',email:'test@example.test'}};
const draft:IncidentDraft={title:'Flooded street',description:'Rising water has blocked access to homes.',category:'flood',severity:'high',location:'Test road',reported_at:'2026-01-01T12:00',latitude:'12',longitude:'77',people_affected:'2',assistance:'Evacuation',name:'Reporter',phone:'1234567890',email:''};
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
function configured(){vi.stubEnv('VITE_SUPABASE_URL','https://test.supabase.co');vi.stubEnv('VITE_SUPABASE_ANON_KEY','test-public-key');}
describe('live incident service',()=>{
 it('validates required fields, coordinates, quantities and date',()=>{
  expect(validateLiveIncident(draft)).toEqual({});
  for(const [field,value] of Object.entries({title:'',description:'short',category:'bad',severity:'',location:'',reported_at:'bad',latitude:'91',longitude:'181',people_affected:'-1'})) expect(validateLiveIncident({...draft,[field]:value})).toHaveProperty(field);
  expect(validateLiveIncident({...draft,longitude:''})).toHaveProperty('longitude');
  expect(validateLiveIncident({...draft,phone:'.......'})).toHaveProperty('phone');
 });
 it('refuses missing configuration and expired sessions without network',async()=>{
  vi.stubEnv('VITE_SUPABASE_URL','');const fetch=vi.fn();vi.stubGlobal('fetch',fetch);
  await expect(incidentRpc(session,'my_incidents',{})).rejects.toThrow(/not configured/);
  configured();await expect(incidentRpc({...session,expires_at:0},'my_incidents',{})).rejects.toThrow(/expired/);expect(fetch).not.toHaveBeenCalled();
 });
 it('persists typed data through the existing JWT and stable submission ID',async()=>{
  configured();const fetch=vi.fn().mockResolvedValue(new Response(JSON.stringify({id:'incident',reference_number:'INC-123'})));vi.stubGlobal('fetch',fetch);
  expect(await submitLiveIncident(session,'community','stable-id',draft,[])).toEqual({id:'incident',reference_number:'INC-123'});
  const [url,request]=fetch.mock.calls[0];expect(url).toContain('/rest/v1/rpc/submit_incident');expect(request.headers.Authorization).toBe('Bearer test-jwt');
  expect(JSON.parse(request.body)).toMatchObject({p_id:'stable-id',p_community:'community',p_report:{latitude:12,longitude:77,people_affected:2}});
 });
 it.each([['42501',403,/not authorized/],['40001',409,/record changed/i],['22023',400,/invalid/]])('sanitizes %s errors',async(code,status,message)=>{
  configured();vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify({code,message:'private database content'}),{status:Number(status)})));
  await expect(incidentRpc(session,'manage_response',{})).rejects.toThrow(message as RegExp);
 });
 it('rejects unsupported attachments before uploading',async()=>{
  const fetch=vi.fn();vi.stubGlobal('fetch',fetch);await expect(uploadIncidentFile(session,'id',new File(['x'],'x.html',{type:'text/html'}),0)).rejects.toThrow(/JPEG/);expect(fetch).not.toHaveBeenCalled();
 });
});
