(() => {
'use strict';
const c=()=>window.ZUNE_CORE,ui=()=>window.ZUNE_LAYOUT,db=()=>window.zuneSupabase;
let allOrders=[],busy=new Set();
const esc=v=>ui().esc(v??'—');
const statusLabel=s=>({pending:'Inasubiri',confirmed:'Imethibitishwa',completed:'Imekamilika',cancelled:'Imeghairiwa'})[String(s||'').toLowerCase()]||String(s||'—');
const paymentMethodLabel=s=>({cash_on_delivery:'Malipo wakati wa kupokea',mpesa:'M-Pesa',airtel_money:'Airtel Money',mixx_by_yas:'Mixx by Yas',tigo_pesa:'Tigo Pesa',halopesa:'HaloPesa',bank:'Benki',bank_transfer:'Uhamisho wa benki',card:'Kadi',wallet:'Wallet',manual:'Malipo ya mkono'})[String(s||'').toLowerCase()]||String(s||'Haijatajwa');
const deliveryMethodLabel=s=>({standard:'Standard',express:'Express',pickup:'Kujichukulia',seller:'Delivery ya seller',seller_delivery:'Delivery ya seller',same_day:'Siku hiyo hiyo'})[String(s||'').toLowerCase()]||String(s||'Haijatajwa');
const deliveryStatusLabel=s=>({pending:'Inasubiri',assigned:'Dereva amechaguliwa',ready_for_pickup:'Tayari kuchukuliwa',picked_up:'Dereva amepokea',in_transit:'Iko njiani',delivered:'Imefikishwa',completed:'Imekamilika',disputed:'Ina uchunguzi',cancelled:'Imeghairiwa'})[String(s||'').toLowerCase()]||String(s||'Haijarekodiwa');
const paymentLabel=s=>({pending:'Inasubiri malipo',paid:'Imelipwa',completed:'Imelipwa',failed:'Malipo yameshindwa',refunded:'Imerejeshwa',cancelled:'Imeghairiwa'})[String(s||'').toLowerCase()]||String(s||'Haijathibitishwa');
const shortId=id=>String(id||'').replace(/-/g,'').slice(0,8).toUpperCase();
const orderRef=x=>String(x?.public_order_id||x?.order_number||shortId(x?.id));
const money=v=>'TZS '+Number(v||0).toLocaleString('en-TZ');
function render(){
 const q=(document.getElementById('ordersSearch')?.value||'').trim().toLowerCase();
 const status=(document.getElementById('orderStatusFilter')?.value||'').toLowerCase();
 const rows=allOrders.filter(x=>(!status||String(x.status||'').toLowerCase()===status)&&(!q||[
  orderRef(x),x.id,x.buyer_name,x.buyer_phone,x.buyer_email,x.store_name,x.product_summary,x.recipient_name,x.recipient_phone,x.total_price,x.discount_total,x.status,x.payment_status,x.payment_method,x.delivery_address,x.delivery_region,x.delivery_district
 ].some(v=>String(v??'').toLowerCase().includes(q))));
 c().setRows('ordersTableBody',rows,[
  {html:x=>'<strong>#'+esc(orderRef(x))+'</strong><small>'+esc(x.product_summary||'Bidhaa haijaorodheshwa')+'</small><small class="data-muted">ID: '+esc(shortId(x.id))+'</small>'},
  {html:x=>'<strong>'+esc(x.recipient_name||x.buyer_name||'Mteja hajatajwa')+'</strong><small>'+esc(x.recipient_phone||x.buyer_phone||'Simu haipo')+'</small><small>'+esc(x.buyer_email||'')+'</small>'},
  {html:x=>'<strong>'+esc(x.store_name||'Duka halijatambuliwa')+'</strong><small>'+esc(x.seller_name||'')+'</small>'},
  {html:x=>'<strong>'+money(x.store_order_total??x.total_price??0)+'</strong><small>Bidhaa '+money(x.total_price||0)+'</small><small>Delivery '+money(x.order_delivery_share||0)+'</small>'},
  {html:x=>'<strong>'+money(x.discount_total||0)+'</strong>'},
  {html:x=>'<span class="badge-pill">'+esc(statusLabel(x.status))+'</span>'},
  {html:x=>'<strong>'+esc(paymentLabel(x.payment_status))+'</strong><small>'+esc(paymentMethodLabel(x.payment_method))+'</small><small>'+esc(x.payment_reference||'')+'</small>'},
  {html:x=>'<div class="order-address">'+esc([x.delivery_address,x.delivery_ward,x.delivery_district,x.delivery_region].filter(Boolean).join(', ')||'Anwani haijawekwa')+'</div><small>'+esc(deliveryMethodLabel(x.delivery_method))+' · '+esc(deliveryStatusLabel(x.delivery_status))+'</small>'},
  {html:x=>'<strong>'+esc(ui().date(x.created_at))+'</strong>'},
  {html:x=>x.delivery_latitude!=null&&x.delivery_longitude!=null?'<a class="secondary-btn" target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat='+encodeURIComponent(x.delivery_latitude)+'&mlon='+encodeURIComponent(x.delivery_longitude)+'#map=17/'+encodeURIComponent(x.delivery_latitude)+'/'+encodeURIComponent(x.delivery_longitude)+'">Ramani ↗</a>':'<small class="data-muted">Haipo</small>'},
  {html:x=>{const options=allowedTransitions(x).map(s=>'<option value="'+s+'">'+esc(statusLabel(s))+'</option>').join('');return '<div class="order-row-actions"><button class="secondary-btn order-detail-open" type="button" data-order-details="'+esc(x.id)+'">Tazama maelezo</button>'+(options?'<div class="action-row"><select class="field-input" data-order-status="'+esc(x.id)+'" aria-label="Hali mpya ya oda">'+options+'</select><button class="secondary-btn" type="button" data-order-save="'+esc(x.id)+'" '+(busy.has(x.id)?'disabled':'')+'>'+(busy.has(x.id)?'Inahifadhi…':'Hifadhi')+'</button></div>':'<small class="data-muted">Hakuna hatua zaidi</small>')+'</div>';}}
 ],'Hakuna oda zinazolingana na vichujio.');
 c().setText('totalOrders',allOrders.length.toLocaleString());
}
async function load(){
 try{
  allOrders=await c().rows('orders',500);
  if(!allOrders.length){render();return;}
  const buyerIds=[...new Set(allOrders.map(x=>x.buyer_id).filter(Boolean))];
  const productIds=[...new Set(allOrders.map(x=>x.product_id).filter(Boolean))];
  const checkoutIds=[...new Set(allOrders.map(x=>x.checkout_id).filter(Boolean))];
  const [profilesRes,productsRes,itemsRes,checkoutRes,deliveriesRes]=await Promise.all([
   buyerIds.length?db().from('profiles').select('id,full_name,phone_number,email').in('id',buyerIds):Promise.resolve({data:[],error:null}),
   productIds.length?db().from('products').select('id,title,vendor_id').in('id',productIds):Promise.resolve({data:[],error:null}),
   db().from('order_items').select('order_id,product_name,quantity,seller_id,variant_label,variant_sku').in('order_id',allOrders.map(x=>x.id)),
   checkoutIds.length?db().from('order_checkouts').select('id,subtotal,delivery_total,grand_total,discount_total,payment_method,recipient_name,recipient_phone,recipient_email,country,region,district,ward,delivery_address,latitude,longitude').in('id',checkoutIds):Promise.resolve({data:[],error:null}),
   checkoutIds.length?db().from('order_deliveries').select('id,checkout_id,vendor_id,delivery_fee,status,assigned_driver_id,created_at').in('checkout_id',checkoutIds):Promise.resolve({data:[],error:null})
  ]);
  for(const r of [profilesRes,productsRes,itemsRes,checkoutRes,deliveriesRes])if(r.error)console.warn('Order enrichment:',r.error.message);
  const profiles=new Map((profilesRes.data||[]).map(x=>[x.id,x]));
  const products=new Map((productsRes.data||[]).map(x=>[x.id,x]));
  const checkouts=new Map((checkoutRes.data||[]).map(x=>[x.id,x]));
  const deliveryBySeller=new Map((deliveriesRes.data||[]).map(x=>[x.checkout_id+'|'+x.vendor_id,x]));
  const deliveryFees=new Map((deliveriesRes.data||[]).map(x=>[x.checkout_id+'|'+x.vendor_id,Number(x.delivery_fee||0)]));
  const sellerIds=[...new Set([...(productsRes.data||[]).map(x=>x.vendor_id),...(itemsRes.data||[]).map(x=>x.seller_id)].filter(Boolean))];
  const driverIds=[...new Set((deliveriesRes.data||[]).map(x=>x.assigned_driver_id).filter(Boolean))];
  const [sellerProfiles,storesRes,driverProfilesRes]=await Promise.all([
   sellerIds.length?db().from('profiles').select('id,full_name').in('id',sellerIds):Promise.resolve({data:[],error:null}),
   sellerIds.length?db().from('stores').select('owner_id,store_name').in('owner_id',sellerIds):Promise.resolve({data:[],error:null}),
   driverIds.length?db().from('delivery_driver_profiles').select('user_id,full_name,phone_number').in('user_id',driverIds):Promise.resolve({data:[],error:null})
  ]);
  if(sellerProfiles.error)console.warn('Seller names:',sellerProfiles.error.message);
  if(storesRes.error)console.warn('Store names:',storesRes.error.message);
  const sellerNames=new Map((sellerProfiles.data||[]).map(x=>[x.id,x.full_name]));
  const storeNames=new Map((storesRes.data||[]).map(x=>[x.owner_id,x.store_name]));
  if(driverProfilesRes.error)console.warn('Driver names:',driverProfilesRes.error.message);
  const driverProfiles=new Map((driverProfilesRes.data||[]).map(x=>[x.user_id,x]));
  const itemsByOrder=new Map(),sellerSubtotals=new Map();
  (itemsRes.data||[]).forEach(it=>{const list=itemsByOrder.get(it.order_id)||[];list.push(it);itemsByOrder.set(it.order_id,list);const k=it.order_id;});
  allOrders.forEach(o=>{const its=itemsByOrder.get(o.id)||[];const sid=its[0]?.seller_id||products.get(o.product_id)?.vendor_id;if(sid){const key=o.checkout_id+'|'+sid;sellerSubtotals.set(key,(sellerSubtotals.get(key)||0)+Number(o.total_price||0));}});
  allOrders=allOrders.map(o=>{
   const buyer=profiles.get(o.buyer_id)||{},checkout=checkouts.get(o.checkout_id)||{},items=itemsByOrder.get(o.id)||[];
   const product=products.get(o.product_id)||{},sellerId=items[0]?.seller_id||product.vendor_id;
   const sellerKey=o.checkout_id+'|'+sellerId,sellerSubtotal=sellerSubtotals.get(sellerKey)||Number(o.total_price||0),sellerDelivery=deliveryFees.get(sellerKey)||0,delivery=deliveryBySeller.get(sellerKey)||{},driver=driverProfiles.get(delivery.assigned_driver_id)||{};
   const orderValue=Number(o.total_price||0),checkoutSubtotal=Number(checkout.subtotal||0),discountShare=checkoutSubtotal>0?Number(checkout.discount_total||0)*(orderValue/checkoutSubtotal):0,deliveryShare=sellerSubtotal>0?sellerDelivery*(orderValue/sellerSubtotal):0;
   const productSummary=items.length?items.map(it=>(it.product_name||'Bidhaa')+(it.variant_label?' · '+it.variant_label:'')+' × '+(it.quantity||1)).join(', '):((product.title||'Bidhaa')+(o.variant_label?' · '+o.variant_label:'')+(o.quantity?' × '+o.quantity:''));
   return {...o,_items:items,_checkout:checkout,buyer_name:buyer.full_name,buyer_phone:buyer.phone_number,buyer_email:buyer.email,
    recipient_name:o.recipient_name||checkout.recipient_name,recipient_phone:o.recipient_phone||checkout.recipient_phone,
    buyer_email:buyer.email||checkout.recipient_email,store_name:storeNames.get(sellerId),seller_name:sellerNames.get(sellerId),
    product_summary:productSummary,checkout_total:checkout.grand_total??o.total_price,
    order_delivery_share:deliveryShare,store_order_total:Math.max(0,orderValue+deliveryShare-discountShare),
    discount_total:discountShare,payment_method:o.payment_method||checkout.payment_method,
    delivery_address:o.delivery_address||checkout.delivery_address,delivery_ward:o.delivery_ward||checkout.ward,
    delivery_district:o.delivery_district||checkout.district,delivery_region:o.delivery_region||checkout.region,
    delivery_country:o.delivery_country||checkout.country,delivery_latitude:o.delivery_latitude??checkout.latitude,
    delivery_longitude:o.delivery_longitude??checkout.longitude,
    delivery_id:delivery.id,delivery_status:delivery.status,assigned_driver_id:delivery.assigned_driver_id,
    driver_name:driver.full_name,driver_phone:driver.phone_number};
  });
  render();
 }catch(e){c().error('ordersTableBody',e);}
}

function detailField(label,value){return '<div class="order-detail-field"><small>'+esc(label)+'</small><strong>'+esc(value??'—')+'</strong></div>';}
function detailSection(title,fields){return '<section class="order-detail-section"><h3>'+esc(title)+'</h3><div class="order-detail-grid">'+fields.map(f=>detailField(f[0],f[1])).join('')+'</div></section>';}
function openDetails(id){
 const o=allOrders.find(x=>String(x.id)===String(id));if(!o)return;
 const modal=document.getElementById('orderDetailModal'),content=document.getElementById('orderDetailContent');
 const items=Array.isArray(o._items)?o._items:[];
 const productRows=items.length?items.map(it=>'<div class="order-detail-item"><div><strong>'+esc(it.product_name||'Bidhaa')+'</strong><small>SKU: '+esc(it.variant_sku||'—')+' · Tofauti: '+esc(it.variant_label||'Hakuna')+'</small></div><strong>× '+esc(it.quantity||1)+'</strong></div>').join(''):'<p class="data-muted">Maelezo ya bidhaa hayakupatikana kwenye order_items.</p>';
 const address=[...new Set([o.delivery_address,o.delivery_ward,o.delivery_district,o.delivery_region,o.delivery_country].map(v=>String(v||'').trim()).filter(Boolean))].join(', ')||'Anwani haijawekwa';
 const map=o.delivery_latitude!=null&&o.delivery_longitude!=null?'<a class="secondary-btn order-detail-map" target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat='+encodeURIComponent(o.delivery_latitude)+'&mlon='+encodeURIComponent(o.delivery_longitude)+'#map=17/'+encodeURIComponent(o.delivery_latitude)+'/'+encodeURIComponent(o.delivery_longitude)+'">Fungua eneo kwenye ramani ↗</a>':'';
 document.getElementById('orderDetailTitle').textContent='Oda #'+orderRef(o);
 document.getElementById('orderDetailSubtitle').textContent='Rejea ya mfumo: '+o.id;
 content.innerHTML=
 detailSection('MUHTASARI WA ODA',[['Namba ya oda',orderRef(o)],['Hali ya oda',statusLabel(o.status)],['Tarehe ya kuundwa',ui().date(o.created_at)],['Order ID (UUID)',o.id],['Checkout ID',o.checkout_id],['Idadi ya bidhaa',items.reduce((n,it)=>n+Number(it.quantity||1),0)||o.quantity||1]])+
 '<section class="order-detail-section"><h3>BIDHAA ZILIZOAGIZWA</h3><div class="order-detail-items">'+productRows+'</div></section>'+
 detailSection('TAARIFA ZA MTEJA',[['Jina la mnunuzi',o.buyer_name],['Jina la mpokeaji',o.recipient_name],['Simu ya mpokeaji',o.recipient_phone||o.buyer_phone],['Barua pepe',o.buyer_email],['Buyer ID',o.buyer_id]])+
 detailSection('SELLER NA DUKA',[['Jina la duka',o.store_name],['Jina la seller',o.seller_name],['Seller ID',items[0]?.seller_id||'—'],['Product ID',o.product_id]])+
 detailSection('MALIPO NA GHARAMA',[['Hali ya malipo',paymentLabel(o.payment_status)],['Njia ya malipo',paymentMethodLabel(o.payment_method)],['Payment reference',o.payment_reference],['Thamani ya bidhaa',money(o.total_price)],['Punguzo lililogawiwa',money(o.discount_total)],['Delivery fee iliyogawiwa',money(o.order_delivery_share)],['Jumla ya oda ya duka',money(o.store_order_total)],['Jumla ya checkout',money(o.checkout_total)]])+
 detailSection('ANWANI NA USAFIRISHAJI',[['Njia ya delivery',deliveryMethodLabel(o.delivery_method)],['Hali ya delivery',deliveryStatusLabel(o.delivery_status)],['Delivery ID',o.delivery_id],['Dereva aliyepangiwa',o.driver_name||'Bado hajapangiwa'],['Simu ya dereva',o.driver_phone],['Driver ID',o.assigned_driver_id],['Muda wa delivery',o.delivery_time],['Anwani kamili',address],['Latitude',o.delivery_latitude],['Longitude',o.delivery_longitude]])+
 map+
 '<div class="notice-box">Mabadiliko ya hali ya oda yanapitia RPC ya server-side inayokagua session na mamlaka ya Admin, inafunga rekodi ya oda wakati wa mabadiliko na kuandika audit log. Kukamilisha delivery kunathibitishwa kupitia mchakato wa mnunuzi; taarifa za dereva hapa ni za kusoma tu.</div>';
 modal.hidden=false;modal.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';
 document.getElementById('closeOrderDetails')?.focus();
}
function closeDetails(){const m=document.getElementById('orderDetailModal');if(!m)return;m.hidden=true;m.setAttribute('aria-hidden','true');document.body.style.overflow='';}

function allowedTransitions(order){
 const status=String(order?.status||'').toLowerCase();
 const paid=['paid','completed','succeeded','settled'].includes(String(order?.payment_status||'').toLowerCase());
 if(status==='pending')return paid?['confirmed']:['confirmed','cancelled'];
 if(status==='confirmed')return paid?[]:['cancelled'];
 return [];
}
async function updateStatus(id){
 const order=allOrders.find(x=>String(x.id)===String(id));
 if(!order||busy.has(id))return;
 const select=document.querySelector('[data-order-status="'+CSS.escape(String(id))+'"]');
 const nextStatus=select?.value;
 if(!nextStatus||!allowedTransitions(order).includes(nextStatus))return;
 const reason=window.prompt('Andika sababu ya kubadilisha hali ya oda (angalau herufi 10):');
 if(reason===null)return;
 if(reason.trim().length<10){ui().toast('Sababu lazima iwe na angalau herufi 10.','warning');return;}
 busy.add(id);render();
 try{
  const {data,error}=await db().rpc('zune_admin_update_order_status',{
   p_order_id:id,p_new_status:nextStatus,p_reason:reason.trim()
  });
  if(error)throw error;
  if(!data||data.success!==true)throw new Error(data?.message||'Server haikuthibitisha mabadiliko ya hali ya oda.');
  ui().toast('Hali ya oda imebadilishwa kikamilifu.','success');
  await load();
 }catch(error){
  ui().toast(error?.message||'Imeshindikana kubadilisha hali ya oda.','error');
  render();
 }finally{busy.delete(id);render();}
}
document.addEventListener('DOMContentLoaded',()=>{document.getElementById('ordersSearch')?.addEventListener('input',render);document.getElementById('orderStatusFilter')?.addEventListener('change',render);document.getElementById('refreshOrdersBtn')?.addEventListener('click',load);document.getElementById('ordersTableBody')?.addEventListener('click',e=>{const d=e.target.closest('[data-order-details]');if(d){openDetails(d.dataset.orderDetails);return;}const b=e.target.closest('[data-order-save]');if(b)updateStatus(b.dataset.orderSave);});document.getElementById('closeOrderDetails')?.addEventListener('click',closeDetails);document.getElementById('closeOrderDetailsFooter')?.addEventListener('click',closeDetails);document.getElementById('orderDetailModal')?.addEventListener('click',e=>{if(e.target.id==='orderDetailModal')closeDetails();});document.addEventListener('keydown',e=>{if(e.key==='Escape')closeDetails();});load();});
document.addEventListener('zune:page-changed',e=>{if(e.detail.page==='orders')load();});
document.addEventListener('zune:admin-refresh',()=>{if(window.ZUNE_ROUTER?.current==='orders')load();});
window.ZUNE_ORDERS={load,updateStatus,allowedTransitions};
})();