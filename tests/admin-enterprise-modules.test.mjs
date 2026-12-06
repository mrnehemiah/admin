import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const runtimePath = new URL("js/modules/module.js", root);
assert.ok(existsSync(runtimePath), "Standalone module runtime must exist.");
const runtime = readFileSync(runtimePath, "utf8");
for (const marker of ["authorizeAdmin", "LIVE SUPABASE", "DATA SOURCE UNAVAILABLE", "select(meta.fields.join(','))", "exportRows"]) {
  assert.ok(runtime.includes(marker), `Module runtime must include ${marker}.`);
}
for (const page of ["roles.html", "security.html", "system-health.html", "analytics.html"]) {
  const html = readFileSync(new URL("pages/" + page, root), "utf8");
  assert.ok(html.includes("../js/modules/module.js"), `${page} must load the shared module runtime.`);
  assert.ok(html.includes("window.MODULE_META"), `${page} must declare module metadata.`);
}
console.log("ZUNE Admin standalone live-module runtime checks passed.");
