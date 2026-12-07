create table if not exists private.zune_treasury_confirmations (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null unique references private.zune_treasury_journals(id),
  confirmed_by uuid not null references auth.users(id),
  confirmed_at timestamptz not null default clock_timestamp(),
  confirmation_note text not null check (char_length(btrim(confirmation_note)) between 8 and 1000)
);

alter table private.zune_treasury_confirmations enable row level security;
revoke all on table private.zune_treasury_confirmations from public, anon, authenticated;
drop trigger if exists zune_treasury_confirmations_immutable on private.zune_treasury_confirmations;
create trigger zune_treasury_confirmations_immutable
before update or delete on private.zune_treasury_confirmations
for each row execute function private.zune_treasury_reject_mutation();

insert into private.zune_treasury_confirmations(journal_id,confirmed_by,confirmed_at,confirmation_note)
select j.id,
       (j.request_payload #>> '{admin_confirmation,confirmed_by}')::uuid,
       coalesce((j.request_payload #>> '{admin_confirmation,confirmed_at}')::timestamptz,j.created_at),
       j.request_payload #>> '{admin_confirmation,confirmation_note}'
from private.zune_treasury_journals j
where j.request_payload ? 'admin_confirmation'
  and nullif(j.request_payload #>> '{admin_confirmation,confirmed_by}','') is not null
  and nullif(j.request_payload #>> '{admin_confirmation,confirmation_note}','') is not null
on conflict (journal_id) do nothing;

create or replace function public.zune_admin_treasury_dashboard()
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_result jsonb;
begin
  if auth.uid() is null or not public.zune_is_admin()
     or not public.zune_current_session_valid() then
    raise exception 'Active Admin Mkuu session required' using errcode='42501';
  end if;
  if (select count(*) from public.profiles
      where role::text='admin' and coalesce(account_status::text,'active')='active'
        and removed_at is null) <> 1 then
    raise exception 'Single Admin Mkuu invariant is not satisfied' using errcode='42501';
  end if;
  with balances as (
    select a.account_code,a.account_name,a.account_class,a.normal_balance,a.account_group,a.is_active,
      coalesce(sum(e.debit-e.credit),0) *
        case when a.normal_balance='debit' then 1 else -1 end as balance
    from private.zune_treasury_accounts a
    left join private.zune_treasury_entries e on e.account_code=a.account_code
    group by a.account_code,a.account_name,a.account_class,a.normal_balance,a.account_group,a.is_active
  ), recent as (
    select j.id,j.reference,j.source_method,j.source_reference,j.memo,j.created_at,j.created_by,
      (c.journal_id is not null) as admin_confirmed,
      c.confirmation_note,c.confirmed_at,
      count(e.id)::bigint as entry_count
    from private.zune_treasury_journals j
    left join private.zune_treasury_confirmations c on c.journal_id=j.id
    left join private.zune_treasury_entries e on e.journal_id=j.id
    group by j.id,c.journal_id,c.confirmation_note,c.confirmed_at
    order by j.created_at desc limit 20
  )
  select jsonb_build_object(
    'currency','TZS',
    'cash_balance',coalesce((select sum(balance) from balances where account_group='cash'),0),
    'clearing_balance',coalesce((select sum(balance) from balances where account_group='clearing'),0),
    'payables_balance',coalesce((select sum(balance) from balances where account_group='payable'),0),
    'refund_reserve_balance',coalesce((select sum(balance) from balances where account_group='reserve'),0),
    'total_debits',coalesce((select sum(debit) from private.zune_treasury_entries),0),
    'total_credits',coalesce((select sum(credit) from private.zune_treasury_entries),0),
    'journal_count',(select count(*) from private.zune_treasury_journals),
    'account_count',(select count(*) from private.zune_treasury_accounts where is_active),
    'accounts',(select coalesce(jsonb_agg(jsonb_build_object(
      'account_code',account_code,'account_name',account_name,'account_class',account_class,
      'account_group',account_group,'balance',balance,'is_active',is_active
    ) order by account_code),'[]'::jsonb) from balances),
    'recent_journals',(select coalesce(jsonb_agg(to_jsonb(recent) order by created_at desc),'[]'::jsonb) from recent),
    'transaction_limits_status','NOT_CONFIGURED',
    'dual_approval_status','NOT_CONFIGURED',
    'external_payout_enabled',false
  ) into v_result;
  return v_result;
end;
$function$;

create or replace function public.zune_admin_treasury_post_journal_connected(
  p_reference text,p_source_method text,p_source_reference text,p_memo text,p_entries jsonb,
  p_admin_confirmed boolean,p_confirmation_note text
)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_admin uuid := auth.uid();
  v_legacy_result jsonb;
  v_journal_id uuid;
  v_journal private.zune_treasury_journals%rowtype;
  v_existing private.zune_treasury_journals%rowtype;
  v_payload jsonb;
  v_note text := btrim(coalesce(p_confirmation_note,''));
  v_lines jsonb;
  v_finance_result jsonb;
  v_confirmation_note text;
  v_confirmation_inserted integer := 0;
begin
  if v_admin is null or not public.zune_is_admin()
     or not public.zune_current_session_valid() then
    raise exception 'Active Admin Mkuu session required' using errcode='42501';
  end if;
  if (select count(*) from public.profiles
      where role::text='admin' and coalesce(account_status::text,'active')='active'
        and removed_at is null) <> 1 then
    raise exception 'Single Admin Mkuu invariant is not satisfied' using errcode='42501';
  end if;
  if p_admin_confirmed is distinct from true then
    raise exception 'Explicit Admin confirmation is required' using errcode='42501';
  end if;
  if length(v_note)<8 or length(v_note)>1000 then
    raise exception 'Admin confirmation note must contain 8-1000 characters';
  end if;

  v_payload := jsonb_build_object(
    'source_method',p_source_method,
    'source_reference',nullif(btrim(p_source_reference),''),
    'memo',btrim(coalesce(p_memo,'')),
    'entries',p_entries
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('zune_master_treasury_ledger',0)
  );

  select * into v_existing
  from private.zune_treasury_journals
  where reference=btrim(coalesce(p_reference,''))
  for update;

  if found then
    if (v_existing.request_payload - 'admin_confirmation') is distinct from v_payload then
      raise exception 'Treasury reference already exists with different journal data';
    end if;
    v_journal_id:=v_existing.id;
    v_legacy_result:=jsonb_build_object(
      'success',true,'idempotent',true,'journal_id',v_journal_id,'reference',v_existing.reference
    );
  else
    v_legacy_result:=public.zune_admin_treasury_post_journal(
      p_reference,p_source_method,p_source_reference,p_memo,p_entries
    );
    v_journal_id:=(v_legacy_result->>'journal_id')::uuid;
  end if;

  if v_journal_id is null then raise exception 'Treasury journal was not found after posting'; end if;

  insert into private.zune_treasury_confirmations(journal_id,confirmed_by,confirmation_note)
  values(v_journal_id,v_admin,v_note)
  on conflict (journal_id) do nothing;
  get diagnostics v_confirmation_inserted = row_count;

  select c.confirmation_note into v_confirmation_note
  from private.zune_treasury_confirmations c where c.journal_id=v_journal_id;

  if v_confirmation_inserted=1 then
    insert into public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
    values(
      v_admin,'treasury_admin_confirmation_recorded','treasury_journal',v_journal_id::text,v_note,
      jsonb_build_object('reference',p_reference,'confirmation_type','single_admin_confirmation',
        'ledger_only',true,'external_payment_executed',false),
      'success'
    );
  end if;

  select * into v_journal from private.zune_treasury_journals where id=v_journal_id;
  if v_journal.id is null then raise exception 'Treasury journal was not found after posting'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'account_code',case e.account_code
      when '1000' then 'ASSET_BANK_CASH'
      when '1010' then 'ASSET_PROVIDER_CLEARING'
      when '1020' then 'ASSET_PROVIDER_CLEARING'
      when '1030' then 'ASSET_PROVIDER_CLEARING'
      when '1040' then 'ASSET_COD_RECEIVABLE'
      when '1050' then 'ASSET_PROVIDER_CLEARING'
      when '2000' then 'LIAB_SELLER_PAYABLE'
      when '2010' then 'LIAB_DRIVER_PAYABLE'
      when '2020' then 'LIAB_REFUND_PAYABLE'
      when '3000' then 'EQ_ZUNE_CAPITAL'
      when '4000' then 'REV_ZUNE_COMMISSION'
      when '4010' then 'REV_DELIVERY_COMMISSION'
      when '5000' then 'EXP_ZUNE_OPERATIONS'
      when '5010' then 'EXP_PAYMENT_PROCESSING'
      else null
    end,
    'debit',e.debit,'credit',e.credit,'description',coalesce(e.memo,v_journal.memo)
  ) order by e.created_at,e.id),'[]'::jsonb)
  into v_lines
  from private.zune_treasury_entries e where e.journal_id=v_journal.id;

  if jsonb_array_length(v_lines)<2 then raise exception 'Treasury journal has no complete entry set'; end if;

  v_finance_result:=public.zune_admin_post_finance_journal(
    'treasury_journal',v_journal.id::text,v_journal.memo,'treasury:'||v_journal.id::text,v_lines,
    jsonb_build_object('treasury_journal_id',v_journal.id,'treasury_reference',v_journal.reference,
      'source_method',v_journal.source_method,'source_reference',v_journal.source_reference,
      'admin_confirmed',true,'confirmation_note',v_confirmation_note)
  );
  return jsonb_build_object('success',true,'treasury',v_legacy_result,'finance',v_finance_result,
    'reference',v_journal.reference,'admin_confirmed',true,'confirmation_note',v_confirmation_note,
    'external_payment_executed',false);
end;
$function$;

revoke all on table private.zune_treasury_confirmations from public, anon, authenticated;
revoke all on function public.zune_admin_treasury_dashboard() from public, anon;
grant execute on function public.zune_admin_treasury_dashboard() to authenticated, service_role;
revoke all on function public.zune_admin_treasury_post_journal_connected(text,text,text,text,jsonb,boolean,text) from public, anon;
grant execute on function public.zune_admin_treasury_post_journal_connected(text,text,text,text,jsonb,boolean,text) to authenticated, service_role;
