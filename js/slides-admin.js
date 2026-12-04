(() => {
'use strict';
const BUCKET='zune-home-slides';
const $=id=>document.getElementById(id);
const db=()=>window.ZUNE_CORE?.db?.()||window.zuneSupabase;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toast=(m,t='info')=>window.ZUNE_LAYOUT?.toast?.(m,t)||alert(m);
let mounted=false,rows=[],editingId=null,busy=false;
const fmt=v=>v?new Date(v).toLocaleString('sw-TZ'):'Bila ratiba';
const statusLabel=s=>({draft:'Rasimu',published:'Imechapishwa',paused:'Imesitishwa',archived:'Imehifadhiwa'}[s]||s);
function mediaUrl(path){if(!path)return '';return (path.startsWith('https://')||path.startsWith('http://'))?path:db().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;}
function mount(){
 const section=document.querySelector('[data-section="slides"]');if(!section||mounted)return;mounted=true;
 section.innerHTML=`
 <div class="section-intro"><div><h2>Slides Management</h2><p>Simamia picha, video, maandishi, vitufe na ratiba za Slides za Marketplace.</p></div><button class="secondary-btn" id="slidesRefresh" type="button">↻ Refresh</button></div>
 <div class="metrics-grid compact-metrics slides-metrics"><article class="metric-card"><span>Slides zote</span><strong id="slidesTotal">—</strong></article><article class="metric-card"><span>Zilizochapishwa</span><strong id="slidesPublished">—</strong></article><article class="metric-card"><span>Rasimu</span><strong id="slidesDrafts">—</strong></article><article class="metric-card"><span>Video Slides</span><strong id="slidesVideos">—</strong></article></div>
 <div class="panel slides-editor"><div class="section-intro"><div><h3 id="slidesFormTitle">Tengeneza Slide mpya</h3><p>Chagua picha au video, jaza maandishi ya Kiswahili na Kiingereza, kisha chagua kitendo cha kitufe kutoka kwenye orodha.</p></div><span class="badge-pill success">MARKETPLACE HOME</span></div>
 <form id="slideForm" class="form-grid">
 <label class="form-field">Kichwa cha ndani (Admin)<input id="slideTitle" maxlength="120" required placeholder="Mfano: Black Friday"></label>
 <label class="form-field">Kicker / Label<input id="slideKicker" maxlength="70" value="ZUNE MARKETPLACE"></label>
 <label class="form-field">Maandishi makuu (Kiswahili)<input id="slideSubtitleSw" maxlength="150" required></label>
 <label class="form-field">Main heading (English)<input id="slideSubtitleEn" maxlength="150" required></label>
 <label class="form-field">Maelezo (Kiswahili)<textarea id="slideDescriptionSw" maxlength="300"></textarea></label>
 <label class="form-field">Description (English)<textarea id="slideDescriptionEn" maxlength="300"></textarea></label>
 <label class="form-field">Maandishi ya kitufe (Kiswahili)<input id="slideButtonSw" maxlength="45" value="Gundua sasa"></label>
 <label class="form-field">Button label (English)<input id="slideButtonEn" maxlength="45" value="Explore now"></label>
 <label class="form-field">Kitendo cha kitufe (Button Action)<select id="slideButtonAction"><option value="products">Tazama bidhaa zote</option><option value="categories">Fungua makundi ya bidhaa</option><option value="stores">Tazama maduka maarufu</option><option value="flash_deals">Tazama Flash Deals</option><option value="search">Fungua sehemu ya utafutaji</option><option value="cart">Fungua kikapu</option><option value="account">Fungua akaunti</option><option value="orders">Tazama oda zangu</option><option value="seller_dashboard">Fungua Seller Dashboard</option><option value="delivery_portal">Fungua Delivery Portal</option><option value="none">Bila kitendo (zima kitufe)</option></select><small>Chagua kitendo tu. Huhitaji kuandika URL wala kuweka link.</small></label>
 <label class="form-field">Aina ya Slide<select id="slideMediaType"><option value="image">Picha</option><option value="video">Video</option></select></label>
 <label class="form-field">Picha / Video<input id="slideMedia" type="file" accept="image/jpeg,image/png,image/webp,image/avif"><small>Chagua picha (hadi 12 MB) au video (hadi 100 MB). Video huchezwa muted na loop kwenye Marketplace.</small></label>
 <div class="full-width" id="slideUploadProgress" hidden style="padding:12px 14px;border:1px solid var(--border-color,#d9e2df);border-radius:12px;background:var(--surface-soft,#f7faf9)"><div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:8px"><strong id="slideUploadLabel">Inapakia faili…</strong><strong id="slideUploadPercent">0%</strong></div><div style="height:8px;border-radius:99px;background:#dfe7e4;overflow:hidden"><div id="slideUploadBar" style="height:100%;width:0%;background:#168653;border-radius:99px;transition:width .15s ease"></div></div><small id="slideUploadStatus" role="status" aria-live="polite">Tafadhali subiri…</small></div>
 <label class="form-field">Poster ya video (hiari)<input id="slidePoster" type="file" accept="image/jpeg,image/png,image/webp,image/avif"><small>Inatumika wakati video haijaanza kuonekana.</small></label>
 <label class="form-field">Muda wa kuonyesha (sekunde)<input id="slideDuration" type="number" min="3" max="60" value="5" required></label>
 <label class="form-field">Mpangilio (namba ndogo huanza)<input id="slideOrder" type="number" min="0" step="1" value="0"></label>
 <label class="form-field">Anza kuonyesha<input id="slideStarts" type="datetime-local"></label>
 <label class="form-field">Maliza kuonyesha<input id="slideEnds" type="datetime-local"></label>
 <label class="form-field">Hali<select id="slideStatus"><option value="draft">Rasimu</option><option value="published">Chapisha</option><option value="paused">Sitisha</option><option value="archived">Hifadhiwa</option></select></label>
 <div class="full-width"><div id="slidePreview" class="slide-preview"><span>Preview ya Slide itaonekana hapa</span></div></div>
 <div class="full-width action-row"><button class="primary-btn" id="slideSave" type="submit">Hifadhi Slide</button><button class="secondary-btn" id="slideReset" type="button">Futa fomu</button><span id="slideFormMessage" class="muted small" role="status"></span></div>
 </form></div>
 <div class="panel" style="margin-top:18px"><div class="section-intro"><div><h3>Slides zilizopo</h3><p>Badilisha mpangilio, chapisha, sitisha, hariri au archive Slide.</p></div><input class="table-search" id="slidesSearch" type="search" placeholder="Tafuta Slide..."></div><div id="slidesList" class="slides-list"><div class="empty-state">Inapakia Slides...</div></div></div>
 <div class="notice-box" style="margin-top:14px">Slides zilizowekwa Published zitaonekana kwa wageni na watumiaji kwenye Marketplace kulingana na ratiba. Mabadiliko ya database yataanza baada ya migration kuidhinishwa na kutumika kwenye Supabase.</div>`;
 const form=$('slideForm');
 form.addEventListener('submit',save);
 $('slidesRefresh').addEventListener('click',load);
 $('slideReset').addEventListener('click',resetForm);
 $('slidesSearch').addEventListener('input',renderList);
 $('slideMediaType').addEventListener('change',()=>{const video=$('slideMediaType').value==='video',f=$('slideMedia');f.accept=video?'video/mp4,video/webm,video/quicktime':'image/jpeg,image/png,image/webp,image/avif';f.value='';$('slideDuration').max=60;$('slideDuration').min=3;previewSelected();});
 $('slideMedia').addEventListener('change',previewSelected);
 $('slidePoster').addEventListener('change',previewSelected);
}
function formValues(){
 const starts=$('slideStarts').value,ends=$('slideEnds').value;
 if(starts&&ends&&new Date(ends)<=new Date(starts))throw new Error('Muda wa mwisho lazima uwe baada ya muda wa kuanza.');
 const duration=Number($('slideDuration').value),order=Number($('slideOrder').value);
 if(!Number.isInteger(duration)||duration<3||duration>60)throw new Error('Muda wa slide lazima uwe kati ya sekunde 3 na 60.');
 if(!Number.isInteger(order)||order<0)throw new Error('Mpangilio lazima uwe namba sifuri au zaidi.');
 return {title_sw:$('slideSubtitleSw').value.trim(),title_en:$('slideSubtitleEn').value.trim(),kicker_sw:$('slideKicker').value.trim()||'ZUNE',kicker_en:$('slideKicker').value.trim()||'ZUNE',description_sw:$('slideDescriptionSw').value.trim(),description_en:$('slideDescriptionEn').value.trim(),cta_primary_label_sw:$('slideButtonSw').value.trim()||'Gundua sasa',cta_primary_label_en:$('slideButtonEn').value.trim()||'Explore now',cta_primary_action:$('slideButtonAction').value,media_type:$('slideMediaType').value,status:$('slideStatus').value,sort_order:order,duration_seconds:duration,starts_at:starts?new Date(starts).toISOString():new Date().toISOString(),ends_at:ends?new Date(ends).toISOString():null};
}
function toLocal(v){if(!v)return '';const d=new Date(v);return Number.isNaN(d.getTime())?'':new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
function previewSelected(){
 const host=$('slidePreview'),file=$('slideMedia').files?.[0],poster=$('slidePoster').files?.[0];
 if(file){const src=URL.createObjectURL(file);host.innerHTML=$('slideMediaType').value==='video'?'<video controls muted playsinline src="'+src+'"></video>':'<img alt="Slide preview" src="'+src+'">';return;}
 if(poster){const src=URL.createObjectURL(poster);host.innerHTML='<img alt="Slide poster preview" src="'+src+'">';return;}
}
function resetForm(){
 editingId=null;$('slideForm').reset();$('slideMedia').accept='image/jpeg,image/png,image/webp,image/avif';hideUploadProgress();$('slideKicker').value='ZUNE MARKETPLACE';$('slideButtonSw').value='Gundua sasa';$('slideButtonEn').value='Explore now';$('slideButtonAction').value='products';$('slideDuration').value=5;$('slideOrder').value=rows.length;$('slideStatus').value='draft';$('slideDuration').disabled=false;$('slideDuration').min=3;$('slideDuration').max=60;$('slidesFormTitle').textContent='Tengeneza Slide mpya';$('slideSave').textContent='Hifadhi Slide';$('slidePreview').innerHTML='<span>Preview ya Slide itaonekana hapa</span>';$('slideFormMessage').textContent='';
}
function showUploadProgress(label,percent,status){
 const panel=$('slideUploadProgress');if(!panel)return;panel.hidden=false;$('slideUploadLabel').textContent=label;$('slideUploadPercent').textContent=Math.round(percent)+'%';$('slideUploadBar').style.width=Math.max(0,Math.min(100,percent))+'%';$('slideUploadStatus').textContent=status||'Inapakia…';
}
function hideUploadProgress(){const panel=$('slideUploadProgress');if(panel)panel.hidden=true;}
async function uploadFile(file,type,label){
 if(!file)return null;
 const video=type==='video',limit=video?100*1024*1024:12*1024*1024;
 if(file.size>limit)throw new Error(video?'Video imezidi 100 MB.':'Picha imezidi 12 MB.');
 const allowed=video?['video/mp4','video/webm','video/quicktime']:['image/jpeg','image/png','image/webp','image/avif'];
 if(!allowed.includes(file.type))throw new Error('Aina ya faili haiendani na aina ya Slide.');
 const client=db(),{data,error:sessionError}=await client.auth.getSession();if(sessionError)throw sessionError;
 const token=data?.session?.access_token;if(!token)throw new Error('Session ya Admin imeisha. Ingia tena kisha ujaribu.');
 const ext=(file.name.split('.').pop()||(video?'mp4':'jpg')).toLowerCase().replace(/[^a-z0-9]/g,'');
 const path='slides/'+(window.ZUNE_CURRENT_USER?.id||'admin')+'/'+crypto.randomUUID()+'.'+ext;
 const endpoint=(client.storageUrl||String(client.supabaseUrl||'').replace(/\\/$/,'')+'/storage/v1')+'/object/'+BUCKET+'/'+path.split('/').map(encodeURIComponent).join('/');
 showUploadProgress(label||file.name,0,'Inaanza kupakia…');
 await new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest();xhr.open('POST',endpoint,true);xhr.setRequestHeader('apikey',client.supabaseKey);xhr.setRequestHeader('Authorization','Bearer '+token);xhr.setRequestHeader('Content-Type',file.type);xhr.setRequestHeader('Cache-Control','max-age=3600');xhr.setRequestHeader('x-upsert','false');
  xhr.upload.addEventListener('progress',event=>{if(event.lengthComputable){const pct=event.total?event.loaded/event.total*100:0;showUploadProgress(label||file.name,pct,'Inapakia '+file.name+'…');}});
  xhr.onload=()=>{if(xhr.status>=200&&xhr.status<300){showUploadProgress(label||file.name,100,'Upload imekamilika.');resolve();}else{let message='Upload imeshindikana ('+xhr.status+').';try{const body=JSON.parse(xhr.responseText);message=body.message||body.error||message;}catch{}reject(new Error(message));}};
  xhr.onerror=()=>reject(new Error('Mtandao umekatika wakati wa kupakia faili.'));
  xhr.onabort=()=>reject(new Error('Upload imekatishwa.'));
  xhr.send(file);
 });
 return {path,url:mediaUrl(path)};
}
async function save(e){
 e.preventDefault();if(busy)return;busy=true;const button=$('slideSave'),msg=$('slideFormMessage');button.disabled=true;msg.textContent='Inahifadhi...';
 try{
  if(window.ZUNE_AUTH_READY)await window.ZUNE_AUTH_READY;
  const client=db();if(!client)throw new Error('Supabase haijaunganishwa.');
  const payload=formValues(),file=$('slideMedia').files?.[0],posterFile=$('slidePoster').files?.[0];
  const existing=rows.find(x=>x.id===editingId);
  if(file){const uploaded=await uploadFile(file,payload.media_type,'Inapakia '+(payload.media_type==='video'?'video':'picha'));payload.media_path=uploaded.path;}
  else if(existing){if(existing.media_type!==payload.media_type)throw new Error('Pakia faili mpya unapobadilisha aina ya Slide kutoka picha kwenda video au kinyume chake.');payload.media_path=existing.media_path;}
  else if(!existing)throw new Error('Chagua picha au video ya Slide.');
  if(posterFile){const poster=await uploadFile(posterFile,'image','Inapakia poster ya video');payload.poster_path=poster.path;}
  else if(existing)payload.poster_path=existing.poster_path||null;
  payload.change_reason=existing?'Admin edited homepage slide':'Admin created homepage slide';
  const result=existing?await client.from('zune_home_slides').update(payload).eq('id',editingId).select('id').single():await client.from('zune_home_slides').insert({...payload,created_by:window.ZUNE_CURRENT_USER?.id||null}).select('id').single();
  if(result.error)throw result.error;
  await window.ZUNE_CORE?.audit?.(existing?'home_slide_updated':'home_slide_created','zune_home_slides',result.data.id,existing?'Admin edited slide':'Admin created slide',{status:payload.status,media_type:payload.media_type});
  toast(existing?'Slide imesasishwa.':'Slide imehifadhiwa.','success');hideUploadProgress();resetForm();await load();
 }catch(error){console.error('Slides save:',error);msg.textContent=error.message||'Imeshindikana kuhifadhi Slide.';if($('slideUploadProgress')&&!$('slideUploadProgress').hidden)$('slideUploadStatus').textContent='Imeshindikana: '+msg.textContent;toast(msg.textContent,'error');}
 finally{busy=false;button.disabled=false;}
}
function edit(id){
 const r=rows.find(x=>x.id===id);if(!r)return;editingId=id;
 $('slideTitle').value=r.title_sw||'';$('slideKicker').value=r.kicker_sw||r.kicker_en||'ZUNE';$('slideSubtitleSw').value=r.title_sw||'';$('slideSubtitleEn').value=r.title_en||'';$('slideDescriptionSw').value=r.description_sw||'';$('slideDescriptionEn').value=r.description_en||'';$('slideButtonSw').value=r.cta_primary_label_sw||'';$('slideButtonEn').value=r.cta_primary_label_en||'';$('slideButtonAction').value=({'marketplace':'products','seller':'seller_dashboard','delivery':'delivery_portal'}[r.cta_primary_action]||r.cta_primary_action||'products');$('slideMediaType').value=r.media_type||'image';$('slideMedia').accept=r.media_type==='video'?'video/mp4,video/webm,video/quicktime':'image/jpeg,image/png,image/webp,image/avif';$('slideDuration').value=r.duration_seconds||5;$('slideDuration').min=3;$('slideDuration').max=60;$('slideDuration').disabled=false;$('slideOrder').value=r.sort_order||0;$('slideStarts').value=toLocal(r.starts_at);$('slideEnds').value=toLocal(r.ends_at);$('slideStatus').value=r.status||'draft';$('slideMedia').value='';$('slidePoster').value='';$('slidesFormTitle').textContent='Hariri: '+r.title_sw;$('slideSave').textContent='Hifadhi Mabadiliko';
 $('slidePreview').innerHTML=r.media_type==='video'?'<video controls muted playsinline src="'+esc(mediaUrl(r.media_path))+'" poster="'+esc(mediaUrl(r.poster_path))+'"></video>':'<img alt="Slide preview" src="'+esc(mediaUrl(r.media_path))+'">';
 $('slideForm').scrollIntoView({behavior:'smooth',block:'start'});
}
async function setStatus(id,status){
 const row=rows.find(x=>x.id===id);if(!row)return;
 const reason=prompt('Sababu ya kubadilisha hali ya Slide:');if(!reason||reason.trim().length<5){toast('Sababu ya angalau herufi 5 inahitajika.','warning');return;}
 const {error}=await db().from('zune_home_slides').update({status,change_reason:reason.trim()}).eq('id',id);if(error)throw error;
 await window.ZUNE_CORE?.audit?.('home_slide_'+status,'zune_home_slides',id,reason.trim(),{previous_status:row.status,new_status:status});
 await load();toast('Hali ya Slide imesasishwa.','success');
}
async function remove(id){
 const row=rows.find(x=>x.id===id);if(!row)return;
 if(!confirm('Archive Slide "'+(row.title_sw||row.title_en||row.id)+'"? Haitafutwa kabisa.'))return;
 await setStatus(id,'archived');
}
async function reorder(id,delta){
 const sorted=[...rows].sort((a,b)=>(a.sort_order||0)-(b.sort_order||0));
 const i=sorted.findIndex(x=>x.id===id),j=i+delta;if(i<0||j<0||j>=sorted.length)return;
 const [item]=sorted.splice(i,1);sorted.splice(j,0,item);
 const updates=await Promise.all(sorted.map((row,index)=>db().from('zune_home_slides').update({sort_order:(index+1)*10}).eq('id',row.id)));
 const err=updates.find(x=>x.error);if(err)throw err.error;await load();
}
function renderList(){
 const host=$('slidesList');if(!host)return;const q=$('slidesSearch').value.trim().toLowerCase();
 const list=rows.filter(r=>[r.title_sw,r.kicker_sw,r.title_sw,r.title_en,r.status].join(' ').toLowerCase().includes(q)).sort((a,b)=>(a.sort_order||0)-(b.sort_order||0));
 if(!list.length){host.innerHTML='<div class="empty-state">Hakuna Slide zilizopatikana.</div>';return;}
 host.innerHTML=list.map((r,i)=>'<article class="slide-row"><div class="slide-thumb">'+(r.media_type==='video'?'<video muted playsinline preload="metadata" src="'+esc(mediaUrl(r.media_path))+'"></video>':'<img loading="lazy" src="'+esc(mediaUrl(r.media_path))+'" alt="">')+'</div><div class="slide-row-copy"><strong>'+esc(r.title_sw)+'</strong><span>'+esc(r.title_sw)+' / '+esc(r.title_en)+'</span><small>'+esc(statusLabel(r.status))+' · '+esc(fmt(r.starts_at))+' · '+esc(r.duration_seconds)+'s</small></div><div class="slide-row-actions"><button class="secondary-btn" data-slide-edit="'+esc(r.id)+'">Hariri</button><button class="secondary-btn" data-slide-up="'+esc(r.id)+'" aria-label="Panda juu">↑</button><button class="secondary-btn" data-slide-down="'+esc(r.id)+'" aria-label="Shusha chini">↓</button>'+(r.status==='published'?'<button class="warning-btn" data-slide-status="paused" data-id="'+esc(r.id)+'">Sitisha</button>':'<button class="primary-btn" data-slide-status="published" data-id="'+esc(r.id)+'">Chapisha</button>')+'<button class="danger-btn" data-slide-archive="'+esc(r.id)+'">Archive</button></div></article>').join('');
 host.querySelectorAll('[data-slide-edit]').forEach(b=>b.onclick=()=>edit(b.dataset.slideEdit));
 host.querySelectorAll('[data-slide-up]').forEach(b=>b.onclick=()=>reorder(b.dataset.slideUp,-1).catch(e=>toast(e.message,'error')));
 host.querySelectorAll('[data-slide-down]').forEach(b=>b.onclick=()=>reorder(b.dataset.slideDown,1).catch(e=>toast(e.message,'error')));
 host.querySelectorAll('[data-slide-status]').forEach(b=>b.onclick=()=>setStatus(b.dataset.id,b.dataset.slideStatus).catch(e=>toast(e.message,'error')));
 host.querySelectorAll('[data-slide-archive]').forEach(b=>b.onclick=()=>remove(b.dataset.slideArchive).catch(e=>toast(e.message,'error')));
}
async function load(){
 const host=$('slidesList');if(host)host.innerHTML='<div class="empty-state">Inapakia Slides...</div>';
 if(window.ZUNE_AUTH_READY)await window.ZUNE_AUTH_READY;
 let data=[],error=null,offset=0;const batchSize=500;
 do{const page=await db().from('zune_home_slides').select('*').order('sort_order',{ascending:true}).order('created_at',{ascending:false}).range(offset,offset+batchSize-1);if(page.error){error=page.error;break;}const chunk=page.data||[];data.push(...chunk);offset+=chunk.length;if(chunk.length<batchSize)break;}while(true);
 if(error){if(host)host.innerHTML='<div class="notice-box">Imeshindikana kusoma Slides: '+esc(error.message)+'. Hakikisha migration ya Slides imeidhinishwa na kutumika Supabase.</div>';['slidesTotal','slidesPublished','slidesDrafts','slidesVideos'].forEach(id=>$(id).textContent='—');return;}
 rows=data||[];$('slidesTotal').textContent=rows.length;$('slidesPublished').textContent=rows.filter(x=>x.status==='published').length;$('slidesDrafts').textContent=rows.filter(x=>x.status==='draft').length;$('slidesVideos').textContent=rows.filter(x=>x.media_type==='video').length;renderList();
}
document.addEventListener('zune:page-changed',e=>{if(e.detail?.page==='slides'){if(!mounted)mount();load().catch(e=>toast(e.message,'error'));}});
document.addEventListener('DOMContentLoaded',()=>{if(document.querySelector('[data-section="slides"]')){mount();if(location.hash==='#slides')load().catch(e=>toast(e.message,'error'));}});
window.ZUNE_SLIDES_ADMIN={refresh:load};
})();