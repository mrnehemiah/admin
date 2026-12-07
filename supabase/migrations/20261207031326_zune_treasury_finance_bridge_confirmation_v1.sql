-- Connect the unified Finance bridge to the explicitly confirmed Treasury posting endpoint.
-- One DB transaction writes the Treasury journal and its matching Finance journal.
create or replace function public.zune_admin_treasury_post_journal_connected(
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

 v_legacy_result := public.zune_admin_treasury_post_journal(
   p_reference,p_source_method,p_source_reference,p_memo,p_entries,
   p_admin_confirmed,p_confirmation_note
 );

 v_journal_id := (v_legacy_result->>'journal_id')::uuid;
 if v_journal_id is null then
   raise exception 'Treasury journal was not found after posting';
 end if;

 select * into v_journal
 from private.zune_treasury_journals
 where id=v_journal_id;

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
     'source_reference',v_journal.source_reference,
     'admin_confirmed',true,
     'confirmation_note',p_confirmation_note
   )
 );

 return jsonb_build_object(
   'success',true,
   'treasury',v_legacy_result,
   'finance',v_finance_result,
   'reference',v_journal.reference,
   'admin_confirmed',true,
   'external_payment_executed',false
 );
end;
$$;

revoke all on function public.zune_admin_treasury_post_journal_connected(text,text,text,text,jsonb)
 from public,anon,authenticated;
revoke all on function public.zune_admin_treasury_post_journal_connected(text,text,text,text,jsonb,boolean,text)
 from public,anon;
grant execute on function public.zune_admin_treasury_post_journal_connected(text,text,text,text,jsonb,boolean,text)
 to authenticated;
