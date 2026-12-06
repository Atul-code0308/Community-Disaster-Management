import { Check, ChevronDown, MapPin } from 'lucide-react';
import { Dropdown, DropdownItem, DropdownLabel } from '@/components/ui';
import { useCommunity } from './CommunityContext';

export function CommunitySelector() {
  const { community, communities, setCommunityId } = useCommunity();
  return (
    <Dropdown
      label={`Community: ${community.name}. Change community`}
      align="start"
      triggerClassName="community-btn"
      trigger={<>
        <MapPin size={18} aria-hidden="true" />
        <span className="community-btn__text"><span className="community-btn__name">{community.name}</span><span className="community-btn__region">{community.region}</span></span>
        <ChevronDown size={16} aria-hidden="true" />
      </>}
    >
      <DropdownLabel>Switch community</DropdownLabel>
      {communities.map((c) => (
        <DropdownItem key={c.id} selected={c.id === community.id} icon={c.id === community.id ? <Check size={18} aria-hidden="true" /> : <span className="dropdown__spacer" />} onClick={() => setCommunityId(c.id)}>
          {c.name} <span className="dropdown__meta">{c.region}</span>
        </DropdownItem>
      ))}
    </Dropdown>
  );
}
