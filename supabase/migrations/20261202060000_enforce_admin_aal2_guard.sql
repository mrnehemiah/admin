-- ZUNE Admin server-side MFA enforcement proposal.
-- This file is intentionally unapplied. Production Supabase changes require
-- separate explicit approval and a staged verification plan.
--
-- Scope:
--   * Require AAL2 only when the current profile is an active Admin.
--   * Keep User, Seller and Driver authentication policies unchanged.
--   * Preserve current-session revocation checks and function search_path.
--   * Make the common Admin predicate protect RPCs and RLS policies that use
--     public.zune_is_admin() or public.is_admin().
--
-- Do not apply to production until staging regression tests pass.

BEGIN;

CREATE OR REPLACE FUNCTION public.zune_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT
    (SELECT auth.jwt())->>'aal' = 'aal2'
    AND public.zune_current_session_valid()
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role::text = 'admin'
        AND COALESCE(p.account_status::text, 'active') = 'active'
        AND p.removed_at IS NULL
    );
$function$;

CREATE OR REPLACE FUNCTION public.zune_assert_admin(p_reason text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.zune_current_session_valid() THEN
    RAISE EXCEPTION 'SESSION_REVOKED' USING ERRCODE = '28000';
  END IF;

  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  IF COALESCE((SELECT auth.jwt())->>'aal', 'aal1') <> 'aal2' THEN
    RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF NOT public.zune_is_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR length(btrim(p_reason)) < 5 THEN
    RAISE EXCEPTION 'Admin reason must be at least 5 characters' USING ERRCODE = '22023';
  END IF;

  RETURN v_uid;
END;
$function$;

COMMIT;
