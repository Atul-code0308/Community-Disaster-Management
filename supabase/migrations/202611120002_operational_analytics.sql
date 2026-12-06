-- Session 29. Read-only aggregates over existing records. No production seed data.
begin;
create index if not exists incidents_scope_created on public.incidents(community_id,created_at);
create index if not exists help_scope_created on public.help_requests(community_id,created_at);
create index if not exists assignments_scope_created on public.operational_assignments(community_id,created_at);
create function public.workspace_summary(p_community uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c public.communities;
begin select * into c from public.communities where id=p_community;
 if not found or not app_private.active_member(c.organization_id,c.id) then raise exception 'Not authorized' using errcode='42501';end if;
 return jsonb_build_object('community',c.name,'organization',(select name from public.organizations where id=c.organization_id));end $$;
create function public.operational_analytics(p_community uuid,p_from date default null,p_to date default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o uuid;result jsonb;
begin
 select organization_id into o from public.communities where id=p_community;
 if o is null or not app_private.is_coordinator(o,p_community) then raise exception 'Coordinator authorization required' using errcode='42501';end if;
 if (p_from is null)<>(p_to is null) or p_from>p_to or p_to-p_from>365 or p_to>(now() at time zone 'UTC')::date then raise exception 'Choose an inclusive UTC date range of at most 366 days, ending no later than today' using errcode='22023';end if;
 with all_incidents as(select * from public.incidents where organization_id=o and community_id=p_community and created_at<=now()),
 incidents as(select * from all_incidents where p_from is null or created_at >= (p_from::timestamp at time zone 'UTC') and created_at < ((p_to+1)::timestamp at time zone 'UTC')),
 all_help as(select * from public.help_requests where organization_id=o and community_id=p_community and created_at<=now()),
 help as(select * from all_help where p_from is null or created_at >= (p_from::timestamp at time zone 'UTC') and created_at < ((p_to+1)::timestamp at time zone 'UTC')),
 all_tasks as(select * from public.operational_assignments where organization_id=o and community_id=p_community and created_at<=now()),
 tasks as(select * from all_tasks where p_from is null or created_at >= (p_from::timestamp at time zone 'UTC') and created_at < ((p_to+1)::timestamp at time zone 'UTC')),
 teams as(select t.*,t.verification_status='approved' and t.availability='available' and not exists(select 1 from all_tasks a where a.team_id=t.id and a.status in ('offered','accepted','in_progress')) and exists(select 1 from public.team_members tm join public.memberships m on m.user_id=tm.user_id where tm.team_id=t.id and m.organization_id=o and m.community_id=p_community and m.role='rescue_team' and m.account_status='active' and m.verified_at is not null) eligible from public.teams t where t.organization_id=o and t.community_id=p_community),
 volunteers as(select m.user_id,v.availability from public.memberships m left join public.volunteer_profiles v on v.membership_id=m.id where m.organization_id=o and m.community_id=p_community and m.role='volunteer' and m.account_status='active' and m.verified_at is not null),
 resources as(select r.*,coalesce((select sum(quantity) from public.response_allocations a where a.resource_id=r.id),0) allocated,coalesce((select sum(fulfilled_quantity) from public.response_allocations a where a.resource_id=r.id),0) fulfilled from public.resource_inventory r where r.organization_id=o and r.community_id=p_community),
 shelters as(select * from public.shelters where organization_id=o and community_id=p_community and is_approved),
 response as(select i.id,extract(epoch from (x.accepted_at-i.created_at))/60 minutes from incidents i left join lateral(select min(h.created_at) accepted_at from all_tasks a join public.assignment_history h on h.assignment_id=a.id where a.incident_id=i.id and h.status='accepted' and h.created_at>=i.created_at and h.created_at<=now()) x on true),
 categories as(select category label,count(*) value from incidents group by category),
 severities as(select severity label,count(*) value from incidents group by severity),
 trend as(select to_char(date_trunc(case when p_from is null or p_to-p_from>61 then 'month' else 'day' end,created_at at time zone 'UTC'),'YYYY-MM-DD') label,count(*) value from incidents group by 1),
 help_status as(select stage label,count(*) value from help group by stage),
 assignment_status as(select status label,count(*) value from tasks group by status),
 resource_groups as(select category,unit,sum(total_quantity) total,sum(allocated) allocated,sum(fulfilled) fulfilled,sum(quantity) remaining,sum(case when availability<>'unavailable' and (expires_on is null or expires_on >= (now() at time zone 'UTC')::date) then quantity else 0 end) usable from resources group by category,unit),
 shelter_groups as(select status label,sum(capacity) capacity,sum(occupancy) occupied from shelters group by status),
 active_incidents as(select * from all_incidents where workflow_status not in ('resolved','closed')),
 activity as(
 select h.id,h.created_at,h.actor_id,'Incident: '||h.status summary,'/response-matrix?incident='||i.id href from public.response_history h join all_incidents i on i.id=h.incident_id
 union all select h.id,h.created_at,h.actor_id,'Help request: '||h.status,'/response-matrix?help='||i.id from public.response_history h join all_help i on i.id=h.help_request_id
 union all select h.id,h.created_at,h.actor_id,'Assignment: '||h.status,'/assignments' from public.assignment_history h join all_tasks a on a.id=h.assignment_id
 union all select h.id,h.created_at,h.actor_id,'Resource: '||h.action,'/resources' from public.inventory_history h join resources r on r.id=h.resource_id
 union all select h.id,h.created_at,h.actor_id,'Shelter availability updated','/shelters' from public.shelter_history h join shelters s on s.id=h.shelter_id
 union all select h.id,h.created_at,h.actor_id,'Alert: '||h.status,'/alerts?alert='||a.id from public.alert_history h join public.emergency_alerts a on a.id=h.alert_id where a.organization_id=o and a.community_id=p_community
 ), recent as(select a.*,coalesce(nullif(p.display_name,''),'System / community member') actor from activity a left join public.profiles p on p.user_id=a.actor_id where a.created_at<=now() order by a.created_at desc,a.id limit 12)
 select jsonb_build_object('generated_at',now(),'community',(select name from public.communities where id=p_community),'from',p_from,'to',p_to,'bucket',case when p_from is null or p_to-p_from>61 then 'month' else 'day' end,
 'metrics',jsonb_build_object('incidents',(select count(*) from incidents),'active_incidents',(select count(*) from incidents where workflow_status not in ('resolved','closed')),'resolved_incidents',(select count(*) from incidents where workflow_status='resolved'),'closed_incidents',(select count(*) from incidents where workflow_status='closed'),'help_requests',(select count(*) from help),
 'response_minutes',(select round(avg(minutes)::numeric,2) from response),'response_sample',(select count(minutes) from response),'response_excluded',(select count(*) from response where minutes is null),
 'teams_approved',(select count(*) from teams where verification_status='approved'),'teams_available',(select count(*) from teams where eligible),'volunteers_approved',(select count(*) from volunteers),'volunteers_available',(select count(*) from volunteers v where availability='available' and not exists(select 1 from all_tasks a where a.volunteer_id=v.user_id and a.status in ('offered','accepted','in_progress'))),
 'volunteer_participants',(select count(distinct volunteer_id) from tasks a where volunteer_id is not null and exists(select 1 from public.assignment_history h where h.assignment_id=a.id and h.status='accepted' and h.created_at<=now())),
 'active_assignments',(select count(*) from all_tasks where status in ('offered','accepted','in_progress')),'resource_items',(select count(*) from resources),'resource_available_items',(select count(*) from resources where quantity>0 and availability<>'unavailable' and (expires_on is null or expires_on >= (now() at time zone 'UTC')::date)),'resource_allocations',(select count(*) from public.response_allocations a join resources r on r.id=a.resource_id),
 'shelter_capacity',(select coalesce(sum(capacity),0) from shelters where status in ('open','limited')),'shelter_occupied',(select coalesce(sum(occupancy),0) from shelters where status in ('open','limited'))),
 'charts',jsonb_build_object('categories',coalesce((select jsonb_agg(to_jsonb(x) order by label) from categories x),'[]'),'severities',coalesce((select jsonb_agg(to_jsonb(x) order by label) from severities x),'[]'),'trend',coalesce((select jsonb_agg(to_jsonb(x) order by label) from trend x),'[]'),'help',coalesce((select jsonb_agg(to_jsonb(x) order by label) from help_status x),'[]'),'assignments',coalesce((select jsonb_agg(to_jsonb(x) order by label) from assignment_status x),'[]'),'resources',coalesce((select jsonb_agg(to_jsonb(x) order by category,unit) from resource_groups x),'[]'),'shelters',coalesce((select jsonb_agg(to_jsonb(x) order by label) from shelter_groups x),'[]')),
 'command',jsonb_build_object('critical_alerts',coalesce((select jsonb_agg(to_jsonb(x)) from (select id,title,affected_location,updated_at from public.emergency_alerts where organization_id=o and community_id=p_community and severity='critical' and status='published' and (expires_at is null or expires_at>now()) order by updated_at desc,id limit 5) x),'[]'),
 'critical_alert_count',(select count(*) from public.emergency_alerts where organization_id=o and community_id=p_community and severity='critical' and status='published' and (expires_at is null or expires_at>now())),
 'active_incident_count',(select count(*) from active_incidents),'pending_help',(select count(*) from all_help where stage in ('received','verified')),
 'unassigned_incidents',(select count(*) from active_incidents i where not exists(select 1 from all_tasks a where a.incident_id=i.id and a.status in ('offered','accepted','in_progress'))),
 'incidents',coalesce((select jsonb_agg(to_jsonb(x)) from (select id,reference_number,title,workflow_status,coalesce(priority,severity) priority,updated_at from active_incidents order by case coalesce(priority,severity) when 'critical' then 0 when 'high' then 1 when 'medium' then 2 else 3 end,updated_at desc,id limit 6) x),'[]'),
 'stock_concerns',(select count(*) from resources where quantity<=low_stock_threshold or availability='unavailable' or expires_on<(now() at time zone 'UTC')::date),
 'shortages',coalesce((select jsonb_agg(to_jsonb(x)) from (select id,name,quantity,unit,availability,expires_on from resources where quantity<=low_stock_threshold or availability='unavailable' or expires_on<(now() at time zone 'UTC')::date order by quantity,id limit 6) x),'[]'),
 'activity',coalesce((select jsonb_agg(to_jsonb(x) order by created_at desc,id) from recent x),'[]'))) into result;
 return result;
end $$;
revoke all on function public.operational_analytics(uuid,date,date),public.workspace_summary(uuid) from public,anon;
grant execute on function public.operational_analytics(uuid,date,date),public.workspace_summary(uuid) to authenticated;
commit;
