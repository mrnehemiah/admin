-- Permit one-minute video homepage slides while retaining existing slide rows.
-- Video duration is enforced by Admin + Marketplace as exactly 60 seconds.
-- Image duration remains validated by the Admin form (3-30 seconds).
begin;

alter table public.zune_home_slides
  drop constraint if exists zune_home_slides_duration_seconds_check,
  add constraint zune_home_slides_duration_seconds_check
    check (duration_seconds between 3 and 60);

commit;
