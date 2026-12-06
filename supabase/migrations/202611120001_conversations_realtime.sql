-- Session 28: membership-protected conversations; private invalidation signals.
begin;
create table public.conversations (
 id uuid primary key, organization_id uuid not null references public.organizations(id), community_id uuid not null,
 kind text not null check(kind in ('direct','group')), title text not null check(length(title) between 1 and 120),
 created_by uuid not null references auth.users(id), direct_key text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(community_id,organization_id) references public.communities(id,organization_id),
 unique(community_id,direct_key),check((kind='direct')=(direct_key is not null))
);
create table public.conversation_members (
 conversation_id uuid not null references public.conversations(id), user_id uuid not null references auth.users(id),
 joined_at timestamptz not null default now(), removed_at timestamptz, last_read_seq bigint not null default 0 check(last_read_seq>=0),
 primary key(conversation_id,user_id)
);
create index conversation_member_user on public.conversation_members(user_id,conversation_id) where removed_at is null;
alter table public.operational_messages add column conversation_id uuid references public.conversations(id);
alter table public.operational_messages add column sequence bigint;
with ordered as(select id,row_number() over(order by created_at,id) n from public.operational_messages)
update public.operational_messages m set sequence=o.n from ordered o where m.id=o.id;
alter table public.operational_messages alter column sequence set not null;
alter table public.operational_messages alter column sequence add generated always as identity;
select setval(pg_get_serial_sequence('public.operational_messages','sequence'),greatest(1,coalesce((select max(sequence) from public.operational_messages),0)),exists(select 1 from public.operational_messages));
alter table public.operational_messages add unique(sequence);
alter table public.operational_messages alter column recipient_id drop not null;
-- Preserve existing persistent direct messages, including their IDs and notification links.
insert into public.conversations(id,organization_id,community_id,kind,title,created_by,direct_key,created_at,updated_at)
select gen_random_uuid(),organization_id,community_id,'direct','Private conversation',min(sender_id::text)::uuid,
 least(sender_id::text,recipient_id::text)||':'||greatest(sender_id::text,recipient_id::text),min(created_at),max(created_at)
from public.operational_messages group by organization_id,community_id,least(sender_id::text,recipient_id::text),greatest(sender_id::text,recipient_id::text);
update public.operational_messages m set conversation_id=c.id from public.conversations c where c.community_id=m.community_id and c.direct_key=least(m.sender_id::text,m.recipient_id::text)||':'||greatest(m.sender_id::text,m.recipient_id::text);
insert into public.conversation_members(conversation_id,user_id)
select conversation_id,sender_id from public.operational_messages union select conversation_id,recipient_id from public.operational_messages;
alter table public.operational_messages alter column conversation_id set not null;
create index message_conversation_sequence on public.operational_messages(conversation_id,sequence desc);

create function app_private.conversation_access(c uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.conversations x join public.conversation_members m on m.conversation_id=x.id
 where x.id=c and m.user_id=auth.uid() and m.removed_at is null and app_private.active_member(x.organization_id,x.community_id)) $$;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
revoke all on public.conversations,public.conversation_members from anon,authenticated;
grant select on public.conversations,public.conversation_members to authenticated;
create policy conversation_read on public.conversations for select to authenticated using(app_private.conversation_access(id));
create policy conversation_members_read on public.conversation_members for select to authenticated using(app_private.conversation_access(conversation_id));
drop policy message_read on public.operational_messages;
create policy message_read on public.operational_messages for select to authenticated using(app_private.conversation_access(conversation_id));

-- Realtime never needs to publish private bodies, membership lists or raw operational rows.
create table public.user_update_signals (
 user_id uuid primary key references auth.users(id), revision uuid not null default gen_random_uuid(), updated_at timestamptz not null default now()
);
alter table public.user_update_signals enable row level security;
revoke all on public.user_update_signals from anon,authenticated;
grant select on public.user_update_signals to authenticated;
create policy signal_owner on public.user_update_signals for select to authenticated using(user_id=auth.uid());
create function app_private.signal_users(users uuid[]) returns void language sql security definer set search_path='' as $$
 insert into public.user_update_signals(user_id) select distinct u from unnest(users) u where u is not null
 on conflict(user_id) do update set revision=gen_random_uuid(),updated_at=clock_timestamp() $$;
create function app_private.notification_signal() returns trigger language plpgsql security definer set search_path='' as $$
begin perform app_private.signal_users(array[new.user_id]);return new;end $$;
create function app_private.membership_signal() returns trigger language plpgsql security definer set search_path='' as $$
begin perform app_private.signal_users(array[new.user_id]);return new;end $$;
create trigger membership_signal after update on public.memberships for each row execute function app_private.membership_signal();
create trigger notification_signal after insert on public.user_notifications for each row execute function app_private.notification_signal();

