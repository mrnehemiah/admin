import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const html=await readFile(new URL('../pages/payments-wallet-intelligence.html',import.meta.url),'utf8');
const js=await readFile(new URL('../js/modules/payments-wallet-intelligence.js',import.meta.url),'utf8');
test('payments and wallet intelligence page exposes financial KPIs and status charts',()=>{
 for(const id of ['pwiOrderPaid','pwiVerificationPaid','pwiLegacyPaid','pwiCommission','pwiWalletBalance','pwiWithdrawals','pwiSellerPayouts','pwiDriverPayouts','pwiOrderStatus','pwiVerificationStatus','pwiLegacyStatus','pwiSellerPayoutStatus','pwiWithdrawalStatus','pwiWalletLedger','pwiPaymentLedger','pwiCommissionRules','pwiCreatorStatus','pwiDriverStatus','pwiRefundNotice'])assert.match(html,new RegExp('id="'+id+'"'));
});
test('payments and wallet intelligence uses verified read-only tables and admin session',()=>{
 for(const table of ['zune_order_payment_transactions','payment_transactions','payments','zune_payment_allocations','zune_payment_ledger','wallets','wallet_ledger','withdrawal_requests','commission_rules','zune_creator_withdrawals','zune_driver_payment_records'])assert.ok(js.includes("'"+table+"'"));
 assert.match(js,/auth\.getSession/);assert.match(js,/DATA SOURCE UNAVAILABLE/);assert.doesNotMatch(js,/wallet_refund_requests/);
 assert.doesNotMatch(js,/\.insert\(|\.update\(|\.upsert\(|\.delete\(/);
});
test('payments and wallet intelligence keeps separate financial streams and bounded reads',()=>{
 assert.match(js,/offset<20000/);assert.match(js,/range\(offset,offset\+999\)/);assert.match(js,/Order payments, verification payments na legacy payments/);assert.match(js,/TSh/);assert.doesNotMatch(js,/demoData|mockData|sampleData/i);
});
