(()=>{'use strict';
const $=id=>document.getElementById(id);
const money=v=>'TZS '+Number(v||0).toLocaleString('en-TZ',{maximumFractionDigits:2});
const safe=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v?new Date(v).toLocaleString('sw-TZ'):'—';
const cell=v=>'<td>'+safe(v)+'</td>';
const empty=(id,n,msg)=>{const el=$(id);if(el)el.innerHTML='<tr><td colspan="'+n+'" class="empty-state">'+safe(msg)+'</td></tr>';};
const toast=(msg,bad=false)=>{const host=$('adminToastRegion');if(!host){alert(msg);return;}const node=document.createElement('div');node.className='toast '+(bad?'error':'success');node.textContent=msg;host.appendChild(node);setTimeout(()=>node.remove(),5000);};
async function readAll(table,cols,orderBy='created_at'){
 const out=[],size=500;
 for(let offset=0;;offset+=size){
  let q=window.zuneSupabase.from(table).select(cols);
  if(orderBy)q=q.order(orderBy,{ascending:false});
  const {data,error}=await q.range(offset,offset+size-1);
  if(error)throw error;
  const page=data||[];out.push(...page);
  if(page.length<size)break;
 }
 return out;
}
async function readAllRefunds(){
 const out=[],size=200;
 for(let offset=0;;offset+=size){
  const page=await rpc('admin_list_wallet_refunds',{p_status:'all',p_limit:size,p_offset:offset});
  const rows=Array.isArray(page)?page:(page?.refunds||page?.data||[]);
  out.push(...rows);
  if(rows.length<size)break;
 }
 return out;
}
async function safeLoad(label,loader,fallback,errors){try{return await loader();}catch(error){errors.push(label+': '+(error?.message||String(error)));return fallback;}}
function showLoadWarnings(errors){let host=$('zpmLoadWarnings');if(!host){host=document.createElement('div');host.id='zpmLoadWarnings';host.className='notice-box';const page=document.querySelector('[data-section="'+(window.ZUNE_ROUTER?.current||'payments')+'"]')||document.querySelector('[data-section="payments"]');const intro=page?.querySelector('.section-intro');if(intro)intro.insertAdjacentElement('afterend',host);else page?.prepend(host);}if(!host)return;host.hidden=!errors.length;host.textContent=errors.length?'Baadhi ya taarifa hazikupatikana; sehemu nyingine zimeendelea kupakiwa. '+errors.join(' | '):'';}
const norm=s=>String(s||'').toLowerCase();
const isPaid=s=>['paid','succeeded','success'].includes(norm(s));
const isFailed=s=>['failed','rejected','cancelled','canceled','expired'].includes(norm(s));
const period=()=>{
 const from=$('zpmDateFrom')?.value,to=$('zpmDateTo')?.value;
 return {from:from?new Date(from+'T00:00:00').toISOString():new Date('2000-01-01T00:00:00Z').toISOString(),
  to:to?new Date(new Date(to+'T00:00:00').getTime()+86400000).toISOString():new Date().toISOString()};
};
const ask=label=>{const v=window.prompt(label);return v===null?null:v.trim();};
async function rpc(name,args){const {data,error}=await window.zuneSupabase.rpc(name,args);if(error)throw error;return data;}
let transactionPage=0;
const transactionPageSize=50;
function renderTransactions(rows){
 const status=$('zpmStatusFilter')?.value||'';
 const q=norm($('zpmSearch')?.value);
 const filtered=rows.filter(x=>(!status||x.status===status)&&(!q||[x.orderLabels.join(' '),x.reference,x.buyerId,x.provider,x.network].some(v=>norm(v).includes(q))));
 const pageCount=Math.max(1,Math.ceil(filtered.length/transactionPageSize));
 transactionPage=Math.max(0,Math.min(transactionPage,pageCount-1));
 const shown=filtered.slice(transactionPage*transactionPageSize,(transactionPage+1)*transactionPageSize);
 $('zpmTransactions').innerHTML=shown.length?shown.map(x=>'<tr>'+cell(x.orderLabels.join(', ')||String(x.orderId).slice(0,8))+cell(String(x.buyerId||'').slice(0,8)+'…')+cell(money(x.amount))+cell(x.provider)+cell(x.network)+cell(x.statusLabel)+cell(date(x.date))+'</tr>').join(''):'<tr><td colspan="7" class="empty-state">Hakuna miamala inayolingana na kichujio.</td></tr>';
 const pager=$('zpmPagination');
 if(pager){pager.innerHTML='<span>Ukurasa '+(transactionPage+1)+' / '+pageCount+' · Inaonyesha '+shown.length+' kati ya '+filtered.length+' miamala</span><div><button type="button" class="secondary-btn" id="zpmPrevPage" '+(transactionPage===0?'disabled':'')+'>Iliyotangulia</button> <button type="button" class="secondary-btn" id="zpmNextPage" '+(transactionPage>=pageCount-1?'disabled':'')+'>Inayofuata</button></div>';
  $('zpmPrevPage')?.addEventListener('click',()=>{transactionPage=Math.max(0,transactionPage-1);renderTransactions(rows);});
  $('zpmNextPage')?.addEventListener('click',()=>{transactionPage=Math.min(pageCount-1,transactionPage+1);renderTransactions(rows);});
 }
}
function groupTransactions(orders,checkouts,payments,gateway,codCollections){
 const checkoutMap=new Map(checkouts.map(c=>[c.id,c]));
 const byOrder=new Map();payments.forEach(p=>{if(!byOrder.has(p.order_id))byOrder.set(p.order_id,[]);byOrder.get(p.order_id).push(p);});
 const byCheckout=new Map();gateway.forEach(p=>{if(!byCheckout.has(p.checkout_id))byCheckout.set(p.checkout_id,[]);byCheckout.get(p.checkout_id).push(p);});
 const codByCheckout=new Map((codCollections||[]).map(c=>[c.checkout_id,c]));
 const groups=new Map();
 orders.forEach(o=>{const k=o.checkout_id||o.id;if(!groups.has(k))groups.set(k,{checkoutId:o.checkout_id,orders:[],createdAt:o.created_at});groups.get(k).orders.push(o);});
 return [...groups.values()].map(g=>{
  const c=g.checkoutId?checkoutMap.get(g.checkoutId):null;
  const orderPayments=g.orders.flatMap(o=>byOrder.get(o.id)||[]);
  const gatewayRows=g.checkoutId?(byCheckout.get(g.checkoutId)||[]):[];
  const successfulGateway=gatewayRows.filter(x=>isPaid(x.status)).sort((a,b)=>new Date(b.paid_at||b.created_at)-new Date(a.paid_at||a.created_at));
  const latestGateway=[...gatewayRows].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at))[0];
  const successfulPayments=orderPayments.filter(x=>isPaid(x.payment_status));
  const successful=successfulGateway[0]||successfulPayments[0]||null;
  const latestPayment=[...orderPayments].sort((a,b)=>new Date(b.updated_at||b.created_at)-new Date(a.updated_at||a.created_at))[0];
  const first=g.orders[0];
  const method=successful?.provider_code||successful?.payment_method||latestGateway?.provider_code||latestPayment?.payment_method||c?.payment_method||first.payment_method||'—';
  const failedOnly=!successful&&((gatewayRows.length>0&&gatewayRows.every(x=>isFailed(x.status)))||(orderPayments.length>0&&orderPayments.every(x=>isFailed(x.payment_status))));
  const codConfirmation=g.checkoutId?codByCheckout.get(g.checkoutId):null;
  const status=successful||codConfirmation?'paid':failedOnly?'failed':'pending';
  const paidAmount=successfulGateway.length?Number(successfulGateway[0].amount||0):successfulPayments.reduce((n,p)=>n+Number(p.amount||0),0);
  const amount=codConfirmation?Number(codConfirmation.amount):status==='paid'&&paidAmount>0?paidAmount:Number(c?.grand_total??g.orders.reduce((n,o)=>n+Number(o.total_price||0),0));
  const ref=successful?.provider_reference||successful?.transaction_reference||latestGateway?.provider_reference||latestPayment?.transaction_reference||codConfirmation?.collection_reference||first.payment_reference||'—';
  const labels=[...new Set(g.orders.map(o=>o.public_order_id||o.order_number||String(o.id).slice(0,8)))];
  return {orderId:g.checkoutId||first.id,orderLabels:labels,buyerId:c?.buyer_id||first.buyer_id,amount,provider:method,network:successful?.network_code||latestGateway?.network_code||'—',status,statusLabel:status==='paid'?'Imelipwa (imethibitishwa)':status==='failed'?'Imeshindwa':'Inasubiri uthibitisho',reference:ref,date:successful?.paid_at||successful?.updated_at||latestGateway?.created_at||latestPayment?.updated_at||codConfirmation?.confirmed_at||c?.created_at||g.createdAt};
 }).sort((a,b)=>new Date(b.date||0)-new Date(a.date||0));
}
async function loadRateLabels(){
 if(!window.zuneSupabase)return;
 const {data,error}=await window.zuneSupabase.from('commission_rules')
  .select('scope,scope_id,rate,is_active,effective_from,effective_until')
  .in('scope',['global','driver']).is('scope_id',null).eq('is_active',true)
  .lte('effective_from',new Date().toISOString()).order('effective_from',{ascending:false});
 if(error)throw error;
 const now=Date.now(),rows=(data||[]).filter(r=>!r.effective_until||new Date(r.effective_until).getTime()>now);
 const rateFor=scope=>rows.find(r=>r.scope===scope);
 const seller=rateFor('global'),driver=rateFor('driver');
 const sellerLabel=seller?(Number(seller.rate)*100).toFixed(2)+'%':'Haijawekwa';
 const driverLabel=driver?(Number(driver.rate)*100).toFixed(2)+'%':'Haijawekwa';
 if($('zcmDashboardSellerRate'))$('zcmDashboardSellerRate').textContent=sellerLabel;
 if($('zcmGlobalRate'))$('zcmGlobalRate').textContent=sellerLabel;
 if($('zdpDriverRate'))$('zdpDriverRate').textContent=driverLabel;
 if($('zcmSellerRateInput')&&seller)$('zcmSellerRateInput').value=(Number(seller.rate)*100).toFixed(2);
 if($('zcmDriverRateInput')&&driver)$('zcmDriverRateInput').value=(Number(driver.rate)*100).toFixed(2);
}
async function load(){
 if(!window.zuneSupabase){['zpmTransactions','zpmAllocations','zpmEvents','zpmRefunds','zpmDisputes','zpmCodRows','zpmAuditRows','zpmManualRows','zpmSellerPayoutRequests','zpmSellerPayoutMethods'].forEach((id,i)=>empty(id,[7,7,6,7,7,6,6,7,8,8][i],'Supabase haijaunganishwa.'));empty('zcmRulesBody',6,'Supabase haijaunganishwa.');['zcmGrossTotal','zcmCommissionTotal','zcmSellerNetTotal','zcmReservedTotal','zcmAvailableTotal','zcmLegacyReviewCount','zcmGlobalRate'].forEach(id=>{if($(id))$(id).textContent='—';});return;}
 const btn=$('refreshZunePayments')||$('refreshCommissionsBtn');if(btn){btn.disabled=true;btn.innerHTML='<i data-lucide="loader-circle" aria-hidden="true"></i><span>Inapakia...</span>';}
 try{
  const {from,to}=period();
  const loadErrors=[];
  const [orders,checkouts,payments,gateway,allocations,commissionRules,events,manual,disputes,refundResult,finance,codResult,auditResult,payoutQueueResult,payoutMethodResult]=await Promise.all([
   safeLoad('Oda',()=>readAll('orders','id,checkout_id,buyer_id,total_price,status,payment_method,payment_status,payment_reference,public_order_id,order_number,created_at'),[],loadErrors),
   safeLoad('Checkouts',()=>readAll('order_checkouts','id,buyer_id,grand_total,payment_method,status,created_at'),[],loadErrors),
   safeLoad('Payments',()=>readAll('payments','id,order_id,buyer_id,amount,payment_method,transaction_reference,payment_status,created_at,updated_at'),[],loadErrors),
   safeLoad('Gateway transactions',()=>readAll('zune_order_payment_transactions','id,checkout_id,buyer_id,provider_code,provider_reference,amount,currency,network_code,status,created_at,paid_at'),[],loadErrors),
   safeLoad('Seller earnings',()=>readAll('zune_seller_earnings_ledger','id,order_id,seller_id,gross_amount,commission_rate,commission_amount,net_amount,status,created_at'),[],loadErrors),
   safeLoad('Commission rules',()=>readAll('commission_rules','id,name,scope,scope_id,rate,is_active,effective_from,effective_until,created_at'),[],loadErrors),
   safeLoad('Gateway events',()=>readAll('zune_payment_provider_events','id,provider_code,provider_event_id,payment_reference,processing_status,received_at,error_message','received_at'),[],loadErrors),
   safeLoad('Manual payments',()=>readAll('payment_transactions','id,user_id,purpose,network_code,amount,currency,reference_code,provider_transaction_id,payer_phone,status,verification_source,submitted_at,created_at,updated_at','created_at'),[],loadErrors),
   safeLoad('Disputes',()=>readAll('transaction_disputes','id,case_number,order_id,payment_id,buyer_id,seller_id,issue_type,description,amount,currency,status,resolution,admin_notes,created_at,updated_at','created_at'),[],loadErrors),
   safeLoad('Refunds',()=>readAllRefunds(),[],loadErrors),
   safeLoad('Finance summary',()=>rpc('zune_admin_payment_finance_summary',{p_from:from,p_to:to}),null,loadErrors),
   safeLoad('COD register',()=>rpc('zune_admin_payment_cod_collections',{p_limit:250}),[],loadErrors),
   safeLoad('Audit feed',()=>rpc('zune_admin_payment_audit_feed',{p_limit:250}),[],loadErrors),
   safeLoad('Seller payout requests',()=>rpc('zune_admin_seller_payout_queue',{p_status:'all',p_limit:250}),[],loadErrors),
   safeLoad('Seller payout methods',()=>rpc('zune_admin_seller_payout_methods',{p_status:'pending',p_limit:250}),[],loadErrors)
  ]);
  showLoadWarnings(loadErrors);
  const codRows=Array.isArray(codResult)?codResult:[];
  const codConfirmed=new Set(codRows.map(c=>c.checkout_id));
  const gatewayPaid=new Set(gateway.filter(x=>isPaid(x.status)).map(x=>x.checkout_id));
  const orderPaymentPaid=new Set(payments.filter(x=>isPaid(x.payment_status)).map(x=>x.order_id));
  const pendingCod=checkouts.filter(c=>{
   if(!['cash_on_delivery','cod'].includes(norm(c.payment_method))||codConfirmed.has(c.id)||gatewayPaid.has(c.id))return false;
   const linked=orders.filter(o=>o.checkout_id===c.id);
   return linked.length>0&&linked.every(o=>['completed','delivered'].includes(norm(o.status)))&&!linked.some(o=>orderPaymentPaid.has(o.id));
  });
  $('zpmCodPendingRows').innerHTML=pendingCod.length?pendingCod.map(c=>{
   const linked=orders.filter(o=>o.checkout_id===c.id);
   return '<tr>'+cell(String(c.id).slice(0,8))+cell(linked.map(o=>o.public_order_id||o.order_number||String(o.id).slice(0,8)).join(', '))+cell(String(c.buyer_id||'').slice(0,8)+'…')+cell(money(c.grand_total))+cell(linked.map(o=>o.status).join(', '))+cell(date(c.created_at))+'<td><button type="button" class="secondary-btn" data-cod-select="'+safe(c.id)+'" data-cod-amount="'+safe(c.grand_total)+'"><i data-lucide="arrow-right-circle" aria-hidden="true"></i><span>Chagua</span></button></td></tr>';
  }).join(''):'<tr><td colspan="7" class="empty-state">Hakuna COD zilizokamilika zinazosubiri uthibitisho.</td></tr>';
  document.querySelectorAll('[data-cod-select]').forEach(button=>button.onclick=()=>{
   $('zpmCodCheckout').value=button.dataset.codSelect;
   $('zpmCodAmount').value=button.dataset.codAmount;
   $('zpmCodReference').focus();
  });
  transactionPage=0;
  const rows=groupTransactions(orders,checkouts,payments,gateway,codRows);
  const scoped=rows.filter(x=>{const t=new Date(x.date||0).getTime();return t>=new Date(from).getTime()&&t<new Date(to).getTime();});
  $('zpmPaid').textContent=money(finance?.paid_payments_tzs);
  $('zpmPending').textContent=scoped.filter(x=>x.status==='pending').length+' / '+scoped.length;
  $('zpmFailed').textContent=scoped.filter(x=>x.status==='failed').length+' / '+scoped.length;
  $('zpmSellerNet').textContent=money(finance?.seller_net_tzs);
  $('zpmCommission').textContent=money(finance?.commission_tzs);
  if($('zpmRefunded'))$('zpmRefunded').textContent=money(finance?.refunded_tzs);
  if($('zpmNetCollected'))$('zpmNetCollected').textContent=money(finance?.net_collected_tzs);
  const financeMetrics=[
   ['zpmPendingCheckouts',finance?.pending_checkout_count??'—'],
   ['zpmPendingCheckoutAmount',money(finance?.pending_checkout_tzs)],
   ['zpmUnpaidOrders',finance?.pending_order_count??'—'],
   ['zpmFailedPayments',finance?.failed_payment_count??'—'],
   ['zpmFailedAmount',money(finance?.failed_payment_tzs)],
   ['zpmCodConfirmed',finance?.cod_confirmed_count??'—'],
   ['zpmCodConfirmedAmount',money(finance?.cod_confirmed_tzs)],
   ['zpmManualPending',finance?.manual_pending_count??'—']
  ];
  financeMetrics.forEach(([id,value])=>{if($(id))$(id).textContent=String(value);});

  if($('zpmPeriodLabel'))$('zpmPeriodLabel').textContent='Kipindi: '+date(from)+' — '+date(to);
  renderTransactions(scoped);
  const ledgerGross=allocations.reduce((sum,x)=>sum+Number(x.gross_amount||0),0);
  const ledgerCommission=allocations.reduce((sum,x)=>sum+Number(x.commission_amount||0),0);
  const ledgerNet=allocations.reduce((sum,x)=>sum+Number(x.net_amount||0),0);
  const orderMap=new Map(orders.map(o=>[o.id,o]));
  const verifiedLedger=allocations.filter(x=>orderMap.get(x.order_id)?.payment_status==='paid');
  const ledgerReserved=verifiedLedger.filter(x=>norm(x.status)==='reserved').reduce((sum,x)=>sum+Number(x.net_amount||0),0);
  const ledgerAvailable=verifiedLedger.filter(x=>norm(x.status)==='available'&&orderMap.get(x.order_id)?.status==='completed').reduce((sum,x)=>sum+Number(x.net_amount||0),0);
  const legacyReviewCount=allocations.filter(x=>orderMap.get(x.order_id)?.payment_status!=='paid').length;
  [['zcmGrossTotal',ledgerGross],['zcmCommissionTotal',ledgerCommission],['zcmSellerNetTotal',ledgerNet],['zcmReservedTotal',ledgerReserved],['zcmAvailableTotal',ledgerAvailable]].forEach(([id,value])=>{if($(id))$(id).textContent=money(value);});
  if($('zcmLegacyReviewCount'))$('zcmLegacyReviewCount').textContent=String(legacyReviewCount);
  const now=Date.now();
  const activeRules=commissionRules.filter(r=>r.is_active&&new Date(r.effective_from).getTime()<=now&&(!r.effective_until||new Date(r.effective_until).getTime()>now));
  const globalRule=activeRules.filter(r=>r.scope==='global'&&!r.scope_id).sort((a,b)=>new Date(b.effective_from)-new Date(a.effective_from))[0];
  const driverRule=activeRules.filter(r=>r.scope==='driver'&&!r.scope_id).sort((a,b)=>new Date(b.effective_from)-new Date(a.effective_from))[0];
  const sellerRateLabel=globalRule?(Number(globalRule.rate)*100).toFixed(2)+'%':'Haijawekwa';
  if($('zcmGlobalRate'))$('zcmGlobalRate').textContent=sellerRateLabel;
  if($('zcmDashboardSellerRate'))$('zcmDashboardSellerRate').textContent=sellerRateLabel;
  if($('zcmSellerRateInput'))$('zcmSellerRateInput').value=globalRule?(Number(globalRule.rate)*100).toFixed(2):'';
  if($('zcmDriverRateInput'))$('zcmDriverRateInput').value=driverRule?(Number(driverRule.rate)*100).toFixed(2):'';
  const scopeRank={seller:0,driver:1,driver_group:2,category:3,global:4};
  $('zcmRulesBody').innerHTML=commissionRules.length?[...commissionRules].sort((a,b)=>(scopeRank[a.scope]??9)-(scopeRank[b.scope]??9)||new Date(b.effective_from)-new Date(a.effective_from)).map(r=>{
   const starts=new Date(r.effective_from).getTime(),ends=r.effective_until?new Date(r.effective_until).getTime():null;
   const active=!!r.is_active&&starts<=now&&(!ends||ends>now);
   const status=active?'Active':!r.is_active?'Disabled':starts>now?'Scheduled':'Expired';
   const scope=r.scope==='seller'?'Seller · Individual':r.scope==='driver'?(r.scope_id?'Driver · Individual':'Delivery · Global'):r.scope==='driver_group'?'Driver Group':r.scope==='category'?'Category':'Seller · Global';
   const rateLabel=r.commission_mode==='fixed'?'TZS '+money(r.fixed_amount):((Number(r.rate)*100).toFixed(2)+'%');
   return '<tr>'+cell(scope)+cell(r.name)+cell(r.scope_id||'—')+cell(rateLabel)+cell(date(r.effective_from))+cell(status)+'</tr>';
  }).join(''):'<tr><td colspan="6" class="empty-state">Hakuna commission rules.</td></tr>';
  $('zpmAllocations').innerHTML=allocations.length?allocations.map(x=>{
   const order=orderMap.get(x.order_id),status=order?.payment_status!=='paid'?'Needs review · payment pending':x.status;
   return '<tr>'+cell(order?.public_order_id||order?.order_number||String(x.order_id).slice(0,8))+cell(String(x.seller_id).slice(0,8)+'…')+cell(money(x.gross_amount))+cell((Number(x.commission_rate||0)*100).toFixed(2)+'%')+cell(money(x.commission_amount))+cell(money(x.net_amount))+cell(status)+'</tr>';
  }).join(''):'<tr><td colspan="7" class="empty-state">Hakuna seller earnings.</td></tr>';

  const payoutRequests=Array.isArray(payoutQueueResult)?payoutQueueResult:(payoutQueueResult?.requests||[]);
  const payoutMethods=Array.isArray(payoutMethodResult)?payoutMethodResult:(payoutMethodResult?.methods||[]);
  const payoutActions=(r)=>{
   if(r.status==='pending')return '<button type="button" class="secondary-btn" data-seller-payout="'+safe(r.id)+'" data-decision="under_review"><i data-lucide="search" aria-hidden="true"></i><span>Review</span></button> <button type="button" class="primary-btn" data-seller-payout="'+safe(r.id)+'" data-decision="approve"><i data-lucide="check-circle" aria-hidden="true"></i><span>Approve</span></button> <button type="button" class="danger-btn" data-seller-payout="'+safe(r.id)+'" data-decision="reject"><i data-lucide="x-circle" aria-hidden="true"></i><span>Reject</span></button>';
   if(r.status==='under_review')return '<button type="button" class="primary-btn" data-seller-payout="'+safe(r.id)+'" data-decision="approve"><i data-lucide="check-circle" aria-hidden="true"></i><span>Approve</span></button> <button type="button" class="danger-btn" data-seller-payout="'+safe(r.id)+'" data-decision="reject"><i data-lucide="x-circle" aria-hidden="true"></i><span>Reject</span></button>';
   if(r.status==='approved')return '<button type="button" class="primary-btn" data-seller-payout="'+safe(r.id)+'" data-decision="paid"><i data-lucide="badge-check" aria-hidden="true"></i><span>Mark paid</span></button>';
   return '<span class="muted">Hakuna kitendo</span>';
  };
  $('zpmSellerPayoutRequests').innerHTML=payoutRequests.length?payoutRequests.map(r=>'<tr>'+cell(r.seller_name||String(r.seller_id).slice(0,8))+cell(r.payout_method_code)+cell((r.payout_account_name||'—')+' · '+(r.payout_account_reference||'—'))+cell(money(r.amount))+cell(r.ledger_items)+cell(r.status)+cell(date(r.requested_at))+'<td class="zpm-payout-actions">'+payoutActions(r)+'</td></tr>').join(''):'<tr><td colspan="8" class="empty-state">Hakuna maombi ya payout yaliyowasilishwa.</td></tr>';
  $('zpmSellerPayoutMethods').innerHTML=payoutMethods.length?payoutMethods.map(m=>'<tr>'+cell(m.seller_name||String(m.seller_id).slice(0,8))+cell(m.network_code)+cell(m.account_name)+cell(m.phone_number)+cell(m.is_primary?'Ndiyo':'Hapana')+cell(m.verification_status)+cell(date(m.created_at))+'<td class="zpm-payout-actions"><button type="button" class="primary-btn" data-seller-payout-method="'+safe(m.id)+'" data-decision="approve"><i data-lucide="shield-check" aria-hidden="true"></i><span>Verify</span></button> <button type="button" class="danger-btn" data-seller-payout-method="'+safe(m.id)+'" data-decision="reject"><i data-lucide="shield-x" aria-hidden="true"></i><span>Reject</span></button></td></tr>').join(''):'<tr><td colspan="8" class="empty-state">Hakuna akaunti mpya zinazosubiri uthibitishaji.</td></tr>';

  $('zpmEvents').innerHTML=events.map(x=>'<tr>'+cell(x.provider_code)+cell(x.provider_event_id)+cell(x.payment_reference)+cell(x.processing_status)+cell(date(x.received_at))+cell(x.error_message||'—')+'</tr>').join('')||'<tr><td colspan="6" class="empty-state">Hakuna provider events zilizopokelewa.</td></tr>';
  const refundRows=Array.isArray(refundResult)?refundResult:(refundResult?.refunds||refundResult?.data||[]);
  $('zpmRefunds').innerHTML=refundRows.length?refundRows.map(r=>'<tr>'+cell(String(r.id).slice(0,8))+cell(String(r.order_id||'—').slice(0,8))+cell(money(r.amount))+cell(r.destination||'Bado haijachaguliwa')+cell(r.status)+cell(date(r.created_at))+'<td><button class="secondary-btn" data-refund="'+safe(r.id)+'" data-decision="approved"><i data-lucide="circle-check" aria-hidden="true"></i><span>Approve</span></button> <button class="danger-btn" data-refund="'+safe(r.id)+'" data-decision="rejected"><i data-lucide="circle-x" aria-hidden="true"></i><span>Reject</span></button> <button class="secondary-btn" data-refund="'+safe(r.id)+'" data-decision="processing"><i data-lucide="clock" aria-hidden="true"></i><span>Processing</span></button> <button class="primary-btn" data-refund="'+safe(r.id)+'" data-decision="paid" data-destination="'+safe(r.destination||'')+'"><i data-lucide="badge-check" aria-hidden="true"></i><span>Mark paid</span></button></td></tr>').join(''):'<tr><td colspan="7" class="empty-state">Hakuna refund requests.</td></tr>';
  $('zpmDisputes').innerHTML=disputes.length?disputes.map(d=>'<tr>'+cell(d.case_number)+cell(String(d.order_id).slice(0,8))+cell(d.issue_type)+cell(money(d.amount))+cell(d.status)+cell(date(d.created_at))+'<td><button class="secondary-btn" data-dispute="'+safe(d.id)+'" data-decision="under_review"><i data-lucide="search" aria-hidden="true"></i><span>Review</span></button> <button class="secondary-btn" data-dispute="'+safe(d.id)+'" data-decision="waiting_for_buyer"><i data-lucide="user-round" aria-hidden="true"></i><span>Wait buyer</span></button> <button class="secondary-btn" data-dispute="'+safe(d.id)+'" data-decision="waiting_for_seller"><i data-lucide="store" aria-hidden="true"></i><span>Wait seller</span></button> <button class="secondary-btn" data-dispute="'+safe(d.id)+'" data-decision="escalated"><i data-lucide="alert-triangle" aria-hidden="true"></i><span>Escalate</span></button> <button class="primary-btn" data-dispute="'+safe(d.id)+'" data-decision="resolved"><i data-lucide="check-check" aria-hidden="true"></i><span>Resolve</span></button> <button class="danger-btn" data-dispute="'+safe(d.id)+'" data-decision="rejected"><i data-lucide="circle-x" aria-hidden="true"></i><span>Reject</span></button></td></tr>').join(''):'<tr><td colspan="7" class="empty-state">Hakuna disputes.</td></tr>';
  $('zpmCodRows').innerHTML=codRows.length?codRows.map(c=>'<tr>'+cell(String(c.checkout_id).slice(0,8))+cell(money(c.amount))+cell(c.collection_reference)+cell(c.order_count)+cell(c.reason)+cell(date(c.confirmed_at))+'</tr>').join(''):'<tr><td colspan="6" class="empty-state">Hakuna COD collection confirmations zilizorekodiwa.</td></tr>';
  const auditRows=Array.isArray(auditResult)?auditResult:[];
  $('zpmAuditRows').innerHTML=auditRows.length?auditRows.map(a=>'<tr>'+cell(a.action)+cell(a.target_type+'/'+a.target_id)+cell(a.reason)+cell(a.result||'recorded')+cell(date(a.created_at))+'</tr>').join(''):'<tr><td colspan="5" class="empty-state">Hakuna payment audit events.</td></tr>';
  const pendingManual=manual.filter(x=>['submitted','verifying'].includes(norm(x.status)));
  $('zpmManualRows').innerHTML=pendingManual.length?pendingManual.map(p=>'<tr>'+cell(p.reference_code)+cell(p.network_code)+cell(money(p.amount))+cell(p.payer_phone||'—')+cell(p.status)+cell(date(p.submitted_at||p.created_at))+'<td><button class="primary-btn" data-manual="'+safe(p.id)+'" data-decision="approve"><i data-lucide="circle-check" aria-hidden="true"></i><span>Approve</span></button> <button class="danger-btn" data-manual="'+safe(p.id)+'" data-decision="reject"><i data-lucide="circle-x" aria-hidden="true"></i><span>Reject</span></button></td></tr>').join(''):'<tr><td colspan="7" class="empty-state">Hakuna manual payments zinazosubiri review.</td></tr>';
  $('zpmRefundCount').textContent=refundRows.filter(x=>['pending','approved','processing'].includes(norm(x.status))).length;
  $('zpmDisputeCount').textContent=disputes.filter(x=>['open','under_review'].includes(norm(x.status))).length;
  $('zpmGatewayCount').textContent=events.filter(x=>!['processed','succeeded','success'].includes(norm(x.processing_status))).length;
  window.__zunePaymentRows=scoped;
  bindActions();
  await loadProviderSettings();
  if(window.lucide?.createIcons)window.lucide.createIcons({attrs:{'stroke-width':1.9}});
 }catch(e){console.error('ZUNE payment center',e);['zpmTransactions','zpmAllocations','zpmEvents','zpmRefunds','zpmDisputes','zpmCodRows','zpmAuditRows','zpmManualRows','zpmSellerPayoutRequests','zpmSellerPayoutMethods'].forEach((id,i)=>empty(id,[7,7,6,7,7,6,5,7,8,8][i],'Imeshindikana kupakia: '+(e.message||'Unknown error')));empty('zcmRulesBody',6,'Imeshindikana kupakia commission rules.');toast('Payment Center: '+(e.message||'Imeshindikana kupakia'),true);}
 finally{if(btn){btn.disabled=false;btn.innerHTML='<i data-lucide="refresh-cw" aria-hidden="true"></i><span>Refresh</span>';if(window.lucide?.createIcons)window.lucide.createIcons({attrs:{'stroke-width':1.9}});}}
}
function renderMethodReadiness(networks){
 const host=$('zpmMethodReadiness');if(!host)return;
 const rows=Array.isArray(networks)?networks:[];
 const methods=[
  {code:'MPESA',name:'M-Pesa',kind:'Mobile money'},
  {code:'AIRTEL_MONEY',name:'Airtel Money',kind:'Mobile money'},
  {code:'MIXX_BY_YAS',name:'Mixx by Yas',kind:'Mobile money'},
  {code:'HALOPESA',name:'HaloPesa',kind:'Mobile money'},
  {code:'BANK',name:'Bank Transfer',kind:'Bank transfer'},
  {code:'VISA_MASTERCARD',name:'Visa / Mastercard',kind:'Card gateway'},
  {code:'COD',name:'Cash on Delivery',kind:'Admin collection workflow'},
  {code:'MANUAL',name:'Manual Payment',kind:'Admin verification workflow'}
 ];
 host.replaceChildren();
 methods.forEach(method=>{
  const item=rows.find(x=>x.code===method.code);
  let state='Workflow available',detail='Inasimamiwa kupitia sehemu yake ya Payments.';
  if(method.code==='COD'||method.code==='MANUAL'){}
  else if(method.code==='VISA_MASTERCARD'){state='API integration required';detail='Haijaunganishwa na card processor; usiwashe kama live gateway.';}
  else if(!item){state='Configuration missing';detail='Provider record haijarudishwa na Admin API.';}
  else{
   const ready=item.is_enabled===true&&item.number_status==='available'&&item.merchant_status==='approved';
   state=ready?'Configured (awaiting live API test)':item.merchant_status==='rejected'?'Merchant application rejected':item.merchant_status==='submitted'?'Merchant approval pending':item.number_status!=='available'?'Receiving account missing':'Not activated';
   detail='Number: '+(item.number_status||'unknown')+' · Merchant: '+(item.merchant_status||'unknown')+' · Enabled: '+(item.is_enabled?'Yes':'No')+'. API collection/disbursement haijathibitishwa.';
  }
  const card=document.createElement('article');card.className='zpm-method-card';
  const title=document.createElement('strong');title.textContent=method.name;
  const kind=document.createElement('small');kind.textContent=method.kind;
  const status=document.createElement('span');status.className='zpm-method-state';status.textContent=state;
  const note=document.createElement('p');note.textContent=detail;
  card.append(title,kind,status,note);host.appendChild(card);
 });
}
async function loadProviderSettings(){
 const host=$('zpmProviderStatus');if(!host)return;
 try{
  const {data,error}=await window.zuneSupabase.functions.invoke('zune-payment-admin',{body:{action:'get_settings'}});
  if(error)throw error;
  const result=data?.result??data;
  const networks=result?.networks||result?.payment_networks||[];
  const settings=result?.settings||{};
  renderMethodReadiness(networks);
  if($('zpmFeeIndividual'))$('zpmFeeIndividual').value=Number(settings.individual_verification_fee_tzs||0);
  if($('zpmFeeStore'))$('zpmFeeStore').value=Number(settings.store_verification_fee_tzs||0);
  if($('zpmPaymentSettings'))$('zpmPaymentSettings').textContent='Payment mode: '+String(settings.payment_mode||'—')+' · Auto API: '+(settings.auto_api_enabled===true?'Enabled':'Disabled')+' · Expiry: '+String(settings.payment_expiry_minutes||'—')+' minutes. Auto API remains off until provider credentials and vendor integration are validated.';
  const saveFee=async(type,inputId)=>{
   const amount=Number($(inputId)?.value),reason=ask('Sababu ya kubadilisha '+type+' verification fee (angalau herufi 5):');
   if(!Number.isFinite(amount)||amount<1||amount>100000000||!reason||reason.length<5)return;
   try{const {data,error}=await window.zuneSupabase.functions.invoke('zune-payment-admin',{body:{action:'update_fee',verification_type:type,amount,reason}});if(error)throw error;if(data?.success===false)throw new Error(data.error||'Fee update failed');toast(type+' verification fee imesasishwa.');await loadProviderSettings();}
   catch(e){toast(e.message||'Fee update imeshindikana',true);}
  };
  if($('zpmSaveIndividualFee'))$('zpmSaveIndividualFee').onclick=()=>saveFee('individual','zpmFeeIndividual');
  if($('zpmSaveStoreFee'))$('zpmSaveStoreFee').onclick=()=>saveFee('store','zpmFeeStore');
  host.textContent='Admin payment API: inapatikana · '+(Array.isArray(networks)?networks.length:0)+' payment networks. API secrets hazionyeshwi wala kuhifadhiwa kwenye browser.';
  $('zpmProviderRows').innerHTML=networks.length?networks.map(n=>'<tr data-network-row="'+safe(n.code)+'">'+cell(n.display_name||n.code)+'<td><input class="field-input" data-net-field="pay_to_number" value="'+safe(n.pay_to_number||'')+'" maxlength="80"></td><td><input class="field-input" data-net-field="pay_to_name" value="'+safe(n.pay_to_name||'')+'" maxlength="120"></td><td><select class="field-input" data-net-field="number_status"><option value="available" '+(n.number_status==='available'?'selected':'')+'>Available</option><option value="missing" '+(n.number_status==='missing'?'selected':'')+'>Missing</option></select><select class="field-input" data-net-field="merchant_status"><option value="not_started" '+(n.merchant_status==='not_started'?'selected':'')+'>Not started</option><option value="submitted" '+(n.merchant_status==='submitted'?'selected':'')+'>Submitted</option><option value="approved" '+(n.merchant_status==='approved'?'selected':'')+'>Approved</option><option value="rejected" '+(n.merchant_status==='rejected'?'selected':'')+'>Rejected</option></select></td><td><input type="checkbox" data-net-field="is_enabled" '+(n.is_enabled?'checked':'')+'></td><td><input class="field-input" data-net-field="instructions" value="'+safe(n.instructions||'')+'" maxlength="500"></td><td><button type="button" class="primary-btn" '+(n.code==='VISA_MASTERCARD'?'disabled title="Card gateway API integration is required"':'data-save-network="'+safe(n.code)+'"')+'>'+(n.code==='VISA_MASTERCARD'?'API integration required':'Hifadhi')+'</button></td></tr>').join(''):'<tr><td colspan="7" class="empty-state">Hakuna payment networks zilizosanidiwa.</td></tr>';
  // External collection rails remain locked until merchant credentials and live API adapters are verified.
  document.querySelectorAll('[data-network-row]').forEach(row=>{
   const code=row.dataset.networkRow;
   if(!['COD','MANUAL'].includes(code)){
    const toggle=row.querySelector('[data-net-field="is_enabled"]');
    if(toggle){toggle.checked=false;toggle.disabled=true;toggle.title='Imefungwa hadi merchant approval, credentials na API test vikamilike.';}
    const note=document.createElement('small');note.className='zpm-network-lock-note';
    note.textContent='IMEZIMWA: inahitaji merchant account na API integration iliyojaribiwa.';
    row.lastElementChild?.appendChild(note);
   }
  });
  document.querySelectorAll('[data-save-network]').forEach(button=>button.onclick=async()=>{
   const row=button.closest('[data-network-row]'),code=button.dataset.saveNetwork;
   const value=key=>row.querySelector('[data-net-field="'+key+'"]');
   const reason=ask('Sababu ya kubadilisha payment network '+code+' (angalau herufi 5):');if(!reason||reason.length<5)return;
   const body={action:'update_network',code,pay_to_number:value('pay_to_number').value,pay_to_name:value('pay_to_name').value,
    number_status:value('number_status').value,merchant_status:value('merchant_status').value,is_enabled:['COD','MANUAL'].includes(code)?value('is_enabled').checked:false,
    instructions:value('instructions').value,admin_note:'Updated from Admin Payment Center',reason};
   button.disabled=true;
   try{const {data,error}=await window.zuneSupabase.functions.invoke('zune-payment-admin',{body});if(error)throw error;if(data?.success===false)throw new Error(data.error||'Network update failed');toast('Payment network '+code+' imesasishwa.');await loadProviderSettings();}
   catch(e){toast(e.message||'Imeshindikana kusasisha network',true);}
   finally{button.disabled=false;}
  });
 }catch(e){host.textContent='Provider settings hazijapatikana: '+(e.message||'API error');empty('zpmProviderRows',7,'Imeshindikana kusoma payment networks.');}
}
async function saveCommissionRates(){
 const seller=Number($('zcmSellerRateInput')?.value),driver=Number($('zcmDriverRateInput')?.value);
 if(!Number.isFinite(seller)||!Number.isFinite(driver)||seller<0||seller>100||driver<0||driver>100){
  toast('Weka viwango sahihi kati ya 0 na 100.',true);return;
 }
 const reason=ask('Eleza sababu ya kubadilisha Seller na Driver Commission rates (angalau herufi 5):');
 if(!reason||reason.length<5){toast('Sababu ya mabadiliko inahitajika (angalau herufi 5).',true);return;}
 const button=$('saveCommissionRatesBtn');if(button){button.disabled=true;button.textContent='Inahifadhi...';}
 try{
  const result=await rpc('zune_admin_update_commission_rates',{
   p_seller_rate:seller/100,p_driver_rate:driver/100,p_reason:reason
  });
  if(!result?.ok)throw new Error('Commission rates hazikuhifadhiwa.');
  toast('Seller Commission '+(Number(result.seller_rate)*100).toFixed(2)+'% na Driver Commission '+(Number(result.driver_rate)*100).toFixed(2)+'% zimehifadhiwa.');
  await load();
 }catch(error){toast(error?.message||'Imeshindikana kuhifadhi commission rates.',true);}
 finally{if(button){button.disabled=false;button.textContent='Hifadhi viwango';}}
}
function bindActions(){
 document.querySelectorAll('[data-refund]').forEach(b=>b.onclick=async()=>{
  const id=b.dataset.refund,decision=b.dataset.decision;
  const reason=ask('Eleza sababu ya '+decision+' refund (angalau herufi 5):');if(!reason||reason.length<5)return;
  let reference=null;
  if(decision==='paid'){reference=ask('Weka transaction/reference ya uthibitisho wa kurejesha fedha (angalau herufi 3):');if(!reference||reference.length<3){toast('Refund haiwezi kuwekwa Imelipwa bila uthibitisho/reference.',true);return;}}
  b.disabled=true;const oldText=b.textContent;b.textContent='Inachakata...';try{await rpc('admin_review_wallet_refund',{p_refund_id:id,p_decision:decision,p_reason:reason,p_provider_refund_reference:reference});toast('Refund imesasishwa: '+decision);await load();}catch(e){toast(e.message||'Refund review imeshindikana',true);}finally{b.disabled=false;b.textContent=oldText;}
 });
 document.querySelectorAll('[data-dispute]').forEach(b=>b.onclick=async()=>{
  const decision=b.dataset.decision,id=b.dataset.dispute;
  const reason=ask('Sababu ya uamuzi wa dispute (angalau herufi 5):');if(!reason||reason.length<5)return;
  const resolution=['resolved','rejected'].includes(decision)?ask('Andika uamuzi/maelezo ya mwisho (angalau herufi 5):'):null;
  if(['resolved','rejected'].includes(decision)&&(!resolution||resolution.length<5))return;
  b.disabled=true;const oldText=b.textContent;b.textContent='Inachakata...';try{await rpc('zune_admin_review_dispute',{p_dispute_id:id,p_decision:decision,p_reason:reason,p_resolution:resolution});toast('Dispute imesasishwa: '+decision);await load();}catch(e){toast(e.message||'Dispute review imeshindikana',true);}finally{b.disabled=false;b.textContent=oldText;}
 });

 document.querySelectorAll('[data-seller-payout-method]').forEach(b=>b.onclick=async()=>{
  const reason=ask('Sababu ya '+(b.dataset.decision==='approve'?'kuthibitisha':'kukataa')+' akaunti ya payout (angalau herufi 5):');
  if(!reason||reason.length<5)return;
  b.disabled=true;
  try{await rpc('zune_admin_review_seller_payout_method',{p_method_id:b.dataset.sellerPayoutMethod,p_decision:b.dataset.decision,p_reason:reason});toast('Hali ya akaunti ya payout imesasishwa.');await load();}
  catch(e){toast(e.message||'Uthibitishaji wa akaunti umeshindikana',true);}
  finally{b.disabled=false;}
 });
 document.querySelectorAll('[data-seller-payout]').forEach(b=>b.onclick=async()=>{
  const decision=b.dataset.decision;
  const reason=ask('Sababu ya '+decision+' seller payout (angalau herufi 5):');
  if(!reason||reason.length<5)return;
  let reference=null;
  if(decision==='paid'){reference=ask('Weka reference ya muamala halisi uliotumwa (angalau herufi 5):');if(!reference||reference.length<5){toast('Haiwezi kuwekwa Imelipwa bila reference halisi ya muamala.',true);return;}}
  b.disabled=true;
  try{await rpc('zune_admin_review_seller_payout',{p_request_id:b.dataset.sellerPayout,p_decision:decision,p_reason:reason,p_payout_reference:reference});toast('Seller payout imesasishwa: '+decision);await load();}
  catch(e){toast(e.message||'Seller payout review imeshindikana',true);}
  finally{b.disabled=false;}
 });

 document.querySelectorAll('[data-manual]').forEach(b=>b.onclick=async()=>{
  const reason=ask('Sababu ya payment review (angalau herufi 5):');if(!reason||reason.length<5)return;
  b.disabled=true;const oldText=b.textContent;b.textContent='Inachakata...';try{await rpc('zune_admin_review_payment',{p_payment_id:b.dataset.manual,p_decision:b.dataset.decision,p_reason:reason});toast('Manual payment review imekamilika.');await load();}catch(e){toast(e.message||'Payment review imeshindikana',true);}finally{b.disabled=false;b.textContent=oldText;}
 });
}
async function confirmCod(e){
 e.preventDefault();
 const form=e.currentTarget;
 const checkout=$('zpmCodCheckout').value.trim(),amount=Number($('zpmCodAmount').value),reference=$('zpmCodReference').value.trim(),reason=$('zpmCodReason').value.trim();
 if(!checkout||!Number.isFinite(amount)||amount<=0||reference.length<5||reason.length<5){toast('Jaza checkout UUID, kiasi sahihi, reference na sababu (angalau herufi 5).',true);return;}
 const submit=form.querySelector('button[type=submit]');submit.disabled=true;
 try{const result=await rpc('zune_admin_confirm_cod_collection',{p_checkout_id:checkout,p_amount:amount,p_collection_reference:reference,p_reason:reason});toast('COD imethibitishwa. Ref: '+result.confirmation_id);form.reset();await load();}
 catch(e){toast(e.message||'COD confirmation imeshindikana',true);}
 finally{submit.disabled=false;}
}
function exportCsv(){
 const rows=window.__zunePaymentRows||[];
 const columns=['orderId','orderLabels','buyerId','amount','provider','network','status','reference','date'];
 const quote=value=>'"'+String(Array.isArray(value)?value.join(' | '):value??'').replace(/"/g,'""')+'"';
 const csv=[columns.join(','),...rows.map(row=>columns.map(key=>quote(row[key])).join(','))].join('\r\n');
 const blob=new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8;'});
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download='zune-payment-reconciliation.csv';document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url);
}
function init(){
 const from=$('zpmDateFrom'),to=$('zpmDateTo');
 if(from&&!from.value)from.value='2000-01-01';
 if(to&&!to.value)to.value=new Date().toISOString().slice(0,10);
 $('refreshZunePayments')?.addEventListener('click',load);
 $('refreshCommissionsBtn')?.addEventListener('click',load);
 $('saveCommissionRatesBtn')?.addEventListener('click',saveCommissionRates);
 $('zpmApplyFilters')?.addEventListener('click',load);
 $('zpmSearch')?.addEventListener('input',()=>{transactionPage=0;renderTransactions(window.__zunePaymentRows||[]);});
 $('zpmStatusFilter')?.addEventListener('change',()=>{transactionPage=0;renderTransactions(window.__zunePaymentRows||[]);});
 $('zpmCodForm')?.addEventListener('submit',confirmCod);
 $('zpmExport')?.addEventListener('click',exportCsv);
 loadRateLabels().catch(error=>console.warn('Admin commission rate labels',error));
 if(location.hash==='#payments')load();
}
document.addEventListener('DOMContentLoaded',init);
document.addEventListener('zune:page-changed',e=>{if(e.detail?.page==='payments'||e.detail?.page==='commissions')load();});
window.ZUNE_PAYMENT_CENTER={load,loadProviderSettings};
})();