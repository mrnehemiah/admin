-- ZUNE Master Treasury Ledger v1
-- Isolated from buyer/seller wallets, Marketing Wallet and Ads Wallet.
-- Master Treasury access is Admin Mkuu only.

create table private.zune_treasury_accounts (
  account_code text primary key,
  account_name text not null,
  account_class text not null check (account_class in ('asset','liability','equity','revenue','expense')),
  normal_balance text not null check (normal_balance in ('debit','credit')),
  account_group text not null check (account_group in ('cash','clearing','payable','reserve','equity','revenue','expense')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint zune_treasury_account_code_format check (account_code ~ '^[0-9]{4}$')
);

create table private.zune_treasury_journals (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  source_method text not null check (source_method in
    ('mobile_money','bank_payment','payment_gateway','cash_on_delivery','card','internal_transfer','manual_adjustment')),
  source_reference text,
  memo text not null check (length(btrim(memo)) >= 5),
  currency text not null default 'TZS' check (currency='TZS'),
  request_payload jsonb not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table private.zune_treasury_entries (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references private.zune_treasury_journals(id) on delete restrict,
  account_code text not null references private.zune_treasury_accounts(account_code) on delete restrict,
  debit numeric(18,2) not null default 0 check (debit >= 0),
  credit numeric(18,2) not null default 0 check (credit >= 0),
  memo text,
  created_at timestamptz not null default now(),
  constraint zune_treasury_entry_one_side check (
    (debit > 0 and credit = 0) or (credit > 0 and debit = 0)
  )
);

create index zune_treasury_journals_created_idx on private.zune_treasury_journals(created_at desc);
create index zune_treasury_journals_method_idx on private.zune_treasury_journals(source_method, created_at desc);
create index zune_treasury_entries_account_idx on private.zune_treasury_entries(account_code, created_at desc);
create index zune_treasury_entries_journal_idx on private.zune_treasury_entries(journal_id);

insert into private.zune_treasury_accounts
(account_code,account_name,account_class,normal_balance,account_group)
values
('1000','Main Treasury Cash','asset','debit','cash'),
('1010','Mobile Money Clearing','asset','debit','clearing'),
('1020','Bank Payment Clearing','asset','debit','clearing'),
('1030','Payment Gateway Clearing','asset','debit','clearing'),
('1040','Cash on Delivery Clearing','asset','debit','clearing'),
('1050','Card Settlement Clearing','asset','debit','clearing'),
('2000','Seller Payables','liability','credit','payable'),
('2010','Driver Payables','liability','credit','payable'),
('2020','Refund Reserve','liability','credit','reserve'),
('3000','ZUNE Capital / Opening Balance','equity','credit','equity'),
('4000','ZUNE Commission Revenue','revenue','credit','revenue'),
('4010','ZUNE Delivery Revenue','revenue','credit','revenue'),
('5000','ZUNE Operating Expenses','expense','debit','expense'),
('5010','Payment Provider Fees','expense','debit','expense')
on conflict(account_code) do nothing;

create or replace function private.zune_treasury_reject_mutation()
returns trigger language plpgsql set search_path = ''
as $function$
begin
  raise exception 'TREASURY_JOURNAL_IS_APPEND_ONLY';
end;
$function$;

create trigger zune_treasury_journals_immutable
before update or delete on private.zune_treasury_journals
for each row execute function private.zune_treasury_reject_mutation();

create trigger zune_treasury_entries_immutable
before update or delete on private.zune_treasury_entries
for each row execute function private.zune_treasury_reject_mutation();

alter table private.zune_treasury_accounts enable row level security;
alter table private.zune_treasury_journals enable row level security;
alter table private.zune_treasury_entries enable row level security;

revoke all on private.zune_treasury_accounts from public, anon, authenticated;
revoke all on private.zune_treasury_journals from public, anon, authenticated;
revoke all on private.zune_treasury_entries from public, anon, authenticated;
revoke all on function private.zune_treasury_reject_mutation() from public, anon, authenticated;

create or replace function public.zune_admin_treasury_dashboard()
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_result jsonb;
begin
  if auth.uid() is null or not public.zune_is_admin()
     or not public.zune_current_session_valid() then
    raise exception 'Admin Mkuu access required' using errcode='42501';
  end if;

  with balances as (
    select a.account_code,a.account_name,a.account_class,a.normal_balance,a.account_group,a.is_active,
      coalesce(sum(e.debit-e.credit),0) *
        case when a.normal_balance='debit' then 1 else -1 end as balance
    from private.zune_treasury_accounts a
    left join private.zune_treasury_entries e on e.account_code=a.account_code
    group by a.account_code,a.account_name,a.account_class,a.normal_balance,a.account_group,a.is_active
  ),
  recent as (
    select j.id,j.reference,j.source_method,j.source_reference,j.memo,j.created_at,
      count(e.id)::bigint as entry_count
    from private.zune_treasury_journals j
    left join private.zune_treasury_entries e on e.journal_id=j.id
    group by j.id
    order by j.created_at desc
    limit 20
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
    'recent_journals',(select coalesce(jsonb_agg(to_jsonb(recent) order by created_at desc),'[]'::jsonb) from recent)
  ) into v_result;
  return v_result;
end;
$function$;

create or replace function public.zune_admin_treasury_post_journal(
  p_reference text,p_source_method text,p_source_reference text,p_memo text,p_entries jsonb
)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_admin uuid := auth.uid();
  v_payload jsonb;
  v_existing private.zune_treasury_journals%rowtype;
  v_journal_id uuid;
  v_count integer;
  v_unique_count integer;
  v_missing integer;
  v_invalid integer;
  v_debits numeric(18,2);
  v_credits numeric(18,2);
  v_negative_cash integer;
begin
  if v_admin is null or not public.zune_is_admin()
     or not public.zune_current_session_valid() then
    raise exception 'Admin Mkuu access required' using errcode='42501';
  end if;
  if (select count(*) from public.profiles where role::text='admin'
      and coalesce(account_status::text,'active')='active' and removed_at is null) <> 1 then
    raise exception 'Single Admin Mkuu invariant is not satisfied';
  end if;
  if p_reference is null or length(btrim(p_reference)) < 6 or length(btrim(p_reference)) > 100 then
    raise exception 'A unique reference of 6-100 characters is required';
  end if;
  if p_source_method not in ('mobile_money','bank_payment','payment_gateway','cash_on_delivery','card','internal_transfer','manual_adjustment') then
    raise exception 'Unsupported treasury source method';
  end if;
  if p_source_method not in ('manual_adjustment','internal_transfer')
     and length(btrim(coalesce(p_source_reference,''))) < 4 then
    raise exception 'Provider or bank reference is required';
  end if;
  if p_memo is null or length(btrim(p_memo)) < 5 then
    raise exception 'A reason of at least 5 characters is required';
  end if;
  if jsonb_typeof(p_entries) <> 'array' then
    raise exception 'Journal entries must be a JSON array';
  end if;

  v_payload := jsonb_build_object(
    'source_method',p_source_method,'source_reference',nullif(btrim(p_source_reference),''),
    'memo',btrim(p_memo),'entries',p_entries
  );
  select * into v_existing from private.zune_treasury_journals where reference=btrim(p_reference);
  if found then
    if v_existing.request_payload is distinct from v_payload then
      raise exception 'Treasury reference already exists with different journal data';
    end if;
    return jsonb_build_object('success',true,'idempotent',true,
      'journal_id',v_existing.id,'reference',v_existing.reference);
  end if;

  select count(*),count(distinct x.account_code),coalesce(sum(x.debit),0),coalesce(sum(x.credit),0),
    count(*) filter (where x.account_code is null or x.debit is null or x.credit is null
      or x.debit < 0 or x.credit < 0
      or not ((x.debit > 0 and x.credit = 0) or (x.credit > 0 and x.debit = 0)))
  into v_count,v_unique_count,v_debits,v_credits,v_invalid
  from jsonb_to_recordset(p_entries) as x(account_code text,debit numeric,credit numeric,memo text);

  if v_count < 2 or v_count <> v_unique_count then
    raise exception 'At least two unique account entries are required';
  end if;
  if v_invalid > 0 then
    raise exception 'Each entry must contain a valid account and exactly one positive debit or credit';
  end if;
  if v_debits <= 0 or v_debits <> v_credits then
    raise exception 'Journal is not balanced: total debits must equal total credits';
  end if;

  select count(*) into v_missing
  from jsonb_to_recordset(p_entries) as x(account_code text,debit numeric,credit numeric,memo text)
  left join private.zune_treasury_accounts a on a.account_code=x.account_code and a.is_active
  where a.account_code is null;
  if v_missing > 0 then raise exception 'One or more treasury accounts are unavailable'; end if;

  select count(*) into v_negative_cash
  from private.zune_treasury_accounts a
  left join (select e.account_code,sum(e.debit-e.credit) net
    from private.zune_treasury_entries e group by e.account_code) old on old.account_code=a.account_code
  left join (select x.account_code,sum(x.debit-x.credit) net
    from jsonb_to_recordset(p_entries) as x(account_code text,debit numeric,credit numeric,memo text)
    group by x.account_code) fresh on fresh.account_code=a.account_code
  where a.account_class='asset' and a.account_group in ('cash','clearing')
    and (coalesce(old.net,0)+coalesce(fresh.net,0)) < 0;
  if v_negative_cash > 0 then raise exception 'Treasury cash or clearing account cannot become negative'; end if;

  insert into private.zune_treasury_journals
    (reference,source_method,source_reference,memo,request_payload,created_by)
  values (btrim(p_reference),p_source_method,nullif(btrim(p_source_reference),''),btrim(p_memo),v_payload,v_admin)
  returning id into v_journal_id;

  insert into private.zune_treasury_entries(journal_id,account_code,debit,credit,memo)
  select v_journal_id,x.account_code,x.debit,x.credit,nullif(btrim(x.memo),'')
  from jsonb_to_recordset(p_entries) as x(account_code text,debit numeric,credit numeric,memo text);

  insert into public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
  values(v_admin,'treasury_journal_posted','treasury_journal',v_journal_id::text,btrim(p_memo),
    jsonb_build_object('reference',btrim(p_reference),'source_method',p_source_method,
      'source_reference',nullif(btrim(p_source_reference),''),'debits',v_debits,
      'credits',v_credits,'entry_count',v_count),'success');

  return jsonb_build_object('success',true,'idempotent',false,'journal_id',v_journal_id,
    'reference',btrim(p_reference),'total_debits',v_debits,'total_credits',v_credits,'entry_count',v_count);
end;
$function$;

revoke all on function public.zune_admin_treasury_dashboard() from public, anon;
revoke all on function public.zune_admin_treasury_post_journal(text,text,text,text,jsonb) from public, anon;
grant execute on function public.zune_admin_treasury_dashboard() to authenticated;
grant execute on function public.zune_admin_treasury_post_journal(text,text,text,text,jsonb) to authenticated;
