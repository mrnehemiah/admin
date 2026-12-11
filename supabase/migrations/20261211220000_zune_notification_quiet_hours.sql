-- Enforce user-selected Do Not Disturb quiet hours for Push delivery.
-- In-app notification rows remain available in the Marketplace inbox.
-- Critical security and critical-priority events always bypass quiet hours.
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
  v_quiet jsonb;
  v_timezone text;
  v_local_time time;
  v_start time;
  v_end time;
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

  -- Critical security/account/system events are never suppressed by user preferences.
  if lower(coalesce(p_type, '')) like 'security\_%'
     or lower(coalesce(p_type, '')) in (
       'account_locked', 'account_email_changed',
       'account_password_changed', 'account_password_reset'
     )
     or v_priority = 'critical' then
    return true;
  end if;

  -- Scheduled DND suppresses Push only; notifications remain in the in-app inbox.
  if p_channel = 'push' then
    v_quiet := coalesce(v_account_notifications -> 'quiet_hours', '{}'::jsonb);
    if coalesce((v_quiet ->> 'enabled')::boolean, false) then
      v_timezone := coalesce(nullif(v_quiet ->> 'timezone', ''), 'UTC');
      v_start := coalesce(nullif(v_quiet ->> 'start', '')::time, time '22:00');
      v_end := coalesce(nullif(v_quiet ->> 'end', '')::time, time '07:00');
      begin
        v_local_time := (now() at time zone v_timezone)::time;
      exception when others then
        v_local_time := (now() at time zone 'UTC')::time;
      end;

      if v_start < v_end then
        if v_local_time >= v_start and v_local_time < v_end then
          return false;
        end if;
      elsif v_local_time >= v_start or v_local_time < v_end then
        return false;
      end if;
    end if;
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
     or lower(coalesce(p_type, '')) like 'service_update%'
     or lower(coalesce(p_type, '')) like 'store_%' then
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

commit;
