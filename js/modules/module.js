(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const state = { rows: [], meta: null, loading: false };
  const escText = value => {
    if (value === null || value === undefined || value === '') return '—';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  };
  const setText = (id, value) => { const el = $(id); if (el) el.textContent = value; };
  const setNotice = (message, kind = 'info') => {
    const host = $('toastHost') || $('modalHost');
    if (!host) return;
    let notice = $('moduleRuntimeNotice');
    if (!notice) {
      notice = document.createElement('div');
      notice.id = 'moduleRuntimeNotice';
      notice.className = kind === 'error' ? 'notice-box danger-zone-warning' : 'notice-box';
      notice.setAttribute('role', 'status');
      host.prepend(notice);
    }
    notice.textContent = message;
    notice.hidden = false;
  };
  const setMode = value => setText('dataMode', value);
  const dateValue = value => {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('sw-TZ');
  };
  const cellValue = (field, value) => {
    if (value === null || value === undefined || value === '') return '—';
    if (field.endsWith('_at') || field.endsWith('_date')) return dateValue(value);
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    return escText(value);
  };

  const statusOf = row => String(row.moderation_status ?? row.status ?? row.account_status ?? '').toLowerCase();

  function visibleRows() {
    const query = ($('searchBox')?.value || '').trim().toLowerCase();
    const status = ($('statusFilter')?.value || '').trim().toLowerCase();
    return state.rows.filter(row => {
      const matchesQuery = !query || state.meta.fields.some(field =>
        escText(row[field]).toLowerCase().includes(query));
      return matchesQuery && (!status || statusOf(row) === status);
    });
  }

  function render() {
    const meta = state.meta;
    const head = $('tableHead');
    const body = $('tableBody');
    if (!meta || !head || !body) return;
    head.replaceChildren();
    body.replaceChildren();

    meta.labels.forEach(label => {
      const th = document.createElement('th');
      th.textContent = label;
      head.appendChild(th);
    });

    const rows = visibleRows();
    if (!rows.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = meta.fields.length;
      td.className = 'empty-state';
      td.textContent = state.rows.length ? 'Hakuna rekodi zinazolingana na utafutaji.' : 'Hakuna rekodi zilizopatikana kwenye Supabase.';
      tr.appendChild(td);
      body.appendChild(tr);
    } else {
      rows.forEach(row => {
        const tr = document.createElement('tr');
        meta.fields.forEach(field => {
          const td = document.createElement('td');
          td.textContent = cellValue(field, row[field]);
          tr.appendChild(td);
        });
        body.appendChild(tr);
      });
    }

    const active = state.rows.filter(row => ['active', 'approved', 'published', 'healthy', 'success'].includes(statusOf(row))).length;
    const pending = state.rows.filter(row => ['pending', 'pending_review', 'under_review'].includes(statusOf(row))).length;
    const latest = state.rows.reduce((max, row) => {
      const value = row.updated_at || row.created_at;
      return value && (!max || new Date(value) > new Date(max)) ? value : max;
    }, null);
    setText('totalCount', state.rows.length.toLocaleString());
    setText('activeCount', active.toLocaleString());
    setText('pendingCount', pending.toLocaleString());
    setText('updatedCount', latest ? dateValue(latest) : '—');
    setText('recordCount', 'Inaonyesha ' + rows.length + ' kati ya ' + state.rows.length + ' rekodi');
    setMode('LIVE SUPABASE');
  }

  async function authorizeAdmin(client) {
    const { data: { session }, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!session?.user) {
      const back = encodeURIComponent(location.pathname + location.search);
      location.replace('../login.html?redirect=' + back);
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
    return profile;
  }

  async function load() {
    if (state.loading) return;
    state.loading = true;
    const refresh = $('refreshBtn');
    if (refresh) { refresh.disabled = true; refresh.textContent = 'Inapakia...'; }
    setMode('INAUNGANISHA...');
    const body = $('tableBody');
    if (body) {
      body.replaceChildren();
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = state.meta?.fields?.length || 5;
      cell.className = 'empty-state';
      cell.textContent = 'Inapakia taarifa za Supabase...';
      row.appendChild(cell); body.appendChild(row);
    }
    try {
      const client = window.zuneSupabase;
      if (!client) throw new Error('Supabase haijaunganishwa.');
      await authorizeAdmin(client);
      const meta = state.meta;
      if (!meta || !/^[a-z0-9_-]+$/.test(meta.table) ||
          !Array.isArray(meta.fields) || !meta.fields.length ||
          meta.fields.length !== meta.labels.length) {
        throw new Error('Module metadata haijakamilika au si sahihi.');
      }
      let query = client.from(meta.table).select(meta.fields.join(',')).limit(250);
      if (meta.fields.includes('created_at')) query = query.order('created_at', { ascending: false });
      const { data, error } = await query;
      if (error) throw error;
      state.rows = Array.isArray(data) ? data : [];
      render();
      const add = $('addBtn');
      if (add) add.hidden = true;
      const statusFilter = $('statusFilter');
      if (statusFilter && !meta.fields.some(field => ['status', 'account_status', 'moderation_status'].includes(field))) statusFilter.hidden = true;
      setNotice('Data inasomwa moja kwa moja kutoka Supabase. Module hii iko read-only hadi schema na ruhusa za uandishi zikaguliwe.', 'info');
    } catch (error) {
      state.rows = [];
      setMode('DATA SOURCE UNAVAILABLE');
      if (body) {
        body.replaceChildren();
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = state.meta?.fields?.length || 5;
        td.className = 'empty-state';
        td.textContent = 'Imeshindikana kuthibitisha data halisi: ' + (error.message || String(error));
        tr.appendChild(td); body.appendChild(tr);
      }
      setText('totalCount', '—'); setText('activeCount', '—');
      setText('pendingCount', '—'); setText('updatedCount', '—');
      setNotice('Hakuna demo data inayoonyeshwa. Rekebisha chanzo cha data au ruhusa za Supabase kisha ujaribu tena.', 'error');
      console.error('ZUNE Admin module load failed:', error);
    } finally {
      state.loading = false;
      if (refresh) { refresh.disabled = false; refresh.textContent = '↻ Refresh'; }
    }
  }

  function exportRows() {
    const rows = visibleRows();
    if (!rows.length) { setNotice('Hakuna rekodi za ku-export.', 'info'); return; }
    const meta = state.meta;
    const quote = value => {
      let text = escText(value);
      if (/^[=+@\-]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    };
    const csv = [meta.labels, ...rows.map(row => meta.fields.map(field => cellValue(field, row[field])))]
      .map(line => line.map(quote).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'zune-admin-' + meta.slug + '-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
  }

  function init(meta) {
    state.meta = meta || window.MODULE_META || null;
    if (!state.meta) return;
    $('refreshBtn')?.addEventListener('click', load, { once: true });
    $('searchBox')?.addEventListener('input', render, { once: true });
    $('statusFilter')?.addEventListener('change', render, { once: true });
    $('exportBtn')?.addEventListener('click', exportRows, { once: true });
    const add = $('addBtn');
    if (add) add.hidden = true;
    load();
  }

  document.addEventListener('DOMContentLoaded', () => init(window.MODULE_META));
  window.ZuneModule = { init, refresh: load };
  window.ZUNE_ADMIN_MODULE = { init, refresh: load };
})();
