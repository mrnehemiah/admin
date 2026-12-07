-- Keep Admin-only event notifications inside public.admin_notifications.
-- The previous fan-out copied every Admin event into public.notifications,
-- which is also consumed by the Marketplace customer notification center.
-- Admin UI reads public.admin_notifications directly, so this copy is unnecessary
-- and risks exposing internal security/audit events to Marketplace users.

begin;

create or replace function private.zune_fanout_admin_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  -- Intentionally do not insert into public.notifications.
  -- The source row remains available to Admin Notifications and Security Center.
  return new;
end;
$function$;

-- Remove only legacy fan-out copies created by the old trigger.
-- Preserve the canonical public.admin_notifications and security_events records.
delete from public.notifications n
where coalesce(n.data, '{}'::jsonb) ? 'admin_notification_id';

commit;
