(() => {
 'use strict';
 const $ = id => document.getElementById(id);
 const esc = value => window.ZUNE_LAYOUT?.esc(String(value ?? '')) ?? String(value ?? '');
 const db = () => window.ZUNE_CORE?.db();
 const marketBase = 'https://mrnehemiah.github.io';
 let mounted = false, busy = false;

 const statusLabel = value => ({
  queued:'Foleni', sending:'Inatumwa', sent:'Imetumwa', failed:'Imeshindwa',
  dead_letter:'Imeshindwa kabisa', cancelled:'Imesitishwa', completed:'Imekamilika',
  scheduled:'Imepangwa', draft:'Rasimu'
 }[value] || value || '—');
 const date = value => value ? new Intl.DateTimeFormat('sw-TZ',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value)) : '—';
 const notice = (message, kind='info') => {
  const el=$('zuneCampaignNotice'); if(el){el.textContent=message;el.dataset.kind=kind;}
 };
 const selectedChannels = () => [...document.querySelectorAll('[name="zuneCampaignChannel"]:checked')].map(x=>x.value);
 const actionUrl = raw => {
  const value=String(raw||'').trim();
  if(!value)return null;
  if(value.startsWith('/'))return marketBase+value;
  const parsed=new URL(value);
  if(parsed.protocol!=='https:'||parsed.origin!==marketBase)throw new Error('Kiungo lazima kiwe cha ZUNE Marketplace (https://mrnehemiah.github.io) au njia ya ndani inayoanza na /.');
  return parsed.href;
 };

 function mount() {
  const section=document.querySelector('[data-section="notifications"]');
  if(!section||$('zuneCampaignPanel'))return;
  const panel=document.createElement('section');
  panel.id='zuneCampaignPanel';panel.className='panel';panel.style.marginTop='18px';
  panel.innerHTML=`
   <style>
    #zuneCampaignPanel{--nc-line:var(--line,#dfe8e3)}
    #zuneCampaignPanel .nc-head{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap}
    #zuneCampaignPanel .nc-eyebrow{font-size:9px;letter-spacing:1.5px;color:var(--gold-2,#c8a66a);font-weight:800}
    #zuneCampaignPanel .nc-head h3{font:800 19px Manrope;margin:5px 0}
    #zuneCampaignPanel .nc-head p,#zuneCampaignPanel .nc-help{font-size:11px;color:var(--muted);line-height:1.6}
    #zuneCampaignPanel .nc-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:18px 0}
    #zuneCampaignPanel .nc-stat{padding:14px;border:1px solid var(--nc-line);border-radius:12px;background:#ffffff05}
    #zuneCampaignPanel .nc-stat small{display:block;color:var(--muted);font-size:10px}
    #zuneCampaignPanel .nc-stat strong{display:block;font:800 22px Manrope;margin-top:6px}
    #zuneCampaignPanel .nc-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
    #zuneCampaignPanel .nc-field{display:grid;gap:6px;min-width:0}
    #zuneCampaignPanel .nc-field label{font-size:11px;font-weight:700;color:var(--text)}
    #zuneCampaignPanel .nc-field input,#zuneCampaignPanel .nc-field select,#zuneCampaignPanel .nc-field textarea{width:100%;box-sizing:border-box;min-height:40px;border:1px solid var(--nc-line);border-radius:9px;background:#0b241c;color:var(--text);padding:10px 11px;font:inherit;font-size:12px}
    #zuneCampaignPanel .nc-field textarea{min-height:86px;resize:vertical}
    #zuneCampaignPanel .nc-channels{display:flex;gap:9px;flex-wrap:wrap}
    #zuneCampaignPanel .nc-channel{display:flex;align-items:center;gap:7px;border:1px solid var(--nc-line);border-radius:9px;padding:10px 12px;font-size:11px;background:#ffffff05}
    #zuneCampaignPanel .nc-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:14px}
    #zuneCampaignPanel .nc-tabs{display:flex;gap:7px;flex-wrap:wrap;border-bottom:1px solid var(--nc-line);margin:20px 0 14px;padding-bottom:10px}
    #zuneCampaignPanel .nc-tabs button{border:1px solid var(--nc-line);border-radius:9px;padding:9px 12px;background:#ffffff06;color:var(--text);font-size:11px;font-weight:700}
    #zuneCampaignPanel .nc-tabs button[aria-selected="true"]{background:#1c5b43;color:#fff;border-color:#287354}
    #zuneCampaignPanel .nc-pane[hidden]{display:none}
    #zuneCampaignPanel .nc-table-wrap{overflow:auto}
    #zuneCampaignPanel table{width:100%;border-collapse:collapse;min-width:650px}
    #zuneCampaignPanel th{font-size:9px;letter-spacing:.6px;color:var(--muted);text-align:left;padding:11px 9px;border-bottom:1px solid var(--nc-line);white-space:nowrap}
    #zuneCampaignPanel td{font-size:11px;padding:11px 9px;border-bottom:1px solid #ffffff0b;vertical-align:top}
    #zuneCampaignPanel .nc-pill{display:inline-flex;border-radius:30px;padding:4px 8px;background:#ffffff10;font-size:9px;font-weight:800;white-space:nowrap}
    #zuneCampaignPanel .nc-pill.sent{background:#24784c30;color:#8ce0ad}
    #zuneCampaignPanel .nc-pill.failed,#zuneCampaignPanel .nc-pill.dead_letter{background:#b842422b;color:#ffaaaa}
    #zuneCampaignPanel .nc-channel-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 0;border-bottom:1px solid var(--nc-line)}
    #zuneCampaignPanel .nc-channel-row strong{display:block;font-size:12px}
    #zuneCampaignPanel .nc-channel-row small{display:block;color:var(--muted);font-size:10px;margin-top:3px}
    #zuneCampaignPanel .nc-toggle{min-width:68px;border:1px solid var(--nc-line);border-radius:30px;padding:7px 10px;background:#ffffff08;color:var(--text);font-size:10px;font-weight:800}
    #zuneCampaignPanel .nc-toggle[aria-pressed="true"]{background:#1d6849;color:#fff}
    #zuneCampaignPanel .nc-note{font-size:10px;line-height:1.6;color:var(--muted);margin-top:12px}
    @media(max-width:650px){#zuneCampaignPanel .nc-stats{grid-template-columns:repeat(2,minmax(0,1fr))}#zuneCampaignPanel .nc-form-grid{grid-template-columns:1fr}#zuneCampaignPanel .nc-head{display:block}#zuneCampaignPanel .nc-actions>*{width:100%}}
   </style>
   <div class="nc-head"><div><span class="nc-eyebrow">ZUNE COMMUNICATION CENTER</span><h3>Campaigns & Delivery</h3><p>Matangazo ya Marketplace, ufuatiliaji wa delivery na mipangilio ya njia za arifa.</p></div><button class="secondary-btn" id="zuneCampaignRefresh" type="button">↻ Sasisha taarifa</button></div>
   <div class="nc-stats">
    <article class="nc-stat"><small>Kampeni</small><strong id="ncTotal">—</strong></article>
    <article class="nc-stat"><small>Zinazosubiri</small><strong id="ncQueued">—</strong></article>
    <article class="nc-stat"><small>Zilizotumwa</small><strong id="ncSent">—</strong></article>
    <article class="nc-stat"><small>Zilizoshindwa</small><strong id="ncFailed">—</strong></article>
   </div>
   <div class="nc-tabs" role="tablist">
    <button type="button" data-nc-tab="campaign" aria-selected="true">Tengeneza kampeni</button>
    <button type="button" data-nc-tab="delivery" aria-selected="false">Delivery logs</button>
    <button type="button" data-nc-tab="channels" aria-selected="false">Njia za arifa</button>
   </div>
   <section class="nc-pane" data-nc-pane="campaign">
    <form id="zuneCampaignForm" class="notice-box" style="display:grid;gap:12px">
     <div class="nc-form-grid">
      <div class="nc-field"><label for="zuneCampaignName">Jina la kampeni</label><input id="zuneCampaignName" required minlength="2" maxlength="160" placeholder="Mfano: Taarifa ya huduma mpya"></div>
      <div class="nc-field"><label for="zuneCampaignAudience">Walengwa</label><select id="zuneCampaignAudience"><option value="all">Watumiaji wote hai</option><option value="buyer">Wateja</option><option value="vendor">Sellers</option><option value="driver">Madereva</option><option value="admin">Admins</option><option value="custom">Custom audience</option></select></div>
      <div class="nc-field"><label for="zuneCampaignSmartAudience">Smart audience suggestion</label><select id="zuneCampaignSmartAudience"><option value="none">Hakuna — chagua mwenyewe</option><option value="new_buyers">Wateja wapya (siku 30)</option><option value="verified_sellers">Sellers waliothibitishwa</option><option value="new_sellers">Sellers wapya (siku 30)</option><option value="verified_all">Akaunti zote zilizothibitishwa</option></select></div>
      <div class="nc-field"><label for="zuneCampaignVerification">Verification status</label><select id="zuneCampaignVerification"><option value="all">Zote</option><option value="verified">Zilizothibitishwa</option><option value="unverified">Zisizothibitishwa</option></select></div>
      <div class="nc-field"><label for="zuneCampaignJoined">Muda wa kujiunga</label><select id="zuneCampaignJoined"><option value="all">Muda wote</option><option value="30">Siku 30 zilizopita</option><option value="90">Siku 90 zilizopita</option><option value="older90">Zaidi ya siku 90</option></select></div>
      <div class="nc-field" id="ncCustomAudienceField" style="display:none;grid-column:1/-1"><label for="zuneCampaignCustomAudience">Custom audience (email au User ID, moja kwa kila mstari)</label><textarea id="zuneCampaignCustomAudience" maxlength="12000" placeholder="buyer@example.com&#10;UUID ya akaunti"></textarea><small class="nc-help">Kwa usalama, tumia emails pekee au User IDs pekee kwenye orodha moja. Mfumo utaonyesha idadi halisi kabla ya kutuma.</small></div>
      <div class="nc-field"><label for="zuneCampaignTitleSw">Kichwa (Kiswahili)</label><input id="zuneCampaignTitleSw" required maxlength="180" placeholder="Kichwa cha taarifa"></div>
      <div class="nc-field"><label for="zuneCampaignTitleEn">Title (English)</label><input id="zuneCampaignTitleEn" required maxlength="180" placeholder="Notification title"></div>
      <div class="nc-field"><label for="zuneCampaignBodySw">Ujumbe (Kiswahili)</label><textarea id="zuneCampaignBodySw" required maxlength="5000" placeholder="Andika ujumbe..."></textarea></div>
      <div class="nc-field"><label for="zuneCampaignBodyEn">Message (English)</label><textarea id="zuneCampaignBodyEn" required maxlength="5000" placeholder="Write the message..."></textarea></div>
      <div class="nc-field"><label>Njia za kutuma</label><div class="nc-channels">
       <label class="nc-channel"><input type="checkbox" name="zuneCampaignChannel" value="in_app" checked> In-app</label>
       <label class="nc-channel"><input type="checkbox" name="zuneCampaignChannel" value="push"> Push</label>
       <label class="nc-channel"><input type="checkbox" name="zuneCampaignChannel" value="email"> Email</label>
      </div><small class="nc-help">Chagua njia moja au zaidi. Push hutumia FCM; Email hutumia SMTP.</small></div>
      <div class="nc-field"><label for="zuneCampaignPriority">Kipaumbele</label><select id="zuneCampaignPriority"><option value="normal">Kawaida</option><option value="low">Chini</option><option value="high">Juu</option><option value="critical">Muhimu sana</option></select></div>
      <div class="nc-field"><label for="zuneCampaignSchedule">Panga muda wa kutuma (hiari)</label><input id="zuneCampaignSchedule" type="datetime-local"><small class="nc-help">Acha wazi kutuma mara moja. Kampeni iliyopangwa itaingia foleni hadi muda wake ufike.</small></div>
      <div class="nc-field" style="grid-column:1/-1"><label for="zuneCampaignActionUrl">Kiungo cha kufunguliwa (hiari)</label><input id="zuneCampaignActionUrl" type="url" placeholder="https://mrnehemiah.github.io/ au /orders.html"></div>
     </div>
     <p id="zuneCampaignNotice" role="status" aria-live="polite">Kabla ya kutuma, mfumo utakagua walengwa na kuomba uthibitisho.</p>
     <div class="nc-actions"><button class="secondary-btn" id="zuneCampaignProcess" type="button">Endesha foleni sasa</button><button class="primary-btn" id="zuneCampaignSubmit" type="submit">Kagua na tuma kampeni</button></div>
    </form>
    <div style="margin-top:18px"><h4 style="font-size:12px">Historia ya kampeni</h4><div class="nc-table-wrap"><table><thead><tr><th>KAMPENI</th><th>WALENGWA</th><th>HALI</th><th>ILIANZISHWA</th></tr></thead><tbody id="zuneCampaignRows"><tr><td colspan="4" class="empty-state">Inapakia...</td></tr></tbody></table></div></div>
    <p class="nc-note">Arifa za Admin zinabaki kwenye Admin Inbox tofauti. Kampeni za Marketplace zinaweza kutumwa sasa au kupangwa kwa muda maalumu.</p>
   </section>
   <section class="nc-pane" data-nc-pane="delivery" hidden>
    <div class="nc-head"><div><h4 style="font-size:13px;margin:0">Ufuatiliaji wa ujumbe</h4><p>Matokeo ya Email/queue pamoja na kila kifaa kilichopokea au kukataa Push.</p></div><button class="secondary-btn" id="ncRefreshLogs" type="button">↻ Sasisha logs</button></div>
    <div class="nc-table-wrap"><table><thead><tr><th>CHANNEL</th><th>HALI</th><th>PROVIDER / KIFAA</th><th>REJEA</th><th>MAELEZO</th><th>TAREHE</th></tr></thead><tbody id="ncDeliveryRows"><tr><td colspan="6" class="empty-state">Inapakia logs...</td></tr></tbody></table></div>
   </section>
   <section class="nc-pane" data-nc-pane="channels" hidden>
    <h4 style="font-size:13px;margin:0 0 5px">Udhibiti wa njia</h4><p class="nc-help">Zima au washa njia nzima ya kutuma. Mapendeleo binafsi ya mtumiaji bado yanaheshimiwa.</p>
    <div id="ncChannelSettings"><p class="empty-state">Inapakia mipangilio...</p></div>
   </section>`;
  section.appendChild(panel);
  panel.addEventListener('click',event=>{
   const tab=event.target.closest('[data-nc-tab]');
   if(tab){panel.querySelectorAll('[data-nc-tab]').forEach(x=>x.setAttribute('aria-selected',String(x===tab)));panel.querySelectorAll('[data-nc-pane]').forEach(x=>x.hidden=x.dataset.ncPane!==tab.dataset.ncTab);}
   const toggle=event.target.closest('[data-nc-channel]');
   if(toggle)toggleChannel(toggle.dataset.ncChannel,toggle.getAttribute('aria-pressed')!=='true',toggle);
  });
  $('zuneCampaignRefresh')?.addEventListener('click',load);
  $('ncRefreshLogs')?.addEventListener('click',loadLogs);
  $('zuneCampaignProcess')?.addEventListener('click',processQueue);
  $('zuneCampaignForm')?.addEventListener('submit',createCampaign);
  $('zuneCampaignAudience')?.addEventListener('change',event=>{const field=$('ncCustomAudienceField');if(field)field.style.display=event.target.value==='custom'?'grid':'none';});
  $('zuneCampaignSmartAudience')?.addEventListener('change',event=>{
   const presets={
    new_buyers:{role:'buyer',verification:'all',joined:'30'},
    verified_sellers:{role:'vendor',verification:'verified',joined:'all'},
    new_sellers:{role:'vendor',verification:'all',joined:'30'},
    verified_all:{role:'all',verification:'verified',joined:'all'}
   };
   const preset=presets[event.target.value];if(!preset)return;
   $('zuneCampaignAudience').value=preset.role;
   $('zuneCampaignVerification').value=preset.verification;
   $('zuneCampaignJoined').value=preset.joined;
   const field=$('ncCustomAudienceField');if(field)field.style.display='none';
  });
  mounted=true;load();
 }

 async function adminSession(){
  const client=db();if(!client)throw new Error('Supabase haijaunganishwa.');
  if(window.ZUNE_AUTH_READY)await window.ZUNE_AUTH_READY;
  const {data:{user},error}=await client.auth.getUser();
  if(error||!user)throw new Error('Tafadhali ingia tena kwenye akaunti ya Admin.');
  const {data:profile,error:profileError}=await client.from('profiles').select('role,account_status,removed_at').eq('id',user.id).maybeSingle();
  if(profileError||profile?.role !== 'admin'||profile.removed_at||(profile.account_status&&profile.account_status!=='active'))throw new Error('Ruhusa ya Admin haiwezi kuthibitishwa.');
  return {client,user};
 }

 async function load(){
  if(!mounted)mount();
  try{
   const {client}=await adminSession();
   const [campaigns,queue,sent,failed]=await Promise.all([
    client.from('notification_campaigns').select('id,name,status,recipient_count,created_at').order('created_at',{ascending:false}).limit(50),
    client.from('notification_outbox').select('id',{count:'exact',head:true}).in('status',['queued','sending']),
    client.from('notification_outbox').select('id',{count:'exact',head:true}).eq('status','sent'),
    client.from('notification_outbox').select('id',{count:'exact',head:true}).in('status',['failed','dead_letter'])
   ]);
   for(const result of [campaigns,queue,sent,failed])if(result.error)throw result.error;
   $('ncTotal').textContent=String(campaigns.data?.length??0);
   $('ncQueued').textContent=String(queue.count??0);
   $('ncSent').textContent=String(sent.count??0);
   $('ncFailed').textContent=String(failed.count??0);
   $('zuneCampaignRows').innerHTML=campaigns.data?.length?campaigns.data.map(c=>`<tr><td><strong>${esc(c.name)}</strong><br><small>${esc(c.id)}</small></td><td>${Number(c.recipient_count)||0}</td><td><span class="nc-pill ${esc(c.status)}">${esc(statusLabel(c.status))}</span></td><td>${esc(date(c.created_at))}</td></tr>`).join(''):'<tr><td colspan="4" class="empty-state">Hakuna kampeni bado.</td></tr>';
   await Promise.all([loadChannels(client),loadLogs(client)]);
  }catch(error){
   if($('zuneCampaignRows'))$('zuneCampaignRows').innerHTML=`<tr><td colspan="4" class="empty-state">${esc(error.message||error)}</td></tr>`;
   notice('Imeshindikana kupakia Notification Center: '+(error.message||error),'error');
  }
 }

 async function loadChannels(existingClient){
  const client=existingClient|| (await adminSession()).client;
  const {data,error}=await client.from('notification_channel_settings').select('channel,enabled,updated_at').order('channel');
  if(error)throw error;
  const labels={in_app:['In-app','Arifa ndani ya Marketplace'],push:['Push (FCM)','Arifa kwenye kifaa hata app ikiwa imefungwa'],email:['Email (SMTP)','Ujumbe kupitia barua pepe']};
  $('ncChannelSettings').innerHTML=(data||[]).map(row=>`<div class="nc-channel-row"><div><strong>${labels[row.channel]?.[0]||esc(row.channel)}</strong><small>${labels[row.channel]?.[1]||''} · ${row.enabled?'Imewezeshwa':'Imezimwa'}</small></div><button class="nc-toggle" type="button" data-nc-channel="${esc(row.channel)}" aria-pressed="${String(!!row.enabled)}">${row.enabled?'WASHA':'ZIMA'}</button></div>`).join('')||'<p class="empty-state">Hakuna mipangilio ya channel.</p>';
 }

 async function toggleChannel(channel,enabled,button){
  if(button)button.disabled=true;
  try{
   const {client,user}=await adminSession();
   const {error}=await client.from('notification_channel_settings').update({enabled,updated_by:user.id,updated_at:new Date().toISOString()}).eq('channel',channel);
   if(error)throw error;
   await loadChannels(client);
   notice('Mpangilio wa '+channel+' umehifadhiwa.','success');
  }catch(error){notice('Imeshindikana kubadilisha channel: '+(error.message||error),'error');if(button)button.disabled=false;}
 }

 async function loadLogs(existingClient){
  const body=$('ncDeliveryRows');if(!body)return;
  try{
   const client=existingClient||(await adminSession()).client;
   const [queueLogs,pushLogs]=await Promise.all([
    client.from('notification_delivery_logs').select('id,outbox_id,channel,provider,status,error_code,error_message,attempt,attempted_at').order('attempted_at',{ascending:false}).limit(100),
    client.from('zune_push_delivery_logs').select('id,notification_id,outbox_id,platform,status,provider_message_id,provider_status,error_code,error_message,created_at').order('created_at',{ascending:false}).limit(100)
   ]);
   if(queueLogs.error)throw queueLogs.error;
   if(pushLogs.error)throw pushLogs.error;
   const rows=[
    ...(queueLogs.data||[]).map(x=>({channel:x.channel,status:x.status,provider:x.provider,ref:x.outbox_id,detail:x.error_message||x.error_code||('Jaribio '+x.attempt),at:x.attempted_at})),
    ...(pushLogs.data||[]).map(x=>({channel:'push',status:x.status,provider:'FCM · '+x.platform,ref:x.notification_id||x.outbox_id,detail:x.error_message||x.provider_message_id||x.error_code||'—',at:x.created_at}))
   ].sort((a,b)=>new Date(b.at)-new Date(a.at)).slice(0,150);
   body.innerHTML=rows.length?rows.map(x=>`<tr><td>${esc(x.channel)}</td><td><span class="nc-pill ${esc(x.status)}">${esc(statusLabel(x.status))}</span></td><td>${esc(x.provider)}</td><td><small>${esc(x.ref||'—')}</small></td><td>${esc(x.detail||'—')}</td><td>${esc(date(x.at))}</td></tr>`).join(''):'<tr><td colspan="6" class="empty-state">Hakuna delivery logs bado.</td></tr>';
  }catch(error){body.innerHTML=`<tr><td colspan="6" class="empty-state">${esc(error.message||error)}</td></tr>`;}
 }

 async function processQueue(){
  const button=$('zuneCampaignProcess');if(busy)return;busy=true;if(button){button.disabled=true;button.textContent='Inachakata...';}
  try{
   const {client}=await adminSession();
   const {data,error}=await client.functions.invoke('zune-notification-worker',{body:{limit:20}});
   if(error)throw error;
   notice(`Foleni imechakatwa. Zilizokubaliwa: ${data?.sent??0}; zilizoshindwa/kurudia: ${data?.failed??0}; zilizorukwa: ${data?.skipped??0}.`,'success');
   await load();
  }catch(error){notice('Worker haijafanikiwa: '+(error.message||error),'error');}
  finally{busy=false;if(button){button.disabled=false;button.textContent='Endesha foleni sasa';}}
 }

 async function createCampaign(event){
  event.preventDefault();if(busy)return;busy=true;
  const button=$('zuneCampaignSubmit');if(button){button.disabled=true;button.textContent='Inaandaa...';}
  let campaignId=null;
  try{
   const {client,user}=await adminSession();
   const role=$('zuneCampaignAudience').value;
   const verification=$('zuneCampaignVerification')?.value||'all';
   const joined=$('zuneCampaignJoined')?.value||'all';
   let query=client.from('profiles').select('id,email,role').eq('account_status','active').is('removed_at',null);
   let targetType=null;
   if(role==='custom'){
    const entries=[...new Set(($('zuneCampaignCustomAudience')?.value||'').split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean))];
    if(!entries.length)throw new Error('Weka email au User ID za walengwa wa Custom Audience.');
    const emails=entries.filter(x=>x.includes('@'));
    const ids=entries.filter(x=>!x.includes('@'));
    if(emails.length&&ids.length)throw new Error('Usichanganye emails na User IDs kwenye orodha moja. Tumia aina moja.');
    targetType=emails.length?'email':'id';
    query=query.in(targetType,entries);
   }else if(role!=='all')query=query.eq('role',role);
   if(verification==='verified')query=query.eq('is_verified',true);
   if(verification==='unverified')query=query.eq('is_verified',false);
   if(joined==='30'||joined==='90')query=query.gte('created_at',new Date(Date.now()-Number(joined)*86400000).toISOString());
   if(joined==='older90')query=query.lt('created_at',new Date(Date.now()-90*86400000).toISOString());
   const {data:profiles,error:audienceError}=await query;
   if(audienceError)throw audienceError;
   const recipients=profiles||[];
   if(!recipients.length)throw new Error('Hakuna walengwa hai katika kundi hili.');
   const selected=selectedChannels();if(!selected.length)throw new Error('Chagua angalau njia moja ya kutuma.');
   const {data:channelRows,error:channelError}=await client.from('notification_channel_settings').select('channel,enabled').in('channel',selected);
   if(channelError)throw channelError;
   const enabledChannels=new Set((channelRows||[]).filter(x=>x.enabled).map(x=>x.channel));
   const disabledChannels=selected.filter(channel=>!enabledChannels.has(channel));
   const channels=selected.filter(channel=>enabledChannels.has(channel));
   if(!channels.length)throw new Error('Njia zote ulizochagua zimezimwa na Admin. Washa angalau channel moja.');
   if(channels.includes('email')&&recipients.some(r=>!r.email))throw new Error('Baadhi ya walengwa hawana email. Ondoa Email au kamilisha email zao kwanza.');
   const name=$('zuneCampaignName').value.trim(),titleSw=$('zuneCampaignTitleSw').value.trim(),titleEn=$('zuneCampaignTitleEn').value.trim();
   const bodySw=$('zuneCampaignBodySw').value.trim(),bodyEn=$('zuneCampaignBodyEn').value.trim(),priority=$('zuneCampaignPriority').value;
   const url=actionUrl($('zuneCampaignActionUrl').value);
   const scheduleValue=$('zuneCampaignSchedule')?.value||'';
   const scheduledAt=scheduleValue?new Date(scheduleValue).toISOString():null;
   if(scheduledAt&&new Date(scheduledAt).getTime()<=Date.now())throw new Error('Muda wa kampeni lazima uwe mbele ya muda wa sasa.');
   const review=`Kampeni: ${name}\nWalengwa: ${recipients.length}\nAudience: ${role}${targetType?' ('+targetType+')':''}\nVerification: ${verification}\nJoined: ${joined}\nNjia: ${channels.join(', ')}\nZilizozimwa: ${disabledChannels.length?disabledChannels.join(', '):'Hakuna'}\nKipaumbele: ${priority}\nMuda: ${scheduledAt?date(scheduledAt):'Tuma sasa'}\nKiungo: ${url||'Hakuna'}\n\n${titleSw}\n${bodySw}\n\n${titleEn}\n${bodyEn}\n\nThibitisha walengwa na uidhinishe kutuma?`;
   if(!window.confirm(review))return;
   notice('Inahifadhi kampeni na kuandaa ujumbe...','info');
   const now=new Date().toISOString();
   const {data:campaign,error:campaignError}=await client.from('notification_campaigns').insert({
    name,campaign_kind:'broadcast',status:scheduledAt?'scheduled':'queued',channels,priority,audience:{role,target_type:targetType,verification,joined,smart_suggestion:$('zuneCampaignSmartAudience')?.value||'none'},content:{title_sw:titleSw,title_en:titleEn,body_sw:bodySw,body_en:bodyEn,action_url:url},
    scheduled_at:scheduledAt,recipient_count:recipients.length,idempotency_key:crypto.randomUUID(),created_by:user.id,approved_by:user.id,approved_at:now,started_at:scheduledAt?null:now
   }).select('id').single();
   if(campaignError)throw campaignError;campaignId=campaign.id;
   const inAppRows=[],outboxRows=[];
   for(const recipient of recipients){
    for(const channel of channels){
     const dedupeKey=campaign.id+':'+recipient.id+':'+channel;
     if(channel==='in_app'){
      const skipPush=!channels.includes('push');
      const payload={email:recipient.email,title_sw:titleSw,title_en:titleEn,body_sw:bodySw,body_en:bodyEn,priority,action_url:url,skip_push:skipPush};
      if(!scheduledAt){
       inAppRows.push({user_id:recipient.id,type:'broadcast',title_sw:titleSw,title_en:titleEn,body_sw:bodySw,body_en:bodyEn,action_url:url,data:{campaign_id:campaign.id,priority,dedupe_key:dedupeKey,skip_push:skipPush}});
      }else{
       outboxRows.push({campaign_id:campaign.id,user_id:recipient.id,channel:'in_app',locale:'sw',payload,status:'queued',attempts:0,max_attempts:5,next_attempt_at:scheduledAt,dedupe_key:dedupeKey});
      }
     }else if(channel==='push'&&channels.includes('in_app')){
      // The in-app notification row also dispatches the selected Push channel.
      // Do not create a second row/outbox item for the same campaign recipient.
      continue;
     }else{
      outboxRows.push({campaign_id:campaign.id,user_id:recipient.id,channel,locale:'sw',payload:{email:recipient.email,title_sw:titleSw,title_en:titleEn,body_sw:bodySw,body_en:bodyEn,priority,action_url:url},status:'queued',attempts:0,max_attempts:5,next_attempt_at:scheduledAt||now,dedupe_key:dedupeKey});
     }
    }
   }
   for(let i=0;i<inAppRows.length;i+=100){
    const {error}=await client.from('notifications').insert(inAppRows.slice(i,i+100));if(error)throw error;
   }
   for(let i=0;i<outboxRows.length;i+=100){
    const {error}=await client.from('notification_outbox').upsert(outboxRows.slice(i,i+100),{onConflict:'dedupe_key',ignoreDuplicates:true});if(error)throw error;
   }
   if(!outboxRows.length){
    const {error}=await client.from('notification_campaigns').update({status:'completed',completed_at:now}).eq('id',campaign.id);
    if(error)throw error;
   }
   $('zuneCampaignForm').reset();
   notice(`Kampeni ${scheduledAt?'imepangwa':'imehifadhiwa'}: walengwa ${recipients.length}; in-app sasa ${inAppRows.length}; foleni ${outboxRows.length}. ${scheduledAt?'Worker itaanza kutuma muda uliopangwa.':'Foleni ya Push/Email itaendelea kuchakatwa.'}`,'success');
   await load();
  }catch(error){
   if(campaignId){try{const {client}=await adminSession();await client.from('notification_campaigns').update({status:'failed'}).eq('id',campaignId);}catch{}}
   notice('Hitilafu: '+(error.message||error),'error');
  }finally{busy=false;if(button){button.disabled=false;button.textContent='Kagua na tuma kampeni';}}
 }

 document.addEventListener('DOMContentLoaded',mount);
 document.addEventListener('zune:page-changed',event=>{if(event.detail?.page==='notifications')mount();});
 window.ZUNE_NOTIFICATION_CAMPAIGNS={load,mount,loadLogs,processQueue};
})();