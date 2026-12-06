-- Add separately so the enum values are committed before functions use them in the next migration.
alter type public.app_role add value if not exists 'coordinator_team';
alter type public.app_role add value if not exists 'rescue_team';
