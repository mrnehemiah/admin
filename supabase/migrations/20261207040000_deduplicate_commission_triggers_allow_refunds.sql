-- Record the fixes applied to the live ZUNE database:
-- 1) Keep a single seller commission recognition trigger.
-- 2) Permit commission_refund debits in the Admin Wallet ledger.
DROP TRIGGER IF EXISTS zune_order_commission_recognition ON public.orders;
DROP TRIGGER IF EXISTS zune_order_commission_recognition_insert ON public.orders;
DROP TRIGGER IF EXISTS zune_order_commission_recognition_update ON public.orders;
-- zune_order_commission_after_payment remains the canonical recognition trigger.

ALTER TABLE public.admin_wallet_transactions
  DROP CONSTRAINT IF EXISTS admin_wallet_transactions_transaction_type_check;
ALTER TABLE public.admin_wallet_transactions
  ADD CONSTRAINT admin_wallet_transactions_transaction_type_check
  CHECK (transaction_type = ANY (ARRAY[
    'commission','commission_refund','seller_payout','deposit','withdrawal','refund','adjustment'
  ]));
