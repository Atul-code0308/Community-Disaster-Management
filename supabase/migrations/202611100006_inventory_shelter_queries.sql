begin;
create function app_private.inventory_json(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(r)||jsonb_build_object('provider_name',coalesce(nullif(p.display_name,''),r.provider_id::text),'allocated_quantity',r.total_quantity-r.quantity,
 'fulfilled_quantity',coalesce((select sum(fulfilled_quantity) from public.response_allocations where resource_id=r.id),0),'remaining_quantity',r.quantity,
 'expired',coalesce(r.expires_on<current_date,false),'expiring',coalesce(r.expires_on between current_date and current_date+interval '30 days',false),'low_stock',r.quantity<=r.low_stock_threshold)
 from public.resource_inventory r left join public.profiles p on p.user_id=r.provider_id where r.id=p_id
$$;
revoke all on function app_private.inventory_json(uuid) from public,anon,authenticated;
create function public.list_inventory(p_community uuid,p_page integer default 0,p_search text default '',p_category text default '',p_status text default '',p_sort text default 'updated')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare org uuid;
begin
 select organization_id into org from public.communities where id=p_community;
 if org is null or not app_private.has_role(org,p_community,array['coordinator','resource_provider']::public.app_role[]) then raise exception 'Not authorized' using errcode='42501';end if;
 if p_page is null or p_page<0 or p_page>100000 or length(p_search)>150 or p_sort not in ('updated','name','remaining') then raise exception 'Invalid query' using errcode='22023';end if;
 return (with visible as (select r.* from public.resource_inventory r where r.organization_id=org and r.community_id=p_community and (app_private.is_coordinator(org,p_community) or r.provider_id=auth.uid())
 and (p_search='' or position(lower(p_search) in lower(concat_ws(' ',r.name,r.location)))>0) and (p_category='' or r.category=p_category)
 and (p_status='' or r.availability=p_status or (p_status='low_stock' and r.quantity<=r.low_stock_threshold) or (p_status='expired' and r.expires_on<current_date) or (p_status='expiring' and r.expires_on between current_date and current_date+interval '30 days'))),
 page as (select * from visible order by case when p_sort='name' then name end,case when p_sort='remaining' then quantity end,updated_at desc,id limit 20 offset p_page*20)
 select jsonb_build_object('total',(select count(*) from visible),'records',coalesce((select jsonb_agg(app_private.inventory_json(id) order by case when p_sort='name' then name end,case when p_sort='remaining' then quantity end,updated_at desc,id) from page),'[]')));
end $$;

create function public.inventory_detail(p_id uuid,p_page integer default 0) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.resource_inventory;
begin
 select * into r from public.resource_inventory where id=p_id;
 if not found or not (app_private.is_coordinator(r.organization_id,r.community_id) or (r.provider_id=auth.uid() and app_private.has_role(r.organization_id,r.community_id,array['resource_provider']::public.app_role[]))) then raise exception 'Not authorized' using errcode='42501';end if;
 if p_page is null or p_page<0 or p_page>100000 then raise exception 'Invalid page' using errcode='22023';end if;
 return jsonb_build_object('resource',app_private.inventory_json(p_id),'allocations',coalesce((select jsonb_agg(to_jsonb(a)) from (
 select a.id,a.quantity,a.fulfilled_quantity,a.updated_at,case when l.incident_id is not null then 'incident' when l.help_request_id is not null then 'help' else 'shelter' end kind,
 coalesce(l.incident_id,l.help_request_id,l.destination_shelter_id) target_id,coalesce(i.reference_number,h.public_reference,'SHELTER-'||s.id::text,'HELP-'||h.id::text) reference,
 coalesce(i.title,h.request_type||' request',s.name) title,coalesce(i.precise_location,h.precise_location,s.address) location,
 case when a.fulfilled_quantity=a.quantity then 'fulfilled' when a.fulfilled_quantity>0 then 'partially_fulfilled' else 'reserved' end status
 from public.response_allocations a join public.response_links l on l.id=a.link_id left join public.incidents i on i.id=l.incident_id left join public.help_requests h on h.id=l.help_request_id left join public.shelters s on s.id=l.destination_shelter_id
 where a.resource_id=p_id order by a.updated_at desc,a.id limit 20 offset p_page*20) a),'[]'),
 'history',coalesce((select jsonb_agg(to_jsonb(h)) from (select * from public.inventory_history where resource_id=p_id order by created_at desc,id limit 20 offset p_page*20)h),'[]'),
 'more',(select count(*) from public.inventory_history where resource_id=p_id)>(p_page+1)*20 or (select count(*) from public.response_allocations where resource_id=p_id)>(p_page+1)*20);
end $$;
create function public.inventory_providers(p_community uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare org uuid;
begin
 select organization_id into org from public.communities where id=p_community;
 if org is null or not app_private.is_coordinator(org,p_community) then raise exception 'Not authorized' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',coalesce(nullif(p.display_name,''),m.user_id::text))) from public.memberships m left join public.profiles p on p.user_id=m.user_id where m.organization_id=org and m.community_id=p_community and m.role='resource_provider' and m.verified_at is not null and m.account_status='active'),'[]');
end $$;
create function public.list_shelters(p_community uuid,p_page integer default 0,p_search text default '',p_status text default '') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare org uuid;
begin
 select organization_id into org from public.communities where id=p_community;
 if org is null or not app_private.has_role(org,p_community,array['coordinator','shelter_manager']::public.app_role[]) then raise exception 'Not authorized' using errcode='42501';end if;
 if p_page is null or p_page<0 or p_page>100000 or length(p_search)>150 then raise exception 'Invalid query' using errcode='22023';end if;
 return (with visible as (select s.* from public.shelters s where s.organization_id=org and s.community_id=p_community and (app_private.is_coordinator(org,p_community) or s.manager_id=auth.uid())
 and (p_search='' or position(lower(p_search) in lower(concat_ws(' ',s.name,s.address)))>0) and (p_status='' or s.status=p_status)),page as(select * from visible order by updated_at desc,id limit 20 offset p_page*20)
 select jsonb_build_object('total',(select count(*) from visible),'records',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('available_spaces',case when p.is_approved and p.status in ('open','limited') then p.capacity-p.occupancy else 0 end,'can_edit',app_private.is_coordinator(org,p_community) or p.is_approved) order by updated_at desc,id) from page p),'[]')));
