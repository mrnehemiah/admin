create or replace function private.zune_admin_system_controls_impl()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.zune_is_admin() then
    raise exception 'ADMIN_ONLY' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'module',module_key,'enabled',is_enabled,'updated_at',updated_at,
      'updated_by',updated_by,'reason',reason
    ) order by module_key)
    from private.zune_system_controls
  ),'[]'::jsonb);
end;
$$;
revoke all on function private.zune_admin_system_controls_impl() from public,anon;
grant execute on function private.zune_admin_system_controls_impl() to authenticated;

create or replace function public.zune_admin_system_controls()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.zune_admin_system_controls_impl(); $$;
revoke all on function public.zune_admin_system_controls() from public,anon;
grant execute on function public.zune_admin_system_controls() to authenticated;

create or replace function private.zune_admin_set_system_control_impl(
  p_module text,p_enabled boolean,p_reason text
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid:=auth.uid();
  v_row private.zune_system_controls%rowtype;
begin
  if v_actor is null or not public.zune_is_admin() then
    raise exception 'ADMIN_ONLY' using errcode = '42501';
  end if;
  if coalesce(auth.jwt()->>'aal','aal1')<>'aal2' then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
  if p_module not in ('marketplace','accounts','seller_dashboard','delivery') then
    raise exception 'INVALID_MODULE' using errcode = '22023';
  end if;
  if p_enabled is null then raise exception 'INVALID_STATE' using errcode = '22023'; end if;
  if p_reason is null or char_length(btrim(p_reason))<10 or char_length(p_reason)>500 then
    raise exception 'REASON_REQUIRED_MIN_10_MAX_500' using errcode = '22023';
  end if;
  insert into private.zune_system_controls(module_key,is_enabled,updated_at,updated_by,reason)
  values(p_module,p_enabled,now(),v_actor,btrim(p_reason))
  on conflict(module_key) do update set
    is_enabled=excluded.is_enabled,updated_at=excluded.updated_at,
    updated_by=excluded.updated_by,reason=excluded.reason
  returning * into v_row;
  insert into public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
  values(v_actor,
    case when p_enabled then 'danger_zone.system_unlocked' else 'danger_zone.system_locked' end,
    'system_module',p_module,btrim(p_reason),
    jsonb_build_object('module',p_module,'enabled',p_enabled,'updated_at',v_row.updated_at),
    'success');
  return jsonb_build_object('module',v_row.module_key,'enabled',v_row.is_enabled,
    'updated_at',v_row.updated_at,'reason',v_row.reason);
end;
$$;
revoke all on function private.zune_admin_set_system_control_impl(text,boolean,text) from public,anon;
grant execute on function private.zune_admin_set_system_control_impl(text,boolean,text) to authenticated;

create or replace function public.zune_admin_set_system_control(
  p_module text,p_enabled boolean,p_reason text
)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.zune_admin_set_system_control_impl(p_module,p_enabled,p_reason); $$;
revoke all on function public.zune_admin_set_system_control(text,boolean,text) from public,anon;
grant execute on function public.zune_admin_set_system_control(text,boolean,text) to authenticated;
