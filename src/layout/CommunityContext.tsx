import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

export interface Community { id: string; name: string; region: string }

/** PLACEHOLDER data — replace with API-backed communities in a later session. */
export const COMMUNITIES: Community[] = [
  { id: 'riverside', name: 'Riverside District', region: 'Zone A' },
  { id: 'hillcrest', name: 'Hillcrest Neighborhood', region: 'Zone B' },
  { id: 'harbor', name: 'Harbor Town', region: 'Zone C' },
];

interface Ctx { community: Community; setCommunityId: (id: string) => void; communities: Community[] }
const CommunityCtx = createContext<Ctx | null>(null);

/** Selected community/location; pages can call useCommunity() to scope their data. */
export function CommunityProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState(COMMUNITIES[0].id);
  const value = useMemo<Ctx>(() => ({ community: COMMUNITIES.find((c) => c.id === id) ?? COMMUNITIES[0], setCommunityId: setId, communities: COMMUNITIES }), [id]);
  return <CommunityCtx.Provider value={value}>{children}</CommunityCtx.Provider>;
}

export function useCommunity() {
  const ctx = useContext(CommunityCtx);
  if (!ctx) throw new Error('useCommunity must be used inside <CommunityProvider>');
  return ctx;
}
