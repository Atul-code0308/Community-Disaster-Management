begin;
create function app_private.assignment_json(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(a)||jsonb_build_object('reference',coalesce(i.reference_number,h.public_reference,'HELP-'||h.id::text),
 'location',coalesce(i.precise_location,h.precise_location),'latitude',coalesce(i.latitude,h.location_latitude),'longitude',coalesce(i.longitude,h.location_longitude),
 'title',coalesce(i.title,h.request_type||' request'),'team_name',t.name,'volunteer_name',p.display_name,
 'history',coalesce((select jsonb_agg(to_jsonb(ah) order by ah.created_at,ah.id) from public.assignment_history ah where ah.assignment_id=a.id),'[]'))
 from public.operational_assignments a left join public.incidents i on i.id=a.incident_id left join public.help_requests h on h.id=a.help_request_id
 left join public.teams t on t.id=a.team_id left join public.profiles p on p.user_id=a.volunteer_id where a.id=p_id
$$;
revoke all on function app_private.assignment_json(uuid) from public,anon,authenticated;
create function public.list_assignments(p_community uuid,p_page integer default 0,p_filter text default 'active',p_target uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare org uuid;
begin
 select organization_id into org from public.communities where id=p_community;
 if org is null or not app_private.has_role(org,p_community,enum_range(null::public.app_role)) then raise exception 'Not authorized' using errcode='42501';end if;
 if p_page is null or p_page<0 or p_page>100000 or p_filter is null or p_filter not in ('active','history','all') then raise exception 'Invalid query' using errcode='22023';end if;
 return (with permitted as (select a.* from public.operational_assignments a where a.organization_id=org and a.community_id=p_community
 and (app_private.is_coordinator(org,p_community) or app_private.assignment_actor(org,p_community,a.team_id,a.volunteer_id))
 and (p_target is null or a.incident_id=p_target or a.help_request_id=p_target)
 and (p_filter='all' or (p_filter='active' and a.status in ('offered','accepted','in_progress')) or (p_filter='history' and a.status in ('completed','declined','cancelled')))),
 page as (select id,updated_at from permitted order by updated_at desc,id limit 10 offset p_page*10)
 select jsonb_build_object('total',(select count(*) from permitted),'records',coalesce((select jsonb_agg(app_private.assignment_json(id) order by updated_at desc,id) from page),'[]'),
 'completed_count',(select count(*) from public.operational_assignments a where a.organization_id=org and a.community_id=p_community and a.status='completed'
 and (app_private.is_coordinator(org,p_community) or app_private.assignment_actor(org,p_community,a.team_id,a.volunteer_id)))));
end $$;

create function public.responder_roster(p_community uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare org uuid; coordinator boolean;
begin
 select organization_id into org from public.communities where id=p_community;
 if org is null or not app_private.has_role(org,p_community,enum_range(null::public.app_role)) then raise exception 'Not authorized' using errcode='42501';end if;
 coordinator:=app_private.is_coordinator(org,p_community);
 return jsonb_build_object('teams',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'leader_id',t.leader_id,'leader_name',p.display_name,
 'verification_status',t.verification_status,'skills',t.capabilities,'service_area',t.operating_area,'availability',t.availability,
 'active_tasks',(select count(*) from public.operational_assignments a where a.team_id=t.id and a.status in ('offered','accepted','in_progress')),
 'eligible',t.verification_status='approved' and t.availability='available' and not exists(select 1 from public.operational_assignments a where a.team_id=t.id and a.status in ('offered','accepted','in_progress'))
 and exists(select 1 from public.team_members tm join public.memberships m on m.user_id=tm.user_id where tm.team_id=t.id and m.organization_id=org and m.community_id=p_community and m.role='rescue_team' and m.verified_at is not null and m.account_status='active'),
 'can_edit',t.leader_id=auth.uid() and app_private.has_role(org,p_community,array['rescue_team']::public.app_role[]),
 'members',coalesce((select jsonb_agg(jsonb_build_object('id',tm.user_id,'name',coalesce(nullif(mp.display_name,''),tm.user_id::text))) from public.team_members tm left join public.profiles mp on mp.user_id=tm.user_id where tm.team_id=t.id),'[]')) order by t.name)
 from public.teams t left join public.profiles p on p.user_id=t.leader_id where t.organization_id=org and t.community_id=p_community and
 (coordinator or (app_private.on_team(t.id) and app_private.has_role(org,p_community,array['rescue_team','team_member']::public.app_role[])))),'[]'),
 'volunteers',coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',coalesce(nullif(p.display_name,''),m.user_id::text),'skills',v.skills,'service_area',v.service_area,'availability',v.availability,
 'verification_status',case when m.account_status='suspended' then 'suspended' when m.verified_at is not null then 'approved' else 'pending' end,
 'active_tasks',(select count(*) from public.operational_assignments a where a.volunteer_id=m.user_id and a.status in ('offered','accepted','in_progress')),
 'eligible',m.verified_at is not null and m.account_status='active' and v.availability='available' and not exists(select 1 from public.operational_assignments a where a.volunteer_id=m.user_id and a.status in ('offered','accepted','in_progress')),
 'can_edit',m.user_id=auth.uid()) order by p.display_name)
 from public.memberships m join public.volunteer_profiles v on v.membership_id=m.id left join public.profiles p on p.user_id=m.user_id
 where m.organization_id=org and m.community_id=p_community and m.role='volunteer' and (coordinator or m.user_id=auth.uid())),'[]'));
