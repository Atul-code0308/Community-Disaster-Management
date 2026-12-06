-- Session 22: anonymous public-help intake through an Edge Function only; no anon table reads/writes.
begin;

alter table public.communities add column if not exists public_help_open boolean not null default false;
alter table public.help_requests add column if not exists requester_name text not null default '';
alter table public.help_requests add column if not exists people_affected integer not null default 1 check(people_affected between 1 and 10000);
alter table public.help_requests add column if not exists injury_information text not null default '';
alter table public.help_requests add column if not exists special_assistance text not null default '';
alter table public.help_requests add column if not exists location_latitude double precision;
alter table public.help_requests add column if not exists location_longitude double precision;
alter table public.help_requests add column if not exists public_reference text unique;
alter table public.help_requests add column if not exists tracking_token_hash text;
alter table public.help_requests add column if not exists idempotency_key text unique;
alter table public.help_requests add column if not exists public_status text not null default 'submitted'
  check(public_status in ('submitted','verified','team_assigned','on_the_way','provided'));
alter table public.help_requests add constraint help_location_coordinate_pair check(
  (location_latitude is null and location_longitude is null) or
  (location_latitude is not null and location_longitude is not null and
   location_latitude between -90 and 90 and location_longitude between -180 and 180)
);
alter table public.help_requests add constraint help_tracking_pair check(
  (public_reference is null and tracking_token_hash is null and idempotency_key is null) or
  (public_reference is not null and tracking_token_hash is not null and idempotency_key is not null)
);

create table public.help_request_documents(
  id uuid primary key default gen_random_uuid(), help_request_id uuid not null references public.help_requests(id) on delete cascade,
  storage_path text not null unique, content_type text not null check(content_type in ('image/jpeg','image/png','image/webp')),
  byte_size integer not null check(byte_size between 1 and 5242880), created_at timestamptz not null default now()
);
create table public.help_request_notifications(
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  help_request_id uuid not null references public.help_requests(id) on delete cascade,
  organization_id uuid not null, community_id uuid not null,
  created_at timestamptz not null default now(), read_at timestamptz,
  delivery_state text not null default 'pending' check(delivery_state in ('pending','sent','failed')),
  delivery_error text, delivered_at timestamptz,
  unique(user_id,help_request_id),
  foreign key(community_id,organization_id) references public.communities(id,organization_id)
);
create table public.public_help_rate_limits(
  fingerprint text not null, action text not null check(action in ('submit','track')),
  window_started_at timestamptz not null, request_count integer not null default 1,
  primary key(fingerprint,action)
);

alter table public.help_request_documents enable row level security;
alter table public.help_request_notifications enable row level security;
alter table public.public_help_rate_limits enable row level security;
create policy help_documents_select on public.help_request_documents for select to authenticated using(
  exists(select 1 from public.help_requests h where h.id=help_request_id and
    (app_private.is_coordinator(h.organization_id,h.community_id) or (h.assigned_team_id is not null and app_private.on_team(h.assigned_team_id))))
);
create policy help_documents_insert on public.help_request_documents for insert to authenticated with check(false);
create policy help_documents_update on public.help_request_documents for update to authenticated using(false) with check(false);
create policy help_documents_delete on public.help_request_documents for delete to authenticated using(false);
create policy help_notifications_select on public.help_request_notifications for select to authenticated using(
  user_id=auth.uid() and exists(select 1 from public.memberships m where m.user_id=auth.uid() and m.organization_id=help_request_notifications.organization_id
    and m.community_id=help_request_notifications.community_id and m.verified_at is not null and m.account_status='active'
    and (m.role='coordinator' or (m.role='coordinator_team' and exists(select 1 from public.membership_responsibilities r
      where r.membership_id=m.id and r.responsibility='review_applications'))))
);
create policy help_notifications_update on public.help_request_notifications for update to authenticated using(
  user_id=auth.uid() and exists(select 1 from public.memberships m where m.user_id=auth.uid() and m.organization_id=help_request_notifications.organization_id
    and m.community_id=help_request_notifications.community_id and m.verified_at is not null and m.account_status='active'
    and (m.role='coordinator' or (m.role='coordinator_team' and exists(select 1 from public.membership_responsibilities r
      where r.membership_id=m.id and r.responsibility='review_applications'))))
) with check(user_id=auth.uid());
create policy help_notifications_insert on public.help_request_notifications for insert to authenticated with check(false);
create policy help_notifications_delete on public.help_request_notifications for delete to authenticated using(false);
create policy help_rate_limits_select on public.public_help_rate_limits for select to authenticated using(false);
create policy help_rate_limits_insert on public.public_help_rate_limits for insert to authenticated with check(false);
create policy help_rate_limits_update on public.public_help_rate_limits for update to authenticated using(false) with check(false);
create policy help_rate_limits_delete on public.public_help_rate_limits for delete to authenticated using(false);

revoke all on public.help_request_documents,public.help_request_notifications,public.public_help_rate_limits from anon,authenticated;
grant select on public.help_request_documents,public.help_request_notifications to authenticated;
grant update(read_at) on public.help_request_notifications to authenticated;

