import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261202080000_fix_driver_application_email_event_keys.sql", import.meta.url), "utf8");
const templates = readFileSync(new URL("../supabase/functions/zune-notification-worker/email-templates.ts", import.meta.url), "utf8");
const trigger = migration.split("create or replace function private.zune_delivery_application_notification_trigger()")[1] || "";

assert.ok(migration.includes("'driver_application_rejected'"), "migration must register the rejection event type");
assert.ok(migration.includes("'driver_account_approved'"), "approval event must reuse the existing configured type");
assert.ok(migration.includes("notification_templates"), "migration must publish the rejection email template");
assert.ok(migration.includes("'sw'") && migration.includes("'en'"), "rejection email must have Swahili and English templates");
assert.ok(trigger.includes("'driver_account_approved'"));
assert.ok(trigger.includes("'driver_application_rejected'"));
assert.ok(!trigger.includes("'application_' || new.status"), "legacy unregistered application_* keys must not be emitted");
assert.ok(templates.includes("driver_application_rejected:"), "worker fallback catalogue must include rejection email");

console.log("Driver application email event mapping checks passed.");
