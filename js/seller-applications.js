(() => {
'use strict';
const c=()=>window.ZUNE_CORE,ui=()=>window.ZUNE_LAYOUT,A=()=>window.ZUNE_ACTIONS;
let rows=[],categoryMap=new Map(),inflight=null,searchText='',filterStatus='',filterType='';
const bucket='zune-verification-documents';
const openStatuses=['pending','under_review','more_info_required','needs_information'];
const isOpen=r=>openStatuses.includes(String(r.status||'').toLowerCase());
const esc=v=>ui().esc(v==null||String(v).trim()===''?'—':String(v));
const pretty=v=>String(v||'—').replace(/_/g,' ').replace(/\b\w/g,m=>m.toUpperCase());
const typeOf=r=>String(r.seller_type||r.application_details?.seller_type||'individual').toLowerCase();
const typeLabel=r=>typeOf(r)==='business'?'Business Seller':'Individual Seller';
const docsOf=r=>r.application_details?.documents&&typeof r.application_details.documents==='object'?r.application_details.documents:{};
const field=(label,v)=>`<div class="seller-app-detail-field"><small>${esc(label)}</small><strong>${esc(v)}</strong></div>`;
const section=(title,content)=>`<section class="seller-app-detail-section"><h3>${esc(title)}</h3><div class="seller-app-detail-grid">${content}</div></section>`;
const categoryNames=r=>{const ids=Array.isArray(r.product_categories)?r.product_categories:[];const names=ids.map(id=>categoryMap.get(String(id))?.name).filter(Boolean);return names.length?names.join(', '):(r.category||'—');};
function statusPill(status){const s=String(status||'pending').toLowerCase(),cls=s==='approved'?'success':s==='rejected'?'danger':['more_info_required','needs_information'].includes(s)?'warning':'';return `<span class="badge-pill ${cls}">${esc(pretty(s))}</span>`;}
function filtered(){const q=searchText.trim().toLowerCase();return rows.filter(r=>(!filterStatus||String(r.status||'').toLowerCase()===filterStatus)&&(!filterType||typeOf(r)===filterType)&&(!q||[r.owner_name,r.store_name,r.business_name,r.phone,r.email,r.user_id,r.id,r.id_number,categoryNames(r)].some(v=>String(v||'').toLowerCase().includes(q))));}
function render(){
 const shown=filtered(),body=document.getElementById('sellerApplicationsBody');if(!body)return;
 body.innerHTML=shown.length?shown.map(r=>{const count=Object.keys(docsOf(r)).length;return `<tr data-app-view="${esc(r.id)}" tabindex="0" role="button">
 <td><span class="seller-app-row-name">${esc(r.owner_name||r.email||r.user_id)}</span><small class="seller-app-row-hint">${esc(r.phone||r.email||r.user_id)}</small></td>
 <td><strong>${esc(r.store_name)}</strong><small class="seller-app-row-hint">${esc(r.business_name||'')}</small></td>
 <td>${esc(r.created_at?ui().date(r.created_at):'—')}</td>
 <td><span class="badge-pill ${count?'success':'warning'}">${count} faili</span></td>
 <td><span class="seller-app-type-tag">${esc(typeLabel(r))}</span><div style="margin-top:6px">${statusPill(r.status)}</div></td>
 <td><span class="seller-app-category-cell">${esc(categoryNames(r))}</span></td>
 <td>${esc(r.region||r.city||'—')}</td>
 <td><div class="action-row">${isOpen(r)?`<button class="primary-btn" type="button" data-app-act="approved" data-id="${esc(r.id)}">Approve</button><button class="warning-btn" type="button" data-app-act="more_info_required" data-id="${esc(r.id)}">Omba taarifa</button><button class="danger-btn" type="button" data-app-act="rejected" data-id="${esc(r.id)}">Reject</button>`:'<span class="muted">Imekamilika</span>'}</div></td></tr>`;}).join(''):'<tr><td colspan="8" class="empty-state">Hakuna maombi yanayolingana na utafutaji wako.</td></tr>';
 const count=(fn)=>rows.filter(fn).length;
 c().setText('sellerApplicationsPendingCount',count(r=>['pending','under_review'].includes(String(r.status||'').toLowerCase())).toLocaleString());
 c().setText('sellerApplicationsTotalCount',rows.length.toLocaleString());c().setText('sellerApplicationsMoreInfoCount',count(r=>['more_info_required','needs_information'].includes(String(r.status||'').toLowerCase())).toLocaleString());c().setText('sellerApplicationsApprovedCount',count(r=>String(r.status||'').toLowerCase()==='approved').toLocaleString());c().setText('sellerApplicationsRejectedCount',count(r=>String(r.status||'').toLowerCase()==='rejected').toLocaleString());c().setText('sellerApplicationsShownCount',shown.length.toLocaleString());
}
async function load(){
 if(inflight)return inflight;
 inflight=(async()=>{try{
  const [data,cats]=await Promise.all([c().allRows(c().cfg.TABLES.sellerApplications,300),c().db().from('product_categories').select('id,name,parent_id,icon_emoji').is('deleted_at',null).limit(500)]);
  rows=(data||[]).sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0));
  if(!cats.error)categoryMap=new Map((cats.data||[]).map(x=>[String(x.id),x]));
  render();
 }catch(e){c().error('sellerApplicationsBody',e);}finally{inflight=null;}})();return inflight;
}
function ensureModal(){
 let modal=document.getElementById('sellerApplicationDetailsModal');if(modal)return modal;
 modal=document.createElement('div');modal.id='sellerApplicationDetailsModal';modal.className='seller-app-details-backdrop';modal.hidden=true;
 modal.innerHTML=`<section class="seller-app-details-dialog" role="dialog" aria-modal="true" aria-labelledby="sellerApplicationDetailsTitle"><header class="seller-app-details-header"><div><span class="seller-app-eyebrow">ZUNE SELLER APPLICATION REVIEW</span><h2 id="sellerApplicationDetailsTitle">Taarifa za mwombaji</h2></div><button type="button" class="seller-app-details-close" aria-label="Funga">×</button></header><div class="seller-app-details-content" id="sellerApplicationDetailsContent"></div><footer class="seller-app-details-footer" id="sellerApplicationDetailsActions"></footer></section>`;
 document.body.appendChild(modal);modal.addEventListener('click',e=>{if(e.target===modal||e.target.closest('.seller-app-details-close'))modal.hidden=true;});
 modal.addEventListener('click',e=>{const b=e.target.closest('[data-detail-decision]');if(b){const app=rows.find(r=>String(r.id)===b.dataset.id);if(app)decide(app,b.dataset.detailDecision);}});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.hidden)modal.hidden=true;});return modal;
}
async function signedDocs(app){const out=[];for(const [key,path] of Object.entries(docsOf(app))){if(typeof path!=='string'||!path||path.includes('://'))continue;const {data,error}=await c().db().storage.from(bucket).createSignedUrl(path,600);out.push({key,url:error?null:data?.signedUrl||null});}return out;}
function docsMarkup(items){if(!items.length)return '<p class="seller-app-detail-note">Hakuna nyaraka zilizopakiwa kwenye ombi hili.</p>';return '<div class="seller-app-document-grid">'+items.map(x=>x.url?`<a class="seller-app-document-card" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer"><span class="seller-app-document-icon">▤</span><span><strong>${esc(pretty(x.key))}</strong><small>Fungua nyaraka salama</small></span><span class="seller-app-document-open">↗</span></a>`:`<div class="seller-app-document-card unavailable"><span class="seller-app-document-icon">▤</span><span><strong>${esc(pretty(x.key))}</strong><small>Faili halipatikani</small></span></div>`).join('')+'</div>';}
async function showDetails(app){
 const modal=ensureModal(),content=document.getElementById('sellerApplicationDetailsContent'),actions=document.getElementById('sellerApplicationDetailsActions'),d=app.application_details&&typeof app.application_details==='object'?app.application_details:{};
 const docs=await signedDocs(app),cats=(Array.isArray(app.product_categories)?app.product_categories:[]).map(id=>categoryMap.get(String(id))?.name||id).join(', ')||app.category||'—';
 content.innerHTML=
 section('Mwombaji',field('Aina ya muuzaji',typeLabel(app))+field('Jina kamili',app.owner_name)+field('Barua pepe',app.email)+field('Namba ya simu',app.phone)+field('User ID',app.user_id)+field('Tarehe ya maombi',app.created_at?ui().date(app.created_at):'—'))+
 section('Duka na categories',field('Jina la duka',app.store_name)+field('Jina la biashara',app.business_name)+field('Maelezo ya duka',d.store_description)+field('Simu ya duka',d.store_phone)+field('Nchi',app.country||d.country)+field('Mkoa',app.region||d.store_region)+field('Jiji / Mji',app.city)+field('Wilaya',app.district)+field('Kata / Mtaa',d.ward||d.store_address)+field('Anwani',app.address||d.residential_address)+field('Categories',cats)+field('Aina ya uendeshaji',d.seller_model||d.business_type))+
 section('Taarifa za biashara',field('Hali ya usajili',d.registration_status)+field('Namba ya usajili',d.registration_number)+field('Leseni ya biashara',d.business_license)+field('Mwaka wa kuanzishwa',d.established_year)+field('Uzoefu',d.experience)+field('Chanzo cha bidhaa',d.product_source)+field('Maelezo ya biashara',d.business_description)+field('TIN',app.tin_number||d.tin_number))+
 section('Utambulisho',field('Aina ya kitambulisho',app.id_type||d.id_type)+field('Namba ya kitambulisho',app.id_number||d.id_number))+
 section('Malipo',field('Mtandao wa malipo',d.payment_network)+field('Namba ya malipo',d.payment_phone)+field('Jina la mwenye akaunti',d.payment_name))+
 '<section class="seller-app-detail-section"><h3>Nyaraka za uthibitisho</h3>'+docsMarkup(docs)+'</section>'+
 section('Historia ya uamuzi',field('Hali ya ombi',pretty(app.status))+field('Aliyekagua',app.reviewed_by)+field('Tarehe ya uamuzi',app.reviewed_at?ui().date(app.reviewed_at):'—')+field('Maelezo ya Admin',app.admin_note));
 actions.innerHTML=isOpen(app)?`<button type="button" class="secondary-btn" data-detail-decision="more_info_required" data-id="${esc(app.id)}">Omba taarifa zaidi</button><button type="button" class="danger-btn" data-detail-decision="rejected" data-id="${esc(app.id)}">Kataa ombi</button><button type="button" class="primary-btn" data-detail-decision="approved" data-id="${esc(app.id)}">Idhinisha muuzaji</button>`:'<span class="muted">Ombi hili limekwisha fanyiwa uamuzi.</span>';
 modal.hidden=false;
}
function decide(app,decision){
 const labels={approved:'Idhinisha',rejected:'Kataa',more_info_required:'Omba taarifa zaidi'},label=labels[decision]||'Thibitisha';
 const message=decision==='approved'?'Muuzaji ataidhinishwa na role yake kubadilishwa kuwa Seller. Hakikisha taarifa na nyaraka zimekaguliwa.':decision==='rejected'?'Ombi litakataliwa na mwombaji ataona sababu uliyoandika.':'Ombi litarudishwa kwa mwombaji ili atoe taarifa au nyaraka zinazokosekana.';
 A().confirm({title:label+' ombi la Seller',message:message+' Andika sababu yenye angalau herufi 5.',confirmText:label,fn:async reason=>{
  const result=await A().rpc('admin_review_seller_application',{p_application_id:app.id,p_decision:decision,p_reason:reason});
  if(!result||result.ok!==true)throw new Error('Supabase haikuthibitisha uamuzi wa ombi.');
  const modal=document.getElementById('sellerApplicationDetailsModal');if(modal)modal.hidden=true;
  ui().toast(decision==='approved'?'Ombi limeidhinishwa.':'Uamuzi wa ombi umehifadhiwa.','success');await load();await window.ZUNE_SELLERS?.load();
 }});
}
function bindFilters(){
 const s=document.getElementById('sellerApplicationsSearch'),st=document.getElementById('sellerApplicationsStatus'),ty=document.getElementById('sellerApplicationsType'),rf=document.getElementById('sellerApplicationsRefresh');
 if(s&&!s.dataset.bound){s.dataset.bound='1';s.addEventListener('input',()=>{searchText=s.value;render();});}
 if(st&&!st.dataset.bound){st.dataset.bound='1';st.addEventListener('change',()=>{filterStatus=st.value;render();});}
 if(ty&&!ty.dataset.bound){ty.dataset.bound='1';ty.addEventListener('change',()=>{filterType=ty.value;render();});}
 if(rf&&!rf.dataset.bound){rf.dataset.bound='1';rf.addEventListener('click',load);}
}
document.addEventListener('DOMContentLoaded',()=>{bindFilters();const body=document.getElementById('sellerApplicationsBody');body?.addEventListener('click',e=>{const a=e.target.closest('[data-app-act]');if(a){const app=rows.find(r=>String(r.id)===a.dataset.id);if(app)decide(app,a.dataset.appAct);return;}const tr=e.target.closest('tr[data-app-view]');if(tr){const app=rows.find(r=>String(r.id)===tr.dataset.appView);if(app)showDetails(app);}});body?.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('tr[data-app-view]')){e.preventDefault();const app=rows.find(r=>String(r.id)===e.target.dataset.appView);if(app)showDetails(app);}});});
document.addEventListener('zune:page-changed',e=>{if(e.detail.page==='seller-applications'){bindFilters();load();}});
document.addEventListener('zune:admin-refresh',()=>{if(window.ZUNE_ROUTER?.current==='seller-applications')load();});
window.ZUNE_SELLER_APPLICATIONS={load,closeDetails:()=>{const m=document.getElementById('sellerApplicationDetailsModal');if(m)m.hidden=true;}};
})();