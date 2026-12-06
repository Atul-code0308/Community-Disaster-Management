-- Session 23. Apply after Session 22. No production seed records.
begin;
alter table public.incidents add column title text not null default '';
alter table public.incidents add column reference_number text unique;
alter table public.incidents add column reported_at timestamptz not null default now();
alter table public.incidents add column latitude double precision;
alter table public.incidents add column longitude double precision;
alter table public.incidents add column assistance text not null default '';
alter table public.incidents add column reporter_details jsonb not null default '{}';
alter table public.incidents add column workflow_status text not null default 'submitted'
 check(workflow_status in ('submitted','under_review','confirmed','assigned','in_progress','resolved','closed'));
alter table public.incidents add column priority text check(priority in ('critical','high','medium','low'));
alter table public.incidents drop constraint incidents_people_affected_check;
alter table public.incidents add check(people_affected between 0 and 100000);
alter table public.incidents add check((latitude is null and longitude is null) or
 (latitude is not null and longitude is not null and latitude between -90 and 90 and longitude between -180 and 180));
update public.incidents set reference_number='INC-'||id::text, title=coalesce(nullif(public_summary,''),'Incident'),
 workflow_status=case status when 'reported' then 'submitted' when 'verified' then 'confirmed' when 'prioritized' then 'confirmed'
 when 'team_assigned' then 'assigned' when 'resolved' then 'resolved' else 'in_progress' end;
alter table public.incidents alter column reference_number set not null;
alter table public.incidents alter column reference_number set default 'INC-'||gen_random_uuid()::text;
alter table public.help_requests add column priority text check(priority in ('critical','high','medium','low'));

create table public.response_links (
 id uuid primary key default gen_random_uuid(), incident_id uuid unique references public.incidents(id),
 help_request_id uuid unique references public.help_requests(id), shelter_id uuid references public.shelters(id),
 volunteer_ids uuid[] not null default '{}', updated_at timestamptz not null default now(),
 check(num_nonnulls(incident_id,help_request_id)=1)
);
create table public.response_allocations (
 id uuid primary key default gen_random_uuid(), link_id uuid not null references public.response_links(id),
 resource_id uuid not null references public.resource_inventory(id), quantity integer not null check(quantity>0),
 updated_at timestamptz not null default now(), unique(link_id,resource_id)
);
create table public.response_history (
 id uuid primary key default gen_random_uuid(), incident_id uuid references public.incidents(id),
 help_request_id uuid references public.help_requests(id), actor_id uuid references auth.users(id),
 status text not null, note text not null default '', details jsonb not null default '{}', created_at timestamptz not null default now(),
 check(num_nonnulls(incident_id,help_request_id)=1)
);
create index response_history_incident on public.response_history(incident_id,created_at);
create index response_history_help on public.response_history(help_request_id,created_at);
create index incidents_scope_updated on public.incidents(organization_id,community_id,updated_at desc,id);
create index help_scope_updated on public.help_requests(organization_id,community_id,updated_at desc,id);
create table public.incident_documents (
 id uuid primary key default gen_random_uuid(), incident_id uuid not null references public.incidents(id),
 storage_path text not null unique, name text not null, created_at timestamptz not null default now()
);
create index incident_documents_parent on public.incident_documents(incident_id);
alter table public.response_links enable row level security;
alter table public.response_allocations enable row level security;
alter table public.response_history enable row level security;
alter table public.incident_documents enable row level security;
-- Only vetted RPCs expose these tables. History has no client mutation path.
revoke all on public.response_links,public.response_allocations,public.response_history,public.incident_documents from public,anon,authenticated;
-- Prevent bypassing workflow, actor, idempotency and initial status checks through REST.
revoke insert,update on public.incidents from authenticated;
revoke update(updated_at,description,status) on public.incidents from authenticated;
revoke update(stage,updated_at) on public.help_requests from authenticated;

create function app_private.can_read_incident(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.incidents i where i.id=p_id and
 app_private.has_role(i.organization_id,i.community_id,enum_range(null::public.app_role)) and
 (i.reporter_id=auth.uid() or app_private.is_coordinator(i.organization_id,i.community_id) or
 (i.team_id is not null and app_private.on_team(i.team_id))))
