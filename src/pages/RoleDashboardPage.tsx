import {LiveResources} from '@/components/logistics/LiveResources';
import {LiveShelters} from '@/components/logistics/LiveShelters';
import AssignmentWorkspace from '@/components/assignments/AssignmentWorkspace';
import { Link, Navigate, useParams } from 'react-router-dom';
import { LifeBuoy, ShieldAlert, UserRound } from 'lucide-react';
import { useAuth } from '@/layout/AuthContext';
import { ROLE_META, isRole, type Role } from '@/lib/roles';
import { EmergencyContactPanel } from '@/components/account/EmergencyContactPanel';
import { Card, EmergencyBanner } from '@/components/ui';
import DashboardPage from './DashboardPage';

const routeRole: Record<string, Role> = {
  coordinator: 'coordinator', coordinator_team: 'coordinator_team', rescue_team: 'rescue_team', volunteer: 'volunteer',
  shelter_manager: 'shelter_manager', resource_provider: 'resource_provider', team_member: 'team_member',
};
const nextSteps: Record<Exclude<Role,'coordinator'|'team_member'>, string> = {
  coordinator_team: 'Your coordinator responsibilities are controlled by the organization. Ask your coordinator if you need access to another workflow.',
  rescue_team: 'Team assignments and live operations will appear here when this workspace is connected to the approved response data service.',
  volunteer: 'Approved volunteer assignments will appear here when this workspace is connected to the organization’s response service.',
  shelter_manager: 'Your approved shelter workspace will appear here when shelter operations are connected to the protected backend.',
  resource_provider: 'Your organization’s inventory workspace will appear here when inventory operations are connected to the protected backend.',
};

function AssignedRoleHome({ role }: { role: Exclude<Role,'coordinator'|'team_member'> }) {
  return <div className="role-home"><Card title={`${ROLE_META[role].label} Dashboard`} description={ROLE_META[role].description}>
      <div className="role-home__icon"><ShieldAlert size={25}/></div><p>{nextSteps[role]}</p>
      <div className="role-home__actions"><Link to="/account"><UserRound size={17}/> Account and profile</Link><Link to="/request-help"><LifeBuoy size={17}/> Emergency help</Link></div>
    </Card><EmergencyBanner status="info" title="Role dashboard data is not connected">Access is verified from your approved Supabase membership. This workspace does not yet load assignments or records for this role.</EmergencyBanner>
    {role==='rescue_team'||role==='volunteer'||role==='shelter_manager'||role==='resource_provider'?<EmergencyContactPanel/>:null}
  </div>;
}

export default function RoleDashboardPage() {
  const { target } = useParams();
  const { role, status, session } = useAuth();
  if (status !== 'authenticated' || !session || !isRole(role)) return <Navigate to="/access-denied" replace />;
  const requested = routeRole[target ?? ''];
  if (!requested || requested !== role) return <AccessDenied/>;
  if (role === 'coordinator' || role === 'team_member') return <DashboardPage/>;
  if (role === 'rescue_team' || role === 'volunteer') return <AssignmentWorkspace dashboard/>;
  if(role==='resource_provider') return <LiveResources dashboard/>;
  if(role==='shelter_manager') return <LiveShelters dashboard/>;
  return <AssignedRoleHome role={role}/>;
}

export function AccessDenied() {
  const { status, signOut } = useAuth();
  const message = status==='suspended' ? 'This account is suspended. Contact your organization administrator to restore access.'
    : status==='application_rejected' ? 'Your application was rejected. Open application status for the coordinator note and next steps.'
      : status==='pending'||status==='more_information_required' ? 'Your account application is not approved for operations yet.'
        : 'This account does not have an approved role for that area.';
  return <main className="access-denied"><section><ShieldAlert size={30}/><h1>Access unavailable</h1><p>{message}</p>
    {(status==='pending'||status==='more_information_required'||status==='application_rejected')&&<Link to="/application-status">View application status</Link>}
    <Link to="/login">Return to sign in</Link><button type="button" onClick={()=>void signOut()}>Sign out</button>
  </section></main>;
}
