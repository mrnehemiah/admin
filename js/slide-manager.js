(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const db = () => window.ZUNE_CORE?.db?.() || window.zuneSupabase;
  const state = { rows: [], editing: null, busy: false, previewUrl: '', posterPreviewUrl: '' };
  const bucket = 'zune-home-slides';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = (message,type='info') => window.ZUNE_LAYOUT?.toast?.(message,type);
  const actionLabels = {marketplace:'Marketplace',categories:'Categories',stores:'Featured Stores',seller:'Seller Dashboard',delivery:'Delivery',account:'Account',search:'Search',url:'External link'};
  const isExternal = path => /^https:\/\//i.test(String(path||''));
  const mediaUrl = path => !path ? '' : isExternal(path) ? path : db().storage.from(bucket).getPublicUrl(path).data.publicUrl;
  const setStatus = (message,ok=false) => { const el=$('slideManagerStatus'); if(el){el.textContent=message;el.className='badge-pill '+(ok?'success':'warning');} };
  async function ensureAdmin(){
    if(window.ZUNE_AUTH_READY) await window.ZUNE_AUTH_READY;
    const user=window.ZUNE_CURRENT_USER;
    if(!user?.id) throw new Error('Session ya Admin Mkuu haijathibitishwa.');
    const {data,error}=await db().from('profiles').select('role,account_status,removed_at').eq('id',user.id).maybeSingle();
    if(error) throw error;
    if(String(data?.role||'').toLowerCase()!=='admin'||String(data?.account_status||'active')!=='active'||data?.removed_at) throw new Error('Admin Mkuu pekee ndiye anayeruhusiwa kusimamia homepage slides.');
    return user.id;
  }
  const statusLabel = row => row.status==='published' && new Date(row.starts_at)>new Date() ? 'Scheduled' : row.status;
  function render(){
    const type=$('slideTypeFilter')?.value||'all', status=$('slideStatusFilter')?.value||'all';
    const now=Date.now();
    const published=state.rows.filter(r=>r.status==='published'&&new Date(r.starts_at).getTime()<=now&&(!r.ends_at||new Date(r.ends_at).getTime()>now)).length;
    $('slideTotalCount').textContent=state.rows.length;
    $('slidePublishedCount').textContent=published;
    $('slideVideoCount').textContent=state.rows.filter(r=>r.media_type==='video').length;
    $('slideDraftCount').textContent=state.rows.filter(r=>r.status==='draft'||(r.status==='published'&&new Date(r.starts_at).getTime()>now)).length;
    const rows=state.rows.filter(r=>(type==='all'||r.media_type===type)&&(status==='all'||(status==='scheduled'?statusLabel(r)==='Scheduled':r.status===status)));
    $('homeSlideGrid').innerHTML=rows.length?rows.map(row=>{
      const url=mediaUrl(row.poster_path||row.media_path);
      const preview=row.media_type==='video'
        ? '<div class="home-slide-thumb"><video muted playsinline controls preload="metadata" poster="'+esc(url)+'" src="'+esc(mediaUrl(row.media_path))+'"></video><span class="slide-media-chip">▶ VIDEO</span></div>'
        : '<div class="home-slide-thumb"><img src="'+esc(url)+'" alt="'+esc(row.alt_text||row.title_en)+'" loading="lazy"><span class="slide-media-chip">IMAGE</span></div>';
      const stateLabel=statusLabel(row);
      const badge=stateLabel==='published'?'success':stateLabel==='archived'?'danger':'warning';
      return '<article class="home-slide-card" data-slide-card="'+esc(row.id)+'">'+preview+
        '<div class="home-slide-card-body"><div class="home-slide-card-heading"><div><small>#'+Number(row.sort_order)+'</small><h3>'+esc(row.title_sw)+'</h3><p>'+esc(row.title_en)+'</p></div><span class="badge-pill '+badge+'">'+esc(stateLabel)+'</span></div>'+
        '<div class="home-slide-card-meta"><span>'+esc(row.media_type.toUpperCase())+'</span><span>⏱ '+Number(row.duration_seconds||5)+'s</span><span>CTA: '+esc(actionLabels[row.cta_primary_action]||row.cta_primary_action)+'</span></div>'+
        '<div class="home-slide-card-actions"><button class="secondary-btn" data-slide-edit="'+esc(row.id)+'" type="button">Hariri</button><button class="secondary-btn" data-slide-duplicate="'+esc(row.id)+'" type="button">Duplicate</button><button class="warning-btn" data-slide-toggle="'+esc(row.id)+'" type="button">'+(row.status==='published'?'Ficha':'Publish')+'</button><div class="slide-order-actions"><button class="secondary-btn" data-slide-up="'+esc(row.id)+'" type="button" aria-label="Move up">↑</button><button class="secondary-btn" data-slide-down="'+esc(row.id)+'" type="button" aria-label="Move down">↓</button></div><button class="danger-btn" data-slide-delete="'+esc(row.id)+'" type="button">Delete</button></div></div></article>';
    }).join(''):'<div class="panel empty-state">Hakuna slide kwenye kichujio hiki.</div>';
  }
  async function load(){
    if(state.busy)return;
    state.busy=true;setStatus('Inapakia slide registry…');
    try{
      await ensureAdmin();
      const {data,error}=await db().from('zune_home_slides').select('*').order('sort_order',{ascending:true}).order('created_at',{ascending:true});
      if(error)throw error;
      state.rows=data||[];render();setStatus('Admin amethibitishwa · '+state.rows.length+' slides zimeunganishwa',true);
    }catch(error){
      setStatus('Ufikiaji umefungwa: '+(error.message||'Imeshindikana'));
      $('homeSlideGrid').innerHTML='<div class="panel empty-state">Imeshindikana kupakia slides: '+esc(error.message)+'</div>';
    }finally{state.busy=false;}
  }
  function localDateValue(value){
    if(!value)return '';
    const d=new Date(value);if(Number.isNaN(d.getTime()))return '';
    const pad=n=>String(n).padStart(2,'0');
    return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes());
  }
  function clearPreviewUrls(){
    if(state.previewUrl.startsWith('blob:'))URL.revokeObjectURL(state.previewUrl);
    if(state.posterPreviewUrl.startsWith('blob:'))URL.revokeObjectURL(state.posterPreviewUrl);
    state.previewUrl='';state.posterPreviewUrl='';
  }
  function updatePreview(){
    const type=$('homeSlideMediaType').value;
    const media=$('homeSlideMediaFile').files?.[0];
    const poster=$('homeSlidePosterFile').files?.[0];
    if(media){if(state.previewUrl.startsWith('blob:'))URL.revokeObjectURL(state.previewUrl);state.previewUrl=URL.createObjectURL(media);}
    if(poster){if(state.posterPreviewUrl.startsWith('blob:'))URL.revokeObjectURL(state.posterPreviewUrl);state.posterPreviewUrl=URL.createObjectURL(poster);}
    const row=state.editing;
    const url=state.previewUrl||(row?mediaUrl(row.media_path):'');
    const posterUrl=state.posterPreviewUrl||(row?.poster_path?mediaUrl(row.poster_path):'');
    const title=$('homeSlideTitleSw').value||'Kichwa cha slide';
    const description=$('homeSlideDescriptionSw').value||'Maelezo ya slide yataonekana hapa.';
    const cta=$('homeSlideCtaSw').value||'Endelea';
    const overlay=(Number($('homeSlideOverlay').value)||48)/100;
    const mediaHtml=type==='video'?(url?'<video muted autoplay loop playsinline controls poster="'+esc(posterUrl)+'"><source src="'+esc(url)+'"></video>':'<span>Chagua video kuonyesha preview</span>'):(url?'<img src="'+esc(url)+'" alt="">':'<span>Chagua picha kuonyesha preview</span>');
    $('homeSlidePreviewCanvas').innerHTML=mediaHtml+'<div class="home-slide-preview-overlay" style="background:linear-gradient(90deg,rgba(3,22,16,'+overlay+'),rgba(3,22,16,'+(overlay*.6)+'),rgba(3,22,16,.08))"></div><div class="home-slide-preview-copy"><small>'+esc($('homeSlideKickerSw').value||'ZUNE')+'</small><strong>'+esc(title)+'</strong><p>'+esc(description)+'</p><span>'+esc(cta)+' →</span></div>';
    $('homeSlideOverlayValue').textContent=Math.round(overlay*100)+'%';
  }
  function openEditor(row=null){
    clearPreviewUrls();state.editing=row;
    $('homeSlideForm').reset();
    $('homeSlideId').value=row?.id||'';
    $('homeSlideEditorTitle').textContent=row?'Hariri slide':'Tengeneza slide mpya';
    $('homeSlideMediaType').value=row?.media_type||'image';
    $('homeSlideStatus').value=row?.status||'draft';
    $('homeSlideKickerSw').value=row?.kicker_sw||'ZUNE';
    $('homeSlideKickerEn').value=row?.kicker_en||'ZUNE';
    $('homeSlideTitleSw').value=row?.title_sw||'';
    $('homeSlideTitleEn').value=row?.title_en||'';
    $('homeSlideDescriptionSw').value=row?.description_sw||'';
    $('homeSlideDescriptionEn').value=row?.description_en||'';
    $('homeSlideAlt').value=row?.alt_text||'';
    $('homeSlidePosition').value=row?.text_position||'left';
    $('homeSlideOverlay').value=Math.round(Number(row?.overlay_opacity??.48)*100);
    $('homeSlideDuration').value=row?.duration_seconds||5;
    $('homeSlideStartsAt').value=localDateValue(row?.starts_at||new Date().toISOString());
    $('homeSlideEndsAt').value=localDateValue(row?.ends_at);
    $('homeSlideOrder').value=row?.sort_order||state.rows.length+1;
    $('homeSlideCtaSw').value=row?.cta_primary_label_sw||'';
    $('homeSlideCtaEn').value=row?.cta_primary_label_en||'';
    $('homeSlideAction').value=row?.cta_primary_action||'marketplace';
    $('homeSlideActionUrl').value=row?.cta_primary_url||'';
    $('homeSlideCta2Sw').value=row?.cta_secondary_label_sw||'';
    $('homeSlideCta2En').value=row?.cta_secondary_label_en||'';
    $('homeSlideAction2').value=row?.cta_secondary_action||'';
    $('homeSlideAction2Url').value=row?.cta_secondary_url||'';
    $('homeSlideReason').value='';
    $('homeSlideMediaHelp').textContent=row?'Media iliyopo itaendelea kutumika ikiwa hutachagua faili jipya.':'Picha hadi 10MB; video hadi 50MB.';
    $('homeSlideEditorModal').classList.add('show');$('homeSlideEditorModal').setAttribute('aria-hidden','false');updatePreview();
  }
  function closeEditor(){clearPreviewUrls();$('homeSlideEditorModal').classList.remove('show');$('homeSlideEditorModal').setAttribute('aria-hidden','true');}
  function extension(file){
    const parts=(file.name||'').split('.');return (parts.pop()||'bin').toLowerCase().replace(/[^a-z0-9]/g,'');
  }
  async function uploadMedia(file,userId,slideId,prefix){
    if(!file)return null;
    const imageTypes=['image/jpeg','image/png','image/webp','image/avif'];
    const videoTypes=['video/mp4','video/webm','video/quicktime'];
    if(prefix==='media'&&$('homeSlideMediaType').value==='image'&&!imageTypes.includes(file.type))throw new Error('Chagua picha ya JPG, PNG, WEBP au AVIF.');
    if(prefix==='media'&&$('homeSlideMediaType').value==='video'&&!videoTypes.includes(file.type))throw new Error('Chagua video ya MP4, WEBM au MOV.');
    if(prefix==='poster'&&!imageTypes.includes(file.type))throw new Error('Poster lazima iwe picha ya JPG, PNG, WEBP au AVIF.');
    const limit=prefix==='media'&&$('homeSlideMediaType').value==='video'?50*1024*1024:10*1024*1024;
    if(file.size>limit)throw new Error(prefix==='media'&&$('homeSlideMediaType').value==='video'?'Video imezidi 50MB.':'Picha imezidi 10MB.');
    const path='slides/'+userId+'/'+slideId+'/'+prefix+'-'+Date.now()+'.'+extension(file);
    const {error}=await db().storage.from(bucket).upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type});
    if(error)throw error;
    return path;
  }
  async function audit(action,id,reason,details){
    if(!window.ZUNE_CORE?.audit)throw new Error('Audit service haipatikani; mabadiliko hayaruhusiwi bila audit.');
    const result=await window.ZUNE_CORE.audit(action,'homepage_slide',id,reason,details);
    if(!result?.ok)throw new Error('Mabadiliko yamehifadhiwa lakini audit haikuthibitishwa. Kagua Admin Audit Center.');
  }
  async function save(event){
    event.preventDefault();const button=$('saveHomeSlideBtn');if(button.disabled)return;
    button.disabled=true;button.textContent='Inahifadhi…';
    let uploaded=[],savedToDb=false;
    try{
      const userId=await ensureAdmin(),old=state.editing;
      const id=old?.id||crypto.randomUUID(),type=$('homeSlideMediaType').value;
      const reason=$('homeSlideReason').value.trim();
      if(reason.length<5)throw new Error('Sababu lazima iwe na angalau herufi 5.');
      const primaryAction=$('homeSlideAction').value,primaryUrl=$('homeSlideActionUrl').value.trim();
      const secondaryLabelSw=$('homeSlideCta2Sw').value.trim(),secondaryLabelEn=$('homeSlideCta2En').value.trim();
      const secondaryAction=$('homeSlideAction2').value||null,secondaryUrl=$('homeSlideAction2Url').value.trim();
      if(primaryAction==='url'&&!/^https:\/\//i.test(primaryUrl))throw new Error('CTA ya nje lazima ianze na https://.');
      if(secondaryLabelSw||secondaryLabelEn){if(!secondaryLabelSw||!secondaryLabelEn||!secondaryAction)throw new Error('Jaza majina yote mawili na destination ya CTA ya pili.');if(secondaryAction==='url'&&!/^https:\/\//i.test(secondaryUrl))throw new Error('CTA ya pili lazima itumie HTTPS.');}
      if(type==='video'&&!$('homeSlidePosterFile').files?.[0]&&!old?.poster_path)throw new Error('Video slide inahitaji poster image ili ionekane vizuri kabla video haijaanza.');
      let mediaPath=old?.media_path||null,posterPath=old?.poster_path||null;
      const mediaFile=$('homeSlideMediaFile').files?.[0],posterFile=$('homeSlidePosterFile').files?.[0];
      if(old&&old.media_type!==type&&!mediaFile)throw new Error('Umebadili aina ya media. Pakia faili jipya la aina uliyochagua.');
      if(mediaFile){const path=await uploadMedia(mediaFile,userId,id,'media');uploaded.push(path);mediaPath=path;}
      if(posterFile){const path=await uploadMedia(posterFile,userId,id,'poster');uploaded.push(path);posterPath=path;}
      if(!mediaPath)throw new Error('Pakia picha au video ya slide.');
      if(type==='image')posterPath=null;
      const starts=$('homeSlideStartsAt').value?new Date($('homeSlideStartsAt').value).toISOString():new Date().toISOString();
      const ends=$('homeSlideEndsAt').value?new Date($('homeSlideEndsAt').value).toISOString():null;
      if(ends&&new Date(ends)<=new Date(starts))throw new Error('Muda wa mwisho lazima uwe baada ya muda wa kuanza.');
      const payload={
        id,media_type:type,media_path:mediaPath,poster_path:posterPath,alt_text:$('homeSlideAlt').value.trim(),
        kicker_sw:$('homeSlideKickerSw').value.trim()||'ZUNE',kicker_en:$('homeSlideKickerEn').value.trim()||'ZUNE',
        title_sw:$('homeSlideTitleSw').value.trim(),title_en:$('homeSlideTitleEn').value.trim(),
        description_sw:$('homeSlideDescriptionSw').value.trim(),description_en:$('homeSlideDescriptionEn').value.trim(),
        cta_primary_label_sw:$('homeSlideCtaSw').value.trim(),cta_primary_label_en:$('homeSlideCtaEn').value.trim(),
        cta_primary_action:primaryAction,cta_primary_url:primaryAction==='url'?primaryUrl:null,
        cta_secondary_label_sw:secondaryLabelSw||null,cta_secondary_label_en:secondaryLabelEn||null,
        cta_secondary_action:secondaryLabelSw?secondaryAction:null,cta_secondary_url:secondaryLabelSw&&secondaryAction==='url'?secondaryUrl:null,
        overlay_opacity:(Number($('homeSlideOverlay').value)||0)/100,text_position:$('homeSlidePosition').value,
        duration_seconds:Math.max(5,Math.min(12,Number($('homeSlideDuration').value)||5)),
        sort_order:Math.max(1,Number($('homeSlideOrder').value)||1),status:$('homeSlideStatus').value,
        starts_at:starts,ends_at:ends,change_reason:reason,updated_by:userId
      };
      const query=old?db().from('zune_home_slides').update(payload).eq('id',id):db().from('zune_home_slides').insert(payload);
      const {data,error}=await query.select('id,title_sw,title_en,status,media_type').single();
      if(error)throw error;
      savedToDb=true;
      await audit(old?'homepage_slide_updated':'homepage_slide_created',id,reason,{title_sw:data.title_sw,title_en:data.title_en,status:data.status,media_type:data.media_type});
      const oldPaths=[old?.media_path,old?.poster_path].filter(Boolean);
      const replaced=oldPaths.filter(p=>!isExternal(p)&&p!==mediaPath&&p!==posterPath);
      if(replaced.length)await db().storage.from(bucket).remove(replaced);
      toast('Slide imehifadhiwa na audit imeandikwa.','success');closeEditor();await load();
    }catch(error){
      if(uploaded.length&&!savedToDb)await db().storage.from(bucket).remove(uploaded);
      console.error('ZUNE slide save:',error);toast(error.message||'Imeshindikana kuhifadhi slide.','error');
    }finally{button.disabled=false;button.textContent='Hifadhi slide';}
  }
  async function toggleStatus(id){
    try{
      const row=state.rows.find(r=>r.id===id);if(!row)return;
      const next=row.status==='published'?'draft':'published';
      if(next==='published'&&state.rows.filter(r=>r.status==='published'&&r.id!==id).length>=20)throw new Error('Slides 20 tayari zimechapishwa. Ficha moja kwanza.');
      const reason=window.prompt('Sababu ya '+(next==='published'?'kuchapisha':'kuficha')+' slide (angalau herufi 5):');if(reason===null)return;if(reason.trim().length<5)throw new Error('Sababu lazima iwe na angalau herufi 5.');
      await ensureAdmin();
      const {error}=await db().from('zune_home_slides').update({status:next,change_reason:reason.trim()}).eq('id',id);if(error)throw error;
      await audit(next==='published'?'homepage_slide_published':'homepage_slide_hidden',id,reason.trim(),{title:row.title_sw,previous_status:row.status,new_status:next});
      toast(next==='published'?'Slide imechapishwa.':'Slide imefichwa.','success');await load();
    }catch(error){toast(error.message||'Imeshindikana kubadilisha hali.','error');}
  }
  async function removeSlide(id){
    const row=state.rows.find(r=>r.id===id);if(!row)return;
    const reason=window.prompt('Sababu ya kufuta slide hii (angalau herufi 5):');if(reason===null)return;if(reason.trim().length<5)return toast('Sababu lazima iwe na angalau herufi 5.','warning');
    if(!window.confirm('Una uhakika unataka kufuta slide hii kabisa?'))return;
    try{
      await ensureAdmin();const {error}=await db().from('zune_home_slides').delete().eq('id',id);if(error)throw error;
      await audit('homepage_slide_deleted',id,reason.trim(),{title:row.title_sw,media_type:row.media_type});
      const paths=[row.media_path,row.poster_path].filter(p=>p&&!isExternal(p));
      for(const path of paths){const stillUsed=state.rows.some(r=>r.id!==id&&(r.media_path===path||r.poster_path===path));if(!stillUsed)await db().storage.from(bucket).remove([path]);}
      toast('Slide imefutwa.','success');await load();
    }catch(error){toast(error.message||'Imeshindikana kufuta slide.','error');}
  }
  async function duplicateSlide(id){
    const row=state.rows.find(r=>r.id===id);if(!row)return;
    try{
      const userId=await ensureAdmin();if(state.rows.length>=40)throw new Error('Umefikia kikomo cha slides 40. Futa au archive baadhi kwanza.');
      const copy={...row,id:crypto.randomUUID(),title_sw:row.title_sw+' (Copy)',title_en:row.title_en+' (Copy)',status:'draft',sort_order:state.rows.length+1,created_by:userId,updated_by:userId,change_reason:'Duplicate slide copied by Admin',created_at:new Date().toISOString(),updated_at:new Date().toISOString()};
      delete copy.published_at;
      const {error}=await db().from('zune_home_slides').insert(copy);if(error)throw error;
      await audit('homepage_slide_duplicated',copy.id,'Duplicate slide copied by Admin',{source_slide_id:id,title:copy.title_sw});
      toast('Copy imeundwa kama Draft.','success');await load();
    }catch(error){toast(error.message||'Imeshindikana ku-duplicate slide.','error');}
  }
  async function moveSlide(id,delta){
    try{
      await ensureAdmin();const rows=[...state.rows].sort((a,b)=>a.sort_order-b.sort_order);const i=rows.findIndex(r=>r.id===id),j=i+delta;if(i<0||j<0||j>=rows.length)return;
      const a=rows[i],b=rows[j];const {error:e1}=await db().from('zune_home_slides').update({sort_order:b.sort_order,change_reason:'Admin reordered homepage slides'}).eq('id',a.id);if(e1)throw e1;
      const {error:e2}=await db().from('zune_home_slides').update({sort_order:a.sort_order,change_reason:'Admin reordered homepage slides'}).eq('id',b.id);if(e2)throw e2;
      await audit('homepage_slides_reordered',id,'Admin reordered homepage slides',{moved_slide_id:id,swapped_with:b.id});await load();
    }catch(error){toast(error.message||'Imeshindikana kupanga slides.','error');}
  }
  document.addEventListener('DOMContentLoaded',()=>{
    $('newSlideBtn')?.addEventListener('click',()=>openEditor());
    $('refreshSlidesBtn')?.addEventListener('click',load);
    $('slideTypeFilter')?.addEventListener('change',render);$('slideStatusFilter')?.addEventListener('change',render);
    $('closeHomeSlideEditor')?.addEventListener('click',closeEditor);$('cancelHomeSlideEditor')?.addEventListener('click',closeEditor);
    $('homeSlideForm')?.addEventListener('submit',save);
    ['homeSlideMediaType','homeSlideMediaFile','homeSlidePosterFile','homeSlideTitleSw','homeSlideDescriptionSw','homeSlideCtaSw','homeSlideKickerSw','homeSlideOverlay'].forEach(id=>$(id)?.addEventListener('input',updatePreview));
    $('homeSlideMediaType')?.addEventListener('change',()=>{ $('homeSlideMediaFile').value=''; if(state.previewUrl.startsWith('blob:'))URL.revokeObjectURL(state.previewUrl); state.previewUrl=''; updatePreview(); });
    $('homeSlideMediaFile')?.addEventListener('change',updatePreview);$('homeSlidePosterFile')?.addEventListener('change',updatePreview);
    $('homeSlideGrid')?.addEventListener('click',event=>{
      const el=event.target.closest('button');if(!el)return;
      if(el.dataset.slideEdit)openEditor(state.rows.find(r=>r.id===el.dataset.slideEdit)||null);
      if(el.dataset.slideToggle)toggleStatus(el.dataset.slideToggle);
      if(el.dataset.slideDelete)removeSlide(el.dataset.slideDelete);
      if(el.dataset.slideDuplicate)duplicateSlide(el.dataset.slideDuplicate);
      if(el.dataset.slideUp)moveSlide(el.dataset.slideUp,-1);
      if(el.dataset.slideDown)moveSlide(el.dataset.slideDown,1);
    });
    $('homeSlideEditorModal')?.addEventListener('click',event=>{if(event.target===$('homeSlideEditorModal'))closeEditor();});
    load();
  });
  document.addEventListener('zune:page-changed',event=>{if(event.detail?.page==='slide-manager')load();});
  window.ZUNE_SLIDE_MANAGER={refresh:load};
})();