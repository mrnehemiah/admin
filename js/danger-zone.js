(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const db = () => window.ZUNE_CORE?.db();
  const ui = () => window.ZUNE_LAYOUT;
  let currentPreview = null;
  let selectedTargets = [];
  let searchResults = [];
  let currentListPage = 0;
  let currentListHasMore = false;
  let loading = false;
  const modules = [
    { key:'marketplace', title:'Marketplace', description:'Kusimamisha matumizi ya soko, browsing na checkout kwa wateja.' },
    { key:'accounts', title:'User Accounts', description:'Kusimamisha huduma za akaunti za watumiaji wa kawaida.' },
    { key:'seller_dashboard', title:'Seller Dashboard', description:'Kuzuia Seller kuingia na kutumia dashibodi yao.' },
    { key:'delivery', title:'Delivery System', description:'Kusimamisha huduma za Driver na shughuli za delivery.' }
  ];
  function esc(value) { return ui()?.esc(value ?? '—') ?? String(value ?? '—'); }
  async function ensureAal2() {
    const client=db(); if(!client) throw new Error('Supabase haijaunganishwa.');
    const {data:a,error:ae}=await client.auth.mfa.getAuthenticatorAssuranceLevel(); if(ae) throw ae; if(a?.currentLevel==='aal2') return;
    const {data:f,error:fe}=await client.auth.mfa.listFactors(); if(fe) throw fe;
    const factor=[...(f?.totp||[]),...(f?.phone||[])].find(x=>x.status==='verified');
    if(!factor) throw new Error('Admin lazima awe na 2FA iliyothibitishwa.');
    const {data:c,error:ce}=await client.auth.mfa.challenge({factorId:factor.id}); if(ce) throw ce;
    const code=window.prompt(factor.factor_type==='phone'?'Ingiza OTP iliyotumwa:':'Ingiza code ya Authenticator:');
    if(!code?.trim()) throw new Error('Uthibitishaji wa 2FA umeghairiwa.');
    const {error:ve}=await client.auth.mfa.verify({factorId:factor.id,challengeId:c.id,code:code.trim()}); if(ve) throw ve;
    const {data:r,error:re}=await client.auth.mfa.getAuthenticatorAssuranceLevel(); if(re) throw re;
    if(r?.currentLevel!=='aal2') throw new Error('MFA haijafikia AAL2.');
  }
  async function invokeDanger(body) {
    const {data,error}=await db().functions.invoke('zune-danger-zone-admin',{body});
    if(error){let detail=error.message||'Danger Zone request failed.';try{const p=await error.context?.json();if(p?.error)detail=p.error;if(p?.code==='MFA_REQUIRED')detail='Uthibitishaji wa 2FA unahitajika.';}catch(_){}throw new Error(detail);}
    if(data?.error) throw new Error(data.error); return data;
  }
  function renderControls(rows) {
    const host=$('dangerSystemControls'); if(!host)return;
    const map=new Map((Array.isArray(rows)?rows:[]).map(x=>[x.module,x]));
    host.innerHTML=modules.map(m=>{const r=map.get(m.key),on=r?.enabled!==false;return `<article class="danger-control-card"><div class="danger-control-head"><div><h4>${esc(m.title)}</h4><p>${esc(m.description)}</p></div><span class="metric-icon">⚠</span></div><span class="danger-control-status ${on?'':'locked'}">${on?'OPEN · ACTIVE':'LOCKED'}</span><button class="${on?'danger-btn':'primary-btn'}" type="button" data-danger-module="${esc(m.key)}" data-enabled="${on}">${on?'Lock system':'Unlock system'}</button><p style="margin-top:8px">${r?.updated_at?'Imesasishwa: '+esc(new Date(r.updated_at).toLocaleString('sw-TZ')):'Hali ya awali'}</p></article>`;}).join('');
    host.querySelectorAll('[data-danger-module]').forEach(b=>b.addEventListener('click',()=>toggleSystem(b.dataset.dangerModule,b.dataset.enabled==='true')));
  }
  async function toggleSystem(key,on){
    const m=modules.find(x=>x.key===key);if(!m)return;
    ui().openModal({title:(on?'Funga ':'Fungua ')+m.title,message:on?'Huduma itazuiwa kwa watumiaji wa kawaida; Admin ataendelea kupata mfumo.':'Huduma itarejeshwa.',confirmText:on?'Funga mfumo':'Fungua mfumo',onConfirm:async reason=>{if(reason.trim().length<10)throw new Error('Sababu iwe na angalau herufi 10.');await ensureAal2();const {data,error}=await db().rpc('zune_admin_set_system_control',{p_module:key,p_enabled:!on,p_reason:reason.trim()});if(error)throw error;if(!data?.module)throw new Error('Backend haikuthibitisha mabadiliko.');ui().toast(on?m.title+' imefungwa.':m.title+' imefunguliwa.','success');await loadControls();}});
  }
  async function loadControls(){
    const host=$('dangerSystemControls');if(!host||loading)return;loading=true;host.innerHTML='<div class="empty-state">Inapakia hali ya mifumo...</div>';
    try{if(window.ZUNE_AUTH_READY)await window.ZUNE_AUTH_READY;const {data,error}=await db().rpc('zune_admin_system_controls');if(error)throw error;renderControls(data||[]);}
    catch(e){host.innerHTML='<div class="empty-state">Imeshindikana kuthibitisha hali: '+esc(e.message)+'</div>';console.error(e);}finally{loading=false;}
  }
  function renderEntityList(result){
    const host=$('dangerSearchResults'),bulk=$('dangerBulkActions'),pager=$('dangerListPagination');
    if(!host)return;
    searchResults=(result.targets||[]).slice(0,100);
    currentListPage=Number(result.page)||0;
    currentListHasMore=result.has_more===true;
    const total=Number(result.total_count)||0;
    $('dangerListCount').textContent=total.toLocaleString()+' rekodi · ukurasa '+(currentListPage+1);
    host.innerHTML=searchResults.length?'<div class="table-wrap"><table><thead><tr><th><input type="checkbox" id="dangerSelectPage" aria-label="Chagua zote kwenye ukurasa"></th><th>Jina / Maelezo</th><th>ZUNE ID</th><th>UUID</th><th>Email / Simu</th><th>Hali ya akaunti</th></tr></thead><tbody>'+searchResults.map((x,i)=>{const checked=selectedTargets.some(t=>t.id===x.id&&t.type===x.type);return `<tr><td><input type="checkbox" data-danger-result="${i}" ${checked?'checked':''} aria-label="Chagua ${esc(x.name)}"></td><td>${esc(x.name||'—')}</td><td>${esc(x.zune_id||'—')}</td><td><code>${esc(x.id)}</code></td><td>${esc(x.email||x.phone_number||'—')}</td><td>${esc(x.account_status||'—')}${x.removal_type==='temporary'?' · temporary':''}</td></tr>`;}).join('')+'</tbody></table></div>':'<div class="notice-box">Hakuna rekodi zilizopatikana kwa utafutaji huu.</div>';
    host.querySelectorAll('[data-danger-result]').forEach(c=>c.addEventListener('change',syncSelection));
    $('dangerSelectPage')?.addEventListener('change',e=>{host.querySelectorAll('[data-danger-result]').forEach(c=>c.checked=e.target.checked);syncSelection();});
    const pageToggle=$('dangerSelectPage');if(pageToggle)pageToggle.checked=searchResults.length>0&&searchResults.every(x=>selectedTargets.some(t=>t.id===x.id&&t.type===x.type));
    if(bulk)bulk.hidden=selectedTargets.length===0;
    syncLifecycleActions();
    if(pager)pager.hidden=total<=50;
    $('dangerPreviousPageBtn').disabled=currentListPage===0;
    $('dangerNextPageBtn').disabled=!currentListHasMore;
    $('dangerPreviewSelectedBtn').textContent='Kagua zilizochaguliwa ('+selectedTargets.length+')';
    syncLifecycleActions();
  }
  function syncLifecycleActions(){
    const host=$('dangerBulkActions');if(!host)return;
    let panel=$('dangerLifecycleActions');
    if(!panel){panel=document.createElement('div');panel.id='dangerLifecycleActions';panel.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin-top:10px';host.appendChild(panel);}
    const target=selectedTargets.length===1?selectedTargets[0]:null;
    if(!target||target.type==='product'){panel.innerHTML='';return;}
    const canSoft=target.account_status==='active'&&!target.removed_at;
    const canRestore=target.account_status==='removed'&&target.removal_type==='temporary'&&Boolean(target.removed_at);
    panel.innerHTML=(canSoft?'<button class="warning-btn" id="dangerSoftDeleteBtn" type="button">Soft Delete / Hifadhi akaunti</button>':'')+(canRestore?'<button class="primary-btn" id="dangerRestoreAccountBtn" type="button">Restore Account</button>':'')+(!canSoft&&!canRestore?'<span class="muted">Akaunti hii haiwezi Soft Delete/Restore katika hali yake ya sasa.</span>':'');
    $('dangerSoftDeleteBtn')?.addEventListener('click',()=>runLifecycle('soft_delete',target));
    $('dangerRestoreAccountBtn')?.addEventListener('click',()=>runLifecycle('restore_account',target));
  }
  async function runLifecycle(action,target){
    const isRestore=action==='restore_account';
    const verb=isRestore?'RESTORE':'SOFT DELETE';
    const phrase=verb+' '+String(target.type).toUpperCase()+' '+String(target.name||'').trim();
    if(!window.confirm((isRestore?'Unataka kurejesha':'Unataka kuhamisha Soft Delete')+' akaunti ya '+(target.name||target.id)+'? Historia, orders na rekodi za fedha zitabaki.'))return;
    const password=window.prompt('Ingiza password ya Admin kuthibitisha:');if(!password)return;
    const reason=window.prompt('Eleza sababu (angalau herufi 10):');
    if(!reason||reason.trim().length<10){ui().toast('Sababu iwe na angalau herufi 10.','warning');return;}
    const typed=window.prompt('Andika sentensi hii kuthibitisha:\n'+phrase);
    if(typed!==phrase){ui().toast('Sentensi ya uthibitisho si sahihi.','warning');return;}
    const button=$(isRestore?'dangerRestoreAccountBtn':'dangerSoftDeleteBtn');
    if(button){button.disabled=true;button.textContent='Inatekeleza...';}
    try{
      await ensureAal2();
      const result=await invokeDanger({action,entity_type:target.type,entity_id:target.id,password,reason:reason.trim(),typed_confirmation:typed});
      ui().toast(result.message||'Mabadiliko yamekamilika.','success');
      selectedTargets=[];currentPreview=null;
      if($('dangerDeletePreview'))$('dangerDeletePreview').hidden=true;
      if($('dangerDeleteConfirmForm'))$('dangerDeleteConfirmForm').hidden=true;
      if($('dangerBulkActions'))$('dangerBulkActions').hidden=true;
      document.dispatchEvent(new Event('zune:admin-refresh'));await loadEntityList(currentListPage);
    }catch(e){ui().toast(e.message||'Kitendo kimeshindwa.','error');}
    finally{if(button){button.disabled=false;button.textContent=isRestore?'Restore Account':'Soft Delete / Hifadhi akaunti';}}
  }
  async function loadEntityList(page=0){
    const host=$('dangerSearchResults'),button=$('dangerRefreshListBtn');
    if(!host)return;
    const type=$('dangerEntityType')?.value;
    if(!type)return;
    if(button){button.disabled=true;button.textContent='Inapakia...';}
    host.innerHTML='<div class="empty-state">Inapakia orodha...</div>';
    try{
      await ensureAal2();
      const result=await invokeDanger({action:'list_targets',entity_type:type,search:$('dangerEntitySearch')?.value.trim()||'',page,page_size:50});
      if(!result?.success)throw new Error('Orodha haikuweza kupakiwa.');
      renderEntityList(result);
    }catch(e){
      host.innerHTML='<div class="notice-box">'+esc(e.message||'Imeshindikana kupakia orodha.')+'</div>';
      $('dangerListCount').textContent='Orodha haijapatikana';
      if($('dangerBulkActions'))$('dangerBulkActions').hidden=true;
      console.error('Danger Zone list error:',e);
    }finally{if(button){button.disabled=false;button.textContent='Tafuta / Pakia orodha';}}
  }
  function syncSelection(){
    const currentIds=new Set(searchResults.map(x=>String(x.id)));
    const retained=selectedTargets.filter(x=>!currentIds.has(String(x.id)));
    const current=[...($('dangerSearchResults')?.querySelectorAll('[data-danger-result]:checked')||[])].map(c=>searchResults[Number(c.dataset.dangerResult)]).filter(Boolean);
    selectedTargets=[...retained,...current];
    currentPreview=null;
    if($('dangerDeletePreview'))$('dangerDeletePreview').hidden=true;
    if($('dangerDeleteConfirmForm'))$('dangerDeleteConfirmForm').hidden=true;
    $('dangerBulkActions').hidden=selectedTargets.length===0;

    const pageToggle=$('dangerSelectPage');if(pageToggle)pageToggle.checked=searchResults.length>0&&searchResults.every(x=>selectedTargets.some(t=>t.id===x.id&&t.type===x.type));
    $('dangerPreviewSelectedBtn').textContent='Kagua zilizochaguliwa ('+selectedTargets.length+')';
    syncLifecycleActions();
  }
  async function previewSelected(){
    syncSelection();if(!selectedTargets.length)return ui().toast('Chagua angalau rekodi moja.','warning');
    const button=$('dangerPreviewSelectedBtn');button.disabled=true;button.textContent='Inakagua...';
    try{
      await ensureAal2();const checked=[];
      for(const target of selectedTargets){const p=await invokeDanger({action:'delete_preview',entity_type:target.type,entity_id:target.id});checked.push({...target,can_delete:p.can_delete===true,blockers:p.blockers||[]});}
      currentPreview=checked;
      const ready=checked.filter(x=>x.can_delete),blocked=checked.filter(x=>!x.can_delete);
      const host=$('dangerDeletePreview');host.hidden=false;
      host.innerHTML='<h4>Matokeo ya ukaguzi wa '+checked.length+' rekodi</h4><p><span class="badge-pill success">'+ready.length+' tayari</span> <span class="badge-pill danger">'+blocked.length+' zimezuiwa</span></p><div class="table-wrap"><table><thead><tr><th>Rekodi</th><th>Hali</th><th>Sababu ya kuzuiwa</th></tr></thead><tbody>'+checked.map(x=>`<tr><td>${esc(x.name)} · ${esc(x.type)}</td><td>${x.can_delete?'READY':'BLOCKED'}</td><td>${x.blockers.map(b=>esc(b.table)+' ('+esc(b.references)+')').join(', ')||'—'}</td></tr>`).join('')+'</tbody></table></div><p>Rekodi zilizozuiwa hazitafutwa. Rekodi zilizo tayari tu ndizo zitakazoweza kuendelea.</p>';
      $('dangerDeleteConfirmForm').hidden=ready.length===0;
      $('dangerExpectedPhrase').textContent='DELETE '+ready.length+' RECORDS';
      $('dangerExpectedPhrase').dataset.readyCount=String(ready.length);
    }catch(e){ui().toast(e.message||'Ukaguzi umeshindwa.','error');}
    finally{button.disabled=false;button.textContent='Kagua zilizochaguliwa';}
  }
  async function permanentlyDelete(event){
    event.preventDefault();const checked=Array.isArray(currentPreview)?currentPreview:[];const ready=checked.filter(x=>x.can_delete);
    if(!ready.length)return ui().toast('Hakuna rekodi iliyo tayari kufutwa.','warning');
    const password=$('dangerAdminPassword')?.value||'',reason=$('dangerDeleteReason')?.value.trim()||'',typed=$('dangerTypedConfirmation')?.value.trim()||'';
    if(!password)return ui().toast('Password ya Admin inahitajika.','warning');
    if(reason.length<10)return ui().toast('Sababu iwe na angalau herufi 10.','warning');
    if(typed!=='DELETE '+ready.length+' RECORDS')return ui().toast('Andika sentensi sahihi ya uthibitisho.','warning');
    if(!window.confirm('Tahadhari: rekodi '+ready.length+' zitafutwa kabisa. Zilizo-blocked zitalindwa. Endelea?'))return;
    const button=$('dangerPermanentDeleteBtn');button.disabled=true;button.textContent='Inatekeleza...';
    const outcomes=[];
    try{
      await ensureAal2();
      for(const target of ready){
        try{const phrase='DELETE '+String(target.type).toUpperCase()+' '+target.name;const result=await invokeDanger({action:'permanently_delete',entity_type:target.type,entity_id:target.id,typed_confirmation:phrase,password,reason});outcomes.push({target,ok:true,message:result.message});}
        catch(error){outcomes.push({target,ok:false,message:error.message});}
      }
      const succeeded=outcomes.filter(x=>x.ok).length,failed=outcomes.length-succeeded;
      ui().toast('Bulk deletion: '+succeeded+' zimefutwa, '+failed+' zimeshindwa.','success');
      const host=$('dangerDeletePreview');host.hidden=false;host.innerHTML='<h4>Ripoti ya Bulk Deletion</h4><ul>'+outcomes.map(x=>`<li>${esc(x.target.name)} — ${x.ok?'DELETED':'FAILED: '+esc(x.message)}</li>`).join('')+'</ul>';
      $('dangerDeleteConfirmForm').reset();$('dangerDeleteConfirmForm').hidden=true;$('dangerEntitySearch').value='';$('dangerBulkActions').hidden=true;currentPreview=null;selectedTargets=[];document.dispatchEvent(new Event('zune:admin-refresh'));await loadEntityList(0);
    }finally{button.disabled=false;button.textContent='Permanent Delete — Thibitisha';}
  }
  document.addEventListener('DOMContentLoaded',()=>{
    $('refreshDangerControlsBtn')?.addEventListener('click',loadControls);
    $('dangerEntityType')?.addEventListener('change',()=>{selectedTargets=[];currentPreview=null;loadEntityList(0);});
    $('dangerRefreshListBtn')?.addEventListener('click',()=>loadEntityList(0));
    $('dangerEntitySearch')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();loadEntityList(0);}});
    $('dangerEntitySearch')?.addEventListener('search',()=>loadEntityList(0));
    $('dangerPreviousPageBtn')?.addEventListener('click',()=>loadEntityList(Math.max(0,currentListPage-1)));
    $('dangerNextPageBtn')?.addEventListener('click',()=>loadEntityList(currentListPage+1));
    $('dangerPreviewSelectedBtn')?.addEventListener('click',previewSelected);
    $('dangerDeleteConfirmForm')?.addEventListener('submit',permanentlyDelete);
    loadControls();
  });
  document.addEventListener('zune:page-changed',e=>{if(e.detail?.page==='danger-zone')loadControls();});
  window.ZUNE_DANGER_ZONE={load:loadControls};
})();