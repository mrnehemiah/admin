(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const db = () => window.ZUNE_CORE?.db();
  const ui = () => window.ZUNE_LAYOUT;
  let currentPreview = null;
  let loading = false;

  const modules = [
    { key:'marketplace', title:'Marketplace', description:'Kusimamisha matumizi ya soko, browsing na checkout kwa wateja.' },
    { key:'accounts', title:'User Accounts', description:'Kusimamisha huduma za akaunti za watumiaji wa kawaida.' },
    { key:'seller_dashboard', title:'Seller Dashboard', description:'Kuzuia Seller kuingia na kutumia dashibodi yao.' },
    { key:'delivery', title:'Delivery System', description:'Kusimamisha huduma za Driver na shughuli za delivery.' }
  ];

  function esc(value) {
    return ui()?.esc(value ?? '—') ?? String(value ?? '—');
  }

  async function ensureAal2() {
    const client = db();
    if (!client) throw new Error('Supabase haijaunganishwa.');
    const { data: assurance, error: assuranceError } =
      await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError) throw assuranceError;
    if (assurance?.currentLevel === 'aal2') return;

    const { data: factors, error: factorError } = await client.auth.mfa.listFactors();
    if (factorError) throw factorError;
    const verified = [...(factors?.totp || []), ...(factors?.phone || [])]
      .find(factor => factor.status === 'verified');
    if (!verified) {
      throw new Error('Admin lazima awe na 2FA iliyothibitishwa kabla ya kutumia Danger Zone.');
    }

    const { data: challenge, error: challengeError } =
      await client.auth.mfa.challenge({ factorId: verified.id });
    if (challengeError) throw challengeError;
    const code = window.prompt(
      verified.factor_type === 'phone'
        ? 'Ingiza OTP iliyotumwa kwenye simu ya Admin:'
        : 'Ingiza code ya sasa kutoka kwenye Authenticator App:'
    );
    if (!code?.trim()) throw new Error('Uthibitishaji wa 2FA umeghairiwa.');
    const { error: verifyError } = await client.auth.mfa.verify({
      factorId: verified.id,
      challengeId: challenge.id,
      code: code.trim()
    });
    if (verifyError) throw verifyError;
    const { error: refreshError } = await client.auth.refreshSession();
    if (refreshError) throw refreshError;
    const { data: refreshed, error: refreshedError } =
      await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (refreshedError) throw refreshedError;
    if (refreshed?.currentLevel !== 'aal2') {
      throw new Error('MFA haijafikia kiwango AAL2. Jaribu tena.');
    }
  }

  async function invokeDanger(body) {
    const { data, error } = await db().functions.invoke('zune-danger-zone-admin', { body });
    if (error) {
      let detail = error.message || 'Danger Zone request failed.';
      try {
        const payload = await error.context?.json();
        if (payload?.error) detail = payload.error;
        if (payload?.code === 'MFA_REQUIRED') detail = 'Uthibitishaji wa 2FA unahitajika.';
      } catch (_) { /* retain the original error */ }
      throw new Error(detail);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }

  function renderControls(rows) {
    const host = $('dangerSystemControls');
    if (!host) return;
    const byKey = new Map((Array.isArray(rows) ? rows : []).map(row => [row.module, row]));
    host.innerHTML = modules.map(module => {
      const row = byKey.get(module.key);
      const enabled = row?.enabled !== false;
      return `
        <article class="danger-control-card">
          <div class="danger-control-head">
            <div><h4>${esc(module.title)}</h4><p>${esc(module.description)}</p></div>
            <span class="metric-icon" aria-hidden="true">⚠</span>
          </div>
          <span class="danger-control-status ${enabled ? '' : 'locked'}">${enabled ? 'OPEN · ACTIVE' : 'LOCKED'}</span>
          <button class="${enabled ? 'danger-btn' : 'primary-btn'}" type="button" data-danger-module="${esc(module.key)}" data-enabled="${enabled}">
            ${enabled ? 'Lock system' : 'Unlock system'}
          </button>
          <p style="margin-top:8px">${row?.updated_at ? 'Imesasishwa: ' + esc(new Date(row.updated_at).toLocaleString('sw-TZ')) : 'Hali ya awali'}</p>
          <p style="margin-top:5px">${row?.reason ? 'Sababu: ' + esc(row.reason) : ''}</p>
        </article>`;
    }).join('');
    host.querySelectorAll('[data-danger-module]').forEach(button => {
      button.addEventListener('click', () => toggleSystem(
        button.dataset.dangerModule,
        button.dataset.enabled === 'true'
      ));
    });
  }

  async function toggleSystem(moduleKey, currentlyEnabled) {
    const module = modules.find(item => item.key === moduleKey);
    if (!module) return;
    ui().openModal({
      title: currentlyEnabled ? 'Funga ' + module.title : 'Fungua ' + module.title,
      message: currentlyEnabled
        ? 'Huduma hii itazuiwa kwa watumiaji wa kawaida. Admin ataendelea kuwa na uwezo wa kuingia na kuifungua.'
        : 'Huduma hii itarejeshwa kwa watumiaji wenye ruhusa zao za kawaida.',
      confirmText: currentlyEnabled ? 'Funga mfumo' : 'Fungua mfumo',
      onConfirm: async reason => {
        if (reason.trim().length < 10) throw new Error('Sababu iwe na angalau herufi 10.');
        await ensureAal2();
        const { data, error } = await db().rpc('zune_admin_set_system_control', {
          p_module: moduleKey,
          p_enabled: !currentlyEnabled,
          p_reason: reason.trim()
        });
        if (error) throw error;
        if (!data?.module) throw new Error('Backend haikuthibitisha mabadiliko ya mfumo.');
        ui().toast(currentlyEnabled ? module.title + ' imefungwa.' : module.title + ' imefunguliwa.','success');
        await loadControls();
      }
    });
  }

  async function loadControls() {
    const host = $('dangerSystemControls');
    if (!host || loading) return;
    loading = true;
    host.innerHTML = '<div class="empty-state">Inapakia hali ya mifumo...</div>';
    try {
      if (window.ZUNE_AUTH_READY) await window.ZUNE_AUTH_READY;
      const { data, error } = await db().rpc('zune_admin_system_controls');
      if (error) throw error;
      renderControls(data || []);
    } catch (error) {
      host.innerHTML = `<div class="empty-state">Imeshindikana kuthibitisha hali ya mifumo: ${esc(error.message)}</div>`;
      console.error('Danger Zone controls load failed:', error);
    } finally {
      loading = false;
    }
  }

  function renderPreview(result) {
    const host = $('dangerDeletePreview');
    const form = $('dangerDeleteConfirmForm');
    if (!host || !form) return;
    currentPreview = result;
    host.hidden = false;
    form.hidden = true;
    const target = result.target || {};
    const blockers = Array.isArray(result.blockers) ? result.blockers : [];
    const blockersHtml = blockers.length
      ? '<ul>' + blockers.map(item =>
          `<li><strong>${esc(item.table)}</strong> · ${esc(item.column)} · ${esc(item.references)} record(s)</li>`
        ).join('') + '</ul>'
      : '<p>Hakuna foreign-key records zinazotegemea target hii kwenye ukaguzi wa sasa.</p>';
    host.innerHTML = `
      <h4>Matokeo ya ukaguzi: ${esc(target.name)}</h4>
      <p>Aina: ${esc(target.type)} · ID: ${esc(target.id)}</p>
      <span class="badge-pill ${result.can_delete ? 'success' : 'danger'}">${result.can_delete ? 'READY FOR CONFIRMATION' : 'DELETION BLOCKED'}</span>
      <p>${result.can_delete
        ? 'Ukaguzi wa mahusiano umepita. Uthibitisho wa mwisho wa password, MFA na sentensi ya kufuta bado unahitajika.'
        : 'Kuna rekodi zinazotegemea target hii. Hakuna kilichofutwa; rekodi hizi zinahitaji kuhifadhiwa au kuhamishwa kwa utaratibu salama kwanza.'}</p>
      ${blockersHtml}`;
    if (result.can_delete) {
      $('dangerExpectedPhrase').textContent = `DELETE ${String(target.type).toUpperCase()} ${target.name}`;
      form.hidden = false;
    }
  }

  async function previewDelete(event) {
    event.preventDefault();
    const type = $('dangerEntityType')?.value;
    const id = $('dangerEntityId')?.value.trim();
    if (!type || !id) return ui().toast('Chagua aina na weka Record ID.','warning');
    const button = $('dangerPreviewBtn');
    button.disabled = true;
    button.textContent = 'Inakagua records...';
    try {
      await ensureAal2();
      const result = await invokeDanger({
        action:'delete_preview',
        entity_type:type,
        entity_id:id
      });
      renderPreview(result);
      ui().toast(result.can_delete
        ? 'Ukaguzi umekamilika. Hakuna data iliyofutwa.'
        : 'Deletion imezuiwa ili kulinda rekodi zinazohusiana.','success');
    } catch (error) {
      ui().toast(error.message || 'Imeshindikana kukagua target.','error');
      $('dangerDeletePreview').hidden = true;
      $('dangerDeleteConfirmForm').hidden = true;
    } finally {
      button.disabled = false;
      button.textContent = 'Kagua rekodi kabla ya kufuta';
    }
  }

  async function permanentlyDelete(event) {
    event.preventDefault();
    if (!currentPreview?.can_delete) return ui().toast('Kwanza fanya ukaguzi wa target.','warning');
    const password = $('dangerAdminPassword')?.value || '';
    const reason = $('dangerDeleteReason')?.value.trim() || '';
    const typed = $('dangerTypedConfirmation')?.value.trim() || '';
    const target = currentPreview.target;
    const expected = `DELETE ${String(target.type).toUpperCase()} ${target.name}`;
    if (!password) return ui().toast('Password ya Admin inahitajika.','warning');
    if (reason.length < 10) return ui().toast('Sababu iwe na angalau herufi 10.','warning');
    if (typed !== expected) return ui().toast('Sentensi ya uthibitisho haifanani.','warning');
    if (!window.confirm(`Tahadhari: ${target.name} itafutwa kabisa ikiwa ukaguzi wa mwisho bado uko salama. Endelea?`)) return;

    const button = $('dangerPermanentDeleteBtn');
    button.disabled = true;
    button.textContent = 'Inatekeleza deletion...';
    try {
      await ensureAal2();
      const result = await invokeDanger({
        action:'permanently_delete',
        entity_type:target.type,
        entity_id:target.id,
        typed_confirmation:typed,
        password,
        reason
      });
      ui().toast(result.message || 'Permanent deletion imekamilika.','success');
      $('dangerDeleteLookupForm')?.reset();
      $('dangerDeleteConfirmForm')?.reset();
      $('dangerDeleteConfirmForm').hidden = true;
      $('dangerDeletePreview').hidden = true;
      currentPreview = null;
      document.dispatchEvent(new Event('zune:admin-refresh'));
    } catch (error) {
      ui().toast(error.message || 'Permanent deletion imeshindwa.','error');
    } finally {
      button.disabled = false;
      button.textContent = 'Permanent Delete — Thibitisha';
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('refreshDangerControlsBtn')?.addEventListener('click', loadControls);
    $('dangerDeleteLookupForm')?.addEventListener('submit', previewDelete);
    $('dangerDeleteConfirmForm')?.addEventListener('submit', permanentlyDelete);
    loadControls();
  });
  document.addEventListener('zune:page-changed', event => {
    if (event.detail?.page === 'danger-zone') loadControls();
  });
  window.ZUNE_DANGER_ZONE = { load:loadControls };
})();