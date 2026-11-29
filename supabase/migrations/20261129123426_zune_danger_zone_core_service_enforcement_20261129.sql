create or replace function private.zune_system_module_enabled(p_module text)
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce((select is_enabled from private.zune_system_controls where module_key=p_module),false); $$;
revoke all on function private.zune_system_module_enabled(text) from public;
grant execute on function private.zune_system_module_enabled(text) to anon,authenticated;

drop policy if exists zune_danger_accounts_access_guard on public.profiles;
create policy zune_danger_accounts_access_guard on public.profiles as restrictive
for all to anon,authenticated
using(private.zune_system_module_enabled('accounts') or public.zune_is_admin())
with check(private.zune_system_module_enabled('accounts') or public.zune_is_admin());

drop policy if exists zune_danger_marketplace_products_read_guard on public.products;
create policy zune_danger_marketplace_products_read_guard on public.products as restrictive
for select to anon,authenticated
using(private.zune_system_module_enabled('marketplace') or public.zune_is_admin()
or (private.zune_system_module_enabled('seller_dashboard') and (vendor_id=auth.uid() or vendor_id=public.zune_seller_owner_id())));
drop policy if exists zune_danger_seller_products_insert_guard on public.products;
create policy zune_danger_seller_products_insert_guard on public.products as restrictive
for insert to authenticated with check(private.zune_system_module_enabled('seller_dashboard') or public.zune_is_admin());
drop policy if exists zune_danger_seller_products_update_guard on public.products;
create policy zune_danger_seller_products_update_guard on public.products as restrictive
for update to authenticated using(private.zune_system_module_enabled('seller_dashboard') or public.zune_is_admin())
with check(private.zune_system_module_enabled('seller_dashboard') or public.zune_is_admin());
drop policy if exists zune_danger_seller_products_delete_guard on public.products;
create policy zune_danger_seller_products_delete_guard on public.products as restrictive
for delete to authenticated using(private.zune_system_module_enabled('seller_dashboard') or public.zune_is_admin());

drop policy if exists zune_danger_marketplace_stores_read_guard on public.stores;
create policy zune_danger_marketplace_stores_read_guard on public.stores as restrictive
for select to anon,authenticated
using(private.zune_system_module_enabled('marketplace') or public.zune_is_admin()
or (private.zune_system_module_enabled('seller_dashboard') and owner_id=auth.uid()));
drop policy if exists zune_danger_seller_stores_insert_guard on public.stores;
create policy zune_danger_seller_stores_insert_guard on public.stores as restrictive
for insert to authenticated with check(private.zune_system_module_enabled('seller_dashboard') or public.zune_is_admin());
drop policy if exists zune_danger_seller_stores_update_guard on public.stores;
create policy zune_danger_seller_stores_update_guard on public.stores as restrictive
for update to authenticated using(private.zune_system_module_enabled('seller_dashboard') or public.zune_is_admin())
with check(private.zune_system_module_enabled('seller_dashboard') or public.zune_is_admin());
drop policy if exists zune_danger_seller_stores_delete_guard on public.stores;
create policy zune_danger_seller_stores_delete_guard on public.stores as restrictive
for delete to authenticated using(private.zune_system_module_enabled('seller_dashboard') or public.zune_is_admin());

drop policy if exists zune_danger_delivery_order_access_guard on public.order_deliveries;
create policy zune_danger_delivery_order_access_guard on public.order_deliveries as restrictive
for all to authenticated using(private.zune_system_module_enabled('delivery') or public.zune_is_admin())
with check(private.zune_system_module_enabled('delivery') or public.zune_is_admin());
drop policy if exists zune_danger_delivery_driver_profiles_guard on public.delivery_driver_profiles;
create policy zune_danger_delivery_driver_profiles_guard on public.delivery_driver_profiles as restrictive
for all to authenticated using(private.zune_system_module_enabled('delivery') or public.zune_is_admin())
with check(private.zune_system_module_enabled('delivery') or public.zune_is_admin());
drop policy if exists zune_danger_delivery_driver_applications_guard on public.delivery_driver_applications;
create policy zune_danger_delivery_driver_applications_guard on public.delivery_driver_applications as restrictive
for all to authenticated using(private.zune_system_module_enabled('delivery') or public.zune_is_admin())
with check(private.zune_system_module_enabled('delivery') or public.zune_is_admin());
drop policy if exists zune_danger_delivery_driver_documents_guard on public.delivery_driver_documents;
create policy zune_danger_delivery_driver_documents_guard on public.delivery_driver_documents as restrictive
for all to authenticated using(private.zune_system_module_enabled('delivery') or public.zune_is_admin())
with check(private.zune_system_module_enabled('delivery') or public.zune_is_admin());
drop policy if exists zune_danger_delivery_events_guard on public.zune_delivery_events;
create policy zune_danger_delivery_events_guard on public.zune_delivery_events as restrictive
for all to authenticated using(private.zune_system_module_enabled('delivery') or public.zune_is_admin())
with check(private.zune_system_module_enabled('delivery') or public.zune_is_admin());
drop policy if exists zune_danger_driver_payment_records_guard on public.zune_driver_payment_records;
create policy zune_danger_driver_payment_records_guard on public.zune_driver_payment_records as restrictive
for all to authenticated using(private.zune_system_module_enabled('delivery') or public.zune_is_admin())
with check(private.zune_system_module_enabled('delivery') or public.zune_is_admin());

