'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const html = fs.readFileSync('index.html', 'utf8');
const js = fs.readFileSync('js/settings-workspace.js', 'utf8');
const css = fs.readFileSync('css/zune-settings-workspace.css', 'utf8');
const section = html.match(/<section class="page-section zune-settings-page" id="settingsPage"[\s\S]*?<\/section>\s*<section class="page-section" id="templateManagerPage"/);
assert.ok(section, 'Settings workspace section must exist before Template Manager');
const source = section[0];
const tabs = [...source.matchAll(/data-settings-tab="([^"]+)"/g)].map(m => m[1]);
const panels = [...source.matchAll(/data-settings-panel="([^"]+)"/g)].map(m => m[1]);
const uniqueTabs = [...new Set(tabs)];
assert.deepEqual(uniqueTabs.sort(), [...new Set(panels)].sort(), 'Every settings tab must have a matching panel and vice versa');
for (const id of ['marketplaceSettingsForm','settingStoreName','settingSupportEmail','settingSupportPhone','settingCurrency','settingReason','saveMarketplaceSettings','settingsAuthState','settingsRpcState','sendSmtpTestEmailBtn','smtpTestEmailStatus','settingsConnectionStatus','settingsStatusMessage','refreshSettingsBtn']) {
  assert.equal((source.match(new RegExp('id="' + id + '"', 'g')) || []).length, 1, 'Expected exactly one ' + id);
}
assert.ok(html.includes('css/zune-settings-workspace.css?v=1'), 'Workspace stylesheet must be loaded');
assert.ok(html.includes('js/settings-workspace.js?v=1'), 'Workspace behavior must be loaded');
assert.ok(js.includes('data-settings-panel') && js.includes('zune:page-changed'), 'Workspace navigation must support panel switching and router changes');
assert.ok(css.includes('.settings-local-sidebar') && css.includes('@media(max-width:760px)'), 'Workspace needs independent sidebar and responsive layout');
assert.ok(source.includes('2FA') && source.includes('Imezimwa kwa sasa'), 'Current no-2FA policy must remain visible');
assert.ok(source.includes('3%') && source.includes('Read-only'), 'Commission must remain read-only until backend calculation is safely wired');
console.log('ZUNE System Settings workspace checks passed: ' + uniqueTabs.length + ' tabs, matching panels, critical controls and responsive assets.');
