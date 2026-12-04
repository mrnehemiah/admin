-- Align Admin system-control authorization with ZUNE's current no-2FA policy.
-- Keep the active Admin and revoked-session checks; this migration is only a proposal
-- until separately approved and applied to the production Supabase project.

CREATE OR REPLACE FUNCTION private.zune_admin_set_system_control_impl(
  p_module text,
  p_enabled boolean,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_row private.zune_system_controls%rowtype;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.zune_current_session_valid() THEN
    RAISE EXCEPTION 'SESSION_REVOKED' USING ERRCODE = '28000';
  END IF;

  IF v_actor IS NULL OR NOT public.zune_is_admin() THEN
    RAISE EXCEPTION 'ADMIN_ONLY' USING ERRCODE = '42501';
  END IF;

  IF p_module NOT IN ('marketplace', 'accounts', 'seller_dashboard', 'delivery') THEN
    RAISE EXCEPTION 'INVALID_MODULE' USING ERRCODE = '22023';
  END IF;

  IF p_enabled IS NULL THEN
    RAISE EXCEPTION 'INVALID_STATE' USING ERRCODE = '22023';
  END IF;

  IF p_reason IS NULL OR char_length(btrim(p_reason)) < 10 OR char_length(p_reason) > 500 THEN
    RAISE EXCEPTION 'REASON_REQUIRED_MIN_10_MAX_500' USING ERRCODE = '22023';
  END IF;

  INSERT INTO private.zune_system_controls(module_key, is_enabled, updated_at, updated_by, reason)
  VALUES (p_module, p_enabled, now(), v_actor, btrim(p_reason))
  ON CONFLICT (module_key) DO UPDATE
    SET is_enabled = EXCLUDED.is_enabled,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by,
        reason = EXCLUDED.reason
  RETURNING * INTO v_row;

  INSERT INTO public.admin_activity_logs(
    actor_id, action, target_type, target_id, reason, details, result
  )
  VALUES (
    v_actor,
    CASE WHEN p_enabled THEN 'danger_zone.system_unlocked' ELSE 'danger_zone.system_locked' END,
    'system_module',
    p_module,
    btrim(p_reason),
    jsonb_build_object('module', p_module, 'enabled', p_enabled, 'updated_at', v_row.updated_at),
    'success'
  );

  RETURN jsonb_build_object(
    'module', v_row.module_key,
    'enabled', v_row.is_enabled,
    'updated_at', v_row.updated_at,
    'reason', v_row.reason
  );
END;
$function$;
