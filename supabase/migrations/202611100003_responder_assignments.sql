-- Session 24. Existing associations are not evidence that a task was accepted.
begin;
alter table public.teams add column verification_status text not null default 'pending' check(verification_status in ('pending','approved','suspended'));
alter table public.teams add column availability text not null default 'off_duty' check(availability in ('available','busy','off_duty'));
alter table public.teams add column updated_at timestamptz not null default now();
alter table public.teams add column verified_by uuid references auth.users(id);
-- Preserve only approvals with an existing approved rescue application for this leader/scope.
update public.teams t set verification_status='approved' where exists(select 1 from public.verification_applications a
 where a.applicant_id=t.leader_id and a.organization_id=t.organization_id and a.community_id=t.community_id and a.requested_role='rescue_team' and a.status='approved');
create table public.volunteer_profiles (
 membership_id uuid primary key references public.memberships(id), skills text[] not null default '{}',
 service_area text not null default '', availability text not null default 'off_duty' check(availability in ('available','busy','off_duty')),
 updated_at timestamptz not null default now(), check(cardinality(skills)<=30),check(length(service_area)<=500)
);
insert into public.volunteer_profiles(membership_id) select id from public.memberships where role='volunteer';
update public.volunteer_profiles v set skills=coalesce((select array(select left(value,100) from jsonb_array_elements_text(
 case when jsonb_typeof(a.application_details->'skills')='array' then a.application_details->'skills' else '[]'::jsonb end) limit 30)
 from public.verification_applications a join public.memberships m on m.id=v.membership_id
 where a.applicant_id=m.user_id and a.organization_id=m.organization_id and a.community_id=m.community_id and a.requested_role='volunteer' and a.status='approved' order by a.created_at desc limit 1),'{}'),
 service_area=coalesce((select left(a.application_details->>'service_area',500) from public.verification_applications a join public.memberships m on m.id=v.membership_id
 where a.applicant_id=m.user_id and a.organization_id=m.organization_id and a.community_id=m.community_id and a.requested_role='volunteer' and a.status='approved' order by a.created_at desc limit 1),'');
create function app_private.init_volunteer_profile() returns trigger language plpgsql security definer set search_path='' as $$
declare details jsonb;
begin if new.role='volunteer' then
 select application_details into details from public.verification_applications where applicant_id=new.user_id and organization_id=new.organization_id and community_id=new.community_id and requested_role='volunteer' and status='approved' order by created_at desc limit 1;
 insert into public.volunteer_profiles(membership_id,skills,service_area) values(new.id,
 array(select left(value,100) from jsonb_array_elements_text(case when jsonb_typeof(details->'skills')='array' then details->'skills' else '[]'::jsonb end) limit 30),coalesce(left(details->>'service_area',500),'')) on conflict do nothing;
 end if;return new;end $$;
create trigger init_volunteer_profile after insert on public.memberships for each row execute function app_private.init_volunteer_profile();
revoke all on function app_private.init_volunteer_profile() from public,anon,authenticated;

create table public.operational_assignments (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id), community_id uuid not null,
 incident_id uuid references public.incidents(id), help_request_id uuid references public.help_requests(id),
 team_id uuid references public.teams(id), volunteer_id uuid references auth.users(id),
 priority text not null check(priority in ('critical','high','medium','low')), instructions text not null check(length(trim(instructions)) between 10 and 4000),
 status text not null default 'offered' check(status in ('offered','accepted','in_progress','completed','declined','cancelled')),
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 version integer not null default 1, completion_note text not null default '',
 foreign key(community_id,organization_id) references public.communities(id,organization_id),
 foreign key(team_id,organization_id,community_id) references public.teams(id,organization_id,community_id),
 check(num_nonnulls(incident_id,help_request_id)=1),check(num_nonnulls(team_id,volunteer_id)=1)
);
create unique index one_active_rescue_task on public.operational_assignments(team_id) where status in ('offered','accepted','in_progress');
create unique index one_active_volunteer_task on public.operational_assignments(volunteer_id) where status in ('offered','accepted','in_progress');
create index assignment_scope on public.operational_assignments(organization_id,community_id,updated_at desc,id);
create index assignment_incident on public.operational_assignments(incident_id);
create index assignment_help on public.operational_assignments(help_request_id);
create table public.assignment_history (
 id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.operational_assignments(id),
 actor_id uuid references auth.users(id), status text not null, note text not null default '', created_at timestamptz not null default now(),
 details jsonb not null default '{}'
);
create index assignment_history_parent on public.assignment_history(assignment_id,created_at);
alter table public.operational_assignments enable row level security;
alter table public.assignment_history enable row level security;
alter table public.volunteer_profiles enable row level security;
revoke all on public.operational_assignments,public.assignment_history,public.volunteer_profiles from public,anon,authenticated;

