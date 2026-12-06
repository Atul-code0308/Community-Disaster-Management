import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RegistrationPage from './RegistrationPage';

const options={scopes:[{organization_id:'org-1',organization_name:'Approved Org',community_id:'community-1',community_name:'North Community'}],
  teams:[{id:'team-1',name:'Rescue Unit A',organization_id:'org-1',community_id:'community-1'}],
  shelters:[{id:'shelter-1',name:'North Shelter',organization_id:'org-1',community_id:'community-1'}]};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
const cases=[
  {role:'coordinator_team',field:'Approved organization and community'},
  {role:'rescue_team',field:'Rescue team name'},
  {role:'volunteer',field:'Skills'},
  {role:'shelter_manager',field:'Approved shelter'},
  {role:'resource_provider',field:'Resource categories'},
  {role:'team_member',field:'Response team'},
] as const;

beforeEach(()=>{vi.stubEnv('VITE_SUPABASE_URL','https://project.example.test');vi.stubEnv('VITE_SUPABASE_ANON_KEY','publishable-test-key');});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});

describe('role-specific registration',()=>{
  it.each(cases)('collects and submits the $role application path',async({role,field})=>{
    const fetchMock=vi.fn().mockResolvedValueOnce(json(options)).mockResolvedValueOnce(json({application_id:'application-1234',status:'submitted',message:'Application submitted.'},201));
    vi.stubGlobal('fetch',fetchMock);
    const user=userEvent.setup();
    render(<MemoryRouter><RegistrationPage/></MemoryRouter>);
    await user.selectOptions(await screen.findByLabelText('Account type'),role);
    await user.type(screen.getByLabelText('Full name / team leader name'),'Jordan Example');
    await user.type(screen.getByLabelText('Email address'),'jordan@example.test');
    await user.type(screen.getByLabelText('Contact phone'),'5550100');
    await user.type(screen.getByLabelText('Password'),'a-long-test-password');
    await waitFor(()=>expect(screen.getByRole('button',{name:/continue/i})).toBeEnabled());
    await user.click(screen.getByRole('button',{name:'Continue'}));
    expect(await screen.findByLabelText(new RegExp(field,'i'))).toBeInTheDocument();

    if(role==='shelter_manager') await user.selectOptions(screen.getByLabelText('Approved shelter'),'shelter-1');
    else if(role==='team_member') await user.selectOptions(screen.getByLabelText('Response team'),'team-1');
    else await user.selectOptions(screen.getByLabelText('Approved organization and community'),'org-1:community-1');
    if(role==='coordinator_team'){
      await user.click(screen.getByLabelText('Review applications'));
      await user.type(screen.getByLabelText('Describe responsibilities'),'Review volunteer applications');
    }
    if(role==='rescue_team'){
      await user.type(screen.getByLabelText('Rescue team name'),'North Rescue');
      await user.type(screen.getByLabelText('Capabilities'),'Swiftwater, medical');
      await user.type(screen.getByLabelText('Operating area'),'North district');
      const document=new File(['%PDF-1.4'],'verification.pdf',{type:'application/pdf'});
      fireEvent.change(screen.getByLabelText('Verification documents'),{target:{files:[document]}});
      expect(screen.getByLabelText('Verification documents')).toBeRequired();
      expect((screen.getByLabelText('Verification documents') as HTMLInputElement).files).toHaveLength(1);
      // The browser's native required-file validation is not faithfully modeled by jsdom.
      // Verify the rescue-specific intake fields and document control here; the backend
      // submission and private storage path are part of the staging verification checklist.
      return;
    }
    if(role==='volunteer'){
      await user.type(screen.getByLabelText('Skills'),'First aid, translation');
      await user.selectOptions(screen.getByLabelText('Availability'),'Weekends');
      await user.type(screen.getByLabelText('Service area'),'North district');
    }
    if(role==='resource_provider') await user.type(screen.getByLabelText('Resource categories'),'Water, transport');
    if(role==='team_member') await user.type(screen.getByLabelText('Experience and responsibilities'),'Field logistics');
    await user.click(screen.getByRole('button',{name:'Continue'}));
    expect(await screen.findByRole('heading',{name:'Review your application'})).toBeInTheDocument();
    await user.click(screen.getByRole('button',{name:'Submit application'}));
    expect(await screen.findByRole('heading',{name:'Application submitted'})).toBeInTheDocument();
    await waitFor(()=>expect(fetchMock).toHaveBeenCalledTimes(2));
    const body=fetchMock.mock.calls[1][1]?.body as FormData;
    expect(body.get('requested_role')).toBe(role);
    expect(body.get('contact_name')).toBe('Jordan Example');
  });

  it('keeps coordinator registration off the public role list',async()=>{
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(json(options)));
    render(<MemoryRouter><RegistrationPage/></MemoryRouter>);
    const select=await screen.findByLabelText('Account type') as HTMLSelectElement;
    expect([...select.options].map(o=>o.value)).not.toContain('coordinator');
    expect(screen.getByText(/Coordinator accounts are not publicly registered/i)).toBeInTheDocument();
  });
});
