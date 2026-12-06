# ZUNE Supabase-only Backup Center

## Scope
This implementation creates encrypted logical snapshots of the explicit allowlist in `supabase/functions/zune-backup/index.ts`. It stores encrypted objects in a private bucket in the same Supabase project and records operations in the existing `public.backup_recovery_logs` table.

It does **not** create a physical Postgres backup, include Supabase Auth identities, database schema/migrations, Storage object bytes, realtime configuration, secrets, or PITR. A backup in the same project is not protection against project loss. The allowlist must be reviewed as the schema evolves.

## Required Edge Function secrets
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `BACKUP_ENCRYPTION_KEY`: 64 hex characters representing 32 random bytes. Keep this key outside the repository and never expose it to the browser. Losing it makes backups unrecoverable.

## Deploy
Deploy `supabase/functions/zune-backup/index.ts` as Edge Function `zune-backup`. Gateway JWT verification is disabled so the scheduled request can be authenticated by its dedicated Vault token; the function itself still enforces the admin session checks for manual create, list, and verify actions. The service role is used only inside the Edge Function. The function creates the private `zune-encrypted-backups` bucket on first use.

## Safety
- Manual create, list, and integrity verification require a valid admin user token plus the ZUNE admin and current-session RPC checks.
- Backup files are encrypted with AES-256-GCM before upload.
- Integrity verification decrypts the file and checks SHA-256.
- No restore operation is exposed. Restore must be designed and tested against a separate staging project before any production restore.
- Automated backup is scheduled daily at 03:00 East Africa Time (00:00 UTC) with `pg_cron` and `pg_net`. A random 32-byte trigger token is generated inside Supabase and stored in Vault; a service-role-only RPC compares the request header with the Vault secret. The token is never stored in the repository or browser. Scheduled snapshots are recorded as `scheduled_backup`.
- Snapshots are bounded to 100,000 rows per table and 45 MB plaintext per backup. A failure is logged and does not count as a successful backup.
