-- Session 27: real, scoped map projections; no demonstration records or GPS simulation.
begin;
create table public.map_positions (
 id uuid primary key default gen_random_uuid(),resource_id uuid unique references public.resource_inventory(id),team_id uuid unique references public.teams(id),
 latitude double precision not null check(latitude between -90 and 90),longitude double precision not null check(longitude between -180 and 180),
 shared_with_community boolean not null default false,updated_by uuid not null references auth.users(id),updated_at timestamptz not null default now(),
 check(num_nonnulls(resource_id,team_id)=1),check(team_id is null or not shared_with_community)
);
alter table public.map_positions enable row level security;
revoke all on public.map_positions from public,anon,authenticated;
alter table public.emergency_alerts add column area_radius_m integer not null default 0 check(area_radius_m between 0 and 100000);
create index incident_map_scope on public.incidents(community_id,latitude,longitude) where latitude is not null;
create index help_map_scope on public.help_requests(community_id,location_latitude,location_longitude) where location_latitude is not null;
create index shelter_map_scope on public.shelters(community_id,latitude,longitude) where latitude is not null;
create index position_coordinates on public.map_positions(latitude,longitude);

create function app_private.map_responder(o uuid,c uuid,kind text,target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select app_private.is_coordinator(o,c) or exists(select 1 from public.operational_assignments a where a.organization_id=o and a.community_id=c and
 ((kind='incident' and a.incident_id=target) or (kind='help' and a.help_request_id=target)) and a.status in ('offered','accepted','in_progress') and app_private.assignment_actor(o,c,a.team_id,a.volunteer_id)) $$;
-- Uses installed PostGIS for spheroidal distance; otherwise a documented spherical great-circle fallback.
create function app_private.map_distance(lat1 double precision,lon1 double precision,lat2 double precision,lon2 double precision) returns double precision language plpgsql stable security definer set search_path='' as $$
declare ext_schema text;metres double precision;
begin
 select n.nspname into ext_schema from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='postgis';
 if ext_schema is not null then
 execute format('select %1$I.ST_Distance(%1$I.ST_SetSRID(%1$I.ST_MakePoint($1,$2),4326)::%1$I.geography,%1$I.ST_SetSRID(%1$I.ST_MakePoint($3,$4),4326)::%1$I.geography)',ext_schema) into metres using lon1,lat1,lon2,lat2;
 return metres;
 end if;
 return 6371008.8*2*asin(sqrt(least(1.0,greatest(0.0,power(sin(radians(lat2-lat1)/2),2)+cos(radians(lat1))*cos(radians(lat2))*power(sin(radians(lon2-lon1)/2),2)))));
end $$;
create function app_private.map_records(p_community uuid) returns table(
 id uuid,kind text,title text,category text,severity text,status text,location text,latitude double precision,longitude double precision,updated_at timestamptz,radius_m integer,details jsonb
) language sql stable security definer set search_path='' as $$
 select i.id,'incident',i.title,i.category,i.severity,i.workflow_status,i.precise_location,i.latitude,i.longitude,i.updated_at,0,jsonb_build_object('reference',i.reference_number)
 from public.incidents i where i.community_id=p_community and app_private.active_member(i.organization_id,i.community_id) and app_private.map_responder(i.organization_id,i.community_id,'incident',i.id)
 union all
 select h.id,'help',coalesce(h.public_reference,'Help request'),h.request_type,h.urgency,h.stage,h.precise_location,h.location_latitude,h.location_longitude,h.updated_at,0,'{}'::jsonb
 from public.help_requests h where h.community_id=p_community and app_private.active_member(h.organization_id,h.community_id) and app_private.map_responder(h.organization_id,h.community_id,'help',h.id)
 union all
 select s.id,'shelter',s.name,'shelter','informational',s.status,s.address,s.latitude,s.longitude,s.updated_at,0,jsonb_build_object('available_spaces',case when s.is_approved and s.status in ('open','limited') then greatest(0,s.capacity-s.occupancy) else 0 end,'capacity',s.capacity,'facilities',s.facilities,'accessibility',s.accessibility)
 from public.shelters s where s.community_id=p_community and app_private.active_member(s.organization_id,s.community_id) and (s.is_approved or app_private.is_coordinator(s.organization_id,s.community_id) or (s.manager_id=auth.uid() and app_private.has_role(s.organization_id,s.community_id,array['shelter_manager']::public.app_role[])))
 union all
 select r.id,'resource',r.name,r.category,'informational',case when r.expires_on<current_date then 'expired' else r.availability end,r.location,p.latitude,p.longitude,greatest(r.updated_at,p.updated_at),0,jsonb_build_object('provider_name',(select display_name from public.profiles where user_id=r.provider_id),'remaining_quantity',r.quantity,'unit',r.unit,'location_updated_at',p.updated_at,'shared_with_community',p.shared_with_community)
 from public.resource_inventory r join public.map_positions p on p.resource_id=r.id where r.community_id=p_community and app_private.active_member(r.organization_id,r.community_id) and
 ((p.shared_with_community and exists(select 1 from public.memberships m where m.user_id=r.provider_id and m.community_id=r.community_id and m.role='resource_provider' and m.verified_at is not null and m.account_status='active')) or app_private.is_coordinator(r.organization_id,r.community_id) or (r.provider_id=auth.uid() and app_private.has_role(r.organization_id,r.community_id,array['resource_provider']::public.app_role[])))
 union all
 select t.id,'team',t.name,'rescue_team','informational',t.availability,t.operating_area,p.latitude,p.longitude,p.updated_at,0,jsonb_build_object('verification_status',t.verification_status,'position_source','Manually reported position; not GPS tracking')
 from public.teams t join public.map_positions p on p.team_id=t.id where t.community_id=p_community and t.verification_status='approved' and app_private.active_member(t.organization_id,t.community_id) and (app_private.is_coordinator(t.organization_id,t.community_id) or app_private.assignment_actor(t.organization_id,t.community_id,t.id,null))
 union all
 select a.id,'zone',a.title,a.category,a.severity,case when a.status='published' and a.expires_at<=now() then 'expired' else a.status end,a.affected_location,a.latitude,a.longitude,a.updated_at,a.area_radius_m,jsonb_build_object('authority',a.issuing_authority,'expires_at',a.expires_at,'area_description',case when a.area_radius_m=0 then 'Alert location point; no boundary specified' else 'Coordinator-defined circular affected area' end)
 from public.emergency_alerts a where a.community_id=p_community and a.status<>'draft' and app_private.active_member(a.organization_id,a.community_id)
$$;
create function public.map_viewport(p_community uuid,p_south double precision,p_west double precision,p_north double precision,p_east double precision,p_layers text[] default array['incident','help','shelter','resource','team','zone'],p_status text default '',p_severity text default '',p_category text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o uuid;result jsonb;
begin
 select organization_id into o from public.communities where id=p_community;
 if not app_private.active_member(o,p_community) then raise exception 'Not authorized' using errcode='42501';end if;
 if p_south is null or p_west is null or p_north is null or p_east is null or not(p_south between -90 and 90 and p_north between p_south and 90 and p_west between -180 and 180 and p_east between -180 and 180) then raise exception 'Invalid viewport' using errcode='22023';end if;
 with filtered as (select * from app_private.map_records(p_community) r where r.latitude between p_south-r.radius_m/110000.0 and p_north+r.radius_m/110000.0 and
 ((case when p_west<=p_east then r.longitude between p_west and p_east else r.longitude>=p_west or r.longitude<=p_east end) or
 (r.kind='zone' and r.radius_m>0 and least(abs(r.longitude-p_west),360-abs(r.longitude-p_west),abs(r.longitude-p_east),360-abs(r.longitude-p_east))<=r.radius_m/(110000.0*greatest(0.00001,cos(radians(least(89.999,abs(r.latitude)+r.radius_m/110000.0))))))) and r.kind=any(p_layers)
 and (p_status='' or r.status=p_status) and (p_severity='' or r.severity=p_severity) and (p_category='' or r.category=p_category)),
 page as(select * from filtered order by case when severity='critical' then 0 else 1 end,updated_at desc,id,kind limit 500)
 select jsonb_build_object('records',coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb),'total',(select count(*) from filtered),'limit',500,'queried_at',now()) into result;
 return result;
end $$;
create function public.map_nearby(p_community uuid,p_lat double precision,p_lng double precision,p_kind text,p_radius_m integer default 10000) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o uuid;result jsonb;
begin
 select organization_id into o from public.communities where id=p_community;
 if not app_private.active_member(o,p_community) then raise exception 'Not authorized' using errcode='42501';end if;
 if p_lat is null or p_lng is null or not(p_lat between -90 and 90 and p_lng between -180 and 180) or p_kind not in ('shelter','resource') or p_kind is null or p_radius_m not between 100 and 100000 or p_radius_m is null then raise exception 'Invalid nearby query' using errcode='22023';end if;
 with distances as(select r.*,app_private.map_distance(p_lat,p_lng,r.latitude,r.longitude) distance_m from app_private.map_records(p_community) r where r.kind=p_kind and r.latitude is not null and r.longitude is not null and
 ((r.kind='shelter' and r.status in ('open','limited') and (r.details->>'available_spaces')::integer>0) or (r.kind='resource' and r.status in ('available','limited') and (r.details->>'remaining_quantity')::numeric>0))),
 filtered as(select * from distances where distance_m<=p_radius_m),page as(select * from filtered order by distance_m,id limit 50)
 select jsonb_build_object('records',coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb),'total',(select count(*) from filtered),'limit',50,'distance_method',case when exists(select 1 from pg_extension where extname='postgis') then 'PostGIS spheroidal distance' else 'Spherical great-circle estimate' end) into result;
 return result;