create function app_private.assignment_actor(p_org uuid,p_community uuid,p_team uuid,p_volunteer uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select (p_volunteer=auth.uid() and app_private.has_role(p_org,p_community,array['volunteer']::public.app_role[])) or
 (p_team is not null and exists(select 1 from public.teams t where t.id=p_team and t.organization_id=p_org and t.community_id=p_community and t.verification_status='approved')
 and app_private.on_team(p_team) and app_private.has_role(p_org,p_community,array['rescue_team','team_member']::public.app_role[]))
$$;
revoke all on function app_private.assignment_actor(uuid,uuid,uuid,uuid) from public,anon,authenticated;
create function app_private.assignment_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.assignment_history(assignment_id,actor_id,status,note,details)
 values(new.id,auth.uid(),new.status,new.completion_note,jsonb_build_object('priority',new.priority,'instructions',new.instructions,'version',new.version));
 return new;
end $$;
revoke all on function app_private.assignment_event() from public,anon,authenticated;
create trigger assignment_event after insert or update on public.operational_assignments for each row execute function app_private.assignment_event();

-- Lock identity rows so concurrent offers/availability changes serialize. Unique active-task indexes are the final backstop.
create function app_private.offer_task(p_id uuid,p_org uuid,p_community uuid,p_incident uuid,p_help uuid,p_team uuid,p_volunteer uuid,p_priority text,p_instructions text)
returns uuid language plpgsql security definer set search_path='' as $$
declare t public.teams; v public.volunteer_profiles; m public.memberships; existing public.operational_assignments;
begin
 if not app_private.is_coordinator(p_org,p_community) then raise exception 'Not authorized' using errcode='42501'; end if;
 if num_nonnulls(p_team,p_volunteer)<>1 or num_nonnulls(p_incident,p_help)<>1 then raise exception 'Select one target and responder' using errcode='22023'; end if;
 if p_team is not null then
 select * into t from public.teams where id=p_team and organization_id=p_org and community_id=p_community for update;
 if not found or t.verification_status<>'approved' or not exists(select 1 from public.team_members tm join public.memberships mem on mem.user_id=tm.user_id
 where tm.team_id=t.id and mem.organization_id=p_org and mem.community_id=p_community and mem.role='rescue_team' and mem.verified_at is not null and mem.account_status='active') then
 raise exception 'Team is not approved for operations' using errcode='22023'; end if;
 else
 select * into m from public.memberships where user_id=p_volunteer and organization_id=p_org and community_id=p_community and role='volunteer' for update;
 if not found or m.verified_at is null or m.account_status<>'active' then raise exception 'Volunteer is not eligible' using errcode='22023'; end if;
 select * into v from public.volunteer_profiles where membership_id=m.id for update;
 end if;
 select * into existing from public.operational_assignments where (team_id=p_team or volunteer_id=p_volunteer) and status in ('offered','accepted','in_progress') for update;
 if found then
 if existing.incident_id is not distinct from p_incident and existing.help_request_id is not distinct from p_help then return existing.id; end if;
 raise exception 'Responder already has an active assignment' using errcode='22023'; end if;
 if (p_team is not null and t.availability<>'available') or (p_volunteer is not null and v.availability is distinct from 'available') then
 raise exception 'Responder is not available' using errcode='22023'; end if;
 insert into public.operational_assignments(id,organization_id,community_id,incident_id,help_request_id,team_id,volunteer_id,priority,instructions,created_by)
 values(p_id,p_org,p_community,p_incident,p_help,p_team,p_volunteer,p_priority,p_instructions,auth.uid());
 return p_id;
end $$;
revoke all on function app_private.offer_task(uuid,uuid,uuid,uuid,uuid,uuid,uuid,text,text) from public,anon,authenticated;

create function public.create_assignment(p_id uuid,p_kind text,p_target uuid,p_team uuid,p_volunteer uuid,p_priority text,p_instructions text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare org uuid; community uuid; current_status text; task uuid; previous public.operational_assignments; link uuid;
begin
 if p_kind='incident' then select organization_id,community_id,workflow_status into org,community,current_status from public.incidents where id=p_target for update;
 elsif p_kind='help' then select organization_id,community_id,stage into org,community,current_status from public.help_requests where id=p_target for update;
 else raise exception 'Invalid target type' using errcode='22023'; end if;
 if org is null or not app_private.is_coordinator(org,community) then raise exception 'Not authorized' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,24));
 select * into previous from public.operational_assignments where id=p_id;
 if found then
 if previous.created_by=auth.uid() and previous.incident_id is not distinct from (case when p_kind='incident' then p_target end)
 and previous.help_request_id is not distinct from (case when p_kind='help' then p_target end) and previous.team_id is not distinct from p_team
 and previous.volunteer_id is not distinct from p_volunteer and previous.priority=p_priority and previous.instructions=p_instructions then return to_jsonb(previous); end if;
 raise exception 'Submission identifier already used' using errcode='22023'; end if;
 if current_status in ('resolved','closed','provided') then raise exception 'This operation is finished' using errcode='22023'; end if;
 if p_instructions is null or length(trim(p_instructions)) not between 10 and 4000 or p_priority is null or p_priority not in ('critical','high','medium','low') then
 raise exception 'Invalid priority or instructions' using errcode='22023'; end if;
 -- A matrix exposes one rescue team per operation; reject a second active team rather than hide it.
 if p_team is not null and exists(select 1 from public.operational_assignments where (incident_id=p_target or help_request_id=p_target) and team_id is not null and team_id<>p_team and status in ('offered','accepted','in_progress')) then
 raise exception 'Cancel the current rescue assignment first' using errcode='22023'; end if;
 task:=app_private.offer_task(p_id,org,community,case when p_kind='incident' then p_target end,case when p_kind='help' then p_target end,p_team,p_volunteer,p_priority,p_instructions);
 if task<>p_id then raise exception 'An active task for this responder already exists' using errcode='22023'; end if;
 if p_kind='incident' then update public.incidents set team_id=coalesce(p_team,team_id),updated_at=clock_timestamp() where id=p_target;
 else update public.help_requests set assigned_team_id=coalesce(p_team,assigned_team_id),updated_at=clock_timestamp() where id=p_target;end if;
 select id into link from public.response_links where incident_id=case when p_kind='incident' then p_target end or help_request_id=case when p_kind='help' then p_target end;
 if link is null then insert into public.response_links(incident_id,help_request_id) values(case when p_kind='incident' then p_target end,case when p_kind='help' then p_target end) returning id into link;end if;
 if p_volunteer is not null then update public.response_links set volunteer_ids=array(select distinct unnest(volunteer_ids||p_volunteer)),updated_at=clock_timestamp() where id=link;end if;
 select * into previous from public.operational_assignments where id=task;return to_jsonb(previous);
