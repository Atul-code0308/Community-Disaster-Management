import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { can, isRole, type Permission, type Role } from '@/lib/roles';
import { useAuth } from './AuthContext';

interface RoleCtx { role: Role; can(permission: Permission): boolean; memberId(communityId: string): string | undefined }
const Ctx = createContext<RoleCtx | null>(null);

/** Role and identity are hydrated from Supabase Auth + protected memberships; callers cannot select either value. */
export function RoleProvider({ children }: { children: ReactNode }) {
  const { role, session } = useAuth();
  const value = useMemo<RoleCtx | null>(() => isRole(role) ? {
    role: role as Role, can: (permission) => can(role as Role, permission), memberId: () => session?.user.id,
  } : null, [role, session?.user.id]);
  if (!value) return <main className="auth-wait" role="alert">Access denied. This account has no approved operational role.</main>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRole() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useRole must be used inside <RoleProvider>');
  return ctx;
}
