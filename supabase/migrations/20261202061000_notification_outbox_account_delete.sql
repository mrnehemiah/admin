-- Preserve notification delivery history when a ZUNE account is permanently deleted.
-- This is a proposal only; do not apply to production without explicit approval.
--
-- Existing notification_outbox rows (including sent messages) remain in place.
-- The recipient FK becomes nullable and ON DELETE SET NULL. The worker cancels
-- queued rows whose recipient no longer exists, rather than retrying forever.
-- Danger Zone preflight continues to block every other account dependency.

BEGIN;

ALTER TABLE public.notification_outbox
  ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.notification_outbox
  DROP CONSTRAINT IF EXISTS notification_outbox_user_id_fkey;

ALTER TABLE public.notification_outbox
  ADD CONSTRAINT notification_outbox_user_id_fkey
  FOREIGN KEY (user_id)
  REFERENCES auth.users(id)
  ON DELETE SET NULL;

DO $migration$
DECLARE
  v_definition text;
  v_old text;
  v_new text;
BEGIN
  v_definition := pg_catalog.pg_get_functiondef(
    'public.zune_danger_delete_preflight(text,uuid)'::regprocedure
  );

  v_old := 'and not (child_ns.nspname = ''public'' and child.relname = ''profiles'')';
  v_new := v_old || E'\n        and not (child_ns.nspname = ''public'' and child.relname = ''notification_outbox'' and child_col.attname = ''user_id'' and c.confdeltype = ''n'')';

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Danger Zone preflight anchor not found; refusing partial migration';
  END IF;

  v_definition := pg_catalog.replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END;
$migration$;

COMMIT;
