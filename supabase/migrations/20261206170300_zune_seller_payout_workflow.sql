-- ZUNE seller payout workflow. Additive and audit-first; historical rows are preserved.
alter table public.zune_seller_earnings_ledger drop constraint if exists zune_seller_earnings_ledger_status_check;
alter table public.zune_seller_earnings_ledger add constraint zune_seller_earnings_ledger_status_check
  check (status = any (array['available','reserved','paid','reversed']::text[]));

create table if not exists public.zune_seller_payout_requests (
 id uuid primary key default gen_random_uuid(),
 seller_id uuid not null references public.profiles(id) on delete restrict,
 payout_method_id uuid not null references public.zune_seller_payout_methods(id) on delete restrict,
 payout_method_code text not null, payout_account_name text not null, payout_account_reference text not null,
 amount numeric(14,2) not null check(amount>0), currency text not null default 'TZS' check(currency='TZS'),
 status text not null default 'pending' check(status=any(array['pending','under_review','approved','paid','rejected']::text[])),
 idempotency_key text not null, payout_reference text, admin_reason text,
 requested_at timestamptz not null default now(), reviewed_by uuid references public.profiles(id) on delete restrict,
 reviewed_at timestamptz, paid_at timestamptz, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint zune_seller_payout_requests_idempotency_key_key unique(seller_id,idempotency_key),
 constraint zune_seller_payout_requests_reference_min check(payout_reference is null or length(btrim(payout_reference))>=5)
);
create unique index if not exists zune_seller_payout_requests_reference_uidx on public.zune_seller_payout_requests(payout_reference) where payout_reference is not null;
create table if not exists public.zune_seller_payout_request_items (
 id uuid primary key default gen_random_uuid(),
 payout_request_id uuid not null references public.zune_seller_payout_requests(id) on delete restrict,
 earnings_ledger_id uuid not null references public.zune_seller_earnings_ledger(id) on delete restrict,
 released_at timestamptz, created_at timestamptz not null default now()
);
create unique index if not exists zune_seller_payout_request_items_active_ledger_uidx on public.zune_seller_payout_request_items(earnings_ledger_id) where released_at is null;
create index if not exists zune_seller_payout_requests_seller_created_idx on public.zune_seller_payout_requests(seller_id,created_at desc);
create index if not exists zune_seller_payout_requests_status_created_idx on public.zune_seller_payout_requests(status,created_at desc);
create index if not exists zune_seller_payout_request_items_request_idx on public.zune_seller_payout_request_items(payout_request_id);

alter table public.zune_seller_payout_requests enable row level security;
alter table public.zune_seller_payout_request_items enable row level security;
revoke all on public.zune_seller_payout_requests,public.zune_seller_payout_request_items from public,anon;
grant select on public.zune_seller_payout_requests,public.zune_seller_payout_request_items to authenticated;
drop policy if exists zune_seller_payout_requests_read_owner_or_admin on public.zune_seller_payout_requests;
create policy zune_seller_payout_requests_read_owner_or_admin on public.zune_seller_payout_requests for select to authenticated
using (((seller_id=(select public.zune_seller_owner_id())) and (select public.zune_current_session_valid())) or ((select public.zune_is_admin()) and (select public.zune_current_session_valid())));
drop policy if exists zune_seller_payout_request_items_read_owner_or_admin on public.zune_seller_payout_request_items;
create policy zune_seller_payout_request_items_read_owner_or_admin on public.zune_seller_payout_request_items for select to authenticated
using (exists(select 1 from public.zune_seller_payout_requests r where r.id=payout_request_id and
 ((r.seller_id=(select public.zune_seller_owner_id()) and (select public.zune_current_session_valid())) or ((select public.zune_is_admin()) and (select public.zune_current_session_valid())))));

