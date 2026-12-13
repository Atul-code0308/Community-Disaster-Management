import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AuthError, getMemberships, loadSession, loadWorkspaceSelection, membershipKey, passwordFromRecovery, refreshSession, saveSession, saveWorkspaceSelection, sessionFromCallback, signIn as authSignIn, signOut as authSignOut, supabaseConfig, type AuthSession, type BackendRole, type Membership } from '@/lib/supabaseAuth';
import { invalidateOperationalQueries } from '@/lib/operationalUpdates';
import { getMyApplications } from '@/lib/registration';
import { isRole } from '@/lib/roles';

const ROLE_PRIORITY: readonly BackendRole[] = ['coordinator', 'coordinator_team', 'rescue_team', 'team_member', 'shelter_manager', 'resource_provider', 'volunteer'];

export function isActiveVerifiedMembership(m: Membership): boolean {
  return !!m.verified_at && m.account_status === 'active' && isRole(m.role);
}

export function sortValidMemberships(list: Membership[]): Membership[] {
  return list
    .filter(isActiveVerifiedMembership)
    .sort((a, b) => {
      const roleDiff = ROLE_PRIORITY.indexOf(a.role) - ROLE_PRIORITY.indexOf(b.role);
      if (roleDiff !== 0) return roleDiff;
      const orgDiff = a.organization_id.localeCompare(b.organization_id);
      if (orgDiff !== 0) return orgDiff;
      return (a.community_id ?? '').localeCompare(b.community_id ?? '');
    });
}

