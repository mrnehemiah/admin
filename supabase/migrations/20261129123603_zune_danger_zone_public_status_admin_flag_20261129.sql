create or replace function public.zune_system_access_status()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    (select jsonb_object_agg(module_key,is_enabled order by module_key)
     from private.zune_system_controls),
    '{}'::jsonb
  ) || jsonb_build_object('is_admin',coalesce(public.zune_is_admin(),false));
$$;
revoke all on function public.zune_system_access_status() from public;
grant execute on function public.zune_system_access_status() to anon,authenticated;
