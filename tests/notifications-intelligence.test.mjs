import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../pages/notifications-intelligence.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../js/modules/notifications-intelligence.js', import.meta.url), 'utf8');

test('Notifications Intelligence page exposes operational metrics and safe navigation', () => {
  for (const id of ['nciTotal','nciSent','nciFailed','nciQueued','nciRetries','nciAttempts','nciSuccessRate','nciTypes','nciRange','nciExport','nciChannelRows','nciHealthRows']) {
    assert.ok(html.includes('id="' + id + '"'), id + ' missing');
  }
  assert.ok(html.includes('Data integrity & privacy'));
  assert.ok(html.includes('dead-letter'));
});

test('Notifications Intelligence reads only existing Admin-protected tables', () => {
  for (const table of ['notification_outbox','notification_delivery_logs','notification_health_checks','notification_channel_settings','notification_types','notification_templates']) {
    assert.ok(js.includes("'" + table + "'"), table + ' not queried');
  }
  for (const method of ['.insert(','.update(','.delete(','.upsert(','.rpc(']) {
    assert.ok(!js.includes(method), 'Unexpected mutation or RPC: ' + method);
  }
  assert.ok(js.includes('authorize(client)'));
  assert.ok(js.includes('last_error_code'));
  assert.ok(!js.includes('last_error_message'));
});