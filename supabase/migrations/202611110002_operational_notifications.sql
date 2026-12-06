begin;
create function app_private.operational_notification_event() returns trigger language plpgsql security definer set search_path='' as $$
declare o uuid;c uuid;recipients uuid[];owner_id uuid;team uuid;heading text;cat text;link text;event text; r record;
begin
 event:=TG_TABLE_NAME||':'||new.id||':'||gen_random_uuid();
 if TG_TABLE_NAME='assignment_history' then
  select * into r from public.operational_assignments where id=new.assignment_id;
  o:=r.organization_id;c:=r.community_id;owner_id:=r.volunteer_id;team:=r.team_id;
  heading:='Assignment · '||new.status;cat:='assignment';link:='/assignments';
 elsif TG_TABLE_NAME='incidents' then
  if TG_OP='UPDATE' and (to_jsonb(new)-'updated_at')=(to_jsonb(old)-'updated_at') then return new;end if;
  o:=new.organization_id;c:=new.community_id;owner_id:=new.reporter_id;
  heading:='Incident · '||new.workflow_status;cat:='incident';link:='/report-incident?incident='||new.id;
 elsif TG_TABLE_NAME='help_requests' then
  if TG_OP='UPDATE' and new.stage=old.stage and new.assigned_team_id is not distinct from old.assigned_team_id then return new;end if;
  o:=new.organization_id;c:=new.community_id;owner_id:=new.requester_id;team:=new.assigned_team_id;
  heading:='Help request · '||new.stage;cat:='help_request';link:='/notifications';
 elsif TG_TABLE_NAME='inventory_history' then
  if new.action='inventory_updated' then return new;end if;
  select * into r from public.resource_inventory where id=new.resource_id;
  o:=r.organization_id;c:=r.community_id;owner_id:=r.provider_id;
  heading:='Resource allocation · '||new.action;cat:='resource';link:='/resources';
 elsif TG_TABLE_NAME='shelter_history' then
  select * into r from public.shelters where id=new.shelter_id;
  o:=r.organization_id;c:=r.community_id;owner_id:=r.manager_id;
  heading:='Shelter availability updated';cat:='shelter';link:='/shelters';
 elsif TG_TABLE_NAME='verification_applications' then
  if new.status not in ('approved','rejected') or (TG_OP='UPDATE' and new.status=old.status) then return new;end if;
  perform app_private.notify(new.organization_id,new.community_id,array[new.applicant_id],'registration','Registration · '||new.status,'/application-status',event);return new;
 end if;
 recipients:=app_private.coordinators(o,c);
 -- Coordinator links always open an authorized operational view.
 perform app_private.notify(o,c,recipients,cat,heading,case when cat in ('incident','help_request') then '/response-matrix?'||case when cat='incident' then 'incident' else 'help' end||'='||new.id else link end,event);
 if owner_id is not null then
  perform app_private.notify(o,c,array[owner_id],cat,heading,link,event);
 end if;
 if team is not null then
  select array_agg(distinct t.user_id) into recipients from public.team_members t join public.memberships m on m.user_id=t.user_id and m.community_id=c where t.team_id=team and m.role in ('rescue_team','team_member') and m.verified_at is not null and m.account_status='active';
  perform app_private.notify(o,c,recipients,cat,heading,'/assignments',event);
 end if;
 if TG_TABLE_NAME='incidents' then
  select array_agg(distinct u) into recipients from (
   select a.volunteer_id u from public.operational_assignments a where a.incident_id=new.id and a.status in ('offered','accepted','in_progress')
   union select tm.user_id from public.operational_assignments a join public.team_members tm on tm.team_id=a.team_id where a.incident_id=new.id and a.status in ('offered','accepted','in_progress')
  ) x;
  perform app_private.notify(o,c,recipients,cat,heading,'/assignments',event);
 end if;
 return new;
end $$;
create trigger assignment_notification after insert on public.assignment_history for each row execute function app_private.operational_notification_event();
create trigger incident_notification after insert or update on public.incidents for each row execute function app_private.operational_notification_event();
create trigger help_notification after insert or update on public.help_requests for each row execute function app_private.operational_notification_event();
create trigger resource_notification after insert on public.inventory_history for each row execute function app_private.operational_notification_event();
create trigger shelter_notification after insert on public.shelter_history for each row execute function app_private.operational_notification_event();
create trigger registration_notification after insert or update on public.verification_applications for each row execute function app_private.operational_notification_event();
revoke all on function app_private.operational_notification_event() from public,anon,authenticated;
commit;
