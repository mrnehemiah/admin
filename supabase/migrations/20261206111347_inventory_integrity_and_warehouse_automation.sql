-- Keep warehouse ownership tied to the store owner, not client-supplied identifiers.
create or replace function public.inventory_validate_warehouse()
returns trigger language plpgsql set search_path=''
as $$
declare v_owner uuid;
begin
 select s.owner_id into v_owner from public.stores s where s.id=new.store_id;
 if v_owner is null or v_owner<>new.owner_id then raise exception 'Warehouse must belong to the store owner'; end if;
 new.updated_at=now();
 return new;
end $$;
revoke all on function public.inventory_validate_warehouse() from public,anon,authenticated;
create trigger inventory_warehouse_validate before insert or update on public.inventory_warehouses
for each row execute function public.inventory_validate_warehouse();

create or replace function public.inventory_validate_supplier()
returns trigger language plpgsql set search_path=''
as $$
declare v_owner uuid;
begin
 select s.owner_id into v_owner from public.stores s where s.id=new.store_id;
 if v_owner is null or v_owner<>new.owner_id then raise exception 'Supplier must belong to the store owner'; end if;
 new.updated_at=now();
 return new;
end $$;
revoke all on function public.inventory_validate_supplier() from public,anon,authenticated;
create trigger inventory_supplier_validate before insert or update on public.inventory_suppliers
for each row execute function public.inventory_validate_supplier();

create or replace function public.inventory_validate_purchase_order()
returns trigger language plpgsql set search_path=''
as $$
declare v_owner uuid; v_store uuid;
begin
 select w.owner_id,w.store_id into v_owner,v_store from public.inventory_warehouses w where w.id=new.warehouse_id and w.is_active=true;
 if v_owner is null or v_owner<>new.owner_id or v_store<>new.store_id then raise exception 'Purchase order warehouse ownership mismatch'; end if;
 if new.supplier_id is not null and not exists(select 1 from public.inventory_suppliers s where s.id=new.supplier_id and s.owner_id=new.owner_id and s.store_id=new.store_id) then
  raise exception 'Supplier does not belong to this store';
 end if;
 new.updated_at=now();
 return new;
end $$;
revoke all on function public.inventory_validate_purchase_order() from public,anon,authenticated;
create trigger inventory_purchase_order_validate before insert or update on public.inventory_purchase_orders
for each row execute function public.inventory_validate_purchase_order();

create or replace function public.inventory_validate_purchase_order_item()
returns trigger language plpgsql set search_path=''
as $$
declare v_owner uuid; v_product_owner uuid; v_variant_product uuid;
begin
 select po.owner_id into v_owner from public.inventory_purchase_orders po where po.id=new.purchase_order_id;
 select p.vendor_id into v_product_owner from public.products p where p.id=new.product_id;
 if v_owner is null or v_owner<>v_product_owner then raise exception 'Purchase order product ownership mismatch'; end if;
 if new.variant_id is not null then
  select v.product_id into v_variant_product from public.product_variants v where v.id=new.variant_id;
  if v_variant_product is distinct from new.product_id then raise exception 'Purchase order variant does not belong to its product'; end if;
 end if;
 new.updated_at=now();
 return new;
end $$;
revoke all on function public.inventory_validate_purchase_order_item() from public,anon,authenticated;
create trigger inventory_purchase_order_item_validate before insert or update on public.inventory_purchase_order_items
for each row execute function public.inventory_validate_purchase_order_item();

-- Ledger entries are append-only; stock balances cannot be deleted because history is retained.
drop policy if exists inventory_stock_balances_delete on public.inventory_stock_balances;
revoke delete on public.inventory_stock_balances from authenticated;
drop trigger if exists inventory_stock_balance_ledger on public.inventory_stock_balances;
create trigger inventory_stock_balance_ledger after insert or update on public.inventory_stock_balances
for each row execute function public.inventory_record_stock_movement();

create or replace function public.inventory_sync_product_stock()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_product_id uuid; v_total integer; v_has_variants boolean;
begin
 v_product_id=coalesce(new.product_id,old.product_id);
 select exists(select 1 from public.product_variants v where v.product_id=v_product_id and v.is_active=true) into v_has_variants;
 perform set_config('zune.inventory_syncing','on',true);
 if v_has_variants then
  select coalesce(sum(b.quantity_on_hand),0)::integer into v_total
  from public.inventory_stock_balances b where b.product_id=v_product_id and b.variant_id is not null;
  update public.products set stock_quantity=v_total where id=v_product_id;
  update public.product_variants v set stock_quantity=coalesce((
   select sum(b.quantity_on_hand)::integer from public.inventory_stock_balances b where b.variant_id=v.id
  ),0) where v.product_id=v_product_id;
 else
  select coalesce(sum(b.quantity_on_hand),0)::integer into v_total
  from public.inventory_stock_balances b where b.product_id=v_product_id and b.variant_id is null;
  update public.products set stock_quantity=v_total where id=v_product_id;
 end if;
 return coalesce(new,old);
end $$;
revoke all on function public.inventory_sync_product_stock() from public,anon,authenticated;

-- New stores automatically receive a default warehouse.
create or replace function public.inventory_create_default_warehouse()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 insert into public.inventory_warehouses(store_id,owner_id,warehouse_code,name,warehouse_type,is_default)
 values(new.id,new.owner_id,'MAIN','Main Warehouse','general',true)
 on conflict (store_id,warehouse_code) do nothing;
 return new;
end $$;
revoke all on function public.inventory_create_default_warehouse() from public,anon,authenticated;
drop trigger if exists inventory_store_default_warehouse on public.stores;
create trigger inventory_store_default_warehouse after insert on public.stores
for each row execute function public.inventory_create_default_warehouse();

-- Preserve a single stock source: if variants are active, product-level stock balances are not counted in totals.
create or replace view public.inventory_stock_overview
with (security_invoker=true)
as
select b.id,b.warehouse_id,b.store_id,b.owner_id,b.product_id,b.variant_id,
       b.quantity_on_hand,b.quantity_reserved,b.quantity_available,b.reorder_level,b.updated_at
from public.inventory_stock_balances b
where (b.variant_id is not null)
   or not exists(select 1 from public.product_variants v where v.product_id=b.product_id and v.is_active=true);
grant select on public.inventory_stock_overview to authenticated;

