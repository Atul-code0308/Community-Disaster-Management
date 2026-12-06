import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
import {AssignmentCard} from './AssignmentWorkspace';
import type {Assignment} from '@/lib/assignmentsBackend';
const update=vi.hoisted(()=>vi.fn());
vi.mock('@/layout/AuthContext',()=>({useAuth:()=>({session:{user:{id:'member'}}})}));
vi.mock('@/lib/assignmentsBackend',async original=>({...await original<typeof import('@/lib/assignmentsBackend')>(),updateAssignment:update}));
beforeEach(()=>{update.mockReset();});
const task:Assignment={id:'id',incident_id:'incident',help_request_id:null,team_id:'team',volunteer_id:null,reference:'INC-TEST',title:'Flood assessment',location:'Test street',latitude:12,longitude:77,priority:'high',instructions:'Assess road access and report findings.',team_name:'Verified rescue team',volunteer_name:null,status:'offered',version:1,updated_at:'2026-11-10T10:00:00Z',completion_note:'',history:[]};
it('shows a complete assignment card and disables controls during acceptance',async()=>{
 let finish!:(value:unknown)=>void;update.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));const saved=vi.fn();render(<AssignmentCard task={task} coordinator={false} onSaved={saved}/>);
 expect(screen.getByText('INC-TEST')).toBeInTheDocument();expect(screen.getByText(/Test street/)).toBeInTheDocument();expect(screen.getByText(/Verified rescue team/)).toBeInTheDocument();expect(screen.getByRole('progressbar')).toHaveAttribute('value','0');
 const accept=screen.getByRole('button',{name:'Accept assignment'});fireEvent.click(accept);fireEvent.click(accept);expect(update).toHaveBeenCalledTimes(1);expect(saved).not.toHaveBeenCalled();
 finish({});await waitFor(()=>expect(saved).toHaveBeenCalledOnce());
});
it('shows conflict errors without claiming success',async()=>{
 update.mockRejectedValue(new Error('This record changed. Refresh.'));const saved=vi.fn();render(<AssignmentCard task={{...task,status:'accepted'}} coordinator={false} onSaved={saved}/>);
 fireEvent.click(screen.getByRole('button',{name:'Start task'}));expect(await screen.findByRole('alert')).toHaveTextContent('record changed');expect(saved).not.toHaveBeenCalled();
});
it('shows terminal history without accept or progress controls',()=>{
 render(<AssignmentCard task={{...task,status:'completed',completion_note:'Area assessed.'}} coordinator={false} onSaved={()=>{}}/>);
 expect(screen.queryByRole('button',{name:'Accept assignment'})).not.toBeInTheDocument();expect(screen.getByText(/Area assessed/)).toBeInTheDocument();expect(screen.getByRole('progressbar')).toHaveAttribute('value','3');
});

it('requires a reason and confirmation before a terminal update',async()=>{
 update.mockResolvedValue({});render(<AssignmentCard task={task} coordinator={false} onSaved={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:'Decline assignment'}));expect(update).not.toHaveBeenCalled();expect(screen.getByRole('alert')).toHaveTextContent('reason');
 fireEvent.change(screen.getByLabelText('Outcome / reason / progress note'),{target:{value:'Unable to reach area'}});fireEvent.click(screen.getByRole('button',{name:'Decline assignment'}));expect(update).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Keep editing'}));expect(update).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'Decline assignment'}));fireEvent.click(screen.getByRole('button',{name:'Confirm update'}));await waitFor(()=>expect(update).toHaveBeenCalledOnce());
});
