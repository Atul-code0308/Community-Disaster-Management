import {usePersistentNotifications} from './NotificationContext';
import {incidentDemoMode} from '@/lib/incidentBackend';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { Dropdown, EmptyState, StatusBadge, useDropdownClose } from '@/components/ui';
import { useNotifications, type NotificationItem } from '@/hooks/useNotifications';
import { useNow } from '@/hooks/useNow';
import { STATUS_META } from '@/lib/status';
import { useCommunity } from './CommunityContext';

/** Bell menu: what needs attention in this community right now. Choose what appears in Settings. */
function DemoNotificationMenu() {
  const { community } = useCommunity();
  const now = useNow(60_000);
  const items = useNotifications(community.id, now);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const unread = items.filter((i) => !seen.has(i.id)).length;

  return (
    <Dropdown
      kind="popover"
      label={unread ? `Notifications, ${unread} unread` : 'Notifications, none unread'}
      triggerClassName="icon-btn icon-btn--bordered"
      panelClassName="dropdown__panel--wide notification-menu-panel"
      trigger={<>
        <Bell size={20} aria-hidden="true" />
        {unread > 0 && <span className="notif-count" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
      </>}
    >
      <Panel items={items} seen={seen} unread={unread} onMarkAll={() => setSeen(new Set(items.map((i) => i.id)))} />
    </Dropdown>
  );
}

function Panel({ items, seen, unread, onMarkAll }: { items: NotificationItem[]; seen: ReadonlySet<string>; unread: number; onMarkAll: () => void }) {
  const close = useDropdownClose();
  return (
    <>
      <div className="dropdown__head notif-head">
        <h2>Notifications</h2>
        {unread > 0 && <button type="button" className="btn btn--ghost btn--sm" onClick={onMarkAll}>Mark all as read</button>}
      </div>
      {items.length === 0 ? (
        <EmptyState icon={<Bell size={22} />} title="You're all caught up" description="Nothing needs your attention right now. New alerts, requests and messages will appear here." />
      ) : (
        <ul className="notif-list">
          {items.map((i) => (
            <li key={i.id}>
              <Link to={i.to} className="notif-item" onClick={close}>
                <span className="notif-item__top">
                  <StatusBadge status={i.tone} label={STATUS_META[i.tone].label} size="sm" />
                  {!seen.has(i.id) && <span className="notif-item__new">New</span>}
                </span>
                <span className="notif-item__title">{i.title}</span>
                <span className="notif-item__detail">{i.detail}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="notif-foot"><Link to="/settings" onClick={close}>Notification settings</Link> · Demo data</p>
    </>
  );
}

export function NotificationMenu(){
 const {data,error,loading}=usePersistentNotifications();
 if(incidentDemoMode)return <DemoNotificationMenu/>;
 const unread=data?.unread??0;
 return <Dropdown kind="popover" label={error?'Notifications unavailable':loading?'Notifications, loading':`Notifications, ${unread} unread`} triggerClassName="icon-btn icon-btn--bordered" panelClassName="dropdown__panel--wide notification-menu-panel" trigger={<><Bell size={20}/>{unread>0&&<span className="notif-count">{unread>99?'99+':unread}</span>}</>}>
 <LivePanel unread={unread} loading={loading} error={error}/></Dropdown>;
}
function LivePanel({unread,loading,error}:{unread:number;loading:boolean;error?:string}){const close=useDropdownClose();return <div className="dropdown__head"><h2>Notifications</h2>{error?<p role="alert">Notifications unavailable. Open the center to retry.</p>:<p role="status">{loading?'Checking notifications…':`${unread} unread database notifications`}</p>}<Link to="/notifications" onClick={close}>Open notification center</Link></div>;}