end $$;
revoke all on function public.list_assignments(uuid,integer,text,uuid),public.responder_roster(uuid) from public,anon;
grant execute on function public.list_assignments(uuid,integer,text,uuid),public.responder_roster(uuid) to authenticated;

-- Preserve Session 23's atomic resources/status transaction behind a wrapper; it is no longer callable directly.
alter function public.manage_response(text,uuid,timestamptz,text,text,uuid,uuid[],uuid,text,uuid,integer) set schema app_private;
alter function app_private.manage_response(text,uuid,timestamptz,text,text,uuid,uuid[],uuid,text,uuid,integer) rename to manage_response_v23;
revoke all on function app_private.manage_response_v23(text,uuid,timestamptz,text,text,uuid,uuid[],uuid,text,uuid,integer) from public,anon,authenticated;
create function public.manage_response(p_kind text,p_id uuid,p_expected timestamptz,p_status text,p_priority text,p_team uuid,p_volunteers uuid[],p_shelter uuid,p_note text default '',p_resource uuid default null,p_quantity integer default 0)
returns void language plpgsql security definer set search_path='' as $$
declare org uuid; community uuid; previous_team uuid; previous_volunteers uuid[]; v uuid; a public.operational_assignments;
begin
 if p_kind='incident' then select organization_id,community_id,team_id into org,community,previous_team from public.incidents where id=p_id for update;
 elsif p_kind='help' then select organization_id,community_id,assigned_team_id into org,community,previous_team from public.help_requests where id=p_id for update;
 else raise exception 'Invalid target' using errcode='22023';end if;
 if org is null or not app_private.is_coordinator(org,community) then raise exception 'Not authorized' using errcode='42501';end if;
 if p_team is not null and not exists(select 1 from public.teams where id=p_team and organization_id=org and community_id=community and verification_status='approved') then
 raise exception 'Team is not approved for operations' using errcode='22023';end if;
 select volunteer_ids into previous_volunteers from public.response_links where incident_id=case when p_kind='incident' then p_id end or help_request_id=case when p_kind='help' then p_id end;
 if exists(select 1 from public.operational_assignments where (p_kind='incident' and incident_id=p_id) or (p_kind='help' and help_request_id=p_id)) then
 select team_id into previous_team from public.operational_assignments where ((p_kind='incident' and incident_id=p_id) or (p_kind='help' and help_request_id=p_id)) and team_id is not null and status in ('offered','accepted','in_progress') limit 1;
 select coalesce(array_agg(volunteer_id),'{}') into previous_volunteers from public.operational_assignments where ((p_kind='incident' and incident_id=p_id) or (p_kind='help' and help_request_id=p_id)) and volunteer_id is not null and status in ('offered','accepted','in_progress');
 end if;
 if p_status in ('resolved','closed','provided') and (p_team is distinct from previous_team or coalesce(p_volunteers,'{}') is distinct from coalesce(previous_volunteers,'{}')) then
 raise exception 'Do not change responders while closing an operation; cancel tasks separately' using errcode='22023';end if;
 -- New selections must be eligible; existing historical associations do not silently create fresh offers.
 if p_team is not null and p_team is distinct from previous_team then
 perform app_private.offer_task(gen_random_uuid(),org,community,case when p_kind='incident' then p_id end,case when p_kind='help' then p_id end,p_team,null,p_priority,
 'Coordinate response at the linked location. '||coalesce(p_note,''));end if;
 foreach v in array coalesce(p_volunteers,'{}') loop
 if not v=any(coalesce(previous_volunteers,'{}')) then
 perform app_private.offer_task(gen_random_uuid(),org,community,case when p_kind='incident' then p_id end,case when p_kind='help' then p_id end,null,v,p_priority,
 'Provide authorized volunteer assistance. '||coalesce(p_note,''));end if;end loop;
 -- Removing a responder cancels that responder's active task and preserves its full history.
 for a in select * from public.operational_assignments where (incident_id=case when p_kind='incident' then p_id end or help_request_id=case when p_kind='help' then p_id end)
 and status in ('offered','accepted','in_progress') and ((team_id is not null and team_id is distinct from p_team) or (volunteer_id is not null and not volunteer_id=any(coalesce(p_volunteers,'{}')))) for update loop
 update public.operational_assignments set status='cancelled',completion_note='Removed from Response Matrix by coordinator.',version=version+1,updated_at=clock_timestamp() where id=a.id;
 end loop;
 perform app_private.manage_response_v23(p_kind,p_id,p_expected,p_status,p_priority,p_team,p_volunteers,p_shelter,p_note,p_resource,p_quantity);
