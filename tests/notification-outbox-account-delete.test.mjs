import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261202061000_notification_outbox_account_delete.sql", import.meta.url), "utf8");
const worker = readFileSync(new URL("../supabase/functions/zune-notification-worker/index.ts", import.meta.url), "utf8");

test("account deletion preserves notification outbox history", () => {
  assert.match(migration, /ALTER COLUMN user_id DROP NOT NULL/);
  assert.match(migration, /FOREIGN KEY \(user_id\)[\s\S]*ON DELETE SET NULL/);
  assert.match(migration, /notification_outbox/);
  assert.match(migration, /pg_get_functiondef/);
  assert.match(migration, /c\.confdeltype = ''n''/);
  assert.match(migration, /refusing partial migration/);
});

test("notification worker cancels queued messages with deleted recipients", () => {
  assert.match(worker, /user_id:string\|null/);
  assert.match(worker, /select\("id,user_id"\)/);
  assert.match(worker, /const recipientId=claim\.data\.user_id as string\|null/);
  assert.match(worker, /if\(!recipientId\)/);
  assert.match(worker, /status:"cancelled"/);
  assert.match(worker, /RECIPIENT_ACCOUNT_DELETED/);
  assert.match(worker, /eq\("user_id",recipientId\)/);
});

test("in-app outbox rows are never reported as delivered by the email/push worker", () => {
  assert.match(worker, /channel:"email"\|"in_app"\|"push"/);
  assert.match(worker, /else if\(item\.channel==="in_app"\)\{[\s\S]*?status="skipped";provider="in-app-direct";[\s\S]*?\}/);
  assert.match(worker, /status===\"sent\"\?\"sent\":\"cancelled\"/);
});
