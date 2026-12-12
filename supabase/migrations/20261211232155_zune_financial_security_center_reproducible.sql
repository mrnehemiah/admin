create schema if not exists private;

create table if not exists public.zune_financial_risk_cases (
  signal_key text primary key check (signal_key ~ '^[a-f0-9]{32}$'),
  signal_type text not null,
  signal_reference text,
  severity text not null check (severity in ('critical','high','medium','low','info')),
  summary text not null,
  status text not null default 'open' check (status in ('open','investigating','confirmed','false_positive','resolved')),
  review_note text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists zune_financial_risk_cases_status_updated_idx on public.zune_financial_risk_cases(status, updated_at desc);

create table if not exists public.zune_financial_risk_case_audit (
  id uuid primary key default gen_random_uuid(),
  signal_key text not null,
  actor_id uuid not null references public.profiles(id),
  old_status text,
  new_status text not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create index if not exists zune_financial_risk_case_audit_signal_created_idx on public.zune_financial_risk_case_audit(signal_key, created_at desc);

alter table public.zune_financial_risk_cases enable row level security;

alter table public.zune_financial_risk_case_audit enable row level security;

revoke all on table public.zune_financial_risk_cases from anon, authenticated, public;

revoke all on table public.zune_financial_risk_case_audit from anon, authenticated, public;

grant select on table public.zune_financial_risk_cases to authenticated;

grant select on table public.zune_financial_risk_case_audit to authenticated;

drop policy if exists zune_financial_risk_cases_admin_read on public.zune_financial_risk_cases;

create policy zune_financial_risk_cases_admin_read on public.zune_financial_risk_cases for select to authenticated using (public.zune_is_admin() and public.zune_current_session_valid());

drop policy if exists zune_financial_risk_case_audit_admin_read on public.zune_financial_risk_case_audit;

create policy zune_financial_risk_case_audit_admin_read on public.zune_financial_risk_case_audit for select to authenticated using (public.zune_is_admin() and public.zune_current_session_valid());

grant usage on schema private to authenticated;

CREATE OR REPLACE FUNCTION private.zune_admin_financial_security_snapshot(p_limit integer DEFAULT 100)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_result jsonb;
begin
  if not public.zune_is_admin() then
    raise exception 'Admin Mkuu access required' using errcode = '42501';
  end if;

  with signals as (
    select
      md5('duplicate_provider_transaction_id:' || t.provider_transaction_id) as signal_key,
      'duplicate_provider_transaction_id'::text as signal_type,
      'critical'::text as severity,
      ('Provider transaction …' || right(t.provider_transaction_id, 6))::text as signal_reference,
      count(*)::bigint as affected_records,
      coalesce(sum(t.amount), 0)::numeric as amount,
      min(t.created_at) as first_seen_at,
      max(t.created_at) as last_seen_at,
      'Provider transaction ID imetumika kwenye payment records zaidi ya moja. Hakiki provider statement kabla ya hatua yoyote.'::text as summary
    from public.payment_transactions t
    where nullif(btrim(t.provider_transaction_id), '') is not null
    group by t.provider_transaction_id
    having count(*) > 1

    union all

    select
      md5('duplicate_payment_reference:' || t.reference_code),
      'duplicate_payment_reference'::text,
      'high'::text,
      t.reference_code,
      count(*)::bigint,
      coalesce(sum(t.amount), 0)::numeric,
      min(t.created_at),
      max(t.created_at),
      'Payment reference imeonekana kwenye rekodi nyingi. Thibitisha kama ni duplicate halisi au matumizi halali ya reference.'
    from public.payment_transactions t
    where nullif(btrim(t.reference_code), '') is not null
    group by t.reference_code
    having count(*) > 1

    union all

    select
      md5('duplicate_seller_payout_reference:' || p.payout_reference),
      'duplicate_seller_payout_reference'::text,
      'critical'::text,
      'Seller payout …' || right(p.payout_reference,6),
      count(*)::bigint,
      coalesce(sum(p.amount),0)::numeric,
      min(p.created_at),
      max(p.updated_at),
      'Payout reference ya muuzaji imeonekana kwenye maombi zaidi ya moja. Hakiki provider settlement kabla ya kuidhinisha au kurudia malipo.'
    from public.zune_seller_payout_requests p
    where nullif(btrim(p.payout_reference),'') is not null
    group by p.payout_reference
    having count(*) > 1

    union all

    select
      md5('duplicate_driver_payment_reference:' || d.transaction_reference),
      'duplicate_driver_payment_reference'::text,
      'critical'::text,
      'Driver payment …' || right(d.transaction_reference,6),
      count(*)::bigint,
      coalesce(sum(d.net_amount),0)::numeric,
      min(d.created_at),
      max(d.created_at),
      'Transaction reference ya malipo ya dereva imejirudia. Hakiki payment provider na delivery records.'
    from public.zune_driver_payment_records d
    where nullif(btrim(d.transaction_reference),'') is not null
    group by d.transaction_reference
    having count(*) > 1

    union all

    select
      md5('duplicate_wallet_ledger_idempotency:' || l.idempotency_key),
      'duplicate_wallet_ledger_idempotency'::text,
      'critical'::text,
      'Wallet ledger key …' || right(l.idempotency_key,6),
      count(*)::bigint,
      coalesce(sum(l.amount),0)::numeric,
      min(l.created_at),
      max(l.created_at),
      'Idempotency key imeonekana zaidi ya mara moja kwenye Wallet Ledger. Hakiki kama kuna double posting.'
    from public.wallet_ledger l
    where nullif(btrim(l.idempotency_key),'') is not null
    group by l.idempotency_key
    having count(*) > 1

    union all

    select
      md5('webhook_failure:' || w.provider_code || ':' || coalesce(w.event_id, w.id::text)),
      'webhook_failure'::text,
      case when lower(coalesce(w.processing_status,'')) in ('failed','error','rejected') then 'high' else 'medium' end,
      coalesce(w.provider_code,'provider') || ' · event …' || right(coalesce(w.event_id,''),6),
      1::bigint,
      null::numeric,
      w.received_at,
      w.received_at,
      ('Webhook haijathibitishwa kuwa processed. Status: ' || coalesce(w.processing_status,'unknown') ||
       case when nullif(w.error_message,'') is not null then '. Error: ' || left(w.error_message,180) else '' end)::text
    from public.payment_webhook_events w
    where w.received_at >= now() - interval '30 days'
      and lower(coalesce(w.processing_status,'')) not in ('processed','success','succeeded','completed')

    union all

    select
      md5('stale_pending_payment:' || t.id::text),
      'stale_pending_payment'::text,
      'medium'::text,
      coalesce(nullif(t.reference_code,''), 'Payment …' || left(t.id::text,8)),
      1::bigint,
      t.amount,
      t.created_at,
      t.updated_at,
      'Payment imebaki Pending zaidi ya dakika 30. Hakiki hali kwa payment provider kabla ya kuwasiliana na mteja.'
    from public.payment_transactions t
    where lower(coalesce(t.status,'')) = 'pending'
      and t.created_at < now() - interval '30 minutes'
      and t.created_at >= now() - interval '7 days'

    union all

    select
      md5('stale_seller_payout:' || p.id::text),
      'stale_seller_payout'::text,
      'medium'::text,
      'Seller payout …' || left(p.id::text,8),
      1::bigint,
      p.amount,
      p.requested_at,
      p.updated_at,
      'Ombi la payout ya muuzaji limekaa bila kukamilika zaidi ya saa 24. Hakiki hali ya provider na sababu ya kuchelewa.'
    from public.zune_seller_payout_requests p
    where lower(coalesce(p.status,'')) in ('pending','processing','approved')
      and p.requested_at < now() - interval '24 hours'
      and p.requested_at >= now() - interval '30 days'

    union all

    select
      md5('stale_wallet_refund:' || r.id::text),
      'stale_wallet_refund'::text,
      'medium'::text,
      'Refund …' || left(r.id::text,8),
      1::bigint,
      r.amount,
      r.created_at,
      r.updated_at,
      'Ombi la refund limekaa bila kukamilika zaidi ya saa 48. Hakiki hali ya malipo na provider.'
    from public.wallet_refund_requests r
    where lower(coalesce(r.status,'')) in ('pending','processing','approved')
      and r.created_at < now() - interval '48 hours'
      and r.created_at >= now() - interval '30 days'

    union all

    select
      md5('failed_payment_burst:' || t.user_id::text || ':' || to_char(date_trunc('hour', min(t.created_at)), 'YYYYMMDDHH24')),
      'failed_payment_burst'::text,
      'medium'::text,
      'Customer ref …' || right(md5(t.user_id::text), 8),
      count(*)::bigint,
      coalesce(sum(t.amount),0)::numeric,
      min(t.created_at),
      max(t.created_at),
      'Akaunti moja imekuwa na majaribio mengi ya malipo yaliyoshindwa ndani ya dakika 15. Thibitisha kama ni tatizo la provider au tabia isiyo ya kawaida.'
    from public.payment_transactions t
    where t.user_id is not null
      and lower(coalesce(t.status,'')) in ('failed','rejected','declined','error')
      and t.created_at >= now() - interval '15 minutes'
    group by t.user_id
    having count(*) >= 4

    union all

    select
      md5('open_dispute:' || d.id::text),
      'open_dispute'::text,
      'medium'::text,
      coalesce(nullif(d.case_number,''), 'Dispute …' || left(d.id::text,8)),
      1::bigint,
      d.amount,
      d.created_at,
      d.updated_at,
      ('Dispute inasubiri utatuzi. Aina: ' || coalesce(d.issue_type,'unspecified') || '. Hii ni ishara ya uchunguzi, si uthibitisho wa fraud.')::text
    from public.transaction_disputes d
    where lower(coalesce(d.status,'')) not in ('resolved','closed','rejected','cancelled')
      and d.created_at >= now() - interval '90 days'

    union all

    select
      md5('financial_security_event:' || e.id::text),
      'financial_security_event'::text,
      case when lower(e.severity) in ('critical','high') then lower(e.severity) else 'medium' end,
      coalesce(e.source,'security') || ' · ' || left(e.id::text,8),
      1::bigint,
      null::numeric,
      e.occurred_at,
      e.occurred_at,
      ('Financial-related security event: ' || coalesce(e.event_type,'unknown'))::text
    from public.security_events e
    where e.occurred_at >= now() - interval '7 days'
      and (
        e.source ilike '%payment%' or e.source ilike '%wallet%' or e.source ilike '%financial%'
        or e.event_type ilike '%payment%' or e.event_type ilike '%wallet%'
        or e.event_type ilike '%withdraw%'
      )
      and lower(coalesce(e.severity,'')) in ('critical','high','medium')
  ),
  enriched as (
    select s.*, coalesce(c.status, 'open') as review_status, c.review_note
    from signals s
    left join public.zune_financial_risk_cases c on c.signal_key = s.signal_key
  ),
  metrics as (
    select
      count(*)::integer as total_signals,
      count(*) filter (where severity = 'critical')::integer as critical_signals,
      count(*) filter (where severity = 'high')::integer as high_signals,
      count(*) filter (where signal_type like 'duplicate_%')::integer as duplicate_signals,
      count(*) filter (where signal_type in ('duplicate_seller_payout_reference','duplicate_driver_payment_reference'))::integer as duplicate_payout_signals,
      count(*) filter (where signal_type = 'webhook_failure')::integer as webhook_failures,
      count(*) filter (where signal_type = 'stale_pending_payment')::integer as stale_pending_payments,
      count(*) filter (where signal_type = 'stale_seller_payout')::integer as stale_seller_payouts,
      count(*) filter (where signal_type = 'stale_wallet_refund')::integer as stale_wallet_refunds,
      count(*) filter (where signal_type = 'duplicate_wallet_ledger_idempotency')::integer as duplicate_wallet_entries,
      count(*) filter (where signal_type = 'failed_payment_burst')::integer as failed_payment_bursts,
      count(*) filter (where signal_type = 'open_dispute')::integer as open_disputes,
      count(*) filter (where review_status in ('open','investigating'))::integer as needs_review,
      (select count(*)::integer from public.profiles p
       where p.role::text = 'admin'
         and coalesce(p.account_status,'active') = 'active'
         and p.removed_at is null) as active_admin_accounts
    from enriched
  ),
  signal_rows as (
    select coalesce(
      jsonb_agg(jsonb_build_object(
        'signal_key', q.signal_key, 'signal_type', q.signal_type, 'severity', q.severity,
        'signal_reference', q.signal_reference, 'affected_records', q.affected_records,
        'amount', q.amount, 'first_seen_at', q.first_seen_at, 'last_seen_at', q.last_seen_at,
        'summary', q.summary, 'review_status', q.review_status, 'review_note', q.review_note
      )), '[]'::jsonb
    ) as signals
    from (
      select * from enriched
      order by case severity when 'critical' then 1 when 'high' then 2 when 'medium' then 3 else 4 end, last_seen_at desc
      limit least(greatest(coalesce(p_limit,100),1),200)
    ) q
  )
  select jsonb_build_object(
    'generated_at', clock_timestamp(),
    'metrics', jsonb_build_object(
      'total_signals', metrics.total_signals,
      'critical_signals', metrics.critical_signals,
      'high_signals', metrics.high_signals,
      'duplicate_signals', metrics.duplicate_signals,
      'duplicate_payout_signals', metrics.duplicate_payout_signals,
      'webhook_failures', metrics.webhook_failures,
      'stale_pending_payments', metrics.stale_pending_payments,
      'stale_seller_payouts', metrics.stale_seller_payouts,
      'stale_wallet_refunds', metrics.stale_wallet_refunds,
      'duplicate_wallet_entries', metrics.duplicate_wallet_entries,
      'failed_payment_bursts', metrics.failed_payment_bursts,
      'open_disputes', metrics.open_disputes,
      'needs_review', metrics.needs_review,
      'active_admin_accounts', metrics.active_admin_accounts,
      'single_admin_invariant_ok', metrics.active_admin_accounts = 1
    ),
    'signals', signal_rows.signals
  )
  into v_result
  from metrics cross join signal_rows;

  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION private.zune_admin_review_financial_risk(p_signal_key text, p_signal_type text, p_signal_reference text, p_severity text, p_summary text, p_decision text, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_old_status text;
  v_case public.zune_financial_risk_cases%rowtype;
begin
  if not public.zune_is_admin() or v_actor is null then
    raise exception 'Admin Mkuu access required' using errcode = '42501';
  end if;
  if p_signal_key is null or p_signal_key !~ '^[a-f0-9]{32}$' then
    raise exception 'Invalid financial signal key' using errcode = '22023';
  end if;
  if p_signal_type not in (
    'duplicate_provider_transaction_id','duplicate_payment_reference',
    'duplicate_seller_payout_reference','duplicate_driver_payment_reference',
    'duplicate_wallet_ledger_idempotency','webhook_failure','stale_pending_payment',
    'stale_seller_payout','stale_wallet_refund','failed_payment_burst',
    'open_dispute','financial_security_event'
  ) then
    raise exception 'Unsupported financial signal type' using errcode = '22023';
  end if;
  if p_severity not in ('critical','high','medium','low','info') then
    raise exception 'Invalid severity' using errcode = '22023';
  end if;
  if p_decision not in ('investigating','confirmed','false_positive','resolved') then
    raise exception 'Invalid review decision' using errcode = '22023';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 8 or length(p_reason) > 500 then
    raise exception 'Review reason must contain 8 to 500 characters' using errcode = '22023';
  end if;

  select c.status into v_old_status
  from public.zune_financial_risk_cases c
  where c.signal_key = p_signal_key
  for update;

  insert into public.zune_financial_risk_cases (
    signal_key, signal_type, signal_reference, severity, summary,
    status, review_note, reviewed_by, reviewed_at, first_seen_at, last_seen_at, updated_at
  ) values (
    p_signal_key, p_signal_type, left(coalesce(p_signal_reference,''),200),
    p_severity, left(coalesce(p_summary,'Financial risk signal'),500),
    p_decision, btrim(p_reason), v_actor, now(), now(), now(), now()
  )
  on conflict (signal_key) do update set
    signal_type = excluded.signal_type,
    signal_reference = excluded.signal_reference,
    severity = excluded.severity,
    summary = excluded.summary,
    status = excluded.status,
    review_note = excluded.review_note,
    reviewed_by = excluded.reviewed_by,
    reviewed_at = excluded.reviewed_at,
    last_seen_at = greatest(public.zune_financial_risk_cases.last_seen_at, excluded.last_seen_at),
    updated_at = now()
  returning * into v_case;

  insert into public.zune_financial_risk_case_audit(signal_key,actor_id,old_status,new_status,reason)
  values (p_signal_key,v_actor,v_old_status,p_decision,btrim(p_reason));

  return jsonb_build_object('signal_key',v_case.signal_key,'status',v_case.status,'reviewed_at',v_case.reviewed_at);
end;
$function$;

CREATE OR REPLACE FUNCTION public.zune_admin_financial_security_snapshot(p_limit integer DEFAULT 100)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select private.zune_admin_financial_security_snapshot(p_limit);
$function$;

CREATE OR REPLACE FUNCTION public.zune_admin_review_financial_risk(p_signal_key text, p_signal_type text, p_signal_reference text, p_severity text, p_summary text, p_decision text, p_reason text)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select private.zune_admin_review_financial_risk(
    p_signal_key, p_signal_type, p_signal_reference, p_severity,
    p_summary, p_decision, p_reason
  );
$function$;

revoke all on function private.zune_admin_financial_security_snapshot(integer) from public, anon;

grant execute on function private.zune_admin_financial_security_snapshot(integer) to authenticated;

revoke all on function private.zune_admin_review_financial_risk(text,text,text,text,text,text,text) from public, anon;

grant execute on function private.zune_admin_review_financial_risk(text,text,text,text,text,text,text) to authenticated;

revoke all on function public.zune_admin_financial_security_snapshot(integer) from public, anon;

grant execute on function public.zune_admin_financial_security_snapshot(integer) to authenticated;

revoke all on function public.zune_admin_review_financial_risk(text,text,text,text,text,text,text) from public, anon;

grant execute on function public.zune_admin_review_financial_risk(text,text,text,text,text,text,text) to authenticated;