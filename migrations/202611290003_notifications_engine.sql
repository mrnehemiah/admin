-- ZUNE Notifications Engine foundation
-- Prepared for review only. This migration is NOT applied to the live project by this commit.
begin;

create table if not exists public.notification_types (
  id uuid primary key default gen_random_uuid(),
  type_key text not null unique check (type_key ~ '^[a-z][a-z0-9_.-]{1,79}$'),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  description text not null default '',
  enabled boolean not null default true,
  priority text not null default 'normal' check (priority in ('critical','high','normal','low')),
  allowed_channels text[] not null default array['email','in_app','push']::text[]
    check (allowed_channels <@ array['email','in_app','push']::text[]),
  is_system boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notification_templates (
  id uuid primary key default gen_random_uuid(),
  type_id uuid not null references public.notification_types(id) on delete restrict,
  channel text not null check (channel in ('email','in_app','push')),
  locale text not null,
  version integer not null default 1 check (version > 0),
  subject text,
  title text not null,
  body text not null,
  html_body text,
  image_url text,
  action_label text,
  action_url text,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(type_id, channel, locale, version)
);

create table if not exists public.notification_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 160),
  description text not null default '',
  campaign_kind text not null default 'broadcast' check (campaign_kind in ('broadcast','event')),
  status text not null default 'draft' check (status in ('draft','scheduled','queued','sending','completed','failed','cancelled')),
  type_id uuid references public.notification_types(id) on delete set null,
  channels text[] not null default array['in_app']::text[]
    check (channels <@ array['email','in_app','push']::text[]),
  priority text not null default 'normal' check (priority in ('critical','high','normal','low')),
  audience jsonb not null default '{}'::jsonb check (jsonb_typeof(audience) = 'object'),
  content jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object'),
  scheduled_at timestamptz,
  recipient_count integer not null default 0 check (recipient_count >= 0),
  idempotency_key text unique,
  created_by uuid not null references auth.users(id),
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.notification_campaigns(id) on delete set null,
  type_id uuid references public.notification_types(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete restrict,
  channel text not null check (channel in ('email','in_app','push')),
  locale text not null default 'en',
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  status text not null default 'queued' check (status in ('queued','sending','sent','failed','dead_letter','cancelled')),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 5 check (max_attempts between 1 and 10),
  next_attempt_at timestamptz not null default now(),
  dedupe_key text not null unique,
  provider_message_id text,
  last_error_code text,
  last_error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz
);

create index if not exists notification_outbox_queue_idx
  on public.notification_outbox(status, next_attempt_at, created_at);
create index if not exists notification_outbox_campaign_idx
  on public.notification_outbox(campaign_id, created_at desc);
create index if not exists notification_outbox_user_idx
  on public.notification_outbox(user_id, created_at desc);
create index if not exists notification_campaigns_status_idx
  on public.notification_campaigns(status, scheduled_at);

create table if not exists public.notification_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  outbox_id uuid not null references public.notification_outbox(id) on delete restrict,
  attempt integer not null check (attempt > 0),
  channel text not null check (channel in ('email','in_app','push')),
  provider text not null,
  status text not null check (status in ('sent','failed','retry_scheduled','skipped')),
  provider_status integer,
  error_code text,
  error_message text,
  response_metadata jsonb not null default '{}'::jsonb,
  attempted_at timestamptz not null default now(),
  unique(outbox_id, attempt)
);

create index if not exists notification_delivery_logs_attempted_idx
  on public.notification_delivery_logs(attempted_at desc);
create index if not exists notification_delivery_logs_status_idx
  on public.notification_delivery_logs(status, channel, attempted_at desc);

create table if not exists public.notification_channel_settings (
  channel text primary key check (channel in ('email','in_app','push')),
  enabled boolean not null default true,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.notification_channel_settings(channel, enabled)
values ('email', true), ('in_app', true), ('push', true)
on conflict (channel) do nothing;

create table if not exists public.notification_audience_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 2 and 120),
  description text not null default '',
  criteria jsonb not null default '{}'::jsonb check (jsonb_typeof(criteria) = 'object'),
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notification_user_locales (
  user_id uuid primary key references auth.users(id) on delete cascade,
  locale text not null default 'en',
  updated_at timestamptz not null default now()
);

create table if not exists public.notification_health_checks (
  id uuid primary key default gen_random_uuid(),
  component text not null check (component in ('smtp','push','in_app','edge_functions','database','queue')),
  status text not null check (status in ('healthy','warning','critical','unknown')),
  checked_at timestamptz not null default now(),
  latency_ms integer check (latency_ms is null or latency_ms >= 0),
  details jsonb not null default '{}'::jsonb,
  source text not null default 'notification-engine'
);
create index if not exists notification_health_checks_component_idx
  on public.notification_health_checks(component, checked_at desc);

create or replace function public.zune_notifications_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists notification_types_updated_at on public.notification_types;
create trigger notification_types_updated_at before update on public.notification_types
for each row execute function public.zune_notifications_set_updated_at();

drop trigger if exists notification_campaigns_updated_at on public.notification_campaigns;
create trigger notification_campaigns_updated_at before update on public.notification_campaigns
for each row execute function public.zune_notifications_set_updated_at();

drop trigger if exists notification_outbox_updated_at on public.notification_outbox;
create trigger notification_outbox_updated_at before update on public.notification_outbox
for each row execute function public.zune_notifications_set_updated_at();

drop trigger if exists notification_audience_groups_updated_at on public.notification_audience_groups;
create trigger notification_audience_groups_updated_at before update on public.notification_audience_groups
for each row execute function public.zune_notifications_set_updated_at();

alter table public.notification_types enable row level security;
alter table public.notification_templates enable row level security;
alter table public.notification_campaigns enable row level security;
alter table public.notification_outbox enable row level security;
alter table public.notification_delivery_logs enable row level security;
alter table public.notification_channel_settings enable row level security;
alter table public.notification_audience_groups enable row level security;
alter table public.notification_user_locales enable row level security;
alter table public.notification_health_checks enable row level security;

do $$
declare t text;
begin
  foreach t in array array[
    'notification_types','notification_templates','notification_campaigns',
    'notification_outbox','notification_delivery_logs','notification_channel_settings',
    'notification_audience_groups','notification_health_checks'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_admin_all', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.zune_is_admin()) with check (public.zune_is_admin())', t || '_admin_all', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

drop policy if exists notification_user_locales_owner_read on public.notification_user_locales;
create policy notification_user_locales_owner_read on public.notification_user_locales
for select to authenticated using ((select auth.uid()) = user_id or public.zune_is_admin());
drop policy if exists notification_user_locales_owner_insert on public.notification_user_locales;
create policy notification_user_locales_owner_insert on public.notification_user_locales
for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists notification_user_locales_owner_update on public.notification_user_locales;
create policy notification_user_locales_owner_update on public.notification_user_locales
for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update on public.notification_user_locales to authenticated;
grant all on public.notification_user_locales to service_role;

commit;
