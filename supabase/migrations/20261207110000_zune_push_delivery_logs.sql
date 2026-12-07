-- Per-device FCM delivery audit. Never stores raw push tokens.
begin;
create table if not exists public.zune_push_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid references public.notifications(id) on delete set null,
  outbox_id uuid references public.notification_outbox(id) on delete set null,
  user_id uuid references auth.users(id) on delete cascade,
  push_token_id uuid references public.zune_push_tokens(id) on delete set null,
  platform text not null default 'unknown',
  status text not null check (status in ('sent','failed')),
  provider text not null default 'firebase-cloud-messaging',
  provider_message_id text,
  provider_status integer,
  error_code text,
  error_message text,
  response_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists zune_push_delivery_logs_created_idx on public.zune_push_delivery_logs(created_at desc);
create index if not exists zune_push_delivery_logs_campaign_idx on public.zune_push_delivery_logs(outbox_id, created_at desc);
create index if not exists zune_push_delivery_logs_user_idx on public.zune_push_delivery_logs(user_id, created_at desc);
alter table public.zune_push_delivery_logs enable row level security;
drop policy if exists zune_push_delivery_logs_admin_read on public.zune_push_delivery_logs;
create policy zune_push_delivery_logs_admin_read on public.zune_push_delivery_logs for select to authenticated
using (public.zune_is_admin() and public.zune_current_session_valid());
grant select on public.zune_push_delivery_logs to authenticated;
grant all on public.zune_push_delivery_logs to service_role;
commit;