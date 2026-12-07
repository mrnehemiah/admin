-- ZUNE Finance integration: dual-post new Admin Treasury journals into canonical finance ledger.
begin;

insert into public.zune_finance_accounts(account_code,account_name,account_type,normal_balance)
values
 ('EQ_ZUNE_CAPITAL','ZUNE Capital / Opening Balance','equity','credit'),
 ('EXP_ZUNE_OPERATIONS','ZUNE Operating Expenses','expense','debit')
on conflict(account_code) do nothing;

create or replace function public.zune_admin_treasury_post_journal_connected(
 p_reference text,p_source_method text,p_source_reference text,p_memo text,p_entries jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
 v_legacy_result jsonb;
 v_journal_id uuid;
 v_journal private.zune_treasury_journals%rowtype;
 v_lines jsonb;
 v_finance_result jsonb;
begin
 if auth.uid() is null or not public.zune_is_admin()
    or not public.zune_current_session_valid() then
   raise exception 'Active Admin Mkuu session required' using errcode='42501';
 end if;

 -- Existing Treasury posting remains the source of truth for its own accounts.
 v_legacy_result := public.zune_admin_treasury_post_journal(
   p_reference,p_source_method,p_source_reference,p_memo,p_entries
 );

 select * into v_journal
 from private.zune_treasury_journals
 where reference=btrim(p_reference);

 if v_journal.id is null then
   raise exception 'Treasury journal was not found after posting';
 end if;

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
   'debit',e.debit,
   'credit',e.credit,
   'description',coalesce(e.memo,v_journal.memo)
 ) order by e.created_at,e.id),'[]'::jsonb)
 into v_lines
 from private.zune_treasury_entries e
 where e.journal_id=v_journal.id;

 if jsonb_array_length(v_lines)<2 then
   raise exception 'Treasury journal has no complete entry set';
 end if;

 v_finance_result := public.zune_admin_post_finance_journal(
   'treasury_journal',
   v_journal.id::text,
   v_journal.memo,
   'treasury:'||v_journal.id::text,
   v_lines,
   jsonb_build_object(
     'treasury_journal_id',v_journal.id,
     'treasury_reference',v_journal.reference,
     'source_method',v_journal.source_method,
     'source_reference',v_journal.source_reference
   )
 );

 return jsonb_build_object(
   'success',true,
   'treasury',v_legacy_result,
   'finance',v_finance_result,
   'reference',v_journal.reference
 );
end;
$$;

create or replace function public.zune_admin_finance_ledger_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_result jsonb;
begin
 if auth.uid() is null or not public.zune_is_admin()
    or not public.zune_current_session_valid() then
   raise exception 'Active Admin Mkuu session required' using errcode='42501';
 end if;
 if (select count(*) from public.profiles
     where role::text='admin' and coalesce(account_status::text,'active')='active'
       and removed_at is null) <> 1 then
   raise exception 'Single Admin Mkuu invariant is not satisfied';
 end if;

 with balances as (
   select a.account_code,a.account_name,a.account_type,a.normal_balance,a.is_active,
     coalesce(sum(l.debit-l.credit),0) *
       case when a.normal_balance='debit' then 1 else -1 end as balance
   from public.zune_finance_accounts a
   left join public.zune_finance_journal_lines l on l.account_id=a.id
   group by a.id
 )
 select jsonb_build_object(
   'currency','TZS',
   'account_count',(select count(*) from public.zune_finance_accounts where is_active),
   'journal_count',(select count(*) from public.zune_finance_journals),
   'total_debits',(select coalesce(sum(debit),0) from public.zune_finance_journal_lines),
   'total_credits',(select coalesce(sum(credit),0) from public.zune_finance_journal_lines),
   'balanced',(select coalesce(sum(debit),0)=coalesce(sum(credit),0) from public.zune_finance_journal_lines),
   'unmirrored_treasury_journals',(
     select count(*) from private.zune_treasury_journals t
     where not exists (
       select 1 from public.zune_finance_journals f
       where f.metadata->>'treasury_journal_id'=t.id::text
     )
   ),
   'accounts',(select coalesce(jsonb_agg(jsonb_build_object(
      'account_code',account_code,'account_name',account_name,'account_type',account_type,
      'balance',balance,'is_active',is_active
    ) order by account_code),'[]'::jsonb) from balances)
 ) into v_result;
 return v_result;
end;
$$;

revoke all on function public.zune_admin_treasury_post_journal_connected(text,text,text,text,jsonb) from public,anon;
grant execute on function public.zune_admin_treasury_post_journal_connected(text,text,text,text,jsonb) to authenticated;
revoke all on function public.zune_admin_finance_ledger_dashboard() from public,anon;
grant execute on function public.zune_admin_finance_ledger_dashboard() to authenticated;

commit;