import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublicHelpExperience } from './PublicHelpExperience';

const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
const scopes=[{organization_id:'org-12345678-1234-4123-8123-123456789012',organization_name:'North Relief',community_id:'community-12345678-1234-4123-8123-123456789012',community_name:'North District'}];
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
function configure(){vi.stubEnv('VITE_SUPABASE_URL','https://project.example.test');vi.stubEnv('VITE_SUPABASE_ANON_KEY','publishable-test-key');}

describe('public request help experience',()=>{
  it('submits without a login, keeps phone required and hides precise location in confirmation',async()=>{
    configure();
    const fetchMock=vi.fn().mockResolvedValueOnce(json(scopes)).mockResolvedValueOnce(json({reference:'CAM-ABCDEFGHJKLM',status:'submitted',submitted_at:'2026-11-06T11:00:00Z',message:'Received.'},201));
    vi.stubGlobal('fetch',fetchMock);
    const user=userEvent.setup();render(<PublicHelpExperience/>);
    await user.type(await screen.findByLabelText(/your name/i),'Jordan Example');
    await user.type(screen.getByLabelText(/phone number/i),'555-010-1234');
    await user.selectOptions(screen.getByLabelText(/community where help is needed/i),scopes[0].community_id);
    await user.type(screen.getByLabelText(/location/i),'42 Pine Road');
    await user.selectOptions(screen.getByLabelText(/type of help/i),'medical');
    await user.type(screen.getByLabelText(/describe the situation/i),'A person is injured and needs medical help.');
    await user.click(screen.getByLabelText(/high/i));
    await user.click(screen.getByRole('button',{name:/submit emergency request/i}));
    expect(await screen.findByText('CAM-ABCDEFGHJKLM')).toBeInTheDocument();
    expect(screen.queryByText('42 Pine Road')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const submitCall=fetchMock.mock.calls[1];
    expect(String(submitCall[0])).toContain('/functions/v1/public-help');
    expect(submitCall[1]?.headers).toMatchObject({apikey:'publishable-test-key'});
    expect((submitCall[1]?.headers as Record<string,string>).Authorization).toBeUndefined();
    const body=submitCall[1]?.body as FormData;
    expect(body.get('phone')).toBe('555-010-1234');
    expect(body.get('precise_location')).toBe('42 Pine Road');
    expect(body.get('requester_id')).toBeNull();
    expect(screen.getByText(/private tracking secret/i)).toBeInTheDocument();
  });
  it('tracks only when both the reference and private secret are supplied',async()=>{
    configure();
    const fetchMock=vi.fn().mockResolvedValueOnce(json(scopes)).mockResolvedValueOnce(json({reference:'CAM-ABCDEFGHJKLM',status:'submitted',submitted_at:'2026-11-06T11:00:00Z',type:'medical',urgency:'high',people_affected:2}));
    vi.stubGlobal('fetch',fetchMock);
    const user=userEvent.setup();render(<PublicHelpExperience/>);
    await screen.findByText('Emergency help request');
    await user.click(screen.getByRole('button',{name:/already submitted/i}));
    await user.type(screen.getByLabelText(/public reference/i),'CAM-ABCDEFGHJKLM');
    await user.type(screen.getByLabelText(/private tracking secret/i),'A'.repeat(43));
    await user.click(screen.getByRole('button',{name:/check status/i}));
    expect(await screen.findByText('Submitted')).toBeInTheDocument();
    expect(fetchMock.mock.calls[1][1]?.headers).toMatchObject({apikey:'publishable-test-key','Content-Type':'application/json'});
    const body=JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(body).toEqual({reference:'CAM-ABCDEFGHJKLM',tracking_secret:'A'.repeat(43)});
    expect(screen.queryByText(/Pine Road|555-010/)).toBeNull();
  });
});
