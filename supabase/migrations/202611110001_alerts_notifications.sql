-- Session 26: scoped alerts, owned notifications, acknowledgements and transactional producers.
begin;
create function app_private.active_member(o uuid,c uuid,u uuid default auth.uid()) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.memberships where user_id=u and organization_id=o and community_id=c and verified_at is not null and account_status='active') $$;
create table public.emergency_alerts (
 id uuid primary key, organization_id uuid not null references public.organizations(id), community_id uuid not null references public.communities(id),
 title text not null check(length(title) between 3 and 160),description text not null check(length(description) between 10 and 6000),
 category text not null check(length(category) between 2 and 80),severity text not null check(severity in ('critical','high','moderate','low','informational')),
 affected_location text not null check(length(affected_location) between 2 and 300),latitude double precision,longitude double precision,
 issuing_authority text not null check(length(issuing_authority) between 2 and 200),created_by uuid not null references auth.users(id),
 status text not null default 'draft' check(status in ('draft','published','closed','expired')),version integer not null default 1,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),expires_at timestamptz,
 check((latitude is null)=(longitude is null)),check(latitude between -90 and 90),check(longitude between -180 and 180),
 check(expires_at is null or expires_at>created_at)
);
create index alerts_scope_time on public.emergency_alerts(community_id,updated_at desc,id);
create table public.alert_acknowledgements (
 alert_id uuid not null references public.emergency_alerts(id),user_id uuid not null references auth.users(id),version integer not null,acknowledged_at timestamptz not null default now(),primary key(alert_id,user_id)
);
create table public.alert_history (
 id uuid primary key default gen_random_uuid(),alert_id uuid not null references public.emergency_alerts(id),actor_id uuid references auth.users(id),version integer not null,status text not null,snapshot jsonb not null,created_at timestamptz not null default now(),unique(alert_id,version)
);
create table public.user_notifications (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),organization_id uuid not null references public.organizations(id),community_id uuid not null references public.communities(id),
 category text not null check(category in ('assignment','incident','help_request','alert','resource','shelter','message','registration')),
 title text not null,body text not null,href text not null check(href like '/%' and href not like '//%'),event_key text not null,read_at timestamptz,created_at timestamptz not null default now(),unique(user_id,event_key)
);
create index notifications_owner_time on public.user_notifications(user_id,created_at desc,id);
create index notifications_unread on public.user_notifications(user_id) where read_at is null;
alter table public.emergency_alerts enable row level security;
alter table public.alert_acknowledgements enable row level security;
alter table public.alert_history enable row level security;
alter table public.user_notifications enable row level security;
create policy alerts_read on public.emergency_alerts for select to authenticated using (
 app_private.active_member(organization_id,community_id) and (status<>'draft' or app_private.is_coordinator(organization_id,community_id)));
create policy notifications_read on public.user_notifications for select to authenticated using(user_id=auth.uid() and (category='registration' or app_private.active_member(organization_id,community_id)));
revoke all on public.emergency_alerts,public.alert_acknowledgements,public.alert_history,public.user_notifications from anon,authenticated;
grant select on public.emergency_alerts,public.user_notifications to authenticated;

create function public.save_emergency_alert(p_id uuid,p_community uuid,p_version integer,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a public.emergency_alerts; o uuid; next_status text; e timestamptz;
begin
 select organization_id into o from public.communities where id=p_community;
 if o is null or not app_private.is_coordinator(o,p_community) then raise exception 'Coordinator permission required' using errcode='42501';end if;
 -- Serialize both first insert retries and edits for this UUID.
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,26));
 select * into a from public.emergency_alerts where id=p_id for update;
 if found then
  if a.community_id<>p_community then raise exception 'Not authorized' using errcode='42501';end if;
  if p_version is null or a.version<>p_version then raise exception 'Reload the alert before saving' using errcode='40001';end if;
 elsif p_version is not null then raise exception 'Alert not found' using errcode='22023';end if;
 next_status:=p_data->>'status';e:=nullif(p_data->>'expires_at','')::timestamptz;
 if next_status is null or next_status not in ('draft','published','closed','expired') or
 (a.id is null and next_status not in ('draft','published')) or
 (a.status='draft' and next_status not in ('draft','published')) or (a.status='published' and next_status='draft') or (a.status in ('closed','expired') and next_status<>a.status) or
 (a.status='published' and a.expires_at<=now() and next_status='published') or
 (next_status='published' and e<=now()) then raise exception 'Invalid alert transition or expiration' using errcode='22023';end if;
 if a.id is null then
  insert into public.emergency_alerts(id,organization_id,community_id,title,description,category,severity,affected_location,latitude,longitude,issuing_authority,created_by,status,expires_at)
  values(p_id,o,p_community,btrim(p_data->>'title'),btrim(p_data->>'description'),btrim(p_data->>'category'),p_data->>'severity',btrim(p_data->>'affected_location'),nullif(p_data->>'latitude','')::float8,nullif(p_data->>'longitude','')::float8,btrim(p_data->>'issuing_authority'),auth.uid(),next_status,e) returning * into a;
 else
  update public.emergency_alerts set title=btrim(p_data->>'title'),description=btrim(p_data->>'description'),category=btrim(p_data->>'category'),severity=p_data->>'severity',affected_location=btrim(p_data->>'affected_location'),latitude=nullif(p_data->>'latitude','')::float8,longitude=nullif(p_data->>'longitude','')::float8,issuing_authority=btrim(p_data->>'issuing_authority'),status=next_status,expires_at=e,version=version+1,updated_at=clock_timestamp() where id=p_id returning * into a;
 end if;
 return to_jsonb(a);
