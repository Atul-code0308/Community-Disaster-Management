import { render, screen } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { AuthContext, AuthProvider, type AuthContextValue, type AuthStatus } from './layout/AuthContext';
import type { AuthSession, BackendRole } from './lib/supabaseAuth';

const session={access_token:'token',refresh_token:'refresh',expires_at:Date.now()/1000+3600,user:{id:'user-1',email:'person@example.test',email_confirmed_at:'2026-10-30T00:00:00Z'}};
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
function open(path:string,role:BackendRole|null,status:AuthContextValue['status']='authenticated',signOut=vi.fn(async()=>{})){
  const activeSession=status==='signed_out'?null:session;
  const value:AuthContextValue={status,session:activeSession,role,membership:role?{role,verified_at:'2026-10-30T00:00:00Z',account_status:'active',organization_id:'org-1',community_id:'community-1'}:null,message:null,signIn:async()=>{},signOut,reloadAccount:async()=>{},acceptCallback:async()=>{},setNewPassword:async()=>{}};
  return render(<AuthContext.Provider value={value}><MemoryRouter initialEntries={[path]}><App/></MemoryRouter></AuthContext.Provider>);
}
function LogoutHarness({children}:{children:ReactNode}){
  const [status,setStatus]=useState<AuthStatus>('authenticated');
  const [currentSession,setSession]=useState<AuthSession|null>(session);
  const value:AuthContextValue={status,session:currentSession,role:currentSession?'volunteer':null,membership:currentSession?{role:'volunteer',verified_at:'2026-10-30T00:00:00Z',account_status:'active',organization_id:'org-1',community_id:'community-1'}:null,message:null,signIn:async()=>{},signOut:async()=>{setSession(null);setStatus('signed_out');},reloadAccount:async()=>{},acceptCallback:async()=>{},setNewPassword:async()=>{}};
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

describe('trusted role dashboard routes',()=>{
  it.each([
    ['coordinator','Coordinator Dashboard'],['coordinator_team','Coordinator team Dashboard'],['rescue_team','Rescue team Dashboard'],
    ['volunteer','Volunteer Dashboard'],['shelter_manager','Shelter manager Dashboard'],['resource_provider','Resource provider Dashboard'],['team_member','Team Member Dashboard'],
  ] as const)('routes %s to its approved dashboard from the root',async(role,label)=>{
    open('/',role);
    expect(await screen.findByRole('heading',{name:label})).toBeInTheDocument();
  });
  it('loads and saves the self-only account profile and shows applicable emergency-contact fields',async()=>{
    vi.stubEnv('VITE_SUPABASE_URL','https://project.example.test');vi.stubEnv('VITE_SUPABASE_ANON_KEY','publishable-test-key');
    const fetchMock=vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([{user_id:'user-1',display_name:'Jordan Example',contact_phone:'5550100',emergency_contact_name:'Sam Example',emergency_contact_phone:'5550199',notification_preferences:{alerts:true,incidents:true,messages:true,resources:true,shelters:true}}]),{status:200}))
      .mockResolvedValueOnce(new Response(JSON.stringify([{name:'North Rescue Org'}]),{status:200}))
      .mockResolvedValueOnce(new Response(JSON.stringify([{name:'North District'}]),{status:200}))
      .mockResolvedValueOnce(new Response('[]',{status:200}))
      .mockResolvedValueOnce(new Response('[]',{status:201}));
    vi.stubGlobal('fetch',(input:RequestInfo|URL,init?:RequestInit)=>/\/rpc\/(list_notifications|list_conversations|workspace_summary)/.test(String(input))?Promise.resolve(new Response(JSON.stringify({records:[],unread:0,total:0}))):fetchMock(input,init));
    open('/account','rescue_team');
    expect(await screen.findByDisplayValue('Jordan Example')).toBeInTheDocument();
    expect(screen.getByText('North Rescue Org')).toBeInTheDocument();
    expect(screen.getByLabelText('Contact name')).toHaveValue('Sam Example');
    const user=userEvent.setup();
    await user.clear(screen.getByLabelText('Full name'));
    await user.type(screen.getByLabelText('Full name'),'Jordan R. Example');
    await user.click(screen.getByRole('button',{name:/save account details/i}));
    expect(await screen.findByText('Account details saved securely.')).toBeInTheDocument();
    expect(JSON.parse(String(fetchMock.mock.calls[4][1]?.body))).toMatchObject({user_id:'user-1',display_name:'Jordan R. Example',emergency_contact_phone:'5550199'});
  });

  it('blocks a different role dashboard when its URL is entered manually',async()=>{
    open('/dashboard/coordinator','volunteer');
    expect(await screen.findAllByRole('heading',{name:'Access unavailable'})).toHaveLength(1);
    expect(screen.queryByRole('heading',{name:'Coordinator Dashboard'})).toBeNull();
  });
  it('redirects unauthenticated direct dashboard visits to login',async()=>{
    open('/dashboard/coordinator','coordinator','signed_out');
    expect(await screen.findByRole('heading',{name:'Sign in to your account'})).toBeInTheDocument();
    expect(screen.queryByRole('heading',{name:'Coordinator Dashboard'})).toBeNull();
  });
  it('shows emergency-contact panels only on the specified roles and resident interface',async()=>{
    const volunteer=open('/dashboard/volunteer','volunteer');
    expect(await screen.findByLabelText('Emergency contact details')).toBeInTheDocument();volunteer.unmount();
    const coordinatorTeam=open('/dashboard/coordinator_team','coordinator_team');
    expect(await screen.findByRole('heading',{name:'Coordinator team Dashboard'})).toBeInTheDocument();
    expect(screen.queryByLabelText('Emergency contact details')).toBeNull();coordinatorTeam.unmount();
    open('/request-help',null,'signed_out');
    expect(await screen.findByLabelText('Emergency contact details')).toBeInTheDocument();
  });
  it('sends pending users to their private application status',async()=>{
    vi.stubEnv('VITE_SUPABASE_URL','https://project.example.test');vi.stubEnv('VITE_SUPABASE_ANON_KEY','publishable-test-key');
    vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(new Response('[]',{status:200})));
    open('/dashboard/volunteer',null,'pending');
    expect(await screen.findByRole('heading',{name:'Your applications'})).toBeInTheDocument();
    vi.unstubAllGlobals();vi.unstubAllEnvs();
  });
  it('shows rejected applicants their status instead of a dashboard',async()=>{
    vi.stubEnv('VITE_SUPABASE_URL','https://project.example.test');vi.stubEnv('VITE_SUPABASE_ANON_KEY','publishable-test-key');
    vi.stubGlobal('fetch',vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([{id:'app-1',requested_role:'volunteer',status:'rejected',decision_note:'Contact your organization.',created_at:'2026-11-01T00:00:00Z',organization_name:'North Org',contact_name:'Applicant',phone:'5550100',application_details:{}}]),{status:200}))
      .mockResolvedValueOnce(new Response('[]',{status:200})));
    open('/dashboard/volunteer',null,'application_rejected');
    expect(await screen.findByText('Rejected')).toBeInTheDocument();
    expect(screen.getByText('Contact your organization.')).toBeInTheDocument();
    vi.unstubAllGlobals();vi.unstubAllEnvs();
  });
  it('blocks suspended and unknown roles from operational pages',async()=>{
    const suspended=open('/dashboard/coordinator','coordinator','suspended');
    expect(await screen.findByRole('heading',{name:'Access unavailable'})).toBeInTheDocument();
    suspended.unmount();
    open('/dashboard/rescue_team','requester','unsupported_role');
    expect(await screen.findByRole('heading',{name:'Access unavailable'})).toBeInTheDocument();
  });
  it('returns to login after logout',async()=>{
    const user=userEvent.setup();
    render(<LogoutHarness><MemoryRouter initialEntries={['/dashboard/volunteer']}><App/></MemoryRouter></LogoutHarness>);
    await screen.findByRole('heading',{name:'Volunteer Dashboard'});
    await user.click(screen.getByRole('button',{name:/account menu/i}));
    await user.click(screen.getByRole('menuitem',{name:/sign out/i}));
    expect(await screen.findByRole('heading',{name:'Sign in to your account'})).toBeInTheDocument();
  });
  it('refreshes an expired saved session and routes using the backend role',async()=>{
    vi.stubEnv('VITE_SUPABASE_URL','https://project.example.test');vi.stubEnv('VITE_SUPABASE_ANON_KEY','publishable-test-key');
    window.localStorage.setItem('cdarm.auth.session',JSON.stringify({...session,expires_at:0}));
    const refreshed={access_token:'new-access',refresh_token:'new-refresh',expires_in:3600,user:session.user};
    const fetchMock=vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(refreshed),{status:200}))
      .mockResolvedValueOnce(new Response(JSON.stringify([{role:'resource_provider',verified_at:'2026-10-30T00:00:00Z',account_status:'active',organization_id:'org-1',community_id:'community-1'}]),{status:200}));
    vi.stubGlobal('fetch',(input:RequestInfo|URL,init?:RequestInit)=>String(input).includes('/rest/v1/rpc/')?Promise.resolve(new Response(JSON.stringify({records:[],total:0,unread:0}))):fetchMock(input,init));
    render(<AuthProvider><MemoryRouter><App/></MemoryRouter></AuthProvider>);
    expect(await screen.findByRole('heading',{name:'Resource provider Dashboard'})).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['volunteer', '/dashboard/coordinator', 'Coordinator Dashboard'],
    ['rescue_team', '/dashboard/coordinator', 'Coordinator Dashboard'],
    ['team_member', '/dashboard/coordinator', 'Coordinator Dashboard'],
    ['resource_provider', '/dashboard/rescue_team', 'Rescue team Dashboard'],
    ['shelter_manager', '/dashboard/coordinator', 'Coordinator Dashboard'],
    ['coordinator_team', '/dashboard/coordinator', 'Coordinator Dashboard'],
    ['coordinator', '/dashboard/volunteer', 'Volunteer Dashboard'],
  ] as const)('denies %s direct URL navigation to %s', async (activeRole, targetPath, blockedHeading) => {
    const view = open(targetPath, activeRole);
    expect(await screen.findAllByRole('heading', { name: 'Access unavailable' })).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: blockedHeading })).toBeNull();
    view.unmount();
  });

  it('blocks direct URL access to restricted operational pages for unauthorized roles', async () => {
    const providerOnShelters = open('/shelters', 'resource_provider');
    expect(await screen.findByRole('heading', { name: 'Restricted access' })).toBeInTheDocument();
    providerOnShelters.unmount();

    const shelterOnAssignments = open('/assignments', 'shelter_manager');
    expect(await screen.findByRole('heading', { name: 'Restricted access' })).toBeInTheDocument();
    shelterOnAssignments.unmount();

    const volunteerOnMatrix = open('/response-matrix', 'volunteer');
    expect(await screen.findByRole('heading', { name: 'Coordinator access only' })).toBeInTheDocument();
    volunteerOnMatrix.unmount();

    const providerOnAssignments = open('/assignments', 'resource_provider');
    expect(await screen.findByRole('heading', { name: 'Restricted access' })).toBeInTheDocument();
    providerOnAssignments.unmount();

    for (const path of ['/response-matrix', '/volunteers', '/analytics', '/assignments', '/resources', '/shelters', '/settings']) {
      const ct = open(path, 'coordinator_team');
      expect(await screen.findByRole('heading', { name: /coordinator access only|restricted access/i })).toBeInTheDocument();
      ct.unmount();
    }
  });

  it('ignores browser-tampered role fields in storage and enforces the backend membership role on reload', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'publishable-test-key');
    window.localStorage.setItem('cdarm.auth.session', JSON.stringify({ ...session, role: 'coordinator', user: { ...session.user, role: 'coordinator' } }));
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify([{ role: 'volunteer', verified_at: '2026-10-30T00:00:00Z', account_status: 'active', organization_id: 'org-1', community_id: 'community-1' }]), { status: 200 }));
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => String(input).includes('/rest/v1/rpc/') ? Promise.resolve(new Response(JSON.stringify({ records: [], total: 0, unread: 0 }))) : fetchMock(input, init));
    render(<AuthProvider><MemoryRouter initialEntries={['/dashboard/coordinator']}><App /></MemoryRouter></AuthProvider>);
    expect(await screen.findAllByRole('heading', { name: 'Access unavailable' })).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'Coordinator Dashboard' })).toBeNull();
  });
});
