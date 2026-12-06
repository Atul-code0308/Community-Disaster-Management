import {afterEach,describe,expect,it,vi} from 'vitest';
import {listAssignments,saveResponderProfile,taskActions,updateAssignment,type Assignment} from './assignmentsBackend';
import type {AuthSession} from './supabaseAuth';
const session:AuthSession={access_token:'test-token',refresh_token:'test-refresh',expires_at:Date.now()/1000+3600,user:{id:'user',email:'qa@example.test'}};
const task={id:'assignment',version:3,status:'in_progress'} as Assignment;
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
function configure(){vi.stubEnv('VITE_SUPABASE_URL','https://test.supabase.co');vi.stubEnv('VITE_SUPABASE_ANON_KEY','public-test-key');}
describe('assignment service',()=>{
 it('permits only sequential field actions',()=>{expect(taskActions.offered).toEqual(['accepted','declined']);expect(taskActions.accepted).toEqual(['in_progress']);expect(taskActions.in_progress).toEqual(['completed']);expect(taskActions.completed).toEqual([]);});
 it.each(['completed','declined','cancelled'] as const)('requires a reason for %s',status=>{expect(()=>updateAssignment(session,task,status,'')).toThrow(/reason/);});
 it('sends current version and JWT, never an actor supplied by the form',async()=>{
  configure();const fetch=vi.fn().mockResolvedValue(new Response('{}'));vi.stubGlobal('fetch',fetch);
  await updateAssignment(session,task,'completed','Task completed.');const [url,init]=fetch.mock.calls[0];expect(url).toContain('/rpc/update_assignment');expect(init.headers.Authorization).toBe('Bearer test-token');expect(JSON.parse(init.body)).toEqual({p_id:'assignment',p_version:3,p_status:'completed',p_note:'Task completed.',p_priority:null,p_instructions:null});
 });
 it('paginates scoped assignments and handles unavailable backend',async()=>{
  configure();const fetch=vi.fn().mockResolvedValue(new Response(JSON.stringify({records:[],total:0,completed_count:0})));vi.stubGlobal('fetch',fetch);
  expect((await listAssignments(session,'community',2,'history')).records).toEqual([]);expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({p_community:'community',p_page:2,p_filter:'history',p_target:null});
  fetch.mockRejectedValueOnce(new TypeError('network failed'));await expect(listAssignments(session,'community',0,'active')).rejects.toThrow(/Backend unavailable/);
 });
 it('normalizes skills and constrains the profile payload without changing identity or verification',async()=>{
  configure();const fetch=vi.fn().mockResolvedValue(new Response('null'));vi.stubGlobal('fetch',fetch);
  await saveResponderProfile(session,'community',null,' first aid, driving, ','East','available');expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({p_community:'community',p_team:null,p_skills:['first aid','driving'],p_area:'East',p_availability:'available'});
  expect(()=>saveResponderProfile(session,'community',null,'a'.repeat(101),'East','available')).toThrow(/30 skills/);
 });
});
