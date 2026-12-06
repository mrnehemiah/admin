(()=>{
const $=s=>document.querySelector(s),body=$('#deliveryOpsBody'),events=$('#deliveryOpsEvents');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>'TSh '+Number(v||0).toLocaleString('en-US');
const labels={pending:'Inasubiri',assigned:'Dereva amechaguliwa',ready_for_pickup:'Muuzaji amekabidhi',picked_up:'Dereva amepokea',in_transit:'Iko njiani',delivered:'Imefikishwa',completed:'Imekamilika',disputed:'Ina uchunguzi',cancelled:'Imeghairiwa'};
let rows=[],trackingRows=[],activeDrivers=[],applicationRows=[],directoryRows=[],documentRows=[];
const requiredDocs=['national_id','driver_photo','driving_license','vehicle_registration','vehicle_insurance'];
const driverDocLabels={national_id:'Kitambulisho NIDA',driver_photo:'Picha ya dereva',driving_license:'Leseni ya udereva',vehicle_registration:'Kadi ya usajili',vehicle_insurance:'Bima ya chombo',vehicle_photo:'Picha ya chombo',vehicle_authorization:'Ruhusa ya kutumia chombo'};
const date=v=>v?new Date(v).toLocaleString('sw-TZ'):'—';
async function loadDriverApplications(){
 const appsBody=$('#driverApplicationsBody');if(!appsBody)return;
 const db=window.ZUNE_CORE?.db?.();if(!db){appsBody.innerHTML='<tr><td colspan="7">Supabase haijaunganishwa.</td></tr>';return;}
 appsBody.innerHTML='<tr><td colspan="7">Inapakia maombi na nyaraka...</td></tr>';
 const {data:apps,error}=await db.from('delivery_driver_applications').select('id,user_id,application_source,status,submitted_at,reviewed_at,review_note').order('submitted_at',{ascending:false});
 if(error){appsBody.innerHTML='<tr><td colspan="7">'+esc(error.message)+'</td></tr>';return;}
 const ids=[...new Set((apps||[]).map(a=>a.user_id))];
 const [driverResult,docResult]=await Promise.all([
  ids.length?db.from('delivery_driver_profiles').select('user_id,full_name,phone_number,email,vehicle_type,vehicle_registration,license_number,status').in('user_id',ids):Promise.resolve({data:[],error:null}),
  ids.length?db.from('delivery_driver_documents').select('id,user_id,document_type,file_path,original_file_name,expiry_date,status,review_note,created_at').in('user_id',ids).order('created_at',{ascending:false}):Promise.resolve({data:[],error:null})
 ]);
 if(driverResult.error){appsBody.innerHTML='<tr><td colspan="7">'+esc(driverResult.error.message)+'</td></tr>';return;}
 const byId=new Map((driverResult.data||[]).map(d=>[d.user_id,d]));
 const docsByUser=new Map();
 (docResult.data||[]).forEach(doc=>{const list=docsByUser.get(doc.user_id)||[];list.push(doc);docsByUser.set(doc.user_id,list);});
 const signedEntries=await Promise.all((docResult.data||[]).filter(d=>d.file_path).map(async doc=>{
  try{
   const {data,error}=await db.storage.from('zune-driver-documents').createSignedUrl(doc.file_path,120);
   return [doc.id,error?null:data?.signedUrl||null];
  }catch{return [doc.id,null];}
 }));
 const signedUrls=new Map(signedEntries);
 const docLabels={national_id:'Kitambulisho',driver_photo:'Picha ya dereva',driving_license:'Leseni',vehicle_registration:'Kadi ya usajili',vehicle_insurance:'Bima',vehicle_photo:'Picha ya chombo',vehicle_authorization:'Ruhusa ya chombo'};
 applicationRows=(apps||[]).map(a=>({...a,driver:byId.get(a.user_id)||{},documents:docsByUser.get(a.user_id)||[]}));
 renderDriverApplications({docError:docResult.error,signedUrls,docLabels});
}
function renderDriverApplications(context={}){
 const appsBody=$('#driverApplicationsBody');if(!appsBody)return;
 const q=String($('#driverApplicationSearch')?.value||'').toLowerCase().trim(),filter=$('#driverApplicationFilter')?.value||'all';
 const list=applicationRows.filter(a=>(filter==='all'||a.status===filter)&&[a.driver.full_name,a.driver.phone_number,a.driver.email,a.user_id].some(v=>String(v||'').toLowerCase().includes(q)));
 const docLabels=context.docLabels||{national_id:'Kitambulisho',driver_photo:'Picha ya dereva',driving_license:'Leseni',vehicle_registration:'Kadi ya usajili',vehicle_insurance:'Bima',vehicle_photo:'Picha ya chombo',vehicle_authorization:'Ruhusa ya chombo'};
 const required=['national_id','driver_photo','vehicle_registration','vehicle_insurance'];
 appsBody.innerHTML=list.length?list.map(a=>{
  const d=a.driver||{},contact=[d.phone_number,d.email].filter(Boolean).map(esc).join('<br>');
  const vehicle=[d.vehicle_type,d.vehicle_registration,d.license_number].filter(Boolean).map(esc).join(' · ');
  const docs=a.documents||[],byType=new Map();docs.forEach(doc=>{if(!byType.has(doc.document_type))byType.set(doc.document_type,doc);});
  const mustHave=d.vehicle_type==='bicycle'?required:required.concat('driving_license');
  const docHtml=mustHave.map(type=>{
   const doc=byType.get(type);
   if(!doc)return '<span class="badge-pill warning">'+esc(docLabels[type]||type)+': haijawasilishwa</span>';
   const expiryRequired=['driving_license','vehicle_insurance'].includes(type),expired=expiryRequired&&(!doc.expiry_date||doc.expiry_date<new Date().toISOString().slice(0,10));
   const status=doc.status==='approved'&&!expired?'success':doc.status==='rejected'?'danger':'warning';
   const label=expired?'Tarehe imeisha / haipo':doc.status==='approved'?'Imeidhinishwa':doc.status==='rejected'?'Imekataliwa':doc.status==='needs_correction'?'Inahitaji marekebisho':doc.status||'Inasubiri';
   const url=context.signedUrls?.get(doc.id);
   return '<span class="driver-doc-item"><span class="badge-pill '+status+'">'+esc(docLabels[type]||type)+': '+esc(label)+'</span>'+(url?'<a class="secondary-btn" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">Fungua</a>':'<small class="muted">'+(doc.file_path?'Faili haijafunguka':'Faili halipo')+'</small>')+(doc.expiry_date?'<small>'+esc(doc.expiry_date)+'</small>':'')+'</span>';
  }).join('');
  const optional=docs.filter(doc=>!mustHave.includes(doc.document_type)).map(doc=>{
   const url=context.signedUrls?.get(doc.id);
   return '<span class="driver-doc-item"><span class="badge-pill">'+esc(docLabels[doc.document_type]||doc.document_type)+': '+esc(doc.status)+'</span>'+(url?'<a class="secondary-btn" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">Fungua</a>':'<small class="muted">Faili haijafunguka</small>')+'</span>';
  }).join('');
  const docsCell=(docResultError=>docResultError?'<span class="badge-pill danger">Imeshindwa kusoma nyaraka</span><small>'+esc(docResultError.message)+'</small>':'<div class="driver-doc-list">'+(docHtml||'')+optional+'</div>')(context.docError);
  const status=a.status==='approved'?'success':a.status==='rejected'?'danger':'warning';
  const action=a.status==='pending'?'<button class="primary-btn" type="button" data-driver-review="approved" data-application-id="'+esc(a.id)+'">Idhinisha</button><button class="danger-btn" type="button" data-driver-review="rejected" data-application-id="'+esc(a.id)+'">Kataa</button>':'<span class="badge-pill '+status+'">'+esc(a.status)+'</span>';
  return '<tr><td><strong>'+esc(d.full_name||'Dereva')+'</strong><small>'+esc(a.user_id)+'</small></td><td>'+(contact||'—')+'</td><td>'+(vehicle||'—')+'</td><td>'+docsCell+'</td><td>'+esc(a.application_source==='admin_invite'?'Mwaliko wa Admin':'Ombi binafsi')+'</td><td>'+esc(date(a.submitted_at))+'</td><td><div class="action-row">'+action+'</div>'+(a.review_note?'<small>'+esc(a.review_note)+'</small>':'')+'</td></tr>';
 }).join(''):'<tr><td colspan="7" class="empty-state">Hakuna maombi yanayolingana na kichujio.</td></tr>';
}
async function reviewDriverApplication(id,decision,button){
 const reason=window.prompt(decision==='approved'?'Sababu ya kuidhinisha dereva:':'Sababu ya kukataa ombi:');
 if(!reason||reason.trim().length<5){window.alert('Sababu lazima iwe na angalau herufi 5.');return;}
 if(!window.confirm(decision==='approved'?'Unathibitisha kumuidhinisha dereva? Mfumo utakagua nyaraka zote zinazotakiwa kulingana na aina ya chombo.':'Unathibitisha kukataa ombi hili?'))return;
 button.disabled=true;
 const db=window.ZUNE_CORE?.db?.();
 const {data,error}=await db.rpc('admin_review_delivery_driver_application',{p_application_id:id,p_decision:decision,p_reason:reason.trim()});
 button.disabled=false;
 if(error){window.alert(error.message);return;}
 if(!data?.ok){window.alert('Admin haikuthibitisha mabadiliko.');return;}
 window.alert(decision==='approved'?'Dereva ameidhinishwa. Role imebadilika kuwa Driver.':'Ombi limekataliwa; akaunti imebaki Buyer.');
 await Promise.all([loadDriverApplications(),loadDriverDirectory(),loadDriverDocuments()]);
}
async function createDriverInvitation(event){
 event.preventDefault();const form=$('#driverInviteForm'),button=$('#createDriverInviteBtn'),result=$('#driverInviteResult');
 const phone=$('#driverInvitePhone')?.value.trim()||null,email=$('#driverInviteEmail')?.value.trim()||null,reason=$('#driverInviteReason')?.value.trim()||'';
 if(!phone&&!email){window.alert('Weka namba ya simu au email.');return;}
 if(reason.length<5){window.alert('Sababu iwe na angalau herufi 5.');return;}
 button.disabled=true;button.textContent='Inatengeneza...';
 try{
  const db=window.ZUNE_CORE?.db?.();
  const {data,error}=await db.rpc('admin_create_delivery_driver_invitation',{p_phone:phone,p_email:email,p_expires_hours:Number($('#driverInviteExpiry').value),p_reason:reason});
  if(error)throw error;if(!data?.ok)throw new Error('Mwaliko haukutengenezwa.');
  result.hidden=false;result.innerHTML='<strong>Code ya mwaliko (itumike mara moja):</strong><div style="font-size:22px;font-weight:900;letter-spacing:3px;margin:8px 0">'+esc(data.invite_code)+'</div><div>Inaisha: '+esc(date(data.expires_at))+'</div><button type="button" class="secondary-btn" id="copyDriverInviteCode">Nakili code</button>';
  $('#copyDriverInviteCode')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(data.invite_code);window.alert('Code imenakiliwa.');}catch{window.prompt('Nakili code hii:',data.invite_code);}});
  form.reset();
 }catch(e){window.alert(e.message||e);}finally{button.disabled=false;button.textContent='Tengeneza mwaliko';}
}
async function loadDriverDirectory(){
 const db=window.ZUNE_CORE?.db?.(),body=$('#driverDirectoryBody');if(!db||!body)return;
 body.innerHTML='<tr><td colspan="7">Inapakia...</td></tr>';
 const {data,error}=await db.from('delivery_driver_profiles').select('user_id,full_name,phone_number,email,vehicle_type,vehicle_registration,license_number,status,created_at').order('created_at',{ascending:false});
 if(error){body.innerHTML='<tr><td colspan="7">'+esc(error.message)+'</td></tr>';return;}
 directoryRows=data||[];
 const {data:docRows,error:docError}=await db.from('delivery_driver_documents').select('user_id,document_type,status,expiry_date');
 if(docError)console.warn('Driver document summary:',docError.message);
 const today=new Date().toISOString().slice(0,10),docMap=new Map();(docRows||[]).forEach(x=>{const v=docMap.get(x.user_id)||{approved:new Set(),total:0};v.total++;const expiryValid=['driving_license','vehicle_insurance'].includes(x.document_type)?!!x.expiry_date&&x.expiry_date>=today:(!x.expiry_date||x.expiry_date>=today);if(x.status==='approved'&&requiredDocs.includes(x.document_type)&&expiryValid)v.approved.add(x.document_type);docMap.set(x.user_id,v);});
 directoryRows=directoryRows.map(d=>{const docsRequired=requiredDocs.filter(t=>!(t==='driving_license'&&d.vehicle_type==='bicycle')).length;return {...d,docsApproved:requiredDocs.filter(t=>!(t==='driving_license'&&d.vehicle_type==='bicycle')&&docMap.get(d.user_id)?.approved.has(t)).length,docsRequired,docsTotal:docMap.get(d.user_id)?.total||0};});
 $('#driverCountAll').textContent=directoryRows.length;$('#driverCountActive').textContent=directoryRows.filter(x=>x.status==='active').length;$('#driverCountEligible').textContent=directoryRows.filter(x=>x.status==='active'&&x.docsApproved===x.docsRequired&&(x.vehicle_type==='bicycle'||(x.vehicle_registration&&x.license_number))).length;$('#driverCountPending').textContent=directoryRows.filter(x=>x.status==='pending').length;$('#driverCountSuspended').textContent=directoryRows.filter(x=>x.status==='suspended').length;
 renderDriverDirectory();
}
function renderDriverDirectory(){
 const body=$('#driverDirectoryBody');if(!body)return;
 const q=String($('#driverDirectorySearch')?.value||'').toLowerCase(),filter=$('#driverDirectoryFilter')?.value||'all';
 const list=directoryRows.filter(d=>(filter==='all'||d.status===filter)&&[d.full_name,d.phone_number,d.email,d.user_id,d.vehicle_registration].some(v=>String(v||'').toLowerCase().includes(q)));
 body.innerHTML=list.length?list.map(d=>{
  const status=d.status==='active'?'success':d.status==='suspended'||d.status==='rejected'?'danger':'warning';
  const action=d.status==='active'?'<button class="danger-btn" data-driver-status="suspended" data-driver-id="'+esc(d.user_id)+'">Simamisha</button>':d.status==='suspended'?'<button class="primary-btn" data-driver-status="active" data-driver-id="'+esc(d.user_id)+'">Rejesha</button>':'—';
  const compliance=d.docsApproved===d.docsRequired?'<span class="badge-pill success">'+d.docsApproved+'/'+d.docsRequired+' zimeidhinishwa</span>':'<span class="badge-pill warning">'+d.docsApproved+'/'+d.docsRequired+' zimeidhinishwa</span>';
  return '<tr><td><button type="button" class="driver-profile-open" data-driver-open="'+esc(d.user_id)+'"><strong>'+esc(d.full_name||'Dereva')+'</strong><small>'+esc(d.user_id)+'</small><span>Fungua wasifu →</span></button></td><td>'+esc(d.phone_number||'—')+'<br><small>'+esc(d.email||'')+'</small></td><td>'+esc(d.vehicle_type)+'<br><small>'+esc(d.vehicle_registration||'Usajili: haujawekwa')+'</small>'+(d.vehicle_type!=='bicycle'&&(!d.vehicle_registration||!d.license_number)?'<small class="text-warning">Taarifa za chombo hazijakamilika</small>':'')+'</td><td>'+compliance+'</td><td><span class="badge-pill '+status+'">'+esc(d.status)+'</span></td><td>'+esc(d.created_at?new Date(d.created_at).toLocaleDateString('sw-TZ'):'—')+'</td><td><div class="action-row">'+action+'</div></td></tr>';
 }).join(''):'<tr><td colspan="7" class="empty-state">Hakuna dereva anayelingana na utafutaji.</td></tr>';
}
async function openDriverProfile(id){
 const driver=directoryRows.find(x=>x.user_id===id);if(!driver)return;
 const db=window.ZUNE_CORE?.db?.();if(!db)return;
 let modal=document.getElementById('driverProfileModal');
 if(!modal){
  modal=document.createElement('div');modal.id='driverProfileModal';modal.className='driver-profile-overlay';modal.hidden=true;
  modal.innerHTML='<section class="driver-profile-dialog" role="dialog" aria-modal="true" aria-labelledby="driverProfileTitle"><header class="driver-profile-head"><div><p class="eyebrow">ZUNE DRIVER MANAGEMENT</p><h2 id="driverProfileTitle">Wasifu wa Dereva</h2><p id="driverProfileSubtitle"></p></div><button type="button" class="icon-btn" data-driver-profile-close aria-label="Funga">×</button></header><div id="driverProfileContent" class="driver-profile-content"><p class="empty-state">Inapakia taarifa...</p></div></section>';
  document.body.appendChild(modal);
  if(!document.getElementById('driverProfileModalStyles')){
   const style=document.createElement('style');style.id='driverProfileModalStyles';style.textContent='.driver-profile-overlay{position:fixed;inset:0;z-index:1200;background:#000b;display:grid;place-items:center;padding:14px;backdrop-filter:blur(7px)}.driver-profile-overlay[hidden]{display:none}.driver-profile-dialog{width:min(900px,100%);max-height:92vh;overflow:auto;background:#102c24;border:1px solid var(--line);border-radius:20px;box-shadow:0 28px 90px #0009;color:var(--text)}.driver-profile-head{position:sticky;top:0;z-index:2;display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:20px;background:#102c24;border-bottom:1px solid var(--line)}.driver-profile-head h2{margin:0 0 5px;font:800 20px Manrope}.driver-profile-head p:last-child{margin:0;color:var(--muted);font-size:10px}.driver-profile-content{padding:18px;display:grid;gap:18px}.driver-profile-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.driver-profile-facts>div{min-width:0;padding:12px;border:1px solid var(--line);border-radius:11px;background:#ffffff05}.driver-profile-facts small{display:block;color:var(--muted);font-size:9px;margin-bottom:5px}.driver-profile-facts strong{display:block;font-size:11px;overflow-wrap:anywhere}.driver-profile-doc-heading{display:flex;justify-content:space-between;align-items:center;gap:12px}.driver-profile-doc-heading h3{margin:0 0 4px;font:800 14px Manrope}.driver-profile-doc-heading p{margin:0;color:var(--muted);font-size:10px}.driver-profile-doc-list{display:grid;gap:9px}.driver-profile-doc{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:13px;border:1px solid var(--line);border-radius:12px;background:#ffffff04}.driver-profile-doc-main{display:grid;gap:6px;min-width:0}.driver-profile-doc-main>strong{font-size:12px}.driver-profile-doc-main small{color:var(--muted);font-size:10px;overflow-wrap:anywhere}.driver-profile-open{display:grid;gap:3px;text-align:left;border:0;background:transparent;color:var(--text);padding:0;cursor:pointer}.driver-profile-open strong{font-size:11px}.driver-profile-open small,.driver-profile-open span{font-size:9px;color:var(--gold-2)}.driver-profile-open:hover strong{text-decoration:underline}@media(max-width:650px){.driver-profile-overlay{padding:6px;align-items:end}.driver-profile-dialog{max-height:94dvh;border-radius:17px}.driver-profile-head,.driver-profile-content{padding:14px}.driver-profile-facts{grid-template-columns:repeat(2,minmax(0,1fr))}.driver-profile-doc{align-items:flex-start;flex-direction:column}.driver-profile-doc .action-row{width:100%}.driver-profile-doc .action-row>*{flex:1;text-align:center}}';
   document.head.appendChild(style);
  }
  modal.addEventListener('click',e=>{if(e.target===modal||e.target.closest('[data-driver-profile-close]'))modal.hidden=true;});
  modal.addEventListener('click',e=>{const b=e.target.closest('[data-profile-doc-review]');if(b)reviewDriverDocument(b.dataset.docId,b.dataset.profileDocReview,b).then(()=>openDriverProfile(id)).catch(err=>window.alert(err.message));});
 }
 modal.hidden=false;document.getElementById('driverProfileTitle').textContent=driver.full_name||'Dereva';
 document.getElementById('driverProfileSubtitle').textContent='ZUNE ID: '+driver.user_id;
 const panel=document.getElementById('driverProfileContent');panel.innerHTML='<p class="empty-state">Inapakia taarifa za dereva na nyaraka...</p>';
 const {data:docs,error}=await db.from('delivery_driver_documents').select('id,user_id,document_type,file_path,original_file_name,expiry_date,status,review_note,created_at').eq('user_id',id).order('created_at',{ascending:false});
 if(error){panel.innerHTML='<p class="notice-box">'+esc(error.message)+'</p>';return;}
 const signed=await Promise.all((docs||[]).filter(x=>x.file_path).map(async d=>{try{const r=await db.storage.from('zune-driver-documents').createSignedUrl(d.file_path,120);return [d.id,r.error?null:r.data?.signedUrl||null];}catch{return [d.id,null];}}));
 const urls=new Map(signed),today=new Date().toISOString().slice(0,10);
 const docName=d=>driverDocLabels[d.document_type]||d.document_type||'Nyaraka';
 const docStatus=d=>{if(['driving_license','vehicle_insurance'].includes(d.document_type)&&(!d.expiry_date||d.expiry_date<today))return 'Imeisha muda / tarehe haipo';return ({approved:'Imeidhinishwa',rejected:'Imekataliwa',pending:'Inasubiri',submitted:'Imewasilishwa',needs_correction:'Inahitaji marekebisho'}[d.status]||d.status||'Haijulikani');};
 const statusClass=d=>d.status==='approved'&&(!['driving_license','vehicle_insurance'].includes(d.document_type)||(d.expiry_date&&d.expiry_date>=today))?'success':d.status==='rejected'?'danger':'warning';
 const docsHtml=(docs||[]).map(d=>{const url=urls.get(d.id),reviewable=['pending','submitted','needs_correction'].includes(d.status);return '<article class="driver-profile-doc"><div class="driver-profile-doc-main"><strong>'+esc(docName(d))+'</strong><span class="badge-pill '+statusClass(d)+'">'+esc(docStatus(d))+'</span><small>'+esc(d.original_file_name||'Faili haijawekewa jina')+' · Imetumwa: '+esc(date(d.created_at))+' · Expiry: '+esc(d.expiry_date||'—')+'</small>'+(d.review_note?'<small>Maelezo ya Admin: '+esc(d.review_note)+'</small>':'')+'</div><div class="action-row">'+(url?'<a class="secondary-btn" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">Fungua faili</a>':'<span class="muted">Faili haipatikani</span>')+(reviewable?'<button class="primary-btn" type="button" data-profile-doc-review="approved" data-doc-id="'+esc(d.id)+'">Idhinisha</button><button class="danger-btn" type="button" data-profile-doc-review="rejected" data-doc-id="'+esc(d.id)+'">Rudisha</button>':'')+'</div></article>';}).join('');
 panel.innerHTML='<div class="driver-profile-facts"><div><small>Simu</small><strong>'+esc(driver.phone_number||'—')+'</strong></div><div><small>Email</small><strong>'+esc(driver.email||'—')+'</strong></div><div><small>Aina ya chombo</small><strong>'+esc(driver.vehicle_type||'—')+'</strong></div><div><small>Namba ya usajili</small><strong>'+esc(driver.vehicle_registration||'—')+'</strong></div><div><small>Leseni</small><strong>'+esc(driver.license_number||'—')+'</strong></div><div><small>Hali ya akaunti</small><strong>'+esc(driver.status||'—')+'</strong></div></div><div class="driver-profile-doc-heading"><div><h3>Nyaraka za Dereva</h3><p>'+((docs||[]).length)+' nyaraka zimepatikana</p></div><span class="badge-pill '+((docs||[]).length?'success':'warning')+'">'+((docs||[]).length?'Taarifa zimepakiwa':'Hakuna nyaraka')+'</span></div><div class="driver-profile-doc-list">'+(docsHtml||'<p class="empty-state">Dereva huyu bado hajawasilisha nyaraka.</p>')+'</div>';
}
async function setDriverStatus(id,status,button){
 const reason=window.prompt(status==='suspended'?'Sababu ya kusimamisha dereva:':'Sababu ya kurejesha dereva:');
 if(!reason||reason.trim().length<5){window.alert('Sababu lazima iwe na angalau herufi 5.');return;}
 if(!window.confirm(status==='suspended'?'Unathibitisha kusimamisha dereva?':'Unathibitisha kurejesha dereva?'))return;
 button.disabled=true;
 const db=window.ZUNE_CORE?.db?.();
 const {data,error}=await db.rpc('admin_set_delivery_driver_status',{p_driver_id:id,p_status:status,p_reason:reason.trim()});
 button.disabled=false;if(error){window.alert(error.message);return;}
 if(!data?.ok){window.alert('Mabadiliko hayakuthibitishwa.');return;}
 await loadDriverDirectory();
}
async function loadVehicleChangeRequests(){
 const body=$('#vehicleChangeRequestsBody'),client=window.ZUNE_CORE?.db?.();if(!body||!client)return;
 body.innerHTML='<tr><td colspan="6">Inapakia maombi...</td></tr>';
 const {data,error}=await client.from('delivery_driver_vehicle_change_requests').select('id,user_id,current_vehicle_type,current_vehicle_registration,current_license_number,current_vehicle_ownership,requested_vehicle_type,requested_vehicle_registration,requested_license_number,requested_vehicle_ownership,reason,status,submitted_at,review_note').order('submitted_at',{ascending:false}).limit(250);
 if(error){body.innerHTML='<tr><td colspan="6">'+esc(error.message)+'</td></tr>';return;}
 const requests=data||[],ids=[...new Set(requests.map(x=>x.user_id))];
 const {data:drivers,error:driverError}=ids.length?await client.from('delivery_driver_profiles').select('user_id,full_name,phone_number').in('user_id',ids):{data:[],error:null};
 if(driverError){body.innerHTML='<tr><td colspan="6">'+esc(driverError.message)+'</td></tr>';return;}
 const byId=new Map((drivers||[]).map(x=>[x.user_id,x]));
 const vehicle=(type,reg,license,ownership)=>[type,reg,license,ownership].filter(Boolean).join(' · ')||'—';
 body.innerHTML=requests.length?requests.map(r=>{
  const d=byId.get(r.user_id)||{},status=r.status==='approved'?'success':r.status==='rejected'?'danger':'warning';
  const action=r.status==='pending'?'<div class="action-row"><button class="primary-btn" data-vehicle-change-review="approved" data-request-id="'+esc(r.id)+'">Idhinisha</button><button class="danger-btn" data-vehicle-change-review="rejected" data-request-id="'+esc(r.id)+'">Kataa</button></div>':'<span class="badge-pill '+status+'">'+esc(r.status)+'</span>'+(r.review_note?'<small>'+esc(r.review_note)+'</small>':'');
  return '<tr><td><strong>'+esc(d.full_name||'Dereva')+'</strong><small>'+esc(d.phone_number||'')+'</small></td><td>'+esc(vehicle(r.current_vehicle_type,r.current_vehicle_registration,r.current_license_number,r.current_vehicle_ownership))+'</td><td><strong>'+esc(vehicle(r.requested_vehicle_type,r.requested_vehicle_registration,r.requested_license_number,r.requested_vehicle_ownership))+'</strong></td><td>'+esc(r.reason)+'</td><td>'+esc(date(r.submitted_at))+'</td><td>'+action+'</td></tr>';
 }).join(''):'<tr><td colspan="6" class="empty-state">Hakuna ombi la kubadilisha chombo.</td></tr>';
}
async function reviewVehicleChangeRequest(id,decision,button){
 const reason=window.prompt(decision==='approved'?'Sababu ya kuidhinisha mabadiliko ya chombo:':'Sababu ya kukataa ombi la mabadiliko:');
 if(!reason||reason.trim().length<5){window.alert('Sababu lazima iwe na angalau herufi 5.');return;}
 if(!window.confirm(decision==='approved'?'Umeshakagua nyaraka husika? Unaidhinisha taarifa mpya za chombo? Zitaanza kutumika baada ya uamuzi huu.':'Unathibitisha kukataa ombi hili? Taarifa za sasa zitaendelea kutumika.'))return;
 button.disabled=true;
 const {data,error}=await window.ZUNE_CORE.db().rpc('admin_review_delivery_vehicle_change_request',{p_request_id:id,p_decision:decision,p_reason:reason.trim()});
 button.disabled=false;if(error){window.alert(error.message);return;}if(!data?.ok){window.alert('Uamuzi haukukamilika.');return;}
 window.alert(decision==='approved'?'Taarifa mpya za chombo zimeidhinishwa.':'Ombi limekataliwa; taarifa za awali zimebaki.');
 await Promise.all([loadVehicleChangeRequests(),loadDriverDirectory()]);
}
async function loadDriverDocuments(){
 const db=window.ZUNE_CORE?.db?.(),body=$('#driverDocumentsBody');if(!db||!body)return;
 body.innerHTML='<tr><td colspan="6">Inapakia...</td></tr>';
 const {data,error}=await db.from('delivery_driver_documents').select('id,user_id,document_type,file_path,original_file_name,expiry_date,status,review_note,created_at').order('created_at',{ascending:false});
 if(error){body.innerHTML='<tr><td colspan="6">'+esc(error.message)+'</td></tr>';return;}
 documentRows=data||[];const ids=[...new Set(documentRows.map(d=>d.user_id))];let names={};
 if(ids.length){const {data:drivers}=await db.from('delivery_driver_profiles').select('user_id,full_name,phone_number').in('user_id',ids);(drivers||[]).forEach(d=>names[d.user_id]=d);}
 const signed=await Promise.all(documentRows.map(async d=>{const {data,error}=await db.storage.from('zune-driver-documents').createSignedUrl(d.file_path,120);if(error)console.warn('Signed document URL:',error.message);return [d.id,data?.signedUrl||null];}));
 const urls=Object.fromEntries(signed);
 body.innerHTML=documentRows.length?documentRows.map(d=>{
  const driver=names[d.user_id]||{},url=urls[d.id],today=new Date().toISOString().slice(0,10),expiryMissing=['driving_license','vehicle_insurance'].includes(d.document_type)&&!d.expiry_date,expired=d.status==='approved'&&(expiryMissing||(d.expiry_date&&d.expiry_date<today)),status=expired?'warning':d.status==='approved'?'success':d.status==='rejected'?'danger':'warning',statusLabel=expired?(expiryMissing?'expiry date missing':'expired / tarehe imeisha'):d.status;
  const reviewable=['pending','submitted','needs_correction'].includes(d.status);
  return '<tr><td><strong>'+esc(driver.full_name||'Dereva')+'</strong><small>'+esc(driver.phone_number||'')+'</small></td><td>'+esc(driverDocLabels[d.document_type]||d.document_type)+'</td><td>'+(url?'<a class="secondary-btn" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">Fungua faili</a>':'Haipatikani')+'<small>'+esc(d.original_file_name||'')+'</small></td><td>'+esc(d.expiry_date||'—')+'</td><td><span class="badge-pill '+status+'">'+esc(statusLabel)+'</span>'+(d.review_note?'<small>'+esc(d.review_note)+'</small>':'')+'</td><td><div class="action-row">'+(reviewable?'<button class="primary-btn" data-doc-review="approved" data-doc-id="'+esc(d.id)+'">Idhinisha</button><button class="danger-btn" data-doc-review="rejected" data-doc-id="'+esc(d.id)+'">Rudisha</button>':'—')+'</div></td></tr>';
 }).join(''):'<tr><td colspan="6" class="empty-state">Bado hakuna nyaraka zilizopakiwa.</td></tr>';
}
async function reviewDriverDocument(id,status,button){
 const reason=window.prompt(status==='approved'?'Maelezo ya ukaguzi (hiari):':'Sababu ya kurudisha nyaraka kwa marekebisho:');
 if(status==='rejected'&&(!reason||reason.trim().length<5)){window.alert('Andika sababu yenye angalau herufi 5.');return;}
 if(!window.confirm(status==='approved'?'Unaidhinisha nyaraka hii?':'Unarudisha nyaraka hii kwa marekebisho?'))return;
 button.disabled=true;const db=window.ZUNE_CORE?.db?.();
 const {data,error}=await db.rpc('admin_review_delivery_driver_document',{p_document_id:id,p_decision:status,p_reason:(reason||'Nyaraka imekaguliwa na Admin').trim()});
 button.disabled=false;if(error){window.alert(error.message);return;}if(!data?.ok){window.alert('Ukaguzi haukukamilika.');return;}
 await Promise.all([loadDriverDocuments(),loadDriverDirectory()]);
}
async function load(){
 if(window.ZUNE_AUTH_READY)await window.ZUNE_AUTH_READY;
 const db=window.ZUNE_CORE?.db?.();if(!db){if(body)body.innerHTML='<tr><td colspan="9">Supabase haijaunganishwa.</td></tr>';return;}
 if(body)body.innerHTML='<tr><td colspan="9">Inapakia...</td></tr>';
 const {data,error}=await db.rpc('zune_delivery_seller_queue');if(error)throw error;rows=data||[];
 const [trackResult,driverResult]=await Promise.all([db.rpc('zune_delivery_seller_tracking'),db.rpc('zune_delivery_active_drivers')]);
 trackingRows=trackResult.error?[]:(trackResult.data||[]);activeDrivers=driverResult.error?[]:(driverResult.data||[]);
 if(trackResult.error)console.warn('Delivery tracking:',trackResult.error.message);if(driverResult.error)console.warn('Active drivers:',driverResult.error.message);
 if(body)body.innerHTML=rows.length?rows.map(d=>{const track=trackingRows.find(x=>x.delivery_id===d.delivery_id)||{};const driver=activeDrivers.find(x=>x.driver_id===d.assigned_driver_id);const lat=track.last_latitude,lng=track.last_longitude,dlat=d.latitude,dlng=d.longitude;const valid=(a,b)=>a!=null&&b!=null&&Number.isFinite(Number(a))&&Number.isFinite(Number(b));const driverMap=valid(lat,lng)?'<a class="secondary-btn" target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/?mlat='+Number(lat)+'&mlon='+Number(lng)+'#map=16/'+Number(lat)+'/'+Number(lng)+'">Dereva</a>':'';const buyerMap=valid(dlat,dlng)?'<a class="secondary-btn" target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/?mlat='+Number(dlat)+'&mlon='+Number(dlng)+'#map=16/'+Number(dlat)+'/'+Number(dlng)+'">Mnunuzi</a>':'';const updated=track.last_location_at?'<small>GPS: '+esc(date(track.last_location_at))+'</small>':'';return '<tr><td><button class="secondary-btn" data-events="'+esc(d.delivery_id)+'">'+esc(d.delivery_id.slice(0,8))+'</button></td><td>'+esc(d.vendor_id)+'</td><td>'+esc(d.recipient_name)+'<br><small>'+esc(d.recipient_phone)+'</small></td><td>'+esc(driver?.full_name||(d.assigned_driver_id||'Hajapangiwa'))+(driver?.phone_number?'<br><small>'+esc(driver.phone_number)+'</small>':'')+'</td><td><span class="badge-pill '+(d.delivery_status==='completed'?'success':'warning')+'">'+esc(labels[d.delivery_status]||d.delivery_status)+'</span></td><td>'+money(d.delivery_fee)+'</td><td>'+esc(d.payout_status||'awaiting_confirmation')+'</td><td>'+esc(date(d.created_at))+'</td><td><div class="action-row">'+driverMap+buyerMap+'</div>'+updated+'</td></tr>';}).join(''):'<tr><td colspan="9" class="empty-state">Hakuna delivery zilizorekodiwa bado.</td></tr>';
}
async function loadEvents(id){
 if(!events)return;const db=window.ZUNE_CORE?.db?.();events.textContent='Inapakia historia...';
 const {data,error}=await db.from('zune_delivery_events').select('event_type,note,actor_id,created_at').eq('delivery_id',id).order('created_at',{ascending:true});
 if(error){events.textContent=error.message;return;}
 events.innerHTML=data?.length?data.map(e=>'<p><b>'+esc(e.event_type)+'</b> · '+esc(date(e.created_at))+'<br>'+esc(e.note||'')+'<br><small>Actor: '+esc(e.actor_id||'—')+'</small></p>').join(''):'Hakuna hatua zilizorekodiwa.';
}
document.addEventListener('DOMContentLoaded',()=>{
 $('#refreshDeliveryOps')?.addEventListener('click',()=>load().catch(e=>{if(body)body.innerHTML='<tr><td colspan="9">'+esc(e.message)+'</td></tr>';}));
 $('#refreshDriverApplications')?.addEventListener('click',()=>loadDriverApplications());
 $('#refreshDriverDirectory')?.addEventListener('click',()=>Promise.all([loadDriverDirectory(),loadDriverDocuments(),loadVehicleChangeRequests()]));
 $('#refreshVehicleChangeRequests')?.addEventListener('click',loadVehicleChangeRequests);
 $('#vehicleChangeRequestsBody')?.addEventListener('click',e=>{const b=e.target.closest('[data-vehicle-change-review]');if(b)reviewVehicleChangeRequest(b.dataset.requestId,b.dataset.vehicleChangeReview,b).catch(err=>window.alert(err.message));});
 $('#driverInviteForm')?.addEventListener('submit',createDriverInvitation);
 $('#driverApplicationSearch')?.addEventListener('input',renderDriverApplications);$('#driverApplicationFilter')?.addEventListener('change',renderDriverApplications);
 $('#driverApplicationsBody')?.addEventListener('click',e=>{const b=e.target.closest('[data-driver-review]');if(b)reviewDriverApplication(b.dataset.applicationId,b.dataset.driverReview,b).catch(err=>window.alert(err.message));});
 $('#driverDirectoryBody')?.addEventListener('click',e=>{const b=e.target.closest('[data-driver-status]');if(b){e.stopPropagation();setDriverStatus(b.dataset.driverId,b.dataset.driverStatus,b).catch(err=>window.alert(err.message));return;}const open=e.target.closest('[data-driver-open]');if(open)openDriverProfile(open.dataset.driverOpen).catch(err=>window.alert(err.message));});
 $('#driverDocumentsBody')?.addEventListener('click',e=>{const b=e.target.closest('[data-doc-review]');if(b)reviewDriverDocument(b.dataset.docId,b.dataset.docReview,b).catch(err=>window.alert(err.message));});
 $('#driverDirectorySearch')?.addEventListener('input',renderDriverDirectory);$('#driverDirectoryFilter')?.addEventListener('change',renderDriverDirectory);
 const initial=location.hash.slice(1);
 if(initial==='driver-applications')loadDriverApplications();
 else if(initial==='driver-list')Promise.all([loadDriverDirectory(),loadDriverDocuments(),loadVehicleChangeRequests()]);
 else if(initial==='delivery-operations'||!initial)load().catch(e=>{if(body)body.innerHTML='<tr><td colspan="9">'+esc(e.message)+'</td></tr>';});
});
document.addEventListener('zune:page-changed',e=>{
 if(e.detail.page==='driver-applications')loadDriverApplications();
 else if(e.detail.page==='driver-list')Promise.all([loadDriverDirectory(),loadDriverDocuments(),loadVehicleChangeRequests()]);
 else if(e.detail.page==='delivery-operations')load().catch(err=>{if(body)body.innerHTML='<tr><td colspan="9">'+esc(err.message)+'</td></tr>';});
});
setInterval(()=>{if(!document.hidden&&location.hash==='#delivery-operations')load().catch(err=>console.warn('Delivery auto-refresh:',err));},20000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&location.hash==='#delivery-operations')load().catch(err=>console.warn('Delivery refresh:',err));});
})();