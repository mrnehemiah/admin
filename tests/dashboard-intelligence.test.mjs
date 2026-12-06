import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dashboard = readFileSync(new URL("../js/dashboard.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

assert.ok(dashboard.includes("inclusiveEnd"), "custom and preset date ranges must display inclusive end dates");
assert.ok(dashboard.includes("Promise.allSettled"), "security RPC failure must not suppress business metrics");
assert.ok(dashboard.includes("RLS bila policy (hakiki grants na bypass)"), "RLS no-policy wording must not overstate protection");
assert.ok(dashboard.includes("pendingBreakdown.textContent='Seller: '") && dashboard.includes("number(data.seller_applications_pending)") && dashboard.includes("number(data.verifications_pending)"), "pending applications must show separate seller and verification counts");
assert.ok(dashboard.includes("Akaunti za seller zilizoundwa ndani ya kipindi"), "new seller metric must describe profile creation");
assert.ok(html.includes("Disputes zilizofunguliwa kipindi hiki"), "period disputes must not be labelled as new complaints");
assert.ok(html.includes("Admin Mkuu invariant"), "security summary must not label admin-count check as audit logging");
assert.ok(html.includes("RLS coverage"), "security summary must use an accurate RLS label");

console.log("ZUNE Dashboard Intelligence checks passed.");

