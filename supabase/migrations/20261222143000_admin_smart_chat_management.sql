-- Additive Smart Chat management controls for ZUNE Admin.
-- Apply only after reviewing the production change plan.
alter table public.admin_smart_chat_dispatches
  add column if not exists action_path text not null default '/smart-chat/home.html';

create table if not exists public.admin_smart_chat_dispatch_recipients (
  id uuid primary key default gen_random_uuid(),
  dispatch_id uuid not null references public.admin_smart_chat_dispatches(id) on delete cascade,
  zune_user_id uuid not null,
  smart_chat_user_id uuid,
  status text not null check (status in ('accepted','failed','pending_link')),
  notification_id uuid,
  error_message text,
  attempts integer not null default 1 check (attempts > 0),
  last_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique(dispatch_id,zune_user_id)
);
create index if not exists admin_smart_chat_recipient_dispatch_status_idx
  on public.admin_smart_chat_dispatch_recipients(dispatch_id,status);
create index if not exists admin_smart_chat_recipient_zune_idx
  on public.admin_smart_chat_dispatch_recipients(zune_user_id,created_at desc);
alter table public.admin_smart_chat_dispatch_recipients enable row level security;
revoke all on public.admin_smart_chat_dispatch_recipients from anon,authenticated,public;
grant all on public.admin_smart_chat_dispatch_recipients to service_role;

create table if not exists public.admin_smart_chat_templates (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id),
  name text not null check (char_length(name) between 2 and 80),
  category text not null check (category in ('system','security','orders','delivery','account','promotion')),
  priority text not null default 'normal' check (priority in ('normal','important','urgent')),
  title_sw text not null check (char_length(title_sw) between 1 and 140),
  body_sw text not null check (char_length(body_sw) between 1 and 1200),
  title_en text not null check (char_length(title_en) between 1 and 140),
  body_en text not null check (char_length(body_en) between 1 and 1200),
  action_path text not null default '/smart-chat/home.html',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists admin_smart_chat_templates_updated_idx
  on public.admin_smart_chat_templates(updated_at desc);
alter table public.admin_smart_chat_templates enable row level security;
revoke all on public.admin_smart_chat_templates from anon,authenticated,public;
grant all on public.admin_smart_chat_templates to service_role;
