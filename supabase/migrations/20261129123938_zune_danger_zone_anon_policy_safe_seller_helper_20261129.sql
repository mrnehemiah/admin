create or replace function private.zune_current_seller_owns(p_owner_id uuid)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or p_owner_id is null then return false; end if;
  return p_owner_id = public.zune_seller_owner_id();
end;
$$;
revoke all on function private.zune_current_seller_owns(uuid) from public;
grant execute on function private.zune_current_seller_owns(uuid) to anon,authenticated;

drop policy if exists zune_danger_marketplace_products_read_guard on public.products;
create policy zune_danger_marketplace_products_read_guard on public.products as restrictive
for select to anon,authenticated
using(private.zune_system_module_enabled('marketplace') or public.zune_is_admin()
or (private.zune_system_module_enabled('seller_dashboard') and private.zune_current_seller_owns(vendor_id)));

drop policy if exists zune_danger_marketplace_stores_read_guard on public.stores;
create policy zune_danger_marketplace_stores_read_guard on public.stores as restrictive
for select to anon,authenticated
using(private.zune_system_module_enabled('marketplace') or public.zune_is_admin()
or (private.zune_system_module_enabled('seller_dashboard') and private.zune_current_seller_owns(owner_id)));
