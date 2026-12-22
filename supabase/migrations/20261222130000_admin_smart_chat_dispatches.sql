-- Admin-only audit for Smart Chat dispatch batches.
create table if not exists public.admin_smart_chat_dispatches (
  id uuid primary key default gen_random_uuid(),
  initiated_by uuid not null references auth.users(id),
  audience text not null check (audience in ('all_linked','customers','sellers','drivers')),
  category text not null check (category in ('system','security','orders','delivery','account','promotion')),
  priority text not null check (priority in ('normal','important','urgent')),
  title text not null check (char_length(title) between 1 and 140),
  message text not null check (char_length(message) between 1 and 1200),
  title_en text not null check (char_length(title_en) between 1 and 140),
  message_en text not null check (char_length(message_en) between 1 and 1200),
  total_count integer not null default 0 check (total_count >= 0),
  accepted_count integer not null default 0 check (accepted_count >= 0),
  failed_count integer not null default 0 check (failed_count >= 0),
  status text not null default 'sending' check (status in ('sending','accepted','partial','failed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists admin_smart_chat_dispatches_created_idx
  on public.admin_smart_chat_dispatches(created_at desc);
alter table public.admin_smart_chat_dispatches enable row level security;
revoke all on public.admin_smart_chat_dispatches from anon, authenticated, public;
grant all on public.admin_smart_chat_dispatches to service_role;
