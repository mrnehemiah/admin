-- Complete the shared ZUNE email event registry for Marketplace, Seller Portal,
-- Delivery, Account and Admin. Safe to re-run; existing settings/templates are preserved.
begin;

with seed(type_key,name,description,priority) as (values
 ('announcement','Announcements','ZUNE announcements','normal'),
 ('broadcast','Broadcast messages','ZUNE broadcast messages','normal'),
 ('delivery_assigned','Delivery assigned','Seller and driver assignment events','high'),
 ('delivery_driver_rejected','Driver declined delivery','Driver rejection requiring seller action','high'),
 ('delivery_status','Delivery status','Driver delivery lifecycle updates','normal'),
 ('payment_paid','Driver payout paid','Driver delivery payout events','high'),
 ('message','Messages','Buyer and seller message alerts','normal'),
 ('complaint','Disputes','Order and transaction dispute events','high'),
 ('support','Support','Support ticket replies and status updates','normal'),
 ('price_drop','Price drop','Saved product price alerts','normal'),
 ('status_like','Status likes','ZUNE Status engagement','low'),
 ('status_comment','Status comments','ZUNE Status comments','normal'),
 ('wallet','Wallet transactions','Wallet ledger activity','high'),
 ('application_approved','Driver application approved','Driver application approval','normal'),
 ('application_rejected','Driver application rejected','Driver application rejection','normal'),
 ('document_approved','Driver document approved','Driver document approval','normal'),
 ('document_rejected','Driver document rejected','Driver document rejection','high'),
 ('vehicle_change_approved','Vehicle change approved','Driver vehicle change approval','normal'),
 ('vehicle_change_rejected','Vehicle change rejected','Driver vehicle change rejection','normal'),
 ('admin_user_alert','Admin user alert','User and account events for Admin','high'),
 ('admin_product_alert','Admin product alert','Product events for Admin','high'),
 ('admin_store_alert','Admin store alert','Store events for Admin','high'),
 ('admin_dispute_alert','Admin dispute alert','Dispute events for Admin','critical'),
 ('admin_verification_alert','Admin verification alert','Verification events for Admin','high'),
 ('admin_delivery_alert','Admin delivery alert','Delivery events for Admin','high')
)
insert into public.notification_types(type_key,name,description,enabled,priority,allowed_channels,is_system)
select type_key,name,description,true,priority,array['email','in_app','push']::text[],true from seed
on conflict(type_key) do nothing;

