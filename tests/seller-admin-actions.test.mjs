import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const admin = read("../admin.js");
const actions = read("../js/actions.js");
const sellerActions = read("../js/seller-actions.js");
const html = read("../index.html");
const migration = read("../supabase/migrations/20261206184449_admin_seller_removal_audit_commission_acl.sql");

assert.ok(!admin.includes("Hatua hii inahitaji RPC ya backend"), "Loaded Admin entrypoint must not attach stale Seller warning handlers.");
assert.ok(!admin.includes("Checklist imehifadhiwa kwenye ukurasa huu pekee"), "Loaded Admin entrypoint must not override Monthly Audit persistence feedback.");
assert.ok(actions.includes("requireDelete=false") && actions.includes("requireDelete"), "Shared action modal must support typed DELETE confirmation.");
assert.ok(sellerActions.includes("admin_change_user_role"), "Seller role removal must use the guarded role-management RPC.");
assert.ok(sellerActions.includes("zune_admin_remove_seller"), "Permanent Seller removal must use the audited removal RPC.");
assert.ok(sellerActions.includes("p_reason:reason"), "Seller removal must send the required reason.");
assert.ok(sellerActions.includes("requireDelete:true"), "Permanent Seller removal must require typing DELETE.");
assert.ok(html.includes('id="blockSellerBtn" type="button">Ondoa Role</button>'), "Seller detail action must accurately label role removal.");
assert.ok(html.includes('id="deleteSellerBtn" type="button">Ondoa kabisa</button>'), "Seller detail action must accurately label permanent access removal.");
assert.ok(migration.includes("REVOKE ALL ON FUNCTION public.zune_admin_update_commission_rates(numeric,numeric,text) FROM PUBLIC, anon"), "Commission rate RPC must not be callable by anon or PUBLIC.");
assert.ok(migration.includes("admin_activity_logs"), "Seller removal and restoration must write Admin audit logs.");
assert.ok(migration.includes("financial_history_preserved"), "Seller removal must explicitly preserve financial history.");
assert.ok(!/delete\s+from\s+auth\.users/i.test(migration), "Seller removal migration must not hard-delete Auth users.");
console.log("ZUNE Seller Admin action and audited removal checks passed.");
