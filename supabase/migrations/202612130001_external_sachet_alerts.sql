-- NDMA SACHET external disaster alert review queue, ETag feed state, and transactional approval wrapper.
begin;

create table public.external_alerts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  community_id uuid not null,
  source_name text not null default 'NDMA SACHET',
  source_identifier text not null check (length(trim(source_identifier)) between 1 and 300),
  sender text not null default '',
  event_type text not null default '',
  category text not null default '',
  headline text not null default '',
  description text not null default '',
  severity text not null default 'Unknown',
  urgency text not null default 'Unknown',
  certainty text not null default 'Unknown',
  affected_area text not null default '',
  geocodes jsonb not null default '[]'::jsonb,
  latitude double precision,
  longitude double precision,
  polygon_coordinates jsonb,
  instructions text not null default '',
  language text not null default 'en-IN',
  localized_info jsonb not null default '[]'::jsonb,
  source_published_at timestamptz,
  effective_at timestamptz,
  onset_at timestamptz,
  expires_at timestamptz,
  source_url text not null default '',
  cap_status text not null default 'Actual',
  cap_msg_type text not null default 'Alert' check (cap_msg_type in ('Alert', 'Update', 'Cancel', 'Ack', 'Error')),
  cap_references jsonb not null default '[]'::jsonb,
  etag text,
  raw_xml text,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'approved', 'rejected', 'duplicate', 'cancelled', 'expired')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  rejection_reason text not null default '',
  linked_incident_id uuid references public.incidents(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (community_id, organization_id) references public.communities(id, organization_id) on delete cascade,
  unique (organization_id, community_id, source_name, source_identifier),
  check ((latitude is null) = (longitude is null)),
  check (latitude is null or (latitude between -90 and 90 and longitude between -180 and 180)),
  check (verification_status <> 'approved' or linked_incident_id is not null),
  check (verification_status <> 'rejected' or linked_incident_id is null)
);

create index external_alerts_scope_status_idx
  on public.external_alerts (organization_id, community_id, verification_status, source_published_at desc nulls last, created_at desc);

create table public.external_feed_state (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  community_id uuid not null,
  feed_key text not null,
  source_name text not null default 'NDMA SACHET',
  feed_url text not null,
  etag text,
  last_cached_body text,
  last_successful_fetch_at timestamptz,
  last_attempted_fetch_at timestamptz,
  last_status text not null default 'never_synced'
    check (last_status in ('never_synced', 'ok', 'not_modified', 'error')),
  last_error text not null default '',
  last_imported_count integer not null default 0 check (last_imported_count >= 0),
  last_updated_count integer not null default 0 check (last_updated_count >= 0),
  updated_at timestamptz not null default now(),
  foreign key (community_id, organization_id) references public.communities(id, organization_id) on delete cascade,
  unique (organization_id, community_id, feed_key)
);

alter table public.external_alerts enable row level security;
alter table public.external_feed_state enable row level security;

revoke all on public.external_alerts, public.external_feed_state from public, anon, authenticated;

-- Never grant client selects on raw_xml or last_cached_body, and never grant direct INSERT/UPDATE/DELETE to authenticated users.
grant select (
  id, organization_id, community_id, source_name, source_identifier, sender,
  event_type, category, headline, description, severity, urgency, certainty,
  affected_area, geocodes, latitude, longitude, polygon_coordinates,
  instructions, language, localized_info, source_published_at, effective_at,
  onset_at, expires_at, source_url, cap_status, cap_msg_type, cap_references,
  verification_status, reviewed_by, reviewed_at, rejection_reason,
  linked_incident_id, created_at, updated_at
) on public.external_alerts to authenticated;

grant select (
  id, organization_id, community_id, feed_key, source_name, feed_url, etag,
  last_successful_fetch_at, last_attempted_fetch_at, last_status, last_error,
  last_imported_count, last_updated_count, updated_at
) on public.external_feed_state to authenticated;

create policy external_alerts_select on public.external_alerts
  for select to authenticated
  using (
    app_private.is_coordinator(organization_id, community_id)
    or (verification_status = 'approved' and app_private.active_member(organization_id, community_id))
  );
create policy external_alerts_insert on public.external_alerts
  for insert to authenticated with check (false);
create policy external_alerts_update on public.external_alerts
  for update to authenticated using (false) with check (false);
create policy external_alerts_delete on public.external_alerts
  for delete to authenticated using (false);

create policy external_feed_state_select on public.external_feed_state
  for select to authenticated
  using (app_private.is_coordinator(organization_id, community_id));
create policy external_feed_state_insert on public.external_feed_state
  for insert to authenticated with check (false);
create policy external_feed_state_update on public.external_feed_state
  for update to authenticated using (false) with check (false);
create policy external_feed_state_delete on public.external_feed_state
  for delete to authenticated using (false);

create trigger audit_external_alert
  after insert or update or delete on public.external_alerts
  for each row execute function app_private.audit_sensitive();

