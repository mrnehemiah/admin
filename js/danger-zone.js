(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const db = () => window.ZUNE_CORE?.db();
  const ui = () => window.ZUNE_LAYOUT;
  let currentPreview = null;
  let selectedTargets = [];
  let searchResults = [];
  let currentPage = 1;
  let totalPages = 1;
  let totalRecords = 0;
  let controlsLoading = false;
  let targetsLoading = false;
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
    const host=$('dangerSystemControls');if(!host||controlsLoading)return;controlsLoading=true;host.innerHTML='<div class="empty-state">Inapakia hali ya mifumo...</div>';
    try{if(window.ZUNE_AUTH_READY)await window.ZUNE_AUTH_READY;const {data,error}=await db().rpc('zune_admin_system_controls');if(error)throw error;renderControls(data||[]);}
    catch(e){host.innerHTML='<div class="empty-state">Imeshindikana kuthibitisha hali: '+esc(e.message)+'</div>';console.error(e);}finally{controlsLoading=false;}
  }
  function renderSearchResults(rows){
    const host=$('dangerSearchResults'),bulk=$('dangerBulkActions');if(!host)return;
    searchResults=(rows||[]).slice(0,50);selectedTargets=[];host.hidden=false;bulk.hidden=!searchResults.length;
    if(!searchResults.length){host.innerHTML='<div class="notice-box">Hakuna rekodi zilizopatikana kwenye orodha hii.</div>';$('dangerSelectAll').checked=false;$('dangerPageInfo').textContent='Hakuna rekodi';return;}
    const entity=$('dangerEntityType')?.value;
    const typeLabel={user:'User',seller:'Seller',driver:'Driver',product:'Product'}[entity]||entity;
    host.innerHTML='<div class="table-wrap"><table><thead><tr><th>Chagua</th><th>Aina</th><th>Jina / Title</th><th>ZUNE ID</th><th>UUID</th><th>Email / Simu</th></tr></thead><tbody>'+searchResults.map((x,i)=>'<tr><td><input type="checkbox" data-danger-result="'+i+'" aria-label="Chagua '+esc(x.name)+'"></td><td>'+esc(typeLabel)+'</td><td>'+esc(x.name)+'</td><td>'+esc(x.zune_id||'—')+'</td><td><code>'+esc(x.id)+'</code></td><td>'+esc(x.email||x.phone_number||'—')+'</td></tr>').join('')+'</tbody></table></div>';
    host.querySelectorAll('[data-danger-result]').forEach(c=>c.addEventListener('change',syncSelection));
    $('dangerSelectAll').checked=false;
    $('dangerPageInfo').textContent='Ukurasa '+currentPage+' / '+totalPages+' · Jumla '+totalRecords;
    $('dangerPrevPage').disabled=currentPage<=1;
    $('dangerNextPage').disabled=currentPage>=totalPages;
    $('dangerPreviewSelectedBtn').textContent='Kagua zilizochaguliwa (0)';
  }
  async function loadTargets(page=1){
    const host=$('dangerSearchResults'),bulk=$('dangerBulkActions'),button=$('dangerPreviewBtn');
    if(!host||targetsLoading)return;
    targetsLoading=true;currentPage=page;selectedTargets=[];currentPreview=null;
    $('dangerDeletePreview').hidden=true;$('dangerDeleteConfirmForm').hidden=true;
    host.hidden=false;host.innerHTML='<div class="empty-state">Inapakia orodha...</div>';bulk.hidden=true;
    if(button){button.disabled=true;button.textContent='Inapakia...';}
    try{
      if(window.ZUNE_AUTH_READY)await window.ZUNE_AUTH_READY;
      await ensureAal2();
      const result=await invokeDanger({action:'list_targets',entity_type:$('dangerEntityType')?.value,search:$('dangerListSearch')?.value.trim()||'',page:currentPage,page_size:25});
      totalPages=result.total_pages||1;totalRecords=result.total||0;renderSearchResults(result.targets||[]);
      if(!result.targets?.length)host.innerHTML='<div class="notice-box">Hakuna rekodi zilizopatikana. Jaribu kubadilisha utafutaji.</div>';
    }catch(e){host.innerHTML='<div class="notice-box">'+esc(e.message||'Imeshindwa kupakia orodha.')+'</div>';bulk.hidden=true;console.error(e);}
    finally{targetsLoading=false;if(button){button.disabled=false;button.textContent='Tafuta kwenye orodha';}}
  }
  function syncSelection(){
    selectedTargets=[...($('dangerSearchResults')?.querySelectorAll('[data-danger-result]:checked')||[])].map(c=>searchResults[Number(c.dataset.dangerResult)]);
    $('dangerPreviewSelectedBtn').textContent='Kagua zilizochaguliwa ('+selectedTargets.length+')';
    $('dangerSelectAll').checked=searchResults.length>0&&selectedTargets.length===searchResults.length;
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
      $('dangerDeleteConfirmForm').reset();$('dangerDeleteConfirmForm').hidden=true;currentPreview=null;selectedTargets=[];document.dispatchEvent(new Event('zune:admin-refresh'));await loadTargets(1);
    }finally{button.disabled=false;button.textContent='Permanent Delete — Thibitisha';}
  }
  document.addEventListener('DOMContentLoaded',()=>{
    $('refreshDangerControlsBtn')?.addEventListener('click',loadControls);
    $('dangerDeleteLookupForm')?.addEventListener('submit',e=>{e.preventDefault();loadTargets(1);});
    $('dangerEntityType')?.addEventListener('change',()=>loadTargets(1));
    $('dangerSelectAll')?.addEventListener('change',e=>{$('dangerSearchResults')?.querySelectorAll('[data-danger-result]').forEach(c=>c.checked=e.target.checked);syncSelection();});
    $('dangerPrevPage')?.addEventListener('click',()=>{if(currentPage>1)loadTargets(currentPage-1);});
    $('dangerNextPage')?.addEventListener('click',()=>{if(currentPage<totalPages)loadTargets(currentPage+1);});
    $('dangerPreviewSelectedBtn')?.addEventListener('click',previewSelected);
    $('dangerDeleteConfirmForm')?.addEventListener('submit',permanentlyDelete);
    loadControls();
    loadTargets(1);
  });
  document.addEventListener('zune:page-changed',e=>{if(e.detail?.page==='danger-zone'){loadControls();loadTargets(1);}});
  window.ZUNE_DANGER_ZONE={load:loadControls};
})();