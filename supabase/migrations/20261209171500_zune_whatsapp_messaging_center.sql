-- ZUNE WhatsApp Messaging Center foundation
create table if not exists public.whatsapp_contact_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  phone_e164 text not null,
  marketing_opt_in boolean not null default false,
  support_opt_in boolean not null default true,
  consent_source text,
  consent_at timestamptz,
  revoked_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint whatsapp_phone_e164_check check (phone_e164 ~ '^\\+[1-9][0-9]{7,14}$'),
  constraint whatsapp_consent_source_length check (consent_source is null or char_length(consent_source) <= 120)
);
create index if not exists whatsapp_contact_phone_idx on public.whatsapp_contact_preferences(phone_e164);
create index if not exists whatsapp_contact_marketing_idx on public.whatsapp_contact_preferences(marketing_opt_in) where marketing_opt_in = true;

create table if not exists public.whatsapp_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  phone_e164 text not null unique,
  display_name text,
  status text not null default 'open' check (status in ('open','closed','blocked')),
  last_message_at timestamptz,
  window_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint whatsapp_conversation_phone_check check (phone_e164 ~ '^\\+[1-9][0-9]{7,14}$')
);
create index if not exists whatsapp_conversations_last_message_idx on public.whatsapp_conversations(last_message_at desc nulls last);

create table if not exists public.whatsapp_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  audience_role text not null check (audience_role in ('all','buyer','vendor','driver')),
  template_name text not null,
  language_code text not null default 'sw',
  status text not null default 'sending' check (status in ('sending','completed','partial','failed')),
  recipient_count integer not null default 0 check (recipient_count >= 0),
  sent_count integer not null default 0 check (sent_count >= 0),
  failed_count integer not null default 0 check (failed_count >= 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.whatsapp_conversations(id) on delete cascade,\n  campaign_id uuid references public.whatsapp_campaigns(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  direction text not null check (direction in ('inbound','outbound')),
  message_type text not null default 'text',
  body text,
  template_name text,
  provider_message_id text unique,
  status text not null default 'received' check (status in ('received','queued','sent','delivered','read','failed')),
  error_code text,
  error_message text,
  sent_by uuid references auth.users(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists whatsapp_messages_conversation_created_idx on public.whatsapp_messages(conversation_id, created_at desc);
create index if not exists whatsapp_messages_provider_idx on public.whatsapp_messages(provider_message_id) where provider_message_id is not null;

create table if not exists public.whatsapp_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider_event_key text not null unique,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  processed_at timestamptz,
  error_message text,
  received_at timestamptz not null default now()
);

create table if not exists public.whatsapp_admin_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_phone text,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists whatsapp_admin_audit_created_idx on public.whatsapp_admin_audit(created_at desc);

alter table public.whatsapp_contact_preferences enable row level security;
alter table public.whatsapp_conversations enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.whatsapp_campaigns enable row level security;\nalter table public.whatsapp_webhook_events enable row level security;
alter table public.whatsapp_admin_audit enable row level security;

drop policy if exists whatsapp_preferences_read_own on public.whatsapp_contact_preferences;
create policy whatsapp_preferences_read_own on public.whatsapp_contact_preferences
  for select to authenticated using (user_id = (select auth.uid()) and zune_current_session_valid());
drop policy if exists whatsapp_preferences_insert_own on public.whatsapp_contact_preferences;
create policy whatsapp_preferences_insert_own on public.whatsapp_contact_preferences
  for insert to authenticated with check (user_id = (select auth.uid()) and zune_current_session_valid());
drop policy if exists whatsapp_preferences_update_own on public.whatsapp_contact_preferences;
create policy whatsapp_preferences_update_own on public.whatsapp_contact_preferences
  for update to authenticated using (user_id = (select auth.uid()) and zune_current_session_valid())
  with check (user_id = (select auth.uid()) and zune_current_session_valid());

drop policy if exists whatsapp_conversations_admin_all on public.whatsapp_conversations;
create policy whatsapp_conversations_admin_all on public.whatsapp_conversations
  for all to authenticated using (zune_is_admin() and zune_current_session_valid())
  with check (zune_is_admin() and zune_current_session_valid());
drop policy if exists whatsapp_messages_admin_all on public.whatsapp_messages;
create policy whatsapp_messages_admin_all on public.whatsapp_messages
  for all to authenticated using (zune_is_admin() and zune_current_session_valid())
  with check (zune_is_admin() and zune_current_session_valid());
drop policy if exists whatsapp_campaigns_admin_all on public.whatsapp_campaigns;
create policy whatsapp_campaigns_admin_all on public.whatsapp_campaigns
  for all to authenticated using (zune_is_admin() and zune_current_session_valid())
  with check (zune_is_admin() and zune_current_session_valid());
drop policy if exists whatsapp_webhook_events_admin_read on public.whatsapp_webhook_events;
create policy whatsapp_webhook_events_admin_read on public.whatsapp_webhook_events
  for select to authenticated using (zune_is_admin() and zune_current_session_valid());
drop policy if exists whatsapp_admin_audit_read on public.whatsapp_admin_audit;
create policy whatsapp_admin_audit_read on public.whatsapp_admin_audit
  for select to authenticated using (zune_is_admin() and zune_current_session_valid());

grant select, insert, update on public.whatsapp_contact_preferences to authenticated;
grant select on public.whatsapp_conversations, public.whatsapp_messages, public.whatsapp_campaigns, public.whatsapp_webhook_events, public.whatsapp_admin_audit to authenticated;