-- Transactional Coordinator review RPC: preserves original CAP source fields and delegates incident creation to public.submit_incident.
create function public.review_external_alert(
  p_alert uuid,
  p_decision text,
  p_reason text default ''
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.external_alerts;
  v_reason text := left(btrim(coalesce(p_reason, '')), 1000);
  v_inc_id uuid;
  v_title text;
  v_location text;
  v_desc text;
  v_category text;
  v_severity text;
  v_reported timestamptz;
  v_report jsonb;
begin
  if p_alert is null then
    raise exception 'Alert identifier is required' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_alert::text, 31));
  select * into a from public.external_alerts where id = p_alert for update;

  if not found or not app_private.is_coordinator(a.organization_id, a.community_id) then
    raise exception 'Coordinator authorization required' using errcode = '42501';
  end if;

  if p_decision is null or p_decision not in ('approved', 'rejected', 'duplicate') then
    raise exception 'Invalid external alert review decision' using errcode = '22023';
  end if;

  -- Idempotent repeat approval on an already-linked alert returns the existing record without duplicating incidents.
  if a.verification_status = 'approved' and p_decision = 'approved' and a.linked_incident_id is not null then
    return to_jsonb(a) - 'raw_xml' - 'etag';
  end if;

  if a.verification_status in ('approved', 'rejected', 'duplicate', 'cancelled') then
    raise exception 'This external alert has already been resolved (%).', a.verification_status using errcode = '22023';
  end if;

  if p_decision = 'approved' and (
    a.cap_msg_type = 'Cancel'
    or a.verification_status = 'expired'
    or (a.expires_at is not null and a.expires_at <= now())
  ) then
    raise exception 'Expired or cancelled external alerts cannot be converted into active incidents' using errcode = '22023';
  end if;

  if p_decision = 'rejected' and length(v_reason) < 3 then
    raise exception 'Provide a short reason (at least 3 characters) when rejecting an external alert' using errcode = '22023';
  end if;

  if p_decision in ('rejected', 'duplicate') then
    update public.external_alerts
    set verification_status = p_decision,
        reviewed_by = auth.uid(),
        reviewed_at = clock_timestamp(),
        rejection_reason = case
          when v_reason <> '' then v_reason
          when p_decision = 'duplicate' then 'Marked as duplicate by coordinator.'
          else ''
        end,
        updated_at = clock_timestamp()
    where id = a.id
    returning * into a;

    return to_jsonb(a) - 'raw_xml' - 'etag';
  end if;

  -- Deterministic UUID prevents duplicate incident creation for the same external alert.
  v_inc_id := md5('cdarm:external-alert:' || a.id::text)::uuid;

  v_title := coalesce(nullif(btrim(a.headline), ''), nullif(btrim(a.event_type), ''), 'External Disaster Alert');
  if length(v_title) < 3 then
    v_title := left(v_title || ' (' || a.source_name || ')', 150);
  else
    v_title := left(v_title, 150);
  end if;

  v_location := coalesce(nullif(btrim(a.affected_area), ''), 'Community service area');
  if length(v_location) < 3 then
    v_location := left(v_location || ' area', 500);
  else
    v_location := left(v_location, 500);
  end if;

  v_category := case
    when lower(a.event_type || ' ' || a.headline) ~ '(flood|inundation|heavy rain|extremely heavy|flash flood|waterlog)' then 'flood'
    when lower(a.event_type || ' ' || a.headline) ~ '(forest fire|wildfire|fire risk|pre fire|fire)' then 'fire'
    when lower(a.event_type || ' ' || a.headline) ~ '(earthquake|seismic|tsunami|tremor)' then 'earthquake'
    when lower(a.event_type || ' ' || a.headline) ~ '(landslide|mudslide|avalanche)' then 'landslide'
    when lower(a.event_type || ' ' || a.headline) ~ '(thunder|lightning|cyclone|storm|squall|gale|wind|fog|heat|cold wave|hail)' or lower(a.category) = 'met' then 'severe_weather'
    when lower(a.category) = 'health' then 'medical'
    else 'other'
  end;

  v_severity := case lower(btrim(a.severity))
    when 'extreme' then 'critical'
    when 'severe' then 'high'
    when 'moderate' then 'medium'
    when 'minor' then 'low'
    else 'medium'
  end;

  v_desc := concat_ws(
    E'\n',
    'Source: ' || a.source_name || ' (' || a.source_identifier || ')',
    case when a.sender <> '' then 'Issuing authority: ' || a.sender end,
    'Severity/Urgency/Certainty: ' || a.severity || ' / ' || a.urgency || ' / ' || a.certainty,
    case when a.headline <> '' then 'Headline: ' || a.headline end,
    case when btrim(a.description) <> '' then 'Details: ' || btrim(a.description) end,
    case when btrim(a.instructions) <> '' then 'Instructions: ' || btrim(a.instructions) end,
    case when a.source_url <> '' then 'Reference URL: ' || a.source_url end
  );
  if length(v_desc) < 20 then
    v_desc := rpad(v_desc, 20, '.');
  end if;
  v_desc := left(v_desc, 5000);

  v_reported := least(coalesce(a.source_published_at, a.effective_at, now()), now());

  v_report := jsonb_build_object(
    'title', v_title,
    'description', v_desc,
    'category', v_category,
    'severity', v_severity,
    'location', v_location,
    'reported_at', v_reported,
    'latitude', a.latitude,
    'longitude', a.longitude,
    'people_affected', 0,
    'assistance', left(btrim(coalesce(a.instructions, '')), 2000),
    'contact', '{}'::jsonb
  );

  -- Delegate incident persistence and Coordinator notification trigger strictly to the existing submit_incident workflow.
  perform public.submit_incident(v_inc_id, a.community_id, v_report, '[]'::jsonb);

  update public.external_alerts
  set verification_status = 'approved',
      reviewed_by = auth.uid(),
      reviewed_at = clock_timestamp(),
      linked_incident_id = v_inc_id,
      updated_at = clock_timestamp()
  where id = a.id
  returning * into a;

  perform app_private.signal_users(app_private.coordinators(a.organization_id, a.community_id));

  return to_jsonb(a) - 'raw_xml' - 'etag';
end $$;

revoke all on function public.review_external_alert(uuid, text, text) from public, anon;
grant execute on function public.review_external_alert(uuid, text, text) to authenticated;

commit;
