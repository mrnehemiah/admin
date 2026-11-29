create or replace function private.zune_is_current_admin()
returns boolean language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then return false; end if;
  return public.zune_is_admin();
end;
$$;
revoke all on function private.zune_is_current_admin() from public;
grant execute on function private.zune_is_current_admin() to anon,authenticated;

create or replace function public.zune_system_access_status()
returns jsonb language sql stable security invoker set search_path = ''
as $$
  select coalesce(
    (select jsonb_object_agg(module_key,is_enabled order by module_key)
     from private.zune_system_controls),
    '{}'::jsonb
  ) || jsonb_build_object('is_admin',private.zune_is_current_admin());
$$;
revoke all on function public.zune_system_access_status() from public;
grant execute on function public.zune_system_access_status() to anon,authenticated;

drop policy if exists zune_danger_accounts_access_guard on public.profiles;
create policy zune_danger_accounts_access_guard on public.profiles as restrictive
for all to anon,authenticated
using(private.zune_system_module_enabled('accounts') or private.zune_is_current_admin())
with check(private.zune_system_module_enabled('accounts') or private.zune_is_current_admin());

drop policy if exists zune_danger_marketplace_products_read_guard on public.products;
create policy zune_danger_marketplace_products_read_guard on public.products as restrictive
for select to anon,authenticated
using(private.zune_system_module_enabled('marketplace') or private.zune_is_current_admin()
or (private.zune_system_module_enabled('seller_dashboard') and private.zune_current_seller_owns(vendor_id)));
drop policy if exists zune_danger_seller_products_insert_guard on public.products;
create policy zune_danger_seller_products_insert_guard on public.products as restrictive
for insert to authenticated with check(private.zune_system_module_enabled('seller_dashboard') or private.zune_is_current_admin());
drop policy if exists zune_danger_seller_products_update_guard on public.products;
create policy zune_danger_seller_products_update_guard on public.products as restrictive
for update to authenticated using(private.zune_system_module_enabled('seller_dashboard') or private.zune_is_current_admin())
with check(private.zune_system_module_enabled('seller_dashboard') or private.zune_is_current_admin());
drop policy if exists zune_danger_seller_products_delete_guard on public.products;
create policy zune_danger_seller_products_delete_guard on public.products as restrictive
for delete to authenticated using(private.zune_system_module_enabled('seller_dashboard') or private.zune_is_current_admin());

drop policy if exists zune_danger_marketplace_stores_read_guard on public.stores;
create policy zune_danger_marketplace_stores_read_guard on public.stores as restrictive
for select to anon,authenticated
using(private.zune_system_module_enabled('marketplace') or private.zune_is_current_admin()
or (private.zune_system_module_enabled('seller_dashboard') and private.zune_current_seller_owns(owner_id)));
drop policy if exists zune_danger_seller_stores_insert_guard on public.stores;
create policy zune_danger_seller_stores_insert_guard on public.stores as restrictive
for insert to authenticated with check(private.zune_system_module_enabled('seller_dashboard') or private.zune_is_current_admin());
drop policy if exists zune_danger_seller_stores_update_guard on public.stores;
create policy zune_danger_seller_stores_update_guard on public.stores as restrictive
for update to authenticated using(private.zune_system_module_enabled('seller_dashboard') or private.zune_is_current_admin())
with check(private.zune_system_module_enabled('seller_dashboard') or private.zune_is_current_admin());
drop policy if exists zune_danger_seller_stores_delete_guard on public.stores;
create policy zune_danger_seller_stores_delete_guard on public.stores as restrictive
for delete to authenticated using(private.zune_system_module_enabled('seller_dashboard') or private.zune_is_current_admin());

drop policy if exists zune_danger_delivery_order_access_guard on public.order_deliveries;
create policy zune_danger_delivery_order_access_guard on public.order_deliveries as restrictive
for all to authenticated using(private.zune_system_module_enabled('delivery') or private.zune_is_current_admin())
with check(private.zune_system_module_enabled('delivery') or private.zune_is_current_admin());
drop policy if exists zune_danger_delivery_driver_profiles_guard on public.delivery_driver_profiles;
create policy zune_danger_delivery_driver_profiles_guard on public.delivery_driver_profiles as restrictive
for all to authenticated using(private.zune_system_module_enabled('delivery') or private.zune_is_current_admin())
with check(private.zune_system_module_enabled('delivery') or private.zune_is_current_admin());
drop policy if exists zune_danger_delivery_driver_applications_guard on public.delivery_driver_applications;
create policy zune_danger_delivery_driver_applications_guard on public.delivery_driver_applications as restrictive
for all to authenticated using(private.zune_system_module_enabled('delivery') or private.zune_is_current_admin())
with check(private.zune_system_module_enabled('delivery') or private.zune_is_current_admin());
drop policy if exists zune_danger_delivery_driver_documents_guard on public.delivery_driver_documents;
create policy zune_danger_delivery_driver_documents_guard on public.delivery_driver_documents as restrictive
for all to authenticated using(private.zune_system_module_enabled('delivery') or private.zune_is_current_admin())
with check(private.zune_system_module_enabled('delivery') or private.zune_is_current_admin());
drop policy if exists zune_danger_delivery_events_guard on public.zune_delivery_events;
create policy zune_danger_delivery_events_guard on public.zune_delivery_events as restrictive
for all to authenticated using(private.zune_system_module_enabled('delivery') or private.zune_is_current_admin())
with check(private.zune_system_module_enabled('delivery') or private.zune_is_current_admin());
drop policy if exists zune_danger_driver_payment_records_guard on public.zune_driver_payment_records;
create policy zune_danger_driver_payment_records_guard on public.zune_driver_payment_records as restrictive
for all to authenticated using(private.zune_system_module_enabled('delivery') or private.zune_is_current_admin())
with check(private.zune_system_module_enabled('delivery') or private.zune_is_current_admin());

drop policy if exists zune_danger_seller_locations_guard on public.seller_locations;
create policy zune_danger_seller_locations_guard on public.seller_locations as restrictive
for all to authenticated using(private.zune_system_module_enabled('seller_dashboard') or private.zune_is_current_admin())
with check(private.zune_system_module_enabled('seller_dashboard') or private.zune_is_current_admin());
drop policy if exists zune_danger_seller_business_goals_guard on public.seller_business_goals;
create policy zune_danger_seller_business_goals_guard on public.seller_business_goals as restrictive
for all to authenticated using(private.zune_system_module_enabled('seller_dashboard') or private.zune_is_current_admin())
with check(private.zune_system_module_enabled('seller_dashboard') or private.zune_is_current_admin());
drop policy if exists zune_danger_seller_promotions_guard on public.seller_promotions;
create policy zune_danger_seller_promotions_guard on public.seller_promotions as restrictive
for all to authenticated using(private.zune_system_module_enabled('seller_dashboard') or private.zune_is_current_admin())
with check(private.zune_system_module_enabled('seller_dashboard') or private.zune_is_current_admin());
