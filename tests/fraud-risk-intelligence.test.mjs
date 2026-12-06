import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html=readFileSync(new URL('../pages/fraud-risk-intelligence.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../js/modules/fraud-risk-intelligence.js',import.meta.url),'utf8');
test('Fraud & Risk Intelligence is read-only and presents transparent heuristic signals',()=>{
 for(const id of ['friEvents','friHigh','friSignals','friAudits','friRows','friRange','friSeverity','friExport']) assert.match(html,new RegExp('id="'+id+'"'));
 assert.ok(js.includes("c.from('security_events'"));
 assert.ok(js.includes("c.from('admin_activity_logs'"));
 assert.ok(js.includes('buildSignals'));
 assert.ok(js.includes('mask(s.actor)'));
 assert.match(html,/Hazithibitishi fraud/);
 assert.doesNotMatch(js,/\.insert\(|\.update\(|\.delete\(|\.upsert\(/);
});
