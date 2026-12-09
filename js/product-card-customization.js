(() => {
'use strict';
const $ = id => document.getElementById(id);
const db = () => window.zuneSupabase;
const DEFAULT = {
 enabled:true, showProductImage:true, showProductName:true, showPrice:true,
 showDiscount:true, showRating:true, showWishlist:true, showQuickView:true,
 showAddToCart:true, showBuyNow:true, showShare:true, showCopyLink:true,
 showReport:true, showCompare:true, showPriceAlert:true, showBackInStock:true,
 showSeller:true, showVerifiedBadge:true, showStock:true, showFollowStore:true,
 showTanzaniaEdge:true, animations:true, lowStockThreshold:5,
 desktopLayout:'premium', mobileLayout:'compact', badgeMode:'smart',
 imageRatio:'square', titleLines:2, cardRadius:'rounded', density:'balanced'
};
const CARD_OPTIONS = [
 ['enabled','Washa Product Card'],['showProductImage','Picha ya bidhaa'],
 ['showProductName','Jina la bidhaa'],['showPrice','Bei'],['showDiscount','Discount badge'],
 ['showRating','Product rating'],['showWishlist','Wishlist'],['showQuickView','Quick View'],
 ['showAddToCart','Add to Cart'],['showBuyNow','Buy Now'],['showShare','Share'],
 ['showCopyLink','Copy Link'],['showReport','Report Product'],['showCompare','Compare Products'],
 ['showPriceAlert','Price Drop Alert'],['showBackInStock','Back-in-Stock Alert']
];
const BADGE_OPTIONS = [
 ['showSeller','Taarifa za seller'],['showVerifiedBadge','Verified badge'],
 ['showStock','Stock status'],['showFollowStore','Follow Store'],
 ['showTanzaniaEdge','Tanzania animated edge'],['animations','Animations']
];
let value = {...DEFAULT}, original = {...DEFAULT}, admin = null, ready = false;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function showError(message) {
 const el = $('zpc-error'); el.hidden = !message; el.textContent = message || '';
}
function setStatus(ok, message) {
 const el = $('zpc-status'); el.textContent = message;
 el.className = 'zpc-status ' + (ok ? 'ok' : 'bad');
 ready = ok; $('zpc-save').disabled = !ok;
}
function renderGroup(target, options) {
 $(target).innerHTML = options.map(([key,label]) =>
  '<label class="zpc-toggle"><span>'+esc(label)+'</span><input type="checkbox" data-zpc-key="'+key+'" '+(value[key] ? 'checked' : '')+'></label>'
 ).join('');
}
function readFields() {
 value.lowStockThreshold = Math.max(1, Math.min(1000, Number($('zpc-threshold').value) || 5));
 value.desktopLayout = $('zpc-desktop').value;
 value.mobileLayout = $('zpc-mobile').value;
 value.badgeMode = $('zpc-badges').value;
 value.imageRatio = $('zpc-image-ratio').value;
 value.titleLines = Number($('zpc-title-lines').value);
 value.cardRadius = $('zpc-radius').value;
 value.density = $('zpc-density').value;
}
function renderForm() {
 renderGroup('zpc-toggles', CARD_OPTIONS);
 renderGroup('zpc-badge-toggles', BADGE_OPTIONS);
 $('zpc-threshold').value = value.lowStockThreshold;
 $('zpc-desktop').value = value.desktopLayout;
 $('zpc-mobile').value = value.mobileLayout;
 $('zpc-badges').value = value.badgeMode;
 $('zpc-image-ratio').value = value.imageRatio;
 $('zpc-title-lines').value = String(value.titleLines);
 $('zpc-radius').value = value.cardRadius;
 $('zpc-density').value = value.density;
 preview();
}
function preview() {
 readFields();
 const badge = (key, text, cls) => value[key] ? '<span class="zpc-product-badge '+cls+'">'+text+'</span>' : '';
 const primaryActions = [
  ['showQuickView','Angalia'],['showAddToCart','Weka Cart']
 ].filter(([key]) => value[key]).map(([,label]) => '<span class="zpc-preview-primary">'+label+'</span>').join('');
 const secondaryActions = [
  ['showBuyNow','Nunua sasa'],['showCompare','Linganisha'],['showShare','Shiriki'],
  ['showCopyLink','Nakili kiungo'],['showFollowStore','Fuata duka'],['showReport','Ripoti'],
  ['showPriceAlert','Arifa ya bei'],['showBackInStock','Nijulishe']
 ].filter(([key]) => value[key]).map(([,label]) => '<span>'+label+'</span>').join('');
 const actions = primaryActions + (secondaryActions
  ? '<details class="zpc-preview-more"><summary>•••</summary><div>'+secondaryActions+'</div></details>'
  : '');
 const p = $('zpc-preview');
 p.className = 'zpc-preview radius-'+value.cardRadius+' density-'+value.density;
 p.dataset.layout = value.desktopLayout;
 p.dataset.mobileLayout = value.mobileLayout;
 p.innerHTML = '<div class="zpc-image-wrap ratio-'+value.imageRatio+(value.showTanzaniaEdge?' tanzania-edge':'')+'">'+
  (value.showProductImage ? '<img src="https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=720&auto=format&fit=crop&q=80" alt="Mfano wa bidhaa">' : '<div class="zpc-image-placeholder">ZUNE</div>')+
  '<div class="zpc-badges">'+badge('showDiscount','−15%','discount')+badge('showVerifiedBadge','✓ Verified','verified')+badge('showStock','Stock: '+(value.lowStockThreshold)+'','stock')+'</div>'+
  (value.showWishlist ? '<span class="zpc-heart">♡</span>' : '')+'</div>'+
  '<div class="zpc-preview-body">'+
  (value.showSeller ? '<div class="zpc-seller-line"><span class="zpc-avatar">BS</span><span>Big Shop '+(value.showVerifiedBadge?'<b>✓</b>':'')+'</span></div>' : '')+
  (value.showProductName ? '<h3 style="-webkit-line-clamp:'+value.titleLines+'">Premium Smart Watch Series 8</h3>' : '')+
  (value.showRating ? '<div class="zpc-rating">★★★★★ <small>(24 reviews)</small></div>' : '')+
  (value.showPrice ? '<div class="zpc-price">'+(value.showDiscount?'<del>TSh 100,000</del>':'')+'<strong>TSh 85,000</strong></div>' : '')+
  (value.showStock ? '<p class="zpc-stock">● In stock · Few left</p>' : '')+
  '<div class="zpc-preview-actions">'+actions+'</div>'+
  '</div>';
 p.style.boxShadow = value.animations ? '0 15px 35px rgba(0,0,0,.14)' : 'none';
}
function setMetric(id, valueText) { $(id).textContent = valueText; }
async function loadConfig() {
 const {data,error} = await db().from('zune_product_card_config').select('config,updated_at').eq('id',true).maybeSingle();
 if (error) throw error;
 value = {...DEFAULT,...(data?.config || {})}; original = {...value}; renderForm();
 setMetric('zpc-last-update', data?.updated_at ? new Date(data.updated_at).toLocaleDateString() : 'Bado');
}
async function loadReports() {
 const body = $('zpc-reports-body');
 const {data,error,count} = await db().from('zune_product_reports')
  .select('id,product_id,reporter_id,reason,status,created_at',{count:'exact'})
  .order('created_at',{ascending:false}).limit(100);
 if (error) throw error;
 setMetric('zpc-report-count', String(count ?? data.length));
 setMetric('zpc-pending-count', String(data.filter(x=>x.status==='pending').length));
 const ids = [...new Set(data.map(x=>x.product_id).filter(Boolean))];
 const names = new Map();
 if (ids.length) {
  const result = await db().from('products').select('id,title').in('id',ids);
  if (result.error) throw result.error;
  result.data.forEach(x=>names.set(x.id,x.title));
 }
 body.innerHTML = data.length ? data.map(x =>
  '<tr><td>'+esc(new Date(x.created_at).toLocaleString())+'</td><td>'+esc(names.get(x.product_id)||x.product_id)+'</td>'+
  '<td>'+esc(x.reason)+'</td><td><span class="zpc-state state-'+esc(x.status)+'">'+esc(x.status)+'</span></td>'+
  '<td><select data-report-id="'+esc(x.id)+'" aria-label="Badili hali ya ripoti">'+
  ['pending','reviewing','resolved','dismissed'].map(s=>'<option value="'+s+'" '+(x.status===s?'selected':'')+'>'+s+'</option>').join('')+
  '</select></td></tr>'
 ).join('') : '<tr><td colspan="5" class="zpc-empty">Hakuna ripoti za bidhaa.</td></tr>';
}
async function loadAudit() {
 const body = $('zpc-audit-body');
 const {data,error} = await db().from('zune_product_card_config_audit')
  .select('created_at,changed_by,reason,changed_keys').order('created_at',{ascending:false}).limit(30);
 if (error) throw error;
 body.innerHTML = data.length ? data.map(x =>
  '<tr><td>'+esc(new Date(x.created_at).toLocaleString())+'</td><td>'+esc(x.changed_by||'—')+'</td>'+
  '<td>'+esc(x.reason||'—')+'</td><td>'+esc((x.changed_keys||[]).join(', ')||'Hakuna tofauti')+'</td></tr>'
 ).join('') : '<tr><td colspan="4" class="zpc-empty">Hakuna mabadiliko yaliyorekodiwa.</td></tr>';
}
async function loadEvents() {
 const since = new Date(Date.now()-7*86400000).toISOString();
 const {count,error} = await db().from('zune_product_card_events')
  .select('id',{count:'exact',head:true}).gte('created_at',since);
 if (error) throw error;
 setMetric('zpc-event-count', String(count ?? 0));
}
async function load() {
 showError(''); setStatus(false,'Inathibitisha Admin...');
 try {
  if (!db()) throw new Error('Supabase haijaunganishwa. Hakikisha config.js na supabase.js zimepakiwa.');
  const {data:{user},error:userError} = await db().auth.getUser();
  if (userError || !user) throw new Error('Session haipo. Ingia tena kwa akaunti ya Admin Mkuu.');
  admin = user;
  const {data:isAdmin,error:roleError} = await db().rpc('zune_is_admin');
  if (roleError) throw new Error('Imeshindikana kuthibitisha ruhusa ya Admin: '+roleError.message);
  if (isAdmin !== true) throw new Error('Akaunti hii haina ruhusa ya Admin Mkuu au session imeisha.');
  await loadConfig();
  const results = await Promise.allSettled([loadReports(),loadAudit(),loadEvents()]);
  const failed = results.filter(x=>x.status==='rejected');
  if (failed.length) console.warn('Product Card secondary panels:',failed.map(x=>x.reason));
  setStatus(true, failed.length ? 'Settings LIVE · baadhi ya ripoti hazijapakiwa' : 'Admin amethibitishwa · Supabase LIVE');
  if (failed.length) showError('Mipangilio imeunganishwa. Kuna paneli isiyopatikana; angalia ruhusa za Reports / Audit / Events.');
 } catch (error) {
  setStatus(false,'Muunganisho umesimama'); showError(error.message || String(error));
 }
}
async function save() {
 if (!ready) return;
 readFields();
 const reason = $('zpc-reason').value.trim();
 if (reason.length < 5) { showError('Andika sababu yenye angalau herufi 5.'); return; }
 const button = $('zpc-save'); button.disabled = true; button.textContent = 'Inahifadhi...';
 try {
  const {data,error} = await db().rpc('zune_admin_save_product_card_config',{p_config:value,p_reason:reason});
  if (error) throw error;
  if (!data?.success) throw new Error('Supabase haikuthibitisha uhifadhi wa settings.');
  original = {...value}; $('zpc-reason').value = ''; showError('');
  window.zuneToast?.('Product Card settings zimehifadhiwa na audit log imerekodiwa.');
  await Promise.all([loadAudit(),loadConfig()]);
 } catch (error) { showError(error.message || String(error)); }
 finally { button.textContent = 'Hifadhi Mipangilio'; button.disabled = !ready; }
}
async function updateReport(select) {
 const previous = select.dataset.previous || select.querySelector('option[selected]')?.value || 'pending';
 select.disabled = true;
 try {
  const {error} = await db().from('zune_product_reports').update({status:select.value}).eq('id',select.dataset.reportId);
  if (error) throw error;
  select.dataset.previous = select.value;
  window.zuneToast?.('Hali ya ripoti imesasishwa.');
  await loadReports();
 } catch (error) { select.value = previous; showError('Ripoti haikubadilishwa: '+error.message); }
 finally { select.disabled = false; }
}
document.addEventListener('DOMContentLoaded', () => {
 $('zpc-save').addEventListener('click',save);
 $('zpc-refresh').addEventListener('click',load);
 $('zpc-reports-refresh').addEventListener('click',()=>loadReports().catch(e=>showError(e.message)));
 $('zpc-reset').addEventListener('click',()=>{value={...DEFAULT};renderForm();showError('Default zimewekwa kwenye preview tu. Hifadhi ili kuzitumia Marketplace.');});
 document.addEventListener('change',event=>{
  if (event.target.matches('[data-zpc-key]')) { value[event.target.dataset.zpcKey]=event.target.checked; preview(); }
  if (event.target.matches('[data-report-id]')) updateReport(event.target);
 });
 ['zpc-threshold','zpc-desktop','zpc-mobile','zpc-badges','zpc-image-ratio','zpc-title-lines','zpc-radius','zpc-density']
  .forEach(id=>$(id).addEventListener('change',preview));
 $('zpc-logout').addEventListener('click',async()=>{await db()?.auth.signOut();location.href='./index.html';});
 load();
});
})();