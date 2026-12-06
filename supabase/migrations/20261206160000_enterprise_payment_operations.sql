-- Enterprise payment operations: auditable COD collection, dispute review and finance reconciliation.
-- This migration is intentionally additive; it does not rewrite historical payment records.

create table if not exists public.zune_cash_collection_confirmations (
  id uuid primary key default gen_random_uuid(),
  checkout_id uuid not null unique references public.order_checkouts(id) on delete restrict,
  buyer_id uuid not null references auth.users(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'TZS' check (currency = 'TZS'),
  collection_reference text not null check (length(btrim(collection_reference)) >= 5),
  reason text not null check (length(btrim(reason)) >= 5),
  confirmed_by uuid not null references auth.users(id) on delete restrict,
  confirmed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists zune_cash_collection_confirmed_at_idx
  on public.zune_cash_collection_confirmations (confirmed_at desc);

alter table public.zune_cash_collection_confirmations enable row level security;
revoke all on public.zune_cash_collection_confirmations from public, anon, authenticated;

create or replace function private.zune_admin_confirm_cod_collection(
  p_checkout_id uuid,
  p_amount numeric,
  p_collection_reference text,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin uuid := auth.uid();
  v_checkout public.order_checkouts%rowtype;
  v_confirmation uuid;
  v_admin_count integer;
begin
  if v_admin is null or not public.zune_current_session_valid() or not public.zune_is_admin() then
    raise exception 'Active Admin Mkuu session required' using errcode = '42501';
  end if;
  select count(*) into v_admin_count from public.profiles where role::text = 'admin';
  if v_admin_count <> 1 then
    raise exception 'Single Admin Mkuu invariant is not satisfied' using errcode = '42501';
  end if;
  if p_checkout_id is null or p_amount is null or p_amount <= 0
     or length(btrim(coalesce(p_collection_reference,''))) < 5
     or length(btrim(coalesce(p_reason,''))) < 5 then
    raise exception 'Checkout, positive amount, collection reference and reason are required' using errcode = '22023';
  end if;

  select * into v_checkout
  from public.order_checkouts
  where id = p_checkout_id
  for update;
  if not found then raise exception 'Checkout not found'; end if;
  if lower(coalesce(v_checkout.payment_method,'')) not in ('cash_on_delivery','cod') then
    raise exception 'Only Cash on Delivery checkouts can use cash collection confirmation'; end if;
  if not exists (select 1 from public.orders where checkout_id=p_checkout_id) then
    raise exception 'Checkout has no linked orders'; end if;
  if round(v_checkout.grand_total,2) <> round(p_amount,2) then
    raise exception 'Collection amount must exactly match checkout total'; end if;
  if exists (
    select 1 from public.zune_order_payment_transactions t
    where t.checkout_id = p_checkout_id and t.status = 'succeeded'
  ) or exists (
    select 1 from public.payments p
    join public.orders o on o.id = p.order_id
    where o.checkout_id = p_checkout_id and p.payment_status = 'paid'
  ) then
    raise exception 'Checkout already has a confirmed electronic/manual payment'; end if;

  insert into public.zune_cash_collection_confirmations
    (checkout_id,buyer_id,amount,collection_reference,reason,confirmed_by)
  values
    (p_checkout_id,v_checkout.buyer_id,round(p_amount,2),btrim(p_collection_reference),btrim(p_reason),v_admin)
  returning id into v_confirmation;

  update public.orders
  set payment_status = 'paid',
      payment_reference = coalesce(nullif(payment_reference,''),'COD:' || btrim(p_collection_reference))
  where checkout_id = p_checkout_id
    and lower(coalesce(payment_method,'')) in ('cash_on_delivery','cod');

  insert into public.payment_audit_logs(actor_id,action,target_type,target_id,reason,details)
  values(v_admin,'cod_collection_confirmed','order_checkout',p_checkout_id::text,btrim(p_reason),
    jsonb_build_object('confirmation_id',v_confirmation,'amount',round(p_amount,2),
      'currency','TZS','collection_reference',btrim(p_collection_reference)));
  insert into public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
  values(v_admin,'cod_collection_confirmed','order_checkout',p_checkout_id::text,btrim(p_reason),
    jsonb_build_object('confirmation_id',v_confirmation,'amount',round(p_amount,2),
      'collection_reference',btrim(p_collection_reference)),'success');

  return jsonb_build_object('success',true,'confirmation_id',v_confirmation,
    'checkout_id',p_checkout_id,'amount',round(p_amount,2),'currency','TZS','status','paid');
end;
$function$;

create or replace function public.zune_admin_confirm_cod_collection(
  p_checkout_id uuid,
  p_amount numeric,
  p_collection_reference text,
  p_reason text
) returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select private.zune_admin_confirm_cod_collection($1,$2,$3,$4);
$function$;

grant usage on schema private to authenticated;
revoke all on function private.zune_admin_confirm_cod_collection(uuid,numeric,text,text) from public,anon;
grant execute on function private.zune_admin_confirm_cod_collection(uuid,numeric,text,text) to authenticated;
revoke all on function public.zune_admin_confirm_cod_collection(uuid,numeric,text,text) from public, anon;
grant execute on function public.zune_admin_confirm_cod_collection(uuid,numeric,text,text) to authenticated;

create or replace function public.zune_admin_payment_finance_summary(
  p_from timestamptz default null,
  p_to timestamptz default null
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_from timestamptz := coalesce(p_from, now() - interval '30 days');
  v_to timestamptz := coalesce(p_to, now());
  v_admin_count integer;
  v_paid_payments numeric(14,2) := 0;
  v_paid_payment_count bigint := 0;
  v_seller_gross numeric(14,2) := 0;
  v_seller_net numeric(14,2) := 0;
  v_commission numeric(14,2) := 0;
  v_earnings_count bigint := 0;
  v_refunded numeric(14,2) := 0;
  v_refund_count bigint := 0;
begin
  if auth.uid() is null or not public.zune_current_session_valid() or not public.zune_is_admin() then
    raise exception 'Active Admin Mkuu session required' using errcode = '42501';
  end if;
  select count(*) into v_admin_count from public.profiles where role::text = 'admin';
  if v_admin_count <> 1 then raise exception 'Single Admin Mkuu invariant is not satisfied' using errcode = '42501'; end if;
  if v_from >= v_to or v_to > now() + interval '1 minute' then
    raise exception 'Invalid finance reporting period' using errcode = '22023';
  end if;

  with canonical_payments as (
    select gateway_paid.payment_key,gateway_paid.amount,gateway_paid.paid_at
    from (
      select distinct on (t.checkout_id) t.checkout_id::text as payment_key,t.amount,
        coalesce(t.paid_at,t.created_at) as paid_at
      from public.zune_order_payment_transactions t
      where t.status='succeeded' and t.currency='TZS'
        and coalesce(t.paid_at,t.created_at)>=v_from and coalesce(t.paid_at,t.created_at)<v_to
      order by t.checkout_id,coalesce(t.paid_at,t.created_at) desc
    ) gateway_paid
    union all
    select legacy_paid.payment_key,legacy_paid.amount,legacy_paid.paid_at
    from (
      select distinct on (p.order_id) p.id::text as payment_key,p.amount,
        coalesce(p.updated_at,p.created_at) as paid_at
      from public.payments p
      join public.orders o on o.id=p.order_id
      where p.payment_status='paid'
        and coalesce(p.updated_at,p.created_at)>=v_from and coalesce(p.updated_at,p.created_at)<v_to
        and not exists (select 1 from public.zune_order_payment_transactions t
          where t.checkout_id=o.checkout_id and t.status='succeeded')
      order by p.order_id,coalesce(p.updated_at,p.created_at) desc
    ) legacy_paid
    union all
    select c.id::text,c.amount,c.confirmed_at
    from public.zune_cash_collection_confirmations c
    where c.currency='TZS' and c.confirmed_at>=v_from and c.confirmed_at<v_to
      and not exists (select 1 from public.zune_order_payment_transactions t
        where t.checkout_id=c.checkout_id and t.status='succeeded')
      and not exists (select 1 from public.payments p join public.orders o on o.id=p.order_id
        where o.checkout_id=c.checkout_id and p.payment_status='paid')
  )

  select coalesce(sum(amount),0),count(*) into v_paid_payments,v_paid_payment_count
  from canonical_payments;

  select coalesce(sum(gross_amount),0),coalesce(sum(net_amount),0),
    coalesce(sum(commission_amount),0),count(*)
  into v_seller_gross,v_seller_net,v_commission,v_earnings_count
  from public.zune_seller_earnings_ledger
  where status in ('available','paid') and created_at>=v_from and created_at<v_to and currency='TZS';

  select coalesce(sum(amount),0),count(*) into v_refunded,v_refund_count
  from public.wallet_refund_requests
  where status='paid' and currency='TZS'
    and coalesce(reviewed_at,updated_at)>=v_from and coalesce(reviewed_at,updated_at)<v_to;

  return jsonb_build_object('currency','TZS','period_from',v_from,'period_to',v_to,
    'generated_at',now(),'paid_payments_tzs',v_paid_payments,'paid_payment_count',v_paid_payment_count,
    'seller_gross_tzs',v_seller_gross,'seller_net_tzs',v_seller_net,
    'commission_tzs',v_commission,'seller_earnings_count',v_earnings_count,'refunded_tzs',v_refunded,
    'refund_count',v_refund_count,'net_collected_tzs',greatest(v_paid_payments-v_refunded,0));
end;
$function$;

-- SECURITY DEFINER functions in the exposed public schema must not retain the default PUBLIC EXECUTE grant.
revoke all on function public.zune_admin_payment_finance_summary(timestamptz,timestamptz) from public, anon;
grant execute on function public.zune_admin_payment_finance_summary(timestamptz,timestamptz) to authenticated;

create or replace function private.zune_admin_review_dispute(
  p_dispute_id uuid,
  p_decision text,
  p_reason text,
  p_resolution text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin uuid := auth.uid();
  v_row public.transaction_disputes%rowtype;
  v_admin_count integer;
  v_final boolean;
begin
  if v_admin is null or not public.zune_current_session_valid() or not public.zune_is_admin() then
    raise exception 'Active Admin Mkuu session required' using errcode='42501';
  end if;
  select count(*) into v_admin_count from public.profiles where role::text='admin';
  if v_admin_count<>1 then raise exception 'Single Admin Mkuu invariant is not satisfied' using errcode='42501'; end if;
  if p_decision not in ('under_review','waiting_for_buyer','waiting_for_seller','escalated','resolved','rejected')
     or length(btrim(coalesce(p_reason,'')))<5 then
    raise exception 'Decision and reason (at least 5 characters) are required' using errcode='22023';
  end if;
  if p_decision in ('resolved','rejected') and length(btrim(coalesce(p_resolution,'')))<5 then
    raise exception 'A resolution explanation is required to close a dispute' using errcode='22023';
  end if;
  select * into v_row from public.transaction_disputes where id=p_dispute_id for update;
  if not found then raise exception 'Dispute not found'; end if;
  if v_row.status not in ('open','under_review','waiting_for_buyer','waiting_for_seller','escalated') then raise exception 'This dispute is already closed'; end if;
  v_final := p_decision in ('resolved','rejected');
  update public.transaction_disputes
  set status=p_decision,
      resolution=case when v_final then btrim(p_resolution) else resolution end,
      admin_notes=btrim(p_reason),
      resolved_by=case when v_final then v_admin else resolved_by end,
      resolved_at=case when v_final then now() else null end,
      updated_at=now()
  where id=p_dispute_id;

  insert into public.payment_audit_logs(actor_id,action,target_type,target_id,reason,details)
  values(v_admin,'dispute_'||p_decision,'transaction_dispute',p_dispute_id::text,btrim(p_reason),
    jsonb_build_object('previous_status',v_row.status,'new_status',p_decision,
      'order_id',v_row.order_id,'amount',v_row.amount,'resolution',p_resolution));
  insert into public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
  values(v_admin,'dispute_'||p_decision,'transaction_dispute',p_dispute_id::text,btrim(p_reason),
    jsonb_build_object('previous_status',v_row.status,'new_status',p_decision,
      'order_id',v_row.order_id,'amount',v_row.amount,'resolution',p_resolution),'success');
  return jsonb_build_object('success',true,'dispute_id',p_dispute_id,'status',p_decision);
end;
$function$;

create or replace function public.zune_admin_review_dispute(
  p_dispute_id uuid,
  p_decision text,
  p_reason text,
  p_resolution text default null
) returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select private.zune_admin_review_dispute($1,$2,$3,$4);
$function$;

revoke all on function private.zune_admin_review_dispute(uuid,text,text,text) from public,anon;
grant execute on function private.zune_admin_review_dispute(uuid,text,text,text) to authenticated;
revoke all on function public.zune_admin_review_dispute(uuid,text,text,text) from public,anon;
grant execute on function public.zune_admin_review_dispute(uuid,text,text,text) to authenticated;

create or replace function private.zune_admin_payment_audit_feed(p_limit integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare v_rows jsonb;
begin
  if auth.uid() is null or not public.zune_current_session_valid() or not public.zune_is_admin() then
    raise exception 'Active Admin Mkuu session required' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) into v_rows
  from (
    select id,actor_id,action,target_type,target_id,reason,details,created_at
    from public.payment_audit_logs order by created_at desc
    limit greatest(1,least(coalesce(p_limit,100),250))
  ) x;
  return v_rows;
end;
$function$;

create or replace function public.zune_admin_payment_audit_feed(p_limit integer default 100)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select private.zune_admin_payment_audit_feed($1);
$function$;

revoke all on function private.zune_admin_payment_audit_feed(integer) from public,anon;
grant execute on function private.zune_admin_payment_audit_feed(integer) to authenticated;
revoke all on function public.zune_admin_payment_audit_feed(integer) from public,anon;
grant execute on function public.zune_admin_payment_audit_feed(integer) to authenticated;

comment on table public.zune_cash_collection_confirmations is
  'Admin-verified Cash on Delivery collections. A completed order or seller ledger alone is not proof of cash receipt.';


create or replace function private.zune_admin_payment_cod_collections(p_limit integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare v_rows jsonb;
begin
  if auth.uid() is null or not public.zune_current_session_valid() or not public.zune_is_admin() then
    raise exception 'Active Admin Mkuu session required' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.confirmed_at desc),'[]'::jsonb) into v_rows
  from (
    select c.id,c.checkout_id,c.buyer_id,c.amount,c.currency,c.collection_reference,
      c.reason,c.confirmed_by,c.confirmed_at,coalesce(o.order_count,0) as order_count
    from public.zune_cash_collection_confirmations c
    left join lateral (
      select count(*)::integer as order_count from public.orders z where z.checkout_id=c.checkout_id
    ) o on true
    order by c.confirmed_at desc
    limit greatest(1,least(coalesce(p_limit,100),250))
  ) x;
  return v_rows;
end;
$function$;

create or replace function public.zune_admin_payment_cod_collections(p_limit integer default 100)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select private.zune_admin_payment_cod_collections($1);
$function$;

revoke all on function private.zune_admin_payment_cod_collections(integer) from public,anon;
grant execute on function private.zune_admin_payment_cod_collections(integer) to authenticated;
revoke all on function public.zune_admin_payment_cod_collections(integer) from public,anon;
grant execute on function public.zune_admin_payment_cod_collections(integer) to authenticated;
