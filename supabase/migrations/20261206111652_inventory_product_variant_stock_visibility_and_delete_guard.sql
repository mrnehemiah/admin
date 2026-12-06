create or replace function public.inventory_sync_product_stock()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_product_id uuid; v_total integer;
begin
 v_product_id=coalesce(new.product_id,old.product_id);
 perform set_config('zune.inventory_syncing','on',true);
 select coalesce(sum(b.quantity_on_hand),0)::integer into v_total
 from public.inventory_stock_balances b where b.product_id=v_product_id;
 update public.products set stock_quantity=v_total where id=v_product_id;
 update public.product_variants v set stock_quantity=coalesce((
  select sum(b.quantity_on_hand)::integer from public.inventory_stock_balances b where b.variant_id=v.id
 ),0) where v.product_id=v_product_id;
 return coalesce(new,old);
end $$;
revoke all on function public.inventory_sync_product_stock() from public,anon,authenticated;

create or replace view public.inventory_stock_overview
with (security_invoker=true)
as
select b.id,b.warehouse_id,b.store_id,b.owner_id,b.product_id,b.variant_id,
       b.quantity_on_hand,b.quantity_reserved,b.quantity_available,b.reorder_level,b.updated_at
from public.inventory_stock_balances b;
grant select on public.inventory_stock_overview to authenticated;

drop policy if exists inventory_warehouses_delete on public.inventory_warehouses;
create policy inventory_warehouses_delete on public.inventory_warehouses for delete to authenticated
using (
 public.zune_current_session_valid()
 and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin())
 and not exists(select 1 from public.inventory_stock_balances b where b.warehouse_id=inventory_warehouses.id)
 and not exists(select 1 from public.inventory_purchase_orders po where po.warehouse_id=inventory_warehouses.id)
);

