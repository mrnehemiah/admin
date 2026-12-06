drop policy if exists "Admins can view all product variants" on public.product_variants;
create policy "Admins can view all product variants" on public.product_variants for select to authenticated
using (public.zune_is_admin() and public.zune_current_session_valid());

alter table public.inventory_stock_ledger drop constraint if exists inventory_stock_ledger_stock_balance_id_fkey;
alter table public.inventory_stock_ledger drop constraint if exists inventory_stock_ledger_warehouse_id_fkey;
alter table public.inventory_stock_ledger drop constraint if exists inventory_stock_ledger_store_id_fkey;
alter table public.inventory_stock_ledger drop constraint if exists inventory_stock_ledger_owner_id_fkey;
alter table public.inventory_stock_ledger drop constraint if exists inventory_stock_ledger_product_id_fkey;
alter table public.inventory_stock_ledger drop constraint if exists inventory_stock_ledger_variant_id_fkey;
alter table public.inventory_stock_ledger alter column stock_balance_id drop not null;
alter table public.inventory_stock_ledger add constraint inventory_stock_ledger_stock_balance_id_fkey foreign key(stock_balance_id) references public.inventory_stock_balances(id) on delete set null;

