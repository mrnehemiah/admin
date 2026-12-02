import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const login = readFileSync(new URL("../js/login.js", import.meta.url), "utf8");
const security = readFileSync(new URL("../js/security.js", import.meta.url), "utf8");
const admin = readFileSync(new URL("../js/admin.js", import.meta.url), "utf8");

for (const marker of [
  "auth.mfa.listFactors()",
  "auth.mfa.enroll(",
  "auth.mfa.challenge(",
  "auth.mfa.verify(",
  "currentLevel !== 'aal2'",
  "finishAdminSignIn(data.user)"
]) {
  assert.ok(login.includes(marker), `Admin login must include ${marker}`);
}

assert.match(login, /String\(profile\.role \|\| ''\)\.toLowerCase\(\) !== 'admin'/);
assert.match(login, /safeDestination\(\)/);
assert.ok(!login.includes("MFA is temporarily disabled"));

assert.ok(security.includes("getAuthenticatorAssuranceLevel()"));
assert.ok(security.includes("aal?.currentLevel !== 'aal2'"));
assert.ok(security.includes("location.replace(`login.html?redirect="));
assert.ok(admin.includes("window.ZUNE_SECURITY.requireAdmin()"));

const adminCreate = readFileSync(new URL("../supabase/functions/admin-create-user/index.ts", import.meta.url), "utf8");
const adminGuardMigration = readFileSync(new URL("../supabase/migrations/20261202060000_enforce_admin_aal2_guard.sql", import.meta.url), "utf8");

assert.ok(adminCreate.includes("auth.mfa.getAuthenticatorAssuranceLevel(token)"));
assert.ok(adminCreate.includes('assurance?.currentLevel !== "aal2"'));
assert.ok(adminCreate.includes('select("role, account_status, removed_at")'));
assert.ok(adminCreate.includes("adminProfile.removed_at"));

assert.ok(adminGuardMigration.includes("CREATE OR REPLACE FUNCTION public.zune_is_admin()"));
assert.ok(adminGuardMigration.includes("CREATE OR REPLACE FUNCTION public.zune_assert_admin(p_reason text)"));
assert.ok(adminGuardMigration.includes("(SELECT auth.jwt())->>'aal' = 'aal2'"));
assert.ok(adminGuardMigration.includes("public.zune_current_session_valid()"));
assert.ok(adminGuardMigration.includes("p.role::text = 'admin'"));
assert.ok(adminGuardMigration.includes("SET search_path TO ''"));
assert.ok(!/ALTER\s+ROLE|ALTER\s+TABLE|CREATE\s+POLICY|DROP\s+POLICY/i.test(adminGuardMigration));

console.log("Admin AAL2 server-side RPC and service-role Edge Function regression checks passed.");
