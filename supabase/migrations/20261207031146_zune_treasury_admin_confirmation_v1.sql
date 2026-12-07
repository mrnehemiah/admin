-- ZUNE Treasury: require explicit single-admin confirmation before journal posting.
-- Transaction limits and dual approval remain intentionally unconfigured.
create or replace function public.zune_admin_treasury_post_journal(
  p_reference text,
  p_source_method text,
  p_source_reference text,
  p_memo text,
  p_entries jsonb,
  p_admin_confirmed boolean,
  p_confirmation_note text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin uuid := auth.uid();
  v_existing private.zune_treasury_journals%rowtype;
  v_payload jsonb;
  v_result jsonb;
  v_journal_id uuid;
  v_note text := btrim(coalesce(p_confirmation_note,''));
begin
  if v_admin is null or not public.zune_is_admin()
     or not public.zune_current_session_valid() then
    raise exception 'Admin Mkuu access required' using errcode='42501';
  end if;

  if p_admin_confirmed is distinct from true then
    raise exception 'Explicit Admin confirmation is required' using errcode='42501';
  end if;
  if length(v_note) < 8 or length(v_note) > 1000 then
    raise exception 'Admin confirmation note must contain 8-1000 characters';
  end if;

  v_payload := jsonb_build_object(
    'source_method',p_source_method,
    'source_reference',nullif(btrim(p_source_reference),''),
    'memo',btrim(coalesce(p_memo,'')),
    'entries',p_entries
  );

  select * into v_existing
  from private.zune_treasury_journals
  where reference=btrim(coalesce(p_reference,''));

  if found then
    if (v_existing.request_payload - 'admin_confirmation') is distinct from v_payload then
      raise exception 'Treasury reference already exists with different journal data';
    end if;
    return jsonb_build_object(
      'success',true,
      'idempotent',true,
      'journal_id',v_existing.id,
      'reference',v_existing.reference,
      'admin_confirmed',true,
      'confirmation_note',v_existing.request_payload #>> '{admin_confirmation,confirmation_note}'
    );
  end if;

  -- Existing posting routine retains all double-entry, account, session,
  -- single-Admin, duplicate-reference and non-negative cash/clearing checks.
  v_result := public.zune_admin_treasury_post_journal(
    p_reference,p_source_method,p_source_reference,p_memo,p_entries
  );
  v_journal_id := (v_result->>'journal_id')::uuid;

  update private.zune_treasury_journals
  set request_payload = request_payload || jsonb_build_object(
    'admin_confirmation',jsonb_build_object(
      'confirmed_by',v_admin,
      'confirmed_at',clock_timestamp(),
      'confirmation_note',v_note
    )
  )
  where id=v_journal_id;

  insert into public.admin_activity_logs(
    actor_id,action,target_type,target_id,reason,details,result
  )
  values(
    v_admin,
    'treasury_admin_confirmation_recorded',
    'treasury_journal',
    v_journal_id::text,
    v_note,
    jsonb_build_object(
      'reference',p_reference,
      'source_method',p_source_method,
      'confirmation_type','single_admin_confirmation',
      'ledger_only',true,
      'external_payment_executed',false
    ),
    'success'
  );

  return v_result || jsonb_build_object(
    'admin_confirmed',true,
    'confirmation_note',v_note
  );
end;
$function$;

revoke execute on function public.zune_admin_treasury_post_journal(text,text,text,text,jsonb)
  from public, anon, authenticated;
revoke execute on function public.zune_admin_treasury_post_journal(text,text,text,text,jsonb,boolean,text)
  from public, anon;
grant execute on function public.zune_admin_treasury_post_journal(text,text,text,text,jsonb,boolean,text)
  to authenticated;

create or replace function public.zune_admin_treasury_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = ''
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
      j.created_by,
      (j.request_payload ? 'admin_confirmation') as admin_confirmed,
      j.request_payload #>> '{admin_confirmation,confirmation_note}' as confirmation_note,
      j.request_payload #>> '{admin_confirmation,confirmed_at}' as confirmed_at,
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
    'recent_journals',(select coalesce(jsonb_agg(to_jsonb(recent) order by created_at desc),'[]'::jsonb) from recent),
    'transaction_limits_status','NOT_CONFIGURED',
    'dual_approval_status','NOT_CONFIGURED',
    'external_payout_enabled',false
  ) into v_result;

  return v_result;
end;
$function$;

revoke execute on function public.zune_admin_treasury_dashboard() from public, anon;
grant execute on function public.zune_admin_treasury_dashboard() to authenticated;