end $$;
revoke all on function public.manage_response(text,uuid,timestamptz,text,text,uuid,uuid[],uuid,text,uuid,integer) from public,anon;
grant execute on function public.manage_response(text,uuid,timestamptz,text,text,uuid,uuid[],uuid,text,uuid,integer) to authenticated;

-- Live task state supersedes historical associations in matrix projections. No task is auto-accepted.
alter function app_private.response_record(text,uuid) rename to response_record_v23;
create function app_private.response_record(p_kind text,p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; team uuid; volunteers uuid[];
begin
 result:=app_private.response_record_v23(p_kind,p_id);
 if exists(select 1 from public.operational_assignments where (p_kind='incident' and incident_id=p_id) or (p_kind='help' and help_request_id=p_id)) then
 select team_id into team from public.operational_assignments where ((p_kind='incident' and incident_id=p_id) or (p_kind='help' and help_request_id=p_id)) and team_id is not null and status in ('offered','accepted','in_progress') limit 1;
 select coalesce(array_agg(volunteer_id),'{}') into volunteers from public.operational_assignments where ((p_kind='incident' and incident_id=p_id) or (p_kind='help' and help_request_id=p_id)) and volunteer_id is not null and status in ('offered','accepted','in_progress');
 result:=result||jsonb_build_object('team_id',team,'team_name',(select name from public.teams where id=team),'volunteer_ids',volunteers);
 end if;return result;
end $$;
revoke all on function app_private.response_record(text,uuid),app_private.response_record_v23(text,uuid) from public,anon,authenticated;
commit;