-- Sellers may edit account coordinates but may not self-verify a payout destination.
create or replace function private.zune_guard_seller_payout_method_verification()
returns trigger language plpgsql security invoker set search_path=''
as $function$
declare v_seller_owner uuid := public.zune_seller_owner_id();
begin
 if v_seller_owner is not null then
  if tg_op='INSERT' and new.seller_id=v_seller_owner then
   if new.verification_status not in ('unverified','pending') or new.verified_at is not null then
    raise exception 'Seller payout destinations must be verified by Admin' using errcode='42501';
   end if;
  elsif tg_op='UPDATE' and old.seller_id=v_seller_owner then
   if new.seller_id is distinct from old.seller_id or new.verification_status is distinct from old.verification_status or new.verified_at is distinct from old.verified_at then
    raise exception 'Seller cannot change payout ownership or verification status' using errcode='42501';
   end if;
   if old.verification_status='verified'
      and (new.network_code is distinct from old.network_code
        or new.account_name is distinct from old.account_name
        or new.phone_number is distinct from old.phone_number) then
    raise exception 'Verified payout details cannot be edited; submit a new payout destination for Admin verification' using errcode='42501';
   end if;
  end if;
 end if;
 return new;
end;
$function$;
drop trigger if exists zune_guard_seller_payout_method_verification on public.zune_seller_payout_methods;
create trigger zune_guard_seller_payout_method_verification before insert or update on public.zune_seller_payout_methods
for each row execute function private.zune_guard_seller_payout_method_verification();

create or replace function private.zune_seller_request_payout(p_payout_method_id uuid,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
 v_auth_user uuid:=(select auth.uid()); v_seller uuid; v_profile public.profiles%rowtype;
 v_method public.zune_seller_payout_methods%rowtype; v_existing public.zune_seller_payout_requests%rowtype;
 v_request_id uuid; v_amount numeric(14,2); v_count integer; v_items integer;
begin
 if v_auth_user is null or not public.zune_current_session_valid() then raise exception 'Active seller session required' using errcode='42501'; end if;
 v_seller:=public.zune_seller_owner_id();
 if v_seller is null then raise exception 'Verified seller portal identity required' using errcode='42501'; end if;
 select * into v_profile from public.profiles where id=v_seller for update;
 if not found or v_profile.role::text<>'vendor' or coalesce(v_profile.account_status,'active')<>'active' or v_profile.removed_at is not null then
  raise exception 'Active seller account required' using errcode='42501';
 end if;
 if p_payout_method_id is null or length(btrim(coalesce(p_idempotency_key,'')))<16 or length(btrim(p_idempotency_key))>128 then
  raise exception 'Verified payout method and a 16-128 character idempotency key are required' using errcode='22023';
 end if;
 select * into v_existing from public.zune_seller_payout_requests where seller_id=v_seller and idempotency_key=btrim(p_idempotency_key);
 if found then return jsonb_build_object('success',true,'request_id',v_existing.id,'amount',v_existing.amount,'currency',v_existing.currency,'status',v_existing.status,'idempotent_replay',true); end if;
 select * into v_method from public.zune_seller_payout_methods where id=p_payout_method_id and seller_id=v_seller and verification_status='verified' for update;
 if not found then raise exception 'Payout destination must be verified by Admin before requesting payout' using errcode='42501'; end if;
 perform e.id from public.zune_seller_earnings_ledger e
 where e.seller_id=v_seller and e.currency='TZS' and e.status='available'
 and not exists(select 1 from public.zune_seller_payout_request_items i where i.earnings_ledger_id=e.id and i.released_at is null)
 order by e.created_at,e.id for update;
 select coalesce(sum(e.net_amount),0),count(*)::integer into v_amount,v_count
 from public.zune_seller_earnings_ledger e
 where e.seller_id=v_seller and e.currency='TZS' and e.status='available'
 and not exists(select 1 from public.zune_seller_payout_request_items i where i.earnings_ledger_id=e.id and i.released_at is null);
 if v_count=0 or v_amount<=0 then raise exception 'No available seller earnings to request' using errcode='22023'; end if;
 insert into public.zune_seller_payout_requests(seller_id,payout_method_id,payout_method_code,payout_account_name,payout_account_reference,amount,currency,status,idempotency_key)
 values(v_seller,v_method.id,v_method.network_code,v_method.account_name,v_method.phone_number,round(v_amount,2),'TZS','pending',btrim(p_idempotency_key))
 returning id into v_request_id;
 insert into public.zune_seller_payout_request_items(payout_request_id,earnings_ledger_id)
 select v_request_id,e.id from public.zune_seller_earnings_ledger e
 where e.seller_id=v_seller and e.currency='TZS' and e.status='available'
 and not exists(select 1 from public.zune_seller_payout_request_items i where i.earnings_ledger_id=e.id and i.released_at is null);
 get diagnostics v_items=row_count;
 if v_items<>v_count then raise exception 'Earnings changed while payout request was being created' using errcode='40001'; end if;
 update public.zune_seller_earnings_ledger e set status='reserved'
 where e.id in(select i.earnings_ledger_id from public.zune_seller_payout_request_items i where i.payout_request_id=v_request_id) and e.status='available';
 insert into public.payment_audit_logs(actor_id,action,target_type,target_id,reason,details)
 values(v_auth_user,'seller_payout_requested','seller_payout_request',v_request_id::text,'Seller submitted payout request',
 jsonb_build_object('seller_id',v_seller,'amount',round(v_amount,2),'currency','TZS','payout_method',v_method.network_code,'ledger_items',v_items));
 return jsonb_build_object('success',true,'request_id',v_request_id,'amount',round(v_amount,2),'currency','TZS','status','pending','ledger_items',v_items);
end;
$function$;

create or replace function private.zune_admin_seller_payout_queue(p_status text default 'all',p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_rows jsonb;
begin
 if auth.uid() is null or not public.zune_current_session_valid() or not public.zune_is_admin() then raise exception 'Active Admin Mkuu session required' using errcode='42501'; end if;
 if (select count(*) from public.profiles where role::text='admin')<>1 then raise exception 'Single Admin Mkuu invariant is not satisfied' using errcode='42501'; end if;
 if p_status not in ('all','pending','under_review','approved','paid','rejected') then raise exception 'Invalid payout status filter' using errcode='22023'; end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.requested_at desc),'[]'::jsonb) into v_rows from (
  select r.id,r.seller_id,p.full_name as seller_name,p.email as seller_email,p.zune_id,r.payout_method_id,
  r.payout_method_code,r.payout_account_name,r.payout_account_reference,r.amount,r.currency,r.status,r.idempotency_key,
  r.payout_reference,r.admin_reason,r.requested_at,r.reviewed_at,r.paid_at,r.reviewed_by,
  (select count(*)::integer from public.zune_seller_payout_request_items i where i.payout_request_id=r.id) as ledger_items
  from public.zune_seller_payout_requests r join public.profiles p on p.id=r.seller_id
  where p_status='all' or r.status=p_status order by r.requested_at desc limit greatest(1,least(coalesce(p_limit,100),250))
 ) x;
 return v_rows;
