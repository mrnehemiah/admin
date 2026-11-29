-- Align the existing ZUNE homepage slides schema with Admin + Marketplace.
-- Safe forward migration: preserves all existing rows and media URLs.
begin;

alter table public.zune_home_slides
  alter column media_path drop not null;

alter table public.zune_home_slides
  drop constraint if exists zune_home_slides_status_check,
  add constraint zune_home_slides_status_check
    check (status in ('draft','published','paused','archived'));

alter table public.zune_home_slides
  drop constraint if exists zune_home_slides_duration_seconds_check,
  add constraint zune_home_slides_duration_seconds_check
    check (duration_seconds between 3 and 30);

alter table public.zune_home_slides
  drop constraint if exists zune_home_slides_cta_primary_action_check,
  add constraint zune_home_slides_cta_primary_action_check
    check (cta_primary_action in ('marketplace','categories','stores','seller','delivery','account','search','url','products','flash_deals','cart','orders','seller_dashboard','delivery_portal','none'));

alter table public.zune_home_slides
  drop constraint if exists zune_home_slides_cta_secondary_action_check,
  add constraint zune_home_slides_cta_secondary_action_check
    check (cta_secondary_action is null or cta_secondary_action in ('marketplace','categories','stores','seller','delivery','account','search','url','products','flash_deals','cart','orders','seller_dashboard','delivery_portal','none'));

update storage.buckets
set file_size_limit = 104857600,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm','video/quicktime']
where id = 'zune-home-slides';

drop policy if exists "ZUNE admins upload homepage slide media" on storage.objects;
drop policy if exists "ZUNE admins update homepage slide media" on storage.objects;
drop policy if exists "ZUNE admins delete homepage slide media" on storage.objects;
drop policy if exists zune_home_slides_media_public_read on storage.objects;
drop policy if exists zune_home_slides_media_admin_insert on storage.objects;
drop policy if exists zune_home_slides_media_admin_update on storage.objects;
drop policy if exists zune_home_slides_media_admin_delete on storage.objects;

create policy zune_home_slides_media_public_read
on storage.objects for select to anon, authenticated
using (bucket_id = 'zune-home-slides');

create policy zune_home_slides_media_admin_insert
on storage.objects for insert to authenticated
with check (bucket_id = 'zune-home-slides' and public.zune_is_admin());

create policy zune_home_slides_media_admin_update
on storage.objects for update to authenticated
using (bucket_id = 'zune-home-slides' and public.zune_is_admin())
with check (bucket_id = 'zune-home-slides' and public.zune_is_admin());

create policy zune_home_slides_media_admin_delete
on storage.objects for delete to authenticated
using (bucket_id = 'zune-home-slides' and public.zune_is_admin());

commit;
