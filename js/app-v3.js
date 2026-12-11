(() => {
'use strict';
const db=()=>window.zuneSupabase, $=id=>document.getElementById(id), esc=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const groups=[
['MUHTASARI',[['dashboard','Dashboard','⌂']]],
['WATUMIAJI NA SOKO',[['users','Watumiaji','♙'],['sellers','Sellers & Stores','▣'],['seller-applications','Maombi ya Seller','✚'],['verification','Verification','✓'],['products','Bidhaa','◇'],['categories','Categories','▦']]],
['BIASHARA NA FEDHA',[['orders','Orders','▤'],['payments','Payments','▧'],['wallets','Wallet & Ledger','◈'],['withdrawals','Withdrawals','⇧'],['commissions','Commission','％'],['delivery','Delivery','⇢'],['disputes','Disputes','⚖'],['support','Support Tickets','✉'],['promotions','Coupons & Promotions','％'],['rewards','ZUNE Rewards','★']]],
['MAWASILIANO NA RIPOTI',[['announcements','Announcements','◉'],['notifications','Notifications','♧'],['reports','Reports & Analytics','▥']]],
['USIMAMIZI NA USALAMA',[['settings','Marketplace Settings','⚙'],['security','Security Center','⬡'],['audit','Audit Logs','◷'],['admin-account','Admin Account','♛'],['ai','ZUNE AI Control','✧'],['health','System Health','⌁'],['database','Database Monitoring','▦'],['backup','Backup & Recovery','▣'],['api-management','API Management','⌘']]]
];
const modules={
users:{title:'Watumiaji',desc:'Orodha ya akaunti, majukumu na hali ya akaunti.',rpc:'admin_list_users',rpcArgs:()=>({p_search:null,p_role:null,p_status:null,p_limit:100,p_offset:0}),unwrap:'users',cols:['zune_id','full_name','email','phone_number','role','account_status','is_verified','created_at'],actions:'user'},
sellers:{title:'Sellers & Stores',desc:'Wasifu wa wauzaji na maduka yaliyosajiliwa.',table:'stores',cols:['store_name','owner_id','category','region','district','verification_status','is_active','created_at']},
'seller-applications':{title:'Maombi ya Seller',desc:'Pitia maombi kabla ya kumpa mtumiaji ruhusa ya kuuza.',rpc:'admin_list_seller_applications',rpcArgs:()=>({p_status:null,p_search:null,p_limit:100,p_offset:0}),unwrap:'applications',cols:['store_name','owner_name','phone','email','region','status','created_at'],actions:'seller'},
verification:{title:'Verification',desc:'Maombi ya uthibitisho wa mtu binafsi na duka.',rpc:'admin_list_verification_applications',rpcArgs:()=>({p_status:null,p_type:null,p_source:'all',p_limit:100,p_offset:0}),unwrap:'applications',cols:['source','id','user_id','full_name','verification_type','reason','status','payment_status','created_at'],actions:'verification'},
products:{title:'Bidhaa',desc:'Uangalizi wa bidhaa na listings za marketplace.',table:'products',cols:['title','vendor_id','category','price','stock_quantity','is_featured','created_at']},
categories:{title:'Categories',desc:'Orodha ya categories na subcategories zilizopo.',table:'product_categories',cols:['name','slug','parent_id','sort_order','is_active','created_at']},
orders:{title:'Orders',desc:'Hali ya maagizo na malipo yanayohusiana.',table:'orders',cols:['id','buyer_id','product_id','quantity','total_price','commission_fee','status','payment_status','created_at']},
payments:{title:'Payments & Transactions',desc:'Malipo ya oda na transaction references. Uthibitisho wa payment hubaki server-side.',table:'payment_transactions',cols:['reference_code','purpose','network_code','amount','currency','status','verification_source','created_at']},
wallets:{title:'Wallet & Ledger',desc:'Salio na rekodi za ledger. Hakuna balance inayobadilishwa moja kwa moja kutoka browser.',table:'wallet_ledger',cols:['user_id','entry_type','amount','currency','reference_type','reference_id','reason','created_at']},
withdrawals:{title:'Withdrawals',desc:'Maombi ya kutoa fedha na hatua zake za review.',table:'withdrawal_requests',cols:['id','user_id','amount','currency','payout_method','status','payout_reference','created_at'],actions:'withdrawal'},
commissions:{title:'Commission Rules',desc:'Viwango vya commission vinavyotumika kwa tarehe husika.',table:'commission_rules',cols:['name','scope','scope_id','rate','is_active','effective_from','effective_until']},
delivery:{title:'Delivery Management',desc:'Providers, maeneo na viwango vya usafirishaji.',table:'delivery_pricing',cols:['country','region','district','ward','zone_name','delivery_type','base_fee','minimum_fee','currency','is_active']},
disputes:{title:'Disputes',desc:'Migogoro ya oda, ushahidi na maamuzi yaliyorekodiwa.',table:'transaction_disputes',cols:['case_number','order_id','buyer_id','seller_id','issue_type','amount','currency','status','created_at']},
support:{title:'Support Tickets',desc:'Tiketi za msaada na majibu ya timu ya usimamizi.',table:'support_tickets',cols:['id','user_id','customer_name','category','message','status','admin_reply','created_at']},
promotions:{title:'Coupons & Promotions',desc:'Misimbo ya punguzo na masharti yake.',table:'coupons',cols:['code','discount_type','discount_value','min_order_amount','usage_limit','usage_count','starts_at','expires_at','status']},
rewards:{title:'ZUNE Rewards',desc:'Simamia pointi, referral bonuses na akaunti za zawadi za wanunuzi.',rewards:true},
announcements:{title:'Announcements',desc:'Matangazo yaliyohifadhiwa kwenye mfumo.',table:'admin_announcements',cols:['title','audience','display_type','priority','status','created_at','expires_at']},
notifications:{title:'Notifications',desc:'Taarifa za ndani ya admin na hali ya usomaji.',table:'admin_notifications',cols:['event_type','title','message','type','priority','is_read','target_page','created_at']},
reports:{title:'Reports & Analytics',desc:'Muhtasari unaotokana na takwimu halisi za Supabase.',report:true},
settings:{title:'Marketplace Settings',desc:'Mipangilio ya admin inayobadilishwa kupitia RPC yenye audit trail.',settings:true},
security:{title:'Security Center',desc:'Matukio ya usalama na hali ya sera za database.',table:'security_events',cols:['event_type','severity','source','user_id','occurred_at']},
audit:{title:'Activity & Audit Logs',desc:'Rekodi za matendo ya admin; ukurasa huu ni wa kusoma tu.',table:'admin_activity_logs',cols:['actor_id','action','target_type','target_id','reason','result','created_at']},
'admin-account':{title:'Admin Account',desc:'Taarifa za akaunti ya Admin Mkuu na session ya sasa.',account:true},
ai:{title:'ZUNE AI Control Center',desc:'Configuration na matumizi ya AI. Hakuna model provider key inayoonyeshwa.',table:'ai_usage_logs',cols:['feature','model','input_tokens','output_tokens','estimated_cost','status','created_at']},
health:{title:'System Health',desc:'Matokeo ya health checks yaliyorekodiwa. Hali isiyopimwa haionyeshwi kama healthy.',table:'system_health_logs',cols:['component','status','latency_ms','details','checked_at']},
database:{title:'Database Monitoring',desc:'Taarifa za schema zinazoweza kusomwa kwa ruhusa ya admin.',table:'admin_export_logs',cols:['module','format','row_count','status','created_at']},
backup:{title:'Backup & Recovery',desc:'Historia ya backup/recovery iliyorekodiwa. Uendeshaji wa backup hufanyika Supabase Dashboard/CLI.',table:'backup_recovery_logs',cols:['operation','status','reference','details','performed_by','created_at']},
'api-management':{title:'API Management',desc:'Kituo cha ufuatiliaji na usimamizi wa API za ZUNE.',apiManagement:true}
};
let current='dashboard',rows=[],page=0,query='',pendingAction=null,profile=null;
const notify=(m)=>{const t=$('toast');t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2800)};
const fmt=v=>{if(v===null||v===undefined)return '—';if(typeof v==='boolean')return v?'Ndiyo':'Hapana';if(typeof v==='object')return JSON.stringify(v);if(typeof v==='string'&&/^\d{4}-\d\d-\d\dT/.test(v))return new Date(v).toLocaleString('sw-TZ');return String(v)};
const pill=v=>{const s=String(v??'unknown').toLowerCase(),c=/active|approved|paid|completed|resolved|verified|success|healthy/.test(s)?'good':/pending|review|processing|submitted|warning|degraded/.test(s)?'warn':/reject|failed|suspend|cancel|blocked|down|critical/.test(s)?'bad':'info';return `<span class="pill ${c}">${esc(v)}</span>`};
function showNotice(m){$('appNotice').hidden=!m;$('appNotice').textContent=m||''}
function nav(){ $('mainNav').innerHTML=groups.map(([g,items])=>`<div class="nav-group"><div class="nav-caption">${g}</div>${items.map(([id,label,ico])=>`<a class="nav-link" href="#${id}" data-page="${id}"><span class="ico">${ico}</span>${label}</a>`).join('')}</div>`).join('');$('mainNav').querySelectorAll('[data-page]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();go(a.dataset.page)})); }
function go(id){current=modules[id]||id==='dashboard'?id:'dashboard';location.hash=current;$('pageTitle').textContent=current==='dashboard'?'Dashboard':modules[current]?.title||'Dashboard';$('mainNav').querySelectorAll('[data-page]').forEach(a=>a.classList.toggle('active',a.dataset.page===current));$('sidebar').classList.remove('open');$('scrim').classList.remove('show');render();}
function head(title,desc,button=''){return `<div class="page-head"><div><h2>${esc(title)}</h2><p>${esc(desc)}</p></div>${button}</div>`}
function metric(label,val,sub='Takwimu za database'){return `<article class="metric"><span>${esc(label)}</span><strong>${esc(fmt(val))}</strong><small>${esc(sub)}</small></article>`}
async function rpc(name,args={}){const {data,error}=await db().rpc(name,args);if(error)throw error;return data}
async function loadDashboard(){const d=await rpc('admin_dashboard_overview');const cards=[['Watumiaji',d.users_total],['Buyers',d.buyers_total],['Sellers',d.sellers_total],['Seller applications pending',d.seller_applications_pending],['Bidhaa',d.products_total],['Orders pending',d.orders_pending],['Orders completed',d.orders_completed],['Payments pending',d.payments_pending],['Gross completed orders',`TZS ${Number(d.gross_completed_orders_tzs||0).toLocaleString()}`],['Commission earned',`TZS ${Number(d.commission_completed_tzs||0).toLocaleString()}`],['Wallet liabilities',`TZS ${Number(d.wallet_balances_tzs||0).toLocaleString()}`],['Withdrawals pending',d.withdrawals_pending],['Open disputes',d.disputes_open],['Open support tickets',d.support_open],['Verified individuals',d.verified_individuals_total],['Verified stores',d.verified_stores_total]];$('pageContent').innerHTML=head('Dashboard','Muhtasari wa ZUNE Marketplace kutoka database halisi.')+`<div class="metrics">${cards.map(x=>metric(...x)).join('')}</div><div class="grid2"><div class="panel"><h3>Hali ya mfumo</h3><p class="status-line"><span class="live-dot"></span> Supabase session imethibitishwa.</p><p class="muted">Takwimu zimetolewa: ${esc(fmt(d.generated_at))}</p><p class="muted">Commission rate ya sasa: ${d.commission_rate_global==null?'Haijawekwa':(Number(d.commission_rate_global)*100)+'%'}</p></div><div class="panel"><h3>Vitu vinavyohitaji uangalizi</h3><p>Maombi ya seller: <b>${esc(d.seller_applications_pending)}</b></p><p>Malipo yanayosubiri: <b>${esc(d.payments_pending)}</b></p><p>Withdrawals: <b>${esc(d.withdrawals_pending)}</b></p><p>Disputes: <b>${esc(d.disputes_open)}</b></p></div></div>`;}
function getRows(data,key){if(Array.isArray(data))return data;if(key&&Array.isArray(data?.[key]))return data[key];if(Array.isArray(data?.data))return data.data;return data&&typeof data==='object'?[data]:[]}

async function loadPromotions(){
  const [overview,couponResult,promoResult,storeResult,productResult]=await Promise.all([
    rpc('zune_admin_marketing_overview'),
    db().from('coupons').select('id,code,description,discount_type,discount_value,min_order_amount,max_discount_amount,usage_limit,usage_count,starts_at,expires_at,status,funding_source,budget_amount,budget_spent,eligible_store_ids,eligible_product_ids').order('created_at',{ascending:false}).limit(150),
    db().from('seller_promotions').select('id,store_id,seller_id,title,description,discount_type,discount_value,starts_at,expires_at,status,admin_note,created_at').order('created_at',{ascending:false}).limit(150),
    db().from('stores').select('id,store_name,owner_id').eq('is_active',true).order('store_name'),
    db().from('products').select('id,title,vendor_id').eq('moderation_status','approved').is('removed_at',null).order('title').limit(500)
  ]);
  for(const r of [couponResult,promoResult,storeResult,productResult])if(r.error)throw r.error;
  const coupons=couponResult.data||[],promos=promoResult.data||[],stores=storeResult.data||[],products=productResult.data||[];
  const storeNames=new Map(stores.map(x=>[x.id,x.store_name]));
  const money=v=>'TZS '+Number(v||0).toLocaleString('en-TZ',{maximumFractionDigits:2});
  const discount=p=>p.discount_type==='percentage'?Number(p.discount_value)+'%':money(p.discount_value);
  const couponRows=coupons.map(c=>'<tr><td><b>'+esc(c.code)+'</b><div class="muted small">'+esc(c.funding_source||'legacy')+'</div></td><td>'+esc(discount(c))+'</td><td>'+esc((c.eligible_store_ids||[]).length?c.eligible_store_ids.length+' maduka':'Maduka yote')+' · '+esc((c.eligible_product_ids||[]).length)+' bidhaa</td><td>'+esc(c.funding_source==='zune_commission'?money(c.budget_spent)+' / '+money(c.budget_amount):'—')+'</td><td>'+esc(fmt(c.starts_at))+' — '+esc(c.expires_at?fmt(c.expires_at):'Hakuna mwisho')+'</td><td>'+esc(c.usage_count)+' / '+esc(c.usage_limit??'∞')+'</td><td>'+pill(c.status)+'</td></tr>').join('');
  const promoRows=promos.map(p=>{
    const actions=['pending_approval','changes_requested','approved'].includes(p.status);
    return '<tr><td><b>'+esc(storeNames.get(p.store_id)||p.store_id)+'</b></td><td><b>'+esc(p.title)+'</b><div class="muted small">'+esc(p.description||'')+'</div></td><td>'+esc(discount(p))+'</td><td>'+esc(fmt(p.starts_at))+' — '+esc(fmt(p.expires_at))+'</td><td>'+pill(p.status)+(p.admin_note?'<div class="muted small">'+esc(p.admin_note)+'</div>':'')+'</td><td>'+(actions?'<div class="action-row"><button class="btn primary" data-promo-review="approved" data-id="'+esc(p.id)+'">Idhinisha</button><button class="btn secondary" data-promo-review="changes_requested" data-id="'+esc(p.id)+'">Omba marekebisho</button><button class="btn danger" data-promo-review="rejected" data-id="'+esc(p.id)+'">Kataa</button></div>':'—')+'</td></tr>';
  }).join('');
  const storeOptions=stores.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.store_name)+'</option>').join('');
  const productOptions=products.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.title)+' · '+esc(storeNames.get(x.vendor_id)||'Duka')+'</option>').join('');
  $('pageContent').innerHTML=head('Coupons & Promotions','Simamia coupon zinazofadhiliwa na commission ya ZUNE na pitia maombi ya promotion ya wauzaji.')+
  '<div class="metrics">'+metric('Salio la marketing wallet',money(overview?.available_balance),'Fedha zinazoweza kutumika')+metric('Commission iliyokusanywa',money(overview?.lifetime_commission),'Mapato ya commission')+metric('Bajeti iliyotumika',money(overview?.coupon_spent),'Coupon za ZUNE')+metric('Campaign active',overview?.active_campaigns??0,'Coupon za platform')+'</div>'+
  '<div class="grid2"><section class="panel"><h3>Tengeneza ZUNE coupon</h3><p class="muted">Bajeti itakatwa kwenye marketing wallet kupitia RPC salama ya backend. Hakuna gateway inayohitajika hapa.</p>'+
  '<form id="adminCouponForm"><label class="field">Coupon code<input name="code" required minlength="3" maxlength="40" pattern="[A-Za-z0-9_-]+" placeholder="ZUNEWEEKEND"></label>'+
  '<label class="field">Maelezo<input name="description" maxlength="500"></label>'+
  '<div class="grid2"><label class="field">Aina ya punguzo<select name="discount_type"><option value="percentage">Asilimia (%)</option><option value="fixed">Kiasi (TZS)</option></select></label><label class="field">Kiwango cha punguzo<input name="discount_value" type="number" min="0.01" step="0.01" required></label></div>'+
  '<div class="grid2"><label class="field">Order ya chini (TZS)<input name="min_order_amount" type="number" min="0" step="0.01" value="0"></label><label class="field">Punguzo la juu (TZS)<input name="max_discount_amount" type="number" min="0.01" step="0.01"></label></div>'+
  '<div class="grid2"><label class="field">Matumizi yote<input name="usage_limit" type="number" min="1" step="1"></label><label class="field">Kikomo kwa mteja<input name="max_per_buyer" type="number" min="1" step="1"></label></div>'+
  '<div class="grid2"><label class="field">Inaanza<input name="starts_at" type="datetime-local" required></label><label class="field">Inaisha (hiari)<input name="expires_at" type="datetime-local"></label></div>'+
  '<label class="field">Bajeti (TZS)<input name="budget_amount" type="number" min="1" step="0.01" required></label>'+
  '<label class="field">Maduka yanayostahili<select name="store_ids" multiple size="4">'+storeOptions+'</select><small class="muted">Usipochagua duka, coupon itahusu maduka yote.</small></label>'+
  '<label class="field">Bidhaa maalum (hiari)<select name="product_ids" multiple size="5">'+productOptions+'</select></label>'+
  '<div class="toolbar"><button class="btn primary" type="submit" id="createCouponBtn">Tengeneza coupon</button><button class="btn ghost" type="reset">Futa</button></div><p id="couponFormMessage" class="muted small" aria-live="polite"></p></form></section>'+
  '<section class="panel"><div class="page-head"><div><h3>Muhtasari wa fedha</h3><p>Ufadhili wa coupon za ZUNE hutoka kwenye commission iliyokusanywa.</p></div><button class="btn ghost" id="refreshPromotions">Refresh</button></div>'+
  '<p>Salio linalopatikana: <b>'+esc(money(overview?.available_balance))+'</b></p><p>Jumla ya commission: <b>'+esc(money(overview?.lifetime_commission))+'</b></p><p>Coupon zilizotumika: <b>'+esc(money(overview?.coupon_spent))+'</b></p><p class="muted small">Mfumo wa coupon unaendelea kufanya kazi hata kabla gateway ya malipo haijaunganishwa; uthibitisho wa malipo ya oda unabaki upande wa backend.</p></section></div>'+
  '<section class="panel"><div class="page-head"><div><h3>Coupon za Marketplace</h3><p>Coupon za platform na za wauzaji.</p></div><span class="pill">'+coupons.length+' records</span></div><div class="table-wrap"><table><thead><tr><th>Code</th><th>Punguzo</th><th>Walengwa</th><th>Bajeti / matumizi</th><th>Muda</th><th>Matumizi</th><th>Hali</th></tr></thead><tbody>'+(couponRows||'<tr><td colspan="7" class="empty">Hakuna coupon.</td></tr>')+'</tbody></table></div></section>'+
  '<section class="panel"><div class="page-head"><div><h3>Maombi ya Seller Promotions</h3><p>Idhinisha, omba marekebisho au kataa kwa sababu iliyoandikwa.</p></div><span class="pill">'+promos.length+' records</span></div><div class="table-wrap"><table><thead><tr><th>Duka</th><th>Promotion</th><th>Punguzo</th><th>Muda</th><th>Hali / maelezo</th><th>Vitendo</th></tr></thead><tbody>'+(promoRows||'<tr><td colspan="6" class="empty">Hakuna maombi ya promotion.</td></tr>')+'</tbody></table></div></section>';
  const form=$('adminCouponForm');
  const localDate=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
  form.elements.starts_at.value=localDate();
  $('refreshPromotions').onclick=()=>render();
  form.onsubmit=async e=>{
    e.preventDefault();const b=$('createCouponBtn'),msg=$('couponFormMessage');if(b.disabled)return;
    const fd=new FormData(form),starts=String(fd.get('starts_at')||''),expires=String(fd.get('expires_at')||'');
    const toIso=v=>v?new Date(v).toISOString():null;
    const numberOrNull=k=>String(fd.get(k)||'').trim()===''?null:Number(fd.get(k));
    if(!starts||!Number.isFinite(Date.parse(starts))||(expires&&(!Number.isFinite(Date.parse(expires))||Date.parse(expires)<=Date.parse(starts)))){msg.textContent='Tarehe za coupon si sahihi.';return}
    const storesSelected=[...form.elements.store_ids.selectedOptions].map(x=>x.value),productsSelected=[...form.elements.product_ids.selectedOptions].map(x=>x.value);
    const args={p_code:String(fd.get('code')).trim().toUpperCase(),p_description:String(fd.get('description')||'').trim()||null,p_discount_type:String(fd.get('discount_type')),p_discount_value:Number(fd.get('discount_value')),p_min_order_amount:Number(fd.get('min_order_amount')||0),p_max_discount_amount:numberOrNull('max_discount_amount'),p_usage_limit:numberOrNull('usage_limit'),p_max_per_buyer:numberOrNull('max_per_buyer'),p_starts_at:toIso(starts),p_expires_at:toIso(expires),p_budget_amount:Number(fd.get('budget_amount')),p_store_ids:storesSelected,p_product_ids:productsSelected};
    if(!Number.isFinite(args.p_discount_value)||args.p_discount_value<=0||!Number.isFinite(args.p_budget_amount)||args.p_budget_amount<=0){msg.textContent='Weka punguzo na bajeti sahihi.';return}
    b.disabled=true;b.textContent='Inahifadhi...';msg.textContent='Inahifadhi coupon kupitia backend...';
    try{const result=await rpc('zune_admin_create_platform_coupon',args);if(!result?.success)throw new Error('Backend haikuthibitisha kutengenezwa kwa coupon.');notify('Coupon '+result.code+' imetengenezwa.');await loadPromotions()}catch(err){msg.textContent=err.message||'Imeshindikana kutengeneza coupon.';notify(msg.textContent)}finally{b.disabled=false;b.textContent='Tengeneza coupon'}
  };
  $('pageContent').querySelectorAll('[data-promo-review]').forEach(b=>b.onclick=async()=>{
    const note=prompt('Andika sababu/maelezo ya uamuzi (angalau herufi 5):');if(note===null)return;if(note.trim().length<5){notify('Maelezo lazima yawe na herufi 5 au zaidi.');return}
    b.disabled=true;try{const result=await rpc('admin_review_seller_promotion',{p_promotion_id:b.dataset.id,p_decision:b.dataset.promoReview,p_note:note.trim()});notify('Uamuzi umehifadhiwa: '+(result?.status||b.dataset.promoReview));await loadPromotions()}catch(err){notify('Imeshindikana: '+(err.message||err));b.disabled=false}
  });
}