end;
$function$;

create or replace function private.zune_admin_seller_payout_methods(p_status text default 'pending',p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_rows jsonb;
begin
 if auth.uid() is null or not public.zune_current_session_valid() or not public.zune_is_admin() then raise exception 'Active Admin Mkuu session required' using errcode='42501'; end if;
 if (select count(*) from public.profiles where role::text='admin')<>1 then raise exception 'Single Admin Mkuu invariant is not satisfied' using errcode='42501'; end if;
 if p_status not in ('pending','unverified','verified','rejected','all') then raise exception 'Invalid payout method status filter' using errcode='22023'; end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) into v_rows from (
  select m.id,m.seller_id,p.full_name as seller_name,p.email as seller_email,p.zune_id,m.network_code,m.account_name,
  m.phone_number,m.is_primary,m.verification_status,m.verified_at,m.created_at,m.updated_at
  from public.zune_seller_payout_methods m join public.profiles p on p.id=m.seller_id
  where case when p_status='pending' then m.verification_status in ('unverified','pending') when p_status='all' then true else m.verification_status=p_status end
  order by m.created_at desc limit greatest(1,least(coalesce(p_limit,100),250))
 ) x;
 return v_rows;
end;
$function$;

create or replace function private.zune_admin_review_seller_payout_method(p_method_id uuid,p_decision text,p_reason text)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_admin uuid:=auth.uid(); v_row public.zune_seller_payout_methods%rowtype;
begin
 if v_admin is null or not public.zune_current_session_valid() or not public.zune_is_admin() then raise exception 'Active Admin Mkuu session required' using errcode='42501'; end if;
 if (select count(*) from public.profiles where role::text='admin')<>1 then raise exception 'Single Admin Mkuu invariant is not satisfied' using errcode='42501'; end if;
 if p_decision not in ('approve','reject') or length(btrim(coalesce(p_reason,'')))<5 then raise exception 'Decision and reason (at least 5 characters) are required' using errcode='22023'; end if;
 select * into v_row from public.zune_seller_payout_methods where id=p_method_id for update;
 if not found then raise exception 'Seller payout method not found'; end if;
 if v_row.verification_status='verified' then raise exception 'Payout method is already verified'; end if;
 update public.zune_seller_payout_methods set verification_status=case when p_decision='approve' then 'verified' else 'rejected' end,
 verified_at=case when p_decision='approve' then now() else null end,is_primary=case when p_decision='reject' then false else is_primary end,updated_at=now()
 where id=p_method_id;
 insert into public.payment_audit_logs(actor_id,action,target_type,target_id,reason,details)
 values(v_admin,'seller_payout_method_'||p_decision,'seller_payout_method',p_method_id::text,btrim(p_reason),
 jsonb_build_object('seller_id',v_row.seller_id,'network_code',v_row.network_code,'account_last4',right(v_row.phone_number,4),'previous_status',v_row.verification_status));
 insert into public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
 values(v_admin,'seller_payout_method_'||p_decision,'seller_payout_method',p_method_id::text,btrim(p_reason),
 jsonb_build_object('seller_id',v_row.seller_id,'network_code',v_row.network_code,'account_last4',right(v_row.phone_number,4)),'success');
 return jsonb_build_object('success',true,'method_id',p_method_id,'verification_status',case when p_decision='approve' then 'verified' else 'rejected' end);
