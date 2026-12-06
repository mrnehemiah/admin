(() => {
 'use strict';
 const $=id=>document.getElementById(id), core=()=>window.ZUNE_CORE, ui=()=>window.ZUNE_LAYOUT;
 const keys=['users','sellers','badges','products','orders','payments','wallet','commission','disputes','security','logs','backup','performance'];
 const labels={users:'Watumiaji',sellers:'Sellers',badges:'Verified badges',products:'Bidhaa',orders:'Orders',payments:'Payments',wallet:'Wallet',commission:'Commission',disputes:'Disputes',security:'Usalama',logs:'Audit trail',backup:'Backup & recovery',performance:'Performance'};
 const tables=[['profiles','profiles'],['seller_applications','seller_applications'],['products','products'],['orders','orders'],['admin_wallet_transactions','admin_wallet_transactions'],['transaction_disputes','transaction_disputes'],['admin_activity_logs','admin_activity_logs']];
 let running=false,history=[];
 const monthNow=()=>new Date().toISOString().slice(0,7);
 const month=()=> $('auditMonthPicker')?.value||monthNow();
 const draftKey=()=> 'zune-monthly-audit:'+month();
 const readDraft=()=>{try{return JSON.parse(localStorage.getItem(draftKey())||'{}')}catch(_){return {}}};
 const writeDraft=()=>{try{localStorage.setItem(draftKey(),JSON.stringify(snapshot()))}catch(e){console.warn('Draft ya audit haijahifadhiwa kwenye kifaa:',e)}};
 const snapshot=()=>({month:month(),checks:Object.fromEntries(keys.map(k=>[k,!!document.querySelector('[data-audit-item="'+k+'"]')?.checked])),risk:$('monthlyAuditRisk')?.value||'none',owner:$('monthlyAuditOwner')?.value||'',findings:$('monthlyAuditFindings')?.value||'',actions:$('monthlyAuditActions')?.value||'',notes:$('monthlyAuditNotes')?.value||'',updated_at:new Date().toISOString()});
 const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function progress(){const findingCount=($('monthlyAuditFindings')?.value.trim()?1:0)+($('monthlyAuditActions')?.value.trim()?1:0);if($('monthlyAuditFindingsCount'))$('monthlyAuditFindingsCount').textContent=String(findingCount);const done=keys.filter(k=>document.querySelector('[data-audit-item="'+k+'"]')?.checked).length,pct=Math.round(done/keys.length*100);if($('auditProgressText'))$('auditProgressText').textContent=pct+'% imekamilika ('+done+'/'+keys.length+')';if($('auditProgressBar'))$('auditProgressBar').style.width=pct+'%';if($('monthlyAuditPercent'))$('monthlyAuditPercent').textContent=pct+'%';if($('monthlyAuditProgressLabel'))$('monthlyAuditProgressLabel').textContent=done+' kati ya '+keys.length+' vipengele';}
 function loadDraft(){const d=readDraft();keys.forEach(k=>{const el=document.querySelector('[data-audit-item="'+k+'"]');if(el)el.checked=!!d.checks?.[k]});['risk','owner','findings','actions','notes'].forEach(k=>{const id={risk:'monthlyAuditRisk',owner:'monthlyAuditOwner',findings:'monthlyAuditFindings',actions:'monthlyAuditActions',notes:'monthlyAuditNotes'}[k];if($(id)&&d[k]!==undefined)$(id).value=d[k]});progress();if($('auditMonthLabel'))$('auditMonthLabel').textContent=month();}
 function setCheck(name,state,detail){const el=document.createElement('div');el.className='monthly-audit-system-item';const status=state==='ok'?'success':state==='warn'?'warning':'danger';el.innerHTML='<span class="badge-pill '+status+'">'+(state==='ok'?'OK':state==='warn'?'TAHADHARI':'HAIPATIKANI')+'</span><div><strong>'+escape(name)+'</strong><small>'+escape(detail)+'</small></div>';return el;}
 async function runChecks(){
  if(running)return;running=true;const btn=$('runMonthlyAuditChecks');if(btn){btn.disabled=true;btn.textContent='Inakagua…'}
  const box=$('monthlyAuditChecksList');box.replaceChildren();let ok=0,warn=0;
  const db=core().db();
  if(!db){box.append(setCheck('Supabase connection','fail','Supabase client haipatikani.'));running=false;return;}
  const jobs=tables.map(async ([label,table])=>{try{const r=await db.from(table).select('*',{count:'exact',head:true});if(r.error)throw r.error;return {label,state:'ok',detail:'Muunganisho umefanikiwa · '+Number(r.count||0).toLocaleString()+' rekodi'};}catch(e){return {label,state:'warn',detail:'Haijathibitishwa: '+(e.message||String(e)).slice(0,180)};}});
  const results=await Promise.all(jobs);
  results.forEach(r=>{if(r.state==='ok')ok++;else warn++;box.append(setCheck(r.label,r.state,r.detail));});
  const health=await db.from('system_health_logs').select('component,status,checked_at').order('checked_at',{ascending:false}).limit(20);
  if(health.error){warn++;box.append(setCheck('System health history','warn','Health log haijasomeka: '+health.error.message));}
  else {const latest=health.data?.[0];box.append(setCheck('System health history',latest?'ok':'warn',latest?'Rekodi ya mwisho: '+latest.component+' / '+latest.status+' · '+new Date(latest.checked_at).toLocaleString('sw-TZ'):'Hakuna health check iliyohifadhiwa bado.'));if(latest)ok++;else warn++;}
  if($('monthlyAuditSystemState'))$('monthlyAuditSystemState').textContent=warn?'Tahadhari':'Imefanyika';
  if($('monthlyAuditSystemCount'))$('monthlyAuditSystemCount').textContent=ok+' OK · '+warn+' tahadhari';
  $('monthlyAuditChecksList').dataset.lastRun=new Date().toISOString();
  $('monthlyAuditChecksList').dataset.results=JSON.stringify(results);
  if(btn){btn.disabled=false;btn.textContent='↻ Endesha tena ukaguzi'};
  running=false;
 }
 async function loadHistory(){
  const box=$('monthlyAuditHistoryList');if(!box)return;box.innerHTML='<div class="empty-state">Inapakia historia…</div>';
  try{const r=await core().db().from('admin_activity_logs').select('action,target_id,reason,details,result,created_at').eq('action','monthly_audit_saved').order('created_at',{ascending:false}).limit(24);if(r.error)throw r.error;history=r.data||[];box.replaceChildren();if(!history.length)box.innerHTML='<div class="empty-state">Hakuna ripoti zilizohifadhiwa bado.</div>';history.forEach(row=>{const d=row.details&&typeof row.details==='object'?row.details:{};const item=document.createElement('article');item.className='monthly-audit-history-item';item.innerHTML='<strong>'+escape(d.month||row.target_id||'Ukaguzi')+'</strong><small>'+escape(new Date(row.created_at).toLocaleString('sw-TZ'))+' · '+escape(d.completion??0)+'% · Hatari: '+escape(d.risk||'—')+'</small><p>'+escape((d.findings||'Hakuna maelezo ya findings').slice(0,180))+'</p>';box.append(item)});if($('monthlyAuditHistoryCount'))$('monthlyAuditHistoryCount').textContent=history.length;}catch(e){box.innerHTML='<div class="empty-state">Historia haipatikani: '+escape(e.message)+'</div>';}}
 async function save(){
  const data=snapshot(),done=keys.filter(k=>data.checks[k]).length;data.completion=Math.round(done/keys.length*100);data.system_check_results=(()=>{try{return JSON.parse($('monthlyAuditChecksList').dataset.results||'[]')}catch(_){return []}})();data.system_check_at=$('monthlyAuditChecksList').dataset.lastRun||null;
  if(!data.notes.trim()&&!data.findings.trim()&&!data.actions.trim()&&done===0){ui().toast('Weka angalau alama moja au maelezo kabla ya kuhifadhi.','warning');return;}
  const btn=$('saveMonthlyAuditBtn');if(btn){btn.disabled=true;btn.textContent='Inahifadhi…'}
  try{const result=await core().audit('monthly_audit_saved','monthly_audit',data.month,'Monthly audit report saved',{...data});if(!result.ok)throw new Error(result.error||'Audit log haijahifadhiwa.');if($('monthlyAuditSaveState')){$('monthlyAuditSaveState').textContent='Imehifadhiwa';$('monthlyAuditSaveState').className='badge-pill success';}ui().toast('Ripoti ya '+data.month+' imehifadhiwa kwenye Admin Audit Log.','success');await loadHistory();writeDraft();}catch(e){ui().toast('Ripoti haijahifadhiwa: '+e.message,'error');}finally{if(btn){btn.disabled=false;btn.textContent='Hifadhi ripoti kwenye Audit Log'}}
 }
 function exportReport(){const data=snapshot();data.completion=Math.round(keys.filter(k=>data.checks[k]).length/keys.length*100);const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='zune-monthly-audit-'+data.month+'.json';a.click();URL.revokeObjectURL(url);}
 function bind(){if($('auditMonthPicker')){$('auditMonthPicker').value=monthNow();$('auditMonthPicker').addEventListener('change',()=>{loadDraft();loadHistory();});}keys.forEach(k=>{const el=document.querySelector('[data-audit-item="'+k+'"]');el?.addEventListener('change',()=>{progress();writeDraft();});});['monthlyAuditRisk','monthlyAuditOwner','monthlyAuditFindings','monthlyAuditActions','monthlyAuditNotes'].forEach(id=>$(id)?.addEventListener('input',()=>{progress();writeDraft()}));$('runMonthlyAuditChecks')?.addEventListener('click',runChecks);$('saveMonthlyAuditBtn')?.addEventListener('click',save);$('refreshMonthlyAuditHistory')?.addEventListener('click',loadHistory);$('exportMonthlyAuditBtn')?.addEventListener('click',exportReport);$('resetMonthlyAuditBtn')?.addEventListener('click',()=>{if(!confirm('Ufute rasimu ya mwezi huu kwenye kifaa hiki?'))return;try{localStorage.removeItem(draftKey())}catch(_){};keys.forEach(k=>{const el=document.querySelector('[data-audit-item="'+k+'"]');if(el)el.checked=false});['monthlyAuditOwner','monthlyAuditFindings','monthlyAuditActions','monthlyAuditNotes'].forEach(id=>{if($(id))$(id).value=''});if($('monthlyAuditRisk'))$('monthlyAuditRisk').value='none';progress();ui().toast('Rasimu ya mwezi huu imefutwa kwenye kifaa hiki.','info');});loadDraft();loadHistory();}
 document.addEventListener('DOMContentLoaded',()=>{if(!$('monthly-auditPage'))return;bind();});
 document.addEventListener('zune:page-changed',e=>{if(e.detail?.page==='monthly-audit')loadHistory();});
 window.ZUNE_MONTHLY_AUDIT={runChecks,loadHistory,save};
})();