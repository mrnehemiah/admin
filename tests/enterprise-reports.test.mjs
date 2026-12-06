import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../pages/enterprise-reports.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../js/modules/enterprise-reports.js',import.meta.url),'utf8');
test('Enterprise Reports provides consolidated reporting and domain catalogue',()=>{
 for(const id of ['ercTotal','ercSources','ercRange','ercExport','ercTable','ercSummary'])assert.ok(html.includes('id="'+id+'"'),id);
 for(const page of ['marketplace-intelligence.html','payments-wallet-intelligence.html','fraud-risk-intelligence.html','notifications-intelligence.html','customer-support-intelligence.html','system-health.html'])assert.ok(html.includes(page),page);
});
test('Enterprise Reports reads verified sources without exposing personal fields or writes',()=>{
 for(const table of ['profiles','support_tickets','system_health_logs','notification_outbox','notification_delivery_logs','security_events','admin_activity_logs','zune_order_payment_transactions','payment_transactions','payments'])assert.ok(js.includes("'"+table+"'"),table);
 for(const field of ['payer_phone','ip_address','user_id','payload','error_message'])assert.ok(!js.includes(field),field);
 for(const method of ['.insert(','.update(','.delete(','.upsert(','.rpc('])assert.ok(!js.includes(method),method);
 assert.ok(js.includes('authorize(client)'));
});