import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const base = readFileSync(new URL("../supabase/migrations/20261207024727_zune_master_treasury_ledger_v1.sql", import.meta.url), "utf8");
const hardening = readFileSync(new URL("../supabase/migrations/20261207025037_zune_master_treasury_posting_integrity_v1.sql", import.meta.url), "utf8");
const wallet = readFileSync(new URL("../js/wallet.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const bridge = readFileSync(new URL("../supabase/migrations/20261207030600_zune_finance_treasury_bridge.sql", import.meta.url), "utf8");
const confirmation = readFileSync(new URL("../supabase/migrations/20261207031146_zune_treasury_admin_confirmation_v1.sql", import.meta.url), "utf8");
const bridgeConfirmation = readFileSync(new URL("../supabase/migrations/20261207031326_zune_treasury_finance_bridge_confirmation_v1.sql", import.meta.url), "utf8");

for (const marker of [
  "private.zune_treasury_accounts",
  "private.zune_treasury_journals",
  "private.zune_treasury_entries",
  "zune_treasury_journals_immutable",
  "zune_treasury_entries_immutable",
  "public.zune_admin_treasury_dashboard()",
  "public.zune_admin_treasury_post_journal",
  "public.zune_is_admin()",
  "public.zune_current_session_valid()",
  "revoke all on function public.zune_admin_treasury_dashboard() from public, anon",
  "grant execute on function public.zune_admin_treasury_dashboard() to authenticated"
]) assert.ok(base.includes(marker), 'Missing Master Treasury control: ' + marker);

for (const marker of [
  "pg_advisory_xact_lock",
  "hashtextextended('zune_master_treasury_ledger'",
  "round(x.debit,2) <> x.debit",
  "round(x.credit,2) <> x.credit",
  "v_count > 100",
  "Treasury cash or clearing account cannot become negative"
]) assert.ok(hardening.includes(marker), 'Missing Treasury posting integrity guard: ' + marker);

for (const marker of [
  "rpc('zune_admin_treasury_dashboard')",
  "rpc('zune_admin_treasury_post_journal_connected'",
  "p_entries:",
  "renderJournals(data.recent_journals || [])",
  "populateJournalAccounts(data.accounts || [])"
]) assert.ok(wallet.includes(marker), 'Missing Treasury UI integration: ' + marker);

for (const marker of [
  'id="ztwJournalForm"',
  'value="mobile_money"',
  'value="bank_payment"',
  'value="payment_gateway"',
  'value="cash_on_delivery"',
  'value="card"',
  "ADMIN-ONLY GOVERNANCE",
  "Admin Mkuu pekee"
]) assert.ok(html.includes(marker), 'Missing Admin Treasury UI requirement: ' + marker);

assert.ok(!html.includes("Hadi TZS 100,000"), "Unapproved withdrawal threshold must not be presented as approved");
assert.ok(!html.includes("Waidhinishaji wawili"), "Unapproved dual-approver rule must not be presented as approved");
assert.ok(bridge.includes("zune_admin_treasury_post_journal_connected"), "Finance bridge RPC missing");
assert.ok(bridge.includes("zune_admin_finance_ledger_dashboard"), "Finance dashboard RPC missing");
assert.ok(bridge.includes("unmirrored_treasury_journals"), "Legacy reconciliation counter missing");
assert.ok(html.includes('id="ztwFinanceBridgeStatus"'), "Finance bridge status UI missing");

for (const marker of [
  "p_admin_confirmed boolean",
  "p_confirmation_note text",
  "Explicit Admin confirmation is required",
  "confirmation_note",
  "revoke execute on function public.zune_admin_treasury_post_journal(text,text,text,text,jsonb)"
]) assert.ok(confirmation.includes(marker), "Missing explicit Admin confirmation guard: " + marker);

for (const marker of [
  "p_admin_confirmed boolean",
  "p_confirmation_note text",
  "public.zune_admin_treasury_post_journal(",
  "p_admin_confirmed,p_confirmation_note",
  "external_payment_executed',false",
  "revoke all on function public.zune_admin_treasury_post_journal_connected(text,text,text,text,jsonb)"
]) assert.ok(bridgeConfirmation.includes(marker), "Missing confirmed Treasury-to-Finance bridge control: " + marker);

assert.ok(wallet.includes("p_admin_confirmed: adminConfirmed"), "Wallet must send the explicit Admin confirmation flag");
assert.ok(wallet.includes("p_confirmation_note: confirmationNote"), "Wallet must send the Admin confirmation note");
assert.ok(wallet.includes("Finance Ledger connected · no journal entries yet"), "Empty Finance Ledger must not be reported as if it already contains balanced journals");
assert.ok(html.includes('id="ztwAdminConfirmed"'), "Admin confirmation checkbox missing");
assert.ok(html.includes('id="ztwAdminConfirmationNote"'), "Admin confirmation evidence note missing");
assert.ok(!html.includes('id="ztwJournalAmount" type="number" min="0.01" max='), "Unapproved business amount cap must not be enforced");

console.log("ZUNE Master Treasury, explicit Admin confirmation and unified Finance Ledger checks passed.");