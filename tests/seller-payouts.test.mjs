import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261206170300_zune_seller_payout_workflow.sql", import.meta.url), "utf8");
const center = readFileSync(new URL("../js/zune-payment-center.js", import.meta.url), "utf8");
const sidebar = readFileSync(new URL("../js/zune-finance-sidebar.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

for (const token of [
  "zune_seller_payout_requests",
  "zune_seller_payout_request_items",
  "zune_seller_request_payout",
  "zune_admin_seller_payout_queue",
  "zune_admin_seller_payout_methods",
  "zune_admin_review_seller_payout_method",
  "zune_admin_review_seller_payout",
  "zune_guard_seller_payout_method_verification",
  "public.zune_seller_owner_id()",
  "Verified payout details cannot be edited",
  "status='reserved'",
  "status='paid'",
  "released_at is null",
  "Single Admin Mkuu invariant",
  "Actual external payout reference is required",
  "revoke all on function public.zune_admin_review_seller_payout",
  "grant execute on function public.zune_admin_review_seller_payout"
]) assert.ok(migration.includes(token), `Missing payout security/workflow requirement: ${token}`);

assert.match(migration, /enable row level security/i);
assert.match(migration, /create policy zune_seller_payout_requests_read_owner_or_admin/i);
assert.match(migration, /create policy zune_seller_payout_request_items_read_owner_or_admin/i);
assert.match(migration, /security invoker set search_path=''/i);
assert.match(migration, /security definer set search_path=''/i);
assert.match(migration, /grant select on public\.zune_seller_payout_requests,public\.zune_seller_payout_request_items to authenticated/i);
assert.doesNotMatch(migration, /grant (insert|update|delete|all) on public\.zune_seller_payout_requests/i);

for (const token of [
  "rpc('zune_admin_seller_payout_queue'",
  "rpc('zune_admin_seller_payout_methods'",
  "rpc('zune_admin_review_seller_payout_method'",
  "rpc('zune_admin_review_seller_payout'",
  "data-seller-payout",
  "data-seller-payout-method",
  "reference.length<5",
  "zpmSellerPayoutRequests",
  "zpmSellerPayoutMethods"
]) assert.ok(center.includes(token), `Missing Seller Payout UI integration: ${token}`);

assert.ok(sidebar.includes("id:'sellerPayouts'"));
assert.ok(sidebar.includes("panel('zuneFinanceSellerPayouts'"));
assert.ok(html.includes('id="zuneFinanceSellerPayouts"'));
assert.ok(html.includes('id="zpmSellerPayoutRequests"'));
assert.ok(html.includes('id="zpmSellerPayoutMethods"'));

console.log("ZUNE Seller Payouts security and UI regression checks passed.");
