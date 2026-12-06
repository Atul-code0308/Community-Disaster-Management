-- Session 20: server-controlled role applications, approval history, and a restricted bootstrap path.
begin;

alter table public.organizations add column if not exists is_approved boolean not null default false;
alter table public.organizations add column if not exists application_open boolean not null default false;
alter table public.communities add column if not exists application_open boolean not null default false;
alter table public.teams add column if not exists accepting_members boolean not null default false;
alter table public.teams add column if not exists capabilities text[] not null default '{}';
alter table public.teams add column if not exists operating_area text not null default '';
alter table public.teams add column if not exists leader_id uuid references auth.users(id);
alter table public.shelters add column if not exists is_approved boolean not null default false;
alter table public.verification_applications add column if not exists contact_name text not null default '';
alter table public.verification_applications add column if not exists application_details jsonb not null default '{}';
alter table public.verification_applications add column if not exists shelter_id uuid references public.shelters(id);

alter table public.verification_applications drop constraint if exists verification_applications_status_check;
update public.verification_applications set status=case status
  when 'pending' then 'submitted' when 'more_info' then 'more_information_required' else status end;
alter table public.verification_applications alter column status set default 'submitted';
alter table public.verification_applications add constraint verification_applications_status_check
  check(status in ('submitted','under_review','approved','rejected','more_information_required'));

create table public.application_history (
  id uuid primary key default gen_random_uuid(), application_id uuid not null references public.verification_applications(id) on delete cascade,
  actor_id uuid references auth.users(id), status text not null,
  note text, assigned_responsibilities text[] not null default '{}', created_at timestamptz not null default now(),
  check(status in ('submitted','under_review','approved','rejected','more_information_required'))
);
create table public.membership_responsibilities (
  id uuid primary key default gen_random_uuid(), membership_id uuid not null references public.memberships(id) on delete cascade,
  responsibility text not null check(responsibility in ('review_applications','manage_alerts','assign_teams','coordinate_resources','manage_shelters')),
  granted_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
  unique(membership_id,responsibility)
);
create table public.registration_rate_limits (
  fingerprint text primary key, window_started_at timestamptz not null, request_count integer not null default 1
);

alter table public.application_history enable row level security;
alter table public.membership_responsibilities enable row level security;
alter table public.registration_rate_limits enable row level security;

drop policy if exists applications_insert on public.verification_applications;
create policy applications_insert on public.verification_applications for insert to authenticated with check(false);
drop policy if exists applications_update on public.verification_applications;
create policy applications_update on public.verification_applications for update to authenticated using(false) with check(false);
drop policy if exists applications_delete on public.verification_applications;
create policy applications_delete on public.verification_applications for delete to authenticated using(false);
revoke insert,update,delete on public.verification_applications from authenticated,anon;
revoke insert,update,delete on public.verification_documents from authenticated,anon;
drop policy if exists documents_insert on public.verification_documents;
create policy documents_insert on public.verification_documents for insert to authenticated with check(false);
drop policy if exists documents_delete on public.verification_documents;
create policy documents_delete on public.verification_documents for delete to authenticated using(false);
revoke execute on function public.review_verification(uuid,text,text) from public,anon,authenticated;

create policy application_history_select on public.application_history for select to authenticated using(
  exists(select 1 from public.verification_applications a where a.id=application_id and
    (a.applicant_id=auth.uid() or app_private.is_coordinator(a.organization_id,a.community_id)))
);
create policy application_history_insert on public.application_history for insert to authenticated with check(false);
create policy application_history_update on public.application_history for update to authenticated using(false) with check(false);
create policy application_history_delete on public.application_history for delete to authenticated using(false);
create policy responsibilities_select on public.membership_responsibilities for select to authenticated using(
  exists(select 1 from public.memberships m where m.id=membership_id and
    (m.user_id=auth.uid() or app_private.is_coordinator(m.organization_id,m.community_id)))
);
create policy responsibilities_insert on public.membership_responsibilities for insert to authenticated with check(false);
create policy responsibilities_update on public.membership_responsibilities for update to authenticated using(false) with check(false);
create policy responsibilities_delete on public.membership_responsibilities for delete to authenticated using(false);
create policy registration_limits_select on public.registration_rate_limits for select to authenticated using(false);
create policy registration_limits_insert on public.registration_rate_limits for insert to authenticated with check(false);
create policy registration_limits_update on public.registration_rate_limits for update to authenticated using(false) with check(false);
create policy registration_limits_delete on public.registration_rate_limits for delete to authenticated using(false);
grant select on public.application_history,public.membership_responsibilities to authenticated;

-- Only sanitized, explicitly opened application scopes are visible to the public registration form.
create function public.list_registration_options() returns jsonb language sql stable security definer set search_path = '' as $$
 select jsonb_build_object(
  'scopes', coalesce((select jsonb_agg(jsonb_build_object('organization_id',o.id,'organization_name',o.name,'community_id',c.id,'community_name',c.name)
    order by o.name,c.name) from public.organizations o join public.communities c on c.organization_id=o.id
    where o.is_approved and o.application_open and c.application_open), '[]'::jsonb),
  'teams', coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'organization_id',t.organization_id,'community_id',t.community_id)
    order by t.name) from public.teams t join public.organizations o on o.id=t.organization_id join public.communities c on c.id=t.community_id
    where t.accepting_members and o.is_approved and o.application_open and c.application_open), '[]'::jsonb),
  'shelters', coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'organization_id',s.organization_id,'community_id',s.community_id)
    order by s.name) from public.shelters s join public.organizations o on o.id=s.organization_id join public.communities c on c.id=s.community_id
    where s.is_approved and s.manager_id is null and o.is_approved and o.application_open and c.application_open), '[]'::jsonb)
 )
