import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../js/app-v3.js', import.meta.url), 'utf8');
const page = readFileSync(new URL('../pages/api-management.html', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.match(app, /\['api-management','API Management'/);
assert.match(app, /async function loadApiManagement\(/);
assert.match(app, /invoke\('\/v1\/health'\)/);
assert.match(app, /invoke\('\/v1\/services'\)/);
assert.match(app, /\/v1\/checkout\/quote/);
assert.match(app, /\/v1\/delivery\/buyer\/tracking/);
assert.match(app, /functions\.invoke\('zune-api-admin'/);\nassert.match(app, /set_gateway_enabled/);\nassert.match(app, /set_permission/);\nassert.match(app, /set_rate_limit/);\nassert.match(app, /apiAuditBody/);
assert.match(page, /api-management/);
assert.match(page, /security\.js/);
assert.match(index, /href=[\"']pages\/api-management\.html[\"']/);
console.log('API Management static checks passed.');
