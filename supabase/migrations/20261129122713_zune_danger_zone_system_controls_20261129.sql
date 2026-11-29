create schema if not exists private;

create table if not exists private.zune_system_controls (
  module_key text primary key check (module_key in ('marketplace','accounts','seller_dashboard','delivery')),
  is_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  reason text,
  constraint zune_system_controls_reason_length check (reason is null or char_length(reason) between 1 and 500)
);

alter table private.zune_system_controls enable row level security;
revoke all on private.zune_system_controls from public, anon, authenticated;

insert into private.zune_system_controls(module_key,is_enabled,reason)
values
 ('marketplace',true,'Initial state: enabled'),
 ('accounts',true,'Initial state: enabled'),
 ('seller_dashboard',true,'Initial state: enabled'),
 ('delivery',true,'Initial state: enabled')
on conflict (module_key) do nothing;

create or replace function public.zune_system_access_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_object_agg(module_key, is_enabled order by module_key),
    '{}'::jsonb
  )
  from private.zune_system_controls;
$$;
revoke all on function public.zune_system_access_status() from public;
grant execute on function public.zune_system_access_status() to anon, authenticated;

create or replace function public.zune_admin_system_controls()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.zune_is_admin() then
    raise exception 'ADMIN_ONLY' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'module', module_key,
        'enabled', is_enabled,
        'updated_at', updated_at,
        'updated_by', updated_by,
        'reason', reason
      ) order by module_key
    )
    from private.zune_system_controls
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.zune_admin_system_controls() from public, anon;
grant execute on function public.zune_admin_system_controls() to authenticated;

create or replace function public.zune_admin_set_system_control(
  p_module text,
  p_enabled boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_row private.zune_system_controls%rowtype;
begin
  if v_actor is null or not public.zune_is_admin() then
    raise exception 'ADMIN_ONLY' using errcode = '42501';
  end if;

  if coalesce(auth.jwt() ->> 'aal','aal1') <> 'aal2' then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;

  if p_module not in ('marketplace','accounts','seller_dashboard','delivery') then
    raise exception 'INVALID_MODULE' using errcode = '22023';
  end if;

  if p_enabled is null then
    raise exception 'INVALID_STATE' using errcode = '22023';
  end if;

  if p_reason is null or char_length(btrim(p_reason)) < 10 or char_length(p_reason) > 500 then
    raise exception 'REASON_REQUIRED_MIN_10_MAX_500' using errcode = '22023';
  end if;

  insert into private.zune_system_controls(module_key,is_enabled,updated_at,updated_by,reason)
  values (p_module,p_enabled,now(),v_actor,btrim(p_reason))
  on conflict (module_key) do update
    set is_enabled = excluded.is_enabled,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by,
        reason = excluded.reason
  returning * into v_row;

  insert into public.admin_activity_logs(
    actor_id, action, target_type, target_id, reason, details, result
  ) values (
    v_actor,
    case when p_enabled then 'danger_zone.system_unlocked' else 'danger_zone.system_locked' end,
    'system_module',
    p_module,
    btrim(p_reason),
    jsonb_build_object('module',p_module,'enabled',p_enabled,'updated_at',v_row.updated_at),
    'success'
  );

  return jsonb_build_object(
    'module',v_row.module_key,
    'enabled',v_row.is_enabled,
    'updated_at',v_row.updated_at,
    'reason',v_row.reason
  );
end;
$$;
revoke all on function public.zune_admin_set_system_control(text,boolean,text) from public, anon;
grant execute on function public.zune_admin_set_system_control(text,boolean,text) to authenticated;

comment on table private.zune_system_controls is
  'Danger Zone central service switches. All modules default enabled; admin mutations require active admin profile and AAL2.';
comment on function public.zune_system_access_status() is
  'Returns only public enabled/disabled state for the four ZUNE service modules; does not grant access.';