end $$;
create function public.list_emergency_alerts(p_community uuid,p_page integer default 1,p_search text default '',p_severity text default '',p_category text default '',p_status text default '',p_location text default '',p_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o uuid;result jsonb;
begin
 select organization_id into o from public.communities where id=p_community;
 if not coalesce(app_private.active_member(o,p_community),false) then raise exception 'Not authorized' using errcode='42501';end if;
 with visible as (
 select a.*,case when status='published' and expires_at<=now() then 'expired' else status end effective_status,
 exists(select 1 from public.alert_acknowledgements k where k.alert_id=a.id and k.user_id=auth.uid() and k.version=a.version) acknowledged
 from public.emergency_alerts a where community_id=p_community and (status<>'draft' or app_private.is_coordinator(o,p_community))
 ), filtered as(select * from visible where (p_id is null or id=p_id) and (p_search='' or strpos(lower(title||' '||description),lower(left(p_search,200)))>0) and (p_severity='' or severity=p_severity) and (p_category='' or category=p_category) and (p_status='' or effective_status=p_status) and (p_location='' or strpos(lower(affected_location),lower(left(p_location,200)))>0)),
 page as(select * from filtered order by case when effective_status='published' and severity='critical' then 0 else 1 end,updated_at desc,id limit 20 offset (greatest(1,least(coalesce(p_page,1),100000))-1)*20)
 select jsonb_build_object('total',(select count(*) from filtered),'records',coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb)) into result;
 return result;
end $$;
create function public.acknowledge_alert(p_id uuid,p_version integer) returns void language plpgsql security definer set search_path='' as $$
declare a public.emergency_alerts;
begin
 select * into a from public.emergency_alerts where id=p_id for share;
 if not found or not app_private.active_member(a.organization_id,a.community_id) or a.status<>'published' or a.expires_at<=now() then raise exception 'Alert not available' using errcode='42501';end if;
 if a.version<>p_version then raise exception 'Alert updated; read the latest version' using errcode='40001';end if;
 insert into public.alert_acknowledgements(alert_id,user_id,version) values(p_id,auth.uid(),p_version) on conflict(alert_id,user_id) do update set version=excluded.version,acknowledged_at=clock_timestamp();
end $$;
create function public.list_notifications(p_page integer default 1,p_category text default '',p_unread boolean default false) returns jsonb
language sql stable security invoker set search_path='' as $$
 with visible as(select * from public.user_notifications where user_id=auth.uid()),
 filtered as(select * from visible where (p_category='' or category=p_category) and (not p_unread or read_at is null)),
 page as(select * from filtered order by created_at desc,id limit 20 offset (greatest(1,least(coalesce(p_page,1),100000))-1)*20)
 select jsonb_build_object('unread',(select count(*) from visible where read_at is null),'total',(select count(*) from filtered),'records',coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb)) $$;
create function public.set_notification_read(p_id uuid,p_read boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.user_notifications set read_at=case when p_read then coalesce(read_at,clock_timestamp()) else null end where id=p_id and user_id=auth.uid() and (category='registration' or app_private.active_member(organization_id,community_id));
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
end $$;
-- Internal only: recipients are selected by trusted source triggers, never supplied by browsers.
create function app_private.notify(o uuid,c uuid,recipients uuid[],cat text,heading text,link text,event text) returns void language sql security definer set search_path='' as $$
 insert into public.user_notifications(user_id,organization_id,community_id,category,title,body,href,event_key)
 select distinct u,o,c,cat,heading,'Open the record for the latest authorized details.',link,event from unnest(recipients) u
 where u is not null and (cat='registration' or app_private.active_member(o,c,u)) on conflict(user_id,event_key) do nothing $$;
create function app_private.coordinators(o uuid,c uuid) returns uuid[] language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(distinct user_id),'{}') from public.memberships where organization_id=o and community_id=c and role='coordinator' and verified_at is not null and account_status='active' $$;
create function app_private.alert_event() returns trigger language plpgsql security definer set search_path='' as $$
declare recipients uuid[];
begin
 insert into public.alert_history(alert_id,actor_id,version,status,snapshot) values(new.id,auth.uid(),new.version,new.status,to_jsonb(new));
 if new.status<>'draft' then
 select array_agg(distinct user_id) into recipients from public.memberships where organization_id=new.organization_id and community_id=new.community_id and verified_at is not null and account_status='active';
 perform app_private.notify(new.organization_id,new.community_id,recipients,'alert',initcap(new.severity)||' emergency alert · '||new.status,'/alerts?alert='||new.id,'alert:'||new.id||':'||new.version);
 end if;return new;
