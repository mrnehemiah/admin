(() => {
 'use strict';
 const $=s=>document.querySelector(s);const c=()=>window.ZUNE_CORE,ui=()=>window.ZUNE_LAYOUT;
 const authReady=window.ZUNE_SECURITY.requireAdmin();window.ZUNE_AUTH_READY=authReady;
 async function init(){
  try{const profile=await authReady;if(!profile)return;
   const display=profile.full_name||profile.email||'Admin Mkuu';['adminDisplayName','topAdminName','welcomeAdminName'].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=display;});
   const av=$('#adminAvatar');if(av)av.textContent=display.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
   ui().toast('Umeingia kwenye ZUNE PREMIUM ADMIN.','success');
   document.dispatchEvent(new Event('zune:admin-refresh'));
   const health=$('#systemStatusText');if(health)health.textContent='Admin amethibitishwa';
   await runSystemHealthChecks();
   try{await loadDatabaseMonitoring(false);}catch(e){console.warn('Database monitoring haijapakiwa:',e.message);c().notice('database','Database monitoring haijapakiwa: '+e.message);}
   try{await loadSecurityEvents();}catch(e){console.warn('Security events hazijapakiwa:',e.message);c().notice('security','Security events hazijapakiwa: '+e.message);}
  }catch(e){console.error(e);const msg=$('#globalMessage');if(msg){msg.hidden=false;msg.textContent=e.message||'Imeshindikana kuthibitisha Admin.';}ui().toast(e.message||'Admin access denied','error');}
 }
 function schemaNoticePages(){
  const pending={
   'badge-requests':'Schema ya verified badge requests haijawekwa kwenye package kwa sababu jina la jedwali na columns halijathibitishwa.',
   'badge-management':'Verified badge status ya profiles.is_verified inasomwa. Mabadiliko ya badge yatahitaji RPC salama ya backend.',
   categories:'Categories na subcategories husimamiwa kupitia Admin RPC zenye uthibitishaji wa Admin na audit log.',
   security:'Security events na risk posture vinaonekana hapa. Security Advisor bado inaripoti leaked-password protection haijawashwa; project iko kwenye Free plan, hivyo kipengele hicho kinahitaji upgrade ya Pro. MFA ya Supabase account lazima iwashwe na mmiliki kwenye Account Security.',
   'system-health':'Health checks za Data API, Authentication, Admin authorization na Marketplace Data API huhifadhiwa kwenye system_health_logs. Cloud uptime na backup restore bado huthibitishwa Supabase Dashboard/CLI.',database:'Vipimo vinavyoonekana hapa vinatoka kwenye Admin-only database RPC na health logs. Database size, CPU, connections na Storage usage hazitolewi na endpoint hii; fungua Supabase Dashboard kwa metrics hizo.',backup:'Project iko kwenye Free plan: hakuna daily managed database backups. Fanya logical exports za mara kwa mara na off-site storage; restore drill lazima ifanyike kwenye project tofauti. Usifanye restore kwenye production bila idhini na mpango wa downtime.'
  };
  Object.entries(pending).forEach(([id,msg])=>c().notice(id,msg));
 }
 async function loadSecurityEvents(){
  const db=c().db(),body=document.getElementById('securityEventsBody');if(!db||!body)return;
  const {data,error}=await db.from('security_events').select('event_type,source,severity,occurred_at,details').order('occurred_at',{ascending:false}).limit(50);
  if(error)throw error;
  body.replaceChildren();
  if(!data?.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=5;td.className='empty-state';td.textContent='Hakuna security events zilizorekodiwa.';tr.appendChild(td);body.appendChild(tr);return;}
  data.forEach(item=>{
   const tr=document.createElement('tr');
   [item.event_type,item.source,item.severity,new Date(item.occurred_at).toLocaleString('sw-TZ'),item.details&&typeof item.details==='object'?JSON.stringify(item.details):'—'].forEach(value=>{const td=document.createElement('td');td.textContent=String(value??'—');tr.appendChild(td);});
   body.appendChild(tr);
  });
 }

 async function loadDatabaseMonitoring(runProbe=false){
  const db=c().db(),body=document.getElementById('databaseHealthBody');
  if(!db||!body)return;
  const set=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=String(value??'—');};
  const note=document.getElementById('databaseMonitoringNotice');
  if(note)note.textContent=runProbe?'Inaendesha kipimo cha Data API na kusoma taarifa za database kupitia RPC salama ya Admin…':'Taarifa zinaombwa kutoka kwenye Admin-only RPC na health logs.';
  if(runProbe){
   const started=performance.now();let status='healthy',details={probe:'profiles_head_count',source:'authenticated_admin'};
   const probe=await db.from('profiles').select('id',{head:true,count:'exact'});
   const latency=Math.max(0,Math.round(performance.now()-started));
   if(probe.error){status='degraded';details.message=String(probe.error.message||probe.error).slice(0,180);}
   const saved=await db.rpc('admin_record_system_health_check',{p_component:'database',p_status:status,p_latency_ms:latency,p_details:details});
   if(saved.error&&note)note.textContent='Kipimo kimefanyika, lakini health log haikuhifadhiwa: '+saved.error.message;
  }
  const [postureResult,historyResult,providerResult]=await Promise.all([
   db.rpc('admin_security_posture_overview'),
   db.from('system_health_logs').select('component,status,latency_ms,details,checked_at').order('checked_at',{ascending:false}).limit(25),
   db.functions.invoke('zune-provider-metrics',{body:{}})
  ]);
  if(postureResult.error)throw postureResult.error;
  const posture=postureResult.data||{};
  const history=historyResult.error?[]:(historyResult.data||[]);
  const dbCheck=history.find(x=>x.component==='database');
  const latestBackup=posture.latest_backup||{};
  const count=(v)=>Number.isFinite(Number(v))?Number(v).toLocaleString('en-US'):'—';
  const statusLabel=(v)=>({healthy:'Healthy',degraded:'Degraded',down:'Down',unknown:'Unknown',failed:'Failed',started:'In progress',completed:'Completed',success:'Success'}[String(v||'').toLowerCase()]||String(v||'Haijulikani'));
  set('dbMonitorConnectionStatus',statusLabel(dbCheck?.status||'unknown'));
  set('dbMonitorLatency',dbCheck?.latency_ms==null?'—':count(dbCheck.latency_ms)+' ms');
  set('dbMonitorRlsDisabled',count(posture.public_tables_rls_disabled));
  set('dbMonitorRlsNoPolicy',count(posture.public_tables_rls_enabled_no_policy));
  set('dbMonitorTablesTotal',count(posture.public_tables_total));
  set('dbMonitorAnonDefiner',count(posture.public_security_definer_anon_unreviewed_count));
  set('dbMonitorAuthDefiner',count(posture.authenticated_security_definer_count));
  set('dbMonitorRisk',String(posture.risk_level||'—').toUpperCase()+(posture.risk_score==null?'':' · '+count(posture.risk_score)+'/100'));
  set('dbMonitorBackup',statusLabel(latestBackup.status||'unknown'));
  const provider=providerResult.data||{};
  const formatBytes=(value)=>{const n=Number(value);if(!Number.isFinite(n)||n<0)return 'Haipatikani';if(n===0)return '0 B';const units=['B','KB','MB','GB','TB','PB'];const i=Math.min(units.length-1,Math.floor(Math.log(n)/Math.log(1024)));return (n/Math.pow(1024,i)).toFixed(i>1?2:1)+' '+units[i];};
  set('dbMonitorSize',provider.database_size_bytes==null?'Haipatikani':formatBytes(provider.database_size_bytes));
  set('dbMonitorConnections',provider.active_connections==null?'Haipatikani':count(provider.active_connections));
  set('dbMonitorStorage',provider.storage_usage_bytes==null?'Haipatikani':formatBytes(provider.storage_usage_bytes)+(provider.storage_partial?' · sehemu':''));
  if(providerResult.error){
   const providerError=providerResult.error.message||'Provider metrics hazipatikani.';
   if(note)note.textContent+=' Provider metrics: '+providerError;
  }
  set('databaseLastUpdated',posture.generated_at?new Date(posture.generated_at).toLocaleString('sw-TZ'):'—');
  if(note){
   const warnings=[];
   if(Number(posture.public_tables_rls_disabled||0)>0)warnings.push('Kuna public tables zisizo na RLS.');
   if(Number(posture.public_tables_rls_enabled_no_policy||0)>0)warnings.push('Kuna public tables zenye RLS lakini hazina policies.');
   if(Number(posture.public_security_definer_anon_unreviewed_count||0)>0)warnings.push('Kuna SECURITY DEFINER RPC zinazoweza kuitwa na anon ambazo hazijaidhinishwa kwenye orodha ya review.');
   if(historyResult.error)warnings.push('Health history haijasomeka: '+historyResult.error.message);
   note.textContent=(warnings.length?warnings.join(' '):'Hakuna hitilafu za RLS/RPC zilizoripotiwa na ukaguzi huu. ')+' Vipimo vya Provider husomwa moja kwa moja kutoka Supabase Metrics API na Storage API; visivyopatikana huonyeshwa wazi bila kubuni thamani.';
  }
  body.replaceChildren();
  if(!history.length){
   const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=5;td.className='empty-state';td.textContent=historyResult.error?'Health history haipatikani kwa sasa.':'Hakuna health checks zilizorekodiwa bado.';tr.appendChild(td);body.appendChild(tr);
  }else{
   history.forEach(item=>{
    const tr=document.createElement('tr');
    const details=item.details&&typeof item.details==='object'?(item.details.message||item.details.probe||JSON.stringify(item.details)):'—';
    const values=[item.component,statusLabel(item.status),item.latency_ms==null?'—':count(item.latency_ms)+' ms',item.checked_at?new Date(item.checked_at).toLocaleString('sw-TZ'):'—',String(details||'—').slice(0,180)];
    values.forEach(value=>{const td=document.createElement('td');td.textContent=String(value??'—');tr.appendChild(td);});
    body.appendChild(tr);
   });
  }
  document.dispatchEvent(new Event('zune:admin-refresh'));
 }

 async function runSystemHealthChecks(){
  const db=c().db();if(!db)return;
  const checks=[
   ['database',async()=>{const r=await db.from('profiles').select('id',{head:true,count:'exact'});if(r.error)throw r.error;}],
   ['authentication',async()=>{const r=await db.auth.getSession();if(r.error)throw r.error;if(!r.data?.session?.user)throw new Error('Hakuna active Admin session.');}],
   ['admin_authorization',async()=>{const r=await db.rpc('admin_security_posture_overview');if(r.error)throw r.error;if(!r.data?.single_admin_ok)throw new Error('Single Admin Mkuu invariant inahitaji ukaguzi.');}],
   ['marketplace_data_api',async()=>{const results=await Promise.all([db.from('orders').select('id',{head:true,count:'exact'}),db.from('products').select('id',{head:true,count:'exact'})]);if(results[0].error)throw results[0].error;if(results[1].error)throw results[1].error;}]
  ];
  const labels={database:'Supabase Data API',authentication:'Supabase Authentication',admin_authorization:'Admin authorization',marketplace_data_api:'Marketplace Data API'};
  const results=await Promise.all(checks.map(async([component,run])=>{
   const start=performance.now();let status='healthy',details={};
   try{await run();}catch(e){status='degraded';details={message:String(e?.message||e).slice(0,240)};}
   const latency=Math.max(0,Math.round(performance.now()-start));
   try{const saved=await db.rpc('admin_record_system_health_check',{p_component:component,p_status:status,p_latency_ms:latency,p_details:details});if(saved.error)throw saved.error;}
   catch(e){console.warn('Health log haijahifadhiwa:',component,e.message);}
   return {component,status,latency,details};
  }));
  const textFor=r=>labels[r.component]+': '+r.status.toUpperCase()+' · '+r.latency+' ms'+(r.details.message?' · '+r.details.message:'');
  const sup=results.find(x=>x.component==='database'),auth=results.find(x=>x.component==='authentication'),market=results.find(x=>x.component==='marketplace_data_api');
  const set=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value;};
  set('supabaseHealth',textFor(sup));set('authHealth',textFor(auth));set('serviceHealth',textFor(market));
  const healthSection=document.querySelector('[data-section="system-health"]');
  if(healthSection){let footer=healthSection.querySelector('[data-health-footnote]');if(!footer){footer=document.createElement('p');footer.dataset.healthFootnote='1';footer.className='notice-box';healthSection.appendChild(footer);}footer.textContent='Vipimo hivi vinakagua Data API, Authentication, Admin authorization na Marketplace Data API wakati Admin anapoingia. Haviwakilishi uptime ya cloud, Storage, Edge Functions au uthibitisho wa backup restore.';}
  document.dispatchEvent(new Event('zune:admin-refresh'));
 }
 function bindActions(){
  document.getElementById('refreshHealthChecksBtn')?.addEventListener('click',async e=>{const b=e.currentTarget;b.disabled=true;b.textContent='Inapima…';try{await runSystemHealthChecks();ui().toast('Health checks zimekamilika.','success');}catch(err){ui().toast('Health checks zimeshindwa: '+err.message,'error');}finally{b.disabled=false;b.textContent='Run Health Checks';}});
  document.getElementById('refreshDatabaseMonitoringBtn')?.addEventListener('click',async e=>{const b=e.currentTarget,old=b.textContent;b.disabled=true;b.textContent='Inakagua…';try{await loadDatabaseMonitoring(true);ui().toast('Database monitoring imesasishwa.','success');}catch(err){const n=document.getElementById('databaseMonitoringNotice');if(n)n.textContent='Imeshindikana kupakia database monitoring: '+err.message;ui().toast('Database monitoring imeshindwa: '+err.message,'error');}finally{b.disabled=false;b.textContent=old;}});
  document.getElementById('addSellerBtn')?.addEventListener('click',async()=>{
   const btn=document.getElementById('addSellerBtn');if(btn?.disabled)return;
   const original=btn?.textContent;if(btn){btn.disabled=true;btn.textContent='Inatafuta Buyer...';}
   try{
    if(window.ZUNE_AUTH_READY)await window.ZUNE_AUTH_READY;
    const db=c().db();if(!db)throw new Error('Supabase haijaunganishwa.');
    const term=window.prompt('Tafuta akaunti ya Buyer kwa jina, email, simu au ZUNE ID:');
    if(term===null)return;if(!term.trim())throw new Error('Weka taarifa za kumtafuta Buyer.');
    const {data,error}=await db.rpc('admin_list_users',{p_search:term.trim(),p_role:'buyer',p_status:null,p_limit:100,p_offset:0});
    if(error)throw error;
    const buyers=Array.isArray(data?.users)?data.users:[];
    if(!buyers.length)throw new Error('Hakuna akaunti ya Buyer iliyopatikana kwa utafutaji huo. Hakikisha mtumiaji amesajiliwa kama Buyer.');
    let selected=buyers[0];
    if(buyers.length>1){
     const options=buyers.map((u,i)=>`${i+1}. ${u.full_name||'Bila jina'} — ${u.email||u.phone_number||u.zune_id||u.id}`).join('\n');
     const choice=window.prompt(`Akaunti zaidi ya moja zimepatikana. Chagua namba ya Buyer:\n\n${options}`,'1');
     if(choice===null)return;const index=Number(choice)-1;if(!Number.isInteger(index)||index<0||index>=buyers.length)throw new Error('Namba ya chaguo si sahihi.');selected=buyers[index];
    }
    const reason=window.prompt(`Unaongeza ${selected.full_name||selected.email||'Buyer huyu'} kuwa Seller. Andika sababu (angalau herufi 5):`);
    if(reason===null)return;if(reason.trim().length<5)throw new Error('Sababu lazima iwe na angalau herufi 5.');
    if(btn)btn.textContent='Inaongeza Seller...';
    const {data:result,error:rpcError}=await db.rpc('admin_add_seller',{p_user_id:selected.id,p_reason:reason.trim()});
    if(rpcError)throw rpcError;
    if(!result?.success)throw new Error('Backend haikuthibitisha kuongezwa kwa Seller.');
    ui().toast(`${selected.full_name||selected.email||'Mtumiaji'} ameongezwa kama Seller kwa mafanikio.`,'success');
    await window.ZUNE_SELLERS?.load?.();
    document.dispatchEvent(new Event('zune:admin-refresh'));
   }catch(e){console.error('ZUNE Add Seller failed:',e);ui().toast(e.message||'Imeshindikana kuongeza Seller.','error');}
   finally{if(btn){btn.disabled=false;btn.textContent=original||'＋ Add Seller';}}
  });
  ['blockSellerBtn','deleteSellerBtn'].forEach(id=>document.getElementById(id)?.addEventListener('click',()=>ui().toast('Hatua hii inahitaji RPC ya backend na audit record; haijawashwa ili kuzuia mabadiliko yasiyo salama.','warning')));
  document.getElementById('refreshDashboard')?.addEventListener('click',()=>document.dispatchEvent(new Event('zune:admin-refresh')));
  document.getElementById('saveMonthlyAuditBtn')?.addEventListener('click',()=>ui().toast('Checklist imehifadhiwa kwenye ukurasa huu pekee. Database persistence itahitaji audit/settings schema.','info'));
  const checks=[...document.querySelectorAll('[data-audit-item]')];const update=()=>{const done=checks.filter(x=>x.checked).length,pct=checks.length?Math.round(done/checks.length*100):0;const t=$('#auditProgressText'),b=$('#auditProgressBar');if(t)t.textContent=`${pct}% imekamilika (${done}/${checks.length})`;if(b)b.style.width=`${pct}%`;};checks.forEach(x=>x.addEventListener('change',update));update();
 }
 document.addEventListener('DOMContentLoaded',()=>{schemaNoticePages();bindActions();init();});
 window.ZUNE_ADMIN={refresh:()=>document.dispatchEvent(new Event('zune:admin-refresh'))};
})();
