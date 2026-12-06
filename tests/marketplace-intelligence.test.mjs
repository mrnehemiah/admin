import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../pages/marketplace-intelligence.html", import.meta.url), "utf8");
const script = readFileSync(new URL("../js/modules/marketplace-intelligence.js", import.meta.url), "utf8");
for (const marker of [
  "Marketplace & Financial Intelligence",
  "miSellers", "miVerifiedStores", "miProducts", "miOrders",
  "miGrossOrders", "miPaidPayments", "miCommission", "miFinanceChart",
  "miLiabilityChart", "admin_intelligence_overview"
]) {
  assert.ok(page.includes(marker) || script.includes(marker), `Marketplace Intelligence must include ${marker}.`);
}
for (const field of [
  "sellers_total", "sellers_active", "verified_stores_total", "products_total",
  "products_visible", "products_new_period", "orders_period", "orders_completed_period",
  "orders_cancelled_period", "gross_completed_orders_period_tzs",
  "payments_paid_period_tzs", "commission_completed_orders_period_tzs",
  "wallet_liabilities_tzs", "withdrawals_pending_tzs"
]) assert.ok(script.includes(field), `Marketplace Intelligence must use RPC field ${field}.`);
assert.ok(script.includes("client.rpc('admin_intelligence_overview'"), "Use the existing guarded aggregate RPC.");
assert.ok(!script.includes(".insert(") && !script.includes(".update(") && !script.includes(".delete("), "The intelligence page must remain read-only.");
assert.ok(!script.includes("Math.random"), "Never fabricate marketplace or financial metrics.");
assert.ok(script.includes("DATA SOURCE UNAVAILABLE"), "Unavailable data must be explicit.");
console.log("ZUNE Marketplace & Financial Intelligence checks passed.");
