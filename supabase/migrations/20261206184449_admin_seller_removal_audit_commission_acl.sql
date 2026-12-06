-- Applied to ZUNE Supabase production project as migration 20261206184449.
-- Keep this file in version control to reproduce the deployed database change.
-- This migration does not delete auth users, stores, products, orders, payment records,
-- seller allocations, wallet history, or driver payout history.

REVOKE ALL ON FUNCTION public.zune_admin_update_commission_rates(numeric,numeric,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zune_admin_update_commission_rates(numeric,numeric,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.zune_admin_remove_seller(
  p_seller_id uuid,
  p_removal_type text,
  p_reason text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_admin uuid := public.zune_assert_admin(p_reason);
  v_seller public.profiles%ROWTYPE;
  v_now timestamptz := now();
BEGIN
  IF p_seller_id IS NULL OR p_seller_id = v_admin THEN
    RAISE EXCEPTION 'Invalid seller account' USING ERRCODE = '22023';
  END IF;
  IF p_removal_type NOT IN ('temporary','permanent') THEN
    RAISE EXCEPTION 'Removal type must be temporary or permanent' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_seller FROM public.profiles WHERE id = p_seller_id FOR UPDATE;
  IF NOT FOUND OR v_seller.role::text <> 'vendor' THEN
    RAISE EXCEPTION 'Seller account not found' USING ERRCODE = 'P0002';
  END IF;
  IF coalesce(v_seller.account_status,'active') = 'removed' OR v_seller.removed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Seller is already removed' USING ERRCODE = '22000';
  END IF;
  UPDATE public.profiles
  SET account_status='removed',removed_at=v_now,removal_type=p_removal_type,
      suspended_at=NULL,status_updated_by=v_admin
  WHERE id=p_seller_id;
  INSERT INTO public.admin_user_actions(admin_id,target_user_id,action,reason)
  VALUES(v_admin,p_seller_id,
    CASE WHEN p_removal_type='permanent' THEN 'seller_removed_permanently' ELSE 'seller_removed_temporarily' END,
    btrim(p_reason));
  INSERT INTO public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
  VALUES(v_admin,'seller_removed','profile',p_seller_id::text,btrim(p_reason),
    jsonb_build_object('seller_name',v_seller.full_name,
      'previous_status',coalesce(v_seller.account_status,'active'),'new_status','removed',
      'removal_type',p_removal_type,'auth_user_deleted',false,'financial_history_preserved',true),'success');
  RETURN jsonb_build_object('success',true,'seller_id',p_seller_id,'account_status','removed',
    'removal_type',p_removal_type,'auth_user_deleted',false,'financial_history_preserved',true,'removed_at',v_now);
END;
$function$;

CREATE OR REPLACE FUNCTION public.zune_admin_restore_seller(p_seller_id uuid,p_reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE v_admin uuid := public.zune_assert_admin(p_reason);
BEGIN
  IF p_seller_id IS NULL OR p_seller_id=v_admin THEN RAISE EXCEPTION 'Invalid seller account' USING ERRCODE='22023'; END IF;
  UPDATE public.profiles
  SET account_status='active',removed_at=NULL,removal_type=NULL,suspended_at=NULL,status_updated_by=v_admin
  WHERE id=p_seller_id AND role::text='vendor' AND account_status='removed'
    AND removed_at IS NOT NULL AND removal_type='temporary';
  IF NOT FOUND THEN RAISE EXCEPTION 'Seller is not temporarily removed or cannot be restored' USING ERRCODE='22000'; END IF;
  INSERT INTO public.admin_user_actions(admin_id,target_user_id,action,reason)
  VALUES(v_admin,p_seller_id,'seller_restored',btrim(p_reason));
  INSERT INTO public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
  VALUES(v_admin,'seller_restored','profile',p_seller_id::text,btrim(p_reason),
    jsonb_build_object('new_status','active','restored_from','temporary_removal'),'success');
  RETURN jsonb_build_object('success',true,'seller_id',p_seller_id,'account_status','active');
END;
$function$;

REVOKE ALL ON FUNCTION public.zune_admin_remove_seller(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zune_admin_remove_seller(uuid,text,text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.zune_admin_restore_seller(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zune_admin_restore_seller(uuid,text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.zune_admin_remove_seller(uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.zune_admin_remove_seller(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.zune_admin_restore_seller(uuid) FROM PUBLIC, anon, authenticated;
