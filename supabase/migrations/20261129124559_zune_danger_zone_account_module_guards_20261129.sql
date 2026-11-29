drop policy if exists zune_danger_account_deletion_requests_guard on public.account_deletion_requests;
create policy zune_danger_account_deletion_requests_guard on public.account_deletion_requests as restrictive
for all to authenticated using(zune_access.system_module_enabled('accounts') or zune_access.is_current_admin())
with check(zune_access.system_module_enabled('accounts') or zune_access.is_current_admin());

drop policy if exists zune_danger_privacy_preferences_guard on public.privacy_preferences;
create policy zune_danger_privacy_preferences_guard on public.privacy_preferences as restrictive
for all to authenticated using(zune_access.system_module_enabled('accounts') or zune_access.is_current_admin())
with check(zune_access.system_module_enabled('accounts') or zune_access.is_current_admin());

drop policy if exists zune_danger_delivery_addresses_guard on public.delivery_addresses;
create policy zune_danger_delivery_addresses_guard on public.delivery_addresses as restrictive
for all to authenticated using(zune_access.system_module_enabled('accounts') or zune_access.is_current_admin())
with check(zune_access.system_module_enabled('accounts') or zune_access.is_current_admin());

drop policy if exists zune_danger_wallet_payout_accounts_guard on public.wallet_payout_accounts;
create policy zune_danger_wallet_payout_accounts_guard on public.wallet_payout_accounts as restrictive
for all to authenticated using(zune_access.system_module_enabled('accounts') or zune_access.is_current_admin())
with check(zune_access.system_module_enabled('accounts') or zune_access.is_current_admin());

drop policy if exists zune_danger_reward_accounts_guard on public.zune_reward_accounts;
create policy zune_danger_reward_accounts_guard on public.zune_reward_accounts as restrictive
for all to authenticated using(zune_access.system_module_enabled('accounts') or zune_access.is_current_admin())
with check(zune_access.system_module_enabled('accounts') or zune_access.is_current_admin());

do $account_guards$
declare r record; v_definition text; v_guard text; v_pos integer;
begin
 for r in
  select p.oid,p.proname,l.lanname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  join pg_language l on l.oid=p.prolang
  where n.nspname='public' and p.prosecdef
   and p.proname in ('delete_my_account','zune_get_my_security_activity','wallet_add_payout_account',
     'wallet_set_default_payout_account','wallet_list_payout_accounts')
 loop
  v_definition:=pg_get_functiondef(r.oid);
  if position('zune_access.system_module_enabled' in v_definition)=0 then
   if r.lanname='plpgsql' then
    v_pos:=strpos(upper(v_definition),E'\nBEGIN');
    if v_pos=0 then v_pos:=strpos(upper(v_definition),'BEGIN')-1; end if;
    if v_pos<0 then raise exception 'Missing BEGIN in %',r.proname; end if;
    v_guard:=E'\n IF NOT zune_access.system_module_enabled(''accounts'') AND NOT zune_access.is_current_admin() THEN RAISE EXCEPTION ''USER_ACCOUNTS_CLOSED''; END IF;\n';
    v_definition:=substr(v_definition,1,v_pos+5)||v_guard||substr(v_definition,v_pos+6);
   else
    v_pos:=strpos(upper(v_definition),'WHERE');
    if v_pos=0 then raise exception 'Missing WHERE in %',r.proname; end if;
    v_guard:=' (zune_access.system_module_enabled(''accounts'') OR zune_access.is_current_admin()) AND ';
    v_definition:=substr(v_definition,1,v_pos+4)||v_guard||substr(v_definition,v_pos+5);
   end if;
   execute v_definition;
  end if;
 end loop;
end;
$account_guards$;
