-- Import every built-in Marketplace home slide into Admin management.
-- Proposal only: do not apply until the user separately approves the Supabase migration.
begin;

alter table public.zune_home_slides
  alter column media_path drop not null;

alter table public.zune_home_slides
  add column if not exists legacy_key text;

create unique index if not exists zune_home_slides_legacy_key_uidx
  on public.zune_home_slides(legacy_key)
  where legacy_key is not null;

with legacy(slide) as (
  select value
  from jsonb_array_elements($slides$
  [
    {"k":"ZUNE MARKETPLACE","sw":"Karibu sokoni kwetu","en":"Welcome to our marketplace","sd":"Gundua bidhaa mbalimbali kutoka kwa wauzaji.","ed":"Discover products from different sellers.","sc":"Gundua bidhaa","ec":"Explore products","a":"products","img":"https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1400&q=85"},
    {"k":"FURSA YA BIASHARA","sw":"Fungua duka lako ZUNE","en":"Open your store on ZUNE","sd":"Fikisha bidhaa zako kwa wateja wengi zaidi.","ed":"Bring your products to more customers.","sc":"Jiunge kama Seller","ec":"Become a Seller","a":"account","img":"https://images.unsplash.com/photo-1556740738-b6a63e27c4df?auto=format&fit=crop&w=1400&q=85"},
    {"k":"MAKUNDI MBALIMBALI","sw":"Kila unachohitaji sehemu moja","en":"Everything in one place","sd":"Tembelea makundi na upate unachotafuta.","ed":"Browse categories and find what you need.","sc":"Angalia makundi","ec":"Browse categories","a":"categories","img":"https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1400&q=85"},
    {"k":"UNUNUZI RAHISI","sw":"Pata bidhaa unazozipenda","en":"Find products you love","sd":"Tafuta na ugundue bidhaa sokoni.","ed":"Search and discover marketplace products.","sc":"Tafuta bidhaa","ec":"Find products","a":"search","img":"https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=1400&q=85"},
    {"k":"THAMANI BORA","sw":"Chagua kwa uhakika","en":"Shop with confidence","sd":"Linganisha bidhaa na uchague inayokufaa.","ed":"Compare products and choose what suits you.","sc":"Anza kuchunguza","ec":"Start exploring","a":"products","img":"https://images.unsplash.com/photo-1472851294608-062f824d29cc?auto=format&fit=crop&w=1400&q=85"},
    {"k":"BIDHAA MPYA","sw":"Gundua bidhaa mpya","en":"Discover new arrivals","sd":"Angalia bidhaa mpya zinazoongezwa sokoni.","ed":"See the latest products added to ZUNE.","sc":"Tazama bidhaa","ec":"See products","a":"products","img":"https://images.unsplash.com/photo-1607082349566-187342175e2f?auto=format&fit=crop&w=1400&q=85"},
    {"k":"JENGA BIASHARA","sw":"Panua biashara yako mtandaoni","en":"Grow your business online","sd":"Anza safari yako ya kuuza na ZUNE.","ed":"Start your selling journey with ZUNE.","sc":"Fungua akaunti","ec":"Get started","a":"account","img":"https://images.unsplash.com/photo-1555529669-e69e7aa0ba9a?auto=format&fit=crop&w=1400&q=85"},
    {"k":"GUNDUA ZAIDI","sw":"Kuna mengi ya kugundua","en":"There is more to discover","sd":"Vinjari bidhaa kutoka makundi tofauti.","ed":"Explore products across different categories.","sc":"Gundua sasa","ec":"Discover now","a":"products","img":"https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1400&q=85"},
    {"k":"ZUNE KWA WOTE","sw":"Nunua na uza kwa urahisi","en":"Buy and sell with ease","sd":"Soko linalowaunganisha wanunuzi na wauzaji.","ed":"A marketplace connecting buyers and sellers.","sc":"Tembelea soko","ec":"Visit marketplace","a":"products","img":"https://images.unsplash.com/photo-1512436991641-6745cdb1723f?auto=format&fit=crop&w=1400&q=85"},
    {"k":"ZUNE DELIVERY · FURSA KWA MADEREVA","sw":"Jiunge na timu ya madereva wa ZUNE","en":"Ride with ZUNE Delivery","sd":"Tafuta nafasi ya udereva, sajili taarifa zako na wasilisha nyaraka zako ili zikaguliwe. Anza safari yako ya kufanya delivery na ZUNE.","ed":"Apply to become a ZUNE driver, submit your details and documents for review. Start your delivery journey with ZUNE.","sc":"Ingia kama dereva","ec":"Driver sign in","a":"delivery_portal","img":"https://images.unsplash.com/photo-1558618666-fcd25c85cd64?auto=format&fit=crop&w=1400&q=85"},
    {"k":"ZUNE STATUS","sw":"Onyesha kinachoendelea dukani kwa Status","en":"Bring your store to life with Status","sd":"Weka picha au video za bidhaa na taarifa mpya. Wateja wataziona kwenye ukurasa wa maduka maarufu; Status huisha baada ya muda.","ed":"Post product photos, short videos and store updates. Customers can view them from Featured Stores; each Status expires automatically.","sc":"Fungua Seller Dashboard","ec":"Open Seller Dashboard","a":"seller_dashboard","img":"https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1400&q=85"},
    {"k":"FASHION & STYLE","sw":"Mtindo unaokufaa unakusubiri","en":"Find your style","sd":"Gundua mavazi, viatu na accessories kutoka maduka mbalimbali.","ed":"Explore clothing, shoes and accessories from different stores.","sc":"Gundua fashion","ec":"Explore fashion","a":"categories","img":"https://images.unsplash.com/photo-1490114538077-0a7f8cb49891?auto=format&fit=crop&w=1600&q=85"},
    {"k":"HOME & LIVING","sw":"Boresha nyumba yako","en":"Make your space feel like home","sd":"Pata samani na mapambo yanayokufaa.","ed":"Discover furniture and home essentials.","sc":"Angalia bidhaa","ec":"Explore products","a":"products","img":"https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1600&q=85"},
    {"k":"BEAUTY & CARE","sw":"Jitunze kwa namna unayoipenda","en":"Your beauty, your way","sd":"Gundua bidhaa za urembo na kujitunza.","ed":"Discover beauty and personal care products.","sc":"Gundua bidhaa","ec":"Explore products","a":"products","img":"https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=1600&q=85"},
    {"k":"KIDS & FAMILY","sw":"Mahitaji ya familia sehemu moja","en":"For every member of the family","sd":"Gundua bidhaa za watoto na familia.","ed":"Find products for kids and the whole family.","sc":"Angalia bidhaa","ec":"Explore products","a":"categories","img":"https://images.unsplash.com/photo-1519238263530-99bdd11df2ea?auto=format&fit=crop&w=1600&q=85"},
    {"k":"SPORTS & FITNESS","sw":"Anza safari yako ya afya na fitness","en":"Move more. Feel stronger.","sd":"Pata vifaa vya michezo na mazoezi.","ed":"Explore sports and fitness essentials.","sc":"Gundua sasa","ec":"Explore now","a":"categories","img":"https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=1600&q=85"},
    {"k":"FOOD & GROCERY","sw":"Mahitaji ya kila siku karibu nawe","en":"Everyday essentials, made easy","sd":"Gundua vyakula na bidhaa za matumizi ya kila siku.","ed":"Discover food and everyday essentials.","sc":"Angalia makundi","ec":"Browse categories","a":"categories","img":"https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1600&q=85"},
    {"k":"TRENDING PRODUCTS","sw":"Bidhaa zinazovuma sokoni","en":"What's trending right now","sd":"Angalia bidhaa zinazovutia wanunuzi.","ed":"Explore products catching shoppers' attention.","sc":"Tazama bidhaa","ec":"See products","a":"products","img":"https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1600&q=85"},
    {"k":"GIFT IDEAS","sw":"Zawadi yenye maana kwa kila tukio","en":"Make every moment special","sd":"Gundua mawazo ya zawadi kwa watu unaowajali.","ed":"Find thoughtful gift ideas for people you care about.","sc":"Gundua zawadi","ec":"Explore gift ideas","a":"products","img":"https://images.unsplash.com/photo-1512909006721-3d6018887383?auto=format&fit=crop&w=1600&q=85"},
    {"k":"DISCOVER ZUNE","sw":"Kuna mengi zaidi ya kugundua!","en":"There is more to discover!","sd":"Tembelea ZUNE na ugundue bidhaa, maduka na fursa mbalimbali.","ed":"Explore products, stores and opportunities across ZUNE.","sc":"Anza sasa","ec":"Start exploring","a":"products","img":"https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=1600&q=85"}
  ]$slides$::jsonb
)
insert into public.zune_home_slides
  (legacy_key,title,kicker,subtitle_sw,subtitle_en,description_sw,description_en,
   button_label_sw,button_label_en,button_action,media_type,media_path,media_url,
   status,sort_order,duration_seconds)
select
  'builtin-' || lpad((ord.n)::text,3,'0'),
  coalesce(nullif(slide->>'k',''),'ZUNE'),
  coalesce(nullif(slide->>'k',''),'ZUNE'),
  coalesce(slide->>'sw',''),
  coalesce(slide->>'en',''),
  coalesce(slide->>'sd',''),
  coalesce(slide->>'ed',''),
  coalesce(slide->>'sc','Gundua sasa'),
  coalesce(slide->>'ec','Explore now'),
  coalesce(slide->>'a','products'),
  'image',
  null,
  slide->>'img',
  'published',
  (ord.n-1)*10,
  5
from legacy
cross join lateral (
  select row_number() over () as n
) ord
on conflict (legacy_key) where legacy_key is not null do nothing;

commit;
