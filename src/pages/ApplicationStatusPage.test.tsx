import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import ApplicationStatusPage from './ApplicationStatusPage';
import { AuthContext, type AuthContextValue } from '@/layout/AuthContext';

const session={access_token:'token',refresh_token:'refresh',expires_at:Date.now()/1000+3600,user:{id:'applicant-1',email:'applicant@example.test',email_confirmed_at:'2026-11-01T00:00:00Z'}};
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});

describe('private application status',()=>{
  it.each([
    ['submitted','Submitted'],
    ['under_review','Under review'],
    ['approved','Approved'],
    ['more_information_required','More information required'],
    ['rejected','Rejected'],
  ] as const)('shows the %s state and next step',async(status,label)=>{
    vi.stubEnv('VITE_SUPABASE_URL','https://project.example.test');vi.stubEnv('VITE_SUPABASE_ANON_KEY','publishable-test-key');
    const fetchMock=vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([{id:'application-1',requested_role:'volunteer',status,decision_note:'Please contact the coordinator.',created_at:'2026-11-01T00:00:00Z',organization_name:'North Org',contact_name:'Applicant',phone:'5550100',application_details:{}}]),{status:200}))
      .mockResolvedValueOnce(new Response(JSON.stringify([{id:'history-1',status,note:'Please contact the coordinator.',assigned_responsibilities:[],created_at:'2026-11-01T00:00:00Z'}]),{status:200}));
    vi.stubGlobal('fetch',(input:RequestInfo|URL,init?:RequestInit)=>String(input).includes('/rpc/list_notifications')?Promise.resolve(new Response(JSON.stringify({records:[],total:0,unread:0}))):fetchMock(input,init));
    const value:AuthContextValue={status:'pending',session,role:null,membership:null,message:null,signIn:async()=>{},signOut:async()=>{},reloadAccount:async()=>{},acceptCallback:async()=>{},setNewPassword:async()=>{}};
    render(<MemoryRouter><AuthContext.Provider value={value}><ApplicationStatusPage/></AuthContext.Provider></MemoryRouter>);
    expect((await screen.findAllByText(label)).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Please contact the coordinator.')).length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