drop policy if exists zune_danger_seller_locations_guard on public.seller_locations;
create policy zune_danger_seller_locations_guard on public.seller_locations as restrictive
for all to authenticated using(private.zune_system_module_enabled('seller_dashboard') or public.zune_is_admin())
with check(private.zune_system_module_enabled('seller_dashboard') or public.zune_is_admin());
drop policy if exists zune_danger_seller_business_goals_guard on public.seller_business_goals;
create policy zune_danger_seller_business_goals_guard on public.seller_business_goals as restrictive
for all to authenticated using(private.zune_system_module_enabled('seller_dashboard') or public.zune_is_admin())
with check(private.zune_system_module_enabled('seller_dashboard') or public.zune_is_admin());
drop policy if exists zune_danger_seller_promotions_guard on public.seller_promotions;
create policy zune_danger_seller_promotions_guard on public.seller_promotions as restrictive
for all to authenticated using(private.zune_system_module_enabled('seller_dashboard') or public.zune_is_admin())
with check(private.zune_system_module_enabled('seller_dashboard') or public.zune_is_admin());

do $danger_guards$
declare r record; v_definition text; v_guard text; v_pos integer;
begin
 for r in
  select p.oid,n.nspname,p.proname from pg_proc p
  join pg_namespace n on n.oid=p.pronamespace join pg_language l on l.oid=p.prolang
  where n.nspname in ('public','private') and l.lanname='plpgsql' and p.prosecdef
  and ((n.nspname='public' and (p.proname like 'zune_delivery_%' or p.proname like 'zune_driver_%' or p.proname like 'zune_seller_%'))
    or (n.nspname='private' and p.proname='zune_seller_place_ad_bid_impl'))
 loop
  v_definition:=pg_get_functiondef(r.oid);
  if position('private.zune_system_module_enabled' in v_definition)=0 then
   if r.proname like 'zune_delivery_%' or r.proname like 'zune_driver_%' then
    v_guard:=E'\n IF NOT private.zune_system_module_enabled(''delivery'') AND NOT public.zune_is_admin() THEN RAISE EXCEPTION ''DELIVERY_SYSTEM_CLOSED''; END IF;\n';
   else
    v_guard:=E'\n IF NOT private.zune_system_module_enabled(''seller_dashboard'') AND NOT public.zune_is_admin() THEN RAISE EXCEPTION ''SELLER_DASHBOARD_CLOSED''; END IF;\n';
   end if;
   v_pos:=strpos(upper(v_definition),E'\nBEGIN');
   if v_pos=0 then v_pos:=strpos(upper(v_definition),'BEGIN')-1; end if;
   if v_pos<0 then raise exception 'Missing BEGIN in %.%',r.nspname,r.proname; end if;
   v_definition:=substr(v_definition,1,v_pos+5)||v_guard||substr(v_definition,v_pos+6);
   execute v_definition;
  end if;
 end loop;
end;
$danger_guards$;

do $danger_sql_guards$
declare r record; v_definition text; v_guard text; v_pos integer;
begin
 for r in
  select p.oid,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  join pg_language l on l.oid=p.prolang
  where n.nspname='public' and l.lanname='sql' and p.prosecdef
   and (p.proname like 'zune_delivery_%' or p.proname like 'zune_driver_%' or p.proname like 'zune_seller_%')
   and p.proname<>'zune_seller_owner_id'
 loop
  v_definition:=pg_get_functiondef(r.oid);
  if position('private.zune_system_module_enabled' in v_definition)=0 then
   if r.proname like 'zune_delivery_%' or r.proname like 'zune_driver_%' then
    v_guard:=' (private.zune_system_module_enabled(''delivery'') OR public.zune_is_admin()) AND ';
   else
    v_guard:=' (private.zune_system_module_enabled(''seller_dashboard'') OR public.zune_is_admin()) AND ';
   end if;
   v_pos:=strpos(upper(v_definition),'WHERE');
   if v_pos>0 then v_definition:=substr(v_definition,1,v_pos+4)||v_guard||substr(v_definition,v_pos+5); execute v_definition; end if;
  end if;
 end loop;
end;
$danger_sql_guards$;

create or replace function public.zune_seller_owner_id()
returns uuid language sql stable security definer set search_path='public','private'
as $$
select case when not private.zune_system_module_enabled('seller_dashboard') and not public.zune_is_admin()
 then null::uuid else coalesce((
  select i.owner_id from private.seller_portal_identities i
  join public.stores s on s.id=i.store_id and s.owner_id=i.owner_id and s.is_active=true
  join public.profiles p on p.id=i.owner_id
  where i.auth_user_id=auth.uid() and p.role='vendor'
    and coalesce(p.account_status,'active')='active' and p.removed_at is null limit 1
 ),auth.uid()) end;
$$;

do $checkout_guard$
declare v_oid oid; v_definition text; v_pos integer;
begin
 select p.oid into v_oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname='zune_quote_checkout' limit 1;
 if v_oid is not null then
  v_definition:=pg_get_functiondef(v_oid);
  if position('private.zune_system_module_enabled' in v_definition)=0 then
   v_pos:=strpos(upper(v_definition),E'\nBEGIN');
   if v_pos=0 then v_pos:=strpos(upper(v_definition),'BEGIN')-1; end if;
   if v_pos<0 then raise exception 'Missing BEGIN in zune_quote_checkout'; end if;
   v_definition:=substr(v_definition,1,v_pos+5)||
    E'\n IF NOT private.zune_system_module_enabled(''marketplace'') AND NOT public.zune_is_admin() THEN RAISE EXCEPTION ''MARKETPLACE_CLOSED''; END IF;\n'||
    substr(v_definition,v_pos+6);
   execute v_definition;
  end if;
 end if;
end;
$checkout_guard$;
