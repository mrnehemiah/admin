(() => {
'use strict';
const $ = id => document.getElementById(id);
const state = { range: '24h', rows: [], loading: false };
const fmt = n => Number(n || 0).toLocaleString('en-TZ');
const date = v => v ? new Date(v).toLocaleString('sw-TZ') : '—';
const startDate = () => {
  if (state.range === 'all') return null;
  const d = new Date();
  d.setHours(d.getHours() - (state.range === '24h' ? 24 : state.range === '7d' ? 168 : 720));
  return d.toISOString();
};
async function authorize(client) {
  const {data:{session},error:sessionError}=await client.auth.getSession();
  if(sessionError) throw sessionError;
  if(!session?.user){location.replace('../login.html?redirect='+encodeURIComponent(location.pathname+location.search));throw new Error('Ingia tena kwenye akaunti ya Admin.');}
  const {data:profile,error}=await client.from('profiles').select('id,role,account_status').eq('id',session.user.id).maybeSingle();
  if(error) throw error;
  if(!profile || String(profile.role).toLowerCase()!=='admin' || /blocked|suspend|disabled|removed/i.test(String(profile.account_status||''))){await client.auth.signOut();throw new Error('Akaunti hii haina mamlaka ya Admin.');}
}
function renderBars(hostId, pairs) {
  const host=$(hostId); host.replaceChildren();
  const max=Math.max(1,...pairs.map(p=>p.value));
  if(!pairs.length){const p=document.createElement('p');p.textContent='Hakuna rekodi katika kipindi hiki.';p.className='sh-empty';host.append(p);return;}
  pairs.forEach(p=>{
    const row=document.createElement('div');row.className='sh-bar-row';
    const label=document.createElement('div');label.className='sh-bar-label';
    const name=document.createElement('span');name.textContent=p.label;
    const value=document.createElement('b');value.textContent=fmt(p.value);
    label.append(name,value);
    const track=document.createElement('div');track.className='sh-track';
    const fill=document.createElement('i');fill.style.width=Math.max(2,p.value/max*100)+'%';track.append(fill);
    row.append(label,track);host.append(row);
  });
}
function render() {
  const latest=new Map();
  const statusCounts={};
  const components={};
  let latencyTotal=0,latencyCount=0;
  state.rows.forEach(row=>{
    const component=String(row.component||'unknown');
    if(!latest.has(component)) latest.set(component,row);
    const status=String(row.status||'unknown').toLowerCase();
    statusCounts[status]=(statusCounts[status]||0)+1;
    components[component]=(components[component]||0)+1;
    if(Number.isFinite(Number(row.latency_ms)) && row.latency_ms!==null){latencyTotal+=Number(row.latency_ms);latencyCount++;}
  });
  const services=[...latest.entries()].map(([component,row])=>({component,...row}));
  const healthy=services.filter(r=>['healthy','ok','operational','success'].includes(String(r.status||'').toLowerCase())).length;
  const issues=services.filter(r=>['degraded','unhealthy','critical','failed','error','down'].includes(String(r.status||'').toLowerCase())).length;
  const stale=services.filter(r=>!r.checked_at || Date.now()-new Date(r.checked_at).getTime()>15*60*1000).length;
  $('shTotal').textContent=fmt(state.rows.length);
  $('shServices').textContent=fmt(services.length);
  $('shHealthy').textContent=fmt(healthy);
  $('shIssues').textContent=fmt(issues+stale);
  $('shLatency').textContent=latencyCount?Math.round(latencyTotal/latencyCount).toLocaleString('en-TZ')+' ms':'—';
  $('shRangeLabel').textContent=state.range==='all'?'Tangu mwanzo':state.range==='24h'?'Saa 24 zilizopita':state.range==='7d'?'Siku 7 zilizopita':'Siku 30 zilizopita';
  $('shUpdated').textContent='Imesasishwa: '+date(state.rows[0]?.checked_at);
  renderBars('shStatus',Object.entries(statusCounts).map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value));
  renderBars('shComponents',Object.entries(components).map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value));
  const body=$('shServiceRows');body.replaceChildren();
  services.forEach(row=>{
    const tr=document.createElement('tr');
    const status=String(row.status||'unknown');
    const age=row.checked_at?Date.now()-new Date(row.checked_at).getTime():Infinity;
    const display=age>15*60*1000?'stale':status;
    [row.component,status, row.latency_ms==null?'—':fmt(row.latency_ms)+' ms',date(row.checked_at),display].forEach((v,i)=>{
      const td=document.createElement('td');td.textContent=v;
      if(i===4){td.className=/healthy|ok|success|operational/i.test(String(v))?'sh-good':/stale|critical|failed|error|down|degraded|unhealthy/i.test(String(v))?'sh-warn':'';}
      tr.append(td);
    });
    body.append(tr);
  });
  $('shContent').hidden=false;$('shError').hidden=true;
}
async function load(){
  if(state.loading)return;state.loading=true;
  $('shApply').disabled=true;$('shRefresh').disabled=true;$('shContent').hidden=true;$('shError').hidden=true;
  $('shUpdated').textContent='Inasoma system_health_logs...';
  try{
    const client=window.zuneSupabase;if(!client)throw new Error('Supabase haijaunganishwa.');
    await authorize(client);
    let query=client.from('system_health_logs').select('component,status,latency_ms,checked_at,source').order('checked_at',{ascending:false}).limit(5000);
    const start=startDate();if(start)query=query.gte('checked_at',start);
    const {data,error}=await query;if(error)throw error;
    state.rows=Array.isArray(data)?data:[];
    render();
  }catch(error){
    $('shError').hidden=false;$('shError').textContent='Taarifa za afya ya mfumo hazipatikani: '+(error.message||String(error))+'. Hakuna takwimu za kubuni zitakazoonyeshwa.';
    $('shUpdated').textContent='DATA SOURCE UNAVAILABLE';
    console.error('System health intelligence failed',error);
  }finally{state.loading=false;$('shApply').disabled=false;$('shRefresh').disabled=false;}
}
function exportCsv(){
  const rows=[['Component','Status','Latency ms','Checked at','Source'],...state.rows.map(r=>[r.component,r.status,r.latency_ms,r.checked_at,r.source])];
  if(!state.rows.length)return;
  const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const blob=new Blob(['\uFEFF',rows.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='zune-system-health-'+new Date().toISOString().slice(0,10)+'.csv';document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
}
document.addEventListener('DOMContentLoaded',()=>{
  $('shRange').addEventListener('change',e=>state.range=e.target.value);
  $('shApply').addEventListener('click',load);$('shRefresh').addEventListener('click',load);$('shExport').addEventListener('click',exportCsv);load();
});
window.ZUNE_SYSTEM_HEALTH={refresh:load};
})();