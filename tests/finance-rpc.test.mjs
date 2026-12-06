import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261206142000_zune_admin_payment_finance_summary.sql", import.meta.url), "utf8");
const paymentCenter = readFileSync(new URL("../js/zune-payment-center.js", import.meta.url), "utf8");

for (const required of [
  "public.zune_admin_payment_finance_summary",
  "public.zune_current_session_valid()",
  "public.zune_is_admin()",
  "Single Admin Mkuu invariant",
  "public.zune_order_payment_transactions",
  "public.payments",
  "public.zune_seller_earnings_ledger",
  "revoke all on function",
  "grant execute on function"
]) assert.ok(migration.includes(required), `Finance RPC migration must include ${required}.`);

assert.ok(migration.includes("t.status = 'succeeded'"), "Only confirmed gateway payments count.");
assert.ok(migration.includes("p.payment_status = 'paid'"), "Legacy payments count only when paid.");
assert.ok(migration.includes("not exists ("), "Legacy fallback must avoid double-counting gateway settlements.");
assert.ok(migration.includes("status in ('available', 'paid')"), "Reversed seller earnings must not count.");
assert.ok(paymentCenter.includes("rpc('zune_admin_payment_finance_summary'"), "Payment center must use the guarded finance RPC.");
for (const field of ["paid_payments_tzs", "seller_net_tzs", "commission_tzs"]) {
  assert.ok(paymentCenter.includes(`financeSummary?.${field}`), `Payment center must render ${field}.`);
}
assert.ok(!paymentCenter.includes("Inahitaji finance RPC"), "Payment center must not retain finance RPC placeholders.");

console.log("ZUNE Admin Finance RPC checks passed.");
