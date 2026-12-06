(() => {
'use strict';
const $=id=>document.getElementById(id),state={range:'30d',loading:false,data:null};
const fmt=n=>Number(n||0).toLocaleString('en-TZ',{maximumFractionDigits:2});
const money=n=>'TSh '+fmt(n);
const set=(id,v)=>{const e=$(id);if(e)e.textContent=v??'—';};
const names={'7d':'Siku 7 zilizopita','30d':'Siku 30 zilizopita','90d':'Siku 90 zilizopita',month:'Mwezi huu',lastMonth:'Mwezi uliopita',all:'Tangu mwanzo'};
function windowRange(){const now=new Date();let from,to=now;if(state.range==='all')from=new Date('1970-01-01T00:00:00Z');else if(state.range==='month')from=new Date(now.getFullYear(),now.getMonth(),1);else if(state.range==='lastMonth'){from=new Date(now.getFullYear(),now.getMonth()-1,1);to=new Date(now.getFullYear(),now.getMonth(),1);}else{from=new Date(now);from.setDate(from.getDate()-(state.range==='7d'?7:state.range==='90d'?90:30));}return{from,to};}
function inWindow(row,range,field='created_at'){const d=row[field]?new Date(row[field]):null;return d&&!Number.isNaN(+d)&&d>=range.from&&d<range.to;}
function sum(rows,field){return rows.reduce((n,r)=>n+(Number(r[field])||0),0);}
function statusCounts(rows,field='status'){const map=new Map();rows.forEach(r=>{const k=String(r[field]??'unknown').trim().toLowerCase()||'unknown';map.set(k,(map.get(k)||0)+1);});return [...map].sort((a,b)=>b[1]-a[1]).map(([label,value])=>({label,value}));}
function entryCounts(rows,field){const map=new Map();rows.forEach(r=>{const k=String(r[field]??'unknown').trim().toLowerCase()||'unknown';map.set(k,(map.get(k)||0)+1);});return [...map].sort((a,b)=>b[1]-a[1]).map(([label,value])=>({label,value}));}
function bars(id,items,formatter=fmt){const host=$(id);host.replaceChildren();if(!items.length){const p=document.createElement('p');p.className='pwi-state';p.textContent='Hakuna rekodi katika kipindi hiki.';host.append(p);return;}const max=Math.max(1,...items.map(x=>Number(x.value)||0));items.forEach(item=>{const row=document.createElement('div');row.className='pwi-row';const top=document.createElement('div');top.className='pwi-row-top';const label=document.createElement('span');label.textContent=item.label;const val=document.createElement('b');val.textContent=formatter(item.value);top.append(label,val);const track=document.createElement('div');track.className='pwi-track';const fill=document.createElement('span');fill.style.width=Math.min(100,Math.max(0,Number(item.value)||0)/max*100)+'%';track.append(fill);row.append(top,track);host.append(row);});}
async function authorize(c){const {data:{session},error:se}=await c.auth.getSession();if(se)throw se;if(!session?.user){location.replace('../login.html?redirect='+encodeURIComponent(location.pathname+location.search));throw new Error('Ingia tena kwenye akaunti ya Admin.');}const {data:p,error}=await c.from('profiles').select('id,role,account_status').eq('id',session.user.id).maybeSingle();if(error)throw error;if(!p||String(p.role||'').toLowerCase()!=='admin'||/blocked|suspend|disabled|removed/i.test(String(p.account_status||''))){await c.auth.signOut();throw new Error('Akaunti hii haina mamlaka ya Admin Mkuu.');}}
async function fetchAll(c,table,columns){let rows=[],offset=0;while(offset<20000){const {data,error}=await c.from(table).select(columns).range(offset,offset+999);if(error)throw new Error(table+': '+error.message);const batch=Array.isArray(data)?data:[];rows=rows.concat(batch);if(batch.length<1000)break;offset+=1000;}if(rows.length>=20000)throw new Error(table+': rekodi 20,000 zimefikiwa; pagination zaidi inahitajika.');return rows;}
function render(d){state.data=d;const range=windowRange();
const paidOrders=d.orderPayments.filter(r=>String(r.status||'').toLowerCase()==='paid'&&inWindow(r,range,'paid_at')||String(r.status||'').toLowerCase()==='paid'&&!r.paid_at&&inWindow(r,range));
const paidVerification=d.verificationPayments.filter(r=>String(r.status||'').toLowerCase()==='paid'&&inWindow(r,range,r.verified_at?'verified_at':'created_at'));
const paidLegacy=d.legacyPayments.filter(r=>String(r.payment_status||'').toLowerCase()==='paid'&&inWindow(r,range));
const allocations=d.allocations.filter(r=>inWindow(r,range));
const paidAllocations=allocations.filter(r=>String(r.payout_status||'').toLowerCase()==='paid');
const withdrawals=d.withdrawals.filter(r=>inWindow(r,range));
const pendingWithdrawals=withdrawals.filter(r=>['pending','under_review','approved','processing'].includes(String(r.status||'').toLowerCase()));
const creator=d.creatorWithdrawals.filter(r=>inWindow(r,range));
const driver=d.driverPayments.filter(r=>inWindow(r,range));
const walletEntries=d.walletLedger.filter(r=>inWindow(r,range));
const paymentEntries=d.paymentLedger.filter(r=>inWindow(r,range));
const tShRows=rows=>rows.filter(r=>!r.currency||String(r.currency).toUpperCase()==='TZS');
set('pwiOrderPaid',money(sum(paidOrders.filter(r=>String(r.currency||'TZS').toUpperCase()==='TZS'),'amount')));
set('pwiVerificationPaid',money(sum(paidVerification.filter(r=>String(r.currency||'TZS').toUpperCase()==='TZS'),'amount')));
set('pwiLegacyPaid',money(sum(paidLegacy,'amount')));
set('pwiCommission',money(sum(allocations,'commission_amount')));
set('pwiWalletBalance',money(sum(d.wallets,'balance')));
set('pwiWithdrawals',money(sum(pendingWithdrawals.filter(r=>String(r.currency||'TZS').toUpperCase()==='TZS'),'amount')));
set('pwiSellerPayouts',money(sum(paidAllocations,'seller_net_amount')));
set('pwiDriverPayouts',money(sum(driver.filter(r=>String(r.status||'').toLowerCase()==='paid'),'net_amount')));
bars('pwiOrderStatus',statusCounts(d.orderPayments.filter(r=>inWindow(r,range))));
bars('pwiVerificationStatus',statusCounts(d.verificationPayments.filter(r=>inWindow(r,range))));
bars('pwiLegacyStatus',statusCounts(d.legacyPayments.filter(r=>inWindow(r,range)),'payment_status'));
bars('pwiSellerPayoutStatus',statusCounts(allocations,'payout_status'));
bars('pwiWithdrawalStatus',statusCounts(withdrawals));
bars('pwiWalletLedger',entryCounts(walletEntries,'entry_type'));
const flows=new Map();paymentEntries.forEach(r=>{const currency=String(r.currency||'unknown').toUpperCase();const direction=String(r.direction||'unknown').toLowerCase();const k=direction+' · '+currency;flows.set(k,(flows.get(k)||0)+(Number(r.amount)||0));});bars('pwiPaymentLedger',[...flows].map(([label,value])=>({label,value})),fmt);
bars('pwiCommissionRules',[{label:'Active rules (snapshot)',value:d.commissionRules.filter(r=>r.is_active===true).length},{label:'Inactive rules (snapshot)',value:d.commissionRules.filter(r=>r.is_active===false).length}]);
bars('pwiCreatorStatus',statusCounts(creator));
bars('pwiDriverStatus',statusCounts(driver));
set('pwiPeriod',names[state.range]+' · '+range.from.toLocaleDateString('sw-TZ')+' – '+range.to.toLocaleDateString('sw-TZ'));
set('pwiFreshness','Imesasishwa: '+new Date().toLocaleString('sw-TZ')+' · '+d.orderPayments.length+' order payments · '+d.wallets.length+' wallets');
set('pwiDefinitions','Order payments, verification payments na legacy payments ni streams tofauti na hazijumlishwi pamoja. Commission hutoka kwenye allocation records; seller payout hutumia seller_net_amount pekee. Wallet liabilities ni snapshot ya sasa. Withdrawals na ledger entries ni kipindi ulichochagua. Takwimu za currencies zisizo TZS hazijachanganywa kwenye KPI za TSh. Refunds hazisomwi kwa sababu Admin SELECT policy haipo.');
$('pwiError').hidden=true;$('pwiContent').hidden=false;}
async function load(){if(state.loading)return;state.loading=true;['pwiApply','pwiRefresh'].forEach(id=>$(id).disabled=true);$('pwiContent').hidden=true;$('pwiError').hidden=true;set('pwiFreshness','Inasoma data halisi kutoka Supabase...');try{const c=window.zuneSupabase;if(!c)throw new Error('Supabase haijaunganishwa.');await authorize(c);
const tables=[
['orderPayments','zune_order_payment_transactions','id,amount,currency,status,paid_at,created_at,provider_code'],
['verificationPayments','payment_transactions','id,purpose,amount,currency,status,verified_at,created_at,network_code'],
['legacyPayments','payments','id,amount,payment_status,created_at,payment_method'],
['allocations','zune_payment_allocations','id,gross_amount,discount_amount,delivery_amount,commission_amount,seller_net_amount,payout_status,paid_at,created_at'],
['paymentLedger','zune_payment_ledger','id,entry_type,direction,amount,currency,created_at'],
['wallets','wallets','user_id,balance,updated_at'],
['walletLedger','wallet_ledger','id,amount,currency,entry_type,created_at'],
['withdrawals','withdrawal_requests','id,amount,currency,status,created_at,updated_at'],
['commissionRules','commission_rules','id,name,scope,rate,is_active,effective_from,effective_until,created_at'],
['creatorWithdrawals','zune_creator_withdrawals','id,amount,currency,status,created_at,paid_at'],
['driverPayments','zune_driver_payment_records','id,amount,deduction,net_amount,status,created_at,paid_at']
];
const values=await Promise.all(tables.map(x=>fetchAll(c,x[1],x[2])));const data={};tables.forEach((x,i)=>data[x[0]]=values[i]);render(data);}
catch(e){$('pwiError').hidden=false;$('pwiError').textContent='Takwimu halisi za kifedha hazipatikani: '+(e.message||String(e))+'. Hakuna demo data au makadirio yataonyeshwa.';set('pwiFreshness','DATA SOURCE UNAVAILABLE');console.error('Payments & Wallet Intelligence failed',e);}
finally{state.loading=false;['pwiApply','pwiRefresh'].forEach(id=>$(id).disabled=false);}}
function exportCsv(){if(!state.data){$('pwiError').hidden=false;$('pwiError').textContent='Hakuna takwimu zilizothibitishwa za ku-export.';return;}const d=state.data,r=windowRange();const filter=(rows,field='created_at')=>rows.filter(x=>inWindow(x,r,field));const rows=[['Metric','Value','Unit','Scope'],['Order payment paid TZS',sum(d.orderPayments.filter(x=>String(x.status||'').toLowerCase()==='paid'&&String(x.currency||'TZS').toUpperCase()==='TZS'&&(inWindow(x,r,'paid_at')||(!x.paid_at&&inWindow(x,r)))),'amount'),'TZS','period'],['Verification payment paid TZS',sum(d.verificationPayments.filter(x=>String(x.status||'').toLowerCase()==='paid'&&String(x.currency||'TZS').toUpperCase()==='TZS'&&inWindow(x,r,x.verified_at?'verified_at':'created_at')),'amount'),'TZS','period'],['Legacy payment paid TZS',sum(filter(d.legacyPayments.filter(x=>x.payment_status==='paid'),'created_at'),'amount'),'TZS','period'],['Commission TZS',sum(filter(d.allocations),'commission_amount'),'TZS','period'],['Wallet liabilities TZS',sum(d.wallets,'balance'),'TZS','current snapshot'],['Seller payouts paid TZS',sum(filter(d.allocations).filter(x=>x.payout_status==='paid'),'seller_net_amount'),'TZS','period'],['Driver payouts paid TZS',sum(filter(d.driverPayments).filter(x=>x.status==='paid'),'net_amount'),'TZS','period'],['Withdrawal requests',filter(d.withdrawals).length,'records','period'],['Creator withdrawals',filter(d.creatorWithdrawals).length,'records','period'],['Driver payment records',filter(d.driverPayments).length,'records','period']];const q=v=>{let s=v==null?'':String(v);if(/^[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};const blob=new Blob(['\uFEFF',rows.map(x=>x.map(q).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='zune-payments-wallet-intelligence-'+new Date().toISOString().slice(0,10)+'.csv';document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);}
document.addEventListener('DOMContentLoaded',()=>{$('pwiRange').addEventListener('change',e=>state.range=e.target.value);$('pwiApply').addEventListener('click',load);$('pwiRefresh').addEventListener('click',load);$('pwiExport').addEventListener('click',exportCsv);load();});
window.ZUNE_PAYMENTS_WALLET_INTELLIGENCE={refresh:load};
})();