end;
$function$;

create or replace function private.zune_admin_review_seller_payout(p_request_id uuid,p_decision text,p_reason text,p_payout_reference text default null)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_admin uuid:=auth.uid(); v_row public.zune_seller_payout_requests%rowtype; v_next text; v_reference text:=nullif(btrim(coalesce(p_payout_reference,'')),'');
begin
 if v_admin is null or not public.zune_current_session_valid() or not public.zune_is_admin() then raise exception 'Active Admin Mkuu session required' using errcode='42501'; end if;
 if (select count(*) from public.profiles where role::text='admin')<>1 then raise exception 'Single Admin Mkuu invariant is not satisfied' using errcode='42501'; end if;
 if p_decision not in ('under_review','approve','reject','paid') or length(btrim(coalesce(p_reason,'')))<5 then raise exception 'Valid payout decision and reason (at least 5 characters) are required' using errcode='22023'; end if;
 if p_decision='paid' and (v_reference is null or length(v_reference)<5) then raise exception 'Actual external payout reference is required before marking paid' using errcode='22023'; end if;
 select * into v_row from public.zune_seller_payout_requests where id=p_request_id for update;
 if not found then raise exception 'Seller payout request not found'; end if;
 if p_decision='under_review' then
  if v_row.status<>'pending' then raise exception 'Only pending requests can move to review'; end if; v_next:='under_review';
 elsif p_decision='approve' then
  if v_row.status not in ('pending','under_review') then raise exception 'Only pending or reviewed requests can be approved'; end if; v_next:='approved';
 elsif p_decision='reject' then
  if v_row.status not in ('pending','under_review','approved') then raise exception 'This payout request cannot be rejected in its current state'; end if; v_next:='rejected';
 else
  if v_row.status<>'approved' then raise exception 'Only an approved payout can be marked paid'; end if; v_next:='paid';
 end if;
 update public.zune_seller_payout_requests set status=v_next,admin_reason=btrim(p_reason),reviewed_by=v_admin,reviewed_at=now(),
 payout_reference=case when v_next='paid' then v_reference else payout_reference end,paid_at=case when v_next='paid' then now() else paid_at end,updated_at=now()
 where id=p_request_id;
 if v_next='rejected' then
  update public.zune_seller_earnings_ledger e set status='available' where e.id in
   (select i.earnings_ledger_id from public.zune_seller_payout_request_items i where i.payout_request_id=p_request_id and i.released_at is null) and e.status='reserved';
  update public.zune_seller_payout_request_items set released_at=now() where payout_request_id=p_request_id and released_at is null;
 elsif v_next='paid' then
  update public.zune_seller_earnings_ledger e set status='paid' where e.id in
   (select i.earnings_ledger_id from public.zune_seller_payout_request_items i where i.payout_request_id=p_request_id and i.released_at is null) and e.status='reserved';
 end if;
 insert into public.payment_audit_logs(actor_id,action,target_type,target_id,reason,details)
 values(v_admin,'seller_payout_'||v_next,'seller_payout_request',p_request_id::text,btrim(p_reason),
 jsonb_build_object('seller_id',v_row.seller_id,'amount',v_row.amount,'currency',v_row.currency,'previous_status',v_row.status,'new_status',v_next,'payout_reference',case when v_next='paid' then v_reference else null end));
 insert into public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
 values(v_admin,'seller_payout_'||v_next,'seller_payout_request',p_request_id::text,btrim(p_reason),
 jsonb_build_object('seller_id',v_row.seller_id,'amount',v_row.amount,'currency',v_row.currency,'previous_status',v_row.status,'new_status',v_next),'success');
 return jsonb_build_object('success',true,'request_id',p_request_id,'status',v_next,'payout_reference',case when v_next='paid' then v_reference else null end);
