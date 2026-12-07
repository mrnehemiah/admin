begin;

create or replace function private.zune_store_alert_preference_allows(p_user_id uuid,p_store_id uuid,p_category text)
returns boolean language plpgsql stable security definer set search_path=''
as $$
declare v_store_prefs jsonb; v_categories jsonb;
begin
 select pp.preferences->'store_updates'->p_store_id::text into v_store_prefs
 from public.privacy_preferences pp where pp.user_id=p_user_id limit 1;
 if v_store_prefs is null or jsonb_typeof(v_store_prefs)<>'object' then return true; end if;
 if jsonb_typeof(v_store_prefs->'enabled')='boolean' and (v_store_prefs->>'enabled')::boolean=false then return false; end if;
 v_categories:=v_store_prefs->'categories';
 if p_category is not null and jsonb_typeof(v_categories)='object'
    and jsonb_typeof(v_categories->p_category)='boolean'
    and (v_categories->>p_category)::boolean=false then return false; end if;
 return true;
end $$;
revoke all on function private.zune_store_alert_preference_allows(uuid,uuid,text) from public,anon,authenticated;

create or replace function private.zune_notify_store_followers(
 p_store_id uuid,p_type text,p_category text,p_title_sw text,p_title_en text,
 p_body_sw text,p_body_en text,p_action_url text,p_data jsonb default '{}'::jsonb
) returns integer language plpgsql security definer set search_path=''
as $$
declare v_store public.stores%rowtype; v_follower record; v_count integer:=0; v_data jsonb; v_type_enabled boolean;
begin
 select nt.enabled into v_type_enabled from public.notification_types nt where nt.type_key=p_type limit 1;
 if not coalesce(v_type_enabled,false) then return 0; end if;
 select * into v_store from public.stores s where s.id=p_store_id and s.is_active=true;
 if not found then return 0; end if;
 v_data:=coalesce(p_data,'{}'::jsonb)||jsonb_build_object(
  'store_id',v_store.id,'store_name',coalesce(v_store.store_name,'ZUNE Store'),
  'store_code',v_store.store_code,'event_key',p_type,'event_type',p_type,'notification_type',p_type);
 for v_follower in select f.follower_id from public.zune_store_follows f where f.store_id=p_store_id loop
  if private.zune_store_alert_preference_allows(v_follower.follower_id,p_store_id,p_category) then
   insert into public.notifications(user_id,type,title_sw,title_en,body_sw,body_en,action_url,data)
   values(v_follower.follower_id,p_type,coalesce(p_title_sw,'Taarifa mpya kutoka dukani'),
    coalesce(p_title_en,'A store update'),
    coalesce(p_body_sw,'Kuna taarifa mpya kutoka '||coalesce(v_store.store_name,'duka lako.')),
    coalesce(p_body_en,'There is a new update from '||coalesce(v_store.store_name,'your store.')),
    coalesce(p_action_url,'/store.html?store='||coalesce(v_store.store_code,v_store.id::text)),v_data);
   v_count:=v_count+1;
  end if;
 end loop;
 return v_count;
end $$;
revoke all on function private.zune_notify_store_followers(uuid,text,text,text,text,text,text,text,jsonb) from public,anon,authenticated;

