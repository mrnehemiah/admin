import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../pages/system-health.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../js/modules/system-health.js',import.meta.url),'utf8');
test('System Health Intelligence uses the verified health log table and accurate states',()=>{
  for(const id of ['shTotal','shServices','shHealthy','shIssues','shLatency','shRange','shServiceRows','shExport'])assert.ok(html.includes('id="'+id+'"'),id);
  assert.ok(js.includes("'system_health_logs'"));
  assert.ok(js.includes("'component,status,latency_ms,checked_at,source'"));
  assert.ok(js.includes('stale'));
  assert.ok(!js.includes('system_health_checks'));
});
test('System Health Intelligence is read-only and protects admin access',()=>{
  for(const method of ['.insert(','.update(','.delete(','.upsert(','.rpc('])assert.ok(!js.includes(method),method);
  assert.ok(js.includes('authorize(client)'));
  assert.ok(html.includes('shError'));
});