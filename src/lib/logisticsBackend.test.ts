import {afterEach,describe,expect,it,vi} from 'vitest';
import {fulfilAllocation,saveResource,saveShelter,stockTone,validateResource,validateShelter,type Allocation,type InventoryRecord,type ResourceDraft,type ShelterDraft,type ShelterRecord} from './logisticsBackend';
import type {AuthSession} from './supabaseAuth';
const session:AuthSession={access_token:'qa-jwt',refresh_token:'qa-refresh',expires_at:Date.now()/1000+3600,user:{id:'provider',email:'qa@example.test'}};
const resource:ResourceDraft={name:'Water',category:'water',provider_id:'provider',total_quantity:'20',unit:'bottles',location:'Depot',expires_on:'2080-01-01',availability:'available',low_stock_threshold:'5'};
const shelter:ShelterDraft={name:'Shelter',address:'Test road',capacity:'20',occupancy:'10',status:'open',latitude:'12',longitude:'77',contact_person:'Manager',contact_phone:'1234567890',facilities:'Water, Medical room',accessibility:'Step free'};
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
function configure(){vi.stubEnv('VITE_SUPABASE_URL','https://test.supabase.co');vi.stubEnv('VITE_SUPABASE_ANON_KEY','test-public-key');}
describe('inventory and shelter validation/services',()=>{
 it('validates inventory quantities, required fields and category',()=>{expect(validateResource(resource)).toEqual({});for(const [key,value]of Object.entries({name:'',total_quantity:'-1',low_stock_threshold:'1.2',category:'invalid',unit:''}))expect(validateResource({...resource,[key]:value})).toHaveProperty(key);});
 it('distinguishes expired, unavailable and low stock without guessing counts',()=>{const r={expired:false,remaining_quantity:10,availability:'available',low_stock:false,expiring:false} as InventoryRecord;expect(stockTone(r)).toBe('safe');expect(stockTone({...r,expired:true})).toBe('critical');expect(stockTone({...r,low_stock:true})).toBe('warning');expect(stockTone({...r,availability:'unavailable'})).toBe('inactive');});
 it.each(['3','11','-1','4.5'])('rejects invalid cumulative fulfilment %s',value=>{expect(()=>fulfilAllocation(session,{quantity:10,fulfilled_quantity:4} as Allocation,value)).toThrow(/cumulative/);});
 it('requires capacity bounds, manager approval and coordinate pairs',()=>{expect(validateShelter(shelter,20,false)).toEqual({});expect(validateShelter({...shelter,capacity:'30'},20,false)).toHaveProperty('capacity');expect(validateShelter({...shelter,occupancy:'21'},20,true)).toHaveProperty('occupancy');expect(validateShelter({...shelter,longitude:''},20,false)).toHaveProperty('longitude');expect(validateShelter({...shelter,status:'closed'},20,false)).toHaveProperty('status');});
 it('sends safe stock and shelter RPC payloads with current versions and no user-controlled actor',async()=>{configure();const fetch=vi.fn().mockResolvedValue(new Response('{}'));vi.stubGlobal('fetch',fetch);
 await saveResource(session,'community','id','stamp',resource);expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({p_id:'id',p_expected:'stamp',p_data:{total_quantity:20,low_stock_threshold:5}});
 await saveShelter(session,{id:'shelter',updated_at:'stamp2',capacity:20} as ShelterRecord,shelter,false);expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({p_expected:'stamp2',p_data:{latitude:12,longitude:77,occupancy:10,facilities:['Water','Medical room']}});
 });
});
