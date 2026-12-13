-- =============================================================================
-- CDARM Demo Data — Safe Cleanup SQL (Supabase SQL Editor)
-- =============================================================================
-- Purpose:
--   Safely removes ONLY records belonging to the isolated demo scope:
--     Organization: [DEMO] Karnataka Coastal Relief Network
--                   (d0000000-0000-4000-8000-000000000001)
--     Community:    [DEMO] Dakshina Kannada District
--                   (d0000000-0000-4000-8000-000000000002)
--   and removes ONLY demo-created auth.users whose email matches
--   `demo.%@cdarm.example` and who hold no memberships in any real org.
--
-- Safety Guarantees:
--   - Does NOT touch any other organization, community, or production data.
--   - Does NOT delete or alter your real Coordinator auth.users account or
--     your real organization/community memberships.
--   - Deletes rows in strict foreign-key dependency order inside one transaction.
--   - Does NOT execute automatically; run manually when you want to tear down
--     the demo environment.
-- =============================================================================

begin;

do $$
declare
  v_demo_org  constant uuid := 'd0000000-0000-4000-8000-000000000001';
  v_demo_comm constant uuid := 'd0000000-0000-4000-8000-000000000002';
  v_demo_users uuid[];
  v_doc_paths text[];
  v_inc_docs text[];
  v_help_docs text[];