async function loadModule(id){const m=modules[id];if(!m)return;if(id==='promotions'){await loadPromotions();return;}if(id==='rewards'){await loadRewards();return;}if(id==='backup'){await loadBackup();return}if(m.apiManagement){await loadApiManagement();return}if(id==='announcements'){await loadAnnouncements();return}if(m.report){await loadReports();return}if(m.settings){await loadSettings();return}if(m.account){loadAccount();return}
let data;if(m.rpc){data=await rpc(m.rpc,m.rpcArgs());rows=getRows(data,m.unwrap)}else{const {data:d,error}=await db().from(m.table).select('*').order(m.cols.includes('created_at')?'created_at':m.cols[m.cols.length-1],{ascending:false}).limit(250);if(error)throw error;rows=d||[]}
page=0;renderTable(id,m,rows);
}
function renderTable(id,m,data){const cols=m.cols;const actions=m.actions;const htmlRows=data.map((r,i)=>`<tr data-index="${i}">${cols.map(k=>`<td>${/status|severity|is_active|is_verified/.test(k)?pill(r[k]):esc(fmt(r[k]))}</td>`).join('')}${actions?`<td>${actionButtons(actions,r)}</td>`:''}<td><button class="btn ghost" data-detail="${i}">Maelezo</button></td></tr>`).join('');$('pageContent').innerHTML=head(m.title,m.desc,`<button class="btn secondary" id="exportBtn">Pakua CSV</button>`)+`<div class="panel"><div class="toolbar"><input id="tableSearch" placeholder="Tafuta kwenye ${esc(m.title)}…"><select id="statusFilter"><option value="">Status zote</option><option>pending</option><option>approved</option><option>rejected</option><option>active</option><option>suspended</option><option>paid</option></select><button class="btn ghost" id="refreshBtn">Refresh</button></div><div class="table-wrap"><table><thead><tr>${cols.map(k=>`<th>${esc(k.replaceAll('_',' '))}</th>`).join('')}${actions?'<th>Kitendo</th>':''}<th>Maelezo</th></tr></thead><tbody id="tableBody">${htmlRows||`<tr><td colspan="${cols.length+2}" class="empty">Hakuna rekodi zilizopatikana.</td></tr>`}</tbody></table></div><div class="pagination"><span id="rowCount">${data.length} records (max 250)</span><span>Data inategemea ruhusa za RLS</span></div></div>`;
$('tableSearch').addEventListener('input',filterRows);$('statusFilter').addEventListener('change',filterRows);$('refreshBtn').onclick=()=>render();$('exportBtn').onclick=()=>exportCsv(data,m.title);$('tableBody').querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>detail(data[Number(b.dataset.detail)]));$('tableBody').querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>action(b.dataset.action,data[Number(b.dataset.index)]));}
function actionButtons(type,r){if(type==='user')return `<button class="btn ${r.account_status==='suspended'?'secondary':'danger'}" data-action="${r.account_status==='suspended'?'user-active':'user-suspend'}" data-index="${rows.indexOf(r)}">${r.account_status==='suspended'?'Rejesha':'Simamisha'}</button>`;if(type==='seller')return `<button class="btn primary" data-action="seller-approve" data-index="${rows.indexOf(r)}" ${r.status!=='pending'?'disabled':''}>Approve Seller</button>`;if(type==='verification')return `<button class="btn primary" data-action="verification-approve" data-index="${rows.indexOf(r)}" ${r.status!=='pending'?'disabled':''}>Approve</button> <button class="btn danger" data-action="verification-reject" data-index="${rows.indexOf(r)}" ${r.status!=='pending'?'disabled':''}>Reject</button>`;if(type==='withdrawal')return `<button class="btn secondary" data-action="withdrawal-review" data-index="${rows.indexOf(r)}" ${['paid','rejected'].includes(r.status)?'disabled':''}>Review</button>`;return ''}
function filterRows(){const q=$('tableSearch').value.toLowerCase(),s=$('statusFilter').value;let shown=0;$('tableBody').querySelectorAll('tr[data-index]').forEach(tr=>{const r=rows[Number(tr.dataset.index)],match=JSON.stringify(r).toLowerCase().includes(q)&&(!s||String(r.status||r.account_status||'').toLowerCase()===s);tr.hidden=!match;if(match)shown++});$('rowCount').textContent=`${shown} records zinazoonekana / ${rows.length} zilizopakiwa`}
function detail(r){$('modalTitle').textContent='Maelezo ya rekodi';$('modalText').textContent='Taarifa kamili ya rekodi iliyochaguliwa.';$('modalReason').parentElement.hidden=true;$('modalExtraLabel').hidden=true;$('modalConfirm').hidden=true;$('modal').hidden=false;$('modal').querySelector('.modal-card').insertAdjacentHTML('beforeend',`<pre class="detail" id="detailJson">${esc(JSON.stringify(r,null,2))}</pre>`)}
function closeModal(){ $('modal').hidden=true;$('modalReason').parentElement.hidden=false;$('modalExtraLabel').hidden=true;$('modalConfirm').hidden=false;$('detailJson')?.remove();pendingAction=null }
function action(kind,r){pendingAction={kind,row:r};$('modalTitle').textContent='Thibitisha kitendo cha Admin Mkuu';$('modalText').textContent=({ 'user-suspend':'Akaunti itasimamishwa kupitia RPC ya backend.','user-active':'Akaunti itarejeshwa kuwa active kupitia RPC ya backend.','seller-approve':'Maombi yataidhinishwa na role kubadilishwa na backend.','verification-approve':'Uthibitisho utaidhinishwa kupitia RPC ya backend.','verification-reject':'Maombi ya verification yatakataliwa kupitia RPC ya backend.','withdrawal-review':'Chagua hatua ya withdrawal kwenye sehemu ya ziada.'})[kind]||'Thibitisha kitendo.';$('modalReason').value='';$('modalExtraLabel').hidden=kind!=='withdrawal-review';$('modalExtraLabel').querySelector('input').value=kind==='withdrawal-review'?'under_review':'';$('modalExtraLabel').querySelector('input').placeholder='under_review / approved / processing / paid / rejected';$('modal').hidden=false}
async function confirmAction(){const a=pendingAction;if(!a)return;const reason=$('modalReason').value.trim();if(reason.length<5){notify('Andika sababu yenye angalau herufi 5.');return}const r=a.row;let result;try{if(a.kind==='user-suspend'||a.kind==='user-active')result=await rpc('admin_set_user_status',{target_user_id:r.id,new_status:a.kind==='user-suspend'?'suspended':'active',action_reason:reason});else if(a.kind==='seller-approve')result=await rpc('approve_seller_application',{p_application_id:r.id});else if(a.kind.startsWith('verification-'))result=await rpc('admin_review_verification_application',{p_application_id:r.id,p_source:r.source||'application',p_decision:a.kind.endsWith('approve')?'approved':'rejected',p_reason:reason});else if(a.kind==='withdrawal-review'){const status=$('modalExtra').value.trim();if(!['under_review','approved','processing','paid','rejected'].includes(status)){notify('Status haikubaliki.');return}const ref=prompt('Weka payout reference ikiwa hatua ni paid (acha wazi kama haipo):')||null;result=await rpc('admin_review_withdrawal',{p_withdrawal_id:r.id,p_new_status:status,p_reason:reason,p_payout_reference:ref})}closeModal();notify('Kitendo kimekubaliwa na backend.');await render()}catch(e){notify('Imeshindikana: '+(e.message||e));}}
function exportCsv(data,title){if(!data.length){notify('Hakuna data ya kupakua.');return}const keys=Object.keys(data[0]),csv=[keys.join(','),...data.map(r=>keys.map(k=>'"'+String(typeof r[k]==='object'?JSON.stringify(r[k]):r[k]??'').replaceAll('"','""')+'"').join(','))].join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download=`zune-${title.toLowerCase().replace(/[^a-z0-9]+/g,'-')}.csv`;a.click();URL.revokeObjectURL(a.href)}

