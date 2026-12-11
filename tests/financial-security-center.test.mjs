import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const html = readFileSync(new URL("index.html", root), "utf8");
const js = readFileSync(new URL("js/financial-security-center.js", root), "utf8");
const migration = readFileSync(new URL("supabase/migrations/20261211232155_zune_financial_security_center_reproducible.sql", root), "utf8");
const hardening = readFileSync(new URL("supabase/migrations/20261211232320_harden_financial_risk_review_and_webhook_privacy.sql", root), "utf8");
const withdrawalMigration = readFileSync(new URL("supabase/migrations/20261211232452_add_customer_withdrawal_fraud_signals.sql", root), "utf8");

for (const marker of [
  'id="fscHeading"',
  'id="fscSignalsBody"',
  'id="fscReviewModal"',
  'css/financial-security-center.css',
  'js/financial-security-center.js',
  'duplicate_seller_payout_reference',
  'duplicate_driver_payment_reference',
  'duplicate_wallet_ledger_idempotency',
  'stale_seller_payout',
  'stale_wallet_refund'
]) assert.ok(html.includes(marker), `Financial Security UI is missing ${marker}.`);

for (const marker of [
  "ZUNE_AUTH_READY",
  "zune_admin_financial_security_snapshot",
  "zune_admin_review_financial_risk",
  "false_positive",
  "investigating"
]) assert.ok(js.includes(marker), `Financial Security client is missing ${marker}.`);

for (const marker of [
  "zune_financial_risk_cases",
  "zune_financial_risk_case_audit",
  "enable row level security",
  "zune_financial_risk_cases_admin_read",
  "zune_financial_risk_case_audit_admin_read",
  "private.zune_admin_financial_security_snapshot",
  "private.zune_admin_review_financial_risk",
  "public.zune_admin_financial_security_snapshot",
  "public.zune_admin_review_financial_risk",
  "public.zune_is_admin()",
  "revoke all on function public.zune_admin_financial_security_snapshot",
  "revoke all on function public.zune_admin_review_financial_risk"
]) assert.ok(migration.toLowerCase().includes(marker.toLowerCase()), `Financial Security migration is missing ${marker}.`);

assert.match(migration, /LANGUAGE sql\s+SET search_path TO ''/i, "Public RPC wrappers must pin an empty search_path.");
assert.match(migration, /SECURITY DEFINER/i, "Private implementation must be protected by the existing Admin guard.");
assert.ok(hardening.includes("Single Admin Mkuu invariant violated"), "Risk review must fail closed unless exactly one active Admin Mkuu exists.");
assert.ok(hardening.includes("Provider error is recorded for Admin investigation."), "Webhook error payloads must not be copied into the Admin risk feed.");
for (const marker of ["duplicate_customer_withdrawal_reference","duplicate_customer_withdrawal_idempotency","stale_customer_withdrawal","customer_withdrawal_burst","withdrawal_requests"]) assert.ok(withdrawalMigration.includes(marker), `Withdrawal risk migration is missing ${marker}.`);
console.log("ZUNE Financial Security Center checks passed.");
