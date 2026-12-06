import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const migration = readFileSync(new URL("../supabase/migrations/20261206150000_zune_admin_order_status_rpc.sql", import.meta.url), "utf8");
const orders = readFileSync(new URL("../js/orders.js", import.meta.url), "utf8");
for (const required of [
  "public.zune_admin_update_order_status",
  "public.zune_current_session_valid()",
  "public.zune_is_admin()",
  "for update",
  "public.order_status",
  "public.admin_activity_logs",
  "order_status_changed",
  "revoke all on function",
  "grant execute on function"
]) assert.ok(migration.includes(required), `Missing order RPC security/audit requirement: ${required}`);
assert.ok(migration.includes("v_new_status not in ('confirmed', 'cancelled')"));
assert.ok(migration.includes("v_order.status::text = 'pending'"));
assert.ok(migration.includes("v_order.status::text = 'confirmed'"));
assert.ok(migration.includes("payment_status"));
assert.ok(migration.includes("stock_deducted"));
assert.ok(orders.includes("rpc('zune_admin_update_order_status'"));
assert.ok(orders.includes("data-order-status"));
assert.ok(orders.includes("data-order-save"));
assert.ok(orders.includes("Sababu lazima iwe na angalau herufi 10"));
assert.ok(orders.includes("const paymentMethodLabel="), "Payment labels must exist before the detail modal calls them.");
assert.ok(orders.includes("const deliveryMethodLabel="), "Delivery labels must exist before the detail modal calls them.");
assert.ok(orders.includes("delivery_driver_profiles"), "Order details should resolve the assigned driver's contact when available.");
assert.ok(orders.includes("data.success!==true"), "UI must not report success unless the RPC confirms it.");
assert.ok(orders.includes("deliveryStatusLabel(o.delivery_status)"), "Order details should show the actual delivery status.");
assert.ok(!orders.includes("RPC inahitajika"));
console.log("ZUNE Admin Order Status RPC checks passed.");
