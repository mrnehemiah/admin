(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const client = () => window.ZUNE_CORE?.db?.() || window.zuneSupabase;
  const state = { rows: [], editing: null, busy: false, previewId: null, activeThemeId: null, activeDeployments: {} };
  const allowedAudiences = ['customer', 'seller'];
  const surfaces = {marketplace:'Marketplace nzima',storefront:'Muonekano wa maduka',product:'Bidhaa na product cards',seller_dashboard:'ZUNE ACTS · Seller Dashboard',admin_dashboard:'ZUNE Admin Dashboard'};
  const surfaceAudience = surface => ['seller_dashboard','storefront'].includes(surface) ? 'seller' : 'customer';
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const toast = (message, type='info') => window.ZUNE_LAYOUT?.toast?.(message, type);
  const now = () => new Date().toISOString();
  const managerMeta = row => row?.config?.admin_manager || {};
  const metaOf = row => ({
    audience: managerMeta(row).audience || row?.config?.audience || row?.layout?.audience || 'customer',
    key: managerMeta(row).template_key || row?.config?.template_key || row?.config?.template_id || row?.layout?.template_key || row?.layout?.template_id || '',
    release: managerMeta(row).release_notes || row?.config?.release_notes || row?.layout?.release_notes || '',
    history: Array.isArray(managerMeta(row).history) ? managerMeta(row).history : [],
    surface: managerMeta(row).surface || (managerMeta(row).audience === 'seller' ? 'storefront' : 'marketplace')
  });
  const audienceLabel = value => value === 'seller' ? 'Seller Storefront' : 'Customer Marketplace';
  const themePresets = {classic:{primary:'#087a55',accent:'#d9b66c',page:'#f4f7f5',surface:'#ffffff',text:'#17251f',muted:'#74827a',radius:'16px',font:'Manrope',cards:'soft'},emerald:{primary:'#087a55',accent:'#f0c66d',page:'#f1f7f3',surface:'#ffffff',text:'#14251d',muted:'#6f8176',radius:'20px',font:'Manrope',cards:'elevated'},midnight:{primary:'#16243b',accent:'#8fd9c0',page:'#edf1f7',surface:'#ffffff',text:'#172033',muted:'#707d91',radius:'14px',font:'DM Sans',cards:'sharp'},luxury:{primary:'#242124',accent:'#c9a96e',page:'#f5f2ed',surface:'#fffdfa',text:'#272321',muted:'#857b70',radius:'8px',font:'Manrope',cards:'luxury'},minimal:{primary:'#30343b',accent:'#8b929c',page:'#f7f8fa',surface:'#ffffff',text:'#20242a',muted:'#858b94',radius:'10px',font:'DM Sans',cards:'flat'},boutique:{primary:'#713f5d',accent:'#d69aaf',page:'#fbf2f6',surface:'#ffffff',text:'#34212c',muted:'#8b7380',radius:'22px',font:'Manrope',cards:'elevated'},deals:{primary:'#b52c2c',accent:'#f0a33b',page:'#fff6ee',surface:'#ffffff',text:'#2b2020',muted:'#8c7470',radius:'12px',font:'DM Sans',cards:'bold'},stories:{primary:'#245b55',accent:'#d8b878',page:'#f3f5ef',surface:'#ffffff',text:'#202b27',muted:'#77827b',radius:'18px',font:'Manrope',cards:'editorial'} };
  function previewTheme(row){const v=row?.config?.admin_manager?.marketplace_theme||{};const legacy={catalog:'emerald',compact:'minimal',stories:'stories',minimal:'minimal',boutique:'boutique',editorial:'luxury',deals:'deals',showcase:'emerald',hero:'midnight',classic:'classic'};const key=v.preset||legacy[metaOf(row).key]||'classic';return {...(themePresets[key]||themePresets.classic),...v};}
  function storefrontPreview(t){const safe=(v,f)=>/^#[0-9a-f]{6}$/i.test(String(v))?v:f;const p=safe(t.primary,'#087a55'),a=safe(t.accent,'#d9b66c'),bg=safe(t.page,'#f4f7f5'),s=safe(t.surface,'#fff'),tx=safe(t.text,'#17251f'),m=safe(t.muted,'#74827a');const r=/^(8|10|12|14|16|18|20|22|24)px$/.test(t.radius)?t.radius:'16px';const f=['Manrope','DM Sans','Arial'].includes(t.font)?t.font:'Manrope';const shadow=t.cards==='elevated'?'0 8px 18px #0002':t.cards==='soft'?'0 3px 10px #0001':t.cards==='luxury'?'0 0 0 1px '+a:t.cards==='bold'?'0 5px 0 '+a:'none';return '<div class="storefront-sample" style="--sp:'+p+';--sa:'+a+';--sb:'+bg+';--ss:'+s+';--st:'+tx+';--sm:'+m+';--sr:'+r+';--sf:'+f+';--sh:'+shadow+'"><div class="sample-top"><b>Ⓩ ZUNE</b><span>♡　♧　☰</span></div><div class="sample-search">Tafuta bidhaa… <b>⌕</b></div><div class="sample-hero"><small>GUNDUA ZAIDI</small><strong>Nunua kwa<br>mtindo wako.</strong><span>Ofa na bidhaa mpya kila siku</span><button>Gundua sasa　→</button></div><div class="sample-section"><b>Makundi maarufu</b><div class="sample-chips"><i>Elektroniki</i><i>Fashion</i><i>Nyumbani</i></div></div><div class="sample-section"><div class="sample-row"><b>Bidhaa maarufu</b><small>Angalia zote →</small></div><div class="sample-products"><article><div class="sample-product-art">◈</div><small>SMART TECH</small><b>Wireless Headset</b><strong>TSh 45,000</strong></article><article><div class="sample-product-art second">✦</div><small>STYLE PICKS</small><b>Classic Sneakers</b><strong>TSh 68,000</strong></article></div></div><div class="sample-bottom"><span>⌂<small>Home</small></span><span>⌕<small>Tafuta</small></span><span>♡<small>Saved</small></span><span>♙<small>Akaunti</small></span></div></div>';}
  function surfacePreview(row){
    const surface=metaOf(row).surface,t=previewTheme(row),c=v=>/^#[0-9a-f]{6}$/i.test(String(v||""))?v:"#087a55",p=c(t.primary),a=c(t.accent),bg=c(t.page),s=c(t.surface),tx=c(t.text),r=/^(8|10|12|14|16|18|20|22|24)px$/.test(t.radius)?t.radius:"16px";
    const shell=content=>'<div class="surface-mock" style="--mp:'+p+';--ma:'+a+';--mb:'+bg+';--ms:'+s+';--mt:'+tx+';--mr:'+r+'">'+content+'</div>';
    if(surface==='product')return shell('<div class="mock-product"><div class="mock-product-image">◈</div><div class="mock-product-copy"><small>PRODUCT DETAIL</small><b>Wireless Headset Pro</b><span>★★★★★　(24 reviews)</span><strong>TSh 45,000</strong><button>Ongeza kwenye kikapu</button></div></div>');
    if(surface==='storefront')return shell('<div class="mock-store-head"><span>Ⓩ</span><b>BIG SHOP</b><small>✓ VERIFIED STORE</small></div><div class="mock-store-banner">DUKA LAKO, MTINDO WAKO</div><div class="mock-store-stats"><span>Bidhaa<strong>128</strong></span><span>Wafuasi<strong>2.4k</strong></span><span>Rating<strong>4.9 ★</strong></span></div><div class="mock-store-products"><i>◈</i><i>✦</i><i>▣</i></div>');
    if(surface==='seller_dashboard'||surface==='admin_dashboard')return shell('<div class="mock-dashboard"><aside><b>Ⓩ ZUNE</b><i>⌂</i><i>▦</i><i>▤</i><i>◈</i><i>⚙</i></aside><section><header><b>'+(surface==='seller_dashboard'?'Business Overview':'Admin Control Center')+'</b><small>LIVE</small></header><div class="mock-kpis"><i><small>PRODUCTS</small><strong>128</strong></i><i><small>ORDERS</small><strong>36</strong></i><i><small>SALES</small><strong>4.8M</strong></i></div><div class="mock-chart"><b>Performance</b><div><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div><div class="mock-table"><b>Recent activity</b><span></span><span></span><span></span></div></section></div>');
    return storefrontPreview(t);
  }
  function ensureSurfaceControl(){const form=$('officialTemplateForm');if(!form||$('officialTemplateSurface'))return;const field=document.createElement('div');field.className='form-field full-width';field.innerHTML='<label for="officialTemplateSurface">Template itabadilisha eneo gani?</label><select id="officialTemplateSurface" required><option value="marketplace">Marketplace nzima</option><option value="storefront">Muonekano wa maduka</option><option value="product">Bidhaa na product cards</option><option value="seller_dashboard">ZUNE ACTS · Seller Dashboard</option><option value="admin_dashboard">ZUNE Admin Dashboard</option></select><small class="surface-help">Eneo hili ndilo litakaloathiriwa na template. Sehemu nyingine zitabaki na muonekano wake.</small>';const grid=form.querySelector('.form-grid');grid.insertBefore(field,grid.firstChild);}
  function ensureVisualControls(){const grid=$('officialTemplateForm')?.querySelector('.form-grid');if(!grid||$('officialTemplateThemePreset'))return;const wrap=document.createElement('div');wrap.className='form-field full-width template-visual-controls';wrap.innerHTML='<div class="template-visual-heading"><strong>Muonekano halisi wa Marketplace</strong><small>Badilisha rangi, fonti, corners na product cards.</small></div><div class="template-visual-grid"><label>Design preset<select id="officialTemplateThemePreset"><option value="classic">ZUNE Classic</option><option value="emerald">Emerald Premium</option><option value="midnight">Midnight Tech</option><option value="luxury">Luxury Editorial</option><option value="minimal">Minimal Clean</option><option value="boutique">Boutique Fashion</option><option value="deals">Deals & Offers</option><option value="stories">Visual Stories</option></select></label><label>Primary color<input id="officialThemePrimary" type="color"></label><label>Accent color<input id="officialThemeAccent" type="color"></label><label>Page background<input id="officialThemePage" type="color"></label><label>Card surface<input id="officialThemeSurface" type="color"></label><label>Text color<input id="officialThemeText" type="color"></label><label>Muted text<input id="officialThemeMuted" type="color"></label><label>Card corners<select id="officialThemeRadius"><option>8px</option><option>10px</option><option>12px</option><option>14px</option><option>16px</option><option>18px</option><option>20px</option><option>22px</option><option>24px</option></select></label><label>Font family<select id="officialThemeFont"><option>Manrope</option><option>DM Sans</option><option>Arial</option></select></label><label>Product cards<select id="officialThemeCards"><option value="soft">Soft shadow</option><option value="elevated">3D Elevated</option><option value="sharp">Sharp modern</option><option value="flat">Minimal flat</option><option value="luxury">Luxury border</option><option value="bold">Bold deals</option><option value="editorial">Editorial</option></select></label></div>';const reason=$('officialTemplateReason')?.closest('.form-field');if(reason)grid.insertBefore(wrap,reason);else grid.appendChild(wrap);const setPreset=key=>{const p=themePresets[key]||themePresets.classic;Object.entries({officialThemePrimary:p.primary,officialThemeAccent:p.accent,officialThemePage:p.page,officialThemeSurface:p.surface,officialThemeText:p.text,officialThemeMuted:p.muted,officialThemeRadius:p.radius,officialThemeFont:p.font,officialThemeCards:p.cards}).forEach(([id,v])=>{if($(id))$(id).value=v;});};$('officialTemplateThemePreset').addEventListener('change',e=>setPreset(e.target.value));wrap._setPreset=setPreset;}
  const statusLabel = value => ({published:'Imechapishwa', hidden:'Imefichwa', draft:'Draft'})[value] || value || 'Haijulikani';
  const setStatus = (message, ok=false) => {
    const el = $('templateManagerStatus');
    if (el) { el.textContent = message; el.className = 'badge-pill ' + (ok ? 'success' : 'warning'); }
  };
  function database() {
    const db = client();
    if (!db) throw new Error('Supabase haijaunganishwa.');
    return db;
  }
  async function ensureAdmin() {
    if (window.ZUNE_AUTH_READY) await window.ZUNE_AUTH_READY;
    const db = database();
    const { data: auth, error: authError } = await db.auth.getUser();
    if (authError || !auth?.user?.id) throw new Error('Session ya Admin haijathibitishwa. Ingia tena.');
    const { data, error } = await db.from('profiles').select('role,account_status').eq('id', auth.user.id).maybeSingle();
    if (error) throw error;
    if (String(data?.role || '').toLowerCase() !== 'admin' || String(data?.account_status || 'active').toLowerCase() !== 'active') {
      throw new Error('Admin Mkuu pekee ndiye anayeruhusiwa kusimamia templates.');
    }
    window.ZUNE_CURRENT_USER = auth.user;
    return auth.user.id;
  }
  async function audit(action, row, reason, details={}) {
    if (!window.ZUNE_CORE?.audit) return false;
    const result = await window.ZUNE_CORE.audit(action, 'official_template', row?.id || null, reason, details);
    return !!result?.ok;
  }
  async function load() {
    if (state.busy) return;
    state.busy = true;
    setStatus('Inaunganisha official template library…');
    const grid = $('officialTemplateGrid');
    if (grid) grid.innerHTML = '<div class="panel template-empty">Inapakia templates rasmi…</div>';
    try {
      await ensureAdmin();
      const { data, error } = await database().from('zune_theme_assets')
        .select('id,title,description,preview_url,config,layout,component_code,version,is_featured,status,published_at,updated_at,created_at')
        .eq('asset_kind', 'theme').eq('scope', 'official').order('updated_at', {ascending:false});
      if (error) throw error;
      state.rows = data || [];
      const activeResult = await database().from('zune_marketplace_theme_settings').select('theme_asset_id').eq('id',1).maybeSingle();
      if (!activeResult.error) state.activeThemeId = activeResult.data?.theme_asset_id || null;
      const deployments = await database().from('zune_template_deployments').select('surface,theme_asset_id,is_active');
      state.activeDeployments = {};
      if (!deployments.error) (deployments.data||[]).forEach(item=>{if(item.is_active)state.activeDeployments[item.surface]=item.theme_asset_id;});
      if (!state.activeDeployments.marketplace && state.activeThemeId) state.activeDeployments.marketplace=state.activeThemeId;
      render();
      setStatus('Admin amethibitishwa · ' + state.rows.length + ' official templates', true);
    } catch (error) {
      setStatus('Ufikiaji haujakamilika');
      if (grid) grid.innerHTML = '<div class="panel template-empty">Imeshindikana kupakia official templates: ' + escapeHTML(error.message) + '</div>';
      toast(error.message || 'Imeshindikana kupakia templates.', 'error');
    } finally { state.busy = false; }
  }
  function render() {
    const rows = state.rows;
    const published = rows.filter(row => row.status === 'published').length;
    const hidden = rows.filter(row => row.status === 'hidden').length;
    const drafts = rows.filter(row => row.status === 'draft').length;
    $('templateTotalCount').textContent = rows.length;
    $('templatePublishedCount').textContent = published;
    $('templateHiddenCount').textContent = hidden;
    if ($('templateDraftCount')) $('templateDraftCount').textContent = drafts;
    const audience = $('templateAudienceFilter').value;
    const surfaceFilter = $('templateSurfaceFilter')?.value || 'all';
    const status = $('templateStatusFilter').value;
    const query = ($('templateSearch')?.value || '').trim().toLowerCase();
    const filtered = rows.filter(row => {
      const meta = metaOf(row);
      const text = [row.title, row.description, meta.key, audienceLabel(meta.audience), surfaces[meta.surface]||meta.surface].join(' ').toLowerCase();
      return (audience === 'all' || meta.audience === audience) &&
        (surfaceFilter === 'all' || meta.surface === surfaceFilter) &&
        (status === 'all' || row.status === status) && (!query || text.includes(query));
    });
    $('officialTemplateGrid').innerHTML = filtered.length ? filtered.map(row => {
      const meta = metaOf(row);
      const surface=meta.surface; const isActive = state.activeDeployments[surface] === row.id;
      const statusClass = row.status === 'published' ? 'success' : row.status === 'hidden' ? 'danger' : 'warning';
      const preview = '<div class="surface-preview-label">'+escapeHTML(surfaces[surface]||'Marketplace')+'</div>'+surfacePreview(row);
      const featured = row.is_featured ? '<span class="template-tag">★ Featured</span>' : '';
      return '<article class="official-template-card">' +
        '<div class="official-template-preview">' + preview + '<button class="template-preview-open" type="button" data-template-preview="' + escapeHTML(row.id) + '">Preview</button></div>' +
        '<div class="official-template-body"><div class="official-template-head"><div><h3>' + escapeHTML(row.title) + '</h3><span class="official-template-key">' + escapeHTML(meta.key || 'Built-in template') + '</span></div><span class="badge-pill ' + statusClass + '">' + escapeHTML(statusLabel(row.status)) + '</span></div>' +
        '<p>' + escapeHTML(row.description || 'Hakuna maelezo yaliyowekwa.') + '</p>' +
        '<div class="official-template-meta"><span class="template-tag">' + escapeHTML(audienceLabel(meta.audience)) + '</span><span class="template-tag">Version ' + Number(row.version || 1) + '</span>' + featured + (isActive ? '<span class="template-tag template-active-tag">LIVE · '+escapeHTML(surfaces[surface]||'ACTIVE')+'</span>' : '') + '<span class="template-tag">' + meta.history.length + ' history</span></div>' +
        '<div class="official-template-actions"><button class="secondary-btn" type="button" data-template-edit="' + escapeHTML(row.id) + '">Hariri</button><button class="secondary-btn" type="button" data-template-history="' + escapeHTML(row.id) + '">Versions</button>' + ('<button class="primary-btn" type="button" data-template-apply="' + escapeHTML(row.id) + '" ' + (row.status !== 'published' ? 'disabled' : '') + '>' + (isActive ? 'Inatumika sasa' : 'Tumia kwenye '+escapeHTML(surfaces[surface]||'eneo')) + '</button>') + '<button class="warning-btn" type="button" data-template-toggle="' + escapeHTML(row.id) + '">' + (row.status === 'published' ? 'Ficha' : 'Chapisha') + '</button></div></div></article>';
    }).join('') : '<div class="panel template-empty">Hakuna template inayolingana na kichujio hiki.</div>';
    const summary = $('templateManagerSummary');
    if (summary) summary.textContent = published + ' published · ' + hidden + ' hidden · ' + drafts + ' draft';
  }
  function snapshot(row) {
    return {
      title: row.title, description: row.description, preview_url: row.preview_url,
      config: row.config || {}, layout: row.layout || {}, component_code: row.component_code || {},
      version: Number(row.version || 1), status: row.status, is_featured: !!row.is_featured,
      published_at: row.published_at || null, saved_at: now()
    };
  }
  function openEditor(row=null) {
    state.editing = row;
    $('officialTemplateForm').reset();
    $('officialTemplateId').value = row?.id || '';
    $('officialTemplateModalTitle').textContent = row ? 'Hariri official template' : 'Ongeza official template';
    const meta = row ? metaOf(row) : {};
    $('officialTemplateAudience').value = meta.audience || 'customer';
    ensureSurfaceControl(); $('officialTemplateSurface').value=meta.surface||'marketplace';
    $('officialTemplateKey').value = meta.key || '';
    $('officialTemplateTitle').value = row?.title || '';
    $('officialTemplatePreview').value = row?.preview_url || '';
    $('officialTemplateVersion').value = row?.version || 1;
    $('officialTemplateStatus').value = row?.status || 'draft';
    $('officialTemplateDescription').value = row?.description || '';
    $('officialTemplateReleaseNotes').value = meta.release || '';
    $('officialTemplateFeatured').checked = !!row?.is_featured;
    ensureSurfaceControl();
    ensureVisualControls();
    const visual=row?.config?.admin_manager?.marketplace_theme||{}; const legacyPreset={catalog:'emerald',compact:'minimal',stories:'stories',minimal:'minimal',boutique:'boutique',editorial:'luxury',deals:'deals',showcase:'emerald',hero:'midnight',classic:'classic'}; const preset=visual.preset||legacyPreset[meta.key]||'classic'; $('officialTemplateThemePreset').value=preset; const p=themePresets[preset]||themePresets.classic;
    const values={officialThemePrimary:visual.primary||p.primary,officialThemeAccent:visual.accent||p.accent,officialThemePage:visual.page||p.page,officialThemeSurface:visual.surface||p.surface,officialThemeText:visual.text||p.text,officialThemeMuted:visual.muted||p.muted,officialThemeRadius:visual.radius||p.radius,officialThemeFont:visual.font||p.font,officialThemeCards:visual.cards||p.cards}; Object.entries(values).forEach(([id,v])=>{if($(id))$(id).value=v;});
    $('officialTemplateReason').value = '';
    $('officialTemplateModal').classList.add('show');
    $('officialTemplateModal').setAttribute('aria-hidden', 'false');
  }
  function closeEditor() {
    $('officialTemplateModal').classList.remove('show');
    $('officialTemplateModal').setAttribute('aria-hidden', 'true');
  }
  function ensureAuxiliaryModal() {
    if ($('templateAuxModal')) return;
    const modal = document.createElement('div');
    modal.id = 'templateAuxModal';
    modal.className = 'modal-backdrop';
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = '<div class="modal-card template-aux-card" role="dialog" aria-modal="true"><div class="modal-heading"><h3 id="templateAuxTitle">Template details</h3><button class="icon-btn" type="button" data-template-aux-close aria-label="Funga">×</button></div><div id="templateAuxBody"></div></div>';
    modal.addEventListener('click', event => { if (event.target === modal || event.target.closest('[data-template-aux-close]')) closeAuxiliaryModal(); });
    document.body.appendChild(modal);
  }
  function closeAuxiliaryModal() {
    const modal = $('templateAuxModal');
    if (modal) { modal.classList.remove('show'); modal.setAttribute('aria-hidden', 'true'); }
  }
  function openPreview(id) {
    const row=state.rows.find(item=>item.id===id); if(!row)return; ensureAuxiliaryModal();
    $('templateAuxTitle').textContent='Muonekano wa template · '+row.title;
    $('templateAuxBody').innerHTML='<div class="template-live-preview">'+surfacePreview(row)+(row.preview_url?'<img src="'+escapeHTML(row.preview_url)+'" alt="Picha ya ziada ya template" referrerpolicy="no-referrer">':'')+'<div class="template-preview-details"><span class="template-tag">'+escapeHTML(audienceLabel(metaOf(row).audience))+'</span><span class="template-tag">Version '+Number(row.version||1)+'</span><h4>'+escapeHTML(row.title)+'</h4><p>'+escapeHTML(row.description||'Hakuna maelezo yaliyowekwa.')+'</p><p><strong>Release notes:</strong> '+escapeHTML(metaOf(row).release||'Hakuna release notes.')+'</p><p class="notice-box">Huu ni mfano wa muonekano unaotokana na rangi, fonti, corners na mtindo wa product cards uliohifadhiwa kwenye template.</p></div></div>';
    $('templateAuxModal').classList.add('show'); $('templateAuxModal').setAttribute('aria-hidden','false');
  }
  function openHistory(id) {
    const row = state.rows.find(item => item.id === id);
    if (!row) return;
    ensureAuxiliaryModal();
    const history = metaOf(row).history.slice().reverse();
    $('templateAuxTitle').textContent = 'Version history · ' + row.title;
    $('templateAuxBody').innerHTML = '<div class="template-history-current"><strong>Current version ' + Number(row.version || 1) + '</strong><span class="badge-pill success">' + escapeHTML(statusLabel(row.status)) + '</span></div>' +
      (history.length ? history.map((item, index) => '<article class="template-history-item"><div><strong>Version ' + Number(item.version || 1) + '</strong><small>' + escapeHTML(item.saved_at ? new Date(item.saved_at).toLocaleString() : 'Tarehe haipo') + '</small><p>' + escapeHTML(item.title || '') + ' · ' + escapeHTML(item.status || '') + '</p></div><button class="secondary-btn" type="button" data-template-rollback="' + index + '" data-template-id="' + escapeHTML(row.id) + '">Rollback</button></article>').join('') : '<p class="template-empty">Hakuna historia ya matoleo bado. Historia itaanza kuhifadhiwa baada ya mabadiliko yajayo.</p>') +
      '<p class="notice-box">Rollback huunda version mpya yenye maudhui ya toleo lililochaguliwa; historia iliyopo haiwekwi juu wala kufutwa.</p>';
    $('templateAuxModal').classList.add('show');
    $('templateAuxModal').setAttribute('aria-hidden', 'false');
  }
  async function save(event) {
    event.preventDefault();
    const button = $('saveOfficialTemplateBtn');
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = 'Inahifadhi…';
    try {
      const actorId = await ensureAdmin();
      const db = database();
      const surface = $('officialTemplateSurface')?.value || 'marketplace';
      const audience = surfaceAudience(surface);
      const key = $('officialTemplateKey').value.trim().toLowerCase();
      const title = $('officialTemplateTitle').value.trim();
      const reason = $('officialTemplateReason').value.trim();
      const version = Math.max(1, Number($('officialTemplateVersion').value) || 1);
      const status = $('officialTemplateStatus').value;
      if (!allowedAudiences.includes(audience) || !Object.hasOwn(surfaces,surface)) throw new Error('Eneo la template si sahihi.');
      if (!/^[a-z0-9-]{2,40}$/.test(key)) throw new Error('Template key itumie herufi ndogo, namba na hyphen pekee.');
      if (title.length < 2 || reason.length < 5) throw new Error('Jina na sababu ya mabadiliko havijakamilika.');
      if (!['published','hidden','draft'].includes(status)) throw new Error('Hali ya template si sahihi.');
      const old = state.editing;
      if (old && version < Number(old.version || 1)) throw new Error('Version mpya haiwezi kuwa ndogo kuliko version iliyopo. Tumia Rollback kurejesha toleo la zamani.');
      const config = {...(old?.config || {})};
      const oldMeta = metaOf(old || {});
      const history = old ? oldMeta.history.concat([snapshot(old)]).slice(-20) : [];
      const visual={preset:$('officialTemplateThemePreset').value,primary:$('officialThemePrimary').value,accent:$('officialThemeAccent').value,page:$('officialThemePage').value,surface:$('officialThemeSurface').value,text:$('officialThemeText').value,muted:$('officialThemeMuted').value,radius:$('officialThemeRadius').value,font:$('officialThemeFont').value,cards:$('officialThemeCards').value};
      for(const color of [visual.primary,visual.accent,visual.page,visual.surface,visual.text,visual.muted]) if(!/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Rangi ya template si sahihi.');
      config.admin_manager = {...(config.admin_manager || {}), audience, surface, template_key:key, marketplace_theme:visual, release_notes:$('officialTemplateReleaseNotes').value.trim(), history};
      const layout = {...(old?.layout || {})};
      layout.admin_manager = {...(layout.admin_manager || {}), audience, surface, template_key:key};
      const payload = {
        asset_kind:'theme', scope:'official', owner_id:null, status, title,
        description:$('officialTemplateDescription').value.trim(),
        preview_url:$('officialTemplatePreview').value.trim() || null,
        config, layout, component_code:old?.component_code || {},
        version, is_featured:$('officialTemplateFeatured').checked,
        reviewed_by:actorId, reviewed_at:now(),
        published_at:status === 'published' ? (old?.published_at || now()) : (old?.published_at || null),
        updated_at:now()
      };
      let saved;
      if (old) {
        const result = await db.from('zune_theme_assets').update(payload).eq('id', old.id).eq('asset_kind','theme').eq('scope','official').select('id,title,status,version').single();
        if (result.error) throw result.error;
        saved = result.data;
      } else {
        const result = await db.from('zune_theme_assets').insert(payload).select('id,title,status,version').single();
        if (result.error) throw result.error;
        saved = result.data;
      }
      const audited = await audit(old ? 'official_template_updated' : 'official_template_created', saved, reason, {
        title:saved.title, status:saved.status, version:saved.version, audience, template_key:key,
        release_notes:config.admin_manager.release_notes, surface
      });
      toast(audited ? 'Official template imehifadhiwa na Audit Trail imethibitishwa.' : 'Template imehifadhiwa, lakini Audit Trail haikuthibitishwa.', audited ? 'success' : 'warning');
      closeEditor();
      await load();
    } catch (error) {
      console.error('Template Manager:', error);
      toast(error.message || 'Imeshindikana kuhifadhi template.', 'error');
    } finally {
      button.disabled = false;
      button.textContent = 'Hifadhi template';
    }
  }
  async function toggleStatus(id) {
    try {
      const actorId = await ensureAdmin();
      const row = state.rows.find(item => item.id === id);
      if (!row) return;
      const next = row.status === 'published' ? 'hidden' : 'published';
      if (next === 'hidden' && Object.values(state.activeDeployments).includes(row.id)) throw new Error('Template hii inatumika kwenye eneo fulani. Washa template nyingine kwanza.');
      const reason = window.prompt('Andika sababu ya ' + (next === 'hidden' ? 'kuficha' : 'kuchapisha') + ' template hii:');
      if (reason === null) return;
      if (reason.trim().length < 5) throw new Error('Sababu lazima iwe na angalau herufi 5.');
      const { data, error } = await database().from('zune_theme_assets').update({
        status:next, reviewed_by:actorId, reviewed_at:now(), updated_at:now()
      }).eq('id',id).eq('asset_kind','theme').eq('scope','official').select('id,title,status,version').single();
      if (error) throw error;
      const audited = await audit(next === 'published' ? 'official_template_published' : 'official_template_hidden', data, reason.trim(), {previous_status:row.status,new_status:next,title:row.title});
      toast(audited ? (next === 'published' ? 'Template imechapishwa.' : 'Template imefichwa.') : 'Hali imebadilika lakini Audit Trail haikuthibitishwa.', audited ? 'success' : 'warning');
      await load();
    } catch (error) { toast(error.message || 'Imeshindikana kubadilisha hali.', 'error'); }
  }
  async function applyToMarketplace(id) {
    try {
      const actorId=await ensureAdmin();
      const row=state.rows.find(item=>item.id===id), surface=metaOf(row||{}).surface;
      if(!row||row.status!=='published'||!Object.hasOwn(surfaces,surface)) throw new Error('Chagua template iliyochapishwa na eneo sahihi.');
      const reason=window.prompt('Sababu ya kubadilisha '+surfaces[surface]+':');
      if(reason===null)return;
      if(reason.trim().length<5)throw new Error('Sababu lazima iwe na angalau herufi 5.');
      const {error}=await database().from('zune_template_deployments').upsert({surface,theme_asset_id:row.id,is_active:true,updated_by:actorId,updated_at:now()},{onConflict:'surface'});
      if(error)throw error;
      if(surface==='marketplace'){
        const legacy=await database().from('zune_marketplace_theme_settings').upsert({id:1,theme_asset_id:row.id,updated_by:actorId,updated_at:now()},{onConflict:'id'});
        if(legacy.error)throw legacy.error;
        state.activeThemeId=row.id;
      }
      state.activeDeployments[surface]=row.id;
      const audited=await audit('template_deployment_activated',row,reason.trim(),{surface,theme_id:row.id,title:row.title,version:row.version});
      toast(audited?'Template imewashwa kwenye '+surfaces[surface]+'.':'Template imewashwa, lakini Audit Trail haikuthibitishwa.',audited?'success':'warning');
      render();
    } catch(error){toast(error.message||'Imeshindikana kutumia template.','error');}
  }
  async function rollback(id, reversedIndex) {
    try {
      const actorId = await ensureAdmin();
      const row = state.rows.find(item => item.id === id);
      if (!row) return;
      const history = metaOf(row).history.slice().reverse();
      const selected = history[Number(reversedIndex)];
      if (!selected) throw new Error('Version uliyochagua haipatikani.');
      const reason = window.prompt('Sababu ya rollback (angalau herufi 5):');
      if (reason === null) return;
      if (reason.trim().length < 5) throw new Error('Sababu ya rollback lazima iwe na angalau herufi 5.');
      const currentSnapshot = snapshot(row);
      const config = {...(selected.config || {})};
      const preservedHistory = metaOf(row).history.concat([currentSnapshot]).slice(-20);
      config.admin_manager = {
        ...(config.admin_manager || {}),
        audience: selected.config?.admin_manager?.audience || selected.config?.audience || 'customer',
        template_key: selected.config?.admin_manager?.template_key || selected.config?.template_key || selected.config?.template_id || '',
        release_notes: selected.config?.admin_manager?.release_notes || '',
        history:preservedHistory
      };
      const payload = {
        title:selected.title, description:selected.description || '', preview_url:selected.preview_url || null,
        config, layout:selected.layout || {}, component_code:selected.component_code || {},
        status:selected.status || 'draft', is_featured:!!selected.is_featured,
        version:Number(row.version || 1) + 1, reviewed_by:actorId, reviewed_at:now(),
        published_at:selected.status === 'published' ? now() : (selected.published_at || null), updated_at:now()
      };
      const {data,error} = await database().from('zune_theme_assets').update(payload)
        .eq('id',id).eq('asset_kind','theme').eq('scope','official').select('id,title,status,version').single();
      if (error) throw error;
      const audited = await audit('official_template_rollback', data, reason.trim(), {restored_from_version:selected.version,new_version:data.version});
      closeAuxiliaryModal();
      toast(audited ? 'Rollback imekamilika kama version mpya ' + data.version + '.' : 'Rollback imefanyika lakini Audit Trail haikuthibitishwa.', audited ? 'success' : 'warning');
      await load();
    } catch (error) { toast(error.message || 'Rollback imeshindikana.', 'error'); }
  }
  document.addEventListener('DOMContentLoaded', () => {
    $('newOfficialTemplateBtn')?.addEventListener('click', () => openEditor());
    $('closeOfficialTemplateModal')?.addEventListener('click', closeEditor);
    $('cancelOfficialTemplateBtn')?.addEventListener('click', closeEditor);
    $('officialTemplateForm')?.addEventListener('submit', save);
    $('refreshOfficialTemplatesBtn')?.addEventListener('click', load);
    $('templateAudienceFilter')?.addEventListener('change', render);
    $('templateStatusFilter')?.addEventListener('change', render);
    $('officialTemplateGrid')?.addEventListener('click', event => {
      const edit = event.target.closest('[data-template-edit]');
      const toggle = event.target.closest('[data-template-toggle]');
      const preview = event.target.closest('[data-template-preview]');
      const history = event.target.closest('[data-template-history]');
      const apply = event.target.closest('[data-template-apply]');
      if (edit) openEditor(state.rows.find(row => row.id === edit.dataset.templateEdit) || null);
      if (toggle) toggleStatus(toggle.dataset.templateToggle);
      if (preview) openPreview(preview.dataset.templatePreview);
      if (history) openHistory(history.dataset.templateHistory);
      if (apply) applyToMarketplace(apply.dataset.templateApply);
    });
    $('templateSearch')?.addEventListener('input', render);
    document.addEventListener('click', event => {
      const rollbackButton = event.target.closest('[data-template-rollback]');
      if (rollbackButton) rollback(rollbackButton.dataset.templateId, rollbackButton.dataset.templateRollback);
    });
    $('officialTemplateModal')?.addEventListener('click', event => { if (event.target === $('officialTemplateModal')) closeEditor(); });
    load();
  });
  document.addEventListener('zune:page-changed', event => { if (event.detail?.page === 'template-manager') load(); });
  window.ZUNE_TEMPLATE_MANAGER = { refresh:load, applyToMarketplace };
})();