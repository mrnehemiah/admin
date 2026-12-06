import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../admin.js', import.meta.url), 'utf8');

for (const marker of [
  'refreshDatabaseMonitoringBtn','databaseMonitoringNotice','dbMonitorConnectionStatus',
  'dbMonitorLatency','dbMonitorRlsDisabled','dbMonitorRlsNoPolicy','dbMonitorAnonDefiner',
  'dbMonitorAuthDefiner','dbMonitorRisk','dbMonitorBackup','databaseHealthBody'
]) assert.ok(html.includes(marker), 'Database Monitoring UI missing ' + marker);

for (const marker of [
  "db.rpc('admin_security_posture_overview')",
  "db.rpc('admin_record_system_health_check'",
  "db.from('system_health_logs')",
  "p_component:'database'",
  'loadDatabaseMonitoring(true)',
  "db.functions.invoke('zune-provider-metrics'",
  'database_size_bytes',
  'active_connections',
  'storage_usage_bytes',
  'Haipatikani'
]) assert.ok(js.includes(marker), 'Database Monitoring integration missing ' + marker);

assert.ok(!js.includes('SUPABASE_SERVICE_ROLE_KEY'), 'Browser Admin must not contain a service-role secret.');
assert.ok(!js.includes('service_role='), 'Browser Admin must not contain a service-role secret.');
console.log('ZUNE Admin live Database Monitoring checks passed.');
