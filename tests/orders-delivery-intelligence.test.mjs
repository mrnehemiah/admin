import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const html=await readFile(new URL('../pages/orders-delivery-intelligence.html',import.meta.url),'utf8');
const js=await readFile(new URL('../js/modules/orders-delivery-intelligence.js',import.meta.url),'utf8');
test('orders and delivery intelligence page exposes operational KPIs and charts',()=>{
 for(const id of ['odiOrders','odiCompleted','odiCancelled','odiPending','odiDeliveries','odiAssigned','odiDelivered','odiLate','odiOrderBars','odiDeliveryBars','odiResponseBars','odiPayoutBars','odiEventBars','odiAlertBars'])assert.match(html,new RegExp('id="'+id+'"'));
});
test('orders and delivery intelligence reads only verified operational fields',()=>{
 for(const table of ['orders','order_deliveries','zune_delivery_events'])assert.ok(js.includes("fetchAll(c,'"+table+"'"));
 for(const field of ['driver_response_status','estimated_delivery_at','driver_pickup_confirmed_at','driver_delivered_at','payout_status','event_type','checkout_id'])assert.ok(js.includes(field));
 assert.match(js,/auth\.getSession/);assert.match(js,/profile/);assert.match(js,/DATA SOURCE UNAVAILABLE/);
 assert.doesNotMatch(js,/\.insert\(|\.update\(|\.upsert\(|\.delete\(/);
});
test('orders and delivery intelligence bounds pagination and separates period from current snapshot',()=>{
 assert.match(js,/offset<20000/);assert.match(js,/range\(offset,offset\+999\)/);assert.match(js,/current snapshot/);assert.doesNotMatch(js,/demoData|mockData|sampleData/i);
});