end $$;

-- Field actions update only their own task, never the incident resolution or another user's permissions.
create function public.update_assignment(p_id uuid,p_version integer,p_status text,p_note text default '',p_priority text default null,p_instructions text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.operational_assignments; coordinator boolean;
begin
 select * into a from public.operational_assignments where id=p_id;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 -- Shared target-first lock order matches creation and matrix transactions.
 if a.incident_id is not null then perform 1 from public.incidents where id=a.incident_id for update;
 else perform 1 from public.help_requests where id=a.help_request_id for update;end if;
 select * into a from public.operational_assignments where id=p_id for update;
 coordinator:=app_private.is_coordinator(a.organization_id,a.community_id);
 if not coordinator and not coalesce(app_private.assignment_actor(a.organization_id,a.community_id,a.team_id,a.volunteer_id),false) then raise exception 'Not authorized' using errcode='42501';end if;
 if a.version is distinct from p_version then raise exception 'Assignment changed; reload' using errcode='40001';end if;
 if length(coalesce(p_note,''))>2000 then raise exception 'Note too long' using errcode='22023';end if;
 if p_status is null or not ((coordinator and a.status in ('offered','accepted','in_progress') and p_status in (a.status,'cancelled')) or
 (coordinator and a.status='in_progress' and p_status='completed') or
 (not coordinator and ((a.status='offered' and p_status in ('accepted','declined')) or (a.status='accepted' and p_status='in_progress') or (a.status='in_progress' and p_status='completed')))) then
 raise exception 'Invalid assignment transition' using errcode='22023';end if;
 if p_status in ('completed','declined','cancelled') and length(trim(coalesce(p_note,'')))<3 then raise exception 'Add an outcome or reason' using errcode='22023';end if;
 if not coordinator and (p_priority is not null or p_instructions is not null) then raise exception 'Only coordinators may edit instructions or priority' using errcode='42501';end if;
 if p_instructions is not null and length(trim(p_instructions)) not between 10 and 4000 then raise exception 'Invalid instructions' using errcode='22023';end if;
 update public.operational_assignments set status=p_status,priority=coalesce(p_priority,priority),instructions=coalesce(p_instructions,instructions),
 completion_note=coalesce(p_note,''),version=version+1,updated_at=clock_timestamp() where id=p_id returning * into a;
 -- Refresh incident/request last-updated without claiming dispatch, progress or resolution.
 if a.incident_id is not null then
 update public.incidents set updated_at=clock_timestamp() where id=a.incident_id;
 else update public.help_requests set updated_at=clock_timestamp() where id=a.help_request_id;end if;
 return to_jsonb(a);
end $$;

create function public.save_responder_profile(p_community uuid,p_team uuid,p_skills text[],p_area text,p_availability text)
returns void language plpgsql security definer set search_path='' as $$
declare t public.teams;m public.memberships;
begin
 if p_availability is null or p_availability not in ('available','busy','off_duty') or p_area is null or length(p_area)>500 or cardinality(p_skills)>30
 or exists(select 1 from unnest(p_skills)s where length(s)>100) then raise exception 'Invalid profile' using errcode='22023';end if;
 if p_team is not null then
 select * into t from public.teams where id=p_team and community_id=p_community for update;
 if not found or not app_private.has_role(t.organization_id,t.community_id,array['rescue_team']::public.app_role[]) or t.leader_id is distinct from auth.uid() or not app_private.on_team(t.id) then raise exception 'Only the active team leader may edit this profile' using errcode='42501';end if;
 update public.teams set capabilities=coalesce(p_skills,'{}'),operating_area=p_area,availability=p_availability,updated_at=clock_timestamp() where id=t.id;
 else
 select * into m from public.memberships where user_id=auth.uid() and community_id=p_community and role='volunteer' and verified_at is not null and account_status='active' for update;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 insert into public.volunteer_profiles(membership_id,skills,service_area,availability) values(m.id,coalesce(p_skills,'{}'),p_area,p_availability)
 on conflict(membership_id) do update set skills=excluded.skills,service_area=excluded.service_area,availability=excluded.availability,updated_at=clock_timestamp();
 end if;
end $$;

create function public.review_rescue_team(p_team uuid,p_status text) returns void language plpgsql security definer set search_path='' as $$
declare t public.teams;
begin
 select * into t from public.teams where id=p_team for update;
 if not found or not app_private.is_coordinator(t.organization_id,t.community_id) then raise exception 'Not authorized' using errcode='42501';end if;
 if p_status is null or p_status not in ('approved','suspended') then raise exception 'Invalid verification status' using errcode='22023';end if;
 if p_status='approved' and not exists(select 1 from public.team_members tm join public.memberships m on m.user_id=tm.user_id where tm.team_id=t.id
 and m.organization_id=t.organization_id and m.community_id=t.community_id and m.role='rescue_team' and m.verified_at is not null and m.account_status='active') then
 raise exception 'Team requires an approved active rescue member' using errcode='22023';end if;
 update public.teams set verification_status=p_status,verified_by=auth.uid(),updated_at=clock_timestamp() where id=t.id;
end $$;
create trigger audit_team after insert or update or delete on public.teams for each row execute function app_private.audit_sensitive();

-- Updating the parent timestamp from a responder task must not use the earlier field-stage guard.
-- Direct client UPDATE privileges remain revoked by Session 23. RPCs perform all authorization.
create or replace function app_private.guard_incident_update() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if app_private.is_coordinator(old.organization_id,old.community_id) then return new;end if;
 if (to_jsonb(new)-'updated_at')=(to_jsonb(old)-'updated_at') then return new;end if;
 raise exception 'Use authorized incident workflow' using errcode='42501';
end $$;
create or replace function app_private.guard_help_update() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if app_private.is_coordinator(old.organization_id,old.community_id) then return new;end if;
 if (to_jsonb(new)-'updated_at')=(to_jsonb(old)-'updated_at') then return new;end if;
 raise exception 'Use authorized help workflow' using errcode='42501';
end $$;
revoke all on function public.create_assignment(uuid,text,uuid,uuid,uuid,text,text),public.update_assignment(uuid,integer,text,text,text,text),
 public.save_responder_profile(uuid,uuid,text[],text,text),public.review_rescue_team(uuid,text) from public,anon;
grant execute on function public.create_assignment(uuid,text,uuid,uuid,uuid,text,text),public.update_assignment(uuid,integer,text,text,text,text),
 public.save_responder_profile(uuid,uuid,text[],text,text),public.review_rescue_team(uuid,text) to authenticated;
commit;