-- Return only approved communities explicitly accepting anonymous emergency requests.
create function public.list_public_help_scopes() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('organization_id',o.id,'organization_name',o.name,'community_id',c.id,'community_name',c.name)
    order by o.name,c.name),'[]'::jsonb)
  from public.communities c join public.organizations o on o.id=c.organization_id
  where c.public_help_open and o.is_approved
$$;
revoke all on function public.list_public_help_scopes() from public;
grant execute on function public.list_public_help_scopes() to anon,authenticated;

-- Rate limit fingerprints are peppered in the Edge Function and this RPC is service-role only.
create function public.consume_public_help_rate_limit(p_fingerprint text,p_action text,p_limit integer default 10,p_window_seconds integer default 3600)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if length(p_fingerprint)<32 or length(p_fingerprint)>128 or p_action not in ('submit','track')
    or p_limit<1 or p_limit>100 or p_window_seconds<60 or p_window_seconds>86400 then return false; end if;
  insert into public.public_help_rate_limits(fingerprint,action,window_started_at,request_count)
    values(p_fingerprint,p_action,now(),1)
  on conflict(fingerprint,action) do update set
    request_count=case when public.public_help_rate_limits.window_started_at < now()-p_window_seconds*interval '1 second' then 1 else public.public_help_rate_limits.request_count+1 end,
    window_started_at=case when public.public_help_rate_limits.window_started_at < now()-p_window_seconds*interval '1 second' then now() else public.public_help_rate_limits.window_started_at end
  returning request_count into n;
  return n<=p_limit;
end $$;
revoke all on function public.consume_public_help_rate_limit(text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.consume_public_help_rate_limit(text,text,integer,integer) to service_role;

-- Tracking requires both the unguessable token hash and reference. Response is intentionally location/contact free.
create function public.track_public_help_request(p_reference text,p_token_hash text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('reference',h.public_reference,'status',h.public_status,'submitted_at',h.created_at,
    'type',h.request_type,'urgency',h.urgency,'people_affected',h.people_affected)
  from public.help_requests h where h.public_reference=p_reference and h.tracking_token_hash=p_token_hash
$$;
revoke all on function public.track_public_help_request(text,text) from public,anon,authenticated;
grant execute on function public.track_public_help_request(text,text) to service_role;

-- Queue an in-app/email alert for active coordinators and coordinator-team members granted review responsibility.
create function app_private.notify_public_help_request() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.help_request_notifications(user_id,help_request_id,organization_id,community_id)
    select m.user_id,new.id,new.organization_id,new.community_id from public.memberships m
    where m.organization_id=new.organization_id and m.community_id=new.community_id and m.verified_at is not null and m.account_status='active'
      and (m.role='coordinator' or (m.role='coordinator_team' and exists(select 1 from public.membership_responsibilities r
        where r.membership_id=m.id and r.responsibility='review_applications')))
    on conflict(user_id,help_request_id) do nothing;
  return new;
end $$;
revoke all on function app_private.notify_public_help_request() from public,anon,authenticated;
create trigger notify_public_help_request after insert on public.help_requests for each row execute function app_private.notify_public_help_request();

create function app_private.sync_public_help_status() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.public_status := case new.stage when 'received' then 'submitted' when 'verified' then 'verified'
    when 'team_assigned' then 'team_assigned' when 'on_the_way' then 'on_the_way' when 'provided' then 'provided' else new.public_status end;
  return new;
end $$;
revoke all on function app_private.sync_public_help_status() from public,anon,authenticated;
create trigger sync_public_help_status before insert or update on public.help_requests for each row execute function app_private.sync_public_help_status();

-- Service-role Edge Function operations have no end-user JWT; use a stable system actor for audit rows.
create or replace function app_private.audit_sensitive() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_community uuid; v_id text;
begin
 if TG_OP='DELETE' then v_org:=old.organization_id; v_community:=old.community_id; v_id:=old.id::text;
 elsif TG_OP='INSERT' then v_org:=new.organization_id; v_community:=new.community_id; v_id:=new.id::text;
 else v_org:=new.organization_id; v_community:=new.community_id; v_id:=new.id::text; end if;
 insert into public.audit_log(actor_id,action,entity_table,entity_id,organization_id,community_id,before_data,after_data)
 values(coalesce(auth.uid(),'00000000-0000-0000-0000-000000000000'::uuid),TG_OP,TG_TABLE_NAME,v_id,v_org,v_community,
   case when TG_OP<>'INSERT' then to_jsonb(old) end,case when TG_OP<>'DELETE' then to_jsonb(new) end);
 return coalesce(new,old);
end $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('help-request-photos','help-request-photos',false,5242880,array['image/jpeg','image/png','image/webp'])
  on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
create policy help_photos_select on storage.objects for select to authenticated using(
  bucket_id='help-request-photos' and exists(select 1 from public.help_request_documents d join public.help_requests h on h.id=d.help_request_id
    where d.storage_path=name and (app_private.is_coordinator(h.organization_id,h.community_id) or (h.assigned_team_id is not null and app_private.on_team(h.assigned_team_id))))
);
create policy help_photos_insert on storage.objects for insert to authenticated with check(false);
create policy help_photos_update on storage.objects for update to authenticated using(false) with check(false);
create policy help_photos_delete on storage.objects for delete to authenticated using(false);

commit;
