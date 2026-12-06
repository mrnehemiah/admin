
revoke update on public.inventory_reorder_alerts from authenticated;
grant update(status,acknowledged_by,acknowledged_at) on public.inventory_reorder_alerts to authenticated;
drop policy if exists inventory_reorder_alerts_update on public.inventory_reorder_alerts;
create policy inventory_reorder_alerts_update on public.inventory_reorder_alerts for update to authenticated
using(public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()) and status='open')
with check(public.zune_current_session_valid() and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin()) and status='acknowledged' and acknowledged_by=auth.uid());
create or replace function public.inventory_acknowledge_alert(p_alert_id uuid)
returns public.inventory_reorder_alerts language plpgsql security invoker set search_path=''
as $$
declare v_alert public.inventory_reorder_alerts;
begin
 if not public.zune_current_session_valid() then raise exception 'Invalid session'; end if;
 update public.inventory_reorder_alerts set status='acknowledged',acknowledged_by=auth.uid(),acknowledged_at=now(),updated_at=now()
 where id=p_alert_id and status='open' and (owner_id=public.zune_seller_owner_id() or public.zune_is_admin())
 returning * into v_alert;
 if not found then raise exception 'Alert unavailable or already acknowledged'; end if;
 return v_alert;
end $$;
revoke all on function public.inventory_acknowledge_alert(uuid) from public,anon;
grant execute on function public.inventory_acknowledge_alert(uuid) to authenticated;
revoke update on public.inventory_cycle_count_items from authenticated;
grant update(counted_quantity,reason,counted_by,counted_at) on public.inventory_cycle_count_items to authenticated;
