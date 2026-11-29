(() => {
 'use strict';
 const $ = (id) => document.getElementById(id);
 const esc = (v) => window.ZUNE_LAYOUT?.esc(String(v ?? '')) ?? String(v ?? '');
 const db = () => window.ZUNE_CORE?.db();
 let initialized = false;

 function mount() {
  const section = document.querySelector('[data-section="notifications"]');
  if (!section || $('zuneCampaignPanel')) return;
  const panel = document.createElement('section');
  panel.id = 'zuneCampaignPanel';
  panel.className = 'panel';
  panel.style.marginTop = '18px';
  panel.innerHTML = `
   <div class="notification-inbox-head">
    <div><span class="notification-eyebrow">BROADCAST MANAGER</span><h3>Broadcast Notifications</h3>
    <p>Tengeneza kampeni ya taarifa kwa kundi maalum la watumiaji.</p></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="secondary-btn" id="zuneCampaignRefresh" type="button">↻ Sasisha</button><button class="primary-btn" id="zuneCampaignProcess" type="button">Endesha foleni</button></div>
   </div>
   <div class="notification-stats">
    <article><small>Kampeni zote</small><strong id="zuneCampaignTotal">—</strong></article>
    <article><small>Zinazosubiri</small><strong id="zuneCampaignQueued">—</strong></article>
    <article><small>Zilizokamilika</small><strong id="zuneCampaignDone">—</strong></article>
    <article><small>Ujumbe ulioshindwa</small><strong id="zuneCampaignFailed">—</strong></article>
   </div>
   <form id="zuneCampaignForm" class="notice-box" style="display:grid;gap:12px">
    <div class="form-grid">
     <div class="form-field"><label for="zuneCampaignName">Jina la kampeni</label><input id="zuneCampaignName" required minlength="2" maxlength="160" placeholder="Mfano: Taarifa ya huduma mpya"></div>
     <div class="form-field"><label for="zuneCampaignAudience">Walengwa</label><select id="zuneCampaignAudience"><option value="all">Aina zote za akaunti</option><option value="buyer">Wateja</option><option value="vendor">Sellers</option><option value="driver">Madereva</option><option value="admin">Admins</option></select></div>
     <div class="form-field"><label for="zuneCampaignTitleSw">Kichwa (Kiswahili)</label><input id="zuneCampaignTitleSw" required maxlength="180"></div>
     <div class="form-field"><label for="zuneCampaignTitleEn">Title (English)</label><input id="zuneCampaignTitleEn" required maxlength="180"></div>
     <div class="form-field"><label for="zuneCampaignBodySw">Ujumbe (Kiswahili)</label><textarea id="zuneCampaignBodySw" required maxlength="5000"></textarea></div>
     <div class="form-field"><label for="zuneCampaignBodyEn">Message (English)</label><textarea id="zuneCampaignBodyEn" required maxlength="5000"></textarea></div>
     <div class="form-field"><label for="zuneCampaignChannels">Njia za kutuma</label><select id="zuneCampaignChannels" multiple size="3"><option value="in_app" selected>In-app</option><option value="email">Email</option><option value="push">Push</option></select><small>Shikilia Ctrl/Command kuchagua zaidi ya moja.</small></div>
     <div class="form-field"><label for="zuneCampaignPriority">Kipaumbele</label><select id="zuneCampaignPriority"><option value="normal">Kawaida</option><option value="low">Chini</option><option value="high">Juu</option><option value="critical">Muhimu sana</option></select></div>
    </div>
    <p id="zuneCampaignNotice" role="status" aria-live="polite">Kabla ya kutuma, mfumo utaonyesha idadi ya walengwa na kuomba uthibitisho.</p>
    <div style="display:flex;justify-content:flex-end"><button class="primary-btn" id="zuneCampaignSubmit" type="submit">Kagua na tengeneza kampeni</button></div>
   </form>
   <div style="overflow-x:auto;margin-top:18px"><table class="notification-table"><thead><tr><th>KAMPENI</th><th>WALENGWA</th><th>HALI</th><th>ILIANZISHWA</th></tr></thead><tbody id="zuneCampaignRows"><tr><td colspan="4" class="empty-state">Inapakia…</td></tr></tbody></table></div>
   <p class="notification-footnote">In-app huingizwa moja kwa moja kwenye Notification Center. Email na Push huwekwa kwenye foleni salama; usambazaji wake unasubiri worker ya delivery kuunganishwa.</p>
  `;
  section.appendChild(panel);
  $('zuneCampaignRefresh')?.addEventListener('click', load);\n  $('zuneCampaignProcess')?.addEventListener('click', processQueue);
  $('zuneCampaignForm')?.addEventListener('submit', createCampaign);
  initialized = true;
  load();
 }

 async function adminSession() {
  const client = db();
  if (!client) throw new Error('Supabase haijaunganishwa.');
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) throw new Error('Tafadhali ingia tena kwenye akaunti ya Admin.');
  const { data: profile, error: profileError } = await client.from('profiles').select('role,account_status,removed_at').eq('id', user.id).maybeSingle();
  if (profileError || profile?.role !== 'admin' || profile.removed_at || (profile.account_status && profile.account_status !== 'active')) {
   throw new Error('Ruhusa ya Admin haiwezi kuthibitishwa.');
  }
  const { data: aal, error: aalError } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aalError || aal?.currentLevel !== 'aal2') throw new Error('Thibitisha MFA (AAL2) kabla ya kusimamia kampeni.');
  return { client, user };
 }

 async function load() {
  mount();
  const client = db();
  if (!client) return;
  try {
   const [campaigns, queued, sent, failed] = await Promise.all([
    client.from('notification_campaigns').select('id,name,status,recipient_count,created_at').order('created_at',{ascending:false}).limit(50),
    client.from('notification_outbox').select('id',{count:'exact',head:true}).in('status',['queued','sending']),
    client.from('notification_outbox').select('id',{count:'exact',head:true}).eq('status','sent'),
    client.from('notification_outbox').select('id',{count:'exact',head:true}).in('status',['failed','dead_letter'])
   ]);
   for (const r of [campaigns,queued,sent,failed]) if (r.error) throw r.error;
   $('zuneCampaignTotal').textContent = String(campaigns.data?.length ?? 0);
   $('zuneCampaignQueued').textContent = String(queued.count ?? 0);
   $('zuneCampaignDone').textContent = String(sent.count ?? 0);
   $('zuneCampaignFailed').textContent = String(failed.count ?? 0);
   $('zuneCampaignRows').innerHTML = campaigns.data?.length ? campaigns.data.map(c => `<tr><td><strong>${esc(c.name)}</strong><br><small>${esc(c.id)}</small></td><td>${Number(c.recipient_count)||0}</td><td><span class="notification-pill">${esc(c.status)}</span></td><td>${esc(new Date(c.created_at).toLocaleString('sw-TZ'))}</td></tr>`).join('') : '<tr><td colspan="4" class="empty-state">Hakuna kampeni bado.</td></tr>';
  } catch (e) {
   $('zuneCampaignRows').innerHTML = `<tr><td colspan="4" class="empty-state">${esc(e.message)}</td></tr>`;
  }
 }

 async function processQueue() {\n  const button=$('zuneCampaignProcess'); const notice=$('zuneCampaignNotice'); button.disabled=true;\n  try { const {client}=await adminSession(); const {data,error}=await client.functions.invoke('zune-notification-worker',{body:{limit:20}}); if(error) throw error; notice.textContent=\`Foleni imechakatwa. Zilizotumwa: \${data?.sent??0}; zilizoshindwa/kurudia: \${data?.failed??0}; zilizorukwa: \${data?.skipped??0}.\`; await load(); }\n  catch(e){notice.textContent='Worker haijafanikiwa: '+(e.message||e)+' (hakikisha Edge Function ime-deployiwa).';}\n  finally{button.disabled=false;}\n }\n\n async function createCampaign(event) {
  event.preventDefault();
  const button = $('zuneCampaignSubmit');
  const notice = $('zuneCampaignNotice');
  button.disabled = true;
  try {
   const { client, user } = await adminSession();
   const role = $('zuneCampaignAudience').value;
   const { data: profiles, error: audienceError } = await (role === 'all'
    ? client.from('profiles').select('id,email,role').is('removed_at',null)
    : client.from('profiles').select('id,email,role').eq('role',role).is('removed_at',null));
   if (audienceError) throw audienceError;
   const recipients = profiles || [];
   if (!recipients.length) throw new Error('Hakuna walengwa hai katika kundi hili.');
   const channels = [...$('zuneCampaignChannels').selectedOptions].map(o=>o.value);
   if (!channels.length) throw new Error('Chagua angalau njia moja ya kutuma.');
   if (channels.includes('email') && recipients.some(r=>!r.email)) {
    throw new Error('Baadhi ya walengwa hawana email iliyohifadhiwa. Rekebisha kundi au anwani kabla ya kuendelea.');
   }
   const campaignName = $('zuneCampaignName').value.trim();
   const titleSw = $('zuneCampaignTitleSw').value.trim();
   const titleEn = $('zuneCampaignTitleEn').value.trim();
   const bodySw = $('zuneCampaignBodySw').value.trim();
   const bodyEn = $('zuneCampaignBodyEn').value.trim();
   const priority = $('zuneCampaignPriority').value;
   const key = crypto.randomUUID();
   const review = `Kampeni: ${campaignName}\nWalengwa: ${recipients.length}\nNjia: ${channels.join(', ')}\nKipaumbele: ${priority}\n\nKichwa: ${titleSw}\n${bodySw}\n\nTitle: ${titleEn}\n${bodyEn}\n\nEndelea?`;
   if (!window.confirm(review)) return;
   notice.textContent = 'Inahifadhi kampeni na kuandaa foleni…';
   const { data: campaign, error: campaignError } = await client.from('notification_campaigns').insert({
    name: campaignName, campaign_kind:'broadcast', status:'queued', channels, priority,
    audience:{role}, content:{title_sw:titleSw,title_en:titleEn,body_sw:bodySw,body_en:bodyEn},
    recipient_count:recipients.length, idempotency_key:key, created_by:user.id, approved_by:user.id, approved_at:new Date().toISOString(), started_at:new Date().toISOString()
   }).select('id').single();
   if (campaignError) throw campaignError;
   const rows = [];
   for (const recipient of recipients) {
    for (const channel of channels) {
     const dedupeKey = `${campaign.id}:${recipient.id}:${channel}`;
     if (channel === 'in_app') {
      rows.push({ kind:'in_app', value:{user_id:recipient.id,type:'broadcast',title_sw:titleSw,title_en:titleEn,body_sw:bodySw,body_en:bodyEn,action_url:null,data:{campaign_id:campaign.id,priority}} ,dedupeKey });
     } else {
      rows.push({ kind:'outbox', value:{campaign_id:campaign.id,user_id:recipient.id,channel,locale:'sw',payload:{email:recipient.email,title_sw:titleSw,title_en:titleEn,body_sw:bodySw,body_en:bodyEn,priority},status:'queued',attempts:0,max_attempts:5,next_attempt_at:new Date().toISOString(),dedupe_key:dedupeKey},dedupeKey });
     }
    }
   }
   for (let i=0;i<rows.length;i+=100) {
    const batch=rows.slice(i,i+100);
    const inApp=batch.filter(x=>x.kind==='in_app').map(x=>x.value);
    const outbox=batch.filter(x=>x.kind==='outbox').map(x=>x.value);
    if(inApp.length){const {error}=await client.from('notifications').insert(inApp);if(error)throw error;}
    if(outbox.length){const {error}=await client.from('notification_outbox').upsert(outbox,{onConflict:'dedupe_key',ignoreDuplicates:true});if(error)throw error;}
   }
   notice.textContent = `Kampeni imehifadhiwa. Walengwa: ${recipients.length}. In-app imetumwa kwenye inbox; Email/Push ziko kwenye foleni na zinasubiri delivery worker.`;
   $('zuneCampaignForm').reset();
   await load();
  } catch (e) {
   notice.textContent = 'Hitilafu: ' + (e.message || e);
  } finally { button.disabled = false; }
 }

 document.addEventListener('DOMContentLoaded', mount);
 document.addEventListener('zune:page-changed', e => { if(e.detail?.page==='notifications') mount(); });
 window.ZUNE_NOTIFICATION_CAMPAIGNS = { load, mount };
})();