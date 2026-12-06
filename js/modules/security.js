(() => {
'use strict';
const $ = id => document.getElementById(id);
const state = { events: [], posture: null, loading: false };
const text = (id, value) => { const el = $(id); if (el) el.textContent = value == null ? '—' : String(value); };
const safe = value => value == null || value === '' ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value);
const date = value => { if (!value) return '—'; const d = new Date(value); return Number.isNaN(d.getTime()) ? safe(value) : d.toLocaleString('sw-TZ'); };
const notice = (message, error=false) => {
  const host = $('toastHost'); if (!host) return;
  const item = document.createElement('div'); item.className = 'toast'; item.textContent = message;
  item.style.borderColor = error ? '#8a4050' : '#40516c'; host.appendChild(item);
  window.setTimeout(() => item.remove(), 6500);
};
async function authorize(client) {
  const {data:{session},error:sessionError}=await client.auth.getSession();
  if(sessionError) throw sessionError;
  if(!session?.user){ location.replace('../login.html?redirect='+encodeURIComponent(location.pathname+location.search)); throw new Error('Ingia tena kwenye akaunti ya Admin.'); }
  const {data:profile,error}=await client.from('profiles').select('id,role,account_status').eq('id',session.user.id).maybeSingle();
  if(error) throw error;
  if(!profile || String(profile.role||'').toLowerCase()!=='admin' || /blocked|suspend|disabled|removed/i.test(String(profile.account_status||''))){
    await client.auth.signOut(); throw new Error('Akaunti hii haina mamlaka ya Admin Mkuu.');
  }
  const name=session.user.user_metadata?.full_name || session.user.email || 'Admin Mkuu';
  text('topAdmin',name); text('sidebarAdmin',name);
}
function renderFactors(data) {
  const host=$('riskFactors'); if(!host) return;
  const factors=Array.isArray(data.risk_factors)?data.risk_factors:[];
  text('findingCount',factors.length+' FINDINGS'); host.replaceChildren();
  if(!factors.length){const p=document.createElement('div');p.className='empty-state';p.textContent='Hakuna risk factor iliyoripotiwa na ukaguzi huu.';host.appendChild(p);return;}
  factors.forEach(f=>{
    const item=document.createElement('div');item.className='security-item '+String(f.severity||'medium').toLowerCase();
    const dot=document.createElement('span');dot.className='signal';
    const body=document.createElement('div');const title=document.createElement('b');title.textContent=safe(f.message||f.code);
    const detail=document.createElement('small');detail.textContent='Severity: '+safe(f.severity)+' · Count: '+safe(f.count);
    body.append(title,detail);item.append(dot,body);host.appendChild(item);
  });
}
function renderNames(hostId, values, emptyText) {
  const host=$(hostId); if(!host)return;host.replaceChildren();
  const list=Array.isArray(values)?values:[];
  if(!list.length){const p=document.createElement('div');p.className='empty-state';p.textContent=emptyText;host.appendChild(p);return;}
  list.slice(0,30).forEach(value=>{const row=document.createElement('div');row.className='finding';const code=document.createElement('code');code.textContent=safe(value);row.appendChild(code);host.appendChild(row);});
}
function renderPosture(data) {
  state.posture=data;
  const score=Math.max(0,Math.min(100,Number(data.risk_score)||0));
  const level=String(data.risk_level||'unknown').toLowerCase();
  const color=level==='critical'||level==='high'?'#ff6f83':level==='medium'?'#f5ad62':'#41d6a0';
  const ring=$('scoreRing'); if(ring){ring.style.setProperty('--score',score+'%');ring.style.setProperty('--score-color',color);}
  text('riskScore',score);text('riskTitle','Risk level: '+level.toUpperCase());
  text('riskSummary',data.risk_scoring_note||'Operational security indicator; review findings below.');
  text('generatedAt','Last assessment: '+date(data.generated_at));
  text('highEvents',data.high_security_events_7d);text('rlsDisabled',data.public_tables_rls_disabled);
  text('rlsNoPolicy',data.public_tables_rls_enabled_no_policy);text('adminCount',data.admin_accounts_count);
  text('publicDefiner',data.public_security_definer_anon_count);text('unreviewedDefiner',data.public_security_definer_anon_unreviewed_count);
  text('authenticatedDefiner',data.authenticated_security_definer_count);text('adminAudit',data.admin_audit_events_7d);
  text('postureMode','LIVE RPC');
  renderFactors(data);
  renderNames('rlsNames',[...(data.public_tables_rls_disabled_names||[]),...(data.public_tables_rls_no_policy_names||[])],'Hakuna jedwali lililoripotiwa kwenye makundi haya.');
  const rpc=Array.isArray(data.public_security_definer_anon_functions)?data.public_security_definer_anon_functions:[];
  renderNames('rpcNames',rpc.map(x=>typeof x==='string'?x:(x.name||'Function')+(x.arguments?'('+x.arguments+')':'')),'Hakuna public SECURITY DEFINER RPC iliyoripotiwa.');
}
function visibleEvents(){
  const q=String($('eventSearch')?.value||'').trim().toLowerCase();
  const severity=String($('severityFilter')?.value||'').toLowerCase();
  return state.events.filter(e=>{
    const hay=[e.event_type,e.source,e.severity,e.details,e.user_id].map(safe).join(' ').toLowerCase();
    return (!q||hay.includes(q))&&(!severity||String(e.severity||'').toLowerCase()===severity);
  });
}
function renderEvents(){
  const body=$('securityEventsBody');if(!body)return;body.replaceChildren();
  const rows=visibleEvents();
  if(!rows.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=5;td.className='empty-state';td.textContent=state.events.length?'Hakuna events zinazolingana na utafutaji.':'Hakuna security events zilizorekodiwa.';tr.appendChild(td);body.appendChild(tr);}
  rows.forEach(e=>{
    const tr=document.createElement('tr');
    [e.event_type,e.source,e.severity,e.details,date(e.occurred_at)].forEach((v,i)=>{
      const td=document.createElement('td');td.textContent=i===3?(typeof v==='object'?safe(v):safe(v)):safe(v);
      if(i===2){const badge=document.createElement('span');badge.className='status '+String(v||'').toLowerCase();badge.textContent=safe(v);td.replaceChildren(badge);}
      tr.appendChild(td);
    });body.appendChild(tr);
  });
  text('eventCount',rows.length+' of '+state.events.length+' events');
  text('eventMode','LIVE EVENTS');
}
async function refresh(){
  if(state.loading)return;state.loading=true;
  const btn=$('refreshBtn');if(btn){btn.disabled=true;btn.textContent='Inapakia...';}
  text('postureMode','REFRESHING');text('eventMode','LOADING');
  try{
    const client=window.zuneSupabase;if(!client)throw new Error('Supabase haijaunganishwa.');
    await authorize(client);
    const [postureResult,eventResult]=await Promise.all([
      client.rpc('admin_security_posture_overview'),
      client.from('security_events').select('event_type,source,severity,occurred_at,details,user_id').order('occurred_at',{ascending:false}).limit(100)
    ]);
    if(postureResult.error)throw new Error('Security posture RPC: '+postureResult.error.message);
    if(eventResult.error)throw new Error('Security events: '+eventResult.error.message);
    const posture=postureResult.data;
    if(!posture||typeof posture!=='object')throw new Error('RPC haikurudisha security posture inayotarajiwa.');
    renderPosture(posture);
    state.events=Array.isArray(eventResult.data)?eventResult.data:[];
    renderEvents();
  }catch(error){
    text('postureMode','UNAVAILABLE');text('eventMode','UNAVAILABLE');
    notice(error.message||String(error),true);console.error('ZUNE Security Center:',error);
    const host=$('securityEventsBody');if(host){host.replaceChildren();const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=5;td.className='empty-state';td.textContent='Imeshindikana kusoma taarifa halisi: '+(error.message||String(error));tr.appendChild(td);host.appendChild(tr);}
  }finally{state.loading=false;if(btn){btn.disabled=false;btn.textContent='↻ Refresh';}}
}
function exportEvents(){
  const rows=visibleEvents();if(!rows.length){notice('Hakuna security events za ku-export.');return;}
  const fields=['event_type','source','severity','details','occurred_at','user_id'];
  const quote=v=>{let s=safe(v);if(/^[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
  const csv=[fields,...rows.map(r=>fields.map(f=>f==='occurred_at'?date(r[f]):safe(r[f])))].map(r=>r.map(quote).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='zune-security-events-'+new Date().toISOString().slice(0,10)+'.csv';document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}
document.addEventListener('DOMContentLoaded',()=>{
  $('refreshBtn')?.addEventListener('click',refresh);$('exportBtn')?.addEventListener('click',exportEvents);
  $('eventSearch')?.addEventListener('input',renderEvents);$('severityFilter')?.addEventListener('change',renderEvents);
  refresh();
});
window.ZUNE_SECURITY_CENTER={refresh};
})();