$$;
revoke all on function app_private.can_read_incident(uuid) from public,anon;
grant execute on function app_private.can_read_incident(uuid) to authenticated;
drop policy incidents_select on public.incidents;
create policy incidents_select on public.incidents for select to authenticated using(app_private.can_read_incident(id));

create function app_private.record_response_history() returns trigger language plpgsql security definer set search_path='' as $$
declare s text; previous text;
begin
 if TG_TABLE_NAME='incidents' then s:=new.workflow_status; if TG_OP='UPDATE' then previous:=old.workflow_status; end if;
 else s:=new.public_status; if TG_OP='UPDATE' then previous:=old.public_status; end if; end if;
 if TG_OP='INSERT' or s is distinct from previous then
 insert into public.response_history(incident_id,help_request_id,actor_id,status)
 values(case when TG_TABLE_NAME='incidents' then new.id end,case when TG_TABLE_NAME='help_requests' then new.id end,auth.uid(),s);
 end if;
 return new;
end $$;
revoke all on function app_private.record_response_history() from public,anon,authenticated;
create trigger response_incident_history after insert or update on public.incidents for each row execute function app_private.record_response_history();
create trigger response_help_history after insert or update on public.help_requests for each row execute function app_private.record_response_history();
insert into public.response_history(incident_id,status,note) select id,workflow_status,'Imported current state; earlier history was not recorded.' from public.incidents;
insert into public.response_history(help_request_id,status,note) select id,public_status,'Imported current state; earlier history was not recorded.' from public.help_requests;