async function loadRewards(){
  const [settingsResult,accountsResult,ledgerResult,profilesResult]=await Promise.all([
    db().from('zune_reward_settings').select('id,points_per_1000_tzs,referral_bonus_points,points_redemption_enabled,points_value_tzs,max_redemption_percent,updated_at').eq('id',true).single(),
    db().from('zune_reward_accounts').select('user_id,points_balance,lifetime_points,updated_at').order('points_balance',{ascending:false}).limit(250),
    db().from('zune_reward_ledger').select('user_id,points,source_type,source_id,description,created_at').order('created_at',{ascending:false}).limit(200),
    db().from('profiles').select('id,full_name,email,zune_id').limit(1000)
  ]);
  for(const r of [settingsResult,accountsResult,ledgerResult,profilesResult])if(r.error)throw r.error;
  const setting=settingsResult.data,accounts=accountsResult.data||[],ledger=ledgerResult.data||[],profiles=new Map((profilesResult.data||[]).map(p=>[p.id,p]));
  const totalBalance=accounts.reduce((s,x)=>s+Number(x.points_balance||0),0);
  const totalLifetime=accounts.reduce((s,x)=>s+Number(x.lifetime_points||0),0);
  const money=v=>Number(v||0).toLocaleString('en-TZ',{maximumFractionDigits:2});
  const accountRows=accounts.map(a=>{const p=profiles.get(a.user_id)||{};return '<tr><td><b>'+esc(p.full_name||p.email||a.user_id)+'</b><div class="muted small">'+esc(p.zune_id||p.email||a.user_id)+'</div></td><td>'+esc(money(a.points_balance))+'</td><td>'+esc(money(a.lifetime_points))+'</td><td>'+esc(fmt(a.updated_at))+'</td></tr>'}).join('');
  const ledgerRows=ledger.map(x=>{const p=profiles.get(x.user_id)||{};return '<tr><td>'+esc(p.full_name||p.email||x.user_id)+'</td><td><b style="color:'+(x.points>0?'#70d6a8':'#f08d8e')+'">'+(x.points>0?'+':'')+esc(x.points)+'</b></td><td>'+esc(x.source_type)+'</td><td>'+esc(x.description)+'</td><td>'+esc(fmt(x.created_at))+'</td></tr>'}).join('');
  $('pageContent').innerHTML=head('ZUNE Rewards Management','Udhibiti wa pointi za wanunuzi na bonasi za referrals. Pointi hutolewa na backend baada ya oda kuwa Completed.')+
  '<div class="metrics">'+metric('Reward accounts',accounts.length,'Wanunuzi wenye akaunti ya pointi')+metric('Points in circulation',money(totalBalance),'Salio la pointi kwa sasa')+metric('Lifetime points issued',money(totalLifetime),'Jumla ya pointi zilizowahi kutolewa')+metric('Ledger entries',ledger.length,'Rekodi 200 za mwisho')+'</div>'+
  '<div class="grid2"><section class="panel"><h3>Reward programme settings</h3><p class="muted">Mabadiliko yanatumika kwenye oda zitakazokamilika baada ya kuhifadhi. Pointi za oda zilizopita hazibadilishwi.</p><form id="rewardSettingsForm"><label class="field">Points kwa kila TZS 1,000<input name="points_per_1000_tzs" type="number" min="0" max="1000" step="0.01" value="'+esc(setting.points_per_1000_tzs)+'" required></label><label class="field">Referral bonus points<input name="referral_bonus_points" type="number" min="0" max="100000" step="1" value="'+esc(setting.referral_bonus_points)+'" required></label><label class="field">Points redemption imewezeshwa<input name="points_redemption_enabled" type="checkbox" '+(setting.points_redemption_enabled?'checked':'')+'></label><label class="field">Thamani ya pointi moja (TZS)<input name="points_value_tzs" type="number" min="0" max="100000" step="0.01" value="'+esc(setting.points_value_tzs||0)+'" required></label><label class="field">Kikomo cha kutumia points kwa oda (%)<input name="max_redemption_percent" type="number" min="0" max="100" step="0.01" value="'+esc(setting.max_redemption_percent||0)+'" required></label><label class="field">Sababu ya mabadiliko<input name="reason" minlength="5" maxlength="500" required placeholder="Eleza sababu ya kubadilisha sera"></label><button class="btn primary" id="saveRewardSettings">Hifadhi mipangilio</button><p class="muted small">Thamani ya sasa ya earning rate: '+esc(setting.points_per_1000_tzs)+' point(s) kwa TZS 1,000. Referral bonus: '+esc(setting.referral_bonus_points)+' points.</p></form></section><section class="panel"><h3>Reward rules & safeguards</h3><p>• Points hutolewa mara moja tu oda inapobadilika kuwa <b>Completed</b>.</p><p>• Oda zilizofutwa hazipati points.</p><p>• Referral bonus hutolewa baada ya oda ya kwanza ya rafiki kukamilika.</p><p>• Ledger huhifadhi kila credit kwa reference ya oda ili kuzuia duplicate awards.</p><p>• Admin anaweza kubadilisha earning rate na referral bonus; mabadiliko yanahifadhiwa kwenye Admin Activity Log.</p><p class="muted small">Points redemption inaweza kuwashwa hapa baada ya kuweka thamani ya pointi na kikomo cha matumizi. Cashback bado inahitaji utaratibu wa funding na wallet ledger kabla ya kuanzishwa.</p></section></div>'+
  '<section class="panel"><div class="page-head"><div><h3>Reward Accounts</h3><p>Wanunuzi wenye salio la pointi.</p></div><button class="btn ghost" id="refreshRewards">Refresh</button></div><div class="table-wrap"><table><thead><tr><th>Buyer</th><th>Available points</th><th>Lifetime points</th><th>Updated</th></tr></thead><tbody>'+(accountRows||'<tr><td colspan="4" class="empty">Hakuna reward accounts bado.</td></tr>')+'</tbody></table></div></section>'+
  '<section class="panel"><h3>Points Ledger</h3><p class="muted">Mabadiliko ya pointi yanayoonekana kwenye ledger; hakuna salio linalobadilishwa kutoka browser.</p><div class="table-wrap"><table><thead><tr><th>Buyer</th><th>Points</th><th>Source</th><th>Description</th><th>Date</th></tr></thead><tbody>'+(ledgerRows||'<tr><td colspan="5" class="empty">Hakuna ledger entries.</td></tr>')+'</tbody></table></div></section>';
  $('refreshRewards').onclick=()=>render();
  $('rewardSettingsForm').onsubmit=async e=>{
    e.preventDefault();const form=e.currentTarget,fd=new FormData(form),button=$('saveRewardSettings');
    const points=Number(fd.get('points_per_1000_tzs')),bonus=Number(fd.get('referral_bonus_points')),pointValue=Number(fd.get('points_value_tzs')),maxPercent=Number(fd.get('max_redemption_percent')),redemptionEnabled=fd.get('points_redemption_enabled')==='on',reason=String(fd.get('reason')||'').trim();
    if(!Number.isFinite(points)||points<0||points>1000||!Number.isInteger(bonus)||bonus<0||bonus>100000||!Number.isFinite(pointValue)||pointValue<0||pointValue>100000||!Number.isFinite(maxPercent)||maxPercent<0||maxPercent>100||(redemptionEnabled&&(pointValue<=0||maxPercent<=0))||reason.length<5){notify('Thamani au sababu si sahihi.');return}
    button.disabled=true;button.textContent='Inahifadhi…';
    try{
      const {data:authData,error:authError}=await db().auth.getUser();if(authError)throw authError;
      const {error}=await db().from('zune_reward_settings').update({points_per_1000_tzs:points,referral_bonus_points:bonus,points_redemption_enabled:redemptionEnabled,points_value_tzs:pointValue,max_redemption_percent:maxPercent,updated_at:new Date().toISOString()}).eq('id',true);
      if(error)throw error;
      const {error:logError}=await db().from('admin_activity_logs').insert({actor_id:authData.user.id,action:'update_zune_reward_settings',target_type:'zune_reward_settings',target_id:'true',reason,details:{before:{points_per_1000_tzs:setting.points_per_1000_tzs,referral_bonus_points:setting.referral_bonus_points,points_redemption_enabled:setting.points_redemption_enabled,points_value_tzs:setting.points_value_tzs,max_redemption_percent:setting.max_redemption_percent},after:{points_per_1000_tzs:points,referral_bonus_points:bonus,points_redemption_enabled:redemptionEnabled,points_value_tzs:pointValue,max_redemption_percent:maxPercent}},result:'success'});
      if(logError)throw logError;
      notify('Reward settings zimehifadhiwa na kuandikwa kwenye Admin Activity Log.');await loadRewards();
    }catch(err){notify('Imeshindikana kuhifadhi: '+(err.message||err));}
    finally{button.disabled=false;button.textContent='Hifadhi mipangilio';}
  };
}
async function loadAnnouncements(){
  let history=[];
  const {data,error}=await db().from('admin_announcements').select('id,title,message,audience,display_type,priority,status,created_at,expires_at').eq('display_type','notification').order('created_at',{ascending:false}).limit(100);
  if(error)throw error;
  history=data||[];
  const audienceLabel=v=>v==='buyers'?'Wateja':v==='vendors'?'Wauzaji':'Wote';
  const priorityLabel=v=>({low:'Chini',normal:'Kawaida',high:'Juu',urgent:'Dharura'}[v]||v);
  const rowsHtml=history.map(a=>`<tr><td><b>${esc(a.title)}</b><div class="muted small">${esc(a.message)}</div></td><td>${esc(audienceLabel(a.audience))}</td><td>${esc(priorityLabel(a.priority))}</td><td>${pill(a.status)}</td><td>${esc(fmt(a.created_at))}</td><td>${esc(a.expires_at?fmt(a.expires_at):'Hakuna')}</td></tr>`).join('');
  $('pageContent').innerHTML=head('Matangazo kwa Watumiaji','Tuma taarifa rasmi kupitia kengele ya Notification. Mfumo huu ni wa matangazo ya notification pekee.')+
  `<div class="grid2">
    <div class="panel">
      <h3>Tuma tangazo jipya</h3>
      <p class="muted">Chagua kundi la wapokeaji. Kila akaunti hai itapokea notification yake binafsi.</p>
      <form id="announcementForm">
        <label class="field">Walengwa
          <select name="audience" required>
            <option value="all">Wote — Wauzaji na Wateja</option>
            <option value="vendors">Wauzaji pekee</option>
            <option value="buyers">Wateja pekee</option>
          </select>
        </label>
        <div class="grid2">
          <label class="field">Kichwa (Kiswahili)<input name="title_sw" maxlength="160" required></label>
          <label class="field">Title (English)<input name="title_en" maxlength="160" placeholder="Optional — Kiswahili will be used if blank"></label>
        </div>
        <label class="field">Ujumbe (Kiswahili)<textarea name="body_sw" rows="4" maxlength="3000" required></textarea></label>
        <label class="field">Message (English)<textarea name="body_en" rows="3" maxlength="3000" placeholder="Optional — Kiswahili will be used if blank"></textarea></label>
        <div class="grid2">
          <label class="field">Kipaumbele
            <select name="priority"><option value="normal">Kawaida</option><option value="low">Chini</option><option value="high">Juu</option><option value="urgent">Dharura</option></select>
          </label>
          <label class="field">Tangazo liishe lini (hiari)<input type="datetime-local" name="expires_at"></label>
        </div>
        <label class="field">Kiungo cha kufungua (hiari)<input name="action_url" type="url" maxlength="1000" placeholder="https://..."></label>
        <div class="toolbar"><button class="btn primary" id="sendAnnouncement" type="submit">Tuma Notification</button><button class="btn ghost" type="reset">Futa fomu</button></div>
        <p class="muted small">Tangazo litaonekana ndani ya Notifications. Halitawekwa kwenye Sponsored Ads wala promotional slides.</p>
      </form>
    </div>
    <div class="panel">
      <h3>Namna ya usambazaji</h3>
      <p><b>Wateja:</b> akaunti zenye role ya buyer.</p>
      <p><b>Wauzaji:</b> akaunti zenye role ya vendor.</p>
      <p><b>Wote:</b> buyer na vendor wote wenye akaunti hai.</p>
      <p><b>Usalama:</b> ruhusa ya kutuma inathibitishwa na Supabase; Admin Mkuu pekee ndiye anayeruhusiwa.</p>
      <p class="muted">Kila notification ina hali yake ya kusomwa na muda wake wa kutumwa.</p>
    </div>
  </div>
  <div class="panel">
    <div class="page-head"><div><h3>Historia ya matangazo</h3><p>Matangazo ya notification pekee — Sponsored Ads hazijumuishwi.</p></div><button class="btn ghost" id="refreshAnnouncements">Refresh</button></div>
    <div class="table-wrap"><table><thead><tr><th>Kichwa na ujumbe</th><th>Walengwa</th><th>Kipaumbele</th><th>Hali</th><th>Tarehe</th><th>Inaisha</th></tr></thead><tbody>${rowsHtml||'<tr><td colspan="6" class="empty">Bado hakuna tangazo lililotumwa.</td></tr>'}</tbody></table></div>
    <p class="muted small">${history.length} matangazo ya mwisho (kiwango cha juu 100).</p>
  </div>`;
  $('refreshAnnouncements').onclick=()=>render();
  $('announcementForm').onsubmit=async e=>{
    e.preventDefault();
    const form=e.currentTarget,button=$('sendAnnouncement'),fd=new FormData(form);
    button.disabled=true;button.textContent='Inatuma…';
    try{
      const expiry=fd.get('expires_at');
      const result=await rpc('admin_publish_announcement',{
        p_title_sw:String(fd.get('title_sw')||'').trim(),
        p_body_sw:String(fd.get('body_sw')||'').trim(),
        p_audience:fd.get('audience'),
        p_title_en:String(fd.get('title_en')||'').trim()||null,
        p_body_en:String(fd.get('body_en')||'').trim()||null,
        p_priority:fd.get('priority'),
        p_expires_at:expiry?new Date(expiry).toISOString():null,
        p_action_url:String(fd.get('action_url')||'').trim()||null
      });
      notify(`Tangazo limetumwa kwa akaunti ${Number(result?.recipients||0).toLocaleString()}.`);
      form.reset();await loadAnnouncements();
    }catch(err){notify('Tangazo halikutumwa: '+(err.message||err));}
    finally{const b=$('sendAnnouncement');if(b){b.disabled=false;b.textContent='Tuma Notification';}}
  };
}

