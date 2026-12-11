-- ZUNE Splash Screen Studio
-- Run in Supabase SQL Editor as project owner.
create table if not exists public.zune_splash_settings (
  id integer primary key check (id = 1),
  config jsonb not null,
  version_number integer not null default 1,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
create table if not exists public.zune_splash_versions (
  id uuid primary key default gen_random_uuid(),
  version_number integer not null unique,
  config jsonb not null,
  status text not null check (status in ('draft','published','archived')),
  reason text not null,
  created_by uuid references auth.users(id),
  published_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
create table if not exists public.zune_splash_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  action text not null,
  version_id uuid references public.zune_splash_versions(id),
  reason text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
grant select on public.zune_splash_settings to anon, authenticated;
grant select, insert, update, delete on public.zune_splash_settings to authenticated;
grant select, insert, update, delete on public.zune_splash_versions to authenticated;
grant select, insert, update, delete on public.zune_splash_audit to authenticated;
alter table public.zune_splash_settings enable row level security;
alter table public.zune_splash_versions enable row level security;
alter table public.zune_splash_audit enable row level security;
drop policy if exists "Public can read active splash" on public.zune_splash_settings;
create policy "Public can read active splash" on public.zune_splash_settings for select to anon, authenticated using (id = 1);
drop policy if exists "Admins manage splash settings" on public.zune_splash_settings;
drop policy if exists "Admins insert splash settings" on public.zune_splash_settings;
drop policy if exists "Admins update splash settings" on public.zune_splash_settings;
drop policy if exists "Admins delete splash settings" on public.zune_splash_settings;
create policy "Admins insert splash settings" on public.zune_splash_settings for insert to authenticated
with check (exists(select 1 from public.profiles p where p.id=auth.uid() and lower(coalesce(p.role::text,''))='admin'));
create policy "Admins update splash settings" on public.zune_splash_settings for update to authenticated
using (exists(select 1 from public.profiles p where p.id=auth.uid() and lower(coalesce(p.role::text,''))='admin'))
with check (exists(select 1 from public.profiles p where p.id=auth.uid() and lower(coalesce(p.role::text,''))='admin'));
create policy "Admins delete splash settings" on public.zune_splash_settings for delete to authenticated
using (exists(select 1 from public.profiles p where p.id=auth.uid() and lower(coalesce(p.role::text,''))='admin'));
drop policy if exists "Admins manage splash versions" on public.zune_splash_versions;
create policy "Admins manage splash versions" on public.zune_splash_versions for all to authenticated
using (exists(select 1 from public.profiles p where p.id=auth.uid() and lower(coalesce(p.role::text,''))='admin'))
with check (exists(select 1 from public.profiles p where p.id=auth.uid() and lower(coalesce(p.role::text,''))='admin'));
drop policy if exists "Admins manage splash audit" on public.zune_splash_audit;
create policy "Admins manage splash audit" on public.zune_splash_audit for all to authenticated
using (exists(select 1 from public.profiles p where p.id=auth.uid() and lower(coalesce(p.role::text,''))='admin'))
with check (exists(select 1 from public.profiles p where p.id=auth.uid() and lower(coalesce(p.role::text,''))='admin'));
grant select, insert, update, delete on storage.objects to authenticated;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('zune-splash-assets','zune-splash-assets',true,83886080,array['image/png','image/jpeg','image/webp','image/svg+xml','video/mp4','video/webm','audio/mpeg','audio/wav','audio/ogg'])
on conflict (id) do update set public=true,file_size_limit=83886080;
drop policy if exists "Public read splash assets" on storage.objects;
create policy "Public read splash assets" on storage.objects for select to anon,authenticated using (bucket_id='zune-splash-assets');
drop policy if exists "Admins upload splash assets" on storage.objects;
create policy "Admins upload splash assets" on storage.objects for insert to authenticated
with check (bucket_id='zune-splash-assets' and exists(select 1 from public.profiles p where p.id=auth.uid() and lower(coalesce(p.role::text,''))='admin'));
drop policy if exists "Admins update splash assets" on storage.objects;
create policy "Admins update splash assets" on storage.objects for update to authenticated
using (bucket_id='zune-splash-assets' and exists(select 1 from public.profiles p where p.id=auth.uid() and lower(coalesce(p.role::text,''))='admin'))
with check (bucket_id='zune-splash-assets' and exists(select 1 from public.profiles p where p.id=auth.uid() and lower(coalesce(p.role::text,''))='admin'));
drop policy if exists "Admins delete splash assets" on storage.objects;
create policy "Admins delete splash assets" on storage.objects for delete to authenticated
using (bucket_id='zune-splash-assets' and exists(select 1 from public.profiles p where p.id=auth.uid() and lower(coalesce(p.role::text,''))='admin'));
