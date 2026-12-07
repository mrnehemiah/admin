insert into public.notification_templates(type_id,channel,locale,version,subject,title,body,action_label,action_url,status)
select nt.id,'email',v.locale,1,v.subject,v.title,v.body,v.action_label,'https://mrnehemiah.github.io/store.html','published'
from (values
 ('store_new_product','sw','Bidhaa mpya kutoka dukani','Bidhaa mpya imeongezwa','{{product_title}} imeongezwa kwenye {{store_name}}. Fungua duka kuona bidhaa mpya.','Angalia duka'),
 ('store_new_product','en','A new product from a store you follow','New product available','{{product_title}} has been added to {{store_name}}. Open the store to see the new product.','View store'),
 ('store_price_drop','sw','Bei ya bidhaa imeshuka','Punguzo la bei dukani','Bei ya {{product_title}} imeshuka kutoka {{previous_price}} hadi {{price}} kwenye {{store_name}}.','Angalia bei mpya'),
 ('store_price_drop','en','A product price dropped','Price drop at a followed store','The price of {{product_title}} dropped from {{previous_price}} to {{price}} at {{store_name}}.','View new price'),
 ('store_offer','sw','Ofa mpya kutoka dukani','Duka lina ofa mpya','{{store_name}} lina ofa mpya. {{coupon_code}} {{discount_value}}. Fungua duka kuona maelezo.','Tazama ofa'),
 ('store_offer','en','A new offer from a followed store','New store offer','{{store_name}} has a new offer. {{coupon_code}} {{discount_value}}. Open the store for details.','View offer'),
 ('store_restock','sw','Bidhaa imepatikana tena','Bidhaa imerudi dukani','{{product_title}} imepatikana tena kwenye {{store_name}}.','Angalia bidhaa'),
 ('store_restock','en','A product is back in stock','Back in stock','{{product_title}} is back in stock at {{store_name}}.','View product'),
 ('store_reel','sw','Reel mpya kutoka dukani','Duka limechapisha Reel','{{store_name}} limechapisha Reel mpya. {{caption}}','Tazama Reel'),
 ('store_reel','en','A new Reel from a followed store','New store Reel','{{store_name}} posted a new Reel. {{caption}}','Watch Reel'),
 ('store_live','sw','Duka limeanza Live Shopping','Duka liko Live sasa','{{store_name}} limeanza Live Shopping. Jiunge na matangazo ya moja kwa moja.','Jiunge Live'),
 ('store_live','en','A followed store is live','Live Shopping is on','{{store_name}} is live now. Join the live shopping stream.','Join live'),
 ('store_announcement','sw','Taarifa mpya kutoka dukani','Duka limechapisha taarifa','{{store_name}} limechapisha taarifa mpya: {{caption}}','Soma taarifa'),
 ('store_announcement','en','A new announcement from a followed store','New store announcement','{{store_name}} posted a new update: {{caption}}','Read update'),
 ('store_service_update','sw','Mabadiliko ya huduma ya duka','Hali ya huduma imebadilika','Hali ya huduma ya {{store_name}} imebadilika kuwa {{store_status}}.','Angalia duka'),
 ('store_service_update','en','A store service update','Store service status changed','The service status at {{store_name}} changed to {{store_status}}.','View store'),
 ('store_profile_update','sw','Taarifa za duka zimebadilika','Duka limesasisha taarifa zake','{{store_name}} limesasisha taarifa zake za duka.','Angalia duka'),
 ('store_profile_update','en','A followed store updated its profile','Store profile updated','{{store_name}} has updated its store profile information.','View store')
) as v(type_key,locale,subject,title,body,action_label)
join public.notification_types nt on nt.type_key=v.type_key
on conflict(type_id,channel,locale,version) do nothing;