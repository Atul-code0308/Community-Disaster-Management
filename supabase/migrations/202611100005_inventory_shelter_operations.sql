begin;
alter table public.resource_inventory add column category text not null default 'other' check(category in ('food','water','medical','clothing','blankets','rescue_equipment','transport','shelter_materials','other'));
alter table public.resource_inventory add column total_quantity integer not null default 0 check(total_quantity>=0);
alter table public.resource_inventory add column location text not null default '';
alter table public.resource_inventory add column expires_on date;
alter table public.resource_inventory add column availability text not null default 'available' check(availability in ('available','limited','unavailable'));
alter table public.resource_inventory add column low_stock_threshold integer not null default 10 check(low_stock_threshold>=0);
alter table public.resource_inventory add column created_at timestamptz not null default now();
update public.resource_inventory r set total_quantity=quantity+coalesce((select sum(a.quantity) from public.response_allocations a where a.resource_id=r.id),0);
alter table public.resource_inventory add check(quantity<=total_quantity);
alter table public.response_allocations add column fulfilled_quantity integer not null default 0 check(fulfilled_quantity>=0 and fulfilled_quantity<=quantity);
alter table public.response_links add column destination_shelter_id uuid unique references public.shelters(id);
alter table public.response_links drop constraint response_links_check;
alter table public.response_links add check(num_nonnulls(incident_id,help_request_id,destination_shelter_id)=1);
create table public.inventory_history (
 id uuid primary key default gen_random_uuid(), resource_id uuid not null references public.resource_inventory(id),
 allocation_id uuid, actor_id uuid references auth.users(id), action text not null, details jsonb not null, created_at timestamptz not null default now()
);
create index inventory_history_resource on public.inventory_history(resource_id,created_at);
alter table public.inventory_history enable row level security;
revoke all on public.inventory_history from public,anon,authenticated;
-- Resource row is the serialization point for reservations, releases, fulfilment and stock changes.
create function app_private.allocate_stock() returns trigger language plpgsql security definer set search_path='' as $$
declare r public.resource_inventory; delta integer; old_qty integer:=0; new_qty integer:=0;
begin
 if TG_OP<>'INSERT' then old_qty:=old.quantity;end if;
 if TG_OP<>'DELETE' then new_qty:=new.quantity;end if;
 if TG_OP='UPDATE' and (new.resource_id<>old.resource_id or new.link_id<>old.link_id) then raise exception 'Allocation ownership is immutable' using errcode='42501';end if;
 if TG_OP='DELETE' and old.fulfilled_quantity>0 then raise exception 'Fulfilled quantities cannot be released' using errcode='22023';end if;
 if TG_OP='UPDATE' and (new.fulfilled_quantity<old.fulfilled_quantity or new.quantity<new.fulfilled_quantity) then raise exception 'Invalid fulfilled quantity' using errcode='22023';end if;
 select * into r from public.resource_inventory where id=case when TG_OP='DELETE' then old.resource_id else new.resource_id end for update;
 delta:=new_qty-old_qty;
 if delta>0 and (r.availability='unavailable' or r.expires_on<current_date or delta>r.quantity) then raise exception 'Stock unavailable or insufficient' using errcode='22023';end if;
 update public.resource_inventory set quantity=quantity-delta,updated_at=clock_timestamp() where id=r.id;
 insert into public.inventory_history(resource_id,allocation_id,actor_id,action,details) values(r.id,case when TG_OP='DELETE' then old.id else new.id end,auth.uid(),
 case when TG_OP='DELETE' then 'released' when TG_OP='UPDATE' and new.fulfilled_quantity>old.fulfilled_quantity then 'fulfilled' when delta<0 then 'released' else 'allocated' end,
 jsonb_build_object('previous_quantity',old_qty,'allocated_quantity',new_qty,'fulfilled_quantity',case when TG_OP='DELETE' then old.fulfilled_quantity else new.fulfilled_quantity end,
 'link_id',case when TG_OP='DELETE' then old.link_id else new.link_id end,'remaining_quantity',r.quantity-delta));
 return case when TG_OP='DELETE' then old else new end;
end $$;
revoke all on function app_private.allocate_stock() from public,anon,authenticated;
create trigger allocate_stock after insert or update or delete on public.response_allocations for each row execute function app_private.allocate_stock();
create function app_private.initial_inventory() returns trigger language plpgsql set search_path='' as $$
begin new.total_quantity:=new.quantity;return new;end $$;
revoke all on function app_private.initial_inventory() from public,anon,authenticated;
create trigger initial_inventory before insert on public.resource_inventory for each row execute function app_private.initial_inventory();
-- Replace the old manual counter adjustment, leaving validation and transactional behavior intact.
do $$ declare definition text; needle text:='update public.resource_inventory set quantity=quantity+old_quantity-p_quantity,updated_at=clock_timestamp() where id=p_resource;';
begin
 select pg_get_functiondef('app_private.manage_response_v23(text,uuid,timestamptz,text,text,uuid,uuid[],uuid,text,uuid,integer)'::regprocedure) into definition;
 if position(needle in definition)=0 then raise exception 'Unexpected Session 23 function definition; review migration';end if;
 execute replace(definition,needle,'-- Stock is adjusted by the allocation trigger.');
end $$;
revoke insert,update,delete on public.resource_inventory from authenticated;

create function public.save_resource(p_id uuid,p_community uuid,p_expected timestamptz,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.resource_inventory; org uuid; provider uuid; total integer; allocated integer;
begin
 select organization_id into org from public.communities where id=p_community;
 if org is null or not app_private.has_role(org,p_community,array['coordinator','resource_provider']::public.app_role[]) then raise exception 'Not authorized' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,25));
 select * into r from public.resource_inventory where id=p_id for update;
 if found then
 if r.organization_id<>org or r.community_id<>p_community or not (app_private.is_coordinator(org,p_community) or r.provider_id=auth.uid()) then raise exception 'Not authorized' using errcode='42501';end if;
 if p_expected is distinct from r.updated_at then raise exception 'Inventory changed; reload' using errcode='40001';end if;
 provider:=r.provider_id;
 else
 if p_expected is not null then raise exception 'Inventory changed; reload' using errcode='40001';end if;
 provider:=case when app_private.is_coordinator(org,p_community) then (p_data->>'provider_id')::uuid else auth.uid() end;
 if not exists(select 1 from public.memberships where user_id=provider and organization_id=org and community_id=p_community and role='resource_provider' and verified_at is not null and account_status='active') then raise exception 'Choose an approved resource provider' using errcode='22023';end if;
 end if;
 total:=(p_data->>'total_quantity')::integer;
 if length(trim(coalesce(p_data->>'name',''))) not between 2 and 150 or total is null or total<0 or total>1000000000 or length(coalesce(p_data->>'location',''))>500 or length(trim(coalesce(p_data->>'unit','')) ) not between 1 and 30 then raise exception 'Invalid inventory fields' using errcode='22023';end if;
 select coalesce(sum(quantity),0) into allocated from public.response_allocations where resource_id=p_id;
 if total<allocated then raise exception 'Total stock cannot be below allocated stock' using errcode='22023';end if;
 if allocated>0 and r.unit is distinct from trim(p_data->>'unit') then raise exception 'Units cannot change while allocations exist' using errcode='22023';end if;
 if r.id is null then
 insert into public.resource_inventory(id,organization_id,community_id,provider_id,name,quantity,unit,category,location,expires_on,availability,low_stock_threshold)
 values(p_id,org,p_community,provider,trim(p_data->>'name'),total,trim(p_data->>'unit'),p_data->>'category',coalesce(p_data->>'location',''),nullif(p_data->>'expires_on','')::date,p_data->>'availability',(p_data->>'low_stock_threshold')::integer) returning * into r;
 else update public.resource_inventory set name=trim(p_data->>'name'),total_quantity=total,quantity=total-allocated,unit=trim(p_data->>'unit'),category=p_data->>'category',location=coalesce(p_data->>'location',''),expires_on=nullif(p_data->>'expires_on','')::date,availability=p_data->>'availability',low_stock_threshold=(p_data->>'low_stock_threshold')::integer,updated_at=clock_timestamp() where id=p_id returning * into r;end if;
 insert into public.inventory_history(resource_id,actor_id,action,details) values(r.id,auth.uid(),'inventory_updated',jsonb_build_object('total_quantity',r.total_quantity,'remaining_quantity',r.quantity,'availability',r.availability,'location',r.location));
 return to_jsonb(r);
end $$;

create function public.allocate_resource(p_resource uuid,p_kind text,p_target uuid,p_quantity integer,p_expected timestamptz default null)
returns void language plpgsql security definer set search_path='' as $$
declare org uuid; community uuid; l uuid; r public.resource_inventory; a public.response_allocations; closed boolean;
begin
 if p_kind='incident' then select organization_id,community_id,workflow_status in ('closed','resolved') into org,community,closed from public.incidents where id=p_target for update;
 elsif p_kind='help' then select organization_id,community_id,stage='provided' into org,community,closed from public.help_requests where id=p_target for update;
 elsif p_kind='shelter' then select organization_id,community_id,not is_approved or status='closed' into org,community,closed from public.shelters where id=p_target for update;
 else raise exception 'Invalid target' using errcode='22023';end if;
 if org is null or not app_private.is_coordinator(org,community) then raise exception 'Not authorized or target is closed' using errcode='42501';end if;
 select * into r from public.resource_inventory where id=p_resource and organization_id=org and community_id=community for update;
 if not found then raise exception 'Not authorized' using errcode='42501';end if;
 if p_quantity is null or p_quantity<0 then raise exception 'Invalid quantity' using errcode='22023';end if;
 select id into l from public.response_links where (p_kind='incident' and incident_id=p_target) or (p_kind='help' and help_request_id=p_target) or (p_kind='shelter' and destination_shelter_id=p_target);
 if l is null then insert into public.response_links(incident_id,help_request_id,destination_shelter_id) values(case when p_kind='incident' then p_target end,case when p_kind='help' then p_target end,case when p_kind='shelter' then p_target end) returning id into l;end if;
 select * into a from public.response_allocations where link_id=l and resource_id=p_resource for update;
 if a.updated_at is distinct from p_expected then raise exception 'Allocation changed; reload' using errcode='40001';end if;
 if closed and p_quantity>coalesce(a.quantity,0) then raise exception 'Cannot increase allocations to a closed or unapproved target' using errcode='22023';end if;
 if p_quantity=0 then delete from public.response_allocations where id=a.id;
 elsif a.id is null then insert into public.response_allocations(link_id,resource_id,quantity) values(l,p_resource,p_quantity);
 else update public.response_allocations set quantity=p_quantity,updated_at=clock_timestamp() where id=a.id;end if;
end $$;

create function public.fulfil_allocation(p_id uuid,p_expected timestamptz,p_fulfilled integer) returns void
language plpgsql security definer set search_path='' as $$
declare a public.response_allocations;r public.resource_inventory;
begin
 select * into a from public.response_allocations where id=p_id;
 select * into r from public.resource_inventory where id=a.resource_id for update;
 if not found or not (app_private.is_coordinator(r.organization_id,r.community_id) or (r.provider_id=auth.uid() and app_private.has_role(r.organization_id,r.community_id,array['resource_provider']::public.app_role[]))) then raise exception 'Not authorized' using errcode='42501';end if;
 select * into a from public.response_allocations where id=p_id for update;
 if not found or a.updated_at is distinct from p_expected then raise exception 'Allocation changed; reload' using errcode='40001';end if;
 if p_fulfilled is null or p_fulfilled<a.fulfilled_quantity or p_fulfilled>a.quantity then raise exception 'Invalid fulfilment quantity' using errcode='22023';end if;
 update public.response_allocations set fulfilled_quantity=p_fulfilled,updated_at=clock_timestamp() where id=p_id;
end $$;

alter table public.shelters add column latitude double precision;
alter table public.shelters add column longitude double precision;
alter table public.shelters add column contact_person text not null default '';
alter table public.shelters add column contact_phone text not null default '';
alter table public.shelters add column facilities text[] not null default '{}';
alter table public.shelters add column accessibility text not null default '';
alter table public.shelters add check((latitude is null and longitude is null) or (latitude is not null and longitude is not null and latitude between -90 and 90 and longitude between -180 and 180));
create table public.shelter_history (
 id uuid primary key default gen_random_uuid(),shelter_id uuid not null references public.shelters(id),actor_id uuid references auth.users(id),
 capacity integer not null,occupancy integer not null,status text not null,created_at timestamptz not null default now()
);
create index shelter_history_parent on public.shelter_history(shelter_id,created_at);
alter table public.shelter_history enable row level security;
revoke all on public.shelter_history from public,anon,authenticated;
revoke update on public.shelters from authenticated;
revoke update(occupancy,status,updated_at) on public.shelters from authenticated;
create function public.save_shelter(p_id uuid,p_expected timestamptz,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.shelters; new_capacity integer; new_occupancy integer;
begin
 select * into s from public.shelters where id=p_id for update;
 if not found or not (app_private.is_coordinator(s.organization_id,s.community_id) or (s.manager_id=auth.uid() and s.is_approved and app_private.has_role(s.organization_id,s.community_id,array['shelter_manager']::public.app_role[]))) then raise exception 'Not authorized' using errcode='42501';end if;
 if s.updated_at is distinct from p_expected then raise exception 'Shelter changed; reload' using errcode='40001';end if;
 new_capacity:=(p_data->>'capacity')::integer;new_occupancy:=(p_data->>'occupancy')::integer;
 if not app_private.is_coordinator(s.organization_id,s.community_id) and new_capacity is distinct from s.capacity then raise exception 'Only coordinators may change approved capacity' using errcode='42501';end if;
 if new_capacity is null or new_capacity<0 or new_capacity>100000 or new_occupancy is null or new_occupancy<0 or new_occupancy>new_capacity or (not s.is_approved and new_occupancy>0) then raise exception 'Occupancy exceeds approved capacity' using errcode='22023';end if;
 if length(trim(coalesce(p_data->>'name',''))) not between 2 and 150 or length(trim(coalesce(p_data->>'address',''))) not between 3 and 500 or
 coalesce(p_data->>'status','') not in ('open','limited','standby','closed') or length(coalesce(p_data->>'contact_person',''))>150 or length(coalesce(p_data->>'accessibility',''))>1000 or jsonb_typeof(p_data->'facilities')<>'array' or jsonb_array_length(p_data->'facilities')>30 then raise exception 'Invalid shelter fields' using errcode='22023';end if;
 if p_data->>'status' in ('closed','standby') and new_occupancy>0 then raise exception 'Move residents before closing the shelter' using errcode='22023';end if;
 if coalesce(p_data->>'contact_phone','')<>'' and (length(regexp_replace(p_data->>'contact_phone','[^0-9]','','g')) not between 7 and 15 or p_data->>'contact_phone' !~ '^[+0-9 ().-]+$') then raise exception 'Invalid phone' using errcode='22023';end if;
 update public.shelters set name=trim(p_data->>'name'),address=trim(p_data->>'address'),capacity=new_capacity,occupancy=new_occupancy,status=p_data->>'status',latitude=(p_data->>'latitude')::double precision,longitude=(p_data->>'longitude')::double precision,
 contact_person=coalesce(p_data->>'contact_person',''),contact_phone=coalesce(p_data->>'contact_phone',''),facilities=array(select left(value,100) from jsonb_array_elements_text(p_data->'facilities')),accessibility=coalesce(p_data->>'accessibility',''),updated_at=clock_timestamp() where id=p_id returning * into s;
 insert into public.shelter_history(shelter_id,actor_id,capacity,occupancy,status) values(s.id,auth.uid(),s.capacity,s.occupancy,s.status);return to_jsonb(s);
end $$;
revoke all on function public.save_resource(uuid,uuid,timestamptz,jsonb),public.allocate_resource(uuid,text,uuid,integer,timestamptz),public.fulfil_allocation(uuid,timestamptz,integer),public.save_shelter(uuid,timestamptz,jsonb) from public,anon;
grant execute on function public.save_resource(uuid,uuid,timestamptz,jsonb),public.allocate_resource(uuid,text,uuid,integer,timestamptz),public.fulfil_allocation(uuid,timestamptz,integer),public.save_shelter(uuid,timestamptz,jsonb) to authenticated;
commit;
