-- ZUNE Admin Payments: additive finance foundation
-- Safe-by-default: creates a parallel canonical journal; does not rewrite or delete legacy ledgers.
begin;

create table if not exists public.zune_finance_accounts (
  id uuid primary key default gen_random_uuid(),
  account_code text not null unique,
  account_name text not null,
  account_type text not null check (account_type in ('asset','liability','equity','revenue','expense')),
  normal_balance text not null check (normal_balance in ('debit','credit')),
  currency text not null default 'TZS' check (currency = 'TZS'),
  is_system boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.zune_finance_journals (
  id uuid primary key default gen_random_uuid(),
  journal_number bigint generated always as identity unique,
  reference_type text not null,
  reference_id text not null,
  description text not null,
  currency text not null default 'TZS' check (currency = 'TZS'),
  idempotency_key text not null unique,
  status text not null default 'posted' check (status in ('posted','reversed')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  reversed_by uuid references auth.users(id),
  reversed_at timestamptz,
  reversal_of uuid references public.zune_finance_journals(id),
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists public.zune_finance_journal_lines (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references public.zune_finance_journals(id),
  account_id uuid not null references public.zune_finance_accounts(id),
  debit numeric(18,2) not null default 0 check (debit >= 0),
  credit numeric(18,2) not null default 0 check (credit >= 0),
  currency text not null default 'TZS' check (currency = 'TZS'),
  line_description text,
  created_at timestamptz not null default now(),
  constraint zune_finance_line_one_side check (
    (debit > 0 and credit = 0) or (credit > 0 and debit = 0)
  )
);

create index if not exists zune_finance_journals_created_idx
  on public.zune_finance_journals(created_at desc);
create index if not exists zune_finance_journals_reference_idx
  on public.zune_finance_journals(reference_type, reference_id);
create index if not exists zune_finance_lines_journal_idx
  on public.zune_finance_journal_lines(journal_id);
create index if not exists zune_finance_lines_account_idx
  on public.zune_finance_journal_lines(account_id, created_at desc);

insert into public.zune_finance_accounts
  (account_code, account_name, account_type, normal_balance)
values
  ('ASSET_PROVIDER_CLEARING','Provider Clearing','asset','debit'),
  ('ASSET_BANK_CASH','Bank / Cash','asset','debit'),
  ('ASSET_COD_RECEIVABLE','Cash on Delivery Receivable','asset','debit'),
  ('ASSET_REFUND_RECEIVABLE','Refund Recovery Receivable','asset','debit'),
  ('LIAB_CUSTOMER_FUNDS','Customer Funds Held','liability','credit'),
  ('LIAB_SELLER_PAYABLE','Seller Payable','liability','credit'),
  ('LIAB_DRIVER_PAYABLE','Driver Payable','liability','credit'),
  ('LIAB_REFUND_PAYABLE','Refund Payable','liability','credit'),
  ('REV_ZUNE_COMMISSION','ZUNE Commission Revenue','revenue','credit'),
  ('REV_DELIVERY_COMMISSION','ZUNE Delivery Commission Revenue','revenue','credit'),
  ('EXP_PAYMENT_PROCESSING','Payment Processing Fees','expense','debit'),
  ('EXP_REFUND_LOSS','Refund / Chargeback Loss','expense','debit')
on conflict (account_code) do nothing;

create or replace function public.zune_finance_block_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'Financial journal history is immutable; post a compensating reversal instead'
    using errcode = '55000';
end;
$$;

drop trigger if exists zune_finance_lines_immutable on public.zune_finance_journal_lines;
create trigger zune_finance_lines_immutable
before update or delete on public.zune_finance_journal_lines
for each row execute function public.zune_finance_block_mutation();

drop trigger if exists zune_finance_journals_immutable on public.zune_finance_journals;
create trigger zune_finance_journals_immutable
before update or delete on public.zune_finance_journals
for each row execute function public.zune_finance_block_mutation();

revoke all on function public.zune_finance_block_mutation() from public, anon, authenticated;

alter table public.zune_finance_accounts enable row level security;
alter table public.zune_finance_journals enable row level security;
alter table public.zune_finance_journal_lines enable row level security;

drop policy if exists zune_finance_accounts_admin_read on public.zune_finance_accounts;
create policy zune_finance_accounts_admin_read on public.zune_finance_accounts
for select to authenticated
using ((select public.zune_current_session_valid()) and (select public.zune_is_admin()));

drop policy if exists zune_finance_journals_admin_read on public.zune_finance_journals;
create policy zune_finance_journals_admin_read on public.zune_finance_journals
for select to authenticated
using (public.zune_current_session_valid() and public.zune_is_admin());

drop policy if exists zune_finance_lines_admin_read on public.zune_finance_journal_lines;
create policy zune_finance_lines_admin_read on public.zune_finance_journal_lines
for select to authenticated
using (public.zune_current_session_valid() and public.zune_is_admin());

create or replace function public.zune_admin_post_finance_journal(
  p_reference_type text,
  p_reference_id text,
  p_description text,
  p_idempotency_key text,
  p_lines jsonb,
  p_metadata jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_count integer;
  v_journal_id uuid;
  v_existing uuid;
  v_debits numeric(18,2);
  v_credits numeric(18,2);
  v_line_count integer;
  v_item jsonb;
  v_account_id uuid;
  v_debit numeric(18,2);
  v_credit numeric(18,2);
begin
  if auth.uid() is null
     or not public.zune_current_session_valid()
     or not public.zune_is_admin() then
    raise exception 'Active Admin Mkuu session required' using errcode = '42501';
  end if;

  select count(*) into v_admin_count
  from public.profiles where role::text = 'admin';
  if v_admin_count <> 1 then
    raise exception 'Single Admin Mkuu invariant is not satisfied' using errcode = '42501';
  end if;

  if nullif(btrim(p_reference_type),'') is null
     or nullif(btrim(p_reference_id),'') is null
     or nullif(btrim(p_description),'') is null
     or nullif(btrim(p_idempotency_key),'') is null
     or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Required journal fields and a JSON lines array are required'
      using errcode = '22023';
  end if;

  select count(*), coalesce(sum((x->>'debit')::numeric),0),
         coalesce(sum((x->>'credit')::numeric),0)
    into v_line_count,v_debits,v_credits
  from jsonb_array_elements(p_lines) x;

  if v_line_count < 2 or v_debits <= 0 or v_debits <> v_credits then
    raise exception 'Journal must contain at least two lines with equal positive debits and credits'
      using errcode = '22023';
  end if;

  insert into public.zune_finance_journals
    (reference_type,reference_id,description,idempotency_key,created_by,metadata)
  values
    (btrim(p_reference_type),btrim(p_reference_id),btrim(p_description),
     btrim(p_idempotency_key),auth.uid(),coalesce(p_metadata,'{}'::jsonb))
  on conflict (idempotency_key) do nothing
  returning id into v_journal_id;

  if v_journal_id is null then
    select id into v_existing from public.zune_finance_journals
    where idempotency_key = btrim(p_idempotency_key);
    return jsonb_build_object('ok',true,'duplicate',true,'journal_id',v_existing);
  end if;

  for v_item in select value from jsonb_array_elements(p_lines)
  loop
    if nullif(v_item->>'account_code','') is null then
      raise exception 'Every journal line requires account_code' using errcode = '22023';
    end if;

    v_debit := coalesce((v_item->>'debit')::numeric,0);
    v_credit := coalesce((v_item->>'credit')::numeric,0);

    if v_debit < 0 or v_credit < 0
       or not ((v_debit > 0 and v_credit = 0) or (v_credit > 0 and v_debit = 0)) then
      raise exception 'Each journal line must contain one positive debit or credit'
        using errcode = '22023';
    end if;

    select id into v_account_id
    from public.zune_finance_accounts
    where account_code = v_item->>'account_code' and is_active = true;

    if v_account_id is null then
      raise exception 'Unknown or inactive finance account: %',v_item->>'account_code'
        using errcode = '22023';
    end if;

    insert into public.zune_finance_journal_lines
      (journal_id,account_id,debit,credit,line_description)
    values
      (v_journal_id,v_account_id,v_debit,v_credit,nullif(v_item->>'description',''));
  end loop;

  return jsonb_build_object(
    'ok',true,'duplicate',false,'journal_id',v_journal_id,
    'debit_total',v_debits,'credit_total',v_credits,'currency','TZS'
  );
end;
$$;

revoke all on public.zune_finance_accounts from anon, authenticated;
revoke all on public.zune_finance_journals from anon, authenticated;
revoke all on public.zune_finance_journal_lines from anon, authenticated;
grant select on public.zune_finance_accounts, public.zune_finance_journals,
  public.zune_finance_journal_lines to authenticated;

revoke all on function public.zune_admin_post_finance_journal(text,text,text,text,jsonb,jsonb) from public, anon;
grant execute on function public.zune_admin_post_finance_journal(text,text,text,text,jsonb,jsonb) to authenticated;