'use strict';
import fs from 'node:fs';
import assert from 'node:assert/strict';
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
assert.ok(source.includes('Admin editable') && source.includes('Inasomwa live kwenye Finance Center'), 'Commission rates must point to the live Admin Finance Center controls');
const financeHtml = html.slice(html.indexOf('data-section="commissions"'), html.indexOf('data-section="disputes"'));
const financeJs = fs.readFileSync('js/zune-payment-center.js', 'utf8');
for (const id of ['zcmRuleForm','zcmRuleScope','zcmRuleMode','zcmRuleRate','zcmRuleFixed','zcmGroupForm','zcmAssignForm','zcmRulesBody']) {
  assert.ok(financeHtml.includes('id="' + id + '"'), 'Hybrid commission control must be present: ' + id);
}
const commissionManager = fs.readFileSync('js/zune-commission-management.js', 'utf8');
assert.ok(commissionManager.includes("rpc('zune_admin_save_commission_rule'"), 'Hybrid rules must use the Admin-only audited Supabase RPC');
assert.ok(commissionManager.includes("rpc('zune_admin_upsert_driver_commission_group'"), 'Driver group management must use the Admin-only audited Supabase RPC');
assert.ok(financeJs.includes(".from('commission_rules')"), 'Finance Center must read live commission rules from Supabase');
console.log('ZUNE System Settings workspace checks passed: ' + uniqueTabs.length + ' tabs, matching panels, critical controls and responsive assets.');
