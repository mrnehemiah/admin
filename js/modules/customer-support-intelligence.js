(() => {
'use strict';
const $=id=>document.getElementById(id);
const state={range:'30d',profiles:[],tickets:[],messages:[],loading:false};
const fmt=n=>Number(n||0).toLocaleString('en-TZ');
const date=v=>v?new Date(v).toLocaleString('sw-TZ'):'—';
function start(){if(state.range==='all')return null;const d=new Date();d.setDate(d.getDate()-(state.range==='7d'?7:30));return d.toISOString();}
async function admin(client){
 const {data:{session},error:sErr}=await client.auth.getSession();if(sErr)throw sErr;
 if(!session?.user){location.replace('../login.html?redirect='+encodeURIComponent(location.pathname+location.search));throw new Error('Ingia tena kwenye akaunti ya Admin.');}
 const {data:p,error}=await client.from('profiles').select('id,role,account_status').eq('id',session.user.id).maybeSingle();if(error)throw error;
 if(!p||String(p.role).toLowerCase()!=='admin'||/blocked|suspend|disabled|removed/i.test(String(p.account_status||''))){await client.auth.signOut();throw new Error('Akaunti hii haina mamlaka ya Admin.');}
}
async function rows(client,table,fields,ts){
 let q=client.from(table).select(fields).order(ts,{ascending:false}).limit(10000);const s=start();if(s)q=q.gte(ts,s);
 const {data,error}=await q;if(error)throw new Error(table+': '+error.message);return Array.isArray(data)?data:[];
}
function bars(id,items){const host=$(id);host.replaceChildren();const max=Math.max(1,...items.map(x=>x.value));if(!items.length){const p=document.createElement('p');p.textContent='Hakuna data';p.className='csi-empty';host.append(p);return;}items.forEach(x=>{const row=document.createElement('div');row.className='csi-bar';const label=document.createElement('div');label.className='csi-label';const name=document.createElement('span');name.textContent=x.label;const value=document.createElement('b');value.textContent=fmt(x.value);label.append(name,value);const track=document.createElement('div');track.className='csi-track';const fill=document.createElement('i');fill.style.width=Math.max(2,x.value/max*100)+'%';track.append(fill);row.append(label,track);host.append(row);});}
function group(rows,key){return Object.entries(rows.reduce((a,r)=>{const k=String(r[key]||'unknown');a[k]=(a[k]||0)+1;return a;},{})).map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value);}
function render(){
 const p=state.profiles,t=state.tickets,m=state.messages;
 const active=p.filter(r=>String(r.account_status||'').toLowerCase()==='active').length;
 const suspended=p.filter(r=>/suspend|blocked|disabled/i.test(String(r.account_status||''))).length;
 const removed=p.filter(r=>r.removed_at||/removed|deleted/i.test(String(r.account_status||''))).length;
 const verified=p.filter(r=>r.is_verified===true).length;
 const open=t.filter(r=>/open|pending|in_progress|awaiting/i.test(String(r.status||''))).length;
 const closed=t.filter(r=>/closed|resolved|completed/i.test(String(r.status||''))).length;
 const now=Date.now(), stale=t.filter(r=>/open|pending|in_progress|awaiting/i.test(String(r.status||''))&&now-new Date(r.updated_at||r.created_at).getTime()>48*3600*1000).length;
 $('csiUsers').textContent=fmt(p.length);$('csiActive').textContent=fmt(active);$('csiVerified').textContent=fmt(verified);$('csiRestricted').textContent=fmt(suspended+removed);
 $('csiTickets').textContent=fmt(t.length);$('csiOpen').textContent=fmt(open);$('csiClosed').textContent=fmt(closed);$('csiStale').textContent=fmt(stale);$('csiMessages').textContent=fmt(m.length);
 bars('csiRoles',group(p,'role'));bars('csiAccounts',group(p,'account_status'));bars('csiTicketStatus',group(t,'status'));bars('csiCategories',group(t,'category'));
 $('csiRangeLabel').textContent=state.range==='all'?'Tangu mwanzo':'Siku '+(state.range==='7d'?'7':'30')+' zilizopita';
 $('csiFreshness').textContent='Imesasishwa: '+date([p[0]?.created_at,t[0]?.updated_at,m[0]?.created_at].filter(Boolean).sort().at(-1));
 $('csiContent').hidden=false;$('csiError').hidden=true;
}
async function load(){
 if(state.loading)return;state.loading=true;$('csiApply').disabled=true;$('csiRefresh').disabled=true;$('csiContent').hidden=true;$('csiError').hidden=true;
 try{
  const client=window.zuneSupabase;if(!client)throw new Error('Supabase haijaunganishwa.');await admin(client);
  const [profiles,tickets,messages]=await Promise.all([
   rows(client,'profiles','id,role,account_status,created_at,is_verified,removed_at','created_at'),
   rows(client,'support_tickets','id,category,status,created_at,updated_at','created_at'),
   rows(client,'support_ticket_messages','ticket_id,created_at','created_at')
  ]);
  state.profiles=profiles;state.tickets=tickets;state.messages=messages;render();
 }catch(e){$('csiError').hidden=false;$('csiError').textContent='Data haipatikani: '+(e.message||String(e))+'. Hakuna demo data itakayoonyeshwa.';console.error('Customer support intelligence failed',e);}
 finally{state.loading=false;$('csiApply').disabled=false;$('csiRefresh').disabled=false;}
}
function exportCsv(){
 const lines=[['Area','Metric','Value','Period','Generated at']];
 const period=state.range,generated=new Date().toISOString();
 const p=state.profiles,t=state.tickets,m=state.messages;
 const metrics=[
 ['Users','Total profiles',p.length],['Users','Active profiles',p.filter(x=>x.account_status==='active').length],
 ['Users','Verified profiles',p.filter(x=>x.is_verified===true).length],['Users','Restricted profiles',p.filter(x=>/suspend|blocked|disabled/i.test(String(x.account_status||''))).length],
 ['Support','Total tickets',t.length],['Support','Open tickets',t.filter(x=>/open|pending|in_progress|awaiting/i.test(String(x.status||''))).length],
 ['Support','Closed tickets',t.filter(x=>/closed|resolved|completed/i.test(String(x.status||''))).length],
 ['Support','Open tickets older than 48 hours',t.filter(x=>/open|pending|in_progress|awaiting/i.test(String(x.status||''))&&Date.now()-new Date(x.updated_at||x.created_at).getTime()>48*3600*1000).length],
 ['Support','Ticket messages',m.length]
 ];
 metrics.forEach(x=>lines.push([...x,period,generated]));
 const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const blob=new Blob(['\uFEFF',lines.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='zune-customer-support-intelligence-'+generated.slice(0,10)+'.csv';document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
}
document.addEventListener('DOMContentLoaded',()=>{$('csiRange').addEventListener('change',e=>state.range=e.target.value);$('csiApply').addEventListener('click',load);$('csiRefresh').addEventListener('click',load);$('csiExport').addEventListener('click',exportCsv);load();});
window.ZUNE_CUSTOMER_SUPPORT_INTELLIGENCE={refresh:load};
})();