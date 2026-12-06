create or replace function public.inventory_sync_product_to_default_warehouse()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_warehouse public.inventory_warehouses;
begin
 if current_setting('zune.inventory_syncing',true)='on' then return new; end if;
 select * into v_warehouse from public.inventory_warehouses w where w.owner_id=new.vendor_id and w.is_default=true and w.is_active=true limit 1;
 if not found then return new; end if;
 if exists(select 1 from public.product_variants v where v.product_id=new.id and v.is_active=true) then return new; end if;
 perform set_config('zune.inventory_reason','Legacy product stock synchronization',true);
 insert into public.inventory_stock_balances(warehouse_id,store_id,owner_id,product_id,variant_id,quantity_on_hand)
 values(v_warehouse.id,v_warehouse.store_id,v_warehouse.owner_id,new.id,null,new.stock_quantity)
 on conflict (warehouse_id,product_id,variant_id) do update set quantity_on_hand=excluded.quantity_on_hand;
 return new;
end $$;
revoke all on function public.inventory_sync_product_to_default_warehouse() from public,anon,authenticated;
drop trigger if exists inventory_products_stock_sync on public.products;
create trigger inventory_products_stock_sync after insert or update of stock_quantity on public.products
for each row execute function public.inventory_sync_product_to_default_warehouse();

create or replace function public.inventory_sync_variant_to_default_warehouse()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_product public.products; v_warehouse public.inventory_warehouses;
begin
 if current_setting('zune.inventory_syncing',true)='on' then return new; end if;
 select * into v_product from public.products p where p.id=new.product_id;
 if not found then return new; end if;
 select * into v_warehouse from public.inventory_warehouses w where w.owner_id=v_product.vendor_id and w.is_default=true and w.is_active=true limit 1;
 if not found then return new; end if;
 perform set_config('zune.inventory_reason','Legacy variant stock synchronization',true);
 insert into public.inventory_stock_balances(warehouse_id,store_id,owner_id,product_id,variant_id,quantity_on_hand)
 values(v_warehouse.id,v_warehouse.store_id,v_warehouse.owner_id,v_product.id,new.id,new.stock_quantity)
 on conflict (warehouse_id,product_id,variant_id) do update set quantity_on_hand=excluded.quantity_on_hand;
 return new;
end $$;
revoke all on function public.inventory_sync_variant_to_default_warehouse() from public,anon,authenticated;
drop trigger if exists inventory_variants_stock_sync on public.product_variants;
create trigger inventory_variants_stock_sync after insert or update of stock_quantity on public.product_variants
for each row execute function public.inventory_sync_variant_to_default_warehouse();

-- Zero-stock products also receive an inventory record so they can be managed from the dashboard.
insert into public.inventory_stock_balances(warehouse_id,store_id,owner_id,product_id,variant_id,quantity_on_hand)
select w.id,w.store_id,w.owner_id,p.id,null,0
from public.products p join public.inventory_warehouses w on w.owner_id=p.vendor_id and w.is_default=true
where not exists(select 1 from public.product_variants v where v.product_id=p.id and v.is_active=true)
and not exists(select 1 from public.inventory_stock_balances b where b.warehouse_id=w.id and b.product_id=p.id and b.variant_id is null)
on conflict do nothing;

