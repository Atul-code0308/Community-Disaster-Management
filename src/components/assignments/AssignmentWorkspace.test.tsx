import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
import {MemoryRouter} from 'react-router-dom';
import AssignmentWorkspace,{AssignmentCard} from './AssignmentWorkspace';
import type {Assignment} from '@/lib/assignmentsBackend';
const authState=vi.hoisted(()=>({role:'team_member',membership:{community_id:'comm-1',organization_id:'org-1'},session:{user:{id:'member'},access_token:'jwt-1',expires_at:Math.floor(Date.now()/1000)+3600}}));
const update=vi.hoisted(()=>vi.fn());
vi.mock('@/layout/AuthContext',()=>({useAuth:()=>authState}));
vi.mock('@/lib/assignmentsBackend',async original=>({...await original<typeof import('@/lib/assignmentsBackend')>(),updateAssignment:update}));
beforeEach(()=>{update.mockReset();authState.role='team_member';vi.unstubAllEnvs();vi.unstubAllGlobals();});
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

it('offers assignments only to eligible approved teams and volunteers and surfaces backend rejections',async()=>{
 authState.role='coordinator';
 vi.stubEnv('VITE_SUPABASE_URL','https://test.supabase.co');
 vi.stubEnv('VITE_SUPABASE_ANON_KEY','public-test-key');
 const fetchMock=vi.fn(async (input:RequestInfo|URL)=>{
  const url=String(input);
  if(url.includes('/rpc/list_assignments')) return new Response(JSON.stringify({records:[],total:0,completed_count:0}),{status:200});
  if(url.includes('/rpc/responder_roster')) return new Response(JSON.stringify({
   teams:[
    {id:'team-ok',name:'Approved Squad',skills:['swiftwater'],service_area:'North',availability:'available',verification_status:'approved',active_tasks:0,eligible:true,can_edit:false,members:[]},
    {id:'team-pending',name:'Pending Squad',skills:['medical'],service_area:'South',availability:'available',verification_status:'pending',active_tasks:0,eligible:false,can_edit:false,members:[]},
   ],
   volunteers:[
    {id:'vol-ok',name:'Approved Vol',skills:['first_aid'],service_area:'North',availability:'available',verification_status:'approved',active_tasks:0,eligible:true,can_edit:false},
    {id:'vol-susp',name:'Suspended Vol',skills:['first_aid'],service_area:'North',availability:'available',verification_status:'suspended',active_tasks:0,eligible:false,can_edit:false},
   ],
  }),{status:200});
  if(url.includes('/rpc/list_response_matrix')) return new Response(JSON.stringify({records:[{id:'inc-1',kind:'incident',reference:'INC-101',title:'Bridge Flood',status:'confirmed'}],total:1}),{status:200});
  if(url.includes('/rpc/create_assignment')) return new Response(JSON.stringify({code:'22023'}),{status:400});
  return new Response('{}',{status:200});
 });
 vi.stubGlobal('fetch',fetchMock);
 render(<MemoryRouter><AssignmentWorkspace/></MemoryRouter>);
 const responderSelect=await screen.findByLabelText('Eligible team or volunteer') as HTMLSelectElement;
 const optionLabels=[...responderSelect.options].map(o=>o.text);
 expect(optionLabels).toContain('Rescue team: Approved Squad');
 expect(optionLabels).toContain('Volunteer: Approved Vol');
 expect(optionLabels.some(l=>l.includes('Pending Squad')||l.includes('Suspended Vol'))).toBe(false);

 await waitFor(()=>expect(screen.getByRole('option',{name:/INC-101/})).toBeInTheDocument(),{timeout:3000});
 fireEvent.change(screen.getByLabelText('Linked incident or help request'),{target:{value:'incident:inc-1'}});
 fireEvent.change(responderSelect,{target:{value:'team:team-ok'}});
 fireEvent.change(screen.getByLabelText('Assignment instructions'),{target:{value:'Assess flood line and report safely.'}});
 fireEvent.click(screen.getByRole('button',{name:'Offer assignment'}));
 expect(await screen.findByRole('alert')).toHaveTextContent(/values or workflow transition are invalid/i);
});
