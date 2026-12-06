import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
import {LiveIncidentForm} from './LiveIncidentForm';
const submit=vi.hoisted(()=>vi.fn());
vi.mock('@/layout/AuthContext',()=>({useAuth:()=>({session:{user:{id:'reporter'}},membership:{community_id:'community'}})}));
vi.mock('@/lib/incidentBackend',async original=>({...await original<typeof import('@/lib/incidentBackend')>(),submitLiveIncident:submit}));
beforeEach(()=>{submit.mockReset();});
it('shows validation and does not send incomplete reports',()=>{
 render(<LiveIncidentForm onSubmitted={()=>{}}/>);fireEvent.click(screen.getByRole('button',{name:'Submit incident'}));
 expect(screen.getByText(/Enter a title/)).toBeInTheDocument();expect(submit).not.toHaveBeenCalled();
});
it('blocks duplicate submissions and reports success only after persistence resolves',async()=>{
 let done!:(value:unknown)=>void;submit.mockImplementation(()=>new Promise(resolve=>{done=resolve;}));const saved=vi.fn();
 render(<LiveIncidentForm onSubmitted={saved}/>);
 fireEvent.change(screen.getByLabelText(/Incident title/),{target:{value:'Road flood'}});
 fireEvent.change(screen.getByLabelText(/Category/),{target:{value:'flood'}});fireEvent.change(screen.getByLabelText(/Severity/),{target:{value:'high'}});
 fireEvent.change(screen.getByLabelText(/Location \/ address/),{target:{value:'Test road'}});
 fireEvent.change(screen.getByLabelText(/Detailed description/),{target:{value:'Water blocking access to multiple houses.'}});
 const button=screen.getByRole('button',{name:'Submit incident'});fireEvent.click(button);fireEvent.click(button);
 expect(submit).toHaveBeenCalledTimes(1);expect(saved).not.toHaveBeenCalled();expect(screen.getByRole('button',{name:'Saving report…'})).toBeDisabled();
 done({id:'id',reference_number:'INC-reference'});await waitFor(()=>expect(saved).toHaveBeenCalledWith('id','INC-reference'));
});
