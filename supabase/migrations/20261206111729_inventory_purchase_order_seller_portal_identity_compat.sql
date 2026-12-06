drop policy if exists inventory_purchase_orders_insert on public.inventory_purchase_orders;
create policy inventory_purchase_orders_insert on public.inventory_purchase_orders for insert to authenticated
with check (
 public.zune_current_session_valid()
 and created_by=coalesce(public.zune_seller_owner_id(),(select auth.uid()))
 and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin())
);

