insert into public.inventory_reorder_alerts(stock_balance_id,store_id,owner_id,warehouse_id,product_id,variant_id,available_quantity,reorder_level,status)
select b.id,b.store_id,b.owner_id,b.warehouse_id,b.product_id,b.variant_id,b.quantity_available,b.reorder_level,'open'
from public.inventory_stock_balances b
where b.quantity_available<=b.reorder_level
on conflict (stock_balance_id) where status='open' and stock_balance_id is not null
do update set available_quantity=excluded.available_quantity,reorder_level=excluded.reorder_level,updated_at=now();
