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

  if not coalesce(v_email_enabled, false) then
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