async function loadApiManagement(){
  const routes=[
    ['/v1/health','Gateway health','Gateway'],
    ['/v1/me','Identity','All signed-in roles'],
    ['/v1/services','Service registry','Admin'],
    ['/v1/checkout/quote','Checkout quotation','Buyer'],
    ['/v1/seller/overview','Seller overview','Seller'],
    ['/v1/delivery/driver/queue','Driver queue','Driver'],
    ['/v1/delivery/seller/queue','Seller delivery queue','Seller'],
    ['/v1/delivery/buyer/tracking','Buyer delivery tracking','Buyer']
  ];
  const routeOptions=routes.map(r=>'<option value="'+esc(r[0])+'">'+esc(r[0])+' — '+esc(r[1])+'</option>').join('');
  const roleOptions=['admin','buyer','vendor','driver'].map(r=>'<option value="'+r+'">'+r+'</option>').join('');
  $('pageContent').innerHTML=head('API Management','Udhibiti wa Gateway, permissions, rate limits na audit trail unaotekelezwa na server.')+
    '<div class="panel"><div class="page-head"><div><h3>API Gateway Control</h3><p id="apiGatewayMessage">Inasoma hali kutoka backend...</p></div><button class="btn secondary" id="refreshApiManagement">Refresh</button></div><div class="metrics"><article class="metric"><span>Gateway status</span><strong id="apiGatewayStatus">Inapakia...</strong><small>Server enforced</small></article><article class="metric"><span>Routes</span><strong>8</strong><small>Allowlist iliyothibitishwa</small></article><article class="metric"><span>Permissions</span><strong id="apiPermissionCount">—</strong><small>Role / route rules</small></article><article class="metric"><span>Rate limits</span><strong id="apiRateCount">—</strong><small>Limits zinazotumika</small></article></div><div class="toolbar"><input class="field-input" id="apiGatewayReason" minlength="5" maxlength="500" placeholder="Sababu ya mabadiliko (angalau herufi 5)" style="min-width:min(100%,320px)"><button class="btn danger" id="toggleApiGateway">Simamisha Gateway</button></div><p class="muted small">Kusimamisha Gateway kunazuia routes zote za API. API Management Edge Function inabaki hai ili Admin aweze kuiwasha tena.</p></div>'+
    '<div class="grid2"><div class="panel"><h3>Badilisha permissions</h3><p class="muted">Ruhusa zinakaguliwa kwa role na route kabla ya API kutekelezwa.</p><form id="apiPermissionForm"><label class="field">API Route<select name="route">'+routeOptions+'</select></label><label class="field">Role<select name="role">'+roleOptions+'</select></label><label class="field">Ruhusa<select name="enabled"><option value="true">Ruhusu</option><option value="false">Zuia</option></select></label><button class="btn primary" type="submit">Hifadhi permission</button></form></div>'+
    '<div class="panel"><h3>Rate limits</h3><p class="muted">Kikomo kinahesabiwa kwa mtumiaji na route; server hurudisha HTTP 429 kikizidi.</p><form id="apiRateForm"><label class="field">API Route<select name="route">'+routeOptions+'</select></label><label class="field">Role<select name="role">'+roleOptions+'</select></label><div class="grid2"><label class="field">Requests<input name="max_requests" type="number" min="1" max="10000" value="120" required></label><label class="field">Muda (sekunde)<input name="window_seconds" type="number" min="1" max="86400" value="60" required></label></div><button class="btn primary" type="submit">Hifadhi rate limit</button></form></div></div>'+
    '<div class="panel"><h3>Permissions zilizopo</h3><div class="table-wrap"><table><thead><tr><th>Route</th><th>Role</th><th>Hali</th><th>Imesasishwa</th></tr></thead><tbody id="apiPermissionsBody"><tr><td colspan="4">Inapakia...</td></tr></tbody></table></div></div>'+
    '<div class="panel"><h3>Rate limits zilizopo</h3><div class="table-wrap"><table><thead><tr><th>Route</th><th>Role</th><th>Kikomo</th><th>Dirisha</th><th>Hali</th></tr></thead><tbody id="apiRatesBody"><tr><td colspan="5">Inapakia...</td></tr></tbody></table></div></div>'+
    '<div class="panel"><h3>API Gateway health & service registry</h3><pre class="detail" id="apiGatewayDetails">Inasubiri...</pre><pre class="detail" id="apiServiceRegistry">Inasubiri...</pre></div>'+
    '<div class="panel"><h3>API Management Audit Log</h3><p class="muted">Kila mabadiliko ya Gateway, permission au rate limit huhifadhiwa pamoja na Admin, sababu na hali ya kabla/baada.</p><div class="table-wrap"><table><thead><tr><th>Tarehe</th><th>Admin ID</th><th>Kitendo</th><th>Route</th><th>Sababu</th></tr></thead><tbody id="apiAuditBody"><tr><td colspan="5">Inapakia...</td></tr></tbody></table></div></div>';

  const adminCall=async(action,payload={})=>{
    const {data,error}=await db().functions.invoke('zune-api-admin',{body:{action,...payload}});
    if(error)throw error;
    if(!data?.success)throw new Error(data?.error||'API Management backend haikuthibitisha kitendo.');
    return data;
  };
  const reason=()=>String($('apiGatewayReason')?.value||'').trim();
  const loadSnapshot=async()=>{
    const {data,error}=await db().functions.invoke('zune-api-admin',{body:{action:'get_config'}});
    if(error)throw error;
    if(!data?.success)throw new Error(data?.error||'Imeshindikana kusoma API configuration.');
    return data;
  };
  const renderSnapshot=async()=>{
    const snapshot=await loadSnapshot();
    const setting=snapshot.settings||{};
    const enabled=setting.gateway_enabled===true;
    $('apiGatewayStatus').textContent=enabled?'ACTIVE':'SUSPENDED';
    $('apiGatewayStatus').style.color=enabled?'#128052':'#bf3947';
    $('apiGatewayMessage').textContent=enabled?'Gateway inaruhusu maombi yanayopita permissions na rate limits.':'Gateway imesimamishwa na server. Admin controls zinaendelea kupatikana.';
    $('toggleApiGateway').textContent=enabled?'Simamisha Gateway':'Washa Gateway';
    $('toggleApiGateway').className=enabled?'btn danger':'btn primary';
    const permissions=Array.isArray(snapshot.permissions)?snapshot.permissions:[];
    const rates=Array.isArray(snapshot.rate_limits)?snapshot.rate_limits:[];
    const audits=Array.isArray(snapshot.audit_logs)?snapshot.audit_logs:[];
    $('apiPermissionCount').textContent=String(permissions.length);
    $('apiRateCount').textContent=String(rates.length);
    $('apiPermissionsBody').innerHTML=permissions.map(x=>'<tr><td><code>'+esc(x.route)+'</code></td><td>'+esc(x.role)+'</td><td>'+pill(x.enabled?'enabled':'disabled')+'</td><td>'+esc(x.updated_at?fmt(x.updated_at):'—')+'</td></tr>').join('')||'<tr><td colspan="4" class="empty">Hakuna permissions.</td></tr>';
    $('apiRatesBody').innerHTML=rates.map(x=>'<tr><td><code>'+esc(x.route)+'</code></td><td>'+esc(x.role)+'</td><td>'+esc(x.max_requests)+'</td><td>'+esc(x.window_seconds)+' sec</td><td>'+pill(x.enabled?'enabled':'disabled')+'</td></tr>').join('')||'<tr><td colspan="5" class="empty">Hakuna rate limits.</td></tr>';
    $('apiAuditBody').innerHTML=audits.map(x=>'<tr><td>'+esc(x.created_at?fmt(x.created_at):'—')+'</td><td><code>'+esc(x.actor_id||'—')+'</code></td><td>'+esc(x.action)+'</td><td><code>'+esc(x.route||'Gateway')+'</code></td><td>'+esc(x.reason)+'</td></tr>').join('')||'<tr><td colspan="5" class="empty">Bado hakuna mabadiliko yaliyorekodiwa.</td></tr>';
    const detail=$('apiGatewayDetails'),registry=$('apiServiceRegistry');
    if(!enabled){detail.textContent='Gateway imesimamishwa na Admin. Hii haiathiri Edge Function ya API Management.';registry.textContent='Service registry itapatikana baada ya Gateway kuwashwa.';return;}
    const invoke=async route=>{const {data,error}=await db().functions.invoke('zune-api-gateway',{body:{route,params:{}}});if(error)throw error;if(!data||data.ok!==true)throw new Error(data?.error?.message||'Jibu la Gateway si sahihi.');return data.data;};
    const checks=await Promise.allSettled([invoke('/v1/health'),invoke('/v1/services')]);
    detail.textContent=checks[0].status==='fulfilled'?JSON.stringify(checks[0].value,null,2):'Health check: '+(checks[0].reason?.message||checks[0].reason);
    registry.textContent=checks[1].status==='fulfilled'?JSON.stringify(checks[1].value,null,2):'Service registry: '+(checks[1].reason?.message||checks[1].reason);
  };
  $('refreshApiManagement').onclick=async()=>{try{await renderSnapshot();}catch(e){notify('Imeshindikana kusoma API controls: '+e.message);}};
  $('toggleApiGateway').onclick=async()=>{
    const current=$('apiGatewayStatus').textContent==='ACTIVE';
    const why=reason();if(why.length<5){notify('Andika sababu yenye angalau herufi 5.');return;}
    const verb=current?'kusimamisha':'kuwasha';
    if(!window.confirm('Unathibitisha '+verb+' API Gateway?'))return;
    const button=$('toggleApiGateway');button.disabled=true;
    try{await adminCall('set_gateway_enabled',{enabled:!current,reason:why});notify('Hali ya API Gateway imebadilishwa na kurekodiwa kwenye audit log.');$('apiGatewayReason').value='';await renderSnapshot();}
    catch(e){notify('Imeshindikana: '+e.message);}finally{button.disabled=false;}
  };
  $('apiPermissionForm').onsubmit=async e=>{
    e.preventDefault();const fd=new FormData(e.currentTarget),why=reason();
    if(why.length<5){notify('Andika sababu yenye angalau herufi 5.');return;}
    const button=e.currentTarget.querySelector('button[type="submit"]');button.disabled=true;
    try{await adminCall('set_permission',{route:fd.get('route'),role:fd.get('role'),enabled:fd.get('enabled')==='true',reason:why});notify('Permission imesasishwa na kuhifadhiwa kwenye audit log.');$('apiGatewayReason').value='';await renderSnapshot();}
    catch(err){notify('Permission haikubadilishwa: '+err.message);}finally{button.disabled=false;}
  };
  $('apiRateForm').onsubmit=async e=>{
    e.preventDefault();const fd=new FormData(e.currentTarget),why=reason();
    if(why.length<5){notify('Andika sababu yenye angalau herufi 5.');return;}
    const button=e.currentTarget.querySelector('button[type="submit"]');button.disabled=true;
    try{await adminCall('set_rate_limit',{route:fd.get('route'),role:fd.get('role'),max_requests:Number(fd.get('max_requests')),window_seconds:Number(fd.get('window_seconds')),reason:why});notify('Rate limit imesasishwa na kuhifadhiwa kwenye audit log.');$('apiGatewayReason').value='';await renderSnapshot();}
    catch(err){notify('Rate limit haikubadilishwa: '+err.message);}finally{button.disabled=false;}
  };
  await renderSnapshot();
}


