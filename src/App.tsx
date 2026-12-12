import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from '@/layout/AppShell';
import { useAuth } from '@/layout/AuthContext';
import { CommunityProvider } from '@/layout/CommunityContext';
import { ResponseStoreProvider } from '@/store/ResponseStore';
import LoginPage from '@/pages/LoginPage';
import RequestHelpPage from '@/pages/RequestHelpPage';
import RegistrationPage from '@/pages/RegistrationPage';
import AccountPage from '@/pages/AccountPage';
import RoleDashboardPage, { AccessDenied } from '@/pages/RoleDashboardPage';
import { DASHBOARD_PATH } from '@/lib/roles';
const ApplicationStatusPage = lazy(() => import('@/pages/ApplicationStatusPage'));

// One lazy-loaded page per route. Paths mirror NAV_ITEMS in layout/navigation.ts.
const LiveMap = lazy(() => import('@/pages/LiveMapPage'));
const Notifications = lazy(() => import('@/pages/NotificationsPage'));
const Alerts = lazy(() => import('@/pages/AlertsPage'));
const ReportIncident = lazy(() => import('@/pages/ReportIncidentPage'));
import Assignments from '@/components/assignments/AssignmentWorkspace';
const ResponseMatrix = lazy(() => import('@/pages/ResponseMatrixPage'));
const Resources = lazy(() => import('@/pages/ResourcesPage'));
const Volunteers = lazy(() => import('@/pages/VolunteersPage'));
const Shelters = lazy(() => import('@/pages/SheltersPage'));
const Messages = lazy(() => import('@/pages/MessagesPage'));
const Analytics = lazy(() => import('@/pages/AnalyticsPage'));
const Settings = lazy(() => import('@/pages/SettingsPage'));
const DesignSystem = lazy(() => import('@/pages/DesignSystemPage'));
const NotFound = lazy(() => import('@/pages/NotFoundPage'));

function PublicHelp() {
  return <CommunityProvider><ResponseStoreProvider><RequestHelpPage publicOnly /></ResponseStoreProvider></CommunityProvider>;
}

function PrivateApplication() {
  const auth = useAuth();
  const location = useLocation();
  if (auth.status === 'loading') return <main className="auth-wait" aria-live="polite">Restoring your secure session…</main>;
  if (auth.session && (auth.status === 'pending' || auth.status === 'more_information_required' || auth.status === 'application_rejected')) {
    if (location.pathname !== '/application-status') return <Navigate to="/application-status" replace />;
    return <Outlet/>;
  }
  if (auth.session && (auth.status === 'suspended' || auth.status === 'unsupported_role' || auth.status === 'account_check_failed')) {
    if (location.pathname !== '/access-denied') return <Navigate to="/access-denied" replace />;
    return <Outlet/>;
  }
  if (auth.recoveryPending) return <Navigate to="/auth/callback" replace />;
  if (auth.status !== 'authenticated' || !auth.role) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

function HomeRedirect() {
  const {role}=useAuth();
  const location=useLocation();
  return role&&role in DASHBOARD_PATH?<Navigate to={`${DASHBOARD_PATH[role as keyof typeof DASHBOARD_PATH]}${location.search}${location.hash}`} replace/>:<Navigate to="/access-denied" replace/>;
}

function ApplicantStatusRoute() {
  const auth=useAuth();
  const location=useLocation();
  if(auth.status==='loading') return <main className="auth-wait" aria-live="polite">Restoring your secure session…</main>;
  if(!auth.session) return <Navigate to="/login" replace state={{from:location.pathname}} />;
  return <Suspense fallback={<main className="auth-wait">Loading application status…</main>}><ApplicationStatusPage/></Suspense>;
}

export default function App() {
  return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegistrationPage />} />
        <Route path="/request-help" element={<PublicHelp />} />
        <Route path="/auth/callback" element={<LoginPage />} />
        <Route element={<PrivateApplication />}>
          <Route path="application-status" element={<ApplicantStatusRoute />} />
          <Route path="access-denied" element={<AccessDenied />} />
          <Route element={<AppShell />}>
            <Route index element={<HomeRedirect />} />
            <Route path="dashboard/:target" element={<RoleDashboardPage />} />
            <Route path="account" element={<AccountPage />} />
            <Route path="live-map" element={<LiveMap />} />
            <Route path="alerts" element={<Alerts />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="report-incident" element={<ReportIncident />} />
            <Route path="response-matrix" element={<ResponseMatrix />} />
            <Route path="assignments" element={<Assignments />} />
            <Route path="resources" element={<Resources />} />
            <Route path="volunteers" element={<Volunteers />} />
            <Route path="shelters" element={<Shelters />} />
            <Route path="messages" element={<Messages />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="settings" element={<Settings />} />
            <Route path="design-system" element={<DesignSystem />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
  );
}
