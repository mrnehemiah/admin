-- Enforce saved per-user communication preferences for event Email and Push.
-- Unset preferences preserve the existing delivery behavior. Critical security/account
-- events remain deliverable even when optional channels or topics are disabled.
begin;

create or replace function private.zune_user_notification_preference_allows(
  p_user_id uuid,
  p_channel text,
  p_type text,
  p_payload jsonb default '{}'::jsonb
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_preferences jsonb;
  v_account_notifications jsonb;
  v_priority text;
  v_topic text;
  v_enabled boolean;
begin
  select coalesce(pp.preferences, '{}'::jsonb)
    into v_preferences
    from public.privacy_preferences pp
   where pp.user_id = p_user_id
   limit 1;

  v_account_notifications := coalesce(v_preferences -> 'account_notifications', '{}'::jsonb);

  select nt.priority
    into v_priority
    from public.notification_types nt
   where nt.type_key = p_type
   limit 1;

  -- Security and critical account/system events are never suppressed by user
  -- communication preferences. This does not disable admin-level channel controls.
  if lower(coalesce(p_type, '')) like 'security\_%'
     or lower(coalesce(p_type, '')) in (
       'account_locked', 'account_email_changed',
       'account_password_changed', 'account_password_reset'
     )
     or v_priority = 'critical' then
    return true;
  end if;

  if p_channel in ('email', 'push', 'in_app') then
    v_enabled := coalesce(
      (v_account_notifications -> 'channels' ->> p_channel)::boolean,
      true
    );
    if not v_enabled then
      return false;
    end if;
  end if;

  -- Apply only mappings supported by the current notification type taxonomy.
  -- Unknown types retain legacy delivery behavior.
  if lower(coalesce(p_type, '')) like 'order%'
     or lower(coalesce(p_type, '')) in ('seller_new_order', 'seller_order_cancelled')
     or lower(coalesce(p_type, '')) like 'driver_delivery_%' then
    v_topic := 'orders';
  elsif lower(coalesce(p_type, '')) like 'payment%'
     or lower(coalesce(p_type, '')) like 'wallet%'
     or lower(coalesce(p_type, '')) like 'withdrawal%'
     or lower(coalesce(p_type, '')) like 'refund%' then
    v_topic := 'wallet';
  elsif lower(coalesce(p_type, '')) like 'product_update%'
     or lower(coalesce(p_type, '')) like 'service_update%' then
    v_topic := 'product_updates';
  elsif lower(coalesce(p_type, '')) like 'marketing%'
     or lower(coalesce(p_type, '')) like 'promotion%'
     or lower(coalesce(p_type, '')) like 'offer%'
     or lower(coalesce(p_type, '')) like 'campaign%' then
    v_topic := 'marketing';
  else
    v_topic := null;
  end if;

  if v_topic is not null then
    v_enabled := coalesce(
      (v_account_notifications -> 'topics' ->> v_topic)::boolean,
      true
    );
    if not v_enabled then
      return false;
    end if;
  end if;

  return true;
end;
$function$;

revoke all on function private.zune_user_notification_preference_allows(uuid, text, text, jsonb)
  from public, anon, authenticated;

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
  v_locale text;
  v_payload jsonb;
begin
  select nt.id, nt.enabled, nt.allowed_channels
    into v_type_id, v_enabled, v_channels
    from public.notification_types nt
   where nt.type_key = new.type
   limit 1;

  if not found or not coalesce(v_enabled, false)
     or not ('email' = any(coalesce(v_channels, array[]::text[]))) then
    return new;
  end if;

  select coalesce(cs.enabled, false)
    into v_email_enabled
    from public.notification_channel_settings cs
   where cs.channel = 'email'
   limit 1;

  if not coalesce(v_email_enabled, false)
     or not private.zune_user_notification_preference_allows(
       new.user_id, 'email', new.type, coalesce(new.data, '{}'::jsonb)
     ) then
    return new;
  end if;

  v_locale := coalesce(
    (select lower(nul.locale)
       from public.notification_user_locales nul
      where nul.user_id = new.user_id
      limit 1),
    'en'
  );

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
    (v_type_id, new.user_id, 'email', v_locale, v_payload, 'queued',
     'event-email:' || new.id::text)
  on conflict (dedupe_key) do nothing;

  return new;
end;
$function$;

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

  if not private.zune_user_notification_preference_allows(
    new.user_id, 'push', new.type, coalesce(new.data, '{}'::jsonb)
  ) then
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

commit;