async function loadBackup(){
  const render = async () => {
    const {data,error}=await db().functions.invoke('zune-backup',{body:{action:'list'}});
    if(error)throw error;
    if(!data?.ok)throw new Error(data?.error||'Backup history haikupatikana.');
    const items=data.backups||[];
    const rows=items.map(x=>`<tr><td>${esc(fmt(x.created_at))}</td><td>${pill(x.status)}</td><td>${esc(x.operation)}</td><td>${esc(x.reference||'—')}</td><td>${esc(fmt(x.details?.table_counts||{}))}</td><td><button class="btn secondary" data-verify="${esc(x.reference||'')}" ${!['manual_backup','scheduled_backup'].includes(x.operation)||x.status!=='completed'?'disabled':''}>Thibitisha</button></td></tr>`).join('');
    $('pageContent').innerHTML=head('ZUNE Supabase Backup Center','Logical backups zilizosimbwa; manual na automatic kila siku saa 03:00 EAT.')+`
      <div class="metrics">
        ${metric('Backup records',items.length,'Historia ya Supabase')}
        ${metric('Automatic backup','Imewezeshwa','Kila siku saa 03:00 EAT')}
        ${metric('Encryption','AES-256-GCM','Key inabaki server-side')}
        ${metric('Restore','Imelindwa','Restore ya production imefungwa')}
      </div>
      <div class="grid2">
        <div class="panel"><h3>Unda backup sasa</h3><p class="muted">Hifadhi snapshot ya jedwali zilizoorodheshwa kwenye Edge Function. Backup husimbwa kabla ya kuhifadhiwa.</p><label class="field">Sababu ya backup<input id="backupReason" minlength="5" maxlength="200" placeholder="Mfano: kabla ya mabadiliko ya mfumo"></label><button class="btn primary" id="createBackup">Anzisha Manual Backup</button><p class="muted small">Inahitaji BACKUP_ENCRYPTION_KEY kuwekwa kwenye Edge Function Secrets.</p></div>
        <div class="panel"><h3>Restore & Recovery</h3><p>Restore ya moja kwa moja kwenye production haipatikani. Kwanza tutahitaji project ya majaribio tofauti, ukaguzi wa schema na restore drill iliyothibitishwa.</p><button class="btn ghost" disabled>Restore kwenye staging — inasubiri</button></div>
      </div>
      <div class="panel"><div class="page-head"><div><h3>Backup History</h3><p class="muted">Rekodi halisi kutoka backup_recovery_logs.</p></div><button class="btn ghost" id="refreshBackups">Refresh</button></div><div class="table-wrap"><table><thead><tr><th>Tarehe</th><th>Status</th><th>Operation</th><th>Reference</th><th>Table counts</th><th>Integrity</th></tr></thead><tbody>${rows||'<tr><td colspan="6" class="empty">Bado hakuna backup.</td></tr>'}</tbody></table></div></div>`;
    $('createBackup').onclick=async()=>{
      const reason=$('backupReason').value.trim();if(reason.length<5){notify('Andika sababu yenye angalau herufi 5.');return}
      const btn=$('createBackup');btn.disabled=true;btn.textContent='Inatengeneza backup…';
      try{const {data,error}=await db().functions.invoke('zune-backup',{body:{action:'create',reason}});if(error)throw error;if(!data?.ok)throw new Error(data?.error||'Backup imeshindikana.');notify('Backup imeundwa na kuhifadhiwa kwa usimbaji.');await render();}
      catch(e){notify('Backup imeshindikana: '+(e.message||e));btn.disabled=false;btn.textContent='Anzisha Manual Backup';}
    };
    $('refreshBackups').onclick=render;
    $('pageContent').querySelectorAll('[data-verify]').forEach(btn=>btn.onclick=async()=>{btn.disabled=true;try{const {data,error}=await db().functions.invoke('zune-backup',{body:{action:'verify',backup_id:btn.dataset.verify}});if(error)throw error;if(!data?.ok)throw new Error(data?.error||'Integrity check imeshindikana.');notify('Backup integrity imethibitishwa.');await render();}catch(e){notify('Verification imeshindikana: '+e.message);btn.disabled=false;}});
  };
  await render();
}

