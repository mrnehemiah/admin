-- Detect unusually distributed successful sign-ins from trusted Supabase Auth audit records.
-- This creates a high-severity review case only; it does not revoke sessions or suspend accounts.
create or replace function private.zune_security_audit_monitor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_text text;
  v_actor uuid;
  v_ip_count integer := 0;
begin
  if coalesce(new.payload->>'action','') <> 'login' then
    return new;
  end if;
  v_actor_text := new.payload->>'actor_id';
  if coalesce(v_actor_text,'') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return new;
  end if;
  v_actor := v_actor_text::uuid;
  select count(distinct a.ip_address) into v_ip_count
  from auth.audit_log_entries a
  where a.payload->>'action'='login'
    and a.payload->>'actor_id'=v_actor_text
    and a.created_at>=now()-interval '10 minutes'
    and a.ip_address is not null and btrim(a.ip_address)<>'';
  if v_ip_count>=3 and not exists (
    select 1 from public.security_events e
    where e.user_id=v_actor and e.event_type='unusual_login_ip_pattern'
      and e.occurred_at>=now()-interval '10 minutes'
  ) then
    insert into public.security_events(user_id,event_type,severity,source,details)
    values(v_actor,'unusual_login_ip_pattern','high','auth.audit_monitor',
      jsonb_build_object('distinct_ip_count',v_ip_count,'window_minutes',10,
        'detection','three_or_more_distinct_successful_login_ips',
        'automated_action','none_requires_admin_review'));
  end if;
  return new;
end;
$function$;
drop trigger if exists zune_security_audit_monitor_on_auth_login on auth.audit_log_entries;
create trigger zune_security_audit_monitor_on_auth_login
after insert on auth.audit_log_entries
for each row execute function private.zune_security_audit_monitor();