export type AuthStatus = 'loading' | 'config_missing' | 'signed_out' | 'unverified' | 'pending' | 'suspended' | 'more_information_required' | 'application_rejected' | 'unsupported_role' | 'account_check_failed' | 'authenticated';
export interface AuthContextValue {
  status: AuthStatus; session: AuthSession | null; role: BackendRole | null; membership: Membership | null;
  memberships?: Membership[]; message: string | null;
  recoveryPending?: boolean;
  signIn(email: string, password: string): Promise<void>; signOut(): Promise<void>; reloadAccount(): Promise<void>;
  selectMembership?(key: string): void;
  acceptCallback(accessToken: string, refreshToken: string, expiresIn: number, callbackType?: string): Promise<void>; setNewPassword(password: string): Promise<void>;
}
export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [status, setStatus] = useState<AuthStatus>(supabaseConfig.configured ? 'loading' : 'config_missing');
  const [role, setRole] = useState<BackendRole | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [recoveryPending, setRecoveryPending] = useState(false);

  const inspectAccount = useCallback(async (active: AuthSession, silent = false) => {
    setSession(active);
    if (!silent) {
      setRole(null); setMembership(null); setMemberships([]); setStatus('loading');
    }
    if (!active.user.email_confirmed_at) { setRole(null); setMembership(null); setMemberships([]); setStatus('unverified'); return; }
    try {
      const rawMemberships = await getMemberships(active);
      const validMemberships = sortValidMemberships(rawMemberships);
      const preferredKey = loadWorkspaceSelection(active.user.id);
      const activeMembership = (preferredKey ? validMemberships.find((m) => membershipKey(m) === preferredKey) : undefined) ?? validMemberships[0];
      if (!activeMembership) {
        setRole(null); setMembership(null); setMemberships([]);
        saveWorkspaceSelection(null, null);
        if(rawMemberships.some((m) => m.account_status === 'suspended')) { setStatus('suspended'); return; }
        if(rawMemberships.some((m) => !!m.verified_at && m.account_status === 'active')) { setStatus('unsupported_role'); return; }
        const applications=await getMyApplications(active);
        const latest=applications[0];
        setStatus(latest?.status==='rejected'?'application_rejected':latest?.status==='more_information_required'?'more_information_required':'pending');
        return;
      }
      saveWorkspaceSelection(active.user.id, membershipKey(activeMembership));
      setMemberships(validMemberships);
      setRole(activeMembership.role); setMembership(activeMembership); setStatus('authenticated'); setMessage(null);
    } catch (error) {
      if (error instanceof AuthError && (error.status === 401 || error.code === 'invalid_token' || error.code === 'http_401' || error.message.toLowerCase().includes('jwt'))) {
        saveSession(null); saveWorkspaceSelection(null, null); setSession(null); setRole(null); setMembership(null); setMemberships([]); setStatus('signed_out'); setMessage('Your session expired. Sign in again to continue.');
      } else { setRole(null); setMembership(null); setMemberships([]); setStatus('account_check_failed'); setMessage('We could not verify your account status. Check your connection and try again.'); }
    }
  }, []);

  const selectMembership = useCallback((key: string) => {
    if (!session || status !== 'authenticated') return;
    const next = memberships.find((m) => membershipKey(m) === key && isActiveVerifiedMembership(m));
    if (!next) return;
    if (membership && membershipKey(membership) === membershipKey(next)) return;
    saveWorkspaceSelection(session.user.id, membershipKey(next));
    setMembership(next);
    setRole(next.role);
    invalidateOperationalQueries();
  }, [session, status, memberships, membership]);

  const signIn = useCallback(async (email: string, password: string) => {
    setMessage(null); setRecoveryPending(false); setStatus('loading');
    try { const next = await authSignIn(email, password); await inspectAccount(next); }
    catch (error) {
      setSession(null); setRole(null); setMembership(null); setMemberships([]); saveSession(null); setStatus('signed_out');
      if (error instanceof AuthError && /email not confirmed|email_not_confirmed/i.test(`${error.code} ${error.message}`)) {
        setStatus('unverified'); throw new AuthError('Check your inbox and verify your email before signing in.', 'email_not_confirmed');
      }
      throw error;
    }
  }, [inspectAccount]);

  const signOut = useCallback(async () => {
    const current = session;
    setStatus('signed_out'); setSession(null); setRole(null); setMembership(null); setMemberships([]); setMessage(null); setRecoveryPending(false); saveSession(null); saveWorkspaceSelection(null, null);
    if (current) { try { await authSignOut(current); } catch { /* local session is already cleared */ } }
  }, [session]);
  const reloadAccount = useCallback(async () => {
    if (session) await inspectAccount(session, true);
  }, [inspectAccount, session]);
  const acceptCallback = useCallback(async (accessToken: string, refreshToken: string, expiresIn: number, callbackType?: string) => {
    const isRecoveryCallback = callbackType === 'recovery';
    setRecoveryPending(isRecoveryCallback);
    const restored = await sessionFromCallback(accessToken, refreshToken, expiresIn, !isRecoveryCallback);
    await inspectAccount(restored);
  }, [inspectAccount]);
  const setNewPassword = useCallback(async (password: string) => {
    if (!session) throw new AuthError('This password reset link has expired. Request a new one.', 'session_missing');
    await passwordFromRecovery(session.access_token, password);
    setRecoveryPending(false);
    await signOut();
  }, [session, signOut]);

  useEffect(() => {
    if (!supabaseConfig.configured) return;
    let live = true;
    const start = async () => {
      let restored = loadSession();
      if (!restored) { setStatus('signed_out'); return; }
      try {
        if (restored.expires_at <= Math.floor(Date.now() / 1000) + 30) restored = await refreshSession(restored);
        if (live) await inspectAccount(restored);
      } catch {
        if (live) { saveSession(null); saveWorkspaceSelection(null, null); setSession(null); setRole(null); setMembership(null); setMemberships([]); setStatus('signed_out'); setMessage('Your session expired. Sign in again to continue.'); }
      }
    };
    void start();
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'cdarm.auth.session') { const next = loadSession(); if (next) void inspectAccount(next); else { setSession(null); setRole(null); setMembership(null); setMemberships([]); setStatus('signed_out'); } }
      else if (event.key === 'cdarm.auth.workspace') { const next = loadSession(); if (next) void inspectAccount(next, true); }
    };
    window.addEventListener('storage', onStorage);
    return () => { live = false; window.removeEventListener('storage', onStorage); };
  }, [inspectAccount]);

  useEffect(() => {
    if (!session || status !== 'authenticated' || recoveryPending) return;
    const delay = Math.max(10_000, session.expires_at * 1000 - Date.now() - 60_000);
    const timer = window.setTimeout(() => {
      void refreshSession(session).then(inspectAccount).catch(() => { saveSession(null); saveWorkspaceSelection(null, null); setSession(null); setRole(null); setMembership(null); setMemberships([]); setStatus('signed_out'); setMessage('Your session expired. Sign in again to continue.'); });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [session, status, recoveryPending, inspectAccount]);

  const value = useMemo(() => ({ status, session, role, membership, memberships, message, recoveryPending, signIn, signOut, reloadAccount, selectMembership, acceptCallback, setNewPassword }), [status, session, role, membership, memberships, message, recoveryPending, signIn, signOut, reloadAccount, selectMembership, acceptCallback, setNewPassword]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
