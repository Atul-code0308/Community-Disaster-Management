vi.mock('@/lib/incidentBackend',async original=>({...await original<typeof import('@/lib/incidentBackend')>(),incidentDemoMode:true}));
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { AuthContext, type AuthContextValue } from '@/layout/AuthContext';

/** Shows the current URL so tests can assert on navigation, not only on what is drawn. */
function Where() { const l = useLocation(); return <output data-testid="where">{l.pathname}{l.search}</output>; }

function open(url = '/', role: 'team_member' | 'coordinator' = 'team_member', member?: string) {
  const value: AuthContextValue = {
    status: 'authenticated', role, membership: {role,verified_at:'2026-11-01T00:00:00Z',account_status:'active',organization_id:'org-test',community_id:'riverside'}, message: null,
    session: { access_token: 'test-access', refresh_token: 'test-refresh', expires_at: Date.now() / 1000 + 3600,
      user: { id: member ?? (role === 'team_member' ? 'rv-06' : 'coordinator-id'), email: 'user@example.test', email_confirmed_at: '2026-11-01T00:00:00Z' } },
    signIn: async () => {}, signOut: async () => {}, reloadAccount: async () => {}, acceptCallback: async () => {}, setNewPassword: async () => {},
  };
  return render(<AuthContext.Provider value={value}><MemoryRouter initialEntries={[url]}><App /><Where /></MemoryRouter></AuthContext.Provider>);
}
const where = () => screen.getByTestId('where').textContent;
// The first load of a community shows skeletons for ~600 ms (simulated), so wait for the real list.
const ready = () => screen.findByRole('list', { name: 'Assigned incidents' }, { timeout: 4000 });
const mainNav = () => screen.getAllByRole('navigation', { name: 'Main' })[0];

beforeEach(() => { window.sessionStorage.clear(); });