end $$;
create function public.shelter_events(p_id uuid,p_page integer default 0) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s public.shelters;
begin
 select * into s from public.shelters where id=p_id;
 if not found or not(app_private.is_coordinator(s.organization_id,s.community_id) or (s.manager_id=auth.uid() and app_private.has_role(s.organization_id,s.community_id,array['shelter_manager']::public.app_role[]))) then raise exception 'Not authorized' using errcode='42501';end if;
 if p_page is null or p_page<0 or p_page>100000 then raise exception 'Invalid query' using errcode='22023';end if;
 return jsonb_build_object('records',coalesce((select jsonb_agg(to_jsonb(h)) from (select * from public.shelter_history where shelter_id=p_id order by created_at desc,id limit 20 offset p_page*20)h),'[]'),
 'more',(select count(*) from public.shelter_history where shelter_id=p_id)>(p_page+1)*20);
end $$;
revoke all on function public.list_inventory(uuid,integer,text,text,text,text),public.inventory_detail(uuid,integer),public.inventory_providers(uuid),public.list_shelters(uuid,integer,text,text),public.shelter_events(uuid,integer) from public,anon;
grant execute on function public.list_inventory(uuid,integer,text,text,text,text),public.inventory_detail(uuid,integer),public.inventory_providers(uuid),public.list_shelters(uuid,integer,text,text),public.shelter_events(uuid,integer) to authenticated;
commit;
