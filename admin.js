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
   try{await loadSecurityEvents();}catch(e){console.warn('Security events hazijapakiwa:',e.message);c().notice('security','Security events hazijapakiwa: '+e.message);}
  }catch(e){console.error(e);const msg=$('#globalMessage');if(msg){msg.hidden=false;msg.textContent=e.message||'Imeshindikana kuthibitisha Admin.';}ui().toast(e.message||'Admin access denied','error');}
 }
 function schemaNoticePages(){
  const pending={
   'badge-requests':'Schema ya verified badge requests haijawekwa kwenye package kwa sababu jina la jedwali na columns halijathibitishwa.',
   'badge-management':'Verified badge status ya profiles.is_verified inasomwa. Mabadiliko ya badge yatahitaji RPC salama ya backend.',
   categories:'Categories na subcategories husimamiwa kupitia Admin RPC zenye uthibitishaji wa Admin na audit log.',
   security:'Security events na risk posture vinaonekana hapa. Security Advisor bado inaripoti leaked-password protection haijawashwa; project iko kwenye Free plan, hivyo kipengele hicho kinahitaji upgrade ya Pro. MFA ya Supabase account lazima iwashwe na mmiliki kwenye Account Security.',
   'system-health':'Health checks za Data API, Authentication, Admin authorization na Marketplace Data API huhifadhiwa kwenye system_health_logs. Cloud uptime na backup restore bado huthibitishwa Supabase Dashboard/CLI.',database:'Database monitoring: tumia Supabase Dashboard kwa metrics za ndani; browser key haiwezi kusoma database internals.',backup:'Project iko kwenye Free plan: hakuna daily managed database backups. Fanya logical exports za mara kwa mara na off-site storage; restore drill lazima ifanyike kwenye project tofauti. Usifanye restore kwenye production bila idhini na mpango wa downtime.'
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
  const globalSearch=document.getElementById('globalSearch');
  const runGlobalSearch=()=>{
   const q=globalSearch?.value.trim();if(!q){globalSearch?.focus();return;}
   const page=/order|oda|malipo|payment|transaction/i.test(q)?'orders':/seller|duka|store/i.test(q)?'sellers':/product|bidhaa|inventory|stock/i.test(q)?'products':/driver|dereva|delivery|usafirishaji/i.test(q)?'driver-list':/user|buyer|mtumiaji|customer/i.test(q)?'users':'users';
   window.ZUNE_ROUTER?.show(page);
   const section=document.querySelector(`[data-section="${page}"]`);
   const target=section?.querySelector('input.table-search, input[type="search"], input[placeholder*="Tafuta"], input[placeholder*="Search"]');
   if(target){target.value=q;target.dispatchEvent(new Event('input',{bubbles:true}));target.focus();}
   else{ui()?.toast('Ukurasa umefunguliwa. Tumia kisanduku cha utafutaji cha ukurasa huo kutafuta taarifa.','info');}
  };
  globalSearch?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();runGlobalSearch();}});
  document.getElementById('globalSearchBtn')?.addEventListener('click',runGlobalSearch);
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
