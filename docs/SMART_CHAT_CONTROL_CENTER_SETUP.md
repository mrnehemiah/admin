# Smart Chat Control Center — backend setup

## Management capabilities in this source change

- Admin-only page and server-side role guard (`profiles.role = 'admin'`).
- Server-side Admin JWT validation and active Admin profile re-check.
- Audience targeting through active identity links: all linked users, customers, sellers, and drivers.
- Bilingual Kiswahili/English notifications with category, priority, safe internal deep link, and live preview.
- Secure HMAC-SHA256 delivery to Smart Chat's `zune-event-ingest` endpoint.
- Overview metrics for active identity links, dispatches, accepted notifications, read, and unread notifications.
- Recipient-level dispatch audit with accepted, failed, and pending-link states.
- Retry of failed recipients only; retries reuse the original source event id for idempotency and never resend the entire audience.
- Admin-managed bilingual message templates.
- Hard safety limit: 1,000 recipients per dispatch.

## Required server-side secrets

Configure these in the ZUNE Admin Supabase project Edge Function secrets. Never put them in browser JavaScript:

- `SMART_CHAT_SUPABASE_URL`: Smart Chat Supabase project URL.
- `SMART_CHAT_SUPABASE_SERVICE_ROLE_KEY`: Smart Chat service-role key; server-side only.
- `SMART_CHAT_EVENT_INGEST_URL`: full URL for Smart Chat `zune-event-ingest`.
- `ZUNE_EVENT_INGEST_SECRET`: same high-entropy HMAC secret configured as Smart Chat `ZUNE_EVENT_INGEST_SECRET` and Marketplace Vault `smart_chat_event_ingest_secret`.

The Admin project provides its own `SUPABASE_URL`, `SUPABASE_ANON_KEY` / `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. If the runtime does not expose the publishable/anon key as expected, set `SUPABASE_ANON_KEY` as a server-side secret.

## Deployment sequence

1. Review and apply `supabase/migrations/20261222130000_admin_smart_chat_dispatches.sql` if not already applied.
2. Review and apply `supabase/migrations/20261222143000_admin_smart_chat_management.sql` to the ZUNE Admin Supabase project. It adds recipient-level audit and template storage and an action path field.
3. Confirm Smart Chat migration `20261222100000_zune_central_system_notifications.sql` is applied and its `zune-event-ingest` function is active.
4. Confirm the four cross-project secrets above are configured on the Admin dispatch function.
5. Deploy `zune-smart-chat-dispatch` with JWT verification enabled.
6. Open Admin → Smart Chat Control Center and confirm the readiness probe reports READY.
7. Test with one Admin-controlled test recipient before sending a wider broadcast.

## Scope boundaries

- Email delivery is intentionally not enabled in this release; the channel remains Smart Chat in-app only.
- Scheduled delivery remains disabled for this central ZUNE notification channel. The Smart Chat app has a separate broadcast scheduler, which is not automatically equivalent to scheduling central ZUNE system notifications.
- Read metrics come from Smart Chat notification `read_at` state. The Admin audit distinguishes ingest acceptance from user read state; it does not claim that a device push was delivered.
- Pending-link notifications are recorded separately and can be assigned when a verified identity link is established.
- Failed-recipient retry uses the original dispatch idempotency key and retries only rows recorded as failed.
- The server-side Admin function rejects non-Admin sessions and never exposes either project's service-role key to the browser.

## Production safety

This source change includes an additive migration and an Edge Function update. It does not apply the migration, deploy the function, or change secrets automatically. Those production steps must be reviewed and explicitly approved before execution.
