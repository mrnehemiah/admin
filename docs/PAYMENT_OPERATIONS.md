# ZUNE Admin — Enterprise Payment Operations

## Scope
This change upgrades the existing Payments & Settlement Center in the Admin repository. It is additive and keeps the existing order-payment, mobile-money manual verification, refund, wallet, driver payout and webhook workflows.

## Reconciliation rules
- A checkout is counted as paid only when there is a successful zune_order_payment_transactions record, a payments.payment_status = 'paid' record, or an Admin-audited COD collection confirmation.
- An order being completed, or having an available seller earnings ledger entry, is not proof that cash was received.
- COD confirmation is checkout-level, requires the exact checkout grand total, a collection reference and an Admin reason, and is unique per checkout. It updates the checkout's orders to paid and writes payment and Admin activity audit entries.
- Successful gateway transactions are deduplicated per checkout in the finance summary.
- Seller gross, seller net and commission remain separate from collected customer payments.
- Finance reporting exposes gross paid, refunds paid and net collections for the selected date range.

## Admin workspaces
- Date range, status and text filters; CSV export; paginated reads from the Supabase Data API.
- Order payment status, seller earnings, provider webhook events and provider configuration.
- Mobile-money network account configuration through the existing authenticated zune-payment-admin Edge Function. External collection rails are locked off in the Admin UI until merchant credentials and a tested live API adapter are available; COD and Manual Payment remain internal workflows.
- Pending manual payment verification using the existing Admin review RPC.
- Refund review using the existing idempotent refund RPC. Every refund marked paid requires a transaction/reference for actual refund evidence; original-method refunds additionally require the provider refund reference.
- Dispute review states: under review, waiting for buyer, waiting for seller, escalated, resolved and rejected. Final decisions require a resolution explanation.
- Admin payment audit feed, COD collection register and refund/dispute counts.

## Security
- COD confirmations are stored in a table with RLS enabled and no direct client grants. Admin-only private RPCs perform inserts and reads.
- Mutating RPCs require a valid active Admin session and enforce the single Admin Mkuu invariant.
- Payment and dispute actions write to payment_audit_logs and admin_activity_logs.
- Existing provider webhook endpoints verify HMAC signatures and a five-minute timestamp window before calling the idempotent database reconciliation RPC.
- Provider secrets are not read from or written to browser code or the payment network settings table.

## Deployment prerequisites and limitations
1. Apply supabase/migrations/20261206160000_enterprise_payment_operations.sql to a staging Supabase project and run the payment regression suite before production.
2. Confirm that the payment provider webhook secrets and vendor credentials are configured as Supabase Edge Function secrets. The existing generic webhook receiver is not a substitute for each provider's actual API adapter, payout API or refund API.
3. Perform signed-in Admin browser tests for COD duplicate prevention, amount mismatch, payment conflict, manual review, wallet refund, original-method refund reference, dispute transitions, network activation guard, date filters and CSV export.
4. Do not mark any refund paid until funds have actually been returned and a verifiable transaction/reference is recorded. Do not mark COD paid without a verifiable collection receipt/reference. Driver payouts marked paid require a transaction/reference and explicit Admin confirmation.
5. This change does not automatically initiate external payouts, call provider refund APIs, or change production Supabase data. Migration application and production deployment remain separate release steps.

## Regression coverage
The Admin repository CI checks JavaScript syntax, the Admin authorization/no-2FA policies, the payment reconciliation RPC source contract, and presence of the payment workflows in the Admin UI. These checks do not execute the new SQL migration against a live database or replace signed-in browser and provider sandbox tests.
