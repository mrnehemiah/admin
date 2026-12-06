import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dashboard = readFileSync(new URL("../js/dashboard.js", import.meta.url), "utf8");
for (const marker of [
  "renderExecutiveCharts(data)",
  "clearExecutiveCharts(message)",
  "adminExecutiveCharts",
  "intelTrendChart",
  "intelFinanceChart",
  "intelOperationsChart",
  "admin_intelligence_overview",
  "wallet liability si mapato",
  "item.href",
  "textContent=spec.format(item.value)",
  "Takwimu hazipatikani"
]) {
  assert.ok(dashboard.includes(marker), `Executive Intelligence must include ${marker}.`);
}
assert.ok(!dashboard.includes("Math.random"), "Executive Intelligence must not generate synthetic metrics.");
assert.ok(!dashboard.includes("from('orders').select('*')"), "Executive Intelligence must use the guarded aggregate RPC, not broad raw-table reads.");
console.log("ZUNE Admin Executive Intelligence checks passed.");
