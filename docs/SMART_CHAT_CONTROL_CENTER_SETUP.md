# Smart Chat Control Center — backend setup

## What is implemented

- Admin-only page and role guard (profiles.role = 'admin').
- Admin Edge Function zune-smart-chat-dispatch verifies the signed-in Admin JWT and rechecks the Admin role server-side.
- Recipient selection uses active zune_identity_links only. Audience filters map to ZUNE profiles.role values: customers = buyer, sellers = vendor, drivers = driver.
- Each notification is signed with HMAC-SHA256 and sent to the existing Smart Chat zune-event-ingest function. Swahili and English title/body variants are supported.
- Broadcast idempotency keys are unique per dispatch and recipient.
- Admin dispatch audit batches are stored in admin_smart_chat_dispatches, with accepted/failed counts.
- Hard safety limit: 1,000 recipients per dispatch.

## Required server-side secrets

Configure these in the ZUNE Admin Supabase project Edge Function secrets. Never put them in browser JavaScript:

- SMART_CHAT_SUPABASE_URL: Smart Chat Supabase project URL.
- SMART_CHAT_SUPABASE_SERVICE_ROLE_KEY: Smart Chat service-role key; server-side only.
- SMART_CHAT_EVENT_INGEST_URL: full URL for Smart Chat zune-event-ingest.
- ZUNE_EVENT_INGEST_SECRET: same high-entropy HMAC secret configured as Smart Chat ZUNE_EVENT_INGEST_SECRET and Marketplace Vault smart_chat_event_ingest_secret.

The Admin project provides its own SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY to Edge Functions. If the runtime does not expose the publishable/anon key as expected, set SUPABASE_ANON_KEY as a server-side secret.

## Deployment sequence

1. Review and apply supabase/migrations/20261222130000_admin_smart_chat_dispatches.sql to the ZUNE Admin Supabase project.
2. Deploy Smart Chat's existing zune-event-ingest function and ensure its migration 20261222100000_zune_central_system_notifications.sql is applied in the Smart Chat project.
3. Set matching HMAC secrets and the Smart Chat service-role secret on the Admin Edge Function.
4. Deploy zune-smart-chat-dispatch with JWT verification enabled.
5. Open Admin → Smart Chat Control Center and confirm the backend readiness probe reports READY.
6. Test with one Admin-controlled test recipient before sending a wider broadcast.

## Current scope / intentionally unavailable

- Email delivery is not implemented; the UI exposes in-app only.
- Future scheduling is not implemented; scheduler input is disabled.
- Audit records confirm acceptance by Smart Chat ingest, not push delivery or email delivery. The Smart Chat inbox uses its own read state; this dispatch audit does not claim a push notification was delivered.
- Failed recipients can be retried only after a dedicated retry workflow is added; do not resend the entire broadcast blindly.
- The server-side Admin function rejects non-Admin sessions and never exposes either project's service-role key to the browser.

No production migration, Edge Function deployment, or secret configuration is performed by this source change.
