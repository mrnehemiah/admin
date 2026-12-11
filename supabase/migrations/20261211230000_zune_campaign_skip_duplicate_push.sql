-- Avoid a second FCM dispatch when a campaign sends both In-app and Push.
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
  if coalesce(new.data ->> 'skip_push', 'false') = 'true' then
    return new;
  end if;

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
