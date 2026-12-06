-- Session 18: trusted identity, tenant-scoped authorization, and auditable operations.
-- Apply only after reviewing the assumptions in SECURITY.md against the live project.
begin;

create extension if not exists pgcrypto;
create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;
grant usage on schema app_private to authenticated;

create type public.app_role as enum ('coordinator','team_member','volunteer','shelter_manager','resource_provider','requester');
create table public.organizations (
  id uuid primary key default gen_random_uuid(), name text not null,
  created_at timestamptz not null default now()
);
create table public.communities (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id),
  name text not null, created_at timestamptz not null default now(), unique(id,organization_id)
);
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '', created_at timestamptz not null default now()
);
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  community_id uuid references public.communities(id) on delete cascade,
  role public.app_role not null,
  verified_at timestamptz,
  foreign key(community_id,organization_id) references public.communities(id,organization_id),
  check ((role='coordinator' and community_id is not null) or role<>'coordinator')
);
create unique index memberships_scope_unique on public.memberships(user_id,organization_id,role,coalesce(community_id,'00000000-0000-0000-0000-000000000000'::uuid));
create table public.teams (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id),
  community_id uuid not null, name text not null, created_at timestamptz not null default now(),
  foreign key(community_id,organization_id) references public.communities(id,organization_id), unique(id,organization_id,community_id)
);
create table public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid not null, community_id uuid not null,
  primary key(team_id,user_id),
  foreign key(team_id,organization_id,community_id) references public.teams(id,organization_id,community_id)
);
create table public.incidents (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id), community_id uuid not null,
  reporter_id uuid references auth.users(id), team_id uuid references public.teams(id),
  category text not null, severity text not null check(severity in ('critical','high','medium','low')),
  status text not null default 'reported' check(status in ('reported','verified','prioritized','team_assigned','responding','on_site','assistance_provided','resolved')),
  public_summary text not null default '', precise_location text, description text not null default '',
  people_affected integer not null default 1 check(people_affected>0), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key(community_id,organization_id) references public.communities(id,organization_id),
  foreign key(team_id,organization_id,community_id) references public.teams(id,organization_id,community_id)
);
create table public.help_requests (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id), community_id uuid not null,
  requester_id uuid references auth.users(id), assigned_team_id uuid references public.teams(id),
  request_type text not null, urgency text not null check(urgency in ('critical','high','medium','low')),
  stage text not null default 'received' check(stage in ('received','verified','team_assigned','on_the_way','provided')),
  public_summary text not null default '', precise_location text, phone text, emergency_contacts jsonb not null default '[]',
  description text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key(community_id,organization_id) references public.communities(id,organization_id),
  foreign key(assigned_team_id,organization_id,community_id) references public.teams(id,organization_id,community_id)
);
create table public.shelters (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id), community_id uuid not null,
  manager_id uuid references auth.users(id), name text not null, address text not null, capacity integer not null default 0,
  occupancy integer not null default 0, status text not null default 'open', updated_at timestamptz not null default now(),
  foreign key(community_id,organization_id) references public.communities(id,organization_id), check(capacity>=0 and occupancy>=0 and occupancy<=capacity)
);
create table public.resource_inventory (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id), community_id uuid not null,
  provider_id uuid not null references auth.users(id), name text not null, quantity integer not null default 0 check(quantity>=0),
  unit text not null default 'items', updated_at timestamptz not null default now(),
  foreign key(community_id,organization_id) references public.communities(id,organization_id)
);
create table public.verification_applications (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id), community_id uuid not null,
  applicant_id uuid not null references auth.users(id), requested_role public.app_role not null,
  organization_name text, phone text, status text not null default 'pending' check(status in ('pending','more_info','approved','rejected')),
  decided_by uuid references auth.users(id), decided_at timestamptz, decision_note text,
  created_at timestamptz not null default now(), foreign key(community_id,organization_id) references public.communities(id,organization_id),
  check(requested_role<>'coordinator'),
  check(decided_by is null or decided_by<>applicant_id)
);
create table public.verification_documents (
  id uuid primary key default gen_random_uuid(), application_id uuid not null references public.verification_applications(id) on delete cascade,
  applicant_id uuid not null references auth.users(id), storage_path text not null unique, document_type text not null, created_at timestamptz not null default now()
);
create table public.audit_log (
  id bigint generated always as identity primary key, actor_id uuid not null default auth.uid(), action text not null,
  entity_table text not null, entity_id text not null, organization_id uuid, community_id uuid,
  before_data jsonb, after_data jsonb, occurred_at timestamptz not null default now()
);
create table public.incident_notes (
  id uuid primary key default gen_random_uuid(), incident_id uuid not null references public.incidents(id) on delete cascade,
  author_id uuid not null default auth.uid(), body text not null, created_at timestamptz not null default now()
);
create table public.incident_assignments (
  id uuid primary key default gen_random_uuid(), incident_id uuid not null references public.incidents(id) on delete cascade,
  team_id uuid not null references public.teams(id), assigned_by uuid not null default auth.uid(), created_at timestamptz not null default now()
);

-- Identity helpers derive scope only from auth.uid() and protected memberships.
create function app_private.has_role(p_org uuid,p_community uuid,p_roles public.app_role[])
returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.memberships m where m.user_id=auth.uid() and m.organization_id=p_org
   and (p_community is null or m.community_id=p_community) and m.role=any(p_roles) and m.verified_at is not null)
$$;
create function app_private.on_team(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.team_members tm where tm.team_id=p_team and tm.user_id=auth.uid())
$$;
create function app_private.is_coordinator(p_org uuid,p_community uuid)
returns boolean language sql stable security definer set search_path = '' as $$
 select app_private.has_role(p_org,p_community,array['coordinator']::public.app_role[])
$$;
revoke all on function app_private.has_role(uuid,uuid,public.app_role[]) from public,anon;
revoke all on function app_private.on_team(uuid) from public,anon;
revoke all on function app_private.is_coordinator(uuid,uuid) from public,anon;
grant execute on function app_private.has_role(uuid,uuid,public.app_role[]) to authenticated;
grant execute on function app_private.on_team(uuid) to authenticated;
grant execute on function app_private.is_coordinator(uuid,uuid) to authenticated;

-- Append-only audit trail; users cannot forge actor identity or edit/remove events.
create function app_private.audit_sensitive() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_community uuid; v_id text;
begin
 if TG_OP='DELETE' then v_org:=old.organization_id; v_community:=old.community_id; v_id:=old.id::text;
 elsif TG_OP='INSERT' then v_org:=new.organization_id; v_community:=new.community_id; v_id:=new.id::text;
 else v_org:=new.organization_id; v_community:=new.community_id; v_id:=new.id::text; end if;
 insert into public.audit_log(actor_id,action,entity_table,entity_id,organization_id,community_id,before_data,after_data)
 values(auth.uid(),TG_OP,TG_TABLE_NAME,v_id,v_org,v_community,case when TG_OP<>'INSERT' then to_jsonb(old) end,case when TG_OP<>'DELETE' then to_jsonb(new) end);
 return coalesce(new,old);
end $$;
revoke all on function app_private.audit_sensitive() from public,anon,authenticated;
create trigger audit_membership after insert or update or delete on public.memberships for each row execute function app_private.audit_sensitive();
create trigger audit_incident after insert or update or delete on public.incidents for each row execute function app_private.audit_sensitive();
create trigger audit_help_request after insert or update or delete on public.help_requests for each row execute function app_private.audit_sensitive();
create trigger audit_shelter after insert or update or delete on public.shelters for each row execute function app_private.audit_sensitive();
create trigger audit_inventory after insert or update or delete on public.resource_inventory for each row execute function app_private.audit_sensitive();
create trigger audit_verification after insert or update or delete on public.verification_applications for each row execute function app_private.audit_sensitive();

