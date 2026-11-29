-- ZUNE HOME SLIDES MANAGEMENT
-- Proposal migration. Review and explicitly approve before applying to Supabase.
begin;

create table if not exists public.zune_home_slides (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kicker text not null default 'ZUNE',
  subtitle_sw text not null,
  subtitle_en text not null,
  description_sw text not null default '',
  description_en text not null default '',
  button_label_sw text not null default 'Gundua sasa',
  button_label_en text not null default 'Explore now',
  button_action text not null default 'products' check (button_action in ('products','categories','stores','flash_deals','search','cart','account','orders','seller_dashboard','delivery_portal','none')),
  media_type text not null default 'image' check (media_type in ('image','video')),
  media_path text not null,
  media_url text not null,
  poster_url text,
  status text not null default 'draft' check (status in ('draft','published','paused','archived')),
  sort_order integer not null default 0,
  duration_seconds integer not null default 5 check (duration_seconds between 3 and 30),
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint zune_home_slides_schedule_check check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create index if not exists zune_home_slides_public_order_idx
  on public.zune_home_slides(status, sort_order, created_at desc);
create index if not exists zune_home_slides_schedule_idx
  on public.zune_home_slides(starts_at, ends_at)
  where status = 'published';

create or replace function public.zune_home_slides_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists zune_home_slides_updated_at on public.zune_home_slides;
create trigger zune_home_slides_updated_at
before update on public.zune_home_slides
for each row execute function public.zune_home_slides_set_updated_at();

alter table public.zune_home_slides enable row level security;

drop policy if exists zune_home_slides_public_read on public.zune_home_slides;
create policy zune_home_slides_public_read on public.zune_home_slides
for select to anon, authenticated
using (
  status = 'published'
  and (starts_at is null or starts_at <= now())
  and (ends_at is null or ends_at > now())
);

drop policy if exists zune_home_slides_admin_manage on public.zune_home_slides;
create policy zune_home_slides_admin_manage on public.zune_home_slides
for all to authenticated
using (public.zune_is_admin())
with check (public.zune_is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'zune-home-slides',
  'zune-home-slides',
  true,
  104857600,
  array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists zune_home_slides_media_public_read on storage.objects;
create policy zune_home_slides_media_public_read on storage.objects
for select to anon, authenticated
using (bucket_id = 'zune-home-slides');

drop policy if exists zune_home_slides_media_admin_insert on storage.objects;
create policy zune_home_slides_media_admin_insert on storage.objects
for insert to authenticated
with check (bucket_id = 'zune-home-slides' and public.zune_is_admin());

drop policy if exists zune_home_slides_media_admin_update on storage.objects;
create policy zune_home_slides_media_admin_update on storage.objects
for update to authenticated
using (bucket_id = 'zune-home-slides' and public.zune_is_admin())
with check (bucket_id = 'zune-home-slides' and public.zune_is_admin());

drop policy if exists zune_home_slides_media_admin_delete on storage.objects;
create policy zune_home_slides_media_admin_delete on storage.objects
for delete to authenticated
using (bucket_id = 'zune-home-slides' and public.zune_is_admin());

commit;
