-- Connect marketplace domain events to the ZUNE notification engine.
-- Existing in-app notifications remain the source of truth. This migration adds
-- email queueing, Admin event fan-out, security alerts, and withdrawal alerts.

insert into public.notification_types
  (type_key, name, description, enabled, priority, allowed_channels, is_system)
values
  ('order', 'Order updates', 'New orders and order status changes.', true, 'high', array['email','in_app','push'], true),
  ('payment', 'Payment updates', 'Payment status and confirmation events.', true, 'high', array['email','in_app','push'], true),
  ('seller_application', 'Seller applications', 'Seller application submission and review outcomes.', true, 'normal', array['email','in_app','push'], true),
  ('account', 'Account updates', 'Important account status and role changes.', true, 'high', array['email','in_app','push'], true),
  ('verification', 'Verification updates', 'Verification status changes.', true, 'normal', array['email','in_app','push'], true),
  ('admin_event', 'Admin activity alerts', 'Marketplace events requiring Admin attention.', true, 'high', array['email','in_app','push'], true),
  ('security_alert', 'Security alerts', 'High and critical security events for Admins.', true, 'critical', array['email','in_app','push'], true),
  ('withdrawal', 'Withdrawal updates', 'Withdrawal request and payout status changes.', true, 'high', array['email','in_app','push'], true)
on conflict (type_key) do nothing;

create or replace function private.zune_enqueue_email_from_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_type_id uuid;
  v_enabled boolean;
  v_channels text[];
  v_email_enabled boolean;
  v_locale text := 'en';
  v_payload jsonb;
begin
  select nt.id, nt.enabled, nt.allowed_channels
    into v_type_id, v_enabled, v_channels
    from public.notification_types nt
   where nt.type_key = new.type
   limit 1;

  if not found or not coalesce(v_enabled, false) or not ('email' = any(coalesce(v_channels, array[]::text[]))) then
    return new;
  end if;

  select coalesce(cs.enabled, false)
    into v_email_enabled
    from public.notification_channel_settings cs
   where cs.channel = 'email'
   limit 1;

  if not coalesce(v_email_enabled, false) then
    return new;
  end if;

  select coalesce(nul.locale, 'en')
    into v_locale
    from public.notification_user_locales nul
   where nul.user_id = new.user_id
   limit 1;

  v_payload := jsonb_build_object(
    'title_sw', new.title_sw,
    'title_en', new.title_en,
    'body_sw', new.body_sw,
    'body_en', new.body_en,
    'action_url', new.action_url,
    'notification_id', new.id,
    'notification_type', new.type,
    'data', coalesce(new.data, '{}'::jsonb)
  );

  insert into public.notification_outbox
    (type_id, user_id, channel, locale, payload, status, dedupe_key)
  values
    (v_type_id, new.user_id, 'email', lower(v_locale), v_payload, 'queued',
     'event-email:' || new.id::text)
  on conflict (dedupe_key) do nothing;

  return new;
end;
$function$;

drop trigger if exists zune_enqueue_email_for_notifications on public.notifications;
create trigger zune_enqueue_email_for_notifications
after insert on public.notifications
for each row execute function private.zune_enqueue_email_from_notification();

create or replace function private.zune_fanout_admin_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin record;
  v_title_sw text;
  v_title_en text;
  v_body_sw text;
  v_body_en text;
begin
  v_title_sw := coalesce(new.title, 'Taarifa ya ZUNE');
  v_title_en := coalesce(new.title, 'ZUNE alert');
  v_body_sw := coalesce(new.message, 'Kuna tukio jipya linalohitaji kuangaliwa.');
  v_body_en := coalesce(new.message, 'A new event requires your attention.');

  for v_admin in
    select p.id
      from public.profiles p
     where p.role::text = 'admin'
       and p.removed_at is null
       and coalesce(p.account_status, 'active') = 'active'
  loop
    insert into public.notifications
      (user_id, type, title_sw, title_en, body_sw, body_en, action_url, data)
    values
      (v_admin.id, 'admin_event', v_title_sw, v_title_en, v_body_sw, v_body_en,
       case
         when new.target_page is not null and new.target_page <> ''
         then '/admin/pages/' || regexp_replace(new.target_page, '[^a-zA-Z0-9_-]', '', 'g') || '.html'
         else '/admin/pages/notifications.html'
       end,
       jsonb_build_object(
         'admin_notification_id', new.id,
         'event_type', new.event_type,
         'entity_table', new.entity_table,
         'entity_id', new.entity_id,
         'priority', new.priority,
         'source_table', new.source_table,
         'source_id', new.source_id
       ));
  end loop;

  return new;
