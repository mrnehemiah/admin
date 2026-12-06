
create table if not exists public.inventory_reorder_alerts (
 id uuid primary key default gen_random_uuid(),
 stock_balance_id uuid references public.inventory_stock_balances(id) on delete set null,
 store_id uuid not null, owner_id uuid not null, warehouse_id uuid not null, product_id uuid not null, variant_id uuid,
 available_quantity integer not null, reorder_level integer not null,
 status text not null default 'open' check (status in ('open','acknowledged','resolved')),
 acknowledged_by uuid references auth.users(id) on delete set null, acknowledged_at timestamptz,
 resolved_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists inventory_one_open_alert_per_balance on public.inventory_reorder_alerts(stock_balance_id) where status='open' and stock_balance_id is not null;
create index if not exists inventory_reorder_alerts_owner_status_idx on public.inventory_reorder_alerts(owner_id,status,created_at desc);
alter table public.inventory_reorder_alerts enable row level security;
create policy inventory_reorder_alerts_read on public.inventory_reorder_alerts for select to authenticated using (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_reorder_alerts_update on public.inventory_reorder_alerts for update to authenticated using (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin())) with check (public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
grant select,update on public.inventory_reorder_alerts to authenticated;
create or replace function public.inventory_refresh_reorder_alert() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.quantity_available <= new.reorder_level then
  insert into public.inventory_reorder_alerts(stock_balance_id,store_id,owner_id,warehouse_id,product_id,variant_id,available_quantity,reorder_level,status)
  values(new.id,new.store_id,new.owner_id,new.warehouse_id,new.product_id,new.variant_id,new.quantity_available,new.reorder_level,'open')
  on conflict (stock_balance_id) where status='open' and stock_balance_id is not null
  do update set available_quantity=excluded.available_quantity,reorder_level=excluded.reorder_level,updated_at=now();
 else
  update public.inventory_reorder_alerts set status='resolved',resolved_at=now(),updated_at=now()
  where stock_balance_id=new.id and status in ('open','acknowledged');
 end if; return new;
end $$;
revoke all on function public.inventory_refresh_reorder_alert() from public,anon,authenticated;
drop trigger if exists inventory_stock_reorder_alert on public.inventory_stock_balances;
create trigger inventory_stock_reorder_alert after insert or update of quantity_on_hand,quantity_reserved,reorder_level on public.inventory_stock_balances for each row execute function public.inventory_refresh_reorder_alert();

create table if not exists public.inventory_cycle_counts (
 id uuid primary key default gen_random_uuid(), store_id uuid not null references public.stores(id) on delete cascade,
 owner_id uuid not null references public.profiles(id) on delete cascade, warehouse_id uuid not null references public.inventory_warehouses(id) on delete restrict,
 status text not null default 'draft' check(status in ('draft','in_progress','completed','cancelled')), notes text,
 started_by uuid not null references auth.users(id), completed_by uuid references auth.users(id),
 started_at timestamptz not null default now(), completed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.inventory_cycle_count_items (
 id uuid primary key default gen_random_uuid(), cycle_count_id uuid not null references public.inventory_cycle_counts(id) on delete cascade,
 stock_balance_id uuid not null references public.inventory_stock_balances(id) on delete restrict,
 product_id uuid not null, variant_id uuid, expected_quantity integer not null,
 counted_quantity integer check(counted_quantity is null or counted_quantity>=0),
 variance integer generated always as (case when counted_quantity is null then null else counted_quantity-expected_quantity end) stored,
 reason text, counted_by uuid references auth.users(id), counted_at timestamptz, unique(cycle_count_id,stock_balance_id)
);
create index if not exists inventory_cycle_counts_owner_idx on public.inventory_cycle_counts(owner_id,status,created_at desc);
alter table public.inventory_cycle_counts enable row level security; alter table public.inventory_cycle_count_items enable row level security;
create policy inventory_cycle_counts_read on public.inventory_cycle_counts for select to authenticated using(public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_cycle_counts_insert on public.inventory_cycle_counts for insert to authenticated with check(public.zune_current_session_valid() and started_by=auth.uid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_cycle_counts_update on public.inventory_cycle_counts for update to authenticated using(public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin())) with check(public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()));
create policy inventory_cycle_count_items_read on public.inventory_cycle_count_items for select to authenticated using(exists(select 1 from public.inventory_cycle_counts c where c.id=cycle_count_id));
create policy inventory_cycle_count_items_insert on public.inventory_cycle_count_items for insert to authenticated with check(exists(select 1 from public.inventory_cycle_counts c where c.id=cycle_count_id and c.status in ('draft','in_progress')));
create policy inventory_cycle_count_items_update on public.inventory_cycle_count_items for update to authenticated using(exists(select 1 from public.inventory_cycle_counts c where c.id=cycle_count_id and c.status in ('draft','in_progress'))) with check(exists(select 1 from public.inventory_cycle_counts c where c.id=cycle_count_id and c.status in ('draft','in_progress')));
grant select,insert,update on public.inventory_cycle_counts,public.inventory_cycle_count_items to authenticated;
create or replace function public.inventory_start_cycle_count(p_warehouse_id uuid,p_notes text default null) returns uuid language plpgsql security invoker set search_path='' as $$
declare v_wh public.inventory_warehouses; v_count uuid;
begin
 if not public.zune_current_session_valid() then raise exception 'Invalid session'; end if;
 select * into v_wh from public.inventory_warehouses where id=p_warehouse_id and is_active=true;
 if not found then raise exception 'Warehouse not found'; end if;
 if not (v_wh.owner_id=public.zune_seller_owner_id() or public.zune_is_admin()) then raise exception 'Not authorized'; end if;
 insert into public.inventory_cycle_counts(store_id,owner_id,warehouse_id,notes,started_by,status) values(v_wh.store_id,v_wh.owner_id,v_wh.id,left(coalesce(p_notes,''),500),auth.uid(),'in_progress') returning id into v_count;
 insert into public.inventory_cycle_count_items(cycle_count_id,stock_balance_id,product_id,variant_id,expected_quantity) select v_count,b.id,b.product_id,b.variant_id,b.quantity_on_hand from public.inventory_stock_balances b where b.warehouse_id=v_wh.id;
 return v_count;
end $$;
revoke all on function public.inventory_start_cycle_count(uuid,text) from public,anon; grant execute on function public.inventory_start_cycle_count(uuid,text) to authenticated;
create or replace function public.inventory_complete_cycle_count(p_cycle_count_id uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_count public.inventory_cycle_counts; v_item record; v_delta integer; v_changed integer:=0;
begin
 if not public.zune_current_session_valid() then raise exception 'Invalid session'; end if;
 select * into v_count from public.inventory_cycle_counts where id=p_cycle_count_id for update;
 if not found or v_count.status not in ('draft','in_progress') then raise exception 'Cycle count is unavailable'; end if;
 if not (v_count.owner_id=public.zune_seller_owner_id() or public.zune_is_admin()) then raise exception 'Not authorized'; end if;
 if exists(select 1 from public.inventory_cycle_count_items where cycle_count_id=p_cycle_count_id and counted_quantity is null) then raise exception 'All items must be counted before completion'; end if;
 for v_item in select i.*,b.quantity_on_hand current_quantity from public.inventory_cycle_count_items i join public.inventory_stock_balances b on b.id=i.stock_balance_id where i.cycle_count_id=p_cycle_count_id and i.counted_quantity is not null for update of b loop
  v_delta=v_item.counted_quantity-v_item.current_quantity;
  if v_delta<>0 then perform public.inventory_adjust_stock(v_item.stock_balance_id,v_delta,coalesce(nullif(v_item.reason,''),'Cycle count reconciliation'),'cycle_count',p_cycle_count_id); v_changed=v_changed+1; end if;
 end loop;
 update public.inventory_cycle_counts set status='completed',completed_by=auth.uid(),completed_at=now(),updated_at=now() where id=p_cycle_count_id;
 return jsonb_build_object('cycle_count_id',p_cycle_count_id,'adjusted_items',v_changed,'status','completed');
end $$;
revoke all on function public.inventory_complete_cycle_count(uuid) from public,anon; grant execute on function public.inventory_complete_cycle_count(uuid) to authenticated;

create or replace view public.inventory_forecast_overview with (security_invoker=true) as
select b.id stock_balance_id,b.store_id,b.owner_id,b.warehouse_id,b.product_id,b.variant_id,b.quantity_on_hand,b.quantity_reserved,b.quantity_available,b.reorder_level,
 coalesce(sum(case when l.created_at>=now()-interval '30 days' and l.quantity_delta<0 and l.movement_type not in ('transfer_out','reservation') then -l.quantity_delta else 0 end),0)::numeric/30 avg_daily_depletion,
 case when coalesce(sum(case when l.created_at>=now()-interval '30 days' and l.quantity_delta<0 and l.movement_type not in ('transfer_out','reservation') then -l.quantity_delta else 0 end),0)>0
 then round(b.quantity_available::numeric/(coalesce(sum(case when l.created_at>=now()-interval '30 days' and l.quantity_delta<0 and l.movement_type not in ('transfer_out','reservation') then -l.quantity_delta else 0 end),0)::numeric/30),1) else null end estimated_days_remaining
from public.inventory_stock_balances b left join public.inventory_stock_ledger l on l.stock_balance_id=b.id and l.created_at>=now()-interval '30 days'
group by b.id,b.store_id,b.owner_id,b.warehouse_id,b.product_id,b.variant_id,b.quantity_on_hand,b.quantity_reserved,b.quantity_available,b.reorder_level;
grant select on public.inventory_forecast_overview to authenticated;
create or replace view public.inventory_supplier_performance with (security_invoker=true) as
select s.id supplier_id,s.store_id,s.owner_id,s.supplier_name,count(distinct po.id)::integer purchase_order_count,count(distinct po.id) filter(where po.status='received')::integer completed_orders,
 coalesce(sum(i.quantity_ordered),0)::bigint units_ordered,coalesce(sum(i.quantity_received),0)::bigint units_received,
 case when coalesce(sum(i.quantity_ordered),0)>0 then round(100.0*sum(i.quantity_received)/sum(i.quantity_ordered),1) else 0 end fulfillment_rate
from public.inventory_suppliers s left join public.inventory_purchase_orders po on po.supplier_id=s.id left join public.inventory_purchase_order_items i on i.purchase_order_id=po.id group by s.id,s.store_id,s.owner_id,s.supplier_name;
grant select on public.inventory_supplier_performance to authenticated;
