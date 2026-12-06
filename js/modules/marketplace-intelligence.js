(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const state = { loading: false, range: '30d', data: null };
  const number = value => Number(value || 0).toLocaleString('en-TZ');
  const money = value => 'TSh ' + Number(value || 0).toLocaleString('en-TZ', { maximumFractionDigits: 2 });
  const set = (id, value) => { const node = $(id); if (node) node.textContent = value ?? '—'; };
  const rangeNames = { today: 'Leo', yesterday: 'Jana', '7d': 'Siku 7 zilizopita', '30d': 'Siku 30 zilizopita', '90d': 'Siku 90 zilizopita', month: 'Mwezi huu', lastMonth: 'Mwezi uliopita', all: 'Tangu mwanzo', custom: 'Kipindi maalum' };

  function dateWindow() {
    const now = new Date();
    let from, to = now;
    if (state.range === 'all') from = new Date('1970-01-01T00:00:00.000Z');
    else if (state.range === 'today') from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    else if (state.range === 'yesterday') {
      from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
      to = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    } else if (state.range === 'lastMonth') {
      from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      to = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (state.range === 'month') from = new Date(now.getFullYear(), now.getMonth(), 1);
    else if (state.range === 'custom') {
      const start = $('miFrom').value, finish = $('miTo').value;
      if (!start || !finish) throw new Error('Chagua tarehe ya mwanzo na mwisho.');
      from = new Date(start + 'T00:00:00');
      to = new Date(finish + 'T00:00:00');
      to.setDate(to.getDate() + 1);
      const selectedEnd = new Date(finish + 'T00:00:00');
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      if (Number.isNaN(+from) || Number.isNaN(+to) || from >= to || from > now || selectedEnd > todayStart) throw new Error('Tarehe ulizochagua si sahihi.');
    } else {
      const days = state.range === '7d' ? 7 : state.range === '90d' ? 90 : 30;
      from = new Date(now); from.setDate(from.getDate() - days);
    }
    return { from: from.toISOString(), to: to.toISOString() };
  }

  async function authorize(client) {
    const { data: { session }, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!session?.user) {
      location.replace('../login.html?redirect=' + encodeURIComponent(location.pathname + location.search));
      throw new Error('Ingia tena kwenye akaunti ya Admin.');
    }
    const { data: profile, error } = await client.from('profiles')
      .select('id,role,account_status').eq('id', session.user.id).maybeSingle();
    if (error) throw error;
    if (!profile || String(profile.role || '').toLowerCase() !== 'admin' ||
        /blocked|suspend|disabled|removed/i.test(String(profile.account_status || ''))) {
      await client.auth.signOut();
      throw new Error('Akaunti hii haina mamlaka ya Admin Mkuu.');
    }
  }

  function renderBars(hostId, rows, formatter) {
    const host = $(hostId); if (!host) return;
    host.replaceChildren();
    const max = Math.max(0, ...rows.map(row => Number(row.value) || 0));
    rows.forEach(item => {
      const row = document.createElement('div'); row.className = 'mi-bar-row';
      const top = document.createElement('div'); top.className = 'mi-bar-top';
      const label = item.href ? document.createElement('a') : document.createElement('span');
      label.textContent = item.label;
      if (item.href) label.href = item.href;
      const value = document.createElement('strong'); value.textContent = formatter(item.value);
      top.append(label, value);
      const track = document.createElement('div'); track.className = 'mi-track'; track.setAttribute('role', 'img');
      track.setAttribute('aria-label', item.label + ': ' + formatter(item.value));
      const fill = document.createElement('span');
      const amount = Math.max(0, Number(item.value) || 0);
      fill.style.width = (max > 0 ? Math.min(100, amount / max * 100) : 0) + '%';
      track.appendChild(fill); row.append(top, track); host.appendChild(row);
    });
  }

  function render(data, windowRange) {
    state.data = data;
    set('miSellers', number(data.sellers_total));
    set('miActiveSellers', number(data.sellers_active) + ' active sellers');
    set('miVerifiedStores', number(data.verified_stores_total));
    set('miProducts', number(data.products_total));
    set('miVisibleProducts', number(data.products_visible) + ' visible products');
    set('miNewProducts', number(data.products_new_period));
    set('miOrders', number(data.orders_period));
    set('miOrderOutcomes', number(data.orders_completed_period) + ' completed · ' + number(data.orders_cancelled_period) + ' cancelled');
    set('miGrossOrders', money(data.gross_completed_orders_period_tzs));
    set('miPaidPayments', money(data.payments_paid_period_tzs));
    set('miCommission', money(data.commission_completed_orders_period_tzs));

    renderBars('miGrowth', [
      { label: 'Watumiaji wapya', value: data.users_new_period, href: 'users.html' },
      { label: 'Sellers wapya', value: data.sellers_new_period, href: 'sellers.html' },
      { label: 'Bidhaa mpya', value: data.products_new_period, href: 'products.html' },
      { label: 'Oda zote', value: data.orders_period, href: 'orders.html' }
    ], number);
    renderBars('miCatalog', [
      { label: 'Sellers wote', value: data.sellers_total, href: 'sellers.html' },
      { label: 'Sellers active', value: data.sellers_active, href: 'sellers.html' },
      { label: 'Maduka verified', value: data.verified_stores_total, href: 'sellers.html' },
      { label: 'Bidhaa zote', value: data.products_total, href: 'products.html' },
      { label: 'Bidhaa zinazoonekana', value: data.products_visible, href: 'products.html' }
    ], number);
    renderBars('miOrdersChart', [
      { label: 'Completed', value: data.orders_completed_period, href: 'orders.html' },
      { label: 'Cancelled', value: data.orders_cancelled_period, href: 'orders.html' },
      { label: 'Pending sasa', value: data.orders_pending, href: 'orders.html' },
      { label: 'Confirmed sasa', value: data.orders_confirmed, href: 'orders.html' }
    ], number);
    renderBars('miPendingChart', [
      { label: 'Malipo pending / processing', value: data.payments_pending, href: 'payments.html' },
      { label: 'Verification payments pending', value: data.verification_payments_pending, href: 'verification.html' },
      { label: 'Withdrawals pending review / processing', value: data.withdrawals_pending, href: 'withdrawals.html' },
      { label: 'Delivery payouts pending', value: data.driver_payouts_pending, href: 'delivery.html' }
    ], number);
    renderBars('miFinanceChart', [
      { label: 'Oda zilizokamilika (gross value)', value: data.gross_completed_orders_period_tzs, href: 'orders.html' },
      { label: 'Malipo yaliyorekodiwa paid', value: data.payments_paid_period_tzs, href: 'payments.html' },
      { label: 'Verification fees paid', value: data.verification_payments_paid_period_tzs, href: 'verification.html' },
      { label: 'Commission iliyorekodiwa', value: data.commission_completed_orders_period_tzs, href: 'commissions.html' }
    ], money);
    renderBars('miLiabilityChart', [
      { label: 'Wallet liabilities', value: data.wallet_liabilities_tzs, href: 'wallets.html' },
      { label: 'Withdrawals zinazosubiri', value: data.withdrawals_pending_tzs, href: 'withdrawals.html' },
      { label: 'Admin wallet available balance', value: data.admin_wallet_available_tzs, href: 'wallets.html' },
      { label: 'Admin wallet credits (ledger)', value: data.admin_wallet_credits_tzs, href: 'wallets.html' },
      { label: 'Admin wallet debits (ledger)', value: data.admin_wallet_debits_tzs, href: 'wallets.html' }
    ], money);

    set('miPeriod', rangeNames[state.range] + ' · ' + new Date(windowRange.from).toLocaleDateString('sw-TZ') + ' – ' + new Date(windowRange.to).toLocaleDateString('sw-TZ'));
    const updated = data.generated_at ? new Date(data.generated_at).toLocaleString('sw-TZ') : 'muda haujaripotiwa';
    const status = $('miStatus');
    if (status) status.lastElementChild.textContent = 'LIVE SUPABASE · Imehakikiwa ' + updated;
    $('miError').hidden = true; $('miContent').hidden = false;
  }

  async function load() {
    if (state.loading) return;
    state.loading = true;
    const apply = $('miApply'), refresh = $('miRefresh');
    if (apply) { apply.disabled = true; apply.textContent = 'Inapakia…'; }
    if (refresh) refresh.disabled = true;
    $('miError').hidden = true; $('miContent').hidden = true;
    const status = $('miStatus'); if (status) status.lastElementChild.textContent = 'Inapakia data kutoka Supabase…';
    try {
      const client = window.zuneSupabase;
      if (!client) throw new Error('Supabase haijaunganishwa.');
      await authorize(client);
      const windowRange = dateWindow();
      const { data, error } = await client.rpc('admin_intelligence_overview', {
        p_from: windowRange.from, p_to: windowRange.to
      });
      if (error) throw error;
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('RPC haikurudisha muhtasari sahihi.');
      render(data, windowRange);
    } catch (error) {
      $('miContent').hidden = true;
      const box = $('miError'); box.hidden = false; box.classList.add('error');
      box.textContent = 'Takwimu halisi hazipatikani kwa sasa: ' + (error.message || String(error)) + '. Hakuna demo data au makadirio yatakayoonyeshwa.';
      if (status) status.lastElementChild.textContent = 'DATA SOURCE UNAVAILABLE';
      console.error('Marketplace & Financial Intelligence failed:', error);
    } finally {
      state.loading = false;
      if (apply) { apply.disabled = false; apply.textContent = 'Tumia'; }
      if (refresh) refresh.disabled = false;
    }
  }

  function exportCsv() {
    if (!state.data) { const box = $('miError'); box.hidden = false; box.textContent = 'Hakuna takwimu zilizothibitishwa za ku-export.'; return; }
    const d = state.data;
    const rows = [
      ['Metric', 'Value', 'Unit'],
      ['Sellers total', d.sellers_total, 'records'],
      ['Active sellers', d.sellers_active, 'records'],
      ['Verified active stores', d.verified_stores_total, 'records'],
      ['Products total', d.products_total, 'records'],
      ['Visible products', d.products_visible, 'records'],
      ['New products in period', d.products_new_period, 'records'],
      ['Orders in period', d.orders_period, 'records'],
      ['Completed orders in period', d.orders_completed_period, 'records'],
      ['Cancelled orders in period', d.orders_cancelled_period, 'records'],
      ['Completed order gross value', d.gross_completed_orders_period_tzs, 'TZS'],
      ['Paid payments recorded', d.payments_paid_period_tzs, 'TZS'],
      ['Recorded commission on completed orders', d.commission_completed_orders_period_tzs, 'TZS'],
      ['Paid verification fees', d.verification_payments_paid_period_tzs, 'TZS'],
      ['Wallet liabilities', d.wallet_liabilities_tzs, 'TZS'],
      ['Pending withdrawals', d.withdrawals_pending_tzs, 'TZS'],
      ['Admin wallet available balance', d.admin_wallet_available_tzs, 'TZS']
    ];
    const quote = value => {
      let text = value == null ? '' : String(value);
      if (/^[=+@\-]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    };
    const csv = rows.map(row => row.map(quote).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = 'zune-marketplace-financial-intelligence-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('miRange').addEventListener('change', event => {
      state.range = event.target.value;
      const custom = state.range === 'custom';
      $('miFrom').hidden = !custom; $('miTo').hidden = !custom;
    });
    $('miApply').addEventListener('click', load);
    $('miRefresh').addEventListener('click', load);
    $('miExport').addEventListener('click', exportCsv);
    load();
  });
  window.ZUNE_MARKETPLACE_INTELLIGENCE = { refresh: load };
})();
