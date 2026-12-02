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

console.log("Admin mandatory TOTP and protected-page AAL2 regression checks passed.");