end;
$function$;

drop trigger if exists zune_fanout_admin_notifications on public.admin_notifications;
create trigger zune_fanout_admin_notifications
after insert on public.admin_notifications
for each row execute function private.zune_fanout_admin_notification();

create or replace function private.zune_notify_security_event_admins()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if lower(new.severity) not in ('high', 'critical') then
    return new;
  end if;

  insert into public.admin_notifications
    (event_type, title, message, entity_table, entity_id, actor_id, metadata,
     type, priority, source_table, source_id, target_page)
  values
    ('security_alert', 'Security alert',
     case when lower(new.severity) = 'critical'
       then 'Tukio muhimu la usalama limegunduliwa. Kagua Security Center.'
       else 'Tukio la usalama limegunduliwa. Kagua Security Center.'
     end,
     'security_events', new.id::text, null,
     jsonb_build_object('severity', new.severity, 'event_type', new.event_type),
     'security_alert', lower(new.severity), 'security_events', new.id::text, 'security');

  return new;
end;
$function$;

drop trigger if exists zune_notify_security_event_admins on public.security_events;
create trigger zune_notify_security_event_admins
after insert on public.security_events
for each row execute function private.zune_notify_security_event_admins();

create or replace function private.zune_notify_withdrawal_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_title_sw text;
  v_title_en text;
  v_body_sw text;
  v_body_en text;
  v_event text;
begin
  if tg_op = 'UPDATE' and old.status is not distinct from new.status then
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_title_sw := 'Ombi la kutoa fedha limepokelewa';
    v_title_en := 'Withdrawal request received';
    v_body_sw := 'Tumepokea ombi lako la kutoa fedha. Hali: ' || new.status || '.';
    v_body_en := 'Your withdrawal request has been received. Status: ' || new.status || '.';
    v_event := 'withdrawal_requested';
  else
    v_title_sw := 'Hali ya ombi la kutoa fedha imebadilika';
    v_title_en := 'Withdrawal status updated';
    v_body_sw := 'Hali ya ombi lako la kutoa fedha imebadilika kuwa: ' || new.status || '.';
    v_body_en := 'Your withdrawal request status changed to: ' || new.status || '.';
    v_event := 'withdrawal_status_changed';
  end if;

  insert into public.notifications
    (user_id, type, title_sw, title_en, body_sw, body_en, data)
  values
    (new.user_id, 'withdrawal', v_title_sw, v_title_en, v_body_sw, v_body_en,
     jsonb_build_object('withdrawal_id', new.id, 'status', new.status,
                        'amount', new.amount, 'currency', new.currency));

  insert into public.admin_notifications
    (event_type, title, message, entity_table, entity_id, actor_id, metadata,
     type, priority, source_table, source_id, target_page)
  values
    (v_event, v_title_sw, v_body_sw, 'withdrawal_requests', new.id::text,
     coalesce(new.reviewed_by, null),
     jsonb_build_object('status', new.status, 'amount', new.amount, 'currency', new.currency),
     'withdrawal', 'high', 'withdrawal_requests', new.id::text, 'withdrawals');

  return new;
end;
$function$;

drop trigger if exists zune_notify_withdrawal_events on public.withdrawal_requests;
create trigger zune_notify_withdrawal_events
after insert or update of status on public.withdrawal_requests
for each row execute function private.zune_notify_withdrawal_event();

-- Respect the Admin's per-type Push switch while retaining legacy behavior for
-- notification types that have not yet been registered in notification_types.
create or replace function public.zune_dispatch_push_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_secret text;
  v_type_enabled boolean;
  v_type_found boolean := false;
begin
  select (nt.enabled and ('push' = any(nt.allowed_channels)))
    into v_type_enabled
    from public.notification_types nt
   where nt.type_key = new.type
   limit 1;

  v_type_found := found;
  if v_type_found and not coalesce(v_type_enabled, false) then
    return new;
  end if;

  select d.decrypted_secret
    into v_secret
    from vault.decrypted_secrets d
   where d.name = 'zune_push_webhook_secret'
   limit 1;

  if v_secret is null then
    raise warning 'ZUNE push webhook secret is unavailable; notification row was saved without dispatch';
    return new;
  end if;

  perform net.http_post(
    url := 'https://rpkogiieegqgxqbzwxwo.supabase.co/functions/v1/zune-send-push',
    body := jsonb_build_object('record', to_jsonb(new)),
    params := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-zune-push-secret', v_secret
    ),
    timeout_milliseconds := 5000
  );

  return new;
end;
$function$;