end;
$function$;

create or replace function public.zune_seller_request_payout(p_payout_method_id uuid,p_idempotency_key text)
returns jsonb language sql security invoker set search_path='' as $function$ select private.zune_seller_request_payout($1,$2); $function$;
create or replace function public.zune_admin_seller_payout_queue(p_status text default 'all',p_limit integer default 100)
returns jsonb language sql security invoker set search_path='' as $function$ select private.zune_admin_seller_payout_queue($1,$2); $function$;
create or replace function public.zune_admin_seller_payout_methods(p_status text default 'pending',p_limit integer default 100)
returns jsonb language sql security invoker set search_path='' as $function$ select private.zune_admin_seller_payout_methods($1,$2); $function$;
create or replace function public.zune_admin_review_seller_payout_method(p_method_id uuid,p_decision text,p_reason text)
returns jsonb language sql security invoker set search_path='' as $function$ select private.zune_admin_review_seller_payout_method($1,$2,$3); $function$;
create or replace function public.zune_admin_review_seller_payout(p_request_id uuid,p_decision text,p_reason text,p_payout_reference text default null)
returns jsonb language sql security invoker set search_path='' as $function$ select private.zune_admin_review_seller_payout($1,$2,$3,$4); $function$;

grant usage on schema private to authenticated;
revoke all on function private.zune_guard_seller_payout_method_verification() from public,anon,authenticated;
revoke all on function private.zune_seller_request_payout(uuid,text) from public,anon;
revoke all on function private.zune_admin_seller_payout_queue(text,integer) from public,anon;
revoke all on function private.zune_admin_seller_payout_methods(text,integer) from public,anon;
revoke all on function private.zune_admin_review_seller_payout_method(uuid,text,text) from public,anon;
revoke all on function private.zune_admin_review_seller_payout(uuid,text,text,text) from public,anon;
grant execute on function private.zune_seller_request_payout(uuid,text) to authenticated;
grant execute on function private.zune_admin_seller_payout_queue(text,integer) to authenticated;
grant execute on function private.zune_admin_seller_payout_methods(text,integer) to authenticated;
grant execute on function private.zune_admin_review_seller_payout_method(uuid,text,text) to authenticated;
grant execute on function private.zune_admin_review_seller_payout(uuid,text,text,text) to authenticated;
revoke all on function public.zune_seller_request_payout(uuid,text) from public,anon;
revoke all on function public.zune_admin_seller_payout_queue(text,integer) from public,anon;
revoke all on function public.zune_admin_seller_payout_methods(text,integer) from public,anon;
revoke all on function public.zune_admin_review_seller_payout_method(uuid,text,text) from public,anon;
revoke all on function public.zune_admin_review_seller_payout(uuid,text,text,text) from public,anon;
grant execute on function public.zune_seller_request_payout(uuid,text) to authenticated;
grant execute on function public.zune_admin_seller_payout_queue(text,integer) to authenticated;
grant execute on function public.zune_admin_seller_payout_methods(text,integer) to authenticated;
grant execute on function public.zune_admin_review_seller_payout_method(uuid,text,text) to authenticated;
grant execute on function public.zune_admin_review_seller_payout(uuid,text,text,text) to authenticated;
comment on table public.zune_seller_payout_requests is 'Seller payout requests reserved against available earnings. Mark paid only after an external payout is confirmed with provider reference.';
comment on table public.zune_seller_payout_request_items is 'Immutable allocation of seller earnings ledger rows to payout requests; active allocation prevents duplicate payout.';