$$;
revoke all on function public.list_registration_options() from public;
grant execute on function public.list_registration_options() to anon,authenticated;

create function public.consume_registration_rate_limit(p_fingerprint text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if length(p_fingerprint)<32 or length(p_fingerprint)>128 then return false; end if;
  insert into public.registration_rate_limits(fingerprint,window_started_at,request_count)
    values(p_fingerprint,now(),1)
  on conflict(fingerprint) do update set
    request_count=case when public.registration_rate_limits.window_started_at < now()-interval '1 hour' then 1 else public.registration_rate_limits.request_count+1 end,
    window_started_at=case when public.registration_rate_limits.window_started_at < now()-interval '1 hour' then now() else public.registration_rate_limits.window_started_at end
  returning request_count into n;
  return n<=5;
end $$;
revoke all on function public.consume_registration_rate_limit(text) from public,anon,authenticated;
grant execute on function public.consume_registration_rate_limit(text) to service_role;

create function public.review_account_application(
  p_application uuid,p_decision text,p_note text default null,p_assigned_responsibilities text[] default '{}'
) returns void language plpgsql security definer set search_path = '' as $$
declare a public.verification_applications; m public.memberships; v_team uuid; v_n integer;
begin
  select * into a from public.verification_applications where id=p_application for update;
  if not found or not app_private.is_coordinator(a.organization_id,a.community_id) or a.applicant_id=auth.uid() then
    raise exception 'not authorized to review this application' using errcode='42501';
  end if;
  if a.requested_role='coordinator' then raise exception 'coordinator role requires trusted bootstrap provisioning' using errcode='42501'; end if;
  if p_decision not in ('under_review','approved','rejected','more_information_required') then raise exception 'invalid application decision'; end if;
  if a.status='approved' or a.status='rejected' then raise exception 'application is already closed'; end if;
  if a.requested_role<>'coordinator_team' and coalesce(array_length(p_assigned_responsibilities,1),0)>0 then raise exception 'responsibilities only apply to coordinator team accounts'; end if;
  if exists(select 1 from unnest(p_assigned_responsibilities) r where r not in ('review_applications','manage_alerts','assign_teams','coordinate_resources','manage_shelters')) then raise exception 'invalid responsibility'; end if;
  if a.requested_role='coordinator_team' and exists(
    select 1 from unnest(p_assigned_responsibilities) as req(value)
    where not exists(select 1 from jsonb_array_elements_text(coalesce(a.application_details->'responsibilities','[]'::jsonb)) as applied(value) where applied.value=req.value)
  ) then raise exception 'assigned responsibility was not requested'; end if;
  update public.verification_applications set status=p_decision,decided_by=auth.uid(),decided_at=now(),decision_note=p_note where id=p_application;
  insert into public.application_history(application_id,actor_id,status,note,assigned_responsibilities)
    values(a.id,auth.uid(),p_decision,p_note,p_assigned_responsibilities);
  if p_decision<>'approved' then return; end if;

  if a.requested_role='shelter_manager' then
    update public.shelters set manager_id=a.applicant_id,updated_at=now()
      where id=a.shelter_id and organization_id=a.organization_id and community_id=a.community_id and is_approved and manager_id is null;
    get diagnostics v_n=row_count; if v_n<>1 then raise exception 'shelter is no longer available'; end if;
  elsif a.requested_role='team_member' then
    v_team:=nullif(a.application_details->>'team_id','')::uuid;
    if v_team is null or not exists(select 1 from public.teams t where t.id=v_team and t.organization_id=a.organization_id and t.community_id=a.community_id) then
      raise exception 'selected team is no longer available';
    end if;
  elsif a.requested_role='rescue_team' then
    if nullif(trim(a.application_details->>'team_name'),'') is null then raise exception 'rescue team name is required'; end if;
    insert into public.teams(organization_id,community_id,name,capabilities,operating_area,leader_id,accepting_members)
    values(a.organization_id,a.community_id,trim(a.application_details->>'team_name'),
      array(select jsonb_array_elements_text(coalesce(a.application_details->'capabilities','[]'::jsonb))),
      coalesce(a.application_details->>'operating_area',''),a.applicant_id,false) returning id into v_team;
  end if;

  insert into public.memberships(user_id,organization_id,community_id,role,verified_at)
    values(a.applicant_id,a.organization_id,a.community_id,a.requested_role,now()) returning * into m;
  if a.requested_role in ('team_member','rescue_team') then
    insert into public.team_members(team_id,user_id,organization_id,community_id)
      values(v_team,a.applicant_id,a.organization_id,a.community_id);
  elsif a.requested_role='coordinator_team' then
    insert into public.membership_responsibilities(membership_id,responsibility,granted_by)
      select m.id,r,auth.uid() from unnest(p_assigned_responsibilities) r;
  end if;
end $$;
revoke all on function public.review_account_application(uuid,text,text,text[]) from public,anon;
grant execute on function public.review_account_application(uuid,text,text,text[]) to authenticated;

-- Initial coordinator grant is a one-time operator action; it is never callable with anon/authenticated keys.
create function public.bootstrap_initial_coordinator(p_user uuid,p_organization uuid,p_community uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if exists(select 1 from public.memberships where role='coordinator' and account_status='active' and verified_at is not null) then
    raise exception 'initial coordinator has already been provisioned';
  end if;
  if not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null) then raise exception 'user must have a confirmed Auth account'; end if;
  insert into public.memberships(user_id,organization_id,community_id,role,verified_at)
    values(p_user,p_organization,p_community,'coordinator',now()) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.bootstrap_initial_coordinator(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.bootstrap_initial_coordinator(uuid,uuid,uuid) to service_role;

commit;
