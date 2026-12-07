(() => {
 'use strict';
 const EVENT_LABELS = {
  store_new_product: 'Bidhaa mpya', store_price_drop: 'Punguzo la bei',
  store_offer: 'Ofa na promosheni', store_restock: 'Bidhaa zilizorudi',
  store_reel: 'Reels', store_live: 'Live Shopping',
  store_announcement: 'Matangazo ya duka', store_service_update: 'Huduma na delivery',
  store_profile_update: 'Mabadiliko ya taarifa za duka'
 };
 const CHANNELS = [['in_app','In-app'],['push','Push'],['email','Email']];
 const esc = value => { const raw=String(value ?? ''); return window.ZUNE_LAYOUT?.esc(raw) ?? raw.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;').replace(/'/g,'&#39;'); };
 let mounted = false, busy = false;
 const $ = id => document.getElementById(id);
 function mount() {
  if (mounted || $('storeFollowAdminPanel')) return;
  const host = document.querySelector('[data-section="notifications"]') || document.querySelector('.page-wrap');
  if (!host) return;
  const panel = document.createElement('section');
  panel.id = 'storeFollowAdminPanel';
  panel.className = 'panel';
  panel.style.cssText = 'margin-top:18px;padding:20px';
  panel.innerHTML = `
   <style>
    #storeFollowAdminPanel .sf-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
    #storeFollowAdminPanel h3{margin:0 0 5px;font:800 18px Manrope}
    #storeFollowAdminPanel p{margin:0;color:var(--muted);font-size:11px;line-height:1.6}
    #storeFollowAdminPanel .sf-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:16px 0}
    #storeFollowAdminPanel .sf-kpi{border:1px solid var(--line,#dfe8e3);border-radius:12px;padding:13px}
    #storeFollowAdminPanel .sf-kpi small{display:block;color:var(--muted);font-size:10px}
    #storeFollowAdminPanel .sf-kpi strong{display:block;font:800 21px Manrope;margin-top:5px}
    #storeFollowAdminPanel .sf-list{display:grid;gap:9px;margin-top:14px}
    #storeFollowAdminPanel .sf-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;border:1px solid var(--line,#dfe8e3);border-radius:12px;padding:13px}
    #storeFollowAdminPanel .sf-row h4{font-size:12px;margin:0 0 4px}
    #storeFollowAdminPanel .sf-meta{font-size:10px;color:var(--muted)}
    #storeFollowAdminPanel .sf-controls{display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:flex-end}
    #storeFollowAdminPanel .sf-channels{display:flex;gap:9px;flex-wrap:wrap}
    #storeFollowAdminPanel label{font-size:10px;display:inline-flex;align-items:center;gap:4px}
    #storeFollowAdminPanel input{accent-color:#1b7651}
    #storeFollowAdminPanel .sf-save{border:1px solid var(--line,#dfe8e3);background:#1b7651;color:white;border-radius:8px;padding:8px 11px;font-size:10px;font-weight:800}
    #storeFollowAdminPanel .sf-save:disabled{opacity:.55}
    #storeFollowAdminPanel .sf-note{margin-top:12px;padding:10px;border-radius:9px;background:#ffffff08;font-size:10px}
    #storeFollowAdminPanel .sf-status{font-size:11px;margin-top:10px}
    @media(max-width:650px){#storeFollowAdminPanel .sf-kpis{grid-template-columns:1fr 1fr}#storeFollowAdminPanel .sf-row{grid-template-columns:1fr}#storeFollowAdminPanel .sf-controls{justify-content:flex-start}}
   </style>
   <div class="sf-head"><div><span class="eyebrow">STORE FOLLOWERS · COMMUNICATION CONTROL</span><h3>Arifa za Maduka Yanayofuatiliwa</h3><p>Simamia matukio yanayotumwa kwa wateja wanaofuatilia maduka. Mipangilio ya kila mtumiaji bado inaheshimiwa.</p></div><button class="secondary-btn" id="sfRefresh" type="button">↻ Sasisha</button></div>
   <div class="sf-kpis"><article class="sf-kpi"><small>Arifa · saa 24</small><strong id="sf24">—</strong></article><article class="sf-kpi"><small>Arifa · siku 30</small><strong id="sf30">—</strong></article><article class="sf-kpi"><small>Wapokeaji wa matukio · siku 30*</small><strong id="sfRecipients">—</strong></article></div>
   <div class="sf-list" id="sfEventList"><p>Inapakia mipangilio ya matukio...</p></div>
   <p class="sf-note">* Jumla ya wapokeaji kwa kila aina ya tukio; mtumiaji mmoja anaweza kuhesabiwa zaidi ya mara moja katika aina tofauti. Push hutumia FCM, Email hutumia Gmail SMTP, na In-app huonekana kwenye Notification Center ya Marketplace.</p>
   <div class="sf-status" id="sfStatus" role="status" aria-live="polite"></div>`;
  const firstPanel = host.querySelector(':scope > .panel');
  if (firstPanel) firstPanel.insertAdjacentElement('afterend',panel); else host.appendChild(panel);
  $('sfRefresh').addEventListener('click',load);
  panel.addEventListener('click',event=>{
   const save=event.target.closest('[data-sf-save]');
   if(save)saveType(save.dataset.sfSave,save);
  });
  mounted=true;
  load();
 }
 async function adminSession(){
  const client=window.ZUNE_CORE?.db?.();
  if(!client)throw new Error('Supabase haijaunganishwa.');
  if(window.ZUNE_AUTH_READY)await window.ZUNE_AUTH_READY;
  const {data:{user},error}=await client.auth.getUser();
  if(error||!user)throw new Error('Ingia tena kwenye akaunti ya Admin.');
  const {data:profile,error:pe}=await client.from('profiles').select('role,account_status,removed_at').eq('id',user.id).maybeSingle();
  if(pe||profile?.role!=='admin'||profile.removed_at||(profile.account_status&&profile.account_status!=='active'))throw new Error('Ruhusa ya Admin haiwezi kuthibitishwa.');
  return {client,user};
 }
 function fmt(value){return Number(value||0).toLocaleString('en-US');}
 function render(rows){
  $('sf24').textContent=fmt(rows.reduce((n,r)=>n+Number(r.total_24h||0),0));
  $('sf30').textContent=fmt(rows.reduce((n,r)=>n+Number(r.total_30d||0),0));
  $('sfRecipients').textContent=fmt(rows.reduce((n,r)=>n+Number(r.recipients_30d||0),0));
  $('sfEventList').innerHTML=rows.map(row=>{
   const channels=CHANNELS.map(([key,label])=>'<label><input type="checkbox" data-sf-channel="'+esc(key)+'" '+(key==='in_app'?'checked disabled':(row.allowed_channels?.includes(key)?'checked':''))+'> '+(key==='in_app'?'In-app (lazima)':label)+'</label>').join('');
   return '<article class="sf-row" data-sf-type="'+esc(row.type_key)+'"><div><h4>'+esc(EVENT_LABELS[row.type_key]||row.name)+'</h4><div class="sf-meta">'+fmt(row.total_30d)+' arifa · '+fmt(row.recipients_30d)+' wapokeaji · '+(row.enabled?'Imewezeshwa':'Imezimwa')+'</div><label style="margin-top:8px"><input type="checkbox" data-sf-enabled '+(row.enabled?'checked':'')+'> Ruhusu aina hii ya arifa</label></div><div class="sf-controls"><div class="sf-channels">'+channels+'</div><button type="button" class="sf-save" data-sf-save="'+esc(row.type_key)+'">Hifadhi</button></div></article>';
  }).join('')||'<p>Hakuna aina za arifa za maduka zilizopatikana.</p>';
 }
 async function load(){
  if(busy)return;busy=true;
  const status=$('sfStatus');if(status)status.textContent='Inapakia taarifa...';
  try{
   const {client}=await adminSession();
   const {data,error}=await client.rpc('zune_admin_store_notification_overview');
   if(error)throw error;
   render(data||[]);
   status.textContent='Taarifa zimepakiwa kutoka Supabase.';
  }catch(error){status.textContent='Imeshindikana: '+(error.message||error);if($('sfEventList'))$('sfEventList').innerHTML='<p>'+esc(error.message||error)+'</p>';}
  finally{busy=false;}
 }
 async function saveType(typeKey,button){
  const row=button.closest('[data-sf-type]');if(!row||busy)return;
  busy=true;button.disabled=true;button.textContent='Inahifadhi...';
  try{
   const {client,user}=await adminSession();
   const enabled=!!row.querySelector('[data-sf-enabled]')?.checked;
   const allowed_channels=['in_app',...([...row.querySelectorAll('[data-sf-channel]:checked')].map(x=>x.dataset.sfChannel).filter(x=>x!=='in_app'))];
   if(!allowed_channels.length)throw new Error('Chagua angalau channel moja au zima aina hii ya arifa.');
   const {error}=await client.from('notification_types').update({enabled,allowed_channels,updated_by:user.id,updated_at:new Date().toISOString()}).eq('type_key',typeKey);
   if(error)throw error;
   $('sfStatus').textContent='Mipangilio ya '+(EVENT_LABELS[typeKey]||typeKey)+' imehifadhiwa.';
   busy=false;
   await load();
  }catch(error){$('sfStatus').textContent='Imeshindikana kuhifadhi: '+(error.message||error);}
  finally{busy=false;button.disabled=false;button.textContent='Hifadhi';}
 }
 document.addEventListener('DOMContentLoaded',mount);
 document.addEventListener('zune:page-changed',event=>{if(event.detail?.page==='notifications'){mount();load();}});
 window.ZUNE_STORE_FOLLOW_ADMIN={mount,load};
})();