begin;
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
update public.notification_templates set action_url='https://mrnehemiah.github.io/store.html'
where channel='email' and left(locale,2) in ('sw','en')
and type_id in (select id from public.notification_types where left(type_key,6)='store_');
commit;