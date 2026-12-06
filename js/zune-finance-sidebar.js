(()=>{'use strict';
const $=(s,r=document)=>r.querySelector(s);
const menu=[
 {id:'overview',label:'Finance Overview',icon:'▦'},
 {id:'transactions',label:'Transactions',icon:'↔'},
 {id:'methods',label:'Payment Methods',icon:'▣'},
 {id:'manual',label:'Manual Verification',icon:'✓'},
 {id:'cod',label:'COD Management',icon:'▤'},
 {id:'wallet',label:'Wallet Management',icon:'◈'},
 {id:'seller',label:'Seller Earnings',icon:'▥'},
 {id:'drivers',label:'Driver Payments',icon:'⇢'},
 {id:'refunds',label:'Refunds',icon:'↶'},
 {id:'disputes',label:'Disputes & Fraud',icon:'⚖'},
 {id:'reconciliation',label:'Reconciliation',icon:'≋'},
 {id:'gateway',label:'Gateway & API Events',icon:'⌘'},
 {id:'audit',label:'Finance Audit Log',icon:'◷'}
];
let initialized=false;
function makeView(id,label){const view=document.createElement('section');view.className='zune-finance-view';view.dataset.financeView=id;view.setAttribute('aria-label',label);return view;}
function move(id,view){const el=document.getElementById(id);if(el)view.appendChild(el);return el;}
function build(){
 const page=$('[data-section="payments"]');if(!page||page.dataset.financeWorkspace==='ready')return;
 page.dataset.financeWorkspace='ready';
 $('.zune-finance-menu',page)?.remove();
 const summary=$('.metrics-grid.compact-metrics',page);
 const reconciliation=move('zuneFinanceReconciliation',makeView('reconciliation','Reconciliation'));
 const transactions=move('zuneFinanceTransactions',makeView('transactions','Transactions'));
 const methods=move('zuneFinanceMethods',makeView('methods','Payment Methods'));
 const manual=move('zuneFinanceManual',makeView('manual','Manual Verification'));
 const cod=move('zuneFinanceCod',makeView('cod','COD Management'));
 const codHistory=move('zuneFinanceCodHistory',cod||makeView('cod','COD Management'));
 const seller=move('zuneFinanceSellerEarnings',makeView('seller','Seller Earnings'));
 const drivers=move('driverPaymentsAdmin',makeView('drivers','Driver Payments'));
 const refunds=move('zuneFinanceRefunds',makeView('refunds','Refunds'));
 const disputes=move('zuneFinanceDisputes',makeView('disputes','Disputes & Fraud'));
 const gateway=move('zuneFinanceGatewayEvents',makeView('gateway','Gateway and API Events'));
 const audit=move('zuneFinanceAudit',makeView('audit','Finance Audit Log'));
 const wallet=document.getElementById('walletPage');
 if(wallet){wallet.classList.remove('page-section','active');wallet.removeAttribute('data-section');wallet.id='zuneFinanceWalletPanel';}
 const walletView=makeView('wallet','Wallet Management');if(wallet)walletView.appendChild(wallet);
 const overview=makeView('overview','Finance Overview');if(summary)overview.appendChild(summary);
 const views=[overview,transactions,methods,manual,cod,walletView,seller,drivers,refunds,disputes,reconciliation,gateway,audit];
 const workspace=document.createElement('div');workspace.className='zune-finance-workspace';
 const sidebar=document.createElement('aside');sidebar.className='zune-finance-sidebar';sidebar.setAttribute('aria-label','Payments navigation');
 sidebar.innerHTML='<div class="zune-finance-brand"><span class="zune-finance-brand-mark">Z</span><span><strong>ZUNE FINANCE</strong><small>PAYMENTS CONTROL CENTER</small></span></div><a class="zune-finance-exit" href="#dashboard" data-page="dashboard">← Rudi Main Admin</a><nav class="zune-finance-nav" aria-label="Finance sections"></nav>';
 const nav=$('.zune-finance-nav',sidebar);
 menu.forEach(item=>{const b=document.createElement('button');b.type='button';b.dataset.financeView=item.id;b.innerHTML='<span class="zfn-icon" aria-hidden="true">'+item.icon+'</span><span>'+item.label+'</span>';b.addEventListener('click',()=>activate(item.id));nav.appendChild(b);});
 const content=document.createElement('div');content.className='zune-finance-content';
 views.forEach(v=>{if(v)content.appendChild(v);});
 workspace.append(sidebar,content);
 const anchor=page.querySelector('.section-intro');
 if(anchor)anchor.insertAdjacentElement('afterend',workspace);else page.appendChild(workspace);
 if(cod&&codHistory&&codHistory!==cod)cod.appendChild(codHistory);
 initialized=true;
 activate('overview');
}
function activate(id){
 const page=$('[data-section="payments"]');if(!page)return;
 page.querySelectorAll('[data-finance-view].zune-finance-view').forEach(v=>v.classList.toggle('active',v.dataset.financeView===id));
 page.querySelectorAll('.zune-finance-nav [data-finance-view]').forEach(b=>{if(b.dataset.financeView===id)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
 document.body.classList.toggle('finance-mode',window.ZUNE_ROUTER?.current==='payments'||location.hash==='#payments');
 if(id==='wallet')window.ZUNE_WALLET?.load?.();
 if(id==='drivers')window.ZUNE_DRIVER_PAYMENTS?.load?.();
 const active=page.querySelector('.zune-finance-view.active');
 if(active)active.scrollIntoView({behavior:'smooth',block:'start'});
}
document.addEventListener('zune:page-changed',e=>{
 const isFinance=e.detail?.page==='payments';
 document.body.classList.toggle('finance-mode',isFinance);
 if(isFinance){build();if(!initialized)build();}
});
document.addEventListener('DOMContentLoaded',()=>{if(location.hash==='#payments')build();});
window.ZUNE_FINANCE_SIDEBAR={activate,build};
})();