-- Finance summary RPC for ZUNE Admin Payment & Settlement Center.
-- Read-only: aggregates confirmed payment records and the seller earnings ledger.
create or replace function public.zune_admin_payment_finance_summary(
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns jsonb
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
begin
  if auth.uid() is null or not public.zune_current_session_valid() then
    raise exception 'Active admin session required' using errcode = '28000';
  end if;

  if not public.zune_is_admin() then
    raise exception 'Admin Mkuu access required' using errcode = '42501';
  end if;

  select count(*) into v_admin_count
  from public.profiles
  where role::text = 'admin';

  if v_admin_count <> 1 then
    raise exception 'Single Admin Mkuu invariant is not satisfied' using errcode = '42501';
  end if;

  if v_from >= v_to or v_to > now() + interval '1 minute' then
    raise exception 'Invalid finance reporting period' using errcode = '22023';
  end if;

  -- Gateway transactions are canonical when present. Legacy paid payment rows
  -- are included only for orders that have no successful gateway transaction.
  with canonical_payments as (
    select t.amount, coalesce(t.paid_at, t.created_at) as paid_at
    from public.zune_order_payment_transactions t
    where t.status = 'succeeded'
      and coalesce(t.paid_at, t.created_at) >= v_from
      and coalesce(t.paid_at, t.created_at) < v_to

    union all

    select p.amount, coalesce(p.updated_at, p.created_at) as paid_at
    from public.payments p
    join public.orders o on o.id = p.order_id
    where p.payment_status = 'paid'
      and coalesce(p.updated_at, p.created_at) >= v_from
      and coalesce(p.updated_at, p.created_at) < v_to
      and not exists (
        select 1
        from public.zune_order_payment_transactions t
        where t.checkout_id = o.checkout_id
          and t.status = 'succeeded'
      )
  )
  select coalesce(sum(amount), 0), count(*)
    into v_paid_payments, v_paid_payment_count
  from canonical_payments;

  select
    coalesce(sum(gross_amount), 0),
    coalesce(sum(net_amount), 0),
    coalesce(sum(commission_amount), 0),
    count(*)
  into v_seller_gross, v_seller_net, v_commission, v_earnings_count
  from public.zune_seller_earnings_ledger
  where status in ('available', 'paid')
    and created_at >= v_from
    and created_at < v_to
    and currency = 'TZS';

  return jsonb_build_object(
    'currency', 'TZS',
    'period_from', v_from,
    'period_to', v_to,
    'generated_at', now(),
    'paid_payments_tzs', v_paid_payments,
    'paid_payment_count', v_paid_payment_count,
    'seller_gross_tzs', v_seller_gross,
    'seller_net_tzs', v_seller_net,
    'commission_tzs', v_commission,
    'seller_earnings_count', v_earnings_count
  );
end;
$function$;

revoke all on function public.zune_admin_payment_finance_summary(timestamptz, timestamptz) from public;
revoke all on function public.zune_admin_payment_finance_summary(timestamptz, timestamptz) from anon;
grant execute on function public.zune_admin_payment_finance_summary(timestamptz, timestamptz) to authenticated;

comment on function public.zune_admin_payment_finance_summary(timestamptz, timestamptz)
is 'Admin-only, read-only TZS settlement totals from confirmed payment transactions and seller earnings ledger.';