create function public.create_conversation(p_id uuid,p_community uuid,p_kind text,p_title text,p_members uuid[]) returns uuid
language plpgsql security definer set search_path='' as $$
declare o uuid;members uuid[];k text;result uuid;existing public.conversations;
begin
 select organization_id into o from public.communities where id=p_community;
 if not app_private.active_member(o,p_community) then raise exception 'Not authorized' using errcode='42501';end if;
 select array_agg(distinct u order by u) into members from unnest(array_append(p_members,auth.uid())) u;
 if p_kind is null or p_kind not in ('direct','group') or cardinality(members) not between 2 and 50 or array_position(members,null) is not null or exists(select 1 from unnest(members) u where not app_private.active_member(o,p_community,u)) then raise exception 'Invalid conversation members' using errcode='22023';end if;
 if (p_kind='group' and not app_private.is_coordinator(o,p_community)) or (p_kind='direct' and not members && app_private.coordinators(o,p_community)) then raise exception 'Coordinator authorization required' using errcode='42501';end if;
 if p_kind='direct' then
  if cardinality(members)<>2 then raise exception 'Direct conversations require two members' using errcode='22023';end if;
  k:=members[1]::text||':'||members[2]::text;
  perform pg_advisory_xact_lock(hashtextextended(p_community::text||k,28));
  select id into result from public.conversations where community_id=p_community and direct_key=k;
  if result is not null then return result;end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,28));
 select * into existing from public.conversations where id=p_id;
 if found then
  if existing.created_by<>auth.uid() or existing.community_id<>p_community or existing.kind<>p_kind or existing.title<>btrim(p_title) or members<>(select array_agg(user_id order by user_id) from public.conversation_members where conversation_id=p_id and removed_at is null) then raise exception 'Conversation conflict' using errcode='22023';end if;
  return p_id;
 end if;
 insert into public.conversations(id,organization_id,community_id,kind,title,created_by,direct_key) values(p_id,o,p_community,p_kind,btrim(p_title),auth.uid(),k);
 insert into public.conversation_members(conversation_id,user_id) select p_id,u from unnest(members) u;
 perform app_private.signal_users(members);
 return p_id;
end $$;

create function public.set_conversation_member(p_conversation uuid,p_user uuid,p_active boolean) returns void
language plpgsql security definer set search_path='' as $$
declare c public.conversations;users uuid[];
begin
 select * into c from public.conversations where id=p_conversation for update;
 if not found or not app_private.conversation_access(c.id) or c.kind<>'group' or c.created_by<>auth.uid() or not app_private.is_coordinator(c.organization_id,c.community_id) or p_user=c.created_by or p_active is null then raise exception 'Not authorized' using errcode='42501';end if;
 if p_active then
  if not app_private.active_member(c.organization_id,c.community_id,p_user) then raise exception 'Active membership required' using errcode='42501';end if;
  if not exists(select 1 from public.conversation_members where conversation_id=c.id and user_id=p_user and removed_at is null) and (select count(*) from public.conversation_members where conversation_id=c.id and removed_at is null)>=50 then raise exception 'Member limit' using errcode='22023';end if;
  insert into public.conversation_members(conversation_id,user_id) values(c.id,p_user) on conflict(conversation_id,user_id) do update set removed_at=null,joined_at=clock_timestamp();
 else
  update public.conversation_members set removed_at=clock_timestamp() where conversation_id=c.id and user_id=p_user and removed_at is null;
 end if;
 select array_agg(user_id) into users from public.conversation_members where conversation_id=c.id;
 perform app_private.signal_users(users);
end $$;

create function public.send_conversation_message(p_id uuid,p_conversation uuid,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare c public.conversations;m public.operational_messages;recipient uuid;users uuid[];
begin
 select * into c from public.conversations where id=p_conversation for update;
 if not found or not app_private.conversation_access(c.id) then raise exception 'Not authorized' using errcode='42501';end if;
 if p_body is null or length(btrim(p_body)) not between 1 and 4000 then raise exception 'Message length' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,28));
 select * into m from public.operational_messages where id=p_id;
 if found then
  if m.conversation_id<>c.id or m.sender_id<>auth.uid() or m.body<>btrim(p_body) then raise exception 'Message conflict' using errcode='22023';end if;return p_id;
 end if;
 if c.kind='direct' then select user_id into recipient from public.conversation_members where conversation_id=c.id and user_id<>auth.uid() and removed_at is null;end if;
 insert into public.operational_messages(id,organization_id,community_id,sender_id,recipient_id,body,conversation_id) values(p_id,c.organization_id,c.community_id,auth.uid(),recipient,btrim(p_body),c.id);
 update public.conversations set updated_at=clock_timestamp() where id=c.id;
 select array_agg(user_id) into users from public.conversation_members where conversation_id=c.id and removed_at is null;
 perform app_private.signal_users(users);
 perform app_private.notify(c.organization_id,c.community_id,array_remove(users,auth.uid()),'message','New conversation message','/messages?c='||c.id,'message:'||p_id);
 return p_id;
end $$;
-- Keep the previous entry point functional, using the same persistent conversation history.
create or replace function public.send_operational_message(p_id uuid,p_community uuid,p_recipient uuid,p_body text) returns uuid language plpgsql security definer set search_path='' as $$
declare c uuid;
begin c:=public.create_conversation(gen_random_uuid(),p_community,'direct','Private conversation',array[p_recipient]);return public.send_conversation_message(p_id,c,p_body);end $$;

create function public.list_conversations(p_community uuid,p_search text default '',p_page integer default 1) returns jsonb
language sql stable security definer set search_path='' as $$
 with visible as(select c.id,c.kind,c.title,c.created_by,c.updated_at,
 (select count(*) from public.operational_messages x join public.conversation_members m on m.conversation_id=x.conversation_id and m.user_id=auth.uid() where x.conversation_id=c.id and x.sender_id<>auth.uid() and x.sequence>m.last_read_seq) unread,
 (select string_agg(coalesce(nullif(p.display_name,''),'Community member'),' · ' order by m.user_id) from public.conversation_members m left join public.profiles p on p.user_id=m.user_id where m.conversation_id=c.id and m.removed_at is null) participants
 from public.conversations c where c.community_id=p_community and app_private.conversation_access(c.id)),
 filtered as(select * from visible where p_search='' or strpos(lower(title||' '||participants),lower(left(p_search,200)))>0),
 page as(select * from filtered order by updated_at desc,id limit 20 offset (greatest(1,least(coalesce(p_page,1),100000))-1)*20)
 select jsonb_build_object('records',coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb),'total',(select count(*) from filtered),'unread',coalesce((select sum(unread) from visible),0)) $$;
create function public.conversation_history(p_conversation uuid,p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not app_private.conversation_access(p_conversation) then raise exception 'Not authorized' using errcode='42501';end if;
 with page as(select m.id,m.sender_id,m.body,m.created_at,m.sequence::text sequence,coalesce(nullif(p.display_name,''),'Community member') sender_name,
 (select count(*) from public.conversation_members r where r.conversation_id=m.conversation_id and r.user_id<>m.sender_id and r.removed_at is null and r.last_read_seq>=m.sequence) read_count
 from public.operational_messages m left join public.profiles p on p.user_id=m.sender_id where m.conversation_id=p_conversation and (p_before is null or m.sequence<p_before) order by m.sequence desc limit 50)
 select jsonb_build_object('conversation',(select to_jsonb(c)-'direct_key' from public.conversations c where id=p_conversation),
 'records',coalesce((select jsonb_agg(to_jsonb(page) order by sequence::bigint) from page),'[]'::jsonb),
 'has_older',exists(select 1 from public.operational_messages where conversation_id=p_conversation and sequence<(select min(sequence::bigint) from page)),
 'members',(select jsonb_agg(jsonb_build_object('id',m.user_id,'name',coalesce(nullif(p.display_name,''),'Community member'),'last_read_seq',m.last_read_seq::text)) from public.conversation_members m left join public.profiles p on p.user_id=m.user_id where m.conversation_id=p_conversation and m.removed_at is null)) into result;
 return result;
end $$;
create function public.read_conversation(p_conversation uuid,p_through bigint) returns void language plpgsql security definer set search_path='' as $$
declare users uuid[];changed integer;
begin
 perform 1 from public.conversations where id=p_conversation for update;
 if not app_private.conversation_access(p_conversation) then raise exception 'Not authorized' using errcode='42501';end if;
 if not exists(select 1 from public.operational_messages where conversation_id=p_conversation and sequence=p_through) then raise exception 'Invalid read cursor' using errcode='22023';end if;
 update public.conversation_members set last_read_seq=p_through where conversation_id=p_conversation and user_id=auth.uid() and last_read_seq<p_through;
 get diagnostics changed=row_count;
 if changed>0 then
  update public.user_notifications n set read_at=coalesce(read_at,clock_timestamp()) where user_id=auth.uid() and category='message' and event_key in(select 'message:'||id from public.operational_messages where conversation_id=p_conversation and sequence<=p_through);
  select array_agg(user_id) into users from public.conversation_members where conversation_id=p_conversation and removed_at is null;
  perform app_private.signal_users(users);
 end if;
end $$;

do $$begin if exists(select 1 from pg_publication where pubname='supabase_realtime') then alter publication supabase_realtime add table public.user_update_signals;end if;end $$;
revoke all on function app_private.conversation_access(uuid),app_private.signal_users(uuid[]),app_private.notification_signal(),app_private.membership_signal() from public,anon,authenticated;
grant execute on function app_private.conversation_access(uuid) to authenticated;
revoke all on function public.create_conversation(uuid,uuid,text,text,uuid[]),public.set_conversation_member(uuid,uuid,boolean),public.send_conversation_message(uuid,uuid,text),public.list_conversations(uuid,text,integer),public.conversation_history(uuid,bigint),public.read_conversation(uuid,bigint) from public,anon;
grant execute on function public.create_conversation(uuid,uuid,text,text,uuid[]),public.set_conversation_member(uuid,uuid,boolean),public.send_conversation_message(uuid,uuid,text),public.list_conversations(uuid,text,integer),public.conversation_history(uuid,bigint),public.read_conversation(uuid,bigint) to authenticated;
commit;