create function public.submit_incident(p_id uuid,p_community uuid,p_report jsonb,p_documents jsonb default '[]')
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.communities; i public.incidents; d jsonb;
begin
 select * into c from public.communities where id=p_community;
 if auth.uid() is null or not found or not app_private.has_role(c.organization_id,c.id,enum_range(null::public.app_role)) then
 raise exception 'Not authorized' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 select * into i from public.incidents where id=p_id;
 if found then
 if i.reporter_id=auth.uid() and i.community_id=p_community then return to_jsonb(i); end if;
 raise exception 'Identifier conflict' using errcode='42501'; end if;
 if length(trim(coalesce(p_report->>'title',''))) not between 3 and 150 or
 length(trim(coalesce(p_report->>'description',''))) not between 20 and 5000 or
 length(trim(coalesce(p_report->>'location',''))) not between 3 and 500 or
 length(coalesce(p_report->>'assistance',''))>2000 or
 coalesce(p_report->>'category','') not in ('flood','fire','earthquake','landslide','severe_weather','road_accident','building_collapse','medical','other') or
 jsonb_typeof(p_documents)<>'array' or jsonb_array_length(p_documents)>5 or
 jsonb_typeof(coalesce(p_report->'contact','{}'))<>'object' or length(coalesce(p_report->'contact','{}')::text)>2000 then
 raise exception 'Invalid incident fields' using errcode='22023'; end if;
 if coalesce(p_report#>>'{contact,phone}','')<>'' and
 (length(regexp_replace(p_report#>>'{contact,phone}','[^0-9]','','g')) not between 7 and 15 or
 p_report#>>'{contact,phone}' !~ '^[+0-9 ().-]+$') then raise exception 'Invalid phone' using errcode='22023'; end if;
 if coalesce(p_report#>>'{contact,email}','')<>'' and p_report#>>'{contact,email}' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
 raise exception 'Invalid email' using errcode='22023'; end if;
 if (p_report->>'reported_at')::timestamptz is null or (p_report->>'reported_at')::timestamptz>now()+interval '5 minutes' then
 raise exception 'Invalid reported time' using errcode='22023'; end if;
 insert into public.incidents(id,organization_id,community_id,reporter_id,title,category,severity,public_summary,description,
 precise_location,latitude,longitude,reported_at,people_affected,assistance,reporter_details)
 values(p_id,c.organization_id,c.id,auth.uid(),trim(p_report->>'title'),p_report->>'category',p_report->>'severity',trim(p_report->>'title'),
 trim(p_report->>'description'),trim(p_report->>'location'),(p_report->>'latitude')::double precision,(p_report->>'longitude')::double precision,
 (p_report->>'reported_at')::timestamptz,(p_report->>'people_affected')::integer,coalesce(p_report->>'assistance',''),coalesce(p_report->'contact','{}')) returning * into i;
 for d in select value from jsonb_array_elements(p_documents) loop
 if not exists(select 1 from storage.objects o where o.bucket_id='incident-attachments' and o.name=d->>'path'
 and (storage.foldername(o.name))[1]=auth.uid()::text and (storage.foldername(o.name))[2]=p_id::text) then
 raise exception 'Attachment unavailable' using errcode='22023'; end if;
 insert into public.incident_documents(incident_id,storage_path,name) values(i.id,d->>'path',left(d->>'name',255));
 end loop;
 return to_jsonb(i);
end $$;
revoke all on function public.submit_incident(uuid,uuid,jsonb,jsonb) from public,anon;
grant execute on function public.submit_incident(uuid,uuid,jsonb,jsonb) to authenticated;

-- Atomic coordinator decision. Expected timestamp prevents overwriting another operator.
create function public.manage_response(p_kind text,p_id uuid,p_expected timestamptz,p_status text,p_priority text,
 p_team uuid,p_volunteers uuid[],p_shelter uuid,p_note text default '',p_resource uuid default null,p_quantity integer default 0)
returns void language plpgsql security definer set search_path='' as $$
declare org uuid; community uuid; previous text; stamp timestamptz; link uuid; old_quantity integer; stock integer; volunteer uuid;
begin
 if p_kind='incident' then
 select organization_id,community_id,workflow_status,updated_at into org,community,previous,stamp from public.incidents where id=p_id for update;
 elsif p_kind='help' then
 select organization_id,community_id,stage,updated_at into org,community,previous,stamp from public.help_requests where id=p_id for update;
 else raise exception 'Invalid record type' using errcode='22023'; end if;
 if org is null or not app_private.is_coordinator(org,community) then raise exception 'Not authorized' using errcode='42501'; end if;
 if stamp is distinct from p_expected then raise exception 'Record changed; reload before saving' using errcode='40001'; end if;
 if p_priority is null or p_priority not in ('critical','high','medium','low') or length(coalesce(p_note,''))>2000 then raise exception 'Invalid priority or note' using errcode='22023'; end if;
 if p_status is null or (p_status<>previous and not(case when p_kind='incident' then
 (previous='submitted' and p_status='under_review') or (previous='under_review' and p_status='confirmed') or
 (previous='confirmed' and p_status='assigned') or (previous='assigned' and p_status='in_progress') or
 (previous='in_progress' and p_status='resolved') or (previous='resolved' and p_status='closed')
 else (previous='received' and p_status='verified') or (previous='verified' and p_status='team_assigned') or
 (previous='team_assigned' and p_status='on_the_way') or (previous='on_the_way' and p_status='provided') end)) then
 raise exception 'Invalid status transition' using errcode='22023'; end if;
 if p_team is not null and not exists(select 1 from public.teams t join public.team_members tm on tm.team_id=t.id
 join public.memberships m on m.user_id=tm.user_id and m.organization_id=org and m.community_id=community
 where t.id=p_team and t.organization_id=org and t.community_id=community and m.role='rescue_team' and m.verified_at is not null and m.account_status='active') then
 raise exception 'Choose a team with a verified active rescue member in this community' using errcode='22023'; end if;
 if p_status in ('assigned','in_progress','team_assigned','on_the_way') and p_team is null and coalesce(cardinality(p_volunteers),0)=0 then
 raise exception 'An active assignment is required' using errcode='22023'; end if;
 if p_kind='help' and p_status in ('team_assigned','on_the_way') and p_team is null then raise exception 'Help progress requires a rescue team' using errcode='22023'; end if;
 if coalesce(cardinality(p_volunteers),0)>50 then raise exception 'Too many volunteers' using errcode='22023'; end if;
 foreach volunteer in array coalesce(p_volunteers,'{}') loop
 if not exists(select 1 from public.memberships m where m.user_id=volunteer and m.organization_id=org and m.community_id=community
 and m.role='volunteer' and m.verified_at is not null and m.account_status='active') then raise exception 'Ineligible volunteer' using errcode='22023'; end if;
 end loop;
 if p_shelter is not null and not exists(select 1 from public.shelters where id=p_shelter and organization_id=org and community_id=community and status<>'closed') then
 raise exception 'Shelter unavailable' using errcode='22023'; end if;
 select id into link from public.response_links where (p_kind='incident' and incident_id=p_id) or (p_kind='help' and help_request_id=p_id);
 if link is null then insert into public.response_links(incident_id,help_request_id) values(case when p_kind='incident' then p_id end,case when p_kind='help' then p_id end) returning id into link; end if;
 update public.response_links set volunteer_ids=coalesce(p_volunteers,'{}'),shelter_id=p_shelter,updated_at=clock_timestamp() where id=link;
 if p_resource is not null then
 if p_quantity is null or p_quantity<0 then raise exception 'Invalid quantity' using errcode='22023'; end if;
 select quantity into stock from public.resource_inventory where id=p_resource and organization_id=org and community_id=community for update;
 if not found then raise exception 'Resource unavailable' using errcode='22023'; end if;
 select quantity into old_quantity from public.response_allocations where link_id=link and resource_id=p_resource;
 old_quantity:=coalesce(old_quantity,0);
 if p_quantity>stock+old_quantity then raise exception 'Insufficient inventory' using errcode='22023'; end if;
 update public.resource_inventory set quantity=quantity+old_quantity-p_quantity,updated_at=clock_timestamp() where id=p_resource;
 if p_quantity=0 then delete from public.response_allocations where link_id=link and resource_id=p_resource;
 else insert into public.response_allocations(link_id,resource_id,quantity) values(link,p_resource,p_quantity)
 on conflict(link_id,resource_id) do update set quantity=excluded.quantity,updated_at=clock_timestamp(); end if;
 end if;
 if p_kind='incident' then
 update public.incidents set workflow_status=p_status,priority=p_priority,team_id=p_team,updated_at=clock_timestamp(),
 status=case p_status when 'submitted' then 'reported' when 'under_review' then 'reported' when 'confirmed' then 'verified'
 when 'assigned' then 'team_assigned' when 'in_progress' then 'responding' else 'resolved' end where id=p_id;
 if p_team is not null then insert into public.incident_assignments(incident_id,team_id,assigned_by) values(p_id,p_team,auth.uid()); end if;
 else update public.help_requests set stage=p_status,priority=p_priority,assigned_team_id=p_team,updated_at=clock_timestamp() where id=p_id; end if;
 insert into public.response_history(incident_id,help_request_id,actor_id,status,note,details) values(
 case when p_kind='incident' then p_id end,case when p_kind='help' then p_id end,auth.uid(),p_status,
 'Coordination update. '||coalesce(p_note,'')||case when p_resource is not null then ' Resource quantity: '||p_quantity::text else '' end,
 jsonb_build_object('priority',p_priority,'team_id',p_team,'volunteer_ids',p_volunteers,'shelter_id',p_shelter,'resource_id',p_resource,'quantity',p_quantity));
end $$;
revoke all on function public.manage_response(text,uuid,timestamptz,text,text,uuid,uuid[],uuid,text,uuid,integer) from public,anon;
grant execute on function public.manage_response(text,uuid,timestamptz,text,text,uuid,uuid[],uuid,text,uuid,integer) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('incident-attachments','incident-attachments',false,10485760,array['image/jpeg','image/png','application/pdf'])
 on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=excluded.allowed_mime_types;
create policy incident_files_insert on storage.objects for insert to authenticated with check(bucket_id='incident-attachments' and
 (storage.foldername(name))[1]=auth.uid()::text and exists(select 1 from public.memberships m where m.user_id=auth.uid() and m.verified_at is not null and m.account_status='active') and
 not exists(select 1 from public.incidents i where i.id::text=(storage.foldername(name))[2]));
create function app_private.can_read_incident_file(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.incident_documents d where d.storage_path=p_path and app_private.can_read_incident(d.incident_id))
$$;
revoke all on function app_private.can_read_incident_file(text) from public,anon;
grant execute on function app_private.can_read_incident_file(text) to authenticated;
create policy incident_files_select on storage.objects for select to authenticated using(bucket_id='incident-attachments' and app_private.can_read_incident_file(name));
commit;
