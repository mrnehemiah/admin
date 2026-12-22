# Smart Chat Central Messaging — Admin contract

Smart Chat is the customer-facing central messaging and notification surface for ZUNE. Admin remains the control plane and does not become a customer inbox.

## Events Admin owns
- Service announcements and maintenance notices.
- Account/security and policy notices when the recipient is authorized.
- Moderation, refund, dispute and operational status updates intended for the affected customer.
- Campaign scheduling, approved templates, category and channel defaults.

## Rules
- Emit recipient-scoped events only; never broadcast private admin notes, seller/driver payloads or internal audit data.
- Use stable event IDs and idempotency keys. Include source, event type, category, priority, localized title/body, and an allowlisted deep-link path.
- Respect customer category/channel preferences for optional updates. Mandatory security notices may use the approved essential-notice policy.
- Never put secrets, payment credentials, full addresses, identity documents or private operational payloads in notification metadata.
- Keep existing Admin notification outbox, delivery logs, approvals and audit trail authoritative. Smart Chat is an additional delivery surface, not a replacement.
- No service-role key in browser assets. Event delivery must be server-to-server and authenticated.

## Rollout
1. Complete verified ZUNE Account ↔ Smart Chat identity linking.
2. Publish the event contract and secure server-side dispatch.
3. Enable categories/channels only after consent, mapping and retry behavior are tested.
4. Verify delivered/read states and failed-event replay before production enablement.

## Acceptance
A customer receives only events addressed to their linked identity, once per event, with a working safe deep link and their saved preferences applied.