-- Add exact bilingual fallback rows for the generic legacy event keys and all
-- event keys emitted by the shared Supabase triggers/RPCs.
with seed(type_key,sw_subject,sw_title,sw_body,sw_cta,en_subject,en_title,en_body,en_cta) as (values
 ('announcement','Tangazo la ZUNE','Taarifa mpya','{{body_sw}}','Soma tangazo','ZUNE announcement','A new announcement','{{body_en}}','Read announcement'),
 ('broadcast','Ujumbe kutoka ZUNE','Taarifa ya ZUNE','{{body_sw}}','Fungua ZUNE','A message from ZUNE','ZUNE update','{{body_en}}','Open ZUNE'),
 ('delivery_assigned','Delivery mpya imepangiwa','Kazi mpya ya delivery','Oda {{order_id}} imepangiwa dereva. Kagua taarifa za pickup na mteja.','Fungua delivery','New delivery assigned','A delivery job was assigned','Order {{order_id}} has a driver. Review pickup and customer details.','Open delivery'),
 ('delivery_driver_rejected','Dereva amekataa delivery','Chagua dereva mwingine','Dereva amekataa oda {{order_id}}. Sababu: {{reason}}.','Fungua delivery','Driver declined delivery','Choose another driver','The driver declined order {{order_id}}. Reason: {{reason}}.','Open delivery'),
 ('delivery_status','Hali ya delivery imebadilika','Taarifa ya delivery','Delivery ya oda {{order_id}} sasa ina hali {{status}}.','Fuatilia delivery','Delivery status updated','Delivery update','Delivery for order {{order_id}} is now {{status}}.','Track delivery'),
 ('payment_paid','Malipo ya delivery yametumwa','Umelipwa','Malipo ya {{amount}} yamekamilika. Kumbukumbu {{payment_id}}.','Angalia malipo','Delivery payout paid','You have been paid','Your payment of {{amount}} is complete. Reference {{payment_id}}.','View payments'),
 ('message','Ujumbe mpya wa ZUNE','Umepokea ujumbe mpya','Kuna ujumbe mpya kwenye mazungumzo yako ya ZUNE.','Fungua ujumbe','New ZUNE message','You received a new message','There is a new message in your ZUNE conversation.','Open messages'),
 ('complaint','Mgogoro wa oda','Taarifa ya mgogoro','Mgogoro {{case_number}} una hali {{status}}.','Kagua mgogoro','Order dispute update','Dispute update','Dispute {{case_number}} has status {{status}}.','Review dispute'),
 ('support','Majibu kutoka ZUNE Support','Ombi lako limesasishwa','Support imejibu au kusasisha tiketi {{ticket_id}}.','Fungua Support','Reply from ZUNE Support','Your ticket was updated','Support replied to or updated ticket {{ticket_id}}.','Open support'),
 ('price_drop','Bei ya bidhaa imeshuka','Ofa mpya imepatikana','Bei ya {{product_name}} imeshuka hadi {{price}}.','Angalia bidhaa','A product price dropped','A new offer is available','{{product_name}} is now priced at {{price}}.','View product'),
 ('status_like','Like mpya kwenye Status','Mtu amependa Status yako','Status yako imepata like mpya.','Angalia Status','New Status like','Someone liked your Status','Your Status received a new like.','View Status'),
 ('status_comment','Maoni mapya kwenye Status','Mtu ametoa maoni','Kuna maoni mapya kwenye Status yako.','Angalia maoni','New Status comment','Someone commented','There is a new comment on your Status.','View comment'),
 ('wallet','Muamala wa wallet','Wallet yako imesasishwa','Muamala wa {{amount}} umeandikwa kwenye wallet yako. Aina: {{entry_type}}.','Angalia wallet','Wallet transaction','Your wallet was updated','A {{amount}} transaction was recorded in your wallet. Type: {{entry_type}}.','View wallet'),
 ('application_approved','Ombi la Driver limeidhinishwa','Akaunti ya Driver imeidhinishwa','Ombi lako la Driver limeidhinishwa.','Fungua akaunti','Driver application approved','Your driver account is approved','Your driver application was approved.','Open account'),
 ('application_rejected','Ombi la Driver limekataliwa','Ombi halijakubaliwa','Ombi lako halijakubaliwa. Sababu: {{reason}}.','Angalia maelezo','Driver application declined','Your application was not approved','Your application was declined. Reason: {{reason}}.','View details'),
 ('document_approved','Nyaraka zimeidhinishwa','Nyaraka zako zimekubaliwa','Nyaraka {{document_type}} zimeidhinishwa.','Angalia nyaraka','Documents approved','Your documents were approved','Your {{document_type}} document was approved.','View documents'),
 ('document_rejected','Nyaraka zinahitaji marekebisho','Nyaraka hazijakubaliwa','Nyaraka {{document_type}} hazijakubaliwa. Sababu: {{reason}}.','Rekebisha nyaraka','Documents need attention','Your documents were not approved','Your {{document_type}} document was declined. Reason: {{reason}}.','Update documents'),
 ('vehicle_change_approved','Mabadiliko ya chombo yameidhinishwa','Taarifa za chombo zimesasishwa','Ombi lako la kubadilisha chombo limeidhinishwa.','Angalia akaunti','Vehicle change approved','Vehicle details updated','Your vehicle change request was approved.','View account'),
 ('vehicle_change_rejected','Ombi la chombo limekataliwa','Mabadiliko hayajakubaliwa','Ombi la kubadilisha chombo limekataliwa. Sababu: {{reason}}.','Angalia maelezo','Vehicle change declined','Vehicle change was not approved','Your vehicle change request was declined. Reason: {{reason}}.','View details'),
 ('admin_user_alert','Tukio la mtumiaji','Taarifa kwa Admin','Tukio la akaunti {{entity_id}} linahitaji ukaguzi. {{details}}','Fungua Users','User event','Admin user alert','Account event {{entity_id}} requires review. {{details}}','Open Users'),
 ('admin_product_alert','Tukio la bidhaa','Taarifa ya bidhaa kwa Admin','Tukio la bidhaa {{entity_id}} linahitaji ukaguzi. {{details}}','Fungua Products','Product event','Admin product alert','Product event {{entity_id}} requires review. {{details}}','Open Products'),
 ('admin_store_alert','Tukio la duka','Taarifa ya duka kwa Admin','Tukio la duka {{entity_id}} linahitaji ukaguzi. {{details}}','Fungua Stores','Store event','Admin store alert','Store event {{entity_id}} requires review. {{details}}','Open Stores'),
 ('admin_dispute_alert','Mgogoro unahitaji ukaguzi','Taarifa ya mgogoro kwa Admin','Mgogoro {{entity_id}} unahitaji hatua ya Admin. {{details}}','Fungua Disputes','Dispute requires review','Admin dispute alert','Dispute {{entity_id}} requires Admin action. {{details}}','Open disputes'),
 ('admin_verification_alert','Uthibitisho unahitaji ukaguzi','Taarifa ya verification kwa Admin','Ombi la uthibitisho {{entity_id}} linahitaji ukaguzi. {{details}}','Fungua Verification','Verification requires review','Admin verification alert','Verification {{entity_id}} requires review. {{details}}','Open verification'),
 ('admin_delivery_alert','Delivery inahitaji ukaguzi','Taarifa ya delivery kwa Admin','Tukio la delivery {{entity_id}} linahitaji ukaguzi. {{details}}','Fungua Delivery','Delivery requires review','Admin delivery alert','Delivery event {{entity_id}} requires review. {{details}}','Open delivery'),
 ('account','Taarifa ya akaunti yako','Mabadiliko ya akaunti','Taarifa muhimu ya akaunti yako imebadilika. {{details}}','Angalia akaunti','Your account update','Account activity','An important change was made to your account. {{details}}','View account'),
 ('admin_event','Tukio jipya la ZUNE','Taarifa kwa Admin','Tukio {{event_type}} limetokea kwenye {{entity_table}}.','Fungua Admin','New ZUNE event','Admin notification','Event {{event_type}} occurred in {{entity_table}}.','Open Admin'),
 ('order','Taarifa ya oda','Oda imesasishwa','Oda {{order_id}} sasa ina hali {{status}}.','Fuatilia oda','Order update','Order status updated','Order {{order_id}} now has status {{status}}.','Track order'),
 ('payment','Taarifa ya malipo','Hali ya malipo imebadilika','Muamala {{transaction_id}} una hali {{status}}.','Angalia malipo','Payment update','Payment status changed','Transaction {{transaction_id}} now has status {{status}}.','View payment'),
 ('security_alert','Tahadhari ya usalama','Shughuli ya usalama imegunduliwa','Tukio la usalama linahitaji uangalizi: {{details}}.','Kagua usalama','Security alert','Security activity detected','A security event requires attention: {{details}}.','Review security'),
 ('seller_application','Taarifa ya ombi la Seller','Ombi lako limesasishwa','Hali ya ombi lako la Seller ni {{status}}.','Angalia ombi','Seller application update','Your application was updated','Your seller application status is {{status}}.','View application'),
 ('verification','Taarifa ya uthibitisho','Hali ya uthibitisho imebadilika','Hali ya uthibitisho wako ni {{status}}.','Angalia uthibitisho','Verification update','Verification status changed','Your verification status is {{status}}.','View verification'),
 ('withdrawal','Taarifa ya withdrawal','Ombi la kutoa fedha limesasishwa','Ombi {{withdrawal_id}} lina hali {{status}}.','Angalia withdrawal','Withdrawal update','Withdrawal status changed','Withdrawal {{withdrawal_id}} has status {{status}}.','View withdrawal')
)
insert into public.notification_templates(type_id,channel,locale,version,subject,title,body,action_label,status)
select nt.id,'email',l.locale,1,
 case when l.locale='sw' then s.sw_subject else s.en_subject end,
 case when l.locale='sw' then s.sw_title else s.en_title end,
 case when l.locale='sw' then s.sw_body else s.en_body end,
 case when l.locale='sw' then s.sw_cta else s.en_cta end,
 'published'
