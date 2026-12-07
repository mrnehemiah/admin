CREATE OR REPLACE FUNCTION public.zune_record_order_commission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_seller_id uuid;
  v_gross numeric(14,2);
  v_commission numeric(14,2);
  v_rate numeric(7,5);
  v_ledger_id uuid;
  v_reference text;
  v_ledger_status text;
  v_should_record boolean := false;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_should_record := NEW.payment_status = 'paid';
  ELSE
    v_should_record :=
      (NEW.payment_status = 'paid' AND OLD.payment_status IS DISTINCT FROM 'paid')
      OR
      (NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed'
       AND NEW.payment_status = 'paid');
  END IF;

  IF NOT v_should_record THEN
    RETURN NEW;
  END IF;

  SELECT coalesce(oi.seller_id, p.vendor_id)
    INTO v_seller_id
  FROM public.order_items oi
  JOIN public.products p ON p.id = coalesce(oi.product_id, NEW.product_id)
  WHERE oi.order_id = NEW.id
  ORDER BY oi.created_at ASC
  LIMIT 1;

  IF v_seller_id IS NULL THEN
    SELECT vendor_id INTO v_seller_id
    FROM public.products
    WHERE id = NEW.product_id;
  END IF;

  IF v_seller_id IS NULL THEN
    RAISE EXCEPTION 'Cannot settle seller earnings: seller not found for order %', NEW.id;
  END IF;

  v_gross := round(coalesce(NEW.total_price, 0), 2);
  v_commission := round(coalesce(NEW.commission_fee, 0), 2);

  IF v_gross < 0 OR v_commission < 0 OR v_commission > v_gross THEN
    RAISE EXCEPTION 'Invalid commission amounts for order %', NEW.id;
  END IF;

  v_rate := CASE WHEN v_gross > 0 THEN round(v_commission / v_gross, 5) ELSE 0 END;
  v_ledger_status := CASE WHEN NEW.status = 'completed' THEN 'available' ELSE 'reserved' END;

  INSERT INTO public.zune_seller_earnings_ledger
    (order_id, seller_id, gross_amount, commission_rate, commission_amount,
     net_amount, currency, status)
  VALUES
    (NEW.id, v_seller_id, v_gross, v_rate, v_commission,
     round(v_gross - v_commission, 2), 'TZS', v_ledger_status)
  ON CONFLICT (order_id) DO UPDATE
    SET status = CASE
      WHEN public.zune_seller_earnings_ledger.status = 'reserved'
       AND excluded.status = 'available' THEN 'available'
      ELSE public.zune_seller_earnings_ledger.status
    END;

  -- ZUNE revenue is recognized only after both payment confirmation and order completion.
  IF NEW.status = 'completed' AND v_commission > 0 THEN
    v_reference := 'ZUNE-COMMISSION-' || NEW.id::text;

    INSERT INTO public.admin_wallet_transactions
      (reference, user_id, transaction_type, direction, amount, currency,
       status, description, payment_reference)
    VALUES
      (v_reference, null, 'commission', 'credit', v_commission, 'TZS',
       'completed', 'Marketplace commission for completed order ' || NEW.id::text, NEW.id::text)
    ON CONFLICT (reference) DO NOTHING;

    INSERT INTO public.zune_marketing_wallet_ledger
      (entry_type, direction, amount, reference, order_id, description)
    VALUES
      ('commission_credit', 'credit', v_commission, 'commission:' || v_reference,
       NEW.id, 'Marketplace commission for completed order ' || NEW.id::text)
    ON CONFLICT (reference) DO NOTHING
    RETURNING id INTO v_ledger_id;

    IF v_ledger_id IS NOT NULL THEN
      UPDATE public.zune_marketing_wallet_state
      SET available_balance = available_balance + v_commission,
          updated_at = now()
      WHERE singleton = true;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;


DROP TRIGGER IF EXISTS zune_order_commission_recognition ON public.orders;
DROP TRIGGER IF EXISTS zune_order_commission_recognition_insert ON public.orders;
DROP TRIGGER IF EXISTS zune_order_commission_recognition_update ON public.orders;
DROP TRIGGER IF EXISTS zune_order_commission_after_payment ON public.orders;
CREATE TRIGGER zune_order_commission_after_payment
AFTER INSERT OR UPDATE OF payment_status,status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.zune_record_order_commission();
