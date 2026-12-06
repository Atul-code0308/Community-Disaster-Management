import {act,render,screen,waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {useLogisticsQuery} from './useLogisticsQuery';
import {invalidateOperationalQueries} from '@/lib/operationalUpdates';
const rpc=vi.hoisted(()=>vi.fn());
vi.mock('@/lib/incidentBackend',()=>({incidentRpc:rpc}));
vi.mock('@/layout/AuthContext',()=>({useAuth:()=>({session:{user:{id:'user'},access_token:'token'}})}));
function View(){const query=useLogisticsQuery<{version:number}>('list_resources',{p_community:'community'});return <p>{query.data?.version??'Loading'}</p>;}
afterEach(()=>{vi.clearAllMocks();});
it('refreshes authorized mounted queries on a shared signal and aborts on cleanup',async()=>{
 let version=0;rpc.mockImplementation(async()=>({version:++version}));const view=render(<View/>);
 await screen.findByText('1');act(()=>{invalidateOperationalQueries();invalidateOperationalQueries();});
 await screen.findByText('2');expect(rpc).toHaveBeenCalledTimes(2);const signal=rpc.mock.calls[1][3] as AbortSignal;
 view.unmount();expect(signal.aborted).toBe(true);act(()=>invalidateOperationalQueries());
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(2));
});
