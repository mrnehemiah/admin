CREATE OR REPLACE FUNCTION public.zune_admin_list_commission_reversals()
RETURNS SETOF public.zune_seller_commission_reversals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.zune_assert_admin('View commission reversal history');
  RETURN QUERY
    SELECT r.*
    FROM public.zune_seller_commission_reversals AS r
    ORDER BY r.created_at DESC
    LIMIT 500;
END;
$function$;

REVOKE ALL ON FUNCTION public.zune_admin_list_commission_reversals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zune_admin_list_commission_reversals() TO authenticated, service_role;
