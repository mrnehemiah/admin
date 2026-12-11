-- Enforce the 60-day contact cooldown at the Auth database boundary.
-- Auth changes are copied into profiles only after Supabase confirms the new contact.
create or replace function private.zune_apply_verified_contact_change(
  p_user_id uuid,p_field text,p_value text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_value text:=nullif(btrim(p_value),'');v_current text;v_locked_until timestamptz;v_confirmed boolean;
begin
  if p_field not in ('email','phone_number') or v_value is null then raise exception 'INVALID_CONTACT_CHANGE' using errcode='22023'; end if;
  if p_field='email' then
    select email_confirmed_at is not null and lower(email)=lower(v_value) into v_confirmed from auth.users where id=p_user_id;
  else
    select phone_confirmed_at is not null and phone=v_value into v_confirmed from auth.users where id=p_user_id;
  end if;
  if not coalesce(v_confirmed,false) then raise exception 'CONTACT_NOT_VERIFIED' using errcode='42501'; end if;
  if p_field='email' then select email into v_current from public.profiles where id=p_user_id for update;
  else select phone_number into v_current from public.profiles where id=p_user_id for update; end if;
  select locked_until into v_locked_until from private.zune_profile_field_cooldowns where user_id=p_user_id and field_name=p_field;
  if v_current is not distinct from v_value and v_locked_until is not null then
    return jsonb_build_object('success',true,'locked_until',v_locked_until,'already_applied',true);
  elsif v_locked_until is not null and v_locked_until>now() then
    raise exception 'PROFILE_FIELD_LOCKED_UNTIL:%',v_locked_until using errcode='55000';
  end if;
  perform set_config('zune.profile_change_authorized','on',true);
  if p_field='email' then update public.profiles set email=v_value where id=p_user_id;
  else update public.profiles set phone_number=v_value where id=p_user_id; end if;
  v_locked_until:=now()+interval '60 days';
  insert into private.zune_profile_field_cooldowns(user_id,field_name,changed_at,locked_until) values(p_user_id,p_field,now(),v_locked_until)
    on conflict(user_id,field_name) do update set changed_at=excluded.changed_at,locked_until=excluded.locked_until;
  insert into private.zune_profile_change_audit(user_id,field_name,old_value,new_value,change_source,actor_id)
    values(p_user_id,p_field,v_current,v_value,'otp_verified',p_user_id);
  return jsonb_build_object('success',true,'locked_until',v_locked_until);
end; $$;

create or replace function private.zune_guard_auth_contact_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_locked_until timestamptz;
begin
  if old.email is distinct from new.email then
    if new.email_confirmed_at is null then raise exception 'EMAIL_CHANGE_MUST_BE_VERIFIED' using errcode='42501'; end if;
    select locked_until into v_locked_until from private.zune_profile_field_cooldowns where user_id=new.id and field_name='email';
    if v_locked_until is not null and v_locked_until>now() then raise exception 'EMAIL_CHANGE_LOCKED_UNTIL:%',v_locked_until using errcode='55000'; end if;
  end if;
  if old.phone is distinct from new.phone then
    if new.phone_confirmed_at is null then raise exception 'PHONE_CHANGE_MUST_BE_VERIFIED' using errcode='42501'; end if;
    select locked_until into v_locked_until from private.zune_profile_field_cooldowns where user_id=new.id and field_name='phone_number';
    if v_locked_until is not null and v_locked_until>now() then raise exception 'PHONE_CHANGE_LOCKED_UNTIL:%',v_locked_until using errcode='55000'; end if;
  end if;
  return new;
end; $$;

create or replace function private.zune_sync_auth_contact_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.email is distinct from new.email then perform private.zune_apply_verified_contact_change(new.id,'email',new.email); end if;
  if old.phone is distinct from new.phone then perform private.zune_apply_verified_contact_change(new.id,'phone_number',new.phone); end if;
  return new;
end; $$;

drop trigger if exists zune_guard_auth_contact_change on auth.users;
create trigger zune_guard_auth_contact_change before update of email,phone on auth.users
for each row execute function private.zune_guard_auth_contact_change();
drop trigger if exists zune_sync_auth_contact_change on auth.users;
create trigger zune_sync_auth_contact_change after update of email,phone on auth.users
for each row execute function private.zune_sync_auth_contact_change();

create or replace function public.zune_sync_verified_contact_change(p_field text,p_value text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid:=auth.uid();v_value text:=nullif(btrim(p_value),'');v_confirmed boolean:=false;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED' using errcode='28000'; end if;
  if p_field not in ('email','phone_number') or v_value is null then raise exception 'INVALID_CONTACT_CHANGE' using errcode='22023'; end if;
  if p_field='email' then select email_confirmed_at is not null and lower(email)=lower(v_value) into v_confirmed from auth.users where id=v_user;
  else select phone_confirmed_at is not null and phone=v_value into v_confirmed from auth.users where id=v_user; end if;
  if not coalesce(v_confirmed,false) then raise exception 'CONTACT_NOT_VERIFIED_IN_AUTH' using errcode='42501'; end if;
  return private.zune_apply_verified_contact_change(v_user,p_field,v_value);
end; $$;

revoke all on function private.zune_apply_verified_contact_change(uuid,text,text) from public,anon,authenticated;
revoke all on function private.zune_guard_auth_contact_change() from public,anon,authenticated;
revoke all on function private.zune_sync_auth_contact_change() from public,anon,authenticated;
revoke all on function public.zune_sync_verified_contact_change(text,text) from public,anon;
grant execute on function public.zune_sync_verified_contact_change(text,text) to authenticated;
