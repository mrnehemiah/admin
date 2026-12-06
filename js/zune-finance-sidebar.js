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
function view(id,label){const el=document.createElement('section');el.className='zune-finance-view';el.dataset.financeView=id;el.setAttribute('aria-label',label);return el;}
function panel(id,label){const v=view(id,label),el=document.getElementById(id==='wallet'?'zuneFinanceWalletPanel':id);if(el)v.appendChild(el);return v;}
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
 const drivers=panel('driverPaymentsAdmin','Driver Payments');
 const refunds=panel('zuneFinanceRefunds','Refunds');
 const disputes=panel('zuneFinanceDisputes','Disputes and Fraud');
 const reconciliation=panel('zuneFinanceReconciliation','Reconciliation');
 const gateway=panel('zuneFinanceGatewayEvents','Gateway and API Events');
 const audit=panel('zuneFinanceAudit','Finance Audit Log');
 const workspace=document.createElement('div');workspace.className='zune-finance-workspace';
 const sidebar=document.createElement('aside');sidebar.className='zune-finance-sidebar';sidebar.setAttribute('aria-label','Payments navigation');
 sidebar.innerHTML='<div class="zune-finance-brand"><span class="zune-finance-brand-mark">Z</span><span><strong>ZUNE FINANCE</strong><small>PAYMENTS CONTROL CENTER</small></span></div><a class="zune-finance-exit" href="#dashboard" data-page="dashboard">← Rudi Main Admin</a><nav class="zune-finance-nav" aria-label="Finance sections"></nav>';
 const nav=$('.zune-finance-nav',sidebar);
 menu.forEach(item=>{const b=document.createElement('button');b.type='button';b.dataset.financeView=item.id;b.innerHTML='<span class="zfn-icon" aria-hidden="true">'+item.icon+'</span><span>'+item.label+'</span>';b.addEventListener('click',()=>activate(item.id));nav.appendChild(b);});
 const content=document.createElement('div');content.className='zune-finance-content';
 [overview,transactions,methods,manual,cod,wallet,seller,drivers,refunds,disputes,reconciliation,gateway,audit].forEach(v=>content.appendChild(v));
 workspace.append(sidebar,content);
 const intro=$('.section-intro',page);if(intro)intro.insertAdjacentElement('afterend',workspace);else page.appendChild(workspace);
 initialized=true;activate('overview');
}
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