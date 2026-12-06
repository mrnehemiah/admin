create or replace function public.inventory_record_stock_movement()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_before integer; v_after integer; v_delta integer; v_type text; v_actor uuid; v_reason text; v_reference_type text; v_reference_id uuid;
begin
 if tg_op='INSERT' then
  v_before=0; v_after=new.quantity_on_hand; v_delta=new.quantity_on_hand; v_type='opening_balance';
 elsif tg_op='UPDATE' then
  v_before=old.quantity_on_hand; v_after=new.quantity_on_hand; v_delta=v_after-v_before;
  if v_delta=0 and old.quantity_reserved=new.quantity_reserved then return new; end if;
  v_type=case when v_delta<>0 then coalesce(nullif(current_setting('zune.inventory_movement_type',true),''),'adjustment')
              when new.quantity_reserved>old.quantity_reserved then 'reservation' else 'release' end;
 else
  return old;
 end if;
 v_actor=auth.uid();
 v_reason=coalesce(nullif(current_setting('zune.inventory_reason',true),''),'Stock movement');
 v_reference_type=nullif(current_setting('zune.inventory_reference_type',true),'');
 v_reference_id=nullif(current_setting('zune.inventory_reference_id',true),'')::uuid;
 insert into public.inventory_stock_ledger(stock_balance_id,warehouse_id,store_id,owner_id,product_id,variant_id,movement_type,quantity_delta,quantity_before,quantity_after,reason,reference_type,reference_id,actor_id)
 values(new.id,new.warehouse_id,new.store_id,new.owner_id,new.product_id,new.variant_id,v_type,v_delta,v_before,v_after,v_reason,v_reference_type,v_reference_id,v_actor);
 return new;
end $$;
revoke all on function public.inventory_record_stock_movement() from public,anon,authenticated;

create or replace function public.inventory_transfer_stock(p_from_balance_id uuid,p_to_warehouse_id uuid,p_quantity integer,p_reason text)
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare v_from public.inventory_stock_balances; v_to public.inventory_stock_balances; v_transfer_id uuid:=gen_random_uuid();
begin
 if not public.zune_current_session_valid() then raise exception 'Invalid session'; end if;
 if p_quantity is null or p_quantity<=0 then raise exception 'Transfer quantity must be positive'; end if;
 if p_reason is null or char_length(btrim(p_reason))<3 then raise exception 'Transfer reason is required'; end if;
 select * into v_from from public.inventory_stock_balances where id=p_from_balance_id for update;
 if not found then raise exception 'Source stock balance not found'; end if;
 if not exists(select 1 from public.inventory_warehouses w where w.id=p_to_warehouse_id and w.store_id=v_from.store_id and w.owner_id=v_from.owner_id and w.is_active=true) then
  raise exception 'Destination warehouse must be active and belong to the same store';
 end if;
 if v_from.warehouse_id=p_to_warehouse_id then raise exception 'Source and destination warehouses must differ'; end if;
 if v_from.quantity_available<p_quantity then raise exception 'Insufficient available stock'; end if;
 perform set_config('zune.inventory_reason',left(btrim(p_reason),500),true);
 perform set_config('zune.inventory_reference_type','inventory_transfer',true);
 perform set_config('zune.inventory_reference_id',v_transfer_id::text,true);
 perform set_config('zune.inventory_movement_type','transfer_out',true);
 update public.inventory_stock_balances set quantity_on_hand=quantity_on_hand-p_quantity where id=v_from.id;
 select * into v_to from public.inventory_stock_balances
 where warehouse_id=p_to_warehouse_id and product_id=v_from.product_id and variant_id is not distinct from v_from.variant_id for update;
 if not found then
  insert into public.inventory_stock_balances(warehouse_id,store_id,owner_id,product_id,variant_id,quantity_on_hand)
  select w.id,w.store_id,w.owner_id,v_from.product_id,v_from.variant_id,0
  from public.inventory_warehouses w where w.id=p_to_warehouse_id returning * into v_to;
 end if;
 perform set_config('zune.inventory_movement_type','transfer_in',true);
 update public.inventory_stock_balances set quantity_on_hand=quantity_on_hand+p_quantity where id=v_to.id;
 return jsonb_build_object('transfer_id',v_transfer_id,'quantity',p_quantity,'from_balance_id',v_from.id,'to_balance_id',v_to.id);
end $$;
revoke all on function public.inventory_transfer_stock(uuid,uuid,integer,text) from public,anon;
grant execute on function public.inventory_transfer_stock(uuid,uuid,integer,text) to authenticated;

create or replace function public.inventory_reserve_stock(p_balance_id uuid,p_quantity integer,p_reason text,p_release boolean default false)
returns public.inventory_stock_balances language plpgsql security invoker set search_path=''
as $$
declare v_row public.inventory_stock_balances;
begin
 if not public.zune_current_session_valid() then raise exception 'Invalid session'; end if;
 if p_quantity is null or p_quantity<=0 then raise exception 'Quantity must be positive'; end if;
 if p_reason is null or char_length(btrim(p_reason))<3 then raise exception 'A reason is required'; end if;
 perform set_config('zune.inventory_reason',left(btrim(p_reason),500),true);
 perform set_config('zune.inventory_reference_type','reservation',true);
 if p_release then
  perform set_config('zune.inventory_movement_type','release',true);
  update public.inventory_stock_balances set quantity_reserved=quantity_reserved-p_quantity,updated_at=now()
  where id=p_balance_id and quantity_reserved>=p_quantity returning * into v_row;
 else
  perform set_config('zune.inventory_movement_type','reservation',true);
  update public.inventory_stock_balances set quantity_reserved=quantity_reserved+p_quantity,updated_at=now()
  where id=p_balance_id and quantity_available>=p_quantity returning * into v_row;
 end if;
 if not found then raise exception 'Stock reservation could not be completed'; end if;
 return v_row;
end $$;
revoke all on function public.inventory_reserve_stock(uuid,integer,text,boolean) from public,anon;
grant execute on function public.inventory_reserve_stock(uuid,integer,text,boolean) to authenticated;

