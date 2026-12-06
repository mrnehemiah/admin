(() => {
'use strict';
const $=id=>document.getElementById(id);
const state={range:'30d',data:{},loading:false};
const date=v=>v?new Date(v).toLocaleString('sw-TZ'):'—';
const start=()=>{if(state.range==='all')return null;const d=new Date();d.setDate(d.getDate()-(state.range==='7d'?7:30));return d.toISOString();};
async function authorize(client){
 const {data:{session},error:sErr}=await client.auth.getSession();if(sErr)throw sErr;
 if(!session?.user){location.replace('../login.html?redirect='+encodeURIComponent(location.pathname+location.search));throw new Error('Ingia tena kwenye akaunti ya Admin.');}
 const {data:p,error}=await client.from('profiles').select('id,role,account_status').eq('id',session.user.id).maybeSingle();if(error)throw error;
 if(!p||String(p.role).toLowerCase()!=='admin'||/blocked|suspend|disabled|removed/i.test(String(p.account_status||''))){await client.auth.signOut();throw new Error('Akaunti hii haina mamlaka ya Admin.');}
}
async function fetch(client,table,fields,ts){
 let q=client.from(table).select(fields).order(ts,{ascending:false}).limit(10000);const s=start();if(s)q=q.gte(ts,s);
 const {data,error}=await q;if(error)throw new Error(table+': '+error.message);return Array.isArray(data)?data:[];
}
const specs=[
 {key:'profiles',title:'User profiles',table:'profiles',fields:'role,account_status,created_at,is_verified',time:'created_at',group:'account_status'},
 {key:'support',title:'Support tickets',table:'support_tickets',fields:'category,status,created_at',time:'created_at',group:'status'},
 {key:'health',title:'System health checks',table:'system_health_logs',fields:'component,status,latency_ms,checked_at',time:'checked_at',group:'status'},
 {key:'outbox',title:'Notification outbox',table:'notification_outbox',fields:'channel,status,created_at',time:'created_at',group:'status'},
 {key:'delivery',title:'Notification delivery attempts',table:'notification_delivery_logs',fields:'channel,status,provider,attempted_at',time:'attempted_at',group:'status'},
 {key:'security',title:'Security events',table:'security_events',fields:'event_type,severity,occurred_at',time:'occurred_at',group:'severity'},
 {key:'admin',title:'Admin audit activity',table:'admin_activity_logs',fields:'action,result,created_at',time:'created_at',group:'result'},
 {key:'orderPayments',title:'Order payment transactions',table:'zune_order_payment_transactions',fields:'status,currency,created_at',time:'created_at',group:'status'},
 {key:'verificationPayments',title:'Verification payment transactions',table:'payment_transactions',fields:'purpose,status,currency,created_at',time:'created_at',group:'status'},
 {key:'legacyPayments',title:'Legacy payment records',table:'payments',fields:'payment_status,payment_method,created_at',time:'created_at',group:'payment_status'}
];
function aggregate(rows,key){return rows.reduce((a,r)=>{const v=String(r[key]||'unknown');a[v]=(a[v]||0)+1;return a;},{});}
function render(){
 const total=Object.values(state.data).reduce((n,x)=>n+x.rows.length,0);
 $('ercTotal').textContent=total.toLocaleString('en-TZ');
 $('ercSources').textContent=specs.filter(s=>state.data[s.key]).length.toString();
 const periodLabel=state.range==='all'?'Tangu mwanzo':'Siku '+(state.range==='7d'?'7':'30')+' zilizopita';$('ercWindowLabel').textContent=periodLabel;$('ercWindowKpi').textContent=periodLabel;
 $('ercUpdated').textContent='Generated: '+date(new Date().toISOString());
 const host=$('ercTable');host.replaceChildren();
 specs.forEach(s=>{
  const d=state.data[s.key],tr=document.createElement('tr');
  const vals=[s.title,d.rows.length.toLocaleString('en-TZ'),Object.keys(aggregate(d.rows,s.group)).length.toString(),date(d.rows[0]?.[s.time])];
  vals.forEach((v,i)=>{const td=document.createElement('td');td.textContent=v;if(i===0){const strong=document.createElement('b');strong.textContent=v;td.replaceChildren(strong);}tr.append(td);});
  host.append(tr);
 });
 const summaries=$('ercSummary');summaries.replaceChildren();
 specs.forEach(s=>{
  const d=state.data[s.key],section=document.createElement('section');section.className='erc-summary';
  const h=document.createElement('h3');h.textContent=s.title;
  const p=document.createElement('p');p.textContent=d.rows.length.toLocaleString('en-TZ')+' records';
  const counts=aggregate(d.rows,s.group);const list=document.createElement('ul');
  Object.entries(counts).sort((a,b)=>b[1]-a[1]).forEach(([label,value])=>{const li=document.createElement('li');li.textContent=label+': '+value.toLocaleString('en-TZ');list.append(li);});
  section.append(h,p,list);summaries.append(section);
 });
 $('ercContent').hidden=false;$('ercError').hidden=true;
}
async function load(){
 if(state.loading)return;state.loading=true;$('ercApply').disabled=true;$('ercRefresh').disabled=true;$('ercContent').hidden=true;$('ercError').hidden=true;
 try{
  const client=window.zuneSupabase;if(!client)throw new Error('Supabase haijaunganishwa.');await authorize(client);
  const pairs=await Promise.all(specs.map(async s=>[s.key,await fetch(client,s.table,s.fields,s.time)]));
  state.data=Object.fromEntries(pairs);render();
 }catch(e){$('ercError').hidden=false;$('ercError').textContent='Ripoti haikuweza kukamilika kwa data halisi: '+(e.message||String(e))+'. Hakuna takwimu za mfano zitakazoonyeshwa.';console.error('Enterprise reports load failed',e);}
 finally{state.loading=false;$('ercApply').disabled=false;$('ercRefresh').disabled=false;}
}
function exportCsv(){
 const generated=new Date().toISOString(),period=state.range,lines=[['Domain','Metric','Value','Period','Generated at']];
 specs.forEach(s=>{
  const rows=state.data[s.key]?.rows||[];
  lines.push([s.title,'Total records',rows.length,period,generated]);
  const counts=aggregate(rows,s.group);
  Object.entries(counts).forEach(([label,count])=>lines.push([s.title,s.group+': '+label,count,period,generated]));
 });
 const q=v=>{let s=String(v??'');if(/^[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 const blob=new Blob(['\uFEFF',lines.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='zune-enterprise-report-'+generated.slice(0,10)+'.csv';document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
}
document.addEventListener('DOMContentLoaded',()=>{$('ercRange').addEventListener('change',e=>state.range=e.target.value);$('ercApply').addEventListener('click',load);$('ercRefresh').addEventListener('click',load);$('ercExport').addEventListener('click',exportCsv);load();});
window.ZUNE_ENTERPRISE_REPORTS={refresh:load};
})();