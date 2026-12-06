create extension if not exists pgcrypto;

alter table public.products add column if not exists sku text;
alter table public.products add column if not exists barcode text;
alter table public.product_variants add column if not exists barcode text;
create unique index if not exists products_sku_unique_idx on public.products (vendor_id, sku) where sku is not null and btrim(sku) <> '';
create unique index if not exists products_barcode_unique_idx on public.products (barcode) where barcode is not null and btrim(barcode) <> '';
create unique index if not exists product_variants_barcode_unique_idx on public.product_variants (barcode) where barcode is not null and btrim(barcode) <> '';

create table if not exists public.inventory_warehouses (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.stores(id) on delete cascade,
 owner_id uuid not null references public.profiles(id) on delete cascade,
 warehouse_code text not null,
 name text not null check (char_length(btrim(name)) between 2 and 120),
 warehouse_type text not null default 'general' check (warehouse_type in ('general','retail','fulfillment','returns','transit')),
 address text,
 is_default boolean not null default false,
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (store_id, warehouse_code)
);
create unique index if not exists inventory_one_default_warehouse_per_store on public.inventory_warehouses(store_id) where is_default;
create index if not exists inventory_warehouses_owner_idx on public.inventory_warehouses(owner_id,store_id);

create table if not exists public.inventory_suppliers (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.stores(id) on delete cascade,
 owner_id uuid not null references public.profiles(id) on delete cascade,
 supplier_name text not null check (char_length(btrim(supplier_name)) between 2 and 160),
 contact_name text,
 email text,
 phone text,
 address text,
 tax_reference text,
 notes text,
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists inventory_suppliers_owner_idx on public.inventory_suppliers(owner_id,store_id);

create table if not exists public.inventory_purchase_orders (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.stores(id) on delete cascade,
 owner_id uuid not null references public.profiles(id) on delete cascade,
 warehouse_id uuid not null references public.inventory_warehouses(id) on delete restrict,
 supplier_id uuid references public.inventory_suppliers(id) on delete set null,
 po_number text not null unique default ('PO-' || to_char(now(),'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,6))),
 status text not null default 'draft' check (status in ('draft','submitted','partially_received','received','cancelled')),
 ordered_at timestamptz not null default now(),
 expected_at timestamptz,
 received_at timestamptz,
 currency text not null default 'TZS' check (currency ~ '^[A-Z]{3}$'),
 notes text,
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists inventory_purchase_orders_owner_idx on public.inventory_purchase_orders(owner_id,status,created_at desc);

create table if not exists public.inventory_purchase_order_items (
 id uuid primary key default gen_random_uuid(),
 purchase_order_id uuid not null references public.inventory_purchase_orders(id) on delete cascade,
 product_id uuid not null references public.products(id) on delete restrict,
 variant_id uuid references public.product_variants(id) on delete restrict,
 sku text,
 description text,
 quantity_ordered integer not null check (quantity_ordered > 0),
 quantity_received integer not null default 0 check (quantity_received >= 0 and quantity_received <= quantity_ordered),
 unit_cost numeric(14,2) not null default 0 check (unit_cost >= 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check ((variant_id is null) or (product_id is not null))
);
create index if not exists inventory_po_items_order_idx on public.inventory_purchase_order_items(purchase_order_id);

create table if not exists public.inventory_stock_balances (
 id uuid primary key default gen_random_uuid(),
 warehouse_id uuid not null references public.inventory_warehouses(id) on delete cascade,
 store_id uuid not null references public.stores(id) on delete cascade,
 owner_id uuid not null references public.profiles(id) on delete cascade,
 product_id uuid not null references public.products(id) on delete cascade,
 variant_id uuid references public.product_variants(id) on delete cascade,
 quantity_on_hand integer not null default 0 check (quantity_on_hand >= 0),
 quantity_reserved integer not null default 0 check (quantity_reserved >= 0 and quantity_reserved <= quantity_on_hand),
 quantity_available integer generated always as (quantity_on_hand - quantity_reserved) stored,
 reorder_level integer not null default 5 check (reorder_level >= 0),
 updated_at timestamptz not null default now(),
 unique nulls not distinct (warehouse_id, product_id, variant_id)
);
create index if not exists inventory_stock_owner_idx on public.inventory_stock_balances(owner_id,store_id,warehouse_id);
create index if not exists inventory_stock_product_idx on public.inventory_stock_balances(product_id,variant_id);
create index if not exists inventory_stock_low_idx on public.inventory_stock_balances(owner_id,quantity_available) where quantity_available <= 5;

create table if not exists public.inventory_stock_ledger (
 id bigint generated always as identity primary key,
 stock_balance_id uuid not null references public.inventory_stock_balances(id) on delete restrict,
 warehouse_id uuid not null references public.inventory_warehouses(id) on delete restrict,
 store_id uuid not null references public.stores(id) on delete restrict,
 owner_id uuid not null references public.profiles(id) on delete restrict,
 product_id uuid not null references public.products(id) on delete restrict,
 variant_id uuid references public.product_variants(id) on delete restrict,
 movement_type text not null check (movement_type in ('opening_balance','adjustment','reservation','release','purchase_receipt','transfer_in','transfer_out','cycle_count')),
 quantity_delta integer not null,
 quantity_before integer not null check (quantity_before >= 0),
 quantity_after integer not null check (quantity_after >= 0),
 reason text not null,
 reference_type text,
 reference_id uuid,
 actor_id uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create index if not exists inventory_ledger_owner_created_idx on public.inventory_stock_ledger(owner_id,created_at desc);
create index if not exists inventory_ledger_product_created_idx on public.inventory_stock_ledger(product_id,created_at desc);

create or replace function public.inventory_validate_stock_balance()
returns trigger language plpgsql set search_path = ''
as $$
declare
 v_owner uuid; v_store uuid; v_variant_product uuid;
begin
 select w.owner_id,w.store_id into v_owner,v_store
 from public.inventory_warehouses w where w.id=new.warehouse_id and w.is_active=true;
 if v_owner is null then raise exception 'Warehouse is unavailable'; end if;
 if new.owner_id <> v_owner or new.store_id <> v_store then raise exception 'Stock balance ownership mismatch'; end if;
 if not exists(select 1 from public.products p where p.id=new.product_id and p.vendor_id=v_owner and p.removed_at is null and p.seller_archived_at is null) then
  raise exception 'Product does not belong to this inventory owner';
 end if;
 if new.variant_id is not null then
  select v.product_id into v_variant_product from public.product_variants v where v.id=new.variant_id;
  if v_variant_product is distinct from new.product_id then raise exception 'Variant does not belong to the selected product'; end if;
 end if;
 new.updated_at=now();
 return new;
end $$;
revoke all on function public.inventory_validate_stock_balance() from public,anon,authenticated;
create trigger inventory_stock_balance_validate before insert or update on public.inventory_stock_balances
for each row execute function public.inventory_validate_stock_balance();

create or replace function public.inventory_sync_product_stock()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
 v_product_id uuid;
 v_total integer;
 v_has_variants boolean;
begin
 v_product_id=coalesce(new.product_id,old.product_id);
 select exists(select 1 from public.product_variants v where v.product_id=v_product_id and v.is_active=true) into v_has_variants;
 if v_has_variants then
  select coalesce(sum(b.quantity_on_hand),0)::integer into v_total
  from public.inventory_stock_balances b
  where b.product_id=v_product_id and b.variant_id is not null;
  update public.products set stock_quantity=v_total where id=v_product_id;
 else
  select coalesce(sum(b.quantity_on_hand),0)::integer into v_total
  from public.inventory_stock_balances b
  where b.product_id=v_product_id and b.variant_id is null;
  update public.products set stock_quantity=v_total where id=v_product_id;
 end if;
 if v_has_variants then
  update public.product_variants v set stock_quantity=coalesce((
   select sum(b.quantity_on_hand)::integer from public.inventory_stock_balances b where b.variant_id=v.id
  ),0) where v.product_id=v_product_id;
 end if;
 return coalesce(new,old);
end $$;
revoke all on function public.inventory_sync_product_stock() from public,anon,authenticated;
create trigger inventory_stock_balance_sync after insert or update or delete on public.inventory_stock_balances
for each row execute function public.inventory_sync_product_stock();

create or replace function public.inventory_record_stock_movement()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
 v_before integer; v_after integer; v_delta integer; v_type text; v_actor uuid; v_reason text; v_reference_type text; v_reference_id uuid;
begin
 if tg_op='INSERT' then
  v_before=0; v_after=new.quantity_on_hand; v_delta=new.quantity_on_hand; v_type='opening_balance';
  v_actor=auth.uid(); v_reason=coalesce(nullif(current_setting('zune.inventory_reason',true),''),'Opening balance');
  v_reference_type=nullif(current_setting('zune.inventory_reference_type',true),'');
  v_reference_id=nullif(current_setting('zune.inventory_reference_id',true),'')::uuid;
 elsif tg_op='UPDATE' then
  v_before=old.quantity_on_hand; v_after=new.quantity_on_hand; v_delta=v_after-v_before;
  if v_delta=0 then return new; end if;
  v_type=coalesce(nullif(current_setting('zune.inventory_movement_type',true),''),'adjustment');
  v_actor=auth.uid(); v_reason=coalesce(nullif(current_setting('zune.inventory_reason',true),''),'Stock adjustment');
  v_reference_type=nullif(current_setting('zune.inventory_reference_type',true),'');
  v_reference_id=nullif(current_setting('zune.inventory_reference_id',true),'')::uuid;
 else
  v_before=old.quantity_on_hand; v_after=0; v_delta=-v_before; v_type='adjustment';
  v_actor=auth.uid(); v_reason='Stock balance removed';
  v_reference_type=null;v_reference_id=null;
 end if;
 insert into public.inventory_stock_ledger(stock_balance_id,warehouse_id,store_id,owner_id,product_id,variant_id,movement_type,quantity_delta,quantity_before,quantity_after,reason,reference_type,reference_id,actor_id)
 values(coalesce(new.id,old.id),coalesce(new.warehouse_id,old.warehouse_id),coalesce(new.store_id,old.store_id),coalesce(new.owner_id,old.owner_id),coalesce(new.product_id,old.product_id),coalesce(new.variant_id,old.variant_id),v_type,v_delta,v_before,v_after,v_reason,v_reference_type,v_reference_id,v_actor);
 return coalesce(new,old);
end $$;
revoke all on function public.inventory_record_stock_movement() from public,anon,authenticated;
create trigger inventory_stock_balance_ledger after insert or update or delete on public.inventory_stock_balances
for each row execute function public.inventory_record_stock_movement();

alter table public.inventory_warehouses enable row level security;
alter table public.inventory_suppliers enable row level security;
alter table public.inventory_purchase_orders enable row level security;
alter table public.inventory_purchase_order_items enable row level security;
alter table public.inventory_stock_balances enable row level security;
alter table public.inventory_stock_ledger enable row level security;

create policy inventory_warehouses_read on public.inventory_warehouses for select to authenticated
using (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_warehouses_insert on public.inventory_warehouses for insert to authenticated
with check (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_warehouses_update on public.inventory_warehouses for update to authenticated
using (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()))
with check (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_warehouses_delete on public.inventory_warehouses for delete to authenticated
using (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));

create policy inventory_suppliers_read on public.inventory_suppliers for select to authenticated
using (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_suppliers_insert on public.inventory_suppliers for insert to authenticated
with check (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_suppliers_update on public.inventory_suppliers for update to authenticated
using (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()))
with check (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_suppliers_delete on public.inventory_suppliers for delete to authenticated
using (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));

create policy inventory_purchase_orders_read on public.inventory_purchase_orders for select to authenticated
using (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_purchase_orders_insert on public.inventory_purchase_orders for insert to authenticated
with check (public.zune_current_session_valid() and created_by=(select auth.uid()) and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_purchase_orders_update on public.inventory_purchase_orders for update to authenticated
using (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()))
with check (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_purchase_orders_delete on public.inventory_purchase_orders for delete to authenticated
using (public.zune_current_session_valid() and status='draft' and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));

create policy inventory_purchase_items_read on public.inventory_purchase_order_items for select to authenticated
using (exists(select 1 from public.inventory_purchase_orders po where po.id=purchase_order_id));
create policy inventory_purchase_items_insert on public.inventory_purchase_order_items for insert to authenticated
with check (exists(select 1 from public.inventory_purchase_orders po where po.id=purchase_order_id and po.status='draft'));
create policy inventory_purchase_items_update on public.inventory_purchase_order_items for update to authenticated
using (exists(select 1 from public.inventory_purchase_orders po where po.id=purchase_order_id and po.status='draft'))
with check (exists(select 1 from public.inventory_purchase_orders po where po.id=purchase_order_id and po.status='draft'));
create policy inventory_purchase_items_delete on public.inventory_purchase_order_items for delete to authenticated
using (exists(select 1 from public.inventory_purchase_orders po where po.id=purchase_order_id and po.status='draft'));

create policy inventory_stock_balances_read on public.inventory_stock_balances for select to authenticated
using (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_stock_balances_insert on public.inventory_stock_balances for insert to authenticated
with check (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_stock_balances_update on public.inventory_stock_balances for update to authenticated
using (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()))
with check (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_stock_balances_delete on public.inventory_stock_balances for delete to authenticated
using (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));

create policy inventory_stock_ledger_read on public.inventory_stock_ledger for select to authenticated
using (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));

grant select,insert,update,delete on public.inventory_warehouses,public.inventory_suppliers,public.inventory_purchase_orders,public.inventory_purchase_order_items,public.inventory_stock_balances to authenticated;
grant select on public.inventory_stock_ledger to authenticated;
grant usage,select on sequence public.inventory_stock_ledger_id_seq to authenticated;

create or replace function public.inventory_adjust_stock(p_balance_id uuid,p_delta integer,p_reason text,p_reference_type text default null,p_reference_id uuid default null)
returns public.inventory_stock_balances
language plpgsql security invoker set search_path=''
as $$
declare v_row public.inventory_stock_balances;
begin
 if not public.zune_current_session_valid() then raise exception 'Invalid session'; end if;
 if p_delta=0 then raise exception 'Stock adjustment cannot be zero'; end if;
 if p_reason is null or char_length(btrim(p_reason))<3 then raise exception 'A reason of at least 3 characters is required'; end if;
 perform set_config('zune.inventory_reason',left(btrim(p_reason),500),true);
 perform set_config('zune.inventory_reference_type',coalesce(p_reference_type,''),true);
 perform set_config('zune.inventory_reference_id',coalesce(p_reference_id::text,''),true);
 perform set_config('zune.inventory_movement_type','adjustment',true);
 update public.inventory_stock_balances
 set quantity_on_hand=quantity_on_hand+p_delta,updated_at=now()
 where id=p_balance_id and quantity_on_hand+p_delta>=quantity_reserved
 returning * into v_row;
 if not found then raise exception 'Stock balance not found or adjustment would make available stock negative'; end if;
 return v_row;
end $$;
revoke all on function public.inventory_adjust_stock(uuid,integer,text,text,uuid) from public,anon;
grant execute on function public.inventory_adjust_stock(uuid,integer,text,text,uuid) to authenticated;

create or replace function public.inventory_receive_purchase_order(p_purchase_order_id uuid)
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare v_po public.inventory_purchase_orders; v_item record; v_balance public.inventory_stock_balances; v_received integer:=0;
begin
 select * into v_po from public.inventory_purchase_orders where id=p_purchase_order_id for update;
 if not found then raise exception 'Purchase order not found or access denied'; end if;
 if v_po.status not in ('submitted','partially_received') then raise exception 'Only submitted purchase orders can be received'; end if;
 perform set_config('zune.inventory_reason','Purchase order receipt '||v_po.po_number,true);
 perform set_config('zune.inventory_reference_type','purchase_order',true);
 perform set_config('zune.inventory_reference_id',v_po.id::text,true);
 perform set_config('zune.inventory_movement_type','purchase_receipt',true);
 for v_item in select * from public.inventory_purchase_order_items where purchase_order_id=v_po.id and quantity_received<quantity_ordered for update loop
  select * into v_balance from public.inventory_stock_balances b where b.warehouse_id=v_po.warehouse_id and b.product_id=v_item.product_id and b.variant_id is not distinct from v_item.variant_id for update;
  if not found then
   insert into public.inventory_stock_balances(warehouse_id,store_id,owner_id,product_id,variant_id,quantity_on_hand)
   values(v_po.warehouse_id,v_po.store_id,v_po.owner_id,v_item.product_id,v_item.variant_id,0) returning * into v_balance;
  end if;
  update public.inventory_stock_balances set quantity_on_hand=quantity_on_hand+(v_item.quantity_ordered-v_item.quantity_received)
  where id=v_balance.id;
  v_received=v_received+(v_item.quantity_ordered-v_item.quantity_received);
  update public.inventory_purchase_order_items set quantity_received=quantity_ordered,updated_at=now() where id=v_item.id;
 end loop;
 update public.inventory_purchase_orders set status='received',received_at=now(),updated_at=now() where id=v_po.id;
 return jsonb_build_object('purchase_order_id',v_po.id,'units_received',v_received,'status','received');
end $$;
revoke all on function public.inventory_receive_purchase_order(uuid) from public,anon;
grant execute on function public.inventory_receive_purchase_order(uuid) to authenticated;

-- Create one default warehouse per existing store, then seed balances from current product and variant stock.
insert into public.inventory_warehouses(store_id,owner_id,warehouse_code,name,warehouse_type,is_default)
select s.id,s.owner_id,'MAIN','Main Warehouse','general',true
from public.stores s
on conflict (store_id,warehouse_code) do nothing;

insert into public.inventory_stock_balances(warehouse_id,store_id,owner_id,product_id,variant_id,quantity_on_hand)
select w.id,w.store_id,w.owner_id,p.id,null,p.stock_quantity
from public.products p
join public.inventory_warehouses w on w.owner_id=p.vendor_id and w.is_default=true
where p.stock_quantity>0
and not exists(select 1 from public.product_variants v where v.product_id=p.id and v.is_active=true)
on conflict do nothing;

insert into public.inventory_stock_balances(warehouse_id,store_id,owner_id,product_id,variant_id,quantity_on_hand)
select w.id,w.store_id,w.owner_id,p.id,v.id,v.stock_quantity
from public.product_variants v
join public.products p on p.id=v.product_id
join public.inventory_warehouses w on w.owner_id=p.vendor_id and w.is_default=true
where v.is_active=true and v.stock_quantity>0
on conflict do nothing;

notify pgrst,'reload schema';

