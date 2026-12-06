import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html=readFileSync(new URL('../pages/fraud-risk-intelligence.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../js/modules/fraud-risk-intelligence.js',import.meta.url),'utf8');
test('Fraud & Risk Intelligence page includes core risk review controls',()=>{
 for(const id of ['friEvents','friHigh','friSignals','friAudits','friRows','friRange','friSeverity','friExport']) assert.ok(html.includes('id="'+id+'"'),id+' control missing');
 assert.ok(html.includes('Hazithibitishi fraud'));
});
test('Fraud & Risk Intelligence reads existing audit sources without write operations',()=>{
 assert.ok(js.includes("fetchAll(c,'security_events'"));
 assert.ok(js.includes("fetchAll(c,'admin_activity_logs'"));
 assert.ok(js.includes('buildSignals'));
 assert.ok(js.includes('mask(s.actor)'));
 for(const method of ['.insert(','.update(','.delete(','.upsert(']) assert.ok(!js.includes(method),'Unexpected write operation: '+method);
});
