-- ZUNE Profile Change Control
-- Per-field 60-day cooldowns, Admin approval for identity fields, and Auth OTP for contacts.

create schema if not exists private;

create table if not exists private.zune_profile_field_cooldowns (
  user_id uuid not null references auth.users(id) on delete cascade,
  field_name text not null,
  changed_at timestamptz not null default now(),
  locked_until timestamptz not null,
  primary key (user_id, field_name),
  constraint zune_profile_cooldown_field_check check (field_name in ('full_name','date_of_birth','gender','avatar_path','email','phone_number'))
);

create table if not exists private.zune_profile_change_audit (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  field_name text not null,
  old_value text,
  new_value text,
  change_source text not null,
  changed_at timestamptz not null default now(),
  actor_id uuid references auth.users(id),
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists public.zune_profile_change_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  field_name text not null check (field_name in ('full_name','date_of_birth','gender')),
  old_value text,
  new_value text not null,
  reason text not null check (char_length(btrim(reason)) between 15 and 1000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists zune_profile_change_requests_status_created_idx
  on public.zune_profile_change_requests(status, created_at desc);
create index if not exists zune_profile_change_requests_user_created_idx
  on public.zune_profile_change_requests(user_id, created_at desc);

alter table public.zune_profile_change_requests enable row level security;
revoke all on public.zune_profile_change_requests from anon, authenticated;
grant select on public.zune_profile_change_requests to authenticated;

drop policy if exists zune_profile_change_requests_owner_read on public.zune_profile_change_requests;
create policy zune_profile_change_requests_owner_read
  on public.zune_profile_change_requests for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on private.zune_profile_field_cooldowns from public, anon, authenticated;
revoke all on private.zune_profile_change_audit from public, anon, authenticated;

create or replace function private.zune_guard_profile_change_fields()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or auth.uid() is distinct from old.id then return new; end if;
  if private.zune_is_current_admin()
     or current_setting('zune.profile_change_authorized', true) = 'on' then return new; end if;
  if new.full_name is distinct from old.full_name
     or new.date_of_birth is distinct from old.date_of_birth
     or new.gender is distinct from old.gender
     or new.email is distinct from old.email
     or new.phone_number is distinct from old.phone_number
     or new.avatar_path is distinct from old.avatar_path then
    raise exception 'PROFILE_CHANGE_REQUIRES_SECURE_WORKFLOW' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists zune_guard_profile_change_fields on public.profiles;
create trigger zune_guard_profile_change_fields before update on public.profiles
for each row execute function private.zune_guard_profile_change_fields();

create or replace function public.zune_submit_profile_change(p_field text,p_new_value text,p_reason text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_old text;
  v_new text := nullif(btrim(p_new_value), '');
  v_id uuid;
  v_locked_until timestamptz;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode = '28000'; end if;
  if not p_field = any(array['full_name','date_of_birth','gender']) then raise exception 'FIELD_NOT_ALLOWED' using errcode = '22023'; end if;
  if v_new is null then raise exception 'NEW_VALUE_REQUIRED' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason,''))) < 15 or char_length(p_reason) > 1000 then raise exception 'REASON_MUST_BE_15_TO_1000_CHARACTERS' using errcode = '22023'; end if;
  if p_field = 'full_name' and char_length(v_new) not between 2 and 100 then raise exception 'INVALID_FULL_NAME' using errcode = '22023'; end if;
  if p_field = 'gender' and v_new not in ('male','female','other','prefer_not_to_say') then raise exception 'INVALID_GENDER' using errcode = '22023'; end if;
  if p_field = 'date_of_birth' then
    begin
      if v_new::date > current_date or v_new::date < date '1900-01-01' then raise exception 'INVALID_DATE_OF_BIRTH' using errcode = '22023'; end if;
    exception when invalid_datetime_format then raise exception 'INVALID_DATE_OF_BIRTH' using errcode = '22023';
    end;
  end if;
  select locked_until into v_locked_until from private.zune_profile_field_cooldowns where user_id=v_user and field_name=p_field;
  if v_locked_until is not null and v_locked_until > now() then raise exception 'PROFILE_FIELD_LOCKED_UNTIL:%',v_locked_until using errcode = '55000'; end if;
  if exists(select 1 from public.zune_profile_change_requests where user_id=v_user and field_name=p_field and status='pending') then raise exception 'CHANGE_REQUEST_ALREADY_PENDING' using errcode = '55000'; end if;
  select case p_field when 'full_name' then full_name when 'date_of_birth' then date_of_birth::text when 'gender' then gender end
    into v_old from public.profiles where id=v_user for update;
  if v_old is not distinct from v_new then raise exception 'NO_PROFILE_CHANGE' using errcode = '22023'; end if;
  insert into public.zune_profile_change_requests(user_id,field_name,old_value,new_value,reason)
    values(v_user,p_field,v_old,v_new,btrim(p_reason)) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.zune_get_profile_change_status()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := auth.uid(); v_result jsonb;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode = '28000'; end if;
  select coalesce(jsonb_object_agg(f.field_name,jsonb_build_object(
    'locked_until',c.locked_until,
    'days_remaining',case when c.locked_until>now() then ceil(extract(epoch from (c.locked_until-now()))/86400)::integer else 0 end,
    'pending',p.id is not null,'request_status',p.status,'request_id',p.id
  )),'{}'::jsonb) into v_result
  from (values('full_name'),('date_of_birth'),('gender'),('avatar_path'),('email'),('phone_number')) f(field_name)
  left join private.zune_profile_field_cooldowns c on c.user_id=v_user and c.field_name=f.field_name
  left join lateral(select r.id,r.status from public.zune_profile_change_requests r where r.user_id=v_user and r.field_name=f.field_name and r.status='pending' order by r.created_at desc limit 1)p on true;
  return v_result;
