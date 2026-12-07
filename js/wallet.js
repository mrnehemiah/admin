(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const core = () => window.ZUNE_CORE;
  const ui = () => window.ZUNE_LAYOUT;
  let legacyRows = [];
  let journalRows = [];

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

  function renderLegacyReconciliation() {
    const history = $('walletTransactionsBody')?.closest('.ztw-panel');
    if (!history) return;
    let panel = $('ztwLegacyReconciliation');
    if (!panel) {
      panel = document.createElement('section');
      panel.id = 'ztwLegacyReconciliation';
      panel.className = 'ztw-panel';
      panel.style.cssText = 'margin:0 0 18px;padding:18px;border:1px solid #d9b66c55;border-radius:14px;background:linear-gradient(135deg,#d9b66c12,#ffffff04)';
      history.parentNode.insertBefore(panel, history);
    }
    const rows = legacyRows.filter(row =>
      String(row.transaction_type || '').toLowerCase() === 'commission' &&
      String(row.direction || '').toLowerCase() === 'credit' &&
      String(row.status || '').toLowerCase() === 'completed' &&
      String(row.currency || 'TZS').toUpperCase() === 'TZS'
    );
    const total = rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
    const classify = row => {
      const description = String(row.description || '').toLowerCase();
      if (description.includes('marketplace commission')) return {
        label:'COD bado pending', note:'Oda imekamilika lakini payment_status ni pending; hakuna payment receipt/transaction.'
      };
      if (description.includes('previously withheld driver delivery deduction')) return {
        label:'Kuna tofauti', note:'Ledger imeandika TZS 500; driver payout record inaonyesha deduction TZS 90 pekee. Tofauti TZS 410 haijaelezwa.'
      };
      if (description.includes('delivery commission')) return {
        label:'Makato yapo; cash haijathibitishwa', note:'Driver payout ina deduction TZS 90 inayolingana, lakini hakuna uthibitisho wa kuingiza fedha benki/merchant.'
      };
      return {label:'Inahitaji uchunguzi',note:'Hakuna ushahidi wa kutosha.'};
    };
    panel.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">' +
        '<div><p class="ztw-eyebrow">LEGACY WALLET → MASTER TREASURY</p><h3 style="margin:4px 0 6px">Commission reconciliation</h3>' +
        '<p style="margin:0;color:var(--muted);font-size:11px;line-height:1.6">Rekodi za zamani zimeunganishwa na ukaguzi wa orders, COD status na driver deductions. Hakuna fedha zilizohamishwa.</p></div>' +
        '<span class="badge-pill warning">Haijathibitishwa</span></div>' +
      '<div style="display:flex;gap:12px;flex-wrap:wrap;margin:16px 0">' +
        '<div style="min-width:150px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:#ffffff05"><small style="display:block;color:var(--muted);font-size:10px">Rekodi za commission</small><strong style="display:block;font-size:20px;margin-top:5px">' + rows.length.toLocaleString() + '</strong></div>' +
        '<div style="min-width:180px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:#ffffff05"><small style="display:block;color:var(--muted);font-size:10px">Jumla ya kihistoria</small><strong style="display:block;font-size:20px;margin-top:5px">' + ui().esc(fmtMoney(total)) + '</strong></div>' +
        '<div style="min-width:150px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:#ffffff05"><small style="display:block;color:var(--muted);font-size:10px">Athari kwa Treasury Cash</small><strong style="display:block;font-size:20px;margin-top:5px">TZS 0.00</strong></div>' +
      '</div>' +
      '<div class="notice-box" style="margin-bottom:12px">Matokeo ya ukaguzi: marketplace commission TZS 834 inahusishwa na orders za Cash on Delivery zenye payment_status = pending. Delivery commission mbili za TZS 90 zina deductions zinazolingana lakini cash receipt haijathibitishwa. Rekodi ya TZS 500 inakinzana na driver deduction ya TZS 90 (tofauti TZS 410). Hakuna malipo yaliyoonekana kwenye payment records za oda hizi.</div>' +
      '<div class="table-wrap"><table><thead><tr><th>Reference</th><th>Kiasi</th><th>Tarehe</th><th>Matokeo ya uhakiki</th><th>Maelezo</th></tr></thead><tbody>' +
      (rows.length ? rows.map(row => { const verdict=classify(row); return '<tr><td>' + ui().esc(row.reference || '—') + '</td><td>' + ui().esc(fmtMoney(row.amount)) + '</td><td>' + ui().esc(ui().date(row.created_at)) + '</td><td><span class="badge-pill warning">' + ui().esc(verdict.label) + '</span></td><td style="white-space:normal;min-width:220px;max-width:360px">' + ui().esc(verdict.note) + '</td></tr>'; }).join('') : '<tr><td colspan="5" class="empty-state">Hakuna commission records zilizokamilika.</td></tr>') +
      '</tbody></table></div>';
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

  function renderJournals(rows) {
    const body = $('ztwJournalHistoryBody');
    if (!body) return;
    journalRows = Array.isArray(rows) ? rows : [];
    const query = ($('ztwJournalSearch')?.value || '').trim().toLowerCase();
    const method = ($('ztwJournalMethodFilter')?.value || '').toLowerCase();
    const filtered = journalRows.filter(row => {
      const haystack = [row.reference,row.source_method,row.source_reference,row.memo].map(x => clean(x).toLowerCase()).join(' ');
      return (!query || haystack.includes(query)) && (!method || clean(row.source_method).toLowerCase() === method);
    });
    const count = $('ztwJournalCount');
    if (count) count.textContent = filtered.length.toLocaleString() + ' kati ya ' + journalRows.length.toLocaleString() + ' journal za hivi karibuni';
    if (!filtered.length) {
      body.innerHTML = '<tr><td colspan="6" class="empty-state">Hakuna journal zinazolingana na utafutaji.</td></tr>';
      return;
    }
    body.innerHTML = filtered.map(row => '<tr>' +
      '<td>' + ui().esc(row.reference || '—') + '</td>' +
      '<td>' + ui().esc(row.source_method || '—') + '</td>' +
      '<td>' + ui().esc(row.memo || '—') + '</td>' +
      '<td>' + ui().esc(row.entry_count || 0) + '</td>' +
      '<td>' + (row.admin_confirmed ? '<span class="badge-pill success">Admin Mkuu</span><small>' + ui().esc(row.confirmation_note || 'Uthibitisho umehifadhiwa') + '</small>' : '<span class="badge-pill warning">Confirmation missing</span>') + '</td>' +
      '<td>' + ui().esc(ui().date(row.created_at)) + '</td></tr>').join('');
  }

  function exportJournals() {
    const header = ['Reference','Source Method','Source Reference','Memo','Entry Count','Admin Confirmed','Confirmation Note','Confirmed At','Created At'];
    const values = journalRows.map(r => [r.reference,r.source_method,r.source_reference,r.memo,r.entry_count,r.admin_confirmed,r.confirmation_note,r.confirmed_at,r.created_at]);
    const csv = [header,...values].map(row => row.map(value => '"' + String(value ?? '').replace(/"/g,'""') + '"').join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], {type:'text/csv;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'zune-master-treasury-journals.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  function populateJournalAccounts(accounts) {
    const debit = $('ztwDebitAccount');
    const credit = $('ztwCreditAccount');
    if (!debit || !credit) return;
    const options = (accounts || []).filter(a => a.is_active).map(a =>
      '<option value="' + ui().esc(a.account_code) + '">' +
      ui().esc(a.account_code + ' — ' + a.account_name) + '</option>').join('');
    debit.innerHTML = '<option value="">Chagua debit account</option>' + options;
    credit.innerHTML = '<option value="">Chagua credit account</option>' + options;
    debit.selectedIndex = 0;
    credit.selectedIndex = 0;
  }

  function closeJournal() {
    const modal = $('ztwJournalModal');
    if (modal) modal.hidden = true;
  }

  async function submitJournal(event) {
    event.preventDefault();
    const form = $('ztwJournalForm');
    const submit = $('ztwJournalSubmit');
    const method = $('ztwSourceMethod').value;
    const sourceReference = $('ztwSourceReference').value.trim();
    const debitAccount = $('ztwDebitAccount').value;
    const creditAccount = $('ztwCreditAccount').value;
    const amount = Number($('ztwJournalAmount').value);
    const memo = $('ztwJournalMemo').value.trim();
    const confirmationNote = $('ztwAdminConfirmationNote').value.trim();
    const adminConfirmed = $('ztwAdminConfirmed')?.checked === true;
    const reference = $('ztwJournalReference').value.trim() ||
      ('ZTR-' + Date.now().toString(36).toUpperCase());
    if (debitAccount === creditAccount) {
      window.alert('Chagua akaunti mbili tofauti kwa debit na credit.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      window.alert('Weka kiasi sahihi cha TZS. Hakuna kiwango cha biashara kilichowekwa bado.');
      return;
    }
    if (!adminConfirmed) {
      window.alert('Weka uthibitisho wa Admin kabla ya kurekodi journal.');
      return;
    }
    if (confirmationNote.length < 8 || confirmationNote.length > 1000) {
      window.alert('Eleza uthibitisho wa Admin kwa angalau herufi 8.');
      $('ztwAdminConfirmationNote').focus();
      return;
    }
    if (!['manual_adjustment','internal_transfer'].includes(method) && sourceReference.length < 4) {
      window.alert('Weka reference ya benki au payment provider.');
      $('ztwSourceReference').focus();
      return;
    }
    if (!window.confirm('Unathibitisha kuwa umekagua muamala na ushahidi wake? Journal ya TZS ' + amount.toLocaleString('en-TZ') +
      ' itaandikwa kama entry ya uhasibu pekee. Hakuna fedha zitakazotumwa benki au kwa payment provider.')) return;
    submit.disabled = true;
    submit.textContent = 'Inahifadhi...';
    try {
      const client = core().db();
      const result = await client.rpc('zune_admin_treasury_post_journal_connected', {
        p_reference: reference,
        p_source_method: method,
        p_source_reference: sourceReference || null,
        p_memo: memo,
        p_entries: [
          {account_code:debitAccount,debit:amount,credit:0,memo:memo},
          {account_code:creditAccount,debit:0,credit:amount,memo:memo}
        ],
        p_admin_confirmed: adminConfirmed,
        p_confirmation_note: confirmationNote
      });
      if (result.error) throw result.error;
      window.alert('Journal imehifadhiwa. Reference: ' + reference);
      form.reset();
      closeJournal();
      await load();
    } catch (error) {
      window.alert('Imeshindikana kuhifadhi journal: ' + (error?.message || 'Hitilafu ya mfumo'));
    } finally {
      submit.disabled = false;
      submit.textContent = 'Save journal entry';
    }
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
    $('ztwBackendStatus')?.classList.remove('ztw-status-ok');
    $('ztwBackendStatus')?.classList.add('ztw-status-warn');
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

      const [legacyResult, treasuryResult, marketingResult, financeLedgerResult] = await Promise.allSettled([
        core().allRows(core().cfg.TABLES.walletTransactions, 500),
        client.rpc('zune_admin_treasury_dashboard'),
        client.rpc('zune_admin_finance_dashboard'),
        client.rpc('zune_admin_finance_ledger_dashboard')
      ]);

      if (legacyResult.status === 'fulfilled') {
        legacyRows = Array.isArray(legacyResult.value) ? legacyResult.value : [];
        $('ztwLegacyCount').textContent = legacyRows.length.toLocaleString();
        renderLegacy();
        renderLegacyReconciliation();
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
        $('ztwPendingApprovals').textContent = 'Single Admin · no dual approval';
        $('ztwAccountCount').textContent = Number(data.account_count || 0).toLocaleString();
        $('ztwTotalInflows').textContent = fmtMoney(data.total_debits);
        $('ztwTotalOutflows').textContent = fmtMoney(data.total_credits);
        $('ztwBackendStatus').innerHTML = '<i data-lucide="shield-check"></i> Treasury Ledger connected';
        $('ztwBackendStatus').classList.remove('ztw-status-warn');
        $('ztwBackendStatus').classList.add('ztw-status-ok');
        const setRecon = (id, value) => { if ($(id)) $(id).textContent = value; };
        setRecon('ztwLedgerStatus', 'Backend connected · ' + Number(data.account_count || 0) + ' accounts');
        $('ztwLedgerStatus')?.classList.remove('ztw-status-warn');
        $('ztwLedgerStatus')?.classList.add('ztw-status-ok');
        setRecon('ztwReconLedger', 'Connected');
        setRecon('ztwReconBank', 'Not connected');
        setRecon('ztwReconProviders', 'Not connected');
        setRecon('ztwReconReserved', 'Tracked in ledger');
        setRecon('ztwReconciliationStatus', 'Partial · external feeds pending');
        renderAccounts(data.accounts || []);
        populateJournalAccounts(data.accounts || []);
        renderJournals(data.recent_journals || []);
      } else {
        const reason = treasuryResult.status === 'rejected'
          ? treasuryResult.reason?.message
          : treasuryResult.value?.error?.message;
        showTreasuryUnavailable(reason || 'RPC ya Treasury haijapatikana.');
        $('ztwLedgerStatus').textContent = 'Backend haipatikani';
        $('ztwLedgerStatus')?.classList.remove('ztw-status-ok');
        $('ztwLedgerStatus')?.classList.add('ztw-status-warn');
        if ($('ztwReconLedger')) $('ztwReconLedger').textContent = 'Unavailable';
        if ($('ztwReconReserved')) $('ztwReconReserved').textContent = 'Unverified';
        if ($('ztwReconciliationStatus')) $('ztwReconciliationStatus').textContent = 'Backend unavailable';
        $('ztwNetInflow').textContent = '—';
        $('ztwReserved').textContent = '—';
        $('ztwPendingApprovals').textContent = '—';
        $('ztwAccountCount').textContent = '—';
        $('ztwTotalInflows').textContent = '—';
        $('ztwTotalOutflows').textContent = '—';
        renderAccounts([]);
        populateJournalAccounts([]);
        renderJournals([]);
      }

      if (financeLedgerResult.status === 'fulfilled' && !financeLedgerResult.value.error) {
        const finance = financeLedgerResult.value.data || {};
        const setText = (id, value) => { if ($(id)) $(id).textContent = value; };
        setText('ztwFinanceAccountCount', Number(finance.account_count || 0).toLocaleString());
        setText('ztwFinanceJournalCount', Number(finance.journal_count || 0).toLocaleString());
        setText('ztwFinanceDebits', fmtMoney(finance.total_debits));
        setText('ztwFinanceCredits', fmtMoney(finance.total_credits));
        setText('ztwFinanceLegacyGap', Number(finance.unmirrored_treasury_journals || 0).toLocaleString());
        setText('ztwFinanceDriverGap', Number(finance.unmirrored_paid_driver_payouts || 0).toLocaleString());
        setText('ztwFinanceSellerGap', Number(finance.unmirrored_paid_seller_payouts || 0).toLocaleString());
        setText('ztwFinanceRefundGap', Number(finance.unmirrored_paid_refunds || 0).toLocaleString());
        setText('ztwFinanceCollections', Number(finance.active_collection_providers || 0).toLocaleString());
        setText('ztwFinanceDisbursements', Number(finance.active_disbursement_providers || 0).toLocaleString());
        setText('ztwFinanceDriverRules', Number(finance.active_driver_commission_rules || 0).toLocaleString());
        const hasFinanceJournals = Number(finance.journal_count || 0) > 0;
        setText('ztwFinanceBalanceStatus', !hasFinanceJournals ? 'No entries yet' : (finance.balanced ? 'Balanced' : 'Imbalance detected'));
        const status = $('ztwFinanceBridgeStatus');
        if (status) {
          status.textContent = !hasFinanceJournals
            ? 'Finance Ledger connected · no journal entries yet'
            : (finance.balanced ? 'Finance Ledger connected · double-entry balanced' : 'Finance Ledger requires reconciliation');
          status.classList.toggle('ztw-status-warn', hasFinanceJournals && !finance.balanced);
        }
      } else {
        const reason = financeLedgerResult.status === 'rejected' ? financeLedgerResult.reason?.message : financeLedgerResult.value?.error?.message;
        const status = $('ztwFinanceBridgeStatus');
        if (status) { status.textContent = 'Finance Ledger haipatikani: ' + (reason || 'RPC error'); status.classList.add('ztw-status-warn'); }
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
    $('ztwJournalSearch')?.addEventListener('input', () => renderJournals(journalRows));
    $('ztwJournalMethodFilter')?.addEventListener('change', () => renderJournals(journalRows));
    $('ztwExportJournals')?.addEventListener('click', exportJournals);
    $('ztwOpenJournal')?.addEventListener('click', () => {
      if (!$('ztwDebitAccount')?.options.length || $('ztwDebitAccount').options.length < 2) {
        window.alert('Akaunti za Treasury hazijapakiwa.');
        return;
      }
      $('ztwJournalModal').hidden = false;
    });
    $('ztwJournalClose')?.addEventListener('click', closeJournal);
    $('ztwJournalCancel')?.addEventListener('click', closeJournal);
    $('ztwJournalModal')?.addEventListener('click', event => {
      if (event.target === $('ztwJournalModal')) closeJournal();
    });
    $('ztwJournalForm')?.addEventListener('submit', submitJournal);
    $('ztwSourceMethod')?.addEventListener('change', () => {
      const method = $('ztwSourceMethod').value;
      $('ztwSourceReference').required = !['manual_adjustment','internal_transfer'].includes(method);
    });
    load();
  });
  document.addEventListener('zune:page-changed', event => { if (event.detail.page === 'wallet') load(); });
  window.ZUNE_WALLET = {load, renderLegacy, renderAccounts, renderJournals, exportJournals};
})();