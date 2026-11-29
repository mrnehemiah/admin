-- ZUNE Homepage Slide Management
-- Applied to Supabase project rpkogiieegqgxqbzwxwo.
create table if not exists public.zune_home_slides (
  id uuid primary key default gen_random_uuid(),
  media_type text not null check (media_type in ('image','video')),
  media_path text not null,
  poster_path text,
  alt_text text not null default '',
  kicker_sw text not null default 'ZUNE',
  kicker_en text not null default 'ZUNE',
  title_sw text not null,
  title_en text not null,
  description_sw text not null default '',
  description_en text not null default '',
  cta_primary_label_sw text not null,
  cta_primary_label_en text not null,
  cta_primary_action text not null default 'marketplace'
    check (cta_primary_action in ('marketplace','categories','stores','seller','delivery','account','search','url')),
  cta_primary_url text,
  cta_secondary_label_sw text,
  cta_secondary_label_en text,
  cta_secondary_action text
    check (cta_secondary_action is null or cta_secondary_action in ('marketplace','categories','stores','seller','delivery','account','search','url')),
  cta_secondary_url text,
  overlay_opacity numeric(3,2) not null default 0.42 check (overlay_opacity between 0 and 0.85),
  text_position text not null default 'left' check (text_position in ('left','center','right')),
  sort_order integer not null default 0,
  duration_seconds integer not null default 5 check (duration_seconds between 5 and 12),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  change_reason text not null,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint zune_home_slides_end_after_start check (ends_at is null or ends_at > starts_at),
  constraint zune_home_slides_primary_url check (cta_primary_action <> 'url' or (cta_primary_url is not null and cta_primary_url ~* '^https://')),
  constraint zune_home_slides_secondary_url check (cta_secondary_action is distinct from 'url' or (cta_secondary_url is not null and cta_secondary_url ~* '^https://'))
);
create index if not exists zune_home_slides_public_order_idx on public.zune_home_slides (sort_order, starts_at) where status='published';
create index if not exists zune_home_slides_admin_status_idx on public.zune_home_slides (status, updated_at desc);
alter table public.zune_home_slides enable row level security;
drop policy if exists "Public can view active ZUNE homepage slides" on public.zune_home_slides;
create policy "Public can view active ZUNE homepage slides" on public.zune_home_slides for select to anon, authenticated
using (status='published' and starts_at<=now() and (ends_at is null or ends_at>now()));
drop policy if exists "ZUNE admins manage homepage slides" on public.zune_home_slides;
create policy "ZUNE admins manage homepage slides" on public.zune_home_slides for all to authenticated
using (public.zune_is_admin()) with check (public.zune_is_admin());
grant select on public.zune_home_slides to anon, authenticated;
grant insert,update,delete on public.zune_home_slides to authenticated;
create or replace function public.zune_home_slides_before_write()
returns trigger language plpgsql set search_path=''
as $$
declare v_count integer;
begin
  new.updated_at:=now(); new.updated_by:=auth.uid();
  if tg_op='INSERT' then new.created_by:=auth.uid(); end if;
  if new.status='published' then
    perform pg_advisory_xact_lock(hashtext('zune_home_slides_published_limit'));
    select count(*) into v_count from public.zune_home_slides s
      where s.status='published' and (tg_op='INSERT' or s.id<>new.id);
    if v_count>=20 then
      raise exception 'ZUNE homepage supports up to 20 published slides. Archive one before publishing another.' using errcode='check_violation';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists zune_home_slides_before_write on public.zune_home_slides;
create trigger zune_home_slides_before_write before insert or update on public.zune_home_slides
for each row execute function public.zune_home_slides_before_write();
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('zune-home-slides','zune-home-slides',true,52428800,
 array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm','video/quicktime'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
-- Public bucket serves known media URLs without granting public object-list access.
drop policy if exists "ZUNE admins upload homepage slide media" on storage.objects;
create policy "ZUNE admins upload homepage slide media" on storage.objects for insert to authenticated
with check(bucket_id='zune-home-slides' and (storage.foldername(name))[1]='slides' and (storage.foldername(name))[2]=(select auth.uid())::text and public.zune_is_admin());
drop policy if exists "ZUNE admins update homepage slide media" on storage.objects;
create policy "ZUNE admins update homepage slide media" on storage.objects for update to authenticated
using(bucket_id='zune-home-slides' and (storage.foldername(name))[1]='slides' and (storage.foldername(name))[2]=(select auth.uid())::text and public.zune_is_admin())
with check(bucket_id='zune-home-slides' and (storage.foldername(name))[1]='slides' and (storage.foldername(name))[2]=(select auth.uid())::text and public.zune_is_admin());
drop policy if exists "ZUNE admins delete homepage slide media" on storage.objects;
create policy "ZUNE admins delete homepage slide media" on storage.objects for delete to authenticated
using(bucket_id='zune-home-slides' and (storage.foldername(name))[1]='slides' and (storage.foldername(name))[2]=(select auth.uid())::text and public.zune_is_admin());

-- Final Admin/public policy split: no duplicate permissive SELECT policy for authenticated users.
drop policy if exists "Public can view active ZUNE homepage slides" on public.zune_home_slides;
drop policy if exists "ZUNE admins manage homepage slides" on public.zune_home_slides;
create policy "ZUNE slides public and Admin read" on public.zune_home_slides for select to anon,authenticated
using ((status='published' and starts_at<=now() and (ends_at is null or ends_at>now())) or public.zune_is_admin());
create policy "ZUNE admins insert homepage slides" on public.zune_home_slides for insert to authenticated with check(public.zune_is_admin());
create policy "ZUNE admins update homepage slides" on public.zune_home_slides for update to authenticated using(public.zune_is_admin()) with check(public.zune_is_admin());
create policy "ZUNE admins delete homepage slides" on public.zune_home_slides for delete to authenticated using(public.zune_is_admin());

-- Final role-specific SELECT policies: avoid invoking Admin-only helper for anon.
drop policy if exists "ZUNE slides public and Admin read" on public.zune_home_slides;
drop policy if exists "Public can view active ZUNE homepage slides" on public.zune_home_slides;
drop policy if exists "ZUNE signed-in users and Admin read homepage slides" on public.zune_home_slides;
create policy "Public can view active ZUNE homepage slides" on public.zune_home_slides for select to anon using(status='published' and starts_at<=now() and (ends_at is null or ends_at>now()));
create policy "ZUNE signed-in users and Admin read homepage slides" on public.zune_home_slides for select to authenticated using((status='published' and starts_at<=now() and (ends_at is null or ends_at>now())) or public.zune_is_admin());
drop policy if exists "ZUNE admins insert homepage slides" on public.zune_home_slides;
create policy "ZUNE admins insert homepage slides" on public.zune_home_slides for insert to authenticated with check(public.zune_is_admin());
drop policy if exists "ZUNE admins update homepage slides" on public.zune_home_slides;
create policy "ZUNE admins update homepage slides" on public.zune_home_slides for update to authenticated using(public.zune_is_admin()) with check(public.zune_is_admin());
drop policy if exists "ZUNE admins delete homepage slides" on public.zune_home_slides;
create policy "ZUNE admins delete homepage slides" on public.zune_home_slides for delete to authenticated using(public.zune_is_admin());

create index if not exists zune_home_slides_created_by_idx on public.zune_home_slides(created_by) where created_by is not null;
create index if not exists zune_home_slides_updated_by_idx on public.zune_home_slides(updated_by) where updated_by is not null;
