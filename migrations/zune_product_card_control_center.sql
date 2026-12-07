-- ZUNE Product Card Control Center: atomic save + admin-only audit
drop policy if exists zune_product_card_config_audit_admin_insert on public.zune_product_card_config_audit;
create policy zune_product_card_config_audit_admin_insert
  on public.zune_product_card_config_audit
  for insert to authenticated
  with check (
    changed_by = (select auth.uid())
    and (select public.zune_is_admin())
    and (select public.zune_current_session_valid())
  );
grant select, insert on public.zune_product_card_config_audit to authenticated;

create or replace function public.zune_admin_save_product_card_config(p_config jsonb, p_reason text)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp
as $$
declare v_old jsonb; v_new jsonb; v_keys text[];
begin
  if auth.uid() is null or not public.zune_is_admin() then
    raise exception 'Admin permission required' using errcode = '42501';
  end if;
  if not public.zune_current_session_valid() then
    raise exception 'Admin session is not valid' using errcode = '42501';
  end if;
  if jsonb_typeof(p_config) <> 'object' then raise exception 'Settings payload must be a JSON object'; end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Sababu lazima iwe na angalau herufi 5.'; end if;
  select config into v_old from public.zune_product_card_config where id = true for update;
  v_old := coalesce(v_old, '{}'::jsonb); v_new := p_config;
  select coalesce(array_agg(k order by k), '{}'::text[]) into v_keys
    from jsonb_object_keys(v_new) as keys(k) where v_old -> k is distinct from v_new -> k;
  insert into public.zune_product_card_config(id, config, updated_at, updated_by, change_reason)
    values(true, v_new, now(), auth.uid(), trim(p_reason))
    on conflict(id) do update set config=excluded.config, updated_at=excluded.updated_at,
      updated_by=excluded.updated_by, change_reason=excluded.change_reason;
  insert into public.zune_product_card_config_audit(changed_by, reason, changed_keys, old_config, new_config)
    values(auth.uid(), trim(p_reason), v_keys, v_old, v_new);
  return jsonb_build_object('success', true, 'changed_keys', to_jsonb(v_keys), 'updated_at', now());
end; $$;
revoke all on function public.zune_admin_save_product_card_config(jsonb, text) from public, anon;
grant execute on function public.zune_admin_save_product_card_config(jsonb, text) to authenticated;
