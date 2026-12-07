-- ZUNE Master Treasury posting integrity hardening.
-- Serialize journal writes, enforce cent precision and cap journal entry count.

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

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('zune_master_treasury_ledger',0)
  );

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
  if p_entries is null or jsonb_typeof(p_entries) <> 'array' then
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
      or round(x.debit,2) <> x.debit or round(x.credit,2) <> x.credit
      or not ((x.debit > 0 and x.credit = 0) or (x.credit > 0 and x.debit = 0)))
  into v_count,v_unique_count,v_debits,v_credits,v_invalid
  from jsonb_to_recordset(p_entries) as x(account_code text,debit numeric,credit numeric,memo text);

  if v_count < 2 or v_count > 100 or v_count <> v_unique_count then
    raise exception 'Journal must contain 2-100 unique account entries';
  end if;
  if v_invalid > 0 then
    raise exception 'Each entry must contain a valid account and exactly one positive debit or credit with at most 2 decimals';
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

revoke all on function public.zune_admin_treasury_post_journal(text,text,text,text,jsonb) from public, anon;
grant execute on function public.zune_admin_treasury_post_journal(text,text,text,text,jsonb) to authenticated;
