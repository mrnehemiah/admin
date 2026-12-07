-- Integrated product returns workflow.
-- Additive only: keeps existing payment/refund history and seller allocations untouched.
create table if not exists public.zune_return_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  order_item_id uuid not null references public.order_items(id) on delete restrict,
  buyer_id uuid not null references auth.users(id) on delete restrict,
  seller_id uuid references auth.users(id) on delete restrict,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price > 0),
  requested_refund_amount numeric(14,2) not null check (requested_refund_amount > 0),
  reason text not null check (reason in ('damaged','wrong_item','not_as_described','missing_parts','changed_mind','other')),
  details text not null check (length(btrim(details)) >= 5),
  evidence_urls text[] not null default '{}',
  status text not null default 'requested'
    check (status in ('requested','approved','rejected','return_in_transit','received','refund_created')),
  admin_note text,
  refund_request_id uuid unique references public.wallet_refund_requests(id) on delete restrict,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(evidence_urls) <= 5),
  check (array_position(evidence_urls, null) is null)
);

create index if not exists zune_return_requests_buyer_created_idx
  on public.zune_return_requests (buyer_id, created_at desc);
create index if not exists zune_return_requests_status_created_idx
  on public.zune_return_requests (status, created_at asc);
create index if not exists zune_return_requests_order_item_idx
  on public.zune_return_requests (order_item_id);

alter table public.zune_return_requests enable row level security;
revoke all on public.zune_return_requests from public, anon, authenticated;

