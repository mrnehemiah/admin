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
      '<td>' + ui().esc(row.reference || '—') + '</td>' +
      '<td>' + ui().esc(row.transaction_type || '—') + '</td>' +
      '<td>' + ui().esc(row.direction || '—') + '</td>' +
      '<td>' + ui().esc(fmtMoney(row.amount)) + '</td>' +
      '<td>' + statusHtml(row.status) + '</td>' +
      '<td>' + ui().esc(row.payment_reference || '—') + '</td>' +
      '<td>' + ui().esc(ui().date(row.created_at)) + '</td>' +
      '</tr>').join('');
  }

  function renderAccounts(accounts) {
    const host = $('ztwAccountGrid');
    if (!host) return;
    const icons = {
      cash:'landmark', clearing:'arrow-left-right', payable:'users',
      reserve:'shield-check', equity:'building-2', revenue:'trending-up', expense:'briefcase-business'
    };
    if (!Array.isArray(accounts) || !accounts.length) {
      host.innerHTML = '<article class="ztw-account-card"><div><strong>Hakuna akaunti</strong><small>Hakuna akaunti za Treasury zilizopatikana.</small></div></article>';
      return;
    }
    host.innerHTML = accounts.map(account => {
      const group = clean(account.account_group);
      return '<article class="ztw-account-card' + (group === 'cash' ? ' ztw-account-main' : '') + '">' +
        '<span class="ztw-account-icon"><i data-lucide="' + (icons[group] || 'wallet') + '"></i></span>' +
        '<div><strong>' + ui().esc(account.account_name) + '</strong><small>' + ui().esc(account.account_code + ' · ' + group) + '</small></div>' +
        '<b>' + ui().esc(fmtMoney(account.balance)) + '</b></article>';
    }).join('');
  }

  function exportLegacy() {
    const header = ['Reference','Transaction Type','Direction','Amount','Currency','Status','Description','Payment Reference','Created At'];
    const values = legacyRows.map(r => [r.reference,r.transaction_type,r.direction,r.amount,r.currency,r.status,r.description,r.payment_reference,r.created_at]);
    const csv = [header,...values].map(row => row.map(value => '"' + String(value ?? '').replace(/"/g,'""') + '"').join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], {type:'text/csv;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'zune-admin-wallet-legacy-transactions.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  function showTreasuryUnavailable(message) {
    $('ztwMasterBalance').textContent = 'Haipatikani';
    $('ztwMasterNote').textContent = message || 'Treasury dashboard haijaweza kupakiwa.';
    $('ztwBackendStatus').innerHTML = '<i data-lucide="alert-triangle"></i> Treasury haijaunganishwa';
  }

  async function load() {
    const refresh = $('ztwRefresh');
    if (refresh) refresh.disabled = true;
    $('ztwMasterBalance').textContent = 'Inapakia...';
    $('ztwMasterNote').textContent = 'Inasoma salio kutoka Master Treasury Ledger; Marketing Wallet haitachanganywa hapa.';
    try {
      if (window.ZUNE_AUTH_READY) await window.ZUNE_AUTH_READY;
      const client = core().db();
      if (!client) throw new Error('Supabase haijaunganishwa.');

      const [legacyResult, treasuryResult, marketingResult] = await Promise.allSettled([
        core().allRows(core().cfg.TABLES.walletTransactions, 500),
        client.rpc('zune_admin_treasury_dashboard'),
        client.rpc('zune_admin_finance_dashboard')
      ]);

      if (legacyResult.status === 'fulfilled') {
        legacyRows = Array.isArray(legacyResult.value) ? legacyResult.value : [];
        $('ztwLegacyCount').textContent = legacyRows.length.toLocaleString();
        renderLegacy();
      } else {
        legacyRows = [];
        $('ztwLegacyCount').textContent = '—';
        $('ztwHistoryCount').textContent = 'Historia haipatikani';
        core().error('walletTransactionsBody', legacyResult.reason);
      }

      if (treasuryResult.status === 'fulfilled' && !treasuryResult.value.error) {
        const data = treasuryResult.value.data || {};
        $('ztwMasterBalance').textContent = fmtMoney(data.cash_balance);
        $('ztwMasterNote').textContent = 'Salio la Main Treasury Cash kutoka kwenye journal iliyosajiliwa. Fedha za clearing zinaonyeshwa tofauti; miamala isiyorekodiwa haijajumuishwa.';
        $('ztwNetInflow').textContent = fmtMoney(data.clearing_balance);
        $('ztwReserved').textContent = fmtMoney(data.refund_reserve_balance);
        $('ztwPendingApprovals').textContent = 'Admin pekee';
        $('ztwAccountCount').textContent = Number(data.account_count || 0).toLocaleString();
        $('ztwTotalInflows').textContent = fmtMoney(data.total_debits);
        $('ztwTotalOutflows').textContent = fmtMoney(data.total_credits);
        $('ztwBackendStatus').innerHTML = '<i data-lucide="shield-check"></i> Treasury Ledger connected';
        $('ztwBackendStatus').classList.remove('ztw-status-warn');
        renderAccounts(data.accounts || []);
      } else {
        const reason = treasuryResult.status === 'rejected'
          ? treasuryResult.reason?.message
          : treasuryResult.value?.error?.message;
        showTreasuryUnavailable(reason || 'RPC ya Treasury haijapatikana.');
        $('ztwNetInflow').textContent = '—';
        $('ztwReserved').textContent = '—';
        $('ztwPendingApprovals').textContent = '—';
        $('ztwAccountCount').textContent = '—';
        $('ztwTotalInflows').textContent = '—';
        $('ztwTotalOutflows').textContent = '—';
        renderAccounts([]);
      }

      if (marketingResult.status === 'fulfilled' && !marketingResult.value.error) {
        const data = marketingResult.value.data || {};
        $('ztwMarketingBalance').textContent = 'Marketing/Coupon Wallet balance: ' + fmtMoney(data.available_balance || 0) + '. Hii ni akaunti tofauti na Master Treasury.';
      } else {
        $('ztwMarketingBalance').textContent = 'Marketing Wallet balance haikuweza kusomwa. Hii haiathiri Master Treasury.';
      }
    } catch (error) {
      showTreasuryUnavailable(error?.message || 'Hitilafu ya mfumo');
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
  window.ZUNE_WALLET = {load, renderLegacy, renderAccounts};
})();