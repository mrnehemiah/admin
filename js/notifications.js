(() => {
 'use strict';
 const core=()=>window.ZUNE_CORE,ui=()=>window.ZUNE_LAYOUT;
 let items=[],channel=null,readFilter='all',priorityFilter='all',categoryFilter='all',search='',loading=false;
 const esc=v=>ui().esc(String(v??''));
 const $=id=>document.getElementById(id);
 const priorityLabel=p=>({critical:'Muhimu sana',high:'Juu',normal:'Kawaida',low:'Chini'}[String(p||'normal').toLowerCase()]||String(p||'Kawaida'));
 const eventLabel=v=>({
  profiles_insert:'Usajili wa mtumiaji',profiles_update:'Mabadiliko ya mtumiaji',
  seller_applications_insert:'Ombi jipya la seller',seller_applications_update:'Mabadiliko ya ombi la seller',
  orders_insert:'Oda mpya',orders_update:'Mabadiliko ya oda',products_insert:'Bidhaa mpya',
  verification_requests_insert:'Ombi jipya la uthibitisho',verification_requests_update:'Mabadiliko ya uthibitisho',
  security_alert:'Tahadhari ya usalama',withdrawal_requested:'Ombi la kutoa fedha',withdrawal_status_changed:'Mabadiliko ya withdrawal',
  driver_application:'Ombi la dereva',user_report:'Ripoti ya mtumiaji',fraud_alert:'Tahadhari ya udanganyifu'
 }[v]||String(v||'Taarifa ya mfumo').replaceAll('_',' '));
 const date=v=>{if(!v)return '—';const d=new Date(v);return Number.isNaN(d.getTime())?'—':new Intl.DateTimeFormat('sw-TZ',{dateStyle:'medium',timeStyle:'short'}).format(d);};
 const unread=()=>items.filter(x=>!x.is_read).length;
 const categoryOf=n=>{
  const value=[n.event_type,n.entity_table,n.source_table,n.type].join(' ').toLowerCase();
  if(/security|fraud|risk|attack/.test(value))return 'security';
  if(/withdraw|payment|wallet|finance|payout/.test(value))return 'finance';
  if(/seller|store|vendor|verification/.test(value))return 'seller';
  if(/driver|delivery/.test(value))return 'driver';
  if(/report|dispute|support|complaint/.test(value))return 'reports';
  if(/profile|user|account/.test(value))return 'users';
  return 'system';
 };
 const categoryLabel=v=>({security:'Usalama',finance:'Fedha',seller:'Seller / Duka',driver:'Madereva',reports:'Ripoti / Msaada',users:'Akaunti',system:'Mfumo'}[v]||'Mfumo');
 const sourceLabel=n=>n.entity_table||n.source_table||n.event_type||'Mfumo';
 function ensureUI(){
  const section=document.querySelector('[data-section="notifications"]');if(!section||section.dataset.inboxReady)return;
  section.dataset.inboxReady='1';
  const intro=section.querySelector('.section-intro');if(intro){const p=intro.querySelector('p');if(p)p.textContent='Inbox ya Admin Mkuu pekee: matukio ya usalama, fedha, sellers, drivers na uendeshaji wa ZUNE.';}
  const panel=section.querySelector('.panel');if(!panel)return;
  panel.innerHTML=`
   <div class="notification-inbox-head"><div><span class="notification-eyebrow">ADMIN ONLY · LIVE INBOX</span><h3>Arifa za mfumo</h3><p>Ujumbe wenye muktadha, chanzo, kipaumbele na hatua inayofuata.</p></div><button class="secondary-btn" id="refreshAdminNotifications" type="button">↻ Sasisha</button></div>
   <div class="notification-stats"><article><small>Jumla ya arifa</small><strong id="adminNotifTotal">—</strong></article><article><small>Hazijasomwa</small><strong id="adminNotifUnread">—</strong></article><article><small>Juu / Critical</small><strong id="adminNotifHigh">—</strong></article><article><small>Zilizopokelewa leo</small><strong id="adminNotifToday">—</strong></article></div>
   <div class="notification-controls"><input id="adminNotifSearch" type="search" placeholder="Tafuta kichwa, ujumbe, chanzo au tukio…" aria-label="Tafuta arifa"><select id="adminNotifFilter" aria-label="Hali ya kusoma"><option value="all">Hali zote</option><option value="unread">Hazijasomwa</option><option value="read">Zilizosomwa</option></select><select id="adminNotifPriority" aria-label="Kipaumbele"><option value="all">Vipaumbele vyote</option><option value="critical">Critical</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option></select><select id="adminNotifCategory" aria-label="Aina ya arifa"><option value="all">Makundi yote</option><option value="security">Usalama</option><option value="finance">Fedha</option><option value="seller">Seller / Duka</option><option value="driver">Madereva</option><option value="reports">Ripoti / Msaada</option><option value="users">Akaunti</option><option value="system">Mfumo</option></select><button class="secondary-btn" id="markAllAdminNotifications" type="button">✓ Soma zote</button></div>
   <div class="notification-list-wrap"><table class="notification-table"><thead><tr><th>TAARIFA / MAELEZO</th><th>CHANZO</th><th>KIPAUMBELE</th><th>TAREHE</th><th>HALI</th><th></th></tr></thead><tbody id="notificationsTableBody"><tr><td colspan="6" class="empty-state">Inapakia arifa…</td></tr></tbody></table></div>
   <p class="notification-footnote" id="adminNotifFootnote">Arifa za Admin pekee zitaonekana hapa.</p>`;
  const style=document.createElement('style');style.textContent=`
   .notification-inbox-head{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:4px 2px 18px}.notification-inbox-head h3{font:800 18px Manrope;margin:4px 0}.notification-inbox-head p{font-size:11px;color:var(--muted);margin:0}.notification-eyebrow{font-size:9px;letter-spacing:1.5px;color:var(--gold-2);font-weight:800}
   .notification-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:18px}.notification-stats article{padding:14px;border:1px solid var(--line);border-radius:12px;background:#ffffff05}.notification-stats small{display:block;color:var(--muted);font-size:10px}.notification-stats strong{display:block;font:800 22px Manrope;margin-top:7px;font-variant-numeric:tabular-nums}
   .notification-controls{display:flex;gap:9px;align-items:center;flex-wrap:wrap;margin:0 0 14px}.notification-controls input,.notification-controls select{min-height:39px;border:1px solid var(--line);border-radius:9px;background:#091f19;color:var(--text);padding:9px 11px;font-size:11px}.notification-controls input{flex:1 1 220px;min-width:180px}.notification-controls select{flex:0 1 150px;min-width:125px}
   .notification-list-wrap{overflow:auto}.notification-table{width:100%;border-collapse:collapse;min-width:760px}.notification-table th{font-size:9px;letter-spacing:.7px;color:var(--muted);text-align:left;padding:12px 10px;border-bottom:1px solid var(--line);white-space:nowrap}.notification-table td{padding:13px 10px;border-bottom:1px solid #ffffff0b;font-size:11px;vertical-align:middle}.notification-row.unread{background:#d9b66c08}.notification-title{display:flex;gap:9px;align-items:flex-start;min-width:230px}.notification-dot{width:7px;height:7px;border-radius:50%;background:#d9b66c;flex:none;margin-top:5px}.notification-row.read .notification-dot{background:#6e897c}.notification-title strong{display:block;font-size:11px;color:var(--text)}.notification-title small{display:block;color:var(--muted);font-size:10px;margin-top:4px;max-width:430px;white-space:normal;line-height:1.55}.notification-pill{display:inline-flex;padding:4px 8px;border-radius:30px;font-size:9px;font-weight:800;background:#ffffff10;color:#b8c9be;white-space:nowrap}.notification-pill.critical{background:#e36e7020;color:#ff9b9c}.notification-pill.high{background:#eaa35c20;color:#f0bd7c}.notification-pill.normal{background:#d9b66c16;color:var(--gold-2)}.notification-open-btn{border:1px solid var(--line);border-radius:8px;background:#ffffff08;color:var(--gold-2);padding:7px 10px;font-size:10px;font-weight:800;white-space:nowrap}.notification-footnote{font-size:10px;color:var(--muted);padding:10px 2px 0}
   .notification-modal-backdrop{position:fixed;inset:0;background:#000b;z-index:120;display:grid;place-items:center;padding:14px;backdrop-filter:blur(6px)}.notification-modal{width:min(100%,680px);max-height:90vh;overflow:auto;background:#102c24;border:1px solid var(--line);border-radius:18px;padding:22px;box-shadow:var(--shadow)}.notification-modal h3{font:800 19px Manrope;margin:8px 0}.notification-modal p{font-size:12px;line-height:1.75;color:#d3ded6;white-space:pre-wrap}.notification-modal small{color:var(--muted);font-size:10px}.notification-modal-details{margin-top:16px;padding:14px;border:1px solid var(--line);border-radius:12px;background:#ffffff04}.notification-modal-details h4{margin:0 0 10px;color:var(--gold-2);font:800 11px Manrope}.notification-detail-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.notification-detail-row{min-width:0;padding:9px;border-radius:9px;background:#ffffff05}.notification-detail-row span{display:block;color:var(--muted);font-size:9px;margin-bottom:4px}.notification-detail-row strong{display:block;color:var(--text);font-size:11px;overflow-wrap:anywhere}.notification-modal-meta{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}.notification-modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}.notification-preview-category{display:inline-flex;margin-right:6px}
   @media(max-width:650px){.notification-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.notification-inbox-head{align-items:flex-start}.notification-controls>*{width:100%;flex-basis:100%}.notification-controls input{min-width:0}.notification-modal{padding:16px;max-height:92dvh}.notification-detail-grid{grid-template-columns:1fr}}
  `;document.head.appendChild(style);
  $('refreshAdminNotifications')?.addEventListener('click',load);
  $('adminNotifSearch')?.addEventListener('input',e=>{search=e.target.value.toLowerCase().trim();render();});
  $('adminNotifFilter')?.addEventListener('change',e=>{readFilter=e.target.value;render();});
  $('adminNotifPriority')?.addEventListener('change',e=>{priorityFilter=e.target.value;render();});
  $('adminNotifCategory')?.addEventListener('change',e=>{categoryFilter=e.target.value;render();});
  $('markAllAdminNotifications')?.addEventListener('click',markAllRead);
  $('notificationsTableBody')?.addEventListener('click',e=>{const b=e.target.closest('[data-admin-notif-open]');if(b)open(b.dataset.adminNotifOpen);});
 }
 function badge(){
  const count=unread(),bell=$('adminNotificationBtn');if(!bell)return;
  let n=bell.querySelector('.notification-count');
  if(count){if(!n){n=document.createElement('span');n.className='notification-count';bell.appendChild(n);}n.textContent=count>99?'99+':String(count);bell.setAttribute('aria-label',count+' notifications ambazo hazijasomwa');}
  else{n?.remove();bell.setAttribute('aria-label','Notifications');}
 }
 function preview(){
  const host=$('notificationPreview');if(!host)return;
  const list=[...items].sort((a,b)=>Number(a.is_read)-Number(b.is_read)||new Date(b.created_at)-new Date(a.created_at)).slice(0,7);
  host.innerHTML=list.length?list.map(x=>`<button class="notification-item ${x.is_read?'':'unread'}" data-notification-open="${esc(x.id)}"><strong>${esc(x.title||eventLabel(x.event_type))}</strong><span>${esc(x.message||'Hakuna maelezo ya ziada.')}</span><small><span class="notification-pill ${esc(String(x.priority||'normal').toLowerCase())} notification-preview-category">${esc(categoryLabel(categoryOf(x)))}</span>${esc(priorityLabel(x.priority))} · ${esc(date(x.created_at))}</small></button>`).join(''):'<p class="data-muted">Hakuna notifications kwa sasa.</p>';
 }
 function matches(n){
  const q=[n.title,n.message,n.event_type,n.entity_table,n.source_table,n.target_page,n.type].join(' ').toLowerCase();
  const p=String(n.priority||'normal').toLowerCase();
  return (!search||q.includes(search))&&
   (readFilter==='all'||(readFilter==='unread'&&!n.is_read)||(readFilter==='read'&&n.is_read))&&
   (priorityFilter==='all'||p===priorityFilter)&&
   (categoryFilter==='all'||categoryOf(n)===categoryFilter);
 }
 function render(){
  const body=$('notificationsTableBody');if(!body)return;
  const today=new Date().toLocaleDateString('en-CA');
  const high=items.filter(x=>['high','critical'].includes(String(x.priority||'normal').toLowerCase())).length;
  const set=(id,v)=>{const n=$(id);if(n)n.textContent=String(v);};
  set('adminNotifTotal',items.length);set('adminNotifUnread',unread());set('adminNotifHigh',high);
  set('adminNotifToday',items.filter(x=>x.created_at&&new Date(x.created_at).toLocaleDateString('en-CA')===today).length);
  const rows=items.filter(matches);
  body.innerHTML=rows.length?rows.map(x=>{
   const p=String(x.priority||'normal').toLowerCase(),cat=categoryOf(x);
   return `<tr class="notification-row ${x.is_read?'read':'unread'}"><td><div class="notification-title"><i class="notification-dot"></i><div><strong>${esc(x.title||eventLabel(x.event_type))}</strong><small>${esc(x.message||'Hakuna maelezo ya ziada.')}<br>${esc(eventLabel(x.event_type))}</small></div></div></td><td><span class="notification-pill">${esc(sourceLabel(x))}</span></td><td><span class="notification-pill ${esc(p)}">${esc(priorityLabel(p))}</span></td><td>${esc(date(x.created_at))}</td><td>${x.is_read?'<span class="notification-pill">Imesomwa</span>':'<span class="notification-pill high">Mpya</span>'}</td><td><button class="notification-open-btn" data-admin-notif-open="${esc(x.id)}">Maelezo ↗</button></td></tr>`;
  }).join(''):'<tr><td colspan="6" class="empty-state">Hakuna arifa zinazolingana na vichujio ulivyochagua.</td></tr>';
  const foot=$('adminNotifFootnote');if(foot)foot.textContent=`Inaonyesha ${rows.length} kati ya ${items.length} arifa. Chanzo: Admin Notifications pekee; taarifa za Marketplace za kawaida hazichanganywi na inbox hii.`;
  badge();preview();
 }
 async function authorizeAdmin(db){
  if(window.ZUNE_AUTH_READY)await window.ZUNE_AUTH_READY;
  const {data:{user},error}=await db.auth.getUser();if(error||!user)throw new Error('Ingia tena kwenye akaunti ya Admin.');
  const {data:profile,error:profileError}=await db.from('profiles').select('role,account_status,removed_at').eq('id',user.id).maybeSingle();
  if(profileError)throw profileError;
  if(profile?.role!=='admin'||profile.removed_at||(profile.account_status&&profile.account_status!=='active'))throw new Error('Ruhusa ya Admin haiwezi kuthibitishwa.');
 }
 async function load(){
  if(loading)return;loading=true;ensureUI();const body=$('notificationsTableBody'),refresh=$('refreshAdminNotifications');
  if(refresh){refresh.disabled=true;refresh.textContent='Inapakia…';}
  try{
   const db=core()?.db();if(!db)throw new Error('Supabase haijaunganishwa.');
   await authorizeAdmin(db);
   const {data,error}=await db.from(core().cfg.TABLES.notifications||'admin_notifications').select('*').order('created_at',{ascending:false}).limit(500);
   if(error)throw error;items=Array.isArray(data)?data:[];render();
  }catch(e){if(body)body.innerHTML=`<tr><td colspan="6" class="empty-state">${esc(e.message||e)}</td></tr>`;console.warn('ZUNE Admin notifications load error',e);}
  finally{loading=false;if(refresh){refresh.disabled=false;refresh.textContent='↻ Sasisha';}}
 }
 async function markAllRead(){
  const ids=items.filter(x=>!x.is_read).map(x=>x.id);if(!ids.length){ui().toast('Hakuna arifa mpya za kusoma.','info');return;}
  const btn=$('markAllAdminNotifications');if(btn){btn.disabled=true;btn.textContent='Inasoma…';}
  try{
   const db=core().db();await authorizeAdmin(db);
   const {error}=await db.from(core().cfg.TABLES.notifications||'admin_notifications').update({is_read:true,read_at:new Date().toISOString()}).in('id',ids);
   if(error)throw error;items=items.map(x=>x.is_read?x:{...x,is_read:true,read_at:new Date().toISOString()});render();ui().toast('Arifa zote zimewekwa kuwa zimesomwa.','success');
  }catch(e){ui().toast('Imeshindikana kusoma arifa zote: '+e.message,'error');}
  finally{if(btn){btn.disabled=false;btn.textContent='✓ Soma zote';}}
 }
 const fieldLabels={
  order_id:'Namba ya oda',order_number:'Namba ya oda',public_order_id:'Namba ya oda',product_name:'Bidhaa',product_title:'Bidhaa',
  quantity:'Idadi',total_amount:'Jumla',currency:'Sarafu',store_name:'Duka',seller_name:'Muuzaji',customer_name:'Mteja',
  payment_method:'Njia ya malipo',payment_status:'Hali ya malipo',delivery_status:'Hali ya delivery',tracking_number:'Namba ya ufuatiliaji',
  delivery_address:'Anwani ya delivery',transaction_id:'Namba ya muamala',reference:'Rejea',reason:'Sababu',description:'Maelezo',
  driver_name:'Dereva',application_id:'Namba ya ombi',status:'Hali',amount:'Kiasi',severity:'Ukali',event_type:'Aina ya tukio',
  store_id:'Store ID',entity_id:'Rejea ya rekodi',source_id:'Rejea ya chanzo',created_by:'Aliyeanzisha'
 };
 const hiddenFields=new Set(['id','user_id','seller_id','driver_id','product_id','actions','action_url','target_page','actor_id','recipient_id','email','phone','ip_address','user_agent']);
 function flatten(value,prefix='',depth=0){
  if(value===null||value===undefined||value==='')return [];
  if(typeof value!=='object')return [[prefix,String(value)]];
  if(depth>1)return [];
  if(Array.isArray(value))return value.length?[[prefix,value.map(v=>typeof v==='object'?'[maelezo]':String(v)).join(', ')]]:[];
  return Object.entries(value).flatMap(([key,v])=>hiddenFields.has(key.toLowerCase())?[]:flatten(v,prefix?prefix+' · '+key:key,depth+1));
 }
 function modal(n){
  $('adminNotificationDetail')?.remove();
  const target=n.target_page,canGo=target&&window.ZUNE_ROUTER?.titles?.[target];
  const payload=[n.metadata,n.data,n.payload].find(v=>v&&typeof v==='object'&&!Array.isArray(v))||{};
  const detailEntries=flatten(payload).filter(([key])=>!hiddenFields.has(key.split(' · ').pop().toLowerCase()));
  const details=detailEntries.map(([key,value])=>{const leaf=key.split(' · ').pop();return `<div class="notification-detail-row"><span>${esc(fieldLabels[leaf]||key.replace(/_/g,' '))}</span><strong>${esc(value)}</strong></div>`;}).join('');
  const host=document.createElement('div');host.id='adminNotificationDetail';host.className='notification-modal-backdrop';
  host.innerHTML=`<div class="notification-modal" role="dialog" aria-modal="true" aria-labelledby="adminNotificationDetailTitle">
   <span class="notification-eyebrow">${esc(categoryLabel(categoryOf(n)))} · ${esc(priorityLabel(n.priority))}</span>
   <h3 id="adminNotificationDetailTitle">${esc(n.title||eventLabel(n.event_type))}</h3>
   <p class="notification-modal-message">${esc(n.message||'Hakuna maelezo ya ziada yaliyohifadhiwa.')}</p>
   ${details?'<section class="notification-modal-details" aria-label="Maelezo ya ziada"><h4>TAARIFA ZA TUKIO</h4><div class="notification-detail-grid">'+details+'</div></section>':'<div class="notification-modal-details"><h4>TAARIFA ZA ZIADA</h4><p>Hakuna metadata ya ziada iliyohifadhiwa kwa tukio hili.</p></div>'}
   <div class="notification-modal-meta"><small>Tukio: ${esc(eventLabel(n.event_type))}</small><small>Chanzo: ${esc(sourceLabel(n))}</small><small>Rejea: ${esc(n.entity_id||'—')}</small><small>Imepokelewa: ${esc(date(n.created_at))}</small><small>Hali: ${n.is_read?'Imesomwa':'Haijasomwa'}</small></div>
   <div class="notification-modal-actions"><button class="secondary-btn" id="closeAdminNotificationDetail" type="button">Funga</button>${canGo?'<button class="primary-btn" id="goAdminNotificationTarget" type="button">Fungua sehemu husika ↗</button>':''}</div>
  </div>`;
  document.body.appendChild(host);
  host.addEventListener('click',e=>{if(e.target===host)host.remove();});
  $('closeAdminNotificationDetail')?.addEventListener('click',()=>host.remove());
  $('goAdminNotificationTarget')?.addEventListener('click',()=>{host.remove();window.ZUNE_ROUTER.show(target);$('notificationDropdown')?.classList.remove('open');});
  $('closeAdminNotificationDetail')?.focus();
 }
 async function open(id){
  const n=items.find(x=>String(x.id)===String(id));if(!n)return;
  if(!n.is_read){
   try{const db=core().db();await authorizeAdmin(db);const {error}=await db.from(core().cfg.TABLES.notifications||'admin_notifications').update({is_read:true,read_at:new Date().toISOString()}).eq('id',n.id);if(error)throw error;n.is_read=true;n.read_at=new Date().toISOString();}
   catch(e){ui().toast('Imeshindikana kuweka alama ya kusomwa: '+e.message,'warning');return;}
  }
  render();modal(n);$('notificationDropdown')?.classList.remove('open');
 }
 function realtime(){
  const db=core()?.db();if(!db||channel)return;
  channel=db.channel('zune-admin-inbox').on('postgres_changes',{event:'*',schema:'public',table:core().cfg.TABLES.notifications||'admin_notifications'},payload=>{
   if(payload.eventType==='INSERT'){items=[payload.new,...items.filter(x=>x.id!==payload.new.id)];render();ui().toast(payload.new.title||'Arifa mpya ya Admin','info');}
   else if(payload.eventType==='UPDATE'){items=items.map(x=>x.id===payload.new.id?payload.new:x);render();}
   else if(payload.eventType==='DELETE'){items=items.filter(x=>x.id!==payload.old.id);render();}
  }).subscribe();
 }
 document.addEventListener('DOMContentLoaded',()=>{
  ensureUI();load();realtime();
  $('adminNotificationBtn')?.addEventListener('click',()=>$('notificationDropdown')?.classList.toggle('open'));
  $('viewAllNotifications')?.addEventListener('click',()=>{$('notificationDropdown')?.classList.remove('open');window.ZUNE_ROUTER?.show('notifications');});
  document.addEventListener('click',e=>{const b=e.target.closest('[data-notification-open]');if(b)open(b.dataset.notificationOpen);});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')$('adminNotificationDetail')?.remove();});
  document.addEventListener('zune:admin-refresh',load);
 });
 document.addEventListener('zune:page-changed',e=>{if(e.detail.page==='notifications')load();});
 window.ZUNE_NOTIFICATIONS={load,open,markAllRead,get items(){return items;}};
})();