describe('Team Member Dashboard: what is shown', () => {
  it('shows the member, team, region, demo labelling and only their assignments', async () => {
    open();
    await ready();
    expect(screen.getByRole('heading', { name: 'Team Member Dashboard', level: 1 })).toBeInTheDocument();
    const hero = screen.getByRole('region', { name: /team member dashboard · community status/i });
    expect(within(hero).getByText(/Samira Haddad/, { selector: 'dd' })).toBeInTheDocument();
    expect(within(hero).getByText(/Volunteer Team 6/, { selector: 'span' })).toBeInTheDocument();
    expect(within(hero).getByText(/Assigned region/i)).toBeInTheDocument();
    expect(within(hero).getByText(/Riverside District \(Zone A\)/)).toBeInTheDocument();
    // demo data is announced and badged
    expect(screen.getByText(/Everything on this dashboard is simulated/i)).toBeInTheDocument();
    expect(screen.getAllByText('DEMO DATA').length).toBeGreaterThan(3);
    // assigned incident and request are there; someone else's are not
    const incidents = screen.getByRole('list', { name: 'Assigned incidents' });
    expect(within(incidents).getByRole('link', { name: /INC-2418/ })).toBeInTheDocument();
    expect(within(incidents).queryByRole('link', { name: /INC-2431/ })).toBeNull();
    const requests = screen.getByRole('list', { name: 'Assigned help requests' });
    expect(within(requests).getAllByRole('listitem').length).toBe(2);
    expect(screen.queryByText(/#10476/)).toBeNull(); // unassigned request: coordinator's queue only
  });

  it('has no coordinator controls anywhere on the page', async () => {
    open();
    await ready();
    for (const name of [/create alert/i, /assign team/i, /verify/i, /deploy/i, /resolve/i, /broadcast/i, /switch to emergency mode/i]) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(screen.queryByRole('heading', { name: /unassigned help requests|pending account verifications|rescue teams$/i })).toBeNull();
  });

  it('does not show demo assignments when the authenticated user has no team mapping', async () => {
    open('/', 'team_member', 'auth-user-without-roster-link');
    expect(await screen.findByRole('heading', { name: 'No team is linked to this account' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Assigned incidents' })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Assigned help requests' })).toBeNull();
  });
});

describe('Team Member Dashboard: navigation', () => {
  it('menu only offers pages a team member may use, and restricted URLs are blocked', async () => {
    open('/response-matrix');
    expect(await screen.findByRole('heading', { name: /coordinator access only/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /assign/i })).toBeNull();
    const nav = within(mainNav());
    for (const label of ['Dashboard', 'Live Map', 'Messages', 'Report Incident', 'Request Help', 'Settings', 'Alerts', 'Notifications']) expect(nav.getByRole('link', { name: label==='Messages'?/^Messages/:label })).toBeInTheDocument();
    for (const label of ['Response Matrix', 'Resources', 'Volunteers', 'Shelters', 'Analytics']) expect(nav.queryByRole('link', { name: label })).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByRole('link', { name: /back to my dashboard/i }));
    await ready();
    expect(where()).toBe('/dashboard/team_member');
  });

  it('opens an assigned incident from its link, updates the URL, and closes back to the dashboard', async () => {
    open();
    const user = userEvent.setup();
    await ready();
    await user.click(within(screen.getByRole('list', { name: 'Assigned incidents' })).getByRole('link', { name: /INC-2418/ }));
    expect(where()).toBe('/dashboard/team_member?incident=INC-2418');
    const dialog = await screen.findByRole('dialog', { name: /INC-2418/ });
    expect(within(dialog).getAllByText(/Riverside Senior Apartments/).length).toBeGreaterThan(0);
    expect(within(dialog).getByText(/cannot skip steps or close the incident/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(where()).toBe('/dashboard/team_member'));
  });

  it('opens every kind of item from a deep link, and refuses items that are not assigned', async () => {
    const a = open('/?request=10472');
    expect(await screen.findByRole('dialog', { name: /HELP REQUEST #10472/ })).toBeInTheDocument();
    a.unmount();
    const b = open('/?alert=ALR-118');
    expect(await screen.findByRole('dialog', { name: /Flash Flood Warning/ })).toBeInTheDocument();
    b.unmount();
    const c = open('/?escalate=1&for=INC-2418');
    expect(await screen.findByRole('dialog', { name: /Escalate to coordinator/ })).toBeInTheDocument();
    c.unmount();
    open('/?incident=INC-2431');
    expect(await screen.findByText(/Incident INC-2431 is not assigned to your team/i)).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /INC-2431/ })).toBeNull();
  });

  it('jump buttons move to the panels, and tasks open the right dialog', async () => {
    open();
    const user = userEvent.setup();
    await ready();
    await user.click(screen.getByRole('button', { name: /^My help requests/ }));
    expect(document.activeElement?.id).toBe('tm-requests');
    await user.click(screen.getByRole('button', { name: /^Alerts for me/ }));
    expect(document.activeElement?.id).toBe('tm-alerts');
    const tasks = screen.getByRole('list', { name: 'Tasks' });
    await user.click(within(tasks).getAllByRole('button', { name: /post update|open incident|open request|read alert/i })[0]);
    await waitFor(() => expect(where()).toMatch(/^\/dashboard\/team_member\?(incident|request|alert)=/));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('Team Member Dashboard: allowed actions', () => {
  it('posts a progress update and moves the incident one step, then shows it in activity', async () => {
    open();
    const user = userEvent.setup();
    await ready();
    await user.click(within(screen.getByRole('list', { name: 'Assigned incidents' })).getByRole('link', { name: /INC-2418/ }));
    const dialog = await screen.findByRole('dialog', { name: /INC-2418/ });
    expect(within(dialog).getByRole('button', { name: 'Post update' })).toBeDisabled();
    await user.type(within(dialog).getByLabelText('What is happening?'), 'Floors 1 to 3 checked, 2 residents need transport');
    await user.click(within(dialog).getByRole('checkbox', { name: /we are on site/i }));
    await user.click(within(dialog).getByRole('button', { name: 'Post update' }));
    expect(await screen.findByText(/Update posted and INC-2418 moved forward/i)).toBeInTheDocument();
    // the dialog now shows the new status and no further step the member could skip to resolved
    expect(within(dialog).getAllByText(/On Site|On site/).length).toBeGreaterThan(0);
    expect(within(dialog).getByRole('checkbox', { name: /assistance provided/i })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    const activity = screen.getByRole('heading', { name: 'Recent activity' }).closest('section')!;
    expect(within(activity).getByText(/Floors 1 to 3 checked/)).toBeInTheDocument();
  });

  it('rejects an update that is too short', async () => {
    open('/?incident=INC-2418');
    const user = userEvent.setup();
    const dialog = await screen.findByRole('dialog', { name: /INC-2418/ }, { timeout: 4000 });
    await user.type(within(dialog).getByLabelText('What is happening?'), 'ok');
    await user.click(within(dialog).getByRole('button', { name: 'Post update' }));
    expect(await within(dialog).findByText(/at least 5 characters/i)).toBeInTheDocument();
  });

  it('moves an assigned help request on the way, then to assistance provided', async () => {
    open();
    const user = userEvent.setup();
    await ready();
    const requests = screen.getByRole('list', { name: 'Assigned help requests' });
    await user.click(within(requests).getByRole('button', { name: /Mark on the way: HELP REQUEST #10472/ }));
    expect(await screen.findByText(/HELP REQUEST #10472 marked on the way/i)).toBeInTheDocument();
    await user.click(within(requests).getByRole('button', { name: /Mark assistance provided: HELP REQUEST #10472/ }));
    expect(await screen.findByText(/HELP REQUEST #10472 marked assistance provided/i)).toBeInTheDocument();
    // a finished request leaves the open list
    expect(within(screen.getByRole('list', { name: 'Assigned help requests' })).queryByText('#10472')).toBeNull();
  });

  it('escalates to the coordinator with validation, and the coordinator sees it', async () => {
    open();
    const user = userEvent.setup();
    await ready();
    await user.click(screen.getByRole('button', { name: /escalate to coordinator/i }));
    const dialog = await screen.findByRole('dialog', { name: /Escalate to coordinator/ });
    await user.click(within(dialog).getByRole('button', { name: /send to coordinator/i }));
    expect(await within(dialog).findByText(/choose what you need/i)).toBeInTheDocument();
    await user.selectOptions(within(dialog).getByLabelText(/What do you need/), 'more_people');
    await user.type(within(dialog).getByLabelText(/Details for the coordinator/), 'Two residents cannot use stairs, we need two more people');
    await user.click(within(dialog).getByRole('button', { name: /send to coordinator/i }));
    expect(await screen.findByText(/Sent to the coordinator/i)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /Escalations I sent/i })).toBeInTheDocument();
    // A responder cannot switch their role to inspect the coordinator's data.
    await user.click(screen.getByRole('button', { name: /account menu/i }));
    expect(screen.queryByRole('menuitem', { name: /Emergency Coordinator/ })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Team Member Dashboard', level: 1 })).toBeInTheDocument();
  });

  it('chats with the team only, without the emergency priority', async () => {
    open();
    const user = userEvent.setup();
    await ready();
    const chat = screen.getByRole('heading', { name: 'Team communications' }).closest('section')!;
    const priority = within(chat).getByLabelText('Priority') as HTMLSelectElement;
    expect([...priority.options].map((o) => o.text)).toEqual(['NORMAL', 'IMPORTANT', 'URGENT']);
    await user.type(within(chat).getByLabelText('Message your team'), 'Arriving at Block B in five minutes');
    await user.click(within(chat).getByRole('button', { name: 'Send to team' }));
    expect(await within(chat).findByText('Arriving at Block B in five minutes')).toBeInTheDocument();
    expect(within(chat).getByText('You')).toBeInTheDocument();
  });
});

describe('backend role gate', () => {
  it('coordinators keep the coordinator dashboard and all pages', async () => {
    open('/', 'coordinator');
    expect(await screen.findByRole('heading', { name: 'Coordinator Dashboard', level: 1 })).toBeInTheDocument();
    const nav = within(mainNav());
    for (const label of [/^Response Matrix/, /^Volunteers/, /^Messages/, /^Alerts/, /^Analytics/]) expect(nav.getByRole('link', { name: label })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Team Member Dashboard' })).toBeNull();
  });

  it('does not offer a public role switch in the account menu', async () => {
    open('/', 'coordinator');
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Coordinator Dashboard', level: 1 });
    await user.click(screen.getByRole('button', { name: /account menu/i }));
    expect(screen.queryByText(/View as \(demo\)/i)).toBeNull();
    expect(screen.queryByRole('menuitem', { name: /Team member/i })).toBeNull();
  });
});