end $$;
create trigger alert_event after insert or update on public.emergency_alerts for each row execute function app_private.alert_event();
-- Expiration remains enforced in reads even when no scheduler is available. Optional trusted cron sweep persists status/events.
create function public.expire_emergency_alerts() returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin update public.emergency_alerts set status='expired',version=version+1,updated_at=clock_timestamp() where status='published' and expires_at<=now();get diagnostics n=row_count;return n;end $$;
revoke all on function public.expire_emergency_alerts() from public,anon,authenticated;
grant execute on function public.expire_emergency_alerts() to service_role;

-- Protected direct operational messages: separate from the existing demonstration chat.
create table public.operational_messages (
 id uuid primary key,organization_id uuid not null references public.organizations(id),community_id uuid not null references public.communities(id),sender_id uuid not null references auth.users(id),recipient_id uuid not null references auth.users(id),body text not null check(length(body) between 1 and 4000),created_at timestamptz not null default now(),check(sender_id<>recipient_id)
);
create index operational_message_participants on public.operational_messages(recipient_id,created_at desc);
alter table public.operational_messages enable row level security;
revoke all on public.operational_messages from anon,authenticated;
grant select on public.operational_messages to authenticated;
create policy message_read on public.operational_messages for select to authenticated using((sender_id=auth.uid() or recipient_id=auth.uid()) and app_private.active_member(organization_id,community_id));
create function public.send_operational_message(p_id uuid,p_community uuid,p_recipient uuid,p_body text) returns uuid language plpgsql security definer set search_path='' as $$
declare o uuid;existing public.operational_messages;
begin
 select organization_id into o from public.communities where id=p_community;
 if not app_private.active_member(o,p_community) or not app_private.active_member(o,p_community,p_recipient) or auth.uid()=p_recipient then raise exception 'Not authorized' using errcode='42501';end if;
 -- A direct message must involve a coordinator; no arbitrary lateral directory/message access.
 if not app_private.is_coordinator(o,p_community) and not (p_recipient=any(app_private.coordinators(o,p_community))) then raise exception 'Coordinator conversation required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,26));
 select * into existing from public.operational_messages where id=p_id;
 if found then
 if existing.sender_id<>auth.uid() or existing.recipient_id<>p_recipient or existing.body<>btrim(p_body) or existing.community_id<>p_community then raise exception 'Message conflict' using errcode='22023';end if;
 return p_id;end if;
 insert into public.operational_messages values(p_id,o,p_community,auth.uid(),p_recipient,btrim(p_body),now());
 perform app_private.notify(o,p_community,array[p_recipient],'message','New operational message','/notifications?message='||p_id,'message:'||p_id);return p_id;
end $$;
create function public.get_operational_message(p_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$select to_jsonb(m) from public.operational_messages m where id=p_id$$;
create function public.message_recipients(p_community uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',coalesce(p.display_name,'Community member'),'role',m.role)),'[]'::jsonb)
 from public.memberships m left join public.profiles p on p.user_id=m.user_id where m.community_id=p_community and m.user_id<>auth.uid() and m.verified_at is not null and m.account_status='active' and app_private.active_member(m.organization_id,m.community_id) and (app_private.is_coordinator(m.organization_id,m.community_id) or m.role='coordinator') $$;

-- Only the two sanitized, RLS-protected tables are published; no message bodies or private incident records.
do $$begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  alter publication supabase_realtime add table public.emergency_alerts,public.user_notifications;
 end if;
end $$;
revoke all on function app_private.active_member(uuid,uuid,uuid),app_private.notify(uuid,uuid,uuid[],text,text,text,text),app_private.coordinators(uuid,uuid),app_private.alert_event() from public,anon,authenticated;
grant execute on function app_private.active_member(uuid,uuid,uuid) to authenticated;
revoke all on function public.save_emergency_alert(uuid,uuid,integer,jsonb),public.list_emergency_alerts(uuid,integer,text,text,text,text,text,uuid),public.acknowledge_alert(uuid,integer),public.list_notifications(integer,text,boolean),public.set_notification_read(uuid,boolean),public.send_operational_message(uuid,uuid,uuid,text),public.get_operational_message(uuid),public.message_recipients(uuid) from public,anon;
grant execute on function public.save_emergency_alert(uuid,uuid,integer,jsonb),public.list_emergency_alerts(uuid,integer,text,text,text,text,text,uuid),public.acknowledge_alert(uuid,integer),public.list_notifications(integer,text,boolean),public.set_notification_read(uuid,boolean),public.send_operational_message(uuid,uuid,uuid,text),public.get_operational_message(uuid),public.message_recipients(uuid) to authenticated;
commit;
