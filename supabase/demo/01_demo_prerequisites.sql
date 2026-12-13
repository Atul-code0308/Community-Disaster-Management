-- =============================================================================
-- CDARM Demo Data — Operator-Only Prerequisite SQL (Supabase SQL Editor)
-- =============================================================================
-- Purpose:
--   1. Creates an isolated demo organization and community:
--        Organization: [DEMO] Karnataka Coastal Relief Network
--        Community:    [DEMO] Dakshina Kannada District
--   2. Links ONE existing, already-confirmed, active Coordinator account
--      (looked up by email) to the isolated demo community.
--      * Never creates a fake coordinator account.
--      * Never promotes a non-coordinator user.
--      * Never modifies or deletes any existing production records.
--   3. Seeds operator-only prerequisite rows where authenticated clients have
--      no direct INSERT privilege by design:
--        - 4 initial approved [DEMO] shelters (1 unassigned for shelter_manager
--          application flow; updated later via save_shelter RPC)
--        - 1 auxiliary [DEMO] support team (open for optional team_member flow)
--        - 4 [DEMO] NDMA SACHET external alerts + feed state
--
-- Instructions:
--   Replace 'REPLACE_WITH_EXISTING_COORDINATOR_EMAIL' below with the email
--   of an existing verified, active Coordinator in your Supabase Auth users,
--   then run this script in the Supabase SQL Editor.
--   Safe to run multiple times (idempotent).
-- =============================================================================

begin;

do $$
declare
  -- REQUIRED: Replace with your existing authorized Coordinator's email.
  v_coordinator_email constant text := 'REPLACE_WITH_EXISTING_COORDINATOR_EMAIL';

  v_demo_org  constant uuid := 'd0000000-0000-4000-8000-000000000001';
  v_demo_comm constant uuid := 'd0000000-0000-4000-8000-000000000002';
  v_coord_uid uuid;
