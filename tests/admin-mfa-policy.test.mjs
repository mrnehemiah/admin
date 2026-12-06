import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const login = read("../js/login.js");
const security = read("../js/security.js");
const createUser = read("../supabase/functions/admin-create-user/index.ts");

for (const [name, source] of [["Admin login", login], ["Admin authorization", security], ["Admin user creation", createUser]]) {
  for (const marker of ["auth.mfa.", "getAuthenticatorAssuranceLevel", "aal2", "AAL2", "MFA_REQUIRED"]) {
    assert.ok(!source.toLowerCase().includes(marker.toLowerCase()), `${name} must not enforce 2FA while ZUNE policy keeps it disabled (${marker}).`);
  }
}

assert.ok(login.includes("getAdminProfile(user)"), "Admin login must verify the account profile.");
assert.ok(login.includes("safeDestination()"), "Admin login must retain safe same-origin redirects.");
assert.ok(security.includes("client.auth.getUser()") || security.includes("db().auth.getUser()"), "Admin authorization must validate the current token with Supabase Auth.");
assert.ok(security.includes("user.id !== session.user.id"), "Admin authorization must reject mismatched or stale session identities.");
assert.ok(security.includes("profile.role"), "Admin authorization must verify the profile role.");
assert.ok(security.includes("account_status"), "Admin authorization must verify account status.");
assert.ok(createUser.includes('authClient.auth.getUser(token)'), "Privileged account creation must validate the bearer token.");
assert.ok(createUser.includes('adminProfile.role !== "admin"'), "Privileged account creation must validate the Admin role.");
assert.ok(createUser.includes('adminProfile.account_status !== "active"'), "Privileged account creation must validate active status.");

console.log("ZUNE Admin no-2FA policy and Admin-role authorization checks passed.");
