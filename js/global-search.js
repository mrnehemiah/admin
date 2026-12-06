(() => {
  'use strict';
  const input = document.getElementById('globalSearch');
  const button = document.getElementById('globalSearchBtn');
  const panel = document.getElementById('globalSearchResults');
  if (!input || !button || !panel) return;

  const PAGE_TITLES = {
    'Watumiaji':'Watumiaji','Maombi ya Seller':'Maombi ya Seller','Maduka':'Maduka / Sellers',
    'Verified Badge Requests':'Verified Badge Requests','Bidhaa':'Bidhaa','Oda':'Orders',
    'Malipo':'Payments','Payment Transactions':'Payment Transactions','Order Payment Transactions':'Payment Transactions',
    'Wallet':'Wallet','Wallet Transactions':'Wallet Transactions','Wallet Ledger':'Wallet Ledger','Withdrawals':'Withdrawals',
    'Verification Applications':'Verification','Verification Requests':'Verification','Maombi ya Dereva':'Maombi ya Dereva',
    'Madereva':'List ya Driver','Malipo ya Dereva':'Malipo ya Dereva','Delivery Pricing':'Delivery & Pricing',
    'Delivery Operations':'Live Tracking','Coupons':'Coupons & Promotions','Ads Campaigns':'Ads Management',
    'Ads Reports':'Ads Management','Categories':'Categories','Product Reviews':'Product Reviews',
    'Product Questions':'Product Q&A','Product Answers':'Product Q&A','Support Tickets':'Support Tickets',
    'Support Messages':'Support Tickets','Disputes':'Disputes','Reels':'Reels Management','Reel Reports':'Reels Management',
    'Reel Challenges':'Reels Management','Slides':'Slides Management','Announcements':'Matangazo',
    'Admin Notifications':'Notifications','Admin Activity Logs':'Admin Audit Center','Security Events':'Security Center',
    'Admin Login Events':'Security Center','System Health':'System Health','Inventory Purchase Orders':'Inventory Management',
    'Inventory Suppliers':'Inventory Management','Inventory Warehouses':'Inventory Management','Inventory Stock':'Inventory Management'
  };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  let activeQuery = '', offset = 0, busy = false, results = [];
  const pageSize = 50;

  function show(html) { panel.innerHTML = html; panel.hidden = false; }
  function hide() { panel.hidden = true; panel.innerHTML = ''; }
  function render() {
    if (!results.length) {
      show('<div class="gs-empty">Hakuna matokeo yaliyopatikana. Jaribu jina, simu, email, ZUNE ID, Order ID, SKU au reference.</div>');
      return;
    }
    const groups = new Map();
    results.forEach((item, index) => {
      const key = item.module || 'Nyingine';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({item,index});
    });
    let markup = '<div class="gs-head"><span>Matokeo ya "'+esc(activeQuery)+'"</span><strong>'+results.length+' matokeo</strong></div>';
    groups.forEach((items, module) => {
      markup += '<section class="gs-group"><div class="gs-group-title"><span>'+esc(module)+'</span><span>'+items.length+'</span></div>';
      items.forEach(({item,index}) => {
        markup += '<button class="gs-item" type="button" data-gs-index="'+index+'"><strong>'+esc(item.title || item.record_id)+'</strong>'+
          '<small>'+esc(item.subtitle || '')+'</small><span class="gs-meta"><span>'+esc(PAGE_TITLES[module] || module)+'</span><span class="gs-status">'+esc(item.status || '—')+'</span></span></button>';
      });
      markup += '</section>';
    });
    if (results.length >= pageSize && results.length % pageSize === 0) markup += '<button class="gs-more" id="globalSearchMore" type="button">Pakia matokeo mengine</button>';
    show(markup);
  }
  async function search(loadMore = false) {
    const query = input.value.trim();
    if (query.length < 2) { show('<div class="gs-empty">Andika angalau herufi 2 kutafuta kwenye moduli zote za Admin.</div>'); return; }
    if (busy) return;
    if (!loadMore) { activeQuery = query; offset = 0; results = []; }
    else if (query !== activeQuery) return search(false);
    busy = true;
    if (!loadMore) show('<div class="gs-empty">Inatafuta kwenye taarifa za ZUNE Admin…</div>');
    const more = document.getElementById('globalSearchMore');
    if (more) { more.disabled = true; more.textContent = 'Inapakia…'; }
    try {
      if (window.ZUNE_AUTH_READY) await window.ZUNE_AUTH_READY;
      const client = window.zuneSupabase;
      if (!client) throw new Error('Supabase haijaunganishwa. Tafadhali ingia tena kwenye Admin.');
      const {data,error} = await client.rpc('admin_global_search', {p_query:activeQuery,p_limit:pageSize,p_offset:offset});
      if (error) throw error;
      const rows = Array.isArray(data) ? data : [];
      results = results.concat(rows);
      offset += rows.length;
      render();
    } catch (error) {
      console.error('ZUNE Admin global search failed:', error);
      show('<div class="gs-error">Utafutaji umeshindikana: '+esc(error?.message || 'Hitilafu isiyojulikana')+'<br>Hakikisha umeingia kama Admin na RPC imeunganishwa.</div>');
    } finally { busy = false; }
  }
  function openResult(item) {
    window.ZUNE_GLOBAL_SEARCH_SELECTION = item;
    if (item.target === 'reels.html') { window.location.href = 'reels.html'; return; }
    const page = String(item.target || '').replace(/^#/, '');
    if (window.ZUNE_ROUTER?.show && page) window.ZUNE_ROUTER.show(page);
    else if (item.target) window.location.hash = item.target;
    hide();
  }
  button.addEventListener('click', () => search(false));
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); search(false); }
    if (event.key === 'Escape') hide();
  });
  panel.addEventListener('click', event => {
    const more = event.target.closest('#globalSearchMore');
    if (more) { search(true); return; }
    const row = event.target.closest('[data-gs-index]');
    if (!row) return;
    const item = results[Number(row.dataset.gsIndex)];
    if (item) openResult(item);
  });
  document.addEventListener('click', event => {
    if (!panel.hidden && !panel.contains(event.target) && !input.contains(event.target) && !button.contains(event.target)) hide();
  });
  window.ZUNE_GLOBAL_SEARCH = {search,close:hide};
})();