-- Field responders can only move an assigned incident along field stages; coordinators own verification,
-- assignment, prioritization, and resolution. Column grants alone cannot express these transition rules.
create function app_private.guard_incident_update() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if app_private.is_coordinator(old.organization_id,old.community_id) then return new; end if;
 if old.team_id is null or not app_private.on_team(old.team_id) then raise exception 'not authorized' using errcode='42501'; end if;
 if new.organization_id<>old.organization_id or new.community_id<>old.community_id or new.reporter_id is distinct from old.reporter_id
    or new.team_id is distinct from old.team_id or new.category<>old.category or new.severity<>old.severity
    or new.precise_location is distinct from old.precise_location or new.public_summary is distinct from old.public_summary
    or new.people_affected<>old.people_affected then raise exception 'field responders cannot edit incident ownership or report details' using errcode='42501'; end if;
 if new.status not in ('responding','on_site','assistance_provided') then raise exception 'field responders cannot set this incident status' using errcode='42501'; end if;
 if not ((old.status='team_assigned' and new.status='responding') or (old.status='responding' and new.status='on_site')
    or (old.status='on_site' and new.status='assistance_provided') or old.status=new.status) then
   raise exception 'invalid field progress transition' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function app_private.guard_incident_update() from public,anon,authenticated;
create trigger guard_incident_update before update on public.incidents for each row execute function app_private.guard_incident_update();

create function app_private.guard_help_update() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if app_private.is_coordinator(old.organization_id,old.community_id) then return new; end if;
 if old.assigned_team_id is null or not app_private.on_team(old.assigned_team_id) then raise exception 'not authorized' using errcode='42501'; end if;
 if new.organization_id<>old.organization_id or new.community_id<>old.community_id or new.requester_id is distinct from old.requester_id
    or new.assigned_team_id is distinct from old.assigned_team_id or new.precise_location is distinct from old.precise_location
    or new.phone is distinct from old.phone or new.emergency_contacts is distinct from old.emergency_contacts
    or new.request_type<>old.request_type or new.urgency<>old.urgency or new.description<>old.description then
   raise exception 'responders cannot edit request ownership or private details' using errcode='42501'; end if;
 if not ((old.stage='team_assigned' and new.stage='on_the_way') or (old.stage='on_the_way' and new.stage='provided') or old.stage=new.stage) then
   raise exception 'invalid request progress transition' using errcode='42501'; end if;
 return new;
end $$;
revoke all on function app_private.guard_help_update() from public,anon,authenticated;
create trigger guard_help_update before update on public.help_requests for each row execute function app_private.guard_help_update();

-- RLS on every operational/private table, including tenant directory and metadata.
alter table public.organizations enable row level security;
alter table public.communities enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.incidents enable row level security;
alter table public.help_requests enable row level security;
alter table public.shelters enable row level security;
alter table public.resource_inventory enable row level security;
alter table public.verification_applications enable row level security;
alter table public.verification_documents enable row level security;
alter table public.audit_log enable row level security;
alter table public.incident_notes enable row level security;
alter table public.incident_assignments enable row level security;

-- No anonymous grants. Authenticated table grants are narrowed by RLS and column rules below.
revoke all on all tables in schema public from anon,authenticated;
grant select on public.organizations,public.communities,public.profiles,public.memberships,public.teams,public.team_members,
 public.incidents,public.help_requests,public.shelters,public.resource_inventory,public.verification_applications,
 public.verification_documents,public.audit_log,public.incident_notes,public.incident_assignments to authenticated;
grant insert on public.help_requests,public.incidents,public.verification_applications,public.verification_documents,public.incident_notes to authenticated;
grant update on public.incidents,public.help_requests,public.shelters,public.resource_inventory,public.verification_applications to authenticated;
grant delete on public.incident_notes to authenticated;
grant usage,select on sequence public.audit_log_id_seq to authenticated;

-- Organization/community visibility is membership-bound; own profile only.
create policy org_select on public.organizations for select to authenticated using(app_private.has_role(id,null,enum_range(null::public.app_role)));
create policy org_insert on public.organizations for insert to authenticated with check(false);
create policy org_update on public.organizations for update to authenticated using(false) with check(false);
create policy org_delete on public.organizations for delete to authenticated using(false);
create policy communities_select on public.communities for select to authenticated using(app_private.has_role(organization_id,id,enum_range(null::public.app_role)));
create policy communities_insert on public.communities for insert to authenticated with check(false);
create policy communities_update on public.communities for update to authenticated using(false) with check(false);
create policy communities_delete on public.communities for delete to authenticated using(false);
create policy profiles_select on public.profiles for select to authenticated using(user_id=auth.uid());
create policy profiles_insert on public.profiles for insert to authenticated with check(user_id=auth.uid());
create policy profiles_update on public.profiles for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy profiles_delete on public.profiles for delete to authenticated using(false);
create policy memberships_select on public.memberships for select to authenticated using(user_id=auth.uid() or app_private.has_role(organization_id,community_id,array['coordinator']::public.app_role[]));
create policy memberships_insert on public.memberships for insert to authenticated with check(false);
create policy memberships_update on public.memberships for update to authenticated using(false) with check(false);
create policy memberships_delete on public.memberships for delete to authenticated using(false);

create policy teams_select on public.teams for select to authenticated using(app_private.has_role(organization_id,community_id,enum_range(null::public.app_role)));
create policy teams_insert on public.teams for insert to authenticated with check(app_private.is_coordinator(organization_id,community_id));
create policy teams_update on public.teams for update to authenticated using(app_private.is_coordinator(organization_id,community_id)) with check(app_private.is_coordinator(organization_id,community_id));
create policy teams_delete on public.teams for delete to authenticated using(app_private.is_coordinator(organization_id,community_id));
create policy team_members_select on public.team_members for select to authenticated using(user_id=auth.uid() or app_private.is_coordinator(organization_id,community_id));
create policy team_members_insert on public.team_members for insert to authenticated with check(app_private.is_coordinator(organization_id,community_id));
create policy team_members_update on public.team_members for update to authenticated using(app_private.is_coordinator(organization_id,community_id)) with check(app_private.is_coordinator(organization_id,community_id));
create policy team_members_delete on public.team_members for delete to authenticated using(app_private.is_coordinator(organization_id,community_id));

-- Incidents: reporters read their own; responders see only their team's assigned rows; coordinator gets community scope.
create policy incidents_select on public.incidents for select to authenticated using(reporter_id=auth.uid() or app_private.is_coordinator(organization_id,community_id) or (team_id is not null and app_private.on_team(team_id)));
create policy incidents_insert on public.incidents for insert to authenticated with check(reporter_id=auth.uid() and app_private.has_role(organization_id,community_id,array['requester','coordinator','team_member','volunteer']::public.app_role[]));
create policy incidents_update on public.incidents for update to authenticated using(app_private.is_coordinator(organization_id,community_id) or (team_id is not null and app_private.on_team(team_id))) with check(app_private.is_coordinator(organization_id,community_id) or (team_id is not null and app_private.on_team(team_id)));
create policy incidents_delete on public.incidents for delete to authenticated using(app_private.is_coordinator(organization_id,community_id));
revoke update on public.incidents from authenticated;
grant update(status,updated_at,description) on public.incidents to authenticated;

-- Help requests: sensitive contact and precise location only accessible to requester/coordinator/assigned team.
create policy help_select on public.help_requests for select to authenticated using(requester_id=auth.uid() or app_private.is_coordinator(organization_id,community_id) or (assigned_team_id is not null and app_private.on_team(assigned_team_id)));
create policy help_insert on public.help_requests for insert to authenticated with check(requester_id=auth.uid() and app_private.has_role(organization_id,community_id,array['requester','coordinator']::public.app_role[]));
create policy help_update on public.help_requests for update to authenticated using(app_private.is_coordinator(organization_id,community_id) or (assigned_team_id is not null and app_private.on_team(assigned_team_id))) with check(app_private.is_coordinator(organization_id,community_id) or (assigned_team_id is not null and app_private.on_team(assigned_team_id)));
create policy help_delete on public.help_requests for delete to authenticated using(app_private.is_coordinator(organization_id,community_id));
revoke update on public.help_requests from authenticated;
grant update(stage,updated_at) on public.help_requests to authenticated;