end;
$$;

create or replace function public.zune_sync_verified_contact_change(p_field text,p_value text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_user uuid:=auth.uid(); v_value text:=nullif(btrim(p_value),''); v_confirmed boolean:=false; v_locked_until timestamptz;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='28000'; end if;
  if p_field not in ('email','phone_number') then raise exception 'FIELD_NOT_ALLOWED' using errcode='22023'; end if;
  if v_value is null then raise exception 'VALUE_REQUIRED' using errcode='22023'; end if;
  if p_field='email' then
    select email_confirmed_at is not null and lower(email)=lower(v_value) into v_confirmed from auth.users where id=v_user;
  else
    select phone_confirmed_at is not null and phone=v_value into v_confirmed from auth.users where id=v_user;
  end if;
  if coalesce(v_confirmed,false) is not true then raise exception 'CONTACT_NOT_VERIFIED_IN_AUTH' using errcode='42501'; end if;
  select locked_until into v_locked_until from private.zune_profile_field_cooldowns where user_id=v_user and field_name=p_field;
  if v_locked_until is not null and v_locked_until>now() then raise exception 'PROFILE_FIELD_LOCKED_UNTIL:%',v_locked_until using errcode='55000'; end if;
  perform set_config('zune.profile_change_authorized','on',true);
  if p_field='email' then update public.profiles set email=v_value where id=v_user;
  else update public.profiles set phone_number=v_value where id=v_user; end if;
  insert into private.zune_profile_field_cooldowns(user_id,field_name,changed_at,locked_until) values(v_user,p_field,now(),now()+interval '60 days')
    on conflict(user_id,field_name) do update set changed_at=excluded.changed_at,locked_until=excluded.locked_until;
  insert into private.zune_profile_change_audit(user_id,field_name,new_value,change_source,actor_id) values(v_user,p_field,v_value,'otp_verified',v_user);
  return jsonb_build_object('success',true,'locked_until',now()+interval '60 days');
end;
$$;

create or replace function public.zune_sync_profile_avatar(p_avatar_path text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_user uuid:=auth.uid(); v_locked_until timestamptz; v_old text;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='28000'; end if;
  if p_avatar_path is null or left(p_avatar_path,char_length(v_user::text)+1) <> v_user::text || '/' then raise exception 'INVALID_AVATAR_PATH' using errcode='22023'; end if;
  select locked_until into v_locked_until from private.zune_profile_field_cooldowns where user_id=v_user and field_name='avatar_path';
  if v_locked_until is not null and v_locked_until>now() then raise exception 'PROFILE_FIELD_LOCKED_UNTIL:%',v_locked_until using errcode='55000'; end if;
  select avatar_path into v_old from public.profiles where id=v_user;
  perform set_config('zune.profile_change_authorized','on',true);
  update public.profiles set avatar_path=p_avatar_path where id=v_user;
  insert into private.zune_profile_field_cooldowns(user_id,field_name,changed_at,locked_until) values(v_user,'avatar_path',now(),now()+interval '60 days')
    on conflict(user_id,field_name) do update set changed_at=excluded.changed_at,locked_until=excluded.locked_until;
  insert into private.zune_profile_change_audit(user_id,field_name,old_value,new_value,change_source,actor_id) values(v_user,'avatar_path',v_old,p_avatar_path,'self_service',v_user);
  return jsonb_build_object('success',true,'locked_until',now()+interval '60 days');
end;
$$;

create or replace function public.zune_admin_list_profile_change_requests(p_status text default 'pending',p_limit integer default 100)
returns table(id uuid,user_id uuid,field_name text,old_value text,new_value text,reason text,status text,admin_note text,created_at timestamptz,requester_name text,requester_email text,zune_id text)
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.zune_is_current_admin() then raise exception 'ADMIN_ONLY' using errcode='42501'; end if;
  return query select r.id,r.user_id,r.field_name,r.old_value,r.new_value,r.reason,r.status,r.admin_note,r.created_at,p.full_name,p.email,p.zune_id
    from public.zune_profile_change_requests r left join public.profiles p on p.id=r.user_id
    where p_status is null or p_status='all' or r.status=p_status
    order by case when r.status='pending' then 0 else 1 end,r.created_at desc
    limit greatest(1,least(coalesce(p_limit,100),250));
end;
$$;

create or replace function public.zune_admin_review_profile_change_request(p_request_id uuid,p_decision text,p_admin_note text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_request public.zune_profile_change_requests%rowtype; v_admin uuid:=auth.uid(); v_until timestamptz;
begin
  if not private.zune_is_current_admin() then raise exception 'ADMIN_ONLY' using errcode='42501'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'INVALID_DECISION' using errcode='22023'; end if;
  select * into v_request from public.zune_profile_change_requests where id=p_request_id for update;
  if not found then raise exception 'REQUEST_NOT_FOUND' using errcode='P0002'; end if;
  if v_request.status<>'pending' then raise exception 'REQUEST_ALREADY_REVIEWED' using errcode='55000'; end if;
  if p_decision='approved' then
    perform set_config('zune.profile_change_authorized','on',true);
    if v_request.field_name='full_name' then update public.profiles set full_name=v_request.new_value where id=v_request.user_id;
    elsif v_request.field_name='date_of_birth' then update public.profiles set date_of_birth=v_request.new_value::date where id=v_request.user_id;
    elsif v_request.field_name='gender' then update public.profiles set gender=v_request.new_value where id=v_request.user_id; end if;
    v_until:=now()+interval '60 days';
    insert into private.zune_profile_field_cooldowns(user_id,field_name,changed_at,locked_until) values(v_request.user_id,v_request.field_name,now(),v_until)
      on conflict(user_id,field_name) do update set changed_at=excluded.changed_at,locked_until=excluded.locked_until;
    insert into private.zune_profile_change_audit(user_id,field_name,old_value,new_value,change_source,actor_id,metadata)
      values(v_request.user_id,v_request.field_name,v_request.old_value,v_request.new_value,'admin_approved',v_admin,jsonb_build_object('request_id',v_request.id,'reason',v_request.reason));
  end if;
  update public.zune_profile_change_requests set status=p_decision,admin_note=nullif(btrim(p_admin_note),''),reviewed_by=v_admin,reviewed_at=now() where id=v_request.id;
  return jsonb_build_object('success',true,'status',p_decision,'locked_until',v_until);
end;
$$;

revoke all on function public.zune_submit_profile_change(text,text,text) from public,anon;
revoke all on function public.zune_get_profile_change_status() from public,anon;
revoke all on function public.zune_sync_verified_contact_change(text,text) from public,anon;
revoke all on function public.zune_sync_profile_avatar(text) from public,anon;
revoke all on function public.zune_admin_list_profile_change_requests(text,integer) from public,anon;
revoke all on function public.zune_admin_review_profile_change_request(uuid,text,text) from public,anon;
grant execute on function public.zune_submit_profile_change(text,text,text) to authenticated;
grant execute on function public.zune_get_profile_change_status() to authenticated;
grant execute on function public.zune_sync_verified_contact_change(text,text) to authenticated;
grant execute on function public.zune_sync_profile_avatar(text) to authenticated;
grant execute on function public.zune_admin_list_profile_change_requests(text,integer) to authenticated;
grant execute on function public.zune_admin_review_profile_change_request(uuid,text,text) to authenticated;
