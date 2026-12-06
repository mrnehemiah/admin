import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const script = readFileSync(new URL("../js/danger-zone.js", import.meta.url), "utf8");
const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const edge = readFileSync(new URL("../supabase/functions/zune-danger-zone-admin/index.ts", import.meta.url), "utf8");

test("Danger Zone loads audit history on initial render and page revisit", () => {
  assert.match(script, /async function loadAuditHistory\(\)/);
  assert.match(script, /invokeDanger\(\{action:'audit_history'\}\)/);
  assert.match(script, /function loadDangerZone\(\)\{loadControls\(\);loadAuditHistory\(\);\}/);
  assert.match(script, /if\(e\.detail\?\.page==='danger-zone'\)loadDangerZone\(\)/);
  assert.match(script, /refreshDangerAuditBtn.*loadAuditHistory/s);
  assert.match(page, /id="dangerAuditHistory"/);
});

test("audit-history endpoint is Admin-authenticated and read-only", () => {
  const audit = edge.slice(edge.indexOf('if (action === "audit_history")'), edge.indexOf('if (action === "list_targets")'));
  assert.match(audit, /from\("admin_activity_logs"\)/);
  assert.match(audit, /\.select\(/);
  assert.match(audit, /\.like\("action", "danger_zone\.%"/);
  assert.match(audit, /\.limit\(30\)/);
  assert.doesNotMatch(audit, /\.insert\(|\.update\(|\.delete\(/);
  assert.match(edge, /adminProfile\.role !== "admin"/);
  assert.match(edge, /zune_current_session_valid/);
  assert.match(edge, /sessionValidityError \|\| sessionValid !== true/);
});

test("Danger Zone does not reintroduce an AAL2 requirement in its Edge Function", () => {
  assert.doesNotMatch(edge, /MFA_REQUIRED|currentLevel !== "aal2"/);
});