begin
  if trim(v_coordinator_email) = '' or v_coordinator_email like 'REPLACE_WITH_%' then
    raise exception 'Set v_coordinator_email to an existing authorized Coordinator email before running this script.';
  end if;

  select u.id
    into v_coord_uid
  from auth.users u
  where lower(u.email) = lower(trim(v_coordinator_email))
    and u.email_confirmed_at is not null
  limit 1;

  if v_coord_uid is null then
    raise exception 'No confirmed auth.users account found for email: %', v_coordinator_email;
  end if;

  -- Enforce that the referenced user is ALREADY an active, verified coordinator.
  if not exists (
    select 1
    from public.memberships m
    where m.user_id = v_coord_uid
      and m.role = 'coordinator'
      and m.verified_at is not null
      and m.account_status = 'active'
  ) then
    raise exception 'Account % does not already hold an active verified coordinator membership. Provision a coordinator via official bootstrap first.', v_coordinator_email;
  end if;

  -- 1. Isolated Demo Organization & Community
  insert into public.organizations (id, name, is_approved, application_open)
  values (v_demo_org, '[DEMO] Karnataka Coastal Relief Network', true, true)
  on conflict (id) do update
    set name = excluded.name,
        is_approved = true,
        application_open = true;

  insert into public.communities (id, organization_id, name, application_open, public_help_open)
  values (v_demo_comm, v_demo_org, '[DEMO] Dakshina Kannada District', true, true)
  on conflict (id) do update
    set name = excluded.name,
        application_open = true,
        public_help_open = true;

  -- 2. Scope existing authorized Coordinator to the isolated Demo Community
  insert into public.memberships (user_id, organization_id, community_id, role, verified_at, account_status)
  values (v_coord_uid, v_demo_org, v_demo_comm, 'coordinator', now(), 'active')
  on conflict do nothing;

  -- Ensure Coordinator has a profile row
  insert into public.profiles (user_id, display_name)
  values (v_coord_uid, 'District Coordinator [DEMO Scope]')
  on conflict (user_id) do nothing;

  -- 3. Initial Approved [DEMO] Shelters (authenticated users cannot INSERT shelters directly)
  -- Shelter 1 stays unassigned (manager_id = null) until the demo shelter_manager application is approved.
  insert into public.shelters (
    id, organization_id, community_id, manager_id, name, address,
    capacity, occupancy, status, is_approved, latitude, longitude,
    contact_person, contact_phone, facilities, accessibility
  ) values
    (
      'd0000000-0000-4000-8000-000000000101', v_demo_org, v_demo_comm, null,
      '[DEMO] Ullal Govt Polytechnic Relief Center',
      'Kotepura Main Road, Ullal, Mangaluru, Dakshina Kannada 575020',
      120, 45, 'open', true, 12.8086, 74.8512,
      'Divya Rao [DEMO]', '+91 824 2461101',
      array['Drinking Water', 'Hot Meals', 'Basic Medical', 'Backup Power'],
      'Ground-floor ramps, accessible washrooms, Kannada/Tulu/Hindi signage'
    ),
    (
      'd0000000-0000-4000-8000-000000000102', v_demo_org, v_demo_comm, null,
      '[DEMO] Town Hall Cyclone Relief Camp, Mangaluru',
      'Hampankatta Circle, Mangaluru, Dakshina Kannada 575001',
      250, 140, 'open', true, 12.8691, 74.8422,
      'Raghavendra Bhat [DEMO]', '+91 824 2421102',
      array['Drinking Water', 'Full Medical', 'Hot Meals', 'Backup Power', 'Sanitation'],
      'Step-free main hall entrance, wheelchair bays, dedicated medical isolation room'
    ),
    (
      'd0000000-0000-4000-8000-000000000103', v_demo_org, v_demo_comm, null,
      '[DEMO] Bantwal Taluk Stadium Flood Shelter',
      'BC Road, Bantwal, Dakshina Kannada 574219',
      180, 158, 'limited', true, 12.8938, 75.0365,
      'Manjunath Alva [DEMO]', '+91 8255 232103',
      array['Drinking Water', 'Basic Medical', 'Hot Meals'],
      'Covered pavilion access, priority family/elderly seating'
    ),
    (
      'd0000000-0000-4000-8000-000000000104', v_demo_org, v_demo_comm, null,
      '[DEMO] Mulki Community Hall Standby Shelter',
      'NH-66 Junction, Mulki, Dakshina Kannada 574154',
      100, 0, 'standby', true, 13.0908, 74.7948,
      'Shobha Kulkarni [DEMO]', '+91 824 2291104',
      array['Drinking Water', 'Backup Power'],
      'Wide courtyard entry, standby generator tested'
    )
  on conflict (id) do nothing;

  -- 4. Auxiliary open team for optional Batch 2 team_member registration
  insert into public.teams (
    id, organization_id, community_id, name, accepting_members,
    capabilities, operating_area, verification_status, availability
  ) values (
    'd0000000-0000-4000-8000-000000000201', v_demo_org, v_demo_comm,
    '[DEMO] Coastal Medical & Cyclone Support Team', true,
    array['Medical Triage', 'Relief Distribution', 'Shelter Support'],
    'Mangaluru, Ullal & Mulki Coastal Belt', 'pending', 'off_duty'
  )
  on conflict (id) do nothing;

  -- 5. NDMA SACHET [DEMO] External Alerts & Feed State (client INSERTs are blocked by RLS)
  insert into public.external_alerts (
    id, organization_id, community_id, source_name, source_identifier, sender,
    event_type, category, headline, description, severity, urgency, certainty,
    affected_area, latitude, longitude, instructions, language,
    source_published_at, effective_at, expires_at, source_url,
    cap_status, cap_msg_type, raw_xml, verification_status
  ) values
    (
      'd0000000-0000-4000-8000-000000000501', v_demo_org, v_demo_comm,
      'NDMA SACHET', 'DEMO-SACHET-KA-DK-2026-001', 'Karnataka-SNDMC / IMD Bengaluru',
      'Extremely Heavy Rainfall & Flood', 'Met',
      '[DEMO] Red Alert: Extremely Heavy Rain over Dakshina Kannada & Netravati Basin',
      'IMD Bengaluru forecasts isolated extremely heavy rainfall (>204 mm in 24 hrs) across Bantwal, Belthangady and Mangaluru taluks with rapid rise in Netravati river levels.',
      'Extreme', 'Immediate', 'Observed',
      'Dakshina Kannada (Bantwal, Panemangalore, Mangaluru)', 12.8912, 75.0345,
      'Evacuate low-lying riverbanks along Netravati and Phalguni. Move livestock and essential medicines to designated relief camps.',
      'en-IN',
      now() - interval '90 minutes', now() - interval '90 minutes', now() + interval '48 hours',
      'https://sachet.ndma.gov.in/', 'Actual', 'Alert', '<alert><identifier>DEMO-SACHET-KA-DK-2026-001</identifier></alert>', 'pending'
    ),
    (
      'd0000000-0000-4000-8000-000000000502', v_demo_org, v_demo_comm,
      'NDMA SACHET', 'DEMO-SACHET-KA-DK-2026-002', 'INCOIS / Karnataka-SNDMC',
      'High Wave & Storm Surge', 'Met',
      '[DEMO] Orange Alert: High Wave & Squally Wind along Ullal–Panambur Coast',
      'INCOIS warns of 3.2m–4.0m high waves and 55–65 kmph squally winds along the Dakshina Kannada coastline over the next 36 hours.',
      'Severe', 'Expected', 'Likely',
      'Ullal, Someshwara, Panambur & Surathkal Coast', 12.8250, 74.8390,
      'Fishermen advised not to venture into the Arabian Sea. Secure coastal boats and avoid shoreline roads during high tide.',
      'en-IN',
      now() - interval '2 hours', now() - interval '2 hours', now() + interval '36 hours',
      'https://sachet.ndma.gov.in/', 'Actual', 'Alert', '<alert><identifier>DEMO-SACHET-KA-DK-2026-002</identifier></alert>', 'pending'
    ),
    (
      'd0000000-0000-4000-8000-000000000503', v_demo_org, v_demo_comm,
      'NDMA SACHET', 'DEMO-SACHET-KA-DK-2026-003', 'Karnataka-SNDMC',
      'Thunderstorm & Lightning', 'Met',
      '[DEMO] Yellow Advisory: Isolated Thunderstorm in Puttur–Sullia Ghats',
      'Moderate thunderstorm with gusty winds (30–40 kmph) reported over inland ghat sections. Duplicate regional bulletin for demo triage.',
      'Moderate', 'Future', 'Possible',
      'Puttur & Sullia Ghat Sections', 12.7685, 75.2071,
      'Avoid shelter under isolated trees and keep away from overhead power lines.',
      'en-IN',
      now() - interval '3 hours', now() - interval '3 hours', now() + interval '18 hours',
      'https://sachet.ndma.gov.in/', 'Actual', 'Alert', '<alert><identifier>DEMO-SACHET-KA-DK-2026-003</identifier></alert>', 'pending'
    ),
    (
      'd0000000-0000-4000-8000-000000000504', v_demo_org, v_demo_comm,
      'NDMA SACHET', 'DEMO-SACHET-KA-DK-2026-004', 'IMD Bengaluru',
      'Heavy Rain Watch', 'Met',
      '[DEMO] Expired Advisory: Coastal Rain Watch (Cleared)',
      'Earlier coastal rain watch period has elapsed.',
      'Minor', 'Past', 'Observed',
      'Mulki–Moodbidri Belt', 13.0710, 74.9850,
      'Continue normal monitoring.',
      'en-IN',
      now() - interval '3 days', now() - interval '3 days', now() - interval '12 hours',
      'https://sachet.ndma.gov.in/', 'Actual', 'Alert', '<alert><identifier>DEMO-SACHET-KA-DK-2026-004</identifier></alert>', 'expired'
    )
  on conflict (organization_id, community_id, source_name, source_identifier) do nothing;

  insert into public.external_feed_state (
    organization_id, community_id, feed_key, source_name, feed_url,
    last_successful_fetch_at, last_attempted_fetch_at, last_status,
    last_error, last_imported_count, last_updated_count
  ) values (
    v_demo_org, v_demo_comm, 'ndma_sachet_karnataka_demo', 'NDMA SACHET',
    'https://sachet.ndma.gov.in/cap_public_website/rss/rss_karnataka.xml',
    now() - interval '20 minutes', now() - interval '20 minutes', 'ok',
    '', 4, 0
  )
  on conflict (organization_id, community_id, feed_key) do update
    set last_successful_fetch_at = excluded.last_successful_fetch_at,
        last_attempted_fetch_at = excluded.last_attempted_fetch_at,
        last_status = 'ok',
        last_error = '';
end $$;

commit;
