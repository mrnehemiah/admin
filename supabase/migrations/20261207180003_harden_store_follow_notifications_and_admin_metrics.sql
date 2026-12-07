begin;
create or replace function public.zune_admin_store_notification_overview()
returns table(type_key text,name text,enabled boolean,allowed_channels text[],total_24h bigint,total_30d bigint,recipients_30d bigint)
language plpgsql stable security definer set search_path=''
as $$
begin
 if (select auth.uid()) is null or not public.zune_is_admin() or not public.zune_current_session_valid() then
  raise exception 'Admin access required' using errcode='42501';
 end if;
 return query
 select nt.type_key,nt.name,nt.enabled,nt.allowed_channels,
  count(n.id) filter(where n.created_at>=now()-interval '24 hours')::bigint,
  count(n.id) filter(where n.created_at>=now()-interval '30 days')::bigint,
  count(distinct n.user_id) filter(where n.created_at>=now()-interval '30 days')::bigint
 from public.notification_types nt left join public.notifications n on n.type=nt.type_key
 where left(nt.type_key,6)='store_'
 group by nt.type_key,nt.name,nt.enabled,nt.allowed_channels order by nt.type_key;
end $$;
revoke all on function public.zune_admin_store_notification_overview() from public,anon;
grant execute on function public.zune_admin_store_notification_overview() to authenticated;

create or replace function private.zune_fanout_followed_store_coupon()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_store record;
begin
 if tg_op='UPDATE' and old.status is not distinct from new.status and old.starts_at is not distinct from new.starts_at
  and old.expires_at is not distinct from new.expires_at and old.code is not distinct from new.code
  and old.discount_type is not distinct from new.discount_type and old.discount_value is not distinct from new.discount_value
  and old.seller_id is not distinct from new.seller_id and old.eligible_store_ids is not distinct from new.eligible_store_ids then return new; end if;
 if new.status<>'active' or new.starts_at>now() or (new.expires_at is not null and new.expires_at<=now())
  or coalesce(new.coupon_scope,'platform')='platform'
  or (new.seller_id is null and coalesce(cardinality(new.eligible_store_ids),0)=0) then return new; end if;
 for v_store in select distinct s.id,s.store_name,s.store_code from public.stores s
  where s.is_active=true and ((new.seller_id is not null and s.owner_id=new.seller_id)
   or s.id=any(coalesce(new.eligible_store_ids,array[]::uuid[]))) loop
  perform private.zune_notify_store_followers(v_store.id,'store_offer','offers',
   'Duka lina ofa mpya','Your followed store has a new offer',
   'Duka '||coalesce(v_store.store_name,'unalolifuatilia')||' limeweka ofa mpya. Msimbo: '||new.code||'.',
   coalesce(v_store.store_name,'A store you follow')||' has a new offer. Code: '||new.code||'.',
   '/store.html?store='||coalesce(v_store.store_code,v_store.id::text),
   jsonb_build_object('coupon_id',new.id,'coupon_code',new.code,'discount_type',new.discount_type,'discount_value',new.discount_value));
 end loop;
 return new;
end $$;
commit;