create or replace function private.zune_fanout_followed_store_product()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_store record; v_url text;
begin
 for v_store in select s.id,s.store_name,s.store_code from public.stores s where s.owner_id=new.vendor_id and s.is_active=true loop
  v_url:='/store.html?store='||coalesce(v_store.store_code,v_store.id::text);
  if tg_op='INSERT' then
   if new.moderation_status='approved' and new.removed_at is null then
    perform private.zune_notify_store_followers(v_store.id,'store_new_product','new_products',
     'Bidhaa mpya dukani','New product in store',
     coalesce(new.title,'Bidhaa mpya')||' imeongezwa kwenye '||coalesce(v_store.store_name,'duka unalofuatilia')||'.',
     coalesce(new.title,'A new product')||' has been added to '||coalesce(v_store.store_name,'a store you follow')||'.',
     v_url,jsonb_build_object('product_id',new.id,'product_title',new.title,'price',new.price));
   end if;
  else
   if old.moderation_status is distinct from new.moderation_status and new.moderation_status='approved' and new.removed_at is null then
    perform private.zune_notify_store_followers(v_store.id,'store_new_product','new_products',
     'Bidhaa mpya imechapishwa','A new product is now available',
     coalesce(new.title,'Bidhaa mpya')||' sasa inapatikana kwenye '||coalesce(v_store.store_name,'duka unalofuatilia')||'.',
     coalesce(new.title,'A product')||' is now available at '||coalesce(v_store.store_name,'a store you follow')||'.',
     v_url,jsonb_build_object('product_id',new.id,'product_title',new.title,'price',new.price));
   end if;
   if new.removed_at is null and new.moderation_status='approved' and new.price<old.price then
    perform private.zune_notify_store_followers(v_store.id,'store_price_drop','price_drops',
     'Bei ya bidhaa imeshuka','A store product price dropped',
     'Bei ya '||coalesce(new.title,'bidhaa')||' imeshuka kutoka '||old.price::text||' hadi '||new.price::text||'.',
     'The price of '||coalesce(new.title,'a product')||' dropped from '||old.price::text||' to '||new.price::text||'.',
     v_url,jsonb_build_object('product_id',new.id,'product_title',new.title,'price',new.price,'previous_price',old.price));
   end if;
   if new.removed_at is null and new.moderation_status='approved' and new.stock_quantity>0 and coalesce(old.stock_quantity,0)<=0 then
    perform private.zune_notify_store_followers(v_store.id,'store_restock','restocks',
     'Bidhaa imepatikana tena','Product back in stock',
     coalesce(new.title,'Bidhaa')||' imepatikana tena kwenye '||coalesce(v_store.store_name,'duka unalofuatilia')||'.',
     coalesce(new.title,'A product')||' is back in stock at '||coalesce(v_store.store_name,'a store you follow')||'.',
     v_url,jsonb_build_object('product_id',new.id,'product_title',new.title,'stock_quantity',new.stock_quantity));
   end if;
   if new.removed_at is null and new.moderation_status='approved'
      and (coalesce(new.discount_percent,0)>coalesce(old.discount_percent,0) or (coalesce(new.is_deal,false) and not coalesce(old.is_deal,false))) then
    perform private.zune_notify_store_followers(v_store.id,'store_offer','offers',
     'Ofa mpya ya bidhaa','A new product offer',
     'Kuna ofa mpya ya '||coalesce(new.title,'bidhaa')||' kwenye '||coalesce(v_store.store_name,'duka unalofuatilia')||'.',
     'A new offer is available for '||coalesce(new.title,'a product')||' at '||coalesce(v_store.store_name,'a store you follow')||'.',
     v_url,jsonb_build_object('product_id',new.id,'product_title',new.title,'price',new.price,'discount_percent',new.discount_percent));
   end if;
  end if;
 end loop;
 return new;
end $$;
drop trigger if exists zune_followed_store_product_events on public.products;
create trigger zune_followed_store_product_events after insert or update on public.products
for each row execute function private.zune_fanout_followed_store_product();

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
drop trigger if exists zune_followed_store_coupon_events on public.coupons;
create trigger zune_followed_store_coupon_events after insert or update on public.coupons
for each row execute function private.zune_fanout_followed_store_coupon();

create or replace function private.zune_fanout_followed_store_status()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.is_active and (new.expires_at is null or new.expires_at>now()) then
  perform private.zune_notify_store_followers(new.store_id,'store_announcement','announcements',
   'Taarifa mpya kutoka dukani','New store announcement',
   coalesce(nullif(new.caption,''),'Duka limechapisha taarifa mpya.'),
   coalesce(nullif(new.caption,''),'The store has posted a new update.'),
   '/store.html?store='||coalesce((select s.store_code from public.stores s where s.id=new.store_id),new.store_id::text),
   jsonb_build_object('store_status_id',new.id,'media_type',new.media_type,'media_url',new.media_url,'target_product_id',new.target_product_id));
 end if;
 return new;
end $$;
drop trigger if exists zune_followed_store_status_events on public.zune_store_statuses;
create trigger zune_followed_store_status_events after insert on public.zune_store_statuses
for each row execute function private.zune_fanout_followed_store_status();

create or replace function private.zune_fanout_followed_store_reel()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_store record;
begin
 if new.status='published' and (tg_op='INSERT' or old.status is distinct from new.status) then
  for v_store in select s.id,s.store_name,s.store_code from public.stores s where s.owner_id=new.creator_id and s.is_active=true loop
   perform private.zune_notify_store_followers(v_store.id,'store_reel','reels_live',
    'Reel mpya kutoka dukani','A new Reel from a followed store',
    coalesce(v_store.store_name,'Duka unalofuatilia')||' limechapisha Reel mpya. '||coalesce(new.caption,''),
    coalesce(v_store.store_name,'A store you follow')||' posted a new Reel. '||coalesce(new.caption,''),
    '/reels.html?reel='||new.id::text,jsonb_build_object('reel_id',new.id,'caption',new.caption,'thumbnail_path',new.thumbnail_path));
  end loop;
 end if;
 return new;
