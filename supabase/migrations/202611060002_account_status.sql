-- Session 19: account suspension state is controlled by trusted operators only.
begin;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='verification_no_coordinator_request'
      and conrelid='public.verification_applications'::regclass) then
    alter table public.verification_applications add constraint verification_no_coordinator_request
      check(requested_role<>'coordinator') not valid;
  end if;
end $$;
alter table public.memberships add column account_status text not null default 'active'
  check (account_status in ('active','suspended'));
create or replace function app_private.has_role(p_org uuid,p_community uuid,p_roles public.app_role[])
returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.memberships m where m.user_id=auth.uid() and m.organization_id=p_org
   and (p_community is null or m.community_id=p_community) and m.role=any(p_roles) and m.verified_at is not null
   and m.account_status='active')
$$;
revoke all on function app_private.has_role(uuid,uuid,public.app_role[]) from public,anon;
grant execute on function app_private.has_role(uuid,uuid,public.app_role[]) to authenticated;
create or replace function public.review_verification(p_application uuid,p_decision text,p_note text default null)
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
commit;