async function loadReports(){const d=await rpc('admin_dashboard_overview');const k=[['Users',d.users_total],['Sellers',d.sellers_total],['Products',d.products_total],['Orders',d.orders_total],['Completed sales (TZS)',Number(d.gross_completed_orders_tzs||0).toLocaleString()],['Commission (TZS)',Number(d.commission_completed_tzs||0).toLocaleString()],['Wallet balances (TZS)',Number(d.wallet_balances_tzs||0).toLocaleString()],['Verification revenue (TZS)',Number(d.verification_payments_paid_tzs||0).toLocaleString()]];$('pageContent').innerHTML=head('Reports & Analytics','Ripoti ya msingi kutoka dashboard RPC.')+`<div class="metrics">${k.map(x=>metric(...x)).join('')}</div><div class="panel"><h3>Export</h3><p class="muted">Pakua CSV za modules husika kupitia kurasa zao. PDF report builder haijaunganishwa kwenye backend hii.</p><button class="btn secondary" id="reportUsers">Export users CSV</button> <button class="btn secondary" id="reportOrders">Export orders CSV</button></div>`;$('reportUsers').onclick=()=>exportTable('profiles',['id','full_name','email','role','account_status','created_at']);$('reportOrders').onclick=()=>exportTable('orders',['id','buyer_id','total_price','commission_fee','status','payment_status','created_at'])}
async function exportTable(t,cols){try{const {data,error}=await db().from(t).select(cols.join(',')).limit(1000);if(error)throw error;exportCsv(data||[],t)}catch(e){notify(e.message)}}
async function loadSettings(){let d=await rpc('admin_get_settings');const list=Array.isArray(d)?d:(d?.settings||Object.entries(d||{}).map(([setting_key,setting_value])=>({setting_key,setting_value})));$('pageContent').innerHTML=head('Marketplace Settings','Mipangilio ya admin; mabadiliko yanatumia RPC na audit trail.')+`<div class="grid2"><div class="panel"><h3>Mipangilio iliyopo</h3>${list.length?list.map(x=>`<p><b>${esc(x.setting_key)}</b><br><span class="muted">${esc(fmt(x.setting_value))}</span></p>`).join(''):'<p class="muted">Hakuna settings zilizorejeshwa.</p>'}</div><div class="panel"><h3>Badilisha setting</h3><form id="settingForm"><label class="field">Setting key<input name="key" required pattern="[a-z][a-z0-9_.-]{1,119}" placeholder="marketplace.name"></label><label class="field">Value (JSON)<textarea name="value" required rows="4" placeholder='"ZUNE Marketplace"'></textarea></label><label class="field">Sababu<input name="reason" required minlength="5"></label><button class="btn primary">Hifadhi kupitia RPC</button></form></div></div>`;$('settingForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{const val=JSON.parse(f.get('value'));await rpc('admin_update_setting',{p_key:f.get('key'),p_value:val,p_reason:f.get('reason')});notify('Setting imehifadhiwa na audit trail.');await render()}catch(err){notify('Imeshindikana: '+err.message)}}}
function loadAccount(){$('pageContent').innerHTML=head('Admin Account','Akaunti ya Admin Mkuu mmoja tu.')+`<div class="panel"><h3>Session iliyothibitishwa</h3><p><b>Jina:</b> ${esc(profile?.full_name||'Admin Mkuu')}</p><p><b>Email:</b> ${esc(profile?.email||'—')}</p><p><b>Role:</b> ${pill(profile?.role)}</p><p><b>Account status:</b> ${pill(profile?.account_status)}</p><p class="muted">Password, MFA, session revocation na recovery husimamiwa kupitia Supabase Auth. Hakuna Admin registration katika panel hii.</p><button class="btn secondary" id="signOutHere">Sign out</button></div>`;$('signOutHere').onclick=()=>window.ZUNE_SECURITY.signOut()}
async function render(){showNotice('');try{if(current==='dashboard')await loadDashboard();else await loadModule(current)}catch(e){$('pageContent').innerHTML=head(modules[current]?.title||'Dashboard',modules[current]?.desc||'')+`<div class="panel"><h3>Data haikupatikana</h3><p>${esc(e.message||e)}</p><p class="muted">Inaweza kuwa RLS policy, RPC, au schema permission. Hakuna demo data itakayoonyeshwa kama data halisi.</p><button class="btn secondary" id="retry">Jaribu tena</button></div>`;$('retry').onclick=render;}}
async function boot(){nav();$('year').textContent=new Date().getFullYear();$('logoutBtn').onclick=()=>window.ZUNE_SECURITY.signOut();$('menuBtn').onclick=()=>{$('sidebar').classList.toggle('open');$('scrim').classList.toggle('show')};$('scrim').onclick=()=>{$('sidebar').classList.remove('open');$('scrim').classList.remove('show')};['modalClose','modalCancel'].forEach(id=>$(id).onclick=closeModal);$('modalConfirm').onclick=confirmAction;window.addEventListener('hashchange',()=>{const id=location.hash.slice(1)||'dashboard';if(id!==current)go(id)});$('globalSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){const q=e.target.value.toLowerCase();const hit=Object.entries(modules).find(([id,m])=>(id+' '+m.title).toLowerCase().includes(q));if(hit)go(hit[0]);else notify('Module haijapatikana.')}});
try{profile=await window.ZUNE_SECURITY.requireAdmin();if(!profile)return;$('adminName').textContent=profile.full_name||profile.email||'Admin Mkuu';$('systemLabel').textContent='Admin amethibitishwa';$('connectionLabel').textContent='Supabase · Live';go(location.hash.slice(1)||'dashboard')}catch(e){$('systemLabel').textContent='Access denied';showNotice(e.message||'Admin authorization failed');}}
document.addEventListener('DOMContentLoaded',boot);
})();
