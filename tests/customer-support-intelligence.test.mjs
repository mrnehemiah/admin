import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../pages/customer-support-intelligence.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../js/modules/customer-support-intelligence.js',import.meta.url),'utf8');
test('Customer and Support Intelligence exposes verified aggregate measures',()=>{
 for(const id of ['csiUsers','csiActive','csiVerified','csiRestricted','csiTickets','csiOpen','csiClosed','csiStale','csiMessages','csiExport'])assert.ok(html.includes('id="'+id+'"'),id);
 for(const table of ['profiles','support_tickets','support_ticket_messages'])assert.ok(js.includes("'"+table+"'"),table);
 assert.ok(html.includes('hakuna majina')||html.includes('hakuna majina')||html.includes('hakuna majina')||html.includes('hakuna majina')||html.includes('hakuna majina'));
});
test('Customer and Support Intelligence avoids private fields and writes',()=>{
 for(const field of ['email','phone_number','message,admin_reply'])assert.ok(!js.includes(field));
 for(const method of ['.insert(','.update(','.delete(','.upsert(','.rpc('])assert.ok(!js.includes(method));
 assert.ok(js.includes('authorize(client)'));
});