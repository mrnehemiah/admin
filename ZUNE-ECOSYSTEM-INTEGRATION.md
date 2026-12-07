# ZUNE Ecosystem Integration — Admin Control Plane

Status: integration baseline / Phase 0. This document does not claim that every listed workflow is already implemented.

## System ownership
- Admin is the control plane for configuration, approvals, moderation, policy, pricing, commissions, audit, support, reporting and operational oversight.
- Marketplace owns buyer discovery, cart, checkout initiation, buyer orders and buyer-facing content.
- ZUNE ACTS owns seller/store operations, catalog maintenance, seller order handling and seller earnings views.
- ZUNE Delivery owns driver onboarding, assigned jobs, pickup/handover, location updates and proof of delivery.
- The existing shared Supabase project remains the source of truth. Do not create a second database.

## Admin-to-surface feature contracts
- Catalog: categories, product visibility/moderation, product-card policy and featured placement flow to Marketplace; seller-owned product editing remains in ACTS.
- Templates/content: publish only explicitly targeted surfaces/audiences; Marketplace buyer themes, store storefronts and seller dashboard templates must not be conflated. Delivery is not template-managed unless a separate requirement is approved.
- Promotions: coupon eligibility, sponsored-ad approval/billing and flash-deal configuration are server-authoritative; clients display eligible offers and submit codes, never decide discounts.
- Finance: commission rules, payment review, seller/driver payout eligibility and ledger corrections are Admin-controlled. Wallets in other apps are scoped views of authoritative ledger entries.
- Delivery: Admin manages driver applications/eligibility, delivery pricing, exceptions, disputes and payout holds; driver job actions remain in Delivery.
- Notifications: Admin manages campaigns/templates and operational events; each client shows only role- and recipient-scoped notifications.
- Security: role assignments and privileged actions are server-side; all Admin mutations require audit records.

## Integration rules
1. Keep existing Supabase project, tables, RPCs, Edge Functions and RLS as the baseline; inspect before adding or replacing schema.
2. Use the authenticated ZUNE API Gateway allowlist for cross-surface capabilities. Add narrowly scoped routes backed by existing ownership-checked RPCs.
3. Never expose service-role/secret keys in browser or Android assets.
4. Never trust user_metadata, client-supplied owner IDs, prices, commissions, payment status, driver eligibility or delivery completion.
5. Do not add generic table CRUD routes. Validate parameters, role, ownership, idempotency and audit requirements.
6. Preserve legacy direct Supabase flows until an equivalent route is deployed and regression-tested.
7. Do not merge or deploy a database migration or Edge Function change until its schema dependencies and rollback path are reviewed.

## Delivery sequence
- Phase 0: repository and feature inventory (this document and matching client-surface notes).
- Phase 1: catalog, categories, product-card policy, templates and content publication.
- Phase 2: promotions, checkout quote consistency, payment/commission/ledger visibility.
- Phase 3: seller-to-driver assignment, buyer tracking, delivery proof, disputes and payout lifecycle.
- Phase 4: notifications, support, analytics, security and feature permissions.
- Phase 5: cross-role end-to-end and Android regression tests.

## Acceptance gates
- Each feature has one authoritative owner and a documented role matrix.
- UI distinguishes live data, empty state, unavailable integration and sample/demo data.
- Every write is authorized server-side and returns an explicit success/error result.
- Buyer, seller, driver and Admin cannot read or mutate another party's private records.
- Duplicate requests cannot double-charge, double-credit or double-complete an order.
- Tests cover success, unauthorized, wrong-owner, missing-data, retry and failure paths.
- GitHub Actions pass; production deployment is verified separately from source validation.

## Known baseline gaps to close
The existing Admin feature matrix marks several areas as read-only or incomplete (including withdrawals, delivery writes, dispute resolution, coupons, announcements, notifications and category writes). Do not present these as complete until schema, RLS/RPC, UI action and tests all exist.
