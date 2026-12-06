-- ZUNE Hybrid Security Response v1
-- Narrow automatic containment: revoke only one exact session when a trusted
-- auth.session_guard event confirms compromise. All broader actions require Admin review.
create table if not exists private.security_response_cases (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null unique,
  user_id uuid,
  event_type text not null,
  source text,
  severity text not null check (severity in ('high','critical')),
  action_type text not null check (action_type in ('revoke_all_sessions','temporary_suspend_account','admin_session_review','review_only')),
  status text not null check (status in ('auto_contained','pending_admin','approved','rejected','executed','failed')),
  summary text not null,
  reviewed_by uuid references public.profiles(id),
  review_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  executed_at timestamptz
);
create index if not exists security_response_cases_status_created_idx on private.security_response_cases(status, created_at desc);
create index if not exists security_response_cases_user_created_idx on private.security_response_cases(user_id, created_at desc);
create table if not exists private.security_response_audit (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references private.security_response_cases(id),
  actor_id uuid,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists security_response_audit_case_created_idx on private.security_response_audit(case_id, created_at desc);
alter table private.security_response_cases enable row level security;
alter table private.security_response_audit enable row level security;
revoke all on private.security_response_cases from public, anon, authenticated;
revoke all on private.security_response_audit from public, anon, authenticated;

create or replace function private.zune_security_response_ingest()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_is_admin boolean := false;
  v_session_id uuid;
  v_revoked integer := 0;
  v_action text := 'review_only';
  v_status text := 'pending_admin';
  v_summary text := 'High/critical security event requires Admin Mkuu review.';
  v_case_id uuid;
begin
  if new.severity not in ('high','critical') then return new; end if;
  if new.user_id is not null then
    select exists(select 1 from public.profiles p where p.id=new.user_id and p.role::text='admin'
      and coalesce(p.account_status,'active')='active' and p.removed_at is null) into v_is_admin;
  end if;
  if v_is_admin then
    v_action := 'admin_session_review';
    v_summary := 'Security event targets an Admin Mkuu identity. Automated account/session containment is prohibited; review manually.';
  elsif new.event_type='confirmed_account_takeover' and new.user_id is not null then
    v_action := 'temporary_suspend_account';
    v_summary := 'Confirmed account takeover signal. Temporary suspension and session revocation require Admin Mkuu approval.';
  elsif new.event_type='confirmed_session_compromise' and new.source='auth.session_guard'
    and new.user_id is not null
    and coalesce(new.details->>'session_id','') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_session_id := (new.details->>'session_id')::uuid;
    delete from auth.sessions s where s.id=v_session_id and s.user_id=new.user_id;
    get diagnostics v_revoked = row_count;
    v_action := 'revoke_all_sessions';
    if v_revoked=1 then
      v_status := 'auto_contained';
      v_summary := 'A single verified compromised session was revoked automatically. Other sessions were left untouched.';
    else
      v_summary := 'A confirmed session compromise was reported, but the exact session was not active. Admin review is required.';
    end if;
  elsif new.event_type='confirmed_session_compromise' and new.user_id is not null then
    v_action := 'revoke_all_sessions';
    v_summary := 'Session compromise signal lacks trusted exact-session proof. Revoking all sessions requires Admin approval.';
  end if;
  insert into private.security_response_cases(event_id,user_id,event_type,source,severity,action_type,status,summary)
  values(new.id,new.user_id,new.event_type,new.source,new.severity,v_action,v_status,v_summary)
  on conflict(event_id) do nothing returning id into v_case_id;
  if v_case_id is not null then
    insert into private.security_response_audit(case_id,actor_id,action,details)
    values(v_case_id,null,case when v_status='auto_contained' then 'automatic_single_session_revocation' else 'case_created' end,
      jsonb_build_object('event_id',new.id,'event_type',new.event_type,'source',new.source,'severity',new.severity,
        'sessions_revoked',v_revoked,'admin_target',v_is_admin));
  end if;
  return new;
end;
$function$;
drop trigger if exists zune_hybrid_security_response_on_event on public.security_events;
create trigger zune_hybrid_security_response_on_event after insert on public.security_events
for each row execute function private.zune_security_response_ingest();

create or replace function public.admin_list_security_response_cases(p_status text default null,p_limit integer default 50)
returns table(case_id uuid,event_id uuid,user_id uuid,event_type text,source text,severity text,action_type text,status text,
  summary text,created_at timestamptz,reviewed_by uuid,review_note text,reviewed_at timestamptz,executed_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $function$
begin
  if auth.uid() is null or not public.zune_is_admin() then raise exception 'Admin Mkuu access required' using errcode='42501'; end if;
  if p_status is not null and p_status not in ('auto_contained','pending_admin','approved','rejected','executed','failed') then
    raise exception 'Invalid security case status' using errcode='22023';
  end if;
  return query select c.id,c.event_id,c.user_id,c.event_type,c.source,c.severity,c.action_type,c.status,c.summary,
    c.created_at,c.reviewed_by,c.review_note,c.reviewed_at,c.executed_at
  from private.security_response_cases c where p_status is null or c.status=p_status
  order by c.created_at desc limit greatest(1,least(coalesce(p_limit,50),100));
end;
$function$;

create or replace function public.admin_review_security_response(p_case_id uuid,p_decision text,p_reason text)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_case private.security_response_cases%rowtype;
  v_target_is_admin boolean := false;
  v_sessions_revoked integer := 0;
  v_new_status text;
begin
  if auth.uid() is null or not public.zune_is_admin() then raise exception 'Admin Mkuu access required' using errcode='42501'; end if;
  if p_decision not in ('approve','reject') then raise exception 'Decision must be approve or reject' using errcode='22023'; end if;
  if p_reason is null or char_length(btrim(p_reason))<8 or char_length(p_reason)>500 then
    raise exception 'Provide an audit reason between 8 and 500 characters' using errcode='22023';
  end if;
  select * into v_case from private.security_response_cases where id=p_case_id for update;
  if not found then raise exception 'Security response case not found' using errcode='P0002'; end if;
  if v_case.status<>'pending_admin' then raise exception 'This case is no longer awaiting Admin review' using errcode='55000'; end if;
  if p_decision='reject' then
    v_new_status := 'rejected';
  else
    if v_case.user_id is not null then
      select exists(select 1 from public.profiles p where p.id=v_case.user_id and p.role::text='admin') into v_target_is_admin;
    end if;
    if v_target_is_admin or v_case.action_type='admin_session_review' then
      v_new_status := 'approved';
    elsif v_case.action_type='revoke_all_sessions' then
      delete from auth.sessions s where s.user_id=v_case.user_id;
      get diagnostics v_sessions_revoked = row_count;
      v_new_status := 'executed';
    elsif v_case.action_type='temporary_suspend_account' then
      update public.profiles set account_status='suspended',suspended_at=now(),status_updated_by=auth.uid()
      where id=v_case.user_id and role::text<>'admin' and coalesce(account_status,'active')='active' and removed_at is null;
      if not found then raise exception 'Target account cannot be suspended; it may be an Admin or inactive account' using errcode='55000'; end if;
      delete from auth.sessions s where s.user_id=v_case.user_id;
      get diagnostics v_sessions_revoked = row_count;
      v_new_status := 'executed';
    else
      v_new_status := 'approved';
    end if;
  end if;
  update private.security_response_cases set status=v_new_status,reviewed_by=auth.uid(),review_note=btrim(p_reason),
    reviewed_at=now(),executed_at=case when v_new_status='executed' then now() else null end where id=p_case_id;
  insert into private.security_response_audit(case_id,actor_id,action,details)
  values(p_case_id,auth.uid(),case when p_decision='reject' then 'admin_rejected'
    when v_new_status='executed' then 'admin_approved_and_executed' else 'admin_approved_review_only' end,
    jsonb_build_object('decision',p_decision,'reason',btrim(p_reason),'result_status',v_new_status,
      'sessions_revoked',v_sessions_revoked,'target_admin_protected',v_target_is_admin));
  insert into public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
  values(auth.uid(),'security_response_'||p_decision,'security_response_case',p_case_id::text,btrim(p_reason),
    jsonb_build_object('status',v_new_status,'action_type',v_case.action_type,'sessions_revoked',v_sessions_revoked),'success');
  return jsonb_build_object('case_id',p_case_id,'status',v_new_status,'sessions_revoked',v_sessions_revoked,'target_admin_protected',v_target_is_admin);
end;
$function$;
revoke all on function public.admin_list_security_response_cases(text,integer) from public,anon;
revoke all on function public.admin_review_security_response(uuid,text,text) from public,anon;
grant execute on function public.admin_list_security_response_cases(text,integer) to authenticated;
grant execute on function public.admin_review_security_response(uuid,text,text) to authenticated;