-- Shelter managers only their assigned shelters; coordinators operate in their community.
create policy shelters_select on public.shelters for select to authenticated using(app_private.is_coordinator(organization_id,community_id) or (manager_id=auth.uid() and app_private.has_role(organization_id,community_id,array['shelter_manager']::public.app_role[])));
create policy shelters_insert on public.shelters for insert to authenticated with check(app_private.is_coordinator(organization_id,community_id));
create policy shelters_update on public.shelters for update to authenticated using(app_private.is_coordinator(organization_id,community_id) or (manager_id=auth.uid() and app_private.has_role(organization_id,community_id,array['shelter_manager']::public.app_role[]))) with check(app_private.is_coordinator(organization_id,community_id) or (manager_id=auth.uid() and app_private.has_role(organization_id,community_id,array['shelter_manager']::public.app_role[])));
create policy shelters_delete on public.shelters for delete to authenticated using(app_private.is_coordinator(organization_id,community_id));
revoke update on public.shelters from authenticated;
grant update(occupancy,status,updated_at) on public.shelters to authenticated;

-- Providers manage only their own organization's inventory; managers/coordinators read scoped inventory.
create policy inventory_select on public.resource_inventory for select to authenticated using(app_private.is_coordinator(organization_id,community_id) or (provider_id=auth.uid() and app_private.has_role(organization_id,community_id,array['resource_provider']::public.app_role[])));
create policy inventory_insert on public.resource_inventory for insert to authenticated with check(provider_id=auth.uid() and app_private.has_role(organization_id,community_id,array['resource_provider']::public.app_role[]));
create policy inventory_update on public.resource_inventory for update to authenticated using((provider_id=auth.uid() and app_private.has_role(organization_id,community_id,array['resource_provider']::public.app_role[])) or app_private.is_coordinator(organization_id,community_id)) with check((provider_id=auth.uid() and app_private.has_role(organization_id,community_id,array['resource_provider']::public.app_role[])) or app_private.is_coordinator(organization_id,community_id));
create policy inventory_delete on public.resource_inventory for delete to authenticated using((provider_id=auth.uid() and app_private.has_role(organization_id,community_id,array['resource_provider']::public.app_role[])) or app_private.is_coordinator(organization_id,community_id));

-- Applicant can create/read own application; coordinator reviews, but applicant cannot self-approve.
create policy applications_select on public.verification_applications for select to authenticated using(applicant_id=auth.uid() or app_private.is_coordinator(organization_id,community_id));
create policy applications_insert on public.verification_applications for insert to authenticated with check(applicant_id=auth.uid() and decided_by is null);
create policy applications_update on public.verification_applications for update to authenticated using(app_private.is_coordinator(organization_id,community_id) and applicant_id<>auth.uid()) with check(app_private.is_coordinator(organization_id,community_id) and applicant_id<>auth.uid() and (decided_by is null or decided_by=auth.uid()));
create policy applications_delete on public.verification_applications for delete to authenticated using(applicant_id=auth.uid() and status='pending');
revoke update on public.verification_applications from authenticated;
grant update(status,decided_by,decided_at,decision_note) on public.verification_applications to authenticated;
create policy documents_select on public.verification_documents for select to authenticated using(applicant_id=auth.uid() or exists(select 1 from public.verification_applications a where a.id=application_id and app_private.is_coordinator(a.organization_id,a.community_id) and a.applicant_id<>auth.uid()));
create policy documents_insert on public.verification_documents for insert to authenticated with check(applicant_id=auth.uid() and exists(select 1 from public.verification_applications a where a.id=application_id and a.applicant_id=auth.uid()));
create policy documents_update on public.verification_documents for update to authenticated using(false) with check(false);
create policy documents_delete on public.verification_documents for delete to authenticated using(applicant_id=auth.uid());

