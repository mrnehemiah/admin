
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const state = { signals: [], loading: false, saving: false };
  const db = () => window.zuneSupabase;
  const value = v => v == null || v === '' ? '—' : String(v);
  const date = v => {
    if (!v) return '—';
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? value(v) : d.toLocaleString('sw-TZ');
  };
  const money = v => v == null ? '—' : 'TZS ' + Number(v).toLocaleString('en-TZ',{minimumFractionDigits:2,maximumFractionDigits:2});
  const toast = (message, bad=false) => {
    const host = $('adminToastRegion');
    if (!host) { window.alert(message); return; }
    const node = document.createElement('div');
    node.className = 'toast';
    node.textContent = message;
    node.style.borderColor = bad ? '#e36e70' : '#36b982';
    host.appendChild(node);
    window.setTimeout(() => node.remove(), 5000);
  };
  const set = (id,v) => { if ($(id)) $(id).textContent = value(v); };
  const severityRank = s => ({critical:0,high:1,medium:2,low:3,info:4})[String(s||'').toLowerCase()] ?? 5;
  function badge(text, cls) {
    const el = document.createElement('span');
    el.className = cls + ' ' + String(text||'unknown').toLowerCase();
    el.textContent = value(text).replaceAll('_',' ');
    return el;
  }
  function cell(row,text) {
    const td = document.createElement('td');
    td.textContent = value(text);
    row.appendChild(td);
    return td;
  }
  function renderMetrics(m) {
    set('fscTotalSignals',m.total_signals ?? 0);
    set('fscCriticalSignals',m.critical_signals ?? 0);
    set('fscHighSignals',m.high_signals ?? 0);
    set('fscDuplicateSignals',m.duplicate_signals ?? 0);
    set('fscDuplicatePayoutSignals',m.duplicate_payout_signals ?? 0);
    set('fscDuplicateWithdrawalSignals',m.duplicate_withdrawal_signals ?? 0);
    set('fscStaleWithdrawals',m.stale_withdrawals ?? 0);
    set('fscWithdrawalBursts',m.withdrawal_bursts ?? 0);
    set('fscDuplicateWalletEntries',m.duplicate_wallet_entries ?? 0);
    set('fscStaleSellerPayouts',m.stale_seller_payouts ?? 0);
    set('fscStaleRefunds',m.stale_wallet_refunds ?? 0);
    set('fscWebhookFailures',m.webhook_failures ?? 0);
    set('fscStalePayments',m.stale_pending_payments ?? 0);
    set('fscOpenDisputes',m.open_disputes ?? 0);
    set('fscNeedsReview',m.needs_review ?? 0);
    set('fscAdminInvariant',m.single_admin_invariant_ok ? 'OK · one active Admin' : 'REVIEW · admin count: ' + value(m.active_admin_accounts));
    set('fscGeneratedAt',date(state.generatedAt));
  }
  function renderSignals() {
    const body = $('fscSignalsBody');
    if (!body) return;
    body.replaceChildren();
    const q = String($('fscSearch')?.value||'').trim().toLowerCase();
    const severity = String($('fscSeverity')?.value||'').toLowerCase();
    const type = String($('fscType')?.value||'').toLowerCase();
    const rows = state.signals.filter(s => {
      const hay = [s.signal_type,s.signal_reference,s.summary,s.review_status,s.review_note].map(value).join(' ').toLowerCase();
      return (!q || hay.includes(q)) && (!severity || String(s.severity).toLowerCase()===severity) &&
        (!type || String(s.signal_type).toLowerCase()===type);
    }).sort((a,b) => severityRank(a.severity)-severityRank(b.severity) || new Date(b.last_seen_at)-new Date(a.last_seen_at));
    if (!rows.length) {
      const tr = document.createElement('tr'), td = document.createElement('td');
      td.colSpan = 8;
      td.className = 'sc-empty';
      td.textContent = state.signals.length ? 'Hakuna signal inayolingana na vichujio.' : 'Hakuna financial risk signal iliyopatikana kwenye data iliyokaguliwa.';
      tr.appendChild(td); body.appendChild(tr);
    }
    rows.forEach(signal => {
      const tr = document.createElement('tr');
      cell(tr,signal.signal_type.replaceAll('_',' '));
      const sev = cell(tr,''); sev.appendChild(badge(signal.severity,'fsc-severity'));
      cell(tr,signal.signal_reference);
      cell(tr,signal.affected_records);
      cell(tr,signal.amount == null ? '—' : money(signal.amount));
      cell(tr,date(signal.last_seen_at));
      const status = cell(tr,''); status.appendChild(badge(signal.review_status||'open','fsc-status'));
      const action = cell(tr,'');
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'fsc-action'; btn.textContent = 'Review';
      btn.addEventListener('click',() => openReview(signal));
      action.appendChild(btn);
      body.appendChild(tr);
    });
    set('fscSignalCount',rows.length + ' / ' + state.signals.length + ' signals');
  }
  function openReview(signal) {
    $('fscSignalKey').value = signal.signal_key;
    $('fscSignalType').value = signal.signal_type;
    $('fscSignalReference').value = signal.signal_reference || '';
    $('fscSignalSeverity').value = signal.severity || 'medium';
    $('fscSignalSummary').value = signal.summary || '';
    $('fscReviewTarget').textContent = signal.signal_type.replaceAll('_',' ') + ' · ' + value(signal.signal_reference);
    $('fscReviewCurrent').textContent = 'Current status: ' + value(signal.review_status||'open');
    $('fscReviewDecision').value = ['investigating','confirmed','false_positive','resolved'].includes(signal.review_status) ? signal.review_status : 'investigating';
    $('fscReviewReason').value = '';
    $('fscReviewModal').hidden = false;
    $('fscReviewReason').focus();
  }
  function closeReview() {
    if ($('fscReviewModal')) $('fscReviewModal').hidden = true;
  }
  async function saveReview(event) {
    event.preventDefault();
    if (state.saving) return;
    const reason = $('fscReviewReason').value.trim();
    if (reason.length < 8 || reason.length > 500) {
      toast('Sababu lazima iwe na herufi 8 hadi 500.',true);
      $('fscReviewReason').focus();
      return;
    }
    const submit = $('fscReviewSubmit');
    state.saving = true;
    submit.disabled = true;
    submit.textContent = 'Inahifadhi...';
    try {
      const {data,error} = await db().rpc('zune_admin_review_financial_risk',{
        p_signal_key:$('fscSignalKey').value,
        p_signal_type:$('fscSignalType').value,
        p_signal_reference:$('fscSignalReference').value,
        p_severity:$('fscSignalSeverity').value,
        p_summary:$('fscSignalSummary').value,
        p_decision:$('fscReviewDecision').value,
        p_reason:reason
      });
      if (error) throw error;
      toast('Financial risk review imehifadhiwa: ' + value(data?.status));
      closeReview();
      await refresh();
    } catch (error) {
      toast(error?.message || 'Imeshindikana kuhifadhi review.',true);
    } finally {
      state.saving = false;
      submit.disabled = false;
      submit.textContent = 'Save review';
    }
  }
  function exportSignals() {
    if (!state.signals.length) { toast('Hakuna financial risk signals za ku-export.'); return; }
    const fields = ['signal_type','severity','signal_reference','affected_records','amount','first_seen_at','last_seen_at','summary','review_status','review_note'];
    const quote = v => {
      let s = value(v);
      if (/^[=+\-@]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g,'""') + '"';
    };
    const csv = [fields,...state.signals.map(r => fields.map(f => r[f]))].map(r => r.map(quote).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
    const a = document.createElement('a');
    a.href=url; a.download='zune-financial-risk-signals-'+new Date().toISOString().slice(0,10)+'.csv';
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }
  async function refresh() {
    if (state.loading) return;
    state.loading = true;
    const btn = $('fscRefresh');
    if (btn) { btn.disabled=true; btn.textContent='Scanning...'; }
    set('fscMode','SCANNING');
    try {
      const client = db();
      if (!client) throw new Error('Supabase haijaunganishwa kwenye Admin.');
      if (window.ZUNE_AUTH_READY) await window.ZUNE_AUTH_READY;
      const {data,error} = await client.rpc('zune_admin_financial_security_snapshot',{p_limit:200});
      if (error) throw error;
      if (!data || typeof data !== 'object') throw new Error('Financial security RPC haikurudisha snapshot sahihi.');
      state.signals = Array.isArray(data.signals) ? data.signals : [];
      state.generatedAt = data.generated_at;
      renderMetrics(data.metrics || {});
      renderSignals();
      set('fscMode','LIVE · SUPABASE');
      set('fscBackendNote','Scan imekamilika. Signals ni viashiria vya ukaguzi, si uthibitisho wa fraud. Hakuna malipo yaliyofungwa au fedha zilizohamishwa na scanner hii.');
    } catch (error) {
      state.signals = [];
      renderSignals();
      set('fscMode','UNAVAILABLE');
      set('fscBackendNote','Financial risk scanner haipatikani: ' + (error?.message || 'Unknown error'));
      ['fscTotalSignals','fscCriticalSignals','fscHighSignals','fscDuplicateSignals','fscDuplicatePayoutSignals','fscDuplicateWithdrawalSignals','fscStaleWithdrawals','fscWithdrawalBursts','fscDuplicateWalletEntries','fscStaleSellerPayouts','fscStaleRefunds','fscWebhookFailures','fscStalePayments','fscOpenDisputes','fscNeedsReview'].forEach(id=>set(id,'—'));
      toast(error?.message || 'Financial security scan imeshindwa.',true);
    } finally {
      state.loading = false;
      if (btn) { btn.disabled=false; btn.textContent='↻ Run scan'; }
    }
  }
  document.addEventListener('DOMContentLoaded',() => {
    $('fscRefresh')?.addEventListener('click',refresh);
    $('fscExport')?.addEventListener('click',exportSignals);
    $('fscSearch')?.addEventListener('input',renderSignals);
    $('fscSeverity')?.addEventListener('change',renderSignals);
    $('fscType')?.addEventListener('change',renderSignals);
    $('fscReviewForm')?.addEventListener('submit',saveReview);
    $('fscReviewCancel')?.addEventListener('click',closeReview);
    $('fscReviewClose')?.addEventListener('click',closeReview);
    $('fscReviewModal')?.addEventListener('click',event=>{if(event.target===$('fscReviewModal'))closeReview();});
    refresh();
  });
  document.addEventListener('zune:page-changed',event=>{if(event.detail?.page==='security')refresh();});
  window.ZUNE_FINANCIAL_SECURITY = {refresh,exportSignals};
})();
