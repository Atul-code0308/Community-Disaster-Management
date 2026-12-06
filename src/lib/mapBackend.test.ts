import {afterEach,describe,expect,it,vi} from 'vitest';
import {saveMapLocation,type LocationTarget} from './mapBackend';
const session={access_token:'test-token',refresh_token:'refresh',expires_at:Date.now()/1000+3600,user:{id:'owner',email:'qa@example.test'}};
const target:LocationTarget={id:'record',kind:'resource',title:'Water',expected:'stamp',latitude:12,longitude:77,shared:false,radius_m:0};
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
describe('map persistence service',()=>{
 it('rejects invalid positions and radius before sending a request',()=>{expect(()=>saveMapLocation(session,target,{lat:91,lng:77},false,0)).toThrow(/valid/);expect(()=>saveMapLocation(session,target,{lat:12,lng:77},false,-1)).toThrow(/radius/);});
 it('sends the authenticated record/version and prevents public team sharing in the client',async()=>{vi.stubEnv('VITE_SUPABASE_URL','https://test.supabase.co');vi.stubEnv('VITE_SUPABASE_ANON_KEY','test-key');const fetch=vi.fn().mockResolvedValue(new Response('null'));vi.stubGlobal('fetch',fetch);await saveMapLocation(session,{...target,kind:'team'},{lat:12.1,lng:77.1},true,100);expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({p_kind:'team',p_id:'record',p_expected:'stamp',p_lat:12.1,p_lng:77.1,p_shared:false,p_radius_m:0});expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer test-token');});
});
