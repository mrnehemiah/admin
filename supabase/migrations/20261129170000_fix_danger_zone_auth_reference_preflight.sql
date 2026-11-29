-- Extend Danger Zone preflight to inspect direct references to auth.users as well as profiles.
-- This prevents the UI from reporting can_delete=true when Auth deletion will fail
-- or when a public/private table would be cascaded by deleting the Auth identity.
create or replace function public.zune_danger_delete_preflight(
  p_entity_type text,
  p_entity_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target regclass;
  v_fk record;
  v_count bigint;
  v_blockers jsonb := '[]'::jsonb;
begin
  if auth.role() <> 'service_role' then
    raise exception 'SERVICE_ROLE_ONLY' using errcode = '42501';
  end if;

  if p_entity_type in ('user','seller','driver') then
    v_target := 'public.profiles'::regclass;
  elsif p_entity_type = 'product' then
    v_target := 'public.products'::regclass;
  else
    raise exception 'INVALID_ENTITY_TYPE' using errcode = '22023';
  end if;

  if p_entity_id is null then
    raise exception 'ENTITY_ID_REQUIRED' using errcode = '22023';
  end if;

  -- Check references to the business profile. Preserve business and financial
  -- records; the existing explicit exclusions remain limited to known safe
  -- profile-side associations.
  for v_fk in
    select
      child_ns.nspname as child_schema,
      child.relname as child_table,
      child_col.attname as child_column
    from pg_constraint c
    join pg_class child on child.oid = c.conrelid
    join pg_namespace child_ns on child_ns.oid = child.relnamespace
    join pg_class parent on parent.oid = c.confrelid
    join pg_attribute parent_col
      on parent_col.attrelid = parent.oid
     and parent_col.attnum = any(c.confkey)
    join pg_attribute child_col
      on child_col.attrelid = child.oid
     and child_col.attnum = c.conkey[array_position(c.confkey,parent_col.attnum)]
    where c.contype = 'f'
      and c.confrelid = v_target
      and child_ns.nspname in ('public','private')
      and parent_col.attname = 'id'
      and child_col.atttypid = 'uuid'::regtype
      and not (
        (p_entity_type in ('user','seller','driver')
          and child_ns.nspname = 'public'
          and child.relname = 'public_badge_registry')
        or
        (p_entity_type = 'product'
          and child_ns.nspname = 'public'
          and child.relname in (
            'cart_items','price_drop_alerts','product_variants','wishlists',
            'zune_comparison_items','zune_reel_product_clicks','zune_reel_products',
            'chat_conversations','product_moderation_reviews','zune_store_statuses'
          ))
      )
    order by child_ns.nspname, child.relname, child_col.attname
  loop
    execute format(
      'select count(*) from %I.%I where %I = $1',
      v_fk.child_schema, v_fk.child_table, v_fk.child_column
    ) into v_count using p_entity_id;

    if v_count > 0 then
      v_blockers := v_blockers || jsonb_build_array(jsonb_build_object(
        'table',v_fk.child_schema || '.' || v_fk.child_table,
        'column',v_fk.child_column,
        'references',v_count,
        'reference_target','public.profiles'
      ));
    end if;
  end loop;

  -- Auth deletion is a separate operation from deleting profiles. Scan every
  -- public/private FK that points directly to auth.users, excluding only the
  -- profile's own identity FK. This catches restrictive financial/audit FKs
  -- and also prevents unexpected cascades of retained marketplace records.
  if p_entity_type in ('user','seller','driver') then
    for v_fk in
      select
        child_ns.nspname as child_schema,
        child.relname as child_table,
        child_col.attname as child_column
      from pg_constraint c
      join pg_class child on child.oid = c.conrelid
      join pg_namespace child_ns on child_ns.oid = child.relnamespace
      join pg_class parent on parent.oid = c.confrelid
      join pg_attribute parent_col
        on parent_col.attrelid = parent.oid
       and parent_col.attnum = any(c.confkey)
      join pg_attribute child_col
        on child_col.attrelid = child.oid
       and child_col.attnum = c.conkey[array_position(c.confkey,parent_col.attnum)]
      where c.contype = 'f'
        and c.confrelid = 'auth.users'::regclass
        and child_ns.nspname in ('public','private')
        and parent_col.attname = 'id'
        and child_col.atttypid = 'uuid'::regtype
        and not (
          child_ns.nspname = 'public'
          and child.relname = 'profiles'
          and child_col.attname = 'id'
        )
      order by child_ns.nspname, child.relname, child_col.attname
    loop
      execute format(
        'select count(*) from %I.%I where %I = $1',
        v_fk.child_schema, v_fk.child_table, v_fk.child_column
      ) into v_count using p_entity_id;

      if v_count > 0 then
        v_blockers := v_blockers || jsonb_build_array(jsonb_build_object(
          'table',v_fk.child_schema || '.' || v_fk.child_table,
          'column',v_fk.child_column,
          'references',v_count,
          'reference_target','auth.users'
        ));
      end if;
    end loop;
  end if;

  -- Keep the explicit driver checks from the deployed implementation.
  if p_entity_type = 'driver' then
    select count(*) into v_count from public.delivery_driver_profiles where user_id = p_entity_id;
    if v_count > 0 then
      v_blockers := v_blockers || jsonb_build_array(jsonb_build_object(
        'table','public.delivery_driver_profiles','column','user_id','references',v_count
      ));
    end if;

    select count(*) into v_count from public.delivery_driver_applications where user_id = p_entity_id;
    if v_count > 0 then
      v_blockers := v_blockers || jsonb_build_array(jsonb_build_object(
        'table','public.delivery_driver_applications','column','user_id','references',v_count
      ));
    end if;

    select count(*) into v_count from public.delivery_driver_documents where user_id = p_entity_id;
    if v_count > 0 then
      v_blockers := v_blockers || jsonb_build_array(jsonb_build_object(
        'table','public.delivery_driver_documents','column','user_id','references',v_count
      ));
    end if;

    select count(*) into v_count from public.delivery_driver_vehicle_change_requests where user_id = p_entity_id;
    if v_count > 0 then
      v_blockers := v_blockers || jsonb_build_array(jsonb_build_object(
        'table','public.delivery_driver_vehicle_change_requests','column','user_id','references',v_count
      ));
    end if;

    select count(*) into v_count from public.order_deliveries where assigned_driver_id = p_entity_id;
    if v_count > 0 then
      v_blockers := v_blockers || jsonb_build_array(jsonb_build_object(
        'table','public.order_deliveries','column','assigned_driver_id','references',v_count
      ));
    end if;

    select count(*) into v_count from public.zune_delivery_events where actor_id = p_entity_id;
    if v_count > 0 then
      v_blockers := v_blockers || jsonb_build_array(jsonb_build_object(
        'table','public.zune_delivery_events','column','actor_id','references',v_count
      ));
    end if;
  end if;

  return jsonb_build_object(
    'entity_type',p_entity_type,
    'entity_id',p_entity_id,
    'can_delete',jsonb_array_length(v_blockers)=0,
    'blockers',v_blockers
  );
end;
$$;

revoke all on function public.zune_danger_delete_preflight(text,uuid) from public, anon, authenticated;
grant execute on function public.zune_danger_delete_preflight(text,uuid) to service_role;
