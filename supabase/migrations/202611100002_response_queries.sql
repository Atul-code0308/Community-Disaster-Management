begin;
-- Explicit projection never returns public-help tracking hashes, tokens or rate-limit keys.
create function app_private.response_record(p_kind text,p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 with record as (
 select i.id,'incident'::text kind,i.reference_number reference,i.title,i.category,i.severity,coalesce(i.priority,i.severity) priority,
 i.workflow_status status,i.precise_location location,i.description,i.people_affected,i.assistance,i.reported_at,
 i.updated_at,i.team_id,i.latitude,i.longitude,i.reporter_details contact
 from public.incidents i where p_kind='incident' and i.id=p_id
 union all
 select h.id,'help',coalesce(h.public_reference,'HELP-'||h.id::text),h.request_type||' request',h.request_type,h.urgency,coalesce(h.priority,h.urgency),
 h.stage,h.precise_location,h.description,h.people_affected,h.special_assistance,h.created_at,h.updated_at,h.assigned_team_id,
 h.location_latitude,h.location_longitude,jsonb_build_object('name',h.requester_name,'phone',h.phone)
 from public.help_requests h where p_kind='help' and h.id=p_id
 ) select to_jsonb(r)||jsonb_build_object('team_name',t.name,'shelter_id',l.shelter_id,'shelter_name',s.name,
 'volunteer_ids',coalesce(to_jsonb(l.volunteer_ids),'[]'),'resources',coalesce((select jsonb_agg(jsonb_build_object('id',a.resource_id,'name',v.name,'quantity',a.quantity,'unit',v.unit))
 from public.response_allocations a join public.resource_inventory v on v.id=a.resource_id where a.link_id=l.id),'[]'))
 from record r left join public.teams t on t.id=r.team_id
 left join public.response_links l on (p_kind='incident' and l.incident_id=r.id) or (p_kind='help' and l.help_request_id=r.id)
 left join public.shelters s on s.id=l.shelter_id
$$;
revoke all on function app_private.response_record(text,uuid) from public,anon,authenticated;

create function public.list_response_matrix(p_community uuid,p_page integer default 0,p_search text default '',p_priority text default '',p_status text default '',p_kind text default '')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare org uuid; result jsonb;
begin
 select organization_id into org from public.communities where id=p_community;
 if org is null or not app_private.is_coordinator(org,p_community) then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_page is null or p_page<0 or p_page>100000 or length(p_search)>150 then raise exception 'Invalid query' using errcode='22023'; end if;
 with records as (
 select i.id,'incident'::text kind,i.reference_number reference,i.title,i.precise_location location,i.category,coalesce(i.priority,i.severity) priority,i.workflow_status status,i.updated_at
 from public.incidents i where i.community_id=p_community and i.organization_id=org
 union all
 select h.id,'help',coalesce(h.public_reference,'HELP-'||h.id::text),h.request_type,h.precise_location,h.request_type,coalesce(h.priority,h.urgency),h.stage,h.updated_at
 from public.help_requests h where h.community_id=p_community and h.organization_id=org
 ), filtered as (select * from records r where (p_kind='' or r.kind=p_kind) and (p_priority='' or r.priority=p_priority) and (p_status='' or r.status=p_status)
 and (p_search='' or position(lower(p_search) in lower(concat_ws(' ',r.reference,r.title,r.location,r.category)))>0)),
 page as (select * from filtered order by updated_at desc,id limit 20 offset p_page*20)
 select jsonb_build_object('total',(select count(*) from filtered),'records',coalesce((select jsonb_agg(app_private.response_record(kind,id) - 'contact' - 'description' order by updated_at desc,id) from page),'[]')) into result;
 return result;
end $$;

create function public.get_response_detail(p_kind text,p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare allowed boolean; result jsonb;
begin
 if p_kind='incident' then allowed:=app_private.can_read_incident(p_id);
 elsif p_kind='help' then select app_private.is_coordinator(organization_id,community_id) into allowed from public.help_requests where id=p_id;
 end if;
 if not coalesce(allowed,false) then raise exception 'Not authorized' using errcode='42501'; end if;
 result:=app_private.response_record(p_kind,p_id);
 return result||jsonb_build_object('history',coalesce((select jsonb_agg(to_jsonb(h) order by h.created_at,h.id) from public.response_history h
 where (p_kind='incident' and h.incident_id=p_id) or (p_kind='help' and h.help_request_id=p_id)),'[]'),
 'documents',coalesce((select jsonb_agg(jsonb_build_object('name',d.name,'path',d.storage_path)) from public.incident_documents d where p_kind='incident' and d.incident_id=p_id),'[]'));
end $$;

create function public.response_options(p_community uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare org uuid;
begin
 select organization_id into org from public.communities where id=p_community;
 if org is null or not app_private.is_coordinator(org,p_community) then raise exception 'Not authorized' using errcode='42501'; end if;
 return jsonb_build_object(
 'teams',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name)) from public.teams t where t.community_id=p_community and t.organization_id=org
 and exists(select 1 from public.team_members tm join public.memberships m on m.user_id=tm.user_id where tm.team_id=t.id and m.organization_id=org and m.community_id=p_community and m.role='rescue_team' and m.verified_at is not null and m.account_status='active')),'[]'),
 'volunteers',coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',coalesce(nullif(p.display_name,''),m.user_id::text))) from public.memberships m left join public.profiles p on p.user_id=m.user_id
 where m.organization_id=org and m.community_id=p_community and m.role='volunteer' and m.verified_at is not null and m.account_status='active'),'[]'),
 'shelters',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name)) from public.shelters where community_id=p_community and organization_id=org and status<>'closed'),'[]'),
 'resources',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'quantity',quantity,'unit',unit)) from public.resource_inventory where community_id=p_community and organization_id=org),'[]'));
end $$;

create function public.my_incidents(p_community uuid,p_page integer default 0) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or p_page is null or p_page<0 or p_page>100000 then raise exception 'Invalid request' using errcode='22023'; end if;
 return (select jsonb_build_object('total',(select count(*) from public.incidents where reporter_id=auth.uid() and community_id=p_community and app_private.can_read_incident(id)),
 'records',coalesce((select jsonb_agg(app_private.response_record('incident',i.id) - 'contact' - 'description' order by i.updated_at desc,i.id)
 from (select id,updated_at from public.incidents where reporter_id=auth.uid() and community_id=p_community and app_private.can_read_incident(id) order by updated_at desc,id limit 20 offset p_page*20) i),'[]')));
end $$;
revoke all on function public.list_response_matrix(uuid,integer,text,text,text,text),public.get_response_detail(text,uuid),public.response_options(uuid),public.my_incidents(uuid,integer) from public,anon;
grant execute on function public.list_response_matrix(uuid,integer,text,text,text,text),public.get_response_detail(text,uuid),public.response_options(uuid),public.my_incidents(uuid,integer) to authenticated;
commit;