from seed s
join public.notification_types nt on nt.type_key=s.type_key
cross join (values('sw'),('en')) as l(locale)
where not exists (
 select 1 from public.notification_templates t
 where t.type_id=nt.id and t.channel='email' and t.locale=l.locale and t.status='published'
);

commit;


-- Route Admin fan-out to an event-specific template instead of sending every
-- non-order event through the generic admin_event template.
create or replace function private.zune_fanout_admin_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin record;
  v_type text;
  v_data jsonb;
  v_order record;
begin
  v_type := case
    when new.entity_table = 'orders' then 'admin_order_alert'
    when new.entity_table in ('payments','payment_transactions') then 'admin_payment_alert'
    when new.entity_table = 'seller_applications' then 'admin_seller_application_alert'
    when new.entity_table = 'withdrawal_requests' then 'admin_withdrawal_alert'
    when new.entity_table = 'profiles' then 'admin_user_alert'
    when new.entity_table = 'products' then 'admin_product_alert'
    when new.entity_table = 'stores' then 'admin_store_alert'
    when new.entity_table = 'transaction_disputes' then 'admin_dispute_alert'
    when new.entity_table in ('verification_applications','verification_requests','verified_badge_requests') then 'admin_verification_alert'
    when new.entity_table in ('order_deliveries','delivery_driver_applications','delivery_driver_documents') then 'admin_delivery_alert'
    when new.entity_table = 'security_events' then 'security_admin_alert'
    else 'admin_event'
  end;

  v_data := jsonb_build_object(
    'event_key',v_type,
    'admin_notification_id',new.id,
    'event_type',new.event_type,
    'entity_table',new.entity_table,
    'entity_id',new.entity_id,
    'priority',new.priority,
    'source_table',new.source_table,
    'source_id',new.source_id
  );

  if new.entity_table = 'orders' and new.entity_id is not null then
    select o.id,
      coalesce(nullif(o.public_order_id,''),nullif(o.order_number::text,''),o.id::text) as public_order_id,
      o.total_price,o.payment_method,o.status
    into v_order
    from public.orders o
    where o.id = new.entity_id::uuid;

    if found then
      v_data := v_data || jsonb_build_object(
        'order_id',v_order.public_order_id,
        'order_uuid',v_order.id,
        'amount',v_order.total_price,
        'payment_method',v_order.payment_method,
        'status',v_order.status,
        'details',jsonb_build_object(
          'order_id',v_order.public_order_id,
          'amount',v_order.total_price,
          'payment_method',v_order.payment_method,
          'status',v_order.status
        )
      );
    end if;
  end if;

  for v_admin in
    select p.id
    from public.profiles p
    where p.role::text='admin'
      and p.removed_at is null
      and coalesce(p.account_status,'active')='active'
  loop
    insert into public.notifications
      (user_id,type,title_sw,title_en,body_sw,body_en,action_url,data)
    values (
      v_admin.id,v_type,
      coalesce(new.title,'Taarifa ya ZUNE'),
      coalesce(new.title,'ZUNE alert'),
      coalesce(new.message,'Kuna tukio jipya linalohitaji kuangaliwa.'),
      coalesce(new.message,'A new event requires your attention.'),
      case when new.target_page is not null and new.target_page <> ''
        then '/admin/pages/' || regexp_replace(new.target_page,'[^a-zA-Z0-9_-]','','g') || '.html'
        else '/admin/pages/notifications.html'
      end,
      v_data
    );
  end loop;
  return new;
end;
$function$;
