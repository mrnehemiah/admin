-- Admin-only order status workflow. Completion remains reserved for buyer delivery confirmation.
create or replace function public.zune_admin_update_order_status(
  p_order_id uuid,
  p_new_status text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin uuid := auth.uid();
  v_order public.orders%rowtype;
  v_new_status text := lower(btrim(coalesce(p_new_status, '')));
begin
  if v_admin is null then
    raise exception 'Authenticated Admin session required' using errcode = '28000';
  end if;
  if not public.zune_current_session_valid() then
    raise exception 'Admin session is no longer valid' using errcode = '28000';
  end if;
  if not public.zune_is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_order_id is null then
    raise exception 'Order ID is required' using errcode = '22023';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 10 then
    raise exception 'Sababu lazima iwe na angalau herufi 10.' using errcode = '22023';
  end if;
  if v_new_status not in ('confirmed', 'cancelled') then
    raise exception 'Admin can only confirm or cancel an order. Completion requires buyer delivery confirmation.' using errcode = '22023';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if v_order.status::text = v_new_status then
    raise exception 'Order already has this status' using errcode = '22023';
  end if;
  if not (
    (v_order.status::text = 'pending' and v_new_status in ('confirmed', 'cancelled'))
    or (v_order.status::text = 'confirmed' and v_new_status = 'cancelled')
  ) then
    raise exception 'Invalid order status transition: % to %', v_order.status::text, v_new_status using errcode = '22023';
  end if;
  if v_new_status = 'cancelled'
     and lower(coalesce(v_order.payment_status, '')) in ('paid', 'completed', 'succeeded', 'settled') then
    raise exception 'Oda imelipiwa. Kamilisha refund kupitia sehemu ya marejesho kabla ya kuifuta.' using errcode = '22023';
  end if;

  update public.orders
  set status = v_new_status::public.order_status
  where id = p_order_id;

  insert into public.admin_activity_logs
    (actor_id, action, target_type, target_id, reason, details, result)
  values
    (v_admin, 'order_status_changed', 'order', p_order_id::text, btrim(p_reason),
     jsonb_build_object(
       'previous_status', v_order.status::text,
       'new_status', v_new_status,
       'public_order_id', coalesce(v_order.public_order_id, v_order.order_number),
       'payment_status', v_order.payment_status,
       'stock_deducted', v_order.stock_deducted,
       'checkout_id', v_order.checkout_id
     ),
     'success');

  return jsonb_build_object(
    'success', true,
    'order_id', p_order_id,
    'previous_status', v_order.status::text,
    'status', v_new_status,
    'message', 'Order status updated and audited.'
  );
end;
$function$;

revoke all on function public.zune_admin_update_order_status(uuid, text, text) from public;
revoke all on function public.zune_admin_update_order_status(uuid, text, text) from anon;
grant execute on function public.zune_admin_update_order_status(uuid, text, text) to authenticated;

comment on function public.zune_admin_update_order_status(uuid, text, text)
is 'Admin-only order confirmation/cancellation with session validation, row locking, payment guard, existing stock/checkout triggers, and append-only audit log. Order completion remains buyer-confirmation only.';
