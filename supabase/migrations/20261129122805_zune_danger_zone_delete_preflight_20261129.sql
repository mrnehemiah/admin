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
        'references',v_count
      ));
    end if;
  end loop;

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
