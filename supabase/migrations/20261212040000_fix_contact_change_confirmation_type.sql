create or replace function private.zune_apply_verified_contact_change(
  p_user_id uuid,p_field text,p_value text
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_value text:=nullif(btrim(p_value),'');
  v_current text;
  v_locked_until timestamptz;
  v_confirmed boolean:=false;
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
  if v_current is not distinct from v_value and v_locked_until is not null then return jsonb_build_object('success',true,'locked_until',v_locked_until,'already_applied',true);
  elsif v_locked_until is not null and v_locked_until>now() then raise exception 'PROFILE_FIELD_LOCKED_UNTIL:%',v_locked_until using errcode='55000'; end if;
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