begin
  -- Collect only synthetic demo accounts created for this demo scope
  select coalesce(array_agg(u.id), '{}')
    into v_demo_users
  from auth.users u
  where u.email ~ '^demo\.[a-z0-9._-]+@cdarm\.example$'
    and not exists (
      select 1
      from public.memberships m
      where m.user_id = u.id
        and m.organization_id <> v_demo_org
    );

  -- Collect storage paths to clean up metadata (note: storage objects can also
  -- be pruned cleanly from Supabase Storage dashboard if desired)
  select coalesce(array_agg(d.storage_path), '{}')
    into v_doc_paths
  from public.verification_documents d
  join public.verification_applications a on a.id = d.application_id
  where a.organization_id = v_demo_org;

  select coalesce(array_agg(d.storage_path), '{}')
    into v_inc_docs
  from public.incident_documents d
  join public.incidents i on i.id = d.incident_id
  where i.organization_id = v_demo_org;

  select coalesce(array_agg(d.storage_path), '{}')
    into v_help_docs
  from public.help_request_documents d
  join public.help_requests h on h.id = d.help_request_id
  where h.organization_id = v_demo_org;

  -- 1. Notifications & real-time signals
  delete from public.user_notifications
   where organization_id = v_demo_org
      or user_id = any(v_demo_users);

  delete from public.user_update_signals
   where user_id = any(v_demo_users);

  delete from public.help_request_notifications
   where organization_id = v_demo_org;

  delete from public.help_request_documents
   where help_request_id in (
     select id from public.help_requests where organization_id = v_demo_org
   );

  -- 2. Conversations & operational messages
  delete from public.operational_messages
   where organization_id = v_demo_org;

  delete from public.conversation_members
   where conversation_id in (
     select id from public.conversations where organization_id = v_demo_org
   );

  delete from public.conversations
   where organization_id = v_demo_org;

  -- 3. Alerts & external SACHET queue (before incidents due to linked_incident_id FK)
  delete from public.alert_acknowledgements
   where alert_id in (
     select id from public.emergency_alerts where organization_id = v_demo_org
   );

  delete from public.alert_history
   where alert_id in (
     select id from public.emergency_alerts where organization_id = v_demo_org
   );

  delete from public.external_alerts
   where organization_id = v_demo_org;

  delete from public.external_feed_state
   where organization_id = v_demo_org;

  delete from public.emergency_alerts
   where organization_id = v_demo_org;

  -- 4. Assignments & history
  delete from public.assignment_history
   where assignment_id in (
     select id from public.operational_assignments where organization_id = v_demo_org
   );

  delete from public.operational_assignments
   where organization_id = v_demo_org;

  -- 5. Resource allocations & response links
  -- Temporarily disable allocate_stock only for this demo cleanup delete so
  -- demo allocations with fulfilled_quantity > 0 can be removed cleanly, then re-enable.
  if exists (
    select 1
    from public.response_allocations a
    join public.resource_inventory r on r.id = a.resource_id
    where r.organization_id = v_demo_org
  ) then
    alter table public.response_allocations disable trigger allocate_stock;

    delete from public.response_allocations
     where resource_id in (
       select id from public.resource_inventory where organization_id = v_demo_org
     );

    alter table public.response_allocations enable trigger allocate_stock;
  end if;

  delete from public.inventory_history
   where resource_id in (
     select id from public.resource_inventory where organization_id = v_demo_org
   );

  delete from public.response_links
   where incident_id in (select id from public.incidents where organization_id = v_demo_org)
      or help_request_id in (select id from public.help_requests where organization_id = v_demo_org)
      or shelter_id in (select id from public.shelters where organization_id = v_demo_org)
      or destination_shelter_id in (select id from public.shelters where organization_id = v_demo_org);

  -- 6. Incident & help-request child records
  delete from public.response_history
   where incident_id in (select id from public.incidents where organization_id = v_demo_org)
      or help_request_id in (select id from public.help_requests where organization_id = v_demo_org);

  delete from public.incident_notes
   where incident_id in (select id from public.incidents where organization_id = v_demo_org);

  delete from public.incident_assignments
   where incident_id in (select id from public.incidents where organization_id = v_demo_org);

  delete from public.incident_documents
   where incident_id in (select id from public.incidents where organization_id = v_demo_org);

  -- 7. Map positions
  delete from public.map_positions
   where resource_id in (select id from public.resource_inventory where organization_id = v_demo_org)
      or team_id in (select id from public.teams where organization_id = v_demo_org);

  -- 8. Verification applications & documents (must precede shelters due to shelter_id FK)
  delete from public.application_history
   where application_id in (
     select id from public.verification_applications where organization_id = v_demo_org
   );

  delete from public.verification_documents
   where application_id in (
     select id from public.verification_applications where organization_id = v_demo_org
   );

  delete from public.verification_applications where organization_id = v_demo_org;

  -- 9. Core operational entities
  delete from public.incidents where organization_id = v_demo_org;
  delete from public.help_requests where organization_id = v_demo_org;

  delete from public.shelter_history
   where shelter_id in (select id from public.shelters where organization_id = v_demo_org);

  delete from public.shelters where organization_id = v_demo_org;
  delete from public.resource_inventory where organization_id = v_demo_org;

  -- 10. Teams & memberships (removes Coordinator's demo community link too, never real memberships)
  delete from public.team_members where organization_id = v_demo_org;
  delete from public.teams where organization_id = v_demo_org;

  delete from public.membership_responsibilities
   where membership_id in (
     select id from public.memberships where organization_id = v_demo_org
   );

  delete from public.volunteer_profiles
   where membership_id in (
     select id from public.memberships where organization_id = v_demo_org
   );

  delete from public.memberships where organization_id = v_demo_org;

  -- 11. Storage objects owned by demo records
  delete from storage.objects
   where (bucket_id = 'verification-documents' and name = any(v_doc_paths))
      or (bucket_id = 'incident-attachments' and name = any(v_inc_docs))
      or (bucket_id = 'help-request-photos' and name = any(v_help_docs));

  -- 12. Synthetic demo user profiles, audit log for demo org, and isolated demo tenant
  delete from public.profiles
   where user_id = any(v_demo_users);

  delete from public.audit_log
   where organization_id = v_demo_org;

  delete from public.communities
   where id = v_demo_comm and organization_id = v_demo_org;

  delete from public.organizations
   where id = v_demo_org;

  -- 13. Synthetic demo Auth accounts (only demo.%@cdarm.example with zero remaining memberships)
  delete from auth.users u
   where u.id = any(v_demo_users)
     and u.email ~ '^demo\.[a-z0-9._-]+@cdarm\.example$'
     and not exists (select 1 from public.memberships m where m.user_id = u.id);
end $$;

commit;
