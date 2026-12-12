-- Harden app_private.on_team so suspended or unverified memberships cannot bypass
-- team-scoped RLS policies or storage access via stale team_members rows.
begin;

create or replace function app_private.on_team(p_team uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists(
    select 1
    from public.team_members tm
    join public.teams t on t.id = tm.team_id
    join public.memberships m
      on m.user_id = tm.user_id
     and m.organization_id = t.organization_id
     and m.community_id = t.community_id
    where tm.team_id = p_team
      and tm.user_id = auth.uid()
      and m.verified_at is not null
      and m.account_status = 'active'
  )
$$;

revoke all on function app_private.on_team(uuid) from public, anon;
grant execute on function app_private.on_team(uuid) to authenticated;

commit;
