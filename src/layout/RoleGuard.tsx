import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { EmptyState } from '@/components/ui';
import { PageContainer } from './PageContainer';
import { useRole } from './RoleContext';
import { NAV_ITEMS, isAllowed } from './navigation';
import { ROLE_META } from '@/lib/roles';

/** Blocks a route the current role may not open (the menu already hides it; this covers typed URLs, bookmarks and old links). */
export function RoleGuard({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { role } = useRole();
  const item = NAV_ITEMS.find((n) => n.path === pathname);
  if (isAllowed(item, role)) return <>{children}</>;
  return (
    <PageContainer title={item?.label ?? 'Restricted'} description="This page is not part of your role.">
      <EmptyState level={2} icon={<Lock size={28} />} title="Coordinator access only"
        description={`${item?.label ?? 'This page'} contains coordinator controls. You are signed in as ${ROLE_META[role].label.toLowerCase()}, so your Dashboard shows what is assigned to your team. Contact your coordinator through Messages if you need a decision.`}
        action={<Link to="/" className="btn btn--primary btn--md">Back to my dashboard</Link>} />
    </PageContainer>
  );
}
