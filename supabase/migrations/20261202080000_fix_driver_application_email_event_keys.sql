-- Fix Driver application notification keys so the email outbox can resolve templates.
-- This is a proposed migration; it must be reviewed and explicitly approved before production application.
begin;

insert into public.notification_types
  (type_key, name, description, priority, allowed_channels, is_system)
values
  ('driver_application_rejected',
   'Driver Application Rejected',
   'ZUNE email event template: Driver Application Rejected',
   'normal',
   array['email','in_app','push']::text[],
   true)
on conflict (type_key) do nothing;

with seed(type_key, locale, subject, title, body, action_label) as (
  values
    ('driver_application_rejected','sw',
     'Ombi la dereva halijakubaliwa',
     'Maombi ya Driver hayajaidhinishwa',
     'Maombi yako ya Driver hayajaidhinishwa. Maelezo ya Admin: {{review_note}}. Fungua akaunti yako kuona hatua zinazofuata.',
     'Angalia maelezo'),
    ('driver_application_rejected','en',
     'Your driver application was not approved',
     'Driver application declined',
     'Your Driver application was not approved. Admin notes: {{review_note}}. Open your account to review the next steps.',
     'Review details')
)
insert into public.notification_templates
  (type_id, channel, locale, version, subject, title, body, html_body, action_label, status)
select
  t.id, 'email', s.locale, 1, s.subject, s.title, s.body, null, s.action_label, 'published'
from seed s
join public.notification_types t on t.type_key = s.type_key
on conflict (type_id, channel, locale, version) do nothing;

create or replace function private.zune_delivery_application_notification_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status is distinct from old.status and new.status in ('approved','rejected') then
    perform private.zune_delivery_notify_driver(
      new.user_id,
      case
        when new.status = 'approved' then 'driver_account_approved'
        else 'driver_application_rejected'
      end,
      case
        when new.status = 'approved' then 'Maombi ya dereva yameidhinishwa'
        else 'Maombi ya dereva yamekataliwa'
      end,
      case
        when new.status = 'approved' then 'Driver application approved'
        else 'Driver application rejected'
      end,
      case
        when new.status = 'approved' then 'Hongera! Akaunti yako ya dereva imeidhinishwa. Kamilisha nyaraka na taarifa zinazohitajika.'
        else 'Maombi yako hayajaidhinishwa. Fungua akaunti kuona maelezo na hatua zinazofuata.'
      end,
      case
        when new.status = 'approved' then 'Congratulations! Your driver account has been approved. Complete any remaining requirements.'
        else 'Your application was not approved. Open your account for details and next steps.'
      end,
      './profile.html',
      jsonb_build_object('application_id', new.id, 'status', new.status, 'review_note', new.review_note)
    );
  end if;
  return new;
end;
$function$;

commit;
