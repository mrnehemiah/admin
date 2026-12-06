(()=>{'use strict';
const $=(s,r=document)=>r.querySelector(s);
const menu=[
{id:'overview',label:'Finance Overview',icon:'chart-no-axes-combined'},
{id:'transactions',label:'Transactions',icon:'receipt-text'},
{id:'methods',label:'Payment Methods',icon:'wallet-cards'},
{id:'manual',label:'Manual Verification',icon:'file-check'},
{id:'cod',label:'COD Management',icon:'banknote'},
{id:'wallet',label:'Wallet Management',icon:'wallet'},
{id:'seller',label:'Seller Earnings',icon:'store'},
{id:'sellerPayouts',label:'Seller Payouts',icon:'wallet-cards'},
{id:'drivers',label:'Driver Payments',icon:'truck'},
{id:'refunds',label:'Refunds',icon:'receipt'},
{id:'disputes',label:'Disputes & Fraud',icon:'shield-alert'},
{id:'reconciliation',label:'Reconciliation',icon:'scale'},
{id:'gateway',label:'Gateway & API Events',icon:'webhook'},
{id:'audit',label:'Finance Audit Log',icon:'clipboard-list'}
];
const descriptions={"overview":"Muhtasari wa fedha: malipo yaliyothibitishwa, yanayosubiri, yaliyoshindwa, commission, refunds na disputes. Tumia Refresh kusoma takwimu mpya.","transactions":"Orodha ya malipo ya oda. Tumia vichujio vya tarehe, hali na maandishi kwenye Reconciliation; jedwali hili ni la kusoma na kufuatilia reference.","methods":"Sanidi njia za malipo, namba za kupokea fedha, hali ya merchant na ada za verification. Hifadhi huhitaji sababu; gateway za kadi haziwezeshwi bila API.","manual":"Kagua malipo ya mkono yaliyowasilishwa. Approve au Reject huhitaji sababu na huhifadhi uamuzi wa Admin kwenye audit trail.","cod":"Thibitisha COD baada ya kupokea fedha halisi. Linganisha kiasi, checkout na receipt/reference; oda kukamilika pekee si uthibitisho wa malipo.","wallet":"Muhtasari wa Admin Wallet na ledger ya miamala. Taarifa hutoka kwenye financial RPC na wallet transaction ledger.","seller":"Ledger ya mauzo ya seller, gross, commission na net. Rekodi za available, reserved na paid zinaonyesha hali ya fedha.",
"sellerPayouts":"Kagua akaunti za kupokea malipo, maombi ya seller payout, approve/reject na rekodi ya malipo yaliyotumwa kwa reference halisi.","drivers":"Rekodi na fuatilia malipo ya madereva. Malipo yakionyeshwa Imelipwa yanahitaji uthibitisho wa kutuma fedha nje ya mfumo.","refunds":"Kagua maombi ya kurejesha fedha. Approve, Reject, Processing na Mark paid ni maamuzi tofauti; Mark paid inahitaji ushahidi wa kurejesha fedha.","disputes":"Chunguza migogoro ya malipo. Weka hali ya review, subiri ushahidi, escalate au funga kesi kwa maelezo ya mwisho.","reconciliation":"Chagua kipindi, chuja kwa hali au neno, kisha tumia Export CSV kutoa rekodi zinazoonekana.","gateway":"Fuatilia webhook/provider events, status na makosa. Hii ni audit ya matukio; haianzishi malipo wala kuunganisha gateway.","audit":"Historia ya vitendo vya kifedha vya Admin, sababu, matokeo na muda. Rekodi hizi ni za ukaguzi na hazihaririwi hapa."};
let initialized=false;
function view(id,label){const el=document.createElement('section');el.className='zune-finance-view';el.dataset.financeView=id;el.setAttribute('aria-label',label);return el;}
function panel(id,label){const v=view(id,label),el=document.getElementById(id==='wallet'?'zuneFinanceWalletPanel':id);if(el)v.appendChild(el);else{const note=document.createElement('div');note.className='notice-box zune-finance-missing';note.textContent='Sehemu hii haijaunganishwa kwenye ukurasa huu bado. Hakuna kitendo kitakachodaiwa kufanikiwa bila backend yake.';v.appendChild(note);}return v;}
function build(){
 const page=$('[data-section="payments"]');if(!page||page.dataset.financeWorkspace==='ready')return;
 page.dataset.financeWorkspace='ready';
 $('.zune-finance-menu',page)?.remove();
 const summary=$('.metrics-grid.compact-metrics',page);
 const overview=view('overview','Finance Overview');if(summary)overview.appendChild(summary);
 const transactions=panel('zuneFinanceTransactions','Transactions');
 const methods=panel('zuneFinanceMethods','Payment Methods');
 const manual=panel('zuneFinanceManual','Manual Verification');
 const cod=panel('zuneFinanceCod','COD Management');
 const codHistory=document.getElementById('zuneFinanceCodHistory');if(codHistory)cod.appendChild(codHistory);
 const walletSection=document.getElementById('walletPage');
 const wallet=view('wallet','Wallet Management');
 if(walletSection){walletSection.classList.remove('page-section','active');walletSection.removeAttribute('data-section');walletSection.id='zuneFinanceWalletPanel';wallet.appendChild(walletSection);}
 const seller=panel('zuneFinanceSellerEarnings','Seller Earnings');
 const sellerPayouts=panel('zuneFinanceSellerPayouts','Seller Payouts');
 const drivers=panel('driverPaymentsAdmin','Driver Payments');
 const refunds=panel('zuneFinanceRefunds','Refunds');
 const disputes=panel('zuneFinanceDisputes','Disputes and Fraud');
 const reconciliation=panel('zuneFinanceReconciliation','Reconciliation');
 const gateway=panel('zuneFinanceGatewayEvents','Gateway and API Events');
 const audit=panel('zuneFinanceAudit','Finance Audit Log');
 const workspace=document.createElement('div');workspace.className='zune-finance-workspace';
 const sidebar=document.createElement('aside');sidebar.className='zune-finance-sidebar';sidebar.setAttribute('aria-label','Payments navigation');
 sidebar.innerHTML='<div class="zune-finance-brand"><span class="zune-finance-brand-mark">Z</span><span><strong>ZUNE FINANCE</strong><small>PAYMENTS CONTROL CENTER</small></span></div><a class="zune-finance-exit" href="#dashboard" data-page="dashboard"><i data-lucide="arrow-left" aria-hidden="true"></i><span>Rudi Main Admin</span></a><nav class="zune-finance-nav" aria-label="Finance sections"></nav>';
 const nav=$('.zune-finance-nav',sidebar);
 menu.forEach(item=>{const b=document.createElement('button');b.type='button';b.dataset.financeView=item.id;b.setAttribute('aria-controls','zune-finance-view-'+item.id);b.setAttribute('aria-label',item.label+'. '+descriptions[item.id]);b.title=descriptions[item.id];b.innerHTML='<span class="zfn-icon" aria-hidden="true"><i data-lucide="'+item.icon+'"></i></span><span>'+item.label+'</span>';b.addEventListener('click',()=>activate(item.id));nav.appendChild(b);});
 const content=document.createElement('div');content.className='zune-finance-content';
 [overview,transactions,methods,manual,cod,wallet,seller,sellerPayouts,drivers,refunds,disputes,reconciliation,gateway,audit].forEach(v=>{v.id='zune-finance-view-'+v.dataset.financeView;const intro=document.createElement('div');intro.className='zune-finance-view-intro';const copy=document.createElement('p');copy.textContent=descriptions[v.dataset.financeView]||'Taarifa na vitendo vya sehemu hii.';const refresh=document.createElement('button');refresh.type='button';refresh.className='secondary-btn';refresh.dataset.financeRefresh=v.dataset.financeView;refresh.innerHTML='<i data-lucide="refresh-cw" aria-hidden="true"></i><span>Sasisha taarifa</span>';refresh.setAttribute('aria-label','Sasisha taarifa za '+v.getAttribute('aria-label'));refresh.addEventListener('click',()=>refreshView(v.dataset.financeView,refresh));intro.append(copy,refresh);v.prepend(intro);content.appendChild(v);});
 workspace.append(sidebar,content);
 const intro=$('.section-intro',page);if(intro)intro.insertAdjacentElement('afterend',workspace);else page.appendChild(workspace);
 if(window.lucide?.createIcons)window.lucide.createIcons({attrs:{'stroke-width':1.9}});
 initialized=true;activate('overview');
}
async function refreshView(id,button){if(button){button.disabled=true;button.innerHTML='<i data-lucide="loader-circle" aria-hidden="true"></i><span>Inasasisha...</span>';if(window.lucide?.createIcons)window.lucide.createIcons({attrs:{'stroke-width':1.9}});}try{if(id==='wallet')await window.ZUNE_WALLET?.load?.();else if(id==='drivers')await window.ZUNE_DRIVER_PAYMENTS_ADMIN?.load?.();else await window.ZUNE_PAYMENT_CENTER?.load?.();}finally{if(button){button.disabled=false;button.innerHTML='<i data-lucide="refresh-cw" aria-hidden="true"></i><span>Sasisha taarifa</span>';if(window.lucide?.createIcons)window.lucide.createIcons({attrs:{'stroke-width':1.9}});}}}
function activate(id){
 const page=$('[data-section="payments"]');if(!page)return;
 page.querySelectorAll('.zune-finance-view').forEach(v=>v.classList.toggle('active',v.dataset.financeView===id));
 page.querySelectorAll('.zune-finance-nav [data-finance-view]').forEach(b=>{if(b.dataset.financeView===id)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
 document.body.classList.toggle('finance-mode',window.ZUNE_ROUTER?.current==='payments'||location.hash==='#payments');
 if(id==='wallet')window.ZUNE_WALLET?.load?.();
 if(id==='drivers')window.ZUNE_DRIVER_PAYMENTS_ADMIN?.load?.();
}
document.addEventListener('zune:page-changed',e=>{
 const active=e.detail?.page==='payments';document.body.classList.toggle('finance-mode',active);
 if(active)build();
});
document.addEventListener('DOMContentLoaded',()=>{if(location.hash==='#payments')build();});
window.ZUNE_FINANCE_SIDEBAR={activate,build};
})();