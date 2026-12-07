ALTER TABLE public.zune_marketing_wallet_ledger
  DROP CONSTRAINT IF EXISTS zune_marketing_wallet_ledger_entry_type_check;
ALTER TABLE public.zune_marketing_wallet_ledger
  ADD CONSTRAINT zune_marketing_wallet_ledger_entry_type_check
  CHECK (entry_type = ANY (ARRAY['commission_credit','commission_refund','coupon_debit','coupon_refund']));

CREATE TABLE IF NOT EXISTS public.zune_seller_commission_reversals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  refund_id uuid NOT NULL UNIQUE REFERENCES public.wallet_refund_requests(id),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  seller_id uuid NOT NULL,
  refund_amount numeric(14,2) NOT NULL CHECK (refund_amount > 0),
  commission_reversed numeric(14,2) NOT NULL CHECK (commission_reversed >= 0),
  seller_net_reversed numeric(14,2) NOT NULL CHECK (seller_net_reversed >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.zune_seller_commission_reversals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zune_seller_commission_reversals FROM anon, authenticated;

CREATE OR REPLACE FUNCTION private.zune_apply_seller_commission_refund(p_refund_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  v_refund public.wallet_refund_requests%rowtype;
  v_earning public.zune_seller_earnings_ledger%rowtype;
  v_commission numeric(14,2);
  v_net numeric(14,2);
  v_ref text;
  v_marketing_id uuid;
BEGIN
  SELECT * INTO v_refund FROM public.wallet_refund_requests WHERE id=p_refund_id FOR UPDATE;
  IF NOT FOUND OR v_refund.status <> 'paid' OR v_refund.order_id IS NULL THEN
    RETURN jsonb_build_object('success',true,'reversed',false,'reason','no_paid_order_refund');
  END IF;
  IF EXISTS (SELECT 1 FROM public.zune_seller_commission_reversals WHERE refund_id=p_refund_id) THEN
    RETURN jsonb_build_object('success',true,'reversed',true,'idempotent_replay',true);
  END IF;
  SELECT * INTO v_earning FROM public.zune_seller_earnings_ledger WHERE order_id=v_refund.order_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success',true,'reversed',false,'reason','commission_not_yet_earned');
  END IF;
  IF v_refund.amount > v_earning.gross_amount THEN
    RAISE EXCEPTION 'Refund exceeds remaining seller earnings gross amount for order %',v_refund.order_id;
  END IF;
  v_commission := least(v_earning.commission_amount,round(v_refund.amount*v_earning.commission_rate,2));
  v_net := greatest(0,round(v_refund.amount-v_commission,2));
  INSERT INTO public.zune_seller_commission_reversals
    (refund_id,order_id,seller_id,refund_amount,commission_reversed,seller_net_reversed)
  VALUES (p_refund_id,v_refund.order_id,v_earning.seller_id,v_refund.amount,v_commission,v_net);
  UPDATE public.zune_seller_earnings_ledger
  SET gross_amount=greatest(0,gross_amount-v_refund.amount),
      commission_amount=greatest(0,commission_amount-v_commission),
      net_amount=greatest(0,net_amount-v_net)
  WHERE id=v_earning.id;
  IF v_commission > 0 AND EXISTS (
    SELECT 1 FROM public.zune_marketing_wallet_ledger
    WHERE reference='commission:ZUNE-COMMISSION-' || v_refund.order_id::text
  ) THEN
    v_ref := 'commission-refund:' || p_refund_id::text;
    INSERT INTO public.zune_marketing_wallet_ledger
      (entry_type,direction,amount,reference,order_id,description)
    VALUES ('commission_refund','debit',v_commission,v_ref,v_refund.order_id,
      'Commission reversed for paid customer refund ' || p_refund_id::text)
    ON CONFLICT (reference) DO NOTHING RETURNING id INTO v_marketing_id;
    IF v_marketing_id IS NOT NULL THEN
      UPDATE public.zune_marketing_wallet_state
      SET available_balance=available_balance-v_commission,updated_at=now()
      WHERE singleton=true;
    END IF;
    INSERT INTO public.admin_wallet_transactions
      (reference,user_id,transaction_type,direction,amount,currency,status,description,payment_reference)
    VALUES ('ZUNE-COMMISSION-REFUND-' || p_refund_id::text,null,'commission_refund','debit',
      v_commission,'TZS','completed','Commission reversal for refund ' || p_refund_id::text,p_refund_id::text)
    ON CONFLICT (reference) DO NOTHING;
  END IF;
  RETURN jsonb_build_object('success',true,'reversed',true,'refund_id',p_refund_id,
    'commission_reversed',v_commission,'seller_net_reversed',v_net);
END;
$function$;
REVOKE ALL ON FUNCTION private.zune_apply_seller_commission_refund(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.zune_process_paid_refund_commission()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF NEW.status='paid' AND OLD.status IS DISTINCT FROM 'paid' THEN
    PERFORM private.zune_apply_seller_commission_refund(NEW.id);
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.zune_process_paid_refund_commission() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS zune_paid_refund_commission_reversal ON public.wallet_refund_requests;
CREATE TRIGGER zune_paid_refund_commission_reversal
AFTER UPDATE OF status ON public.wallet_refund_requests
FOR EACH ROW WHEN (NEW.status='paid' AND OLD.status IS DISTINCT FROM 'paid')
EXECUTE FUNCTION public.zune_process_paid_refund_commission();