create or replace function public.zune_create_return_request(
  p_order_item_id uuid,
  p_quantity integer,
  p_reason text,
  p_details text,
  p_evidence_urls text[] default '{}'
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_buyer uuid := auth.uid();
  v_item public.order_items%rowtype;
  v_order public.orders%rowtype;
  v_reserved integer;
  v_id uuid;
  v_urls text[] := coalesce(p_evidence_urls,'{}'::text[]);
begin
  if v_buyer is null or not public.zune_current_session_valid() then
    raise exception 'Active customer session required' using errcode='42501';
  end if;
  if p_quantity is null or p_quantity < 1
     or p_reason not in ('damaged','wrong_item','not_as_described','missing_parts','changed_mind','other')
     or length(btrim(coalesce(p_details,''))) < 5
     or cardinality(v_urls) > 5 then
    raise exception 'Invalid return details, reason, quantity or evidence';
  end if;
  if exists (select 1 from unnest(v_urls) u where length(u) > 2048 or u !~* '^https://') then
    raise exception 'Evidence must use secure HTTPS URLs';
  end if;

  select * into v_item from public.order_items
  where id=p_order_item_id for update;
  if not found then raise exception 'Order item not found'; end if;
  select * into v_order from public.orders
  where id=v_item.order_id and buyer_id=v_buyer and payment_status='paid'
  for update;
  if not found then raise exception 'Paid order belonging to this customer was not found'; end if;

  select coalesce(sum(r.quantity),0) into v_reserved
  from public.zune_return_requests r
  where r.order_item_id=v_item.id and r.status <> 'rejected';
  if v_reserved + p_quantity > v_item.quantity then
    raise exception 'Return quantity exceeds the unreturned purchased quantity';
  end if;

  insert into public.zune_return_requests(
    order_id,order_item_id,buyer_id,seller_id,product_name,quantity,
    unit_price,requested_refund_amount,reason,details,evidence_urls
  ) values (
    v_order.id,v_item.id,v_buyer,v_item.seller_id,
    coalesce(nullif(btrim(v_item.product_name),''),'Product'),
    p_quantity,round(v_item.price,2),round(v_item.price*p_quantity,2),
    p_reason,btrim(p_details),v_urls
  ) returning id into v_id;

  insert into public.payment_audit_logs(actor_id,action,target_type,target_id,reason,details)
  values(v_buyer,'return_requested','zune_return_request',v_id::text,btrim(p_details),
    jsonb_build_object('order_id',v_order.id,'order_item_id',v_item.id,
      'quantity',p_quantity,'requested_refund_amount',round(v_item.price*p_quantity,2)));
  return jsonb_build_object('success',true,'return_id',v_id,'status','requested');
end;
$function$;

create or replace function public.zune_list_my_return_requests()
returns table(
  id uuid, order_id uuid, order_item_id uuid, product_name text, quantity integer,
  requested_refund_amount numeric, reason text, details text, evidence_urls text[],
  status text, admin_note text, refund_request_id uuid, refund_status text,
  created_at timestamptz, updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $function$
  select r.id,r.order_id,r.order_item_id,r.product_name,r.quantity,
    r.requested_refund_amount,r.reason,r.details,r.evidence_urls,r.status,r.admin_note,
    r.refund_request_id,f.status,r.created_at,r.updated_at
  from public.zune_return_requests r
  left join public.wallet_refund_requests f on f.id=r.refund_request_id
  where r.buyer_id=auth.uid() and public.zune_current_session_valid()
  order by r.created_at desc
$function$;

create or replace function public.zune_admin_list_return_requests(p_status text default 'all', p_limit integer default 100)
returns table(
  id uuid, order_id uuid, order_item_id uuid, buyer_id uuid, buyer_name text,
  seller_id uuid, product_name text, quantity integer, requested_refund_amount numeric,
  reason text, details text, evidence_urls text[], status text, admin_note text,
  refund_request_id uuid, refund_status text, created_at timestamptz, updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or not public.zune_current_session_valid() or not public.zune_is_admin() then
    raise exception 'Active Admin Mkuu session required' using errcode='42501';
  end if;
  if p_status <> 'all' and p_status not in ('requested','approved','rejected','return_in_transit','received','refund_created') then
    raise exception 'Invalid return status';
  end if;
  return query
  select r.id,r.order_id,r.order_item_id,r.buyer_id,coalesce(p.full_name,p.email,'Customer'),
    r.seller_id,r.product_name,r.quantity,r.requested_refund_amount,r.reason,r.details,
    r.evidence_urls,r.status,r.admin_note,r.refund_request_id,f.status,r.created_at,r.updated_at
  from public.zune_return_requests r
  left join public.profiles p on p.id=r.buyer_id
  left join public.wallet_refund_requests f on f.id=r.refund_request_id
  where p_status='all' or r.status=p_status
  order by r.created_at asc
  limit greatest(1,least(coalesce(p_limit,100),250));
end;
$function$;

create or replace function public.zune_admin_update_return_request(
  p_return_id uuid,
  p_action text,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin uuid := auth.uid();
  v_row public.zune_return_requests%rowtype;
  v_refund jsonb;
  v_refund_id uuid;
  v_original_method text;
  v_original_reference text;
begin
  if v_admin is null or not public.zune_current_session_valid() or not public.zune_is_admin() then
    raise exception 'Active Admin Mkuu session required' using errcode='42501';
  end if;
  if length(btrim(coalesce(p_reason,''))) < 5
     or p_action not in ('approve','reject','mark_in_transit','mark_received','create_refund') then
    raise exception 'Valid action and reason (at least 5 characters) are required';
  end if;
  select * into v_row from public.zune_return_requests where id=p_return_id for update;
  if not found then raise exception 'Return request not found'; end if;

  if p_action='approve' and v_row.status='requested' then
    update public.zune_return_requests set status='approved',admin_note=btrim(p_reason),
      reviewed_by=v_admin,reviewed_at=now(),updated_at=now() where id=p_return_id;
  elsif p_action='reject' and v_row.status in ('requested','approved') then
    update public.zune_return_requests set status='rejected',admin_note=btrim(p_reason),
      reviewed_by=v_admin,reviewed_at=now(),updated_at=now() where id=p_return_id;
  elsif p_action='mark_in_transit' and v_row.status='approved' then
    update public.zune_return_requests set status='return_in_transit',admin_note=btrim(p_reason),
      reviewed_by=v_admin,reviewed_at=now(),updated_at=now() where id=p_return_id;
  elsif p_action='mark_received' and v_row.status in ('approved','return_in_transit') then
    update public.zune_return_requests set status='received',admin_note=btrim(p_reason),
      reviewed_by=v_admin,reviewed_at=now(),updated_at=now() where id=p_return_id;
  elsif p_action='create_refund' and v_row.status='received' and v_row.refund_request_id is null then
    -- Reuse the actual recorded payment method/reference when available.
    -- Cash on Delivery and records without a payment reference remain wallet-only.
    select t.provider_code,coalesce(t.provider_reference,t.provider_transaction_id)
      into v_original_method,v_original_reference
    from public.zune_order_payment_transactions t
    join public.orders o on o.checkout_id=t.checkout_id
    where o.id=v_row.order_id
      and t.status in ('succeeded','paid','success')
    order by coalesce(t.paid_at,t.created_at) desc
    limit 1;
    if v_original_method is null then
      select p.payment_method,p.transaction_reference
        into v_original_method,v_original_reference
      from public.payments p
      where p.order_id=v_row.order_id and p.payment_status='paid'
      order by coalesce(p.updated_at,p.created_at) desc
      limit 1;
    end if;
    if v_original_method is null then
      select o.payment_method,o.payment_reference
        into v_original_method,v_original_reference
      from public.orders o where o.id=v_row.order_id;
    end if;
    v_refund := public.admin_create_wallet_refund_request(
      v_row.buyer_id,v_row.order_id,null,v_row.requested_refund_amount,
      v_original_method,
      (v_original_reference is not null and lower(coalesce(v_original_method,'')) not in ('cash_on_delivery','cod')),
      'return-refund:'||v_row.id::text,
      'Approved product return '||v_row.id::text||': '||btrim(p_reason)
    );
    v_refund_id := (v_refund->>'refund_id')::uuid;
    update public.zune_return_requests set status='refund_created',
      refund_request_id=v_refund_id,admin_note=btrim(p_reason),
      reviewed_by=v_admin,reviewed_at=now(),updated_at=now() where id=p_return_id;
  else
    raise exception 'Invalid return workflow transition: % via %',v_row.status,p_action;
  end if;

  insert into public.payment_audit_logs(actor_id,action,target_type,target_id,reason,details)
  values(v_admin,'return_'||p_action,'zune_return_request',p_return_id::text,btrim(p_reason),
    jsonb_build_object('previous_status',v_row.status,'action',p_action,
      'order_id',v_row.order_id,'refund_request_id',case when p_action='create_refund' then v_refund_id else v_row.refund_request_id end));
  return jsonb_build_object('success',true,'return_id',p_return_id,
    'status',case p_action when 'approve' then 'approved' when 'reject' then 'rejected'
      when 'mark_in_transit' then 'return_in_transit' when 'mark_received' then 'received'
      else 'refund_created' end,
    'refund',v_refund);
end;
$function$;

revoke all on function public.zune_create_return_request(uuid,integer,text,text,text[]) from public,anon;
grant execute on function public.zune_create_return_request(uuid,integer,text,text,text[]) to authenticated;
revoke all on function public.zune_list_my_return_requests() from public,anon;
grant execute on function public.zune_list_my_return_requests() to authenticated;
revoke all on function public.zune_admin_list_return_requests(text,integer) from public,anon;
grant execute on function public.zune_admin_list_return_requests(text,integer) to authenticated;
revoke all on function public.zune_admin_update_return_request(uuid,text,text) from public,anon;
grant execute on function public.zune_admin_update_return_request(uuid,text,text) to authenticated;
