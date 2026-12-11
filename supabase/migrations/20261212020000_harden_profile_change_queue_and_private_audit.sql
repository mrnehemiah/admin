-- Prevent duplicate pending requests for the same profile field.
-- Private cooldown and audit tables are defense-in-depth protected by RLS.
create unique index if not exists zune_profile_one_pending_change_per_field
  on public.zune_profile_change_requests(user_id,field_name)
  where status='pending';

alter table private.zune_profile_field_cooldowns enable row level security;
alter table private.zune_profile_change_audit enable row level security;

revoke all on private.zune_profile_field_cooldowns from public,anon,authenticated;
revoke all on private.zune_profile_change_audit from public,anon,authenticated;