end $$;
-- Only editable, current records are offered; this also allows adding a missing map position without inventing a marker.
create function public.map_location_targets(p_community uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (
 select r.id,'resource' kind,r.name title,p.updated_at expected,p.latitude,p.longitude,coalesce(p.shared_with_community,false) shared,0 radius_m
 from public.resource_inventory r left join public.map_positions p on p.resource_id=r.id where r.community_id=p_community and (app_private.is_coordinator(r.organization_id,r.community_id) or (r.provider_id=auth.uid() and app_private.has_role(r.organization_id,r.community_id,array['resource_provider']::public.app_role[])))
 union all
 select t.id,'team',t.name,p.updated_at,p.latitude,p.longitude,false,0 from public.teams t left join public.map_positions p on p.team_id=t.id where t.community_id=p_community and t.verification_status='approved' and (app_private.is_coordinator(t.organization_id,t.community_id) or (t.leader_id=auth.uid() and app_private.assignment_actor(t.organization_id,t.community_id,t.id,null)))
 union all
 select a.id,'zone',a.title,a.updated_at,a.latitude,a.longitude,false,a.area_radius_m from public.emergency_alerts a where a.community_id=p_community and a.status='published' and (a.expires_at is null or a.expires_at>now()) and app_private.is_coordinator(a.organization_id,a.community_id)
 ) x $$;
create function public.save_map_location(p_kind text,p_id uuid,p_expected timestamptz,p_lat double precision,p_lng double precision,p_shared boolean default false,p_radius_m integer default 0) returns void language plpgsql security definer set search_path='' as $$
declare r record;position public.map_positions;
begin
 if p_lat is null or p_lng is null or not(p_lat between -90 and 90 and p_lng between -180 and 180) or p_radius_m is null or p_radius_m not between 0 and 100000 or p_shared is null then raise exception 'Invalid location' using errcode='22023';end if;
 if p_kind='zone' then
 select * into r from public.emergency_alerts where id=p_id for update;
 if not found or not app_private.is_coordinator(r.organization_id,r.community_id) then raise exception 'Not authorized' using errcode='42501';end if;
 if r.updated_at is distinct from p_expected then raise exception 'Reload before saving' using errcode='40001';end if;
 if r.status<>'published' or r.expires_at<=now() then raise exception 'Alert not active' using errcode='22023';end if;
 update public.emergency_alerts set latitude=p_lat,longitude=p_lng,area_radius_m=p_radius_m,updated_at=clock_timestamp(),version=version+1 where id=p_id;return;
 elsif p_kind='resource' then
 select * into r from public.resource_inventory where id=p_id for update;
 if not found or not coalesce((app_private.is_coordinator(r.organization_id,r.community_id) or (r.provider_id=auth.uid() and app_private.has_role(r.organization_id,r.community_id,array['resource_provider']::public.app_role[]))),false) then raise exception 'Not authorized' using errcode='42501';end if;
 elsif p_kind='team' then
 select * into r from public.teams where id=p_id for update;
 if not found or r.verification_status<>'approved' or not coalesce((app_private.is_coordinator(r.organization_id,r.community_id) or (r.leader_id=auth.uid() and app_private.assignment_actor(r.organization_id,r.community_id,r.id,null))),false) then raise exception 'Not authorized' using errcode='42501';end if;
 if p_shared then raise exception 'Team locations remain private' using errcode='22023';end if;
 else raise exception 'Invalid record type' using errcode='22023';end if;
 select * into position from public.map_positions where (p_kind='resource' and resource_id=p_id) or (p_kind='team' and team_id=p_id) for update;
 if position.updated_at is distinct from p_expected then raise exception 'Reload before saving' using errcode='40001';end if;
 if position.id is null then insert into public.map_positions(resource_id,team_id,latitude,longitude,shared_with_community,updated_by) values(case when p_kind='resource' then p_id end,case when p_kind='team' then p_id end,p_lat,p_lng,p_shared,auth.uid());
 else update public.map_positions set latitude=p_lat,longitude=p_lng,shared_with_community=p_shared,updated_by=auth.uid(),updated_at=clock_timestamp() where id=position.id;end if;
end $$;
revoke all on function app_private.map_responder(uuid,uuid,text,uuid),app_private.map_records(uuid),app_private.map_distance(double precision,double precision,double precision,double precision) from public,anon,authenticated;
revoke all on function public.map_viewport(uuid,double precision,double precision,double precision,double precision,text[],text,text,text),public.map_nearby(uuid,double precision,double precision,text,integer),public.map_location_targets(uuid),public.save_map_location(text,uuid,timestamptz,double precision,double precision,boolean,integer) from public,anon;
grant execute on function public.map_viewport(uuid,double precision,double precision,double precision,double precision,text[],text,text,text),public.map_nearby(uuid,double precision,double precision,text,integer),public.map_location_targets(uuid),public.save_map_location(text,uuid,timestamptz,double precision,double precision,boolean,integer) to authenticated;
commit;