-- No direct writes to audit data; read only to scoped coordinators.
create policy audit_select on public.audit_log for select to authenticated using(organization_id is not null and app_private.is_coordinator(organization_id,community_id));
create policy audit_insert on public.audit_log for insert to authenticated with check(false);
create policy audit_update on public.audit_log for update to authenticated using(false) with check(false);
create policy audit_delete on public.audit_log for delete to authenticated using(false);
create policy notes_select on public.incident_notes for select to authenticated using(exists(select 1 from public.incidents i where i.id=incident_id and (i.reporter_id=auth.uid() or app_private.is_coordinator(i.organization_id,i.community_id) or (i.team_id is not null and app_private.on_team(i.team_id)))));
create policy notes_insert on public.incident_notes for insert to authenticated with check(author_id=auth.uid() and exists(select 1 from public.incidents i where i.id=incident_id and (app_private.is_coordinator(i.organization_id,i.community_id) or (i.team_id is not null and app_private.on_team(i.team_id)))));
create policy notes_update on public.incident_notes for update to authenticated using(false) with check(false);
create policy notes_delete on public.incident_notes for delete to authenticated using(author_id=auth.uid());
create policy assignments_select on public.incident_assignments for select to authenticated using(exists(select 1 from public.incidents i where i.id=incident_id and (app_private.is_coordinator(i.organization_id,i.community_id) or app_private.on_team(team_id))));
create policy assignments_insert on public.incident_assignments for insert to authenticated with check(assigned_by=auth.uid() and exists(select 1 from public.incidents i where i.id=incident_id and app_private.is_coordinator(i.organization_id,i.community_id)));
create policy assignments_update on public.incident_assignments for update to authenticated using(false) with check(false);
create policy assignments_delete on public.incident_assignments for delete to authenticated using(exists(select 1 from public.incidents i where i.id=incident_id and app_private.is_coordinator(i.organization_id,i.community_id)));

-- Privileged, atomic verification decision. Call from authenticated context; role and actor come from auth.uid().
create function public.review_verification(p_application uuid,p_decision text,p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.verification_applications;
begin
 select * into a from public.verification_applications where id=p_application for update;
 if not found or not app_private.is_coordinator(a.organization_id,a.community_id) or a.applicant_id=auth.uid() then
   raise exception 'not authorized to review this application' using errcode='42501';
 end if;
 if a.requested_role='coordinator' then raise exception 'coordinator memberships require trusted operator provisioning' using errcode='42501'; end if;
 if p_decision not in ('more_info','approved','rejected') then raise exception 'invalid decision'; end if;
 update public.verification_applications set status=p_decision,decided_by=auth.uid(),decided_at=now(),decision_note=p_note where id=p_application;
 if p_decision='approved' then
   insert into public.memberships(user_id,organization_id,community_id,role,verified_at)
   values(a.applicant_id,a.organization_id,a.community_id,a.requested_role,now()) on conflict do nothing;
 end if;
end $$;
revoke all on function public.review_verification(uuid,text,text) from public,anon;
grant execute on function public.review_verification(uuid,text,text) to authenticated;

-- Private document bucket; paths are {application UUID}/{filename}; metadata policy is enforced above.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('verification-documents','verification-documents',false,10485760,array['application/pdf','image/jpeg','image/png'])
on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=excluded.allowed_mime_types;
create policy verification_files_select on storage.objects for select to authenticated using(bucket_id='verification-documents' and exists(select 1 from public.verification_documents d join public.verification_applications a on a.id=d.application_id where d.storage_path=name and (d.applicant_id=auth.uid() or (a.applicant_id<>auth.uid() and app_private.is_coordinator(a.organization_id,a.community_id)))));
create policy verification_files_insert on storage.objects for insert to authenticated with check(bucket_id='verification-documents' and (storage.foldername(name))[1] is not null and exists(select 1 from public.verification_applications a where a.id::text=(storage.foldername(name))[1] and a.applicant_id=auth.uid()));
create policy verification_files_update on storage.objects for update to authenticated using(false) with check(false);
create policy verification_files_delete on storage.objects for delete to authenticated using(bucket_id='verification-documents' and exists(select 1 from public.verification_documents d where d.storage_path=name and d.applicant_id=auth.uid()));

commit;
