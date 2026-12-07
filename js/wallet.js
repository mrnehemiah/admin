(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const core = () => window.ZUNE_CORE;
  const ui = () => window.ZUNE_LAYOUT;
  let legacyRows = [];

  const clean = value => String(value ?? '—');
  const fmtMoney = value => ui()?.money ? ui().money(value) : 'TZS ' + Number(value || 0).toLocaleString('en-TZ');
  const statusHtml = value => ui()?.status ? ui().status(value) : clean(value);

  function renderLegacy() {
    const body = $('walletTransactionsBody');
    if (!body) return;
    const query = ($('ztwSearch')?.value || '').trim().toLowerCase();
    const status = ($('ztwStatusFilter')?.value || '').toLowerCase();
    const rows = legacyRows.filter(row => {
      const haystack = [row.reference,row.transaction_type,row.direction,row.description,row.payment_reference,row.status].map(x=>clean(x).toLowerCase()).join(' ');
      return (!query || haystack.includes(query)) && (!status || clean(row.status).toLowerCase() === status);
    });
    $('ztwHistoryCount').textContent = rows.length.toLocaleString() + ' kati ya ' + legacyRows.length.toLocaleString() + ' rekodi';
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="7" class="empty-state">Hakuna rekodi zinazolingana na utafutaji.</td></tr>';
      return;
    }
    body.innerHTML = rows.map(row => '<tr>' +
      '<td>' + core().cfg && '' + '</td>' +
      '<td>' + ui().esc(row.transaction_type || '—') + '</td>' +
      '<td>' + ui().esc(row.direction || '—') + '</td>' +
      '<td>' + ui().esc(fmtMoney(row.amount)) + '</td>' +
      '<td>' + statusHtml(row.status) + '</td>' +
      '<td>' + ui().esc(row.payment_reference || '—') + '</td>' +
      '<td>' + ui().esc(ui().date(row.created_at)) + '</td>' +
      '</tr>').join('');
    body.querySelectorAll('tr').forEach((tr,index) => {
      const refCell = tr.children[0];
      const row = rows[index];
      refCell.textContent = row.reference || '—';
    });
  }

  function exportLegacy() {
    const rows = legacyRows;
    const header = ['Reference','Transaction Type','Direction','Amount','Currency','Status','Description','Payment Reference','Created At'];
    const values = rows.map(r => [r.reference,r.transaction_type,r.direction,r.amount,r.currency,r.status,r.description,r.payment_reference,r.created_at]);
    const csv = [header,...values].map(row => row.map(value => '"' + String(value ?? '').replace(/"/g,'""') + '"').join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], {type:'text/csv;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'zune-admin-wallet-legacy-transactions.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  async function load() {
    const refresh = $('ztwRefresh');
    if (refresh) refresh.disabled = true;
    $('ztwMasterBalance').textContent = 'Haijaunganishwa';
    $('ztwMasterNote').textContent = 'Treasury Ledger mpya bado haijajengwa. Salio la zamani la Marketing Wallet halitumiki kama salio kuu la kampuni.';
    try {
      if (window.ZUNE_AUTH_READY) await window.ZUNE_AUTH_READY;
      const client = core().db();
      if (!client) throw new Error('Supabase haijaunganishwa.');

      const [legacyResult, marketingResult] = await Promise.allSettled([
        core().allRows(core().cfg.TABLES.walletTransactions, 500),
        client.rpc('zune_admin_finance_dashboard')
      ]);

      if (legacyResult.status === 'fulfilled') {
        legacyRows = Array.isArray(legacyResult.value) ? legacyResult.value : [];
        $('ztwLegacyCount').textContent = legacyRows.length.toLocaleString();
        const inflows = legacyRows.filter(x => /credit|in|deposit|commission/i.test(x.direction || '') && /completed|approved|paid/i.test(x.status || '')).reduce((sum,x)=>sum+Number(x.amount||0),0);
        const outflows = legacyRows.filter(x => /debit|out|withdraw|expense/i.test(x.direction || '') && /completed|approved|paid/i.test(x.status || '')).reduce((sum,x)=>sum+Number(x.amount||0),0);
        $('ztwTotalInflows').textContent = fmtMoney(inflows);
        $('ztwTotalOutflows').textContent = fmtMoney(outflows);
        renderLegacy();
      } else {
        legacyRows = [];
        $('ztwLegacyCount').textContent = '—';
        $('ztwHistoryCount').textContent = 'Historia haipatikani';
        core().error('walletTransactionsBody', legacyResult.reason);
      }

      if (marketingResult.status === 'fulfilled' && !marketingResult.value.error) {
        const data = marketingResult.value.data || {};
        $('ztwMarketingBalance').textContent = 'Marketing/Coupon Wallet balance: ' + fmtMoney(data.available_balance || 0) + '. Hii ni akaunti tofauti na Master Treasury.';
      } else {
        $('ztwMarketingBalance').textContent = 'Marketing Wallet balance haikuweza kusomwa. Hii haiathiri Master Treasury.';
      }

      $('ztwAccountCount').textContent = 'Setup';
      $('ztwNetInflow').textContent = '—';
      $('ztwReserved').textContent = '—';
      $('ztwPendingApprovals').textContent = '—';
    } catch (error) {
      $('ztwMasterNote').textContent = 'Taarifa za sasa hazijapatikana: ' + (error?.message || 'Hitilafu ya mfumo');
      $('ztwHistoryCount').textContent = 'Imeshindikana kupakia';
      core()?.error('walletTransactionsBody', error);
    } finally {
      if (refresh) refresh.disabled = false;
      if (window.lucide?.createIcons) window.lucide.createIcons({attrs:{'stroke-width':1.9}});
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('ztwRefresh')?.addEventListener('click', load);
    $('ztwSearch')?.addEventListener('input', renderLegacy);
    $('ztwStatusFilter')?.addEventListener('change', renderLegacy);
    $('ztwExportLegacy')?.addEventListener('click', exportLegacy);
    load();
  });
  document.addEventListener('zune:page-changed', event => { if (event.detail.page === 'wallet') load(); });
  window.ZUNE_WALLET = {load, renderLegacy};
})();