end $$;
drop trigger if exists zune_followed_store_reel_events on public.zune_reels;
create trigger zune_followed_store_reel_events after insert or update on public.zune_reels
for each row execute function private.zune_fanout_followed_store_reel();

create or replace function private.zune_fanout_followed_store_live()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.store_id is not null and new.zune_moderation_status='active'
  and new.actual_start_time is not null and new.actual_end_time is null
  and (tg_op='INSERT' or old.actual_start_time is distinct from new.actual_start_time or old.broadcast_status is distinct from new.broadcast_status) then
  perform private.zune_notify_store_followers(new.store_id,'store_live','reels_live',
   'Duka limeanza Live Shopping','A followed store is live',
   coalesce(new.title,'Duka unalofuatilia')||' limeanza Live Shopping. Jiunge sasa.',
   coalesce(new.title,'A store you follow')||' is live now. Join the stream.',
   coalesce(new.youtube_watch_url,'/store.html?store='||new.store_id::text),
   jsonb_build_object('broadcast_id',new.id,'title',new.title,'youtube_watch_url',new.youtube_watch_url,'broadcast_status',new.broadcast_status));
 end if;
 return new;
end $$;
drop trigger if exists zune_followed_store_live_events on public.youtube_live_broadcasts;
create trigger zune_followed_store_live_events after insert or update on public.youtube_live_broadcasts
for each row execute function private.zune_fanout_followed_store_live();

create or replace function private.zune_fanout_followed_store_profile()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if old.store_status is distinct from new.store_status then
  perform private.zune_notify_store_followers(new.id,'store_service_update','service_updates',
   'Hali ya huduma ya duka imebadilika','Store service status changed',
   'Hali ya huduma ya '||coalesce(new.store_name,'duka')||' imebadilika kuwa '||coalesce(new.store_status,'—')||'.',
   'The service status of '||coalesce(new.store_name,'the store')||' changed to '||coalesce(new.store_status,'—')||'.',
   '/store.html?store='||coalesce(new.store_code,new.id::text),jsonb_build_object('store_status',new.store_status));
 end if;
 if old.store_name is distinct from new.store_name or old.description is distinct from new.description
  or old.logo_url is distinct from new.logo_url or old.cover_image_url is distinct from new.cover_image_url
  or old.website is distinct from new.website or old.region is distinct from new.region
  or old.district is distinct from new.district or old.address is distinct from new.address
  or old.phone is distinct from new.phone or old.verification_status is distinct from new.verification_status then
  perform private.zune_notify_store_followers(new.id,'store_profile_update','store_profile',
   'Taarifa za duka zimebadilika','A followed store updated its profile',
   'Duka '||coalesce(new.store_name,'unalolifuatilia')||' limebadilisha taarifa zake.',
   coalesce(new.store_name,'A store you follow')||' has updated its store information.',
   '/store.html?store='||coalesce(new.store_code,new.id::text),jsonb_build_object('verification_status',new.verification_status));
 end if;
 return new;
end $$;
drop trigger if exists zune_followed_store_profile_events on public.stores;
create trigger zune_followed_store_profile_events after update on public.stores
for each row execute function private.zune_fanout_followed_store_profile();

insert into public.notification_types(type_key,name,description,enabled,priority,allowed_channels,is_system) values
 ('store_new_product','Followed store: new product','A store you follow published a product.',true,'normal',array['in_app','push','email'],true),
 ('store_price_drop','Followed store: price drop','A product price dropped at a store you follow.',true,'normal',array['in_app','push','email'],true),
 ('store_offer','Followed store: offer','A store you follow has a new offer or coupon.',true,'normal',array['in_app','push','email'],true),
 ('store_restock','Followed store: restock','A product at a followed store is back in stock.',true,'normal',array['in_app','push','email'],true),
 ('store_reel','Followed store: new Reel','A store you follow published a Reel.',true,'normal',array['in_app','push','email'],true),
 ('store_live','Followed store: Live Shopping','A store you follow started a live stream.',true,'high',array['in_app','push','email'],true),
 ('store_announcement','Followed store: announcement','A store you follow published an update.',true,'normal',array['in_app','push','email'],true),
 ('store_service_update','Followed store: service update','A followed store changed its service or delivery status.',true,'normal',array['in_app','push','email'],true),
 ('store_profile_update','Followed store: profile update','A followed store updated its profile.',true,'low',array['in_app','push','email'],true)
on conflict(type_key) do nothing;
commit;