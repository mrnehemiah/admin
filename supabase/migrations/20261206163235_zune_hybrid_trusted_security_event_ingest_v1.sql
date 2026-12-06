-- Trusted server-side entry point for confirmed compromise signals.
-- Only the Supabase service_role can call this function; it never exposes service credentials to clients.
create or replace function public.zune_report_confirmed_security_event(
  p_user_id uuid,
  p_event_type text,
  p_session_id uuid default null,
  p_evidence jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_event_id uuid;
  v_evidence jsonb;
begin
  if coalesce((select auth.jwt())->>'role','') <> 'service_role' then
    raise exception 'Trusted server role required' using errcode='42501';
  end if;
  if p_user_id is null or not exists(select 1 from public.profiles p where p.id=p_user_id) then
    raise exception 'A valid ZUNE user is required' using errcode='22023';
  end if;
  if p_event_type not in ('confirmed_session_compromise','confirmed_account_takeover') then
    raise exception 'Unsupported confirmed security event type' using errcode='22023';
  end if;
  if p_evidence is not null and pg_column_size(p_evidence)>2048 then
    raise exception 'Evidence payload exceeds the 2 KB limit' using errcode='22023';
  end if;
  v_evidence := jsonb_build_object(
    'signal',left(coalesce(p_evidence->>'signal','confirmed_by_trusted_backend'),120),
    'confidence',left(coalesce(p_evidence->>'confidence','high'),24),
    'reference',left(coalesce(p_evidence->>'reference',''),120)
  );
  if p_event_type='confirmed_session_compromise' and p_session_id is not null then
    v_evidence := v_evidence || jsonb_build_object('session_id',p_session_id);
  end if;
  insert into public.security_events(user_id,event_type,severity,source,details)
  values(p_user_id,p_event_type,'critical','auth.session_guard',v_evidence)
  returning id into v_event_id;
  return v_event_id;
end;
$function$;
revoke all on function public.zune_report_confirmed_security_event(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.zune_report_confirmed_security_event(uuid,text,uuid,jsonb) to service_role;
