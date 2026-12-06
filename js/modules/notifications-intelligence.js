(() => {
'use strict';
const $ = id => document.getElementById(id);
const state = { range: '30d', outbox: [], logs: [], health: [], channels: [], types: [], templates: [], loading: false };
const fmt = value => Number(value || 0).toLocaleString('en-TZ');
const set = (id, value) => { const el = $(id); if (el) el.textContent = value ?? '—'; };
const rangeStart = () => {
  if (state.range === 'all') return null;
  const date = new Date();
  date.setDate(date.getDate() - (state.range === '7d' ? 7 : state.range === '90d' ? 90 : 30));
  return date.toISOString();
};
async function authorize(client) {
  const { data: { session }, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session?.user) {
    location.replace('../login.html?redirect=' + encodeURIComponent(location.pathname + location.search));
    throw new Error('Ingia tena kwenye akaunti ya Admin.');
  }
  const { data: profile, error } = await client.from('profiles').select('id,role,account_status').eq('id', session.user.id).maybeSingle();
  if (error) throw error;
  if (!profile || String(profile.role || '').toLowerCase() !== 'admin' || /blocked|suspend|disabled|removed/i.test(String(profile.account_status || ''))) {
    await client.auth.signOut();
    throw new Error('Akaunti hii haina mamlaka ya Admin.');
  }
}
async function fetchRows(client, table, columns, dateField) {
  const start = rangeStart();
  let rows = [], offset = 0;
  while (offset < 20000) {
    let query = client.from(table).select(columns).order(dateField, { ascending: false }).range(offset, offset + 999);
    if (start) query = query.gte(dateField, start);
    const { data, error } = await query;
    if (error) throw new Error(table + ': ' + error.message);
    const batch = Array.isArray(data) ? data : [];
    rows.push(...batch);
    if (batch.length < 1000) break;
    offset += 1000;
  }
  if (rows.length >= 20000) throw new Error(table + ': kikomo cha rekodi 20,000 kimefikiwa; chagua kipindi kifupi.');
  return rows;
}
async function fetchStatic(client, table, columns) {
  const { data, error } = await client.from(table).select(columns).limit(500);
  if (error) throw new Error(table + ': ' + error.message);
  return Array.isArray(data) ? data : [];
}
function counts(rows, key) {
  return rows.reduce((acc, row) => { const value = String(row[key] || 'unknown').toLowerCase(); acc[value] = (acc[value] || 0) + 1; return acc; }, {});
}
function barList(id, values) {
  const host = $(id);
  if (!host) return;
  host.replaceChildren();
  const entries = Object.entries(values).sort((a, b) => b[1] - a[1]);
  if (!entries.length) { const p = document.createElement('p'); p.className = 'nci-empty'; p.textContent = 'Hakuna rekodi'; host.append(p); return; }
  const max = Math.max(1, ...entries.map(item => item[1]));
  entries.forEach(([label, value]) => {
    const row = document.createElement('div'); row.className = 'nci-bar-row';
    const top = document.createElement('div'); top.className = 'nci-bar-top';
    const name = document.createElement('span'); name.textContent = label.replaceAll('_', ' ');
    const number = document.createElement('b'); number.textContent = fmt(value);
    top.append(name, number);
    const track = document.createElement('div'); track.className = 'nci-track';
    const fill = document.createElement('span'); fill.style.width = Math.max(2, value / max * 100) + '%';
    track.append(fill); row.append(top, track); host.append(row);
  });
}
function render() {
  const out = state.outbox, logs = state.logs;
  const sent = out.filter(row => row.status === 'sent').length;
  const failed = out.filter(row => row.status === 'dead_letter' || row.status === 'failed').length;
  const queued = out.filter(row => row.status === 'queued' || row.status === 'sending').length;
  const retries = logs.filter(row => row.status === 'retry_scheduled').length;
  const attempts = logs.length;
  const successRate = attempts ? Math.round(logs.filter(row => row.status === 'sent').length / attempts * 100) : 0;
  set('nciTotal', fmt(out.length)); set('nciSent', fmt(sent)); set('nciFailed', fmt(failed)); set('nciQueued', fmt(queued));
  set('nciRetries', fmt(retries)); set('nciAttempts', fmt(attempts)); set('nciSuccessRate', attempts ? successRate + '%' : '—');
  set('nciTypes', fmt(state.types.filter(row => row.enabled).length));
  barList('nciOutboxStatus', counts(out, 'status'));
  barList('nciChannels', counts(out, 'channel'));
  barList('nciDeliveryStatus', counts(logs, 'status'));
  barList('nciProviders', counts(logs, 'provider'));
  barList('nciTemplateStatus', counts(state.templates, 'status'));
  barList('nciHealth', counts(state.health, 'status'));
  const channelHost = $('nciChannelRows'); channelHost.replaceChildren();
  state.channels.forEach(row => {
    const tr = document.createElement('tr');
    [row.channel, row.enabled ? 'Imewashwa' : 'Imezimwa', row.updated_at ? new Date(row.updated_at).toLocaleString('sw-TZ') : '—'].forEach(value => {
      const td = document.createElement('td'); td.textContent = value; tr.append(td);
    });
    channelHost.append(tr);
  });
  const healthHost = $('nciHealthRows'); healthHost.replaceChildren();
  state.health.slice(0, 10).forEach(row => {
    const tr = document.createElement('tr');
    [row.component, row.status, row.latency_ms == null ? '—' : fmt(row.latency_ms) + ' ms', new Date(row.checked_at).toLocaleString('sw-TZ')].forEach(value => {
      const td = document.createElement('td'); td.textContent = value; tr.append(td);
    });
    healthHost.append(tr);
  });
  const latest = [...out.map(r => r.created_at), ...logs.map(r => r.attempted_at)].filter(Boolean).sort().at(-1);
  set('nciPeriod', state.range === 'all' ? 'Tangu mwanzo' : 'Siku ' + (state.range === '7d' ? '7' : state.range === '90d' ? '90' : '30') + ' zilizopita');
  set('nciFreshness', 'Imesasishwa: ' + (latest ? new Date(latest).toLocaleString('sw-TZ') : new Date().toLocaleString('sw-TZ')));
  $('nciContent').hidden = false; $('nciError').hidden = true;
}
async function load() {
  if (state.loading) return;
  state.loading = true;
  ['nciApply', 'nciRefresh'].forEach(id => { const el = $(id); if (el) el.disabled = true; });
  $('nciContent').hidden = true; $('nciError').hidden = true;
  set('nciFreshness', 'Inapakia data halisi...');
  try {
    const client = window.zuneSupabase;
    if (!client) throw new Error('Supabase haijaunganishwa.');
    await authorize(client);
    const [outbox, logs, health, channels, types, templates] = await Promise.all([
      fetchRows(client, 'notification_outbox', 'id,channel,status,attempts,max_attempts,last_error_code,created_at,sent_at', 'created_at'),
      fetchRows(client, 'notification_delivery_logs', 'id,outbox_id,attempt,channel,provider,status,error_code,attempted_at', 'attempted_at'),
      fetchRows(client, 'notification_health_checks', 'id,component,status,checked_at,latency_ms,source', 'checked_at'),
      fetchStatic(client, 'notification_channel_settings', 'channel,enabled,updated_at'),
      fetchStatic(client, 'notification_types', 'id,type_key,enabled,priority'),
      fetchStatic(client, 'notification_templates', 'id,type_id,channel,locale,version,status,created_at')
    ]);
    state.outbox = outbox; state.logs = logs; state.health = health; state.channels = channels; state.types = types; state.templates = templates;
    render();
  } catch (error) {
    $('nciError').hidden = false;
    $('nciError').textContent = 'Takwimu halisi hazipatikani: ' + (error.message || String(error)) + '. Hakuna demo data au makadirio yatakayoonyeshwa.';
    set('nciFreshness', 'DATA SOURCE UNAVAILABLE');
    console.error('ZUNE Notification Intelligence failed:', error);
  } finally {
    state.loading = false;
    ['nciApply', 'nciRefresh'].forEach(id => { const el = $(id); if (el) el.disabled = false; });
  }
}
function exportCsv() {
  if (!state.outbox.length && !state.logs.length) return;
  const rows = [['Record type','ID','Channel','Status','Attempt','Provider / error code','Date'],
    ...state.outbox.map(r => ['outbox', r.id, r.channel, r.status, r.attempts, r.last_error_code || '', r.created_at || '']),
    ...state.logs.map(r => ['delivery_attempt', r.id, r.channel, r.status, r.attempt, r.provider + (r.error_code ? ' / ' + r.error_code : ''), r.attempted_at || ''])];
  const quote = value => { let text = String(value ?? ''); if (/^[=+@-]/.test(text)) text = "'" + text; return '"' + text.replace(/"/g, '""') + '"'; };
  const blob = new Blob(['\uFEFF', rows.map(row => row.map(quote).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = 'zune-notification-intelligence-' + new Date().toISOString().slice(0, 10) + '.csv';
  document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
}
document.addEventListener('DOMContentLoaded', () => {
  $('nciRange').addEventListener('change', event => { state.range = event.target.value; });
  $('nciApply').addEventListener('click', load);
  $('nciRefresh').addEventListener('click', load);
  $('nciExport').addEventListener('click', exportCsv);
  load();
});
window.ZUNE_NOTIFICATION_INTELLIGENCE = { refresh: load };
})();