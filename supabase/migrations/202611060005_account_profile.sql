-- Session 21: self-service contact and notification profile data.
begin;

alter table public.profiles add column if not exists contact_phone text not null default '';
alter table public.profiles add column if not exists emergency_contact_name text not null default '';
alter table public.profiles add column if not exists emergency_contact_phone text not null default '';
alter table public.profiles add column if not exists notification_preferences jsonb not null default '{"alerts":true,"incidents":true,"messages":true,"resources":true,"shelters":true}'::jsonb;

alter table public.profiles drop constraint if exists profiles_notification_preferences_check;
alter table public.profiles add constraint profiles_notification_preferences_check check (
  jsonb_typeof(notification_preferences)='object'
  and notification_preferences - array['alerts','incidents','messages','resources','shelters']::text[] = '{}'::jsonb
);

-- Existing profiles policies permit only self reads/writes; role/membership data remains in separate protected tables.
revoke all on public.profiles from anon;
grant select,insert,update on public.profiles to authenticated;

commit;
