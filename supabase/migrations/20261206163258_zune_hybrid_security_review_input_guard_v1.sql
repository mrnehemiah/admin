-- Reject NULL and invalid Admin decisions explicitly (NULL must never fall through to approval).
create or replace function public.admin_review_security_response(p_case_id uuid,p_decision text,p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_case private.security_response_cases%rowtype;
  v_target_is_admin boolean := false;
  v_sessions_revoked integer := 0;
  v_new_status text;
begin
  if auth.uid() is null or not public.zune_is_admin() then
    raise exception 'Admin Mkuu access required' using errcode='42501';
  end if;
  if p_decision is null or p_decision not in ('approve','reject') then
    raise exception 'Decision must be approve or reject' using errcode='22023';
  end if;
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
revoke all on function public.admin_review_security_response(uuid,text,text) from public,anon;
grant execute on function public.admin_review_security_response(uuid,text,text) to authenticated;
