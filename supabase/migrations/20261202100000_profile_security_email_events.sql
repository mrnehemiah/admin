-- ZUNE profile and password-change email event sources.
-- Proposal only: do not apply to production without separate approval.
-- Notifications disclose changed field names only; never include old/new values,
-- national ID values, passwords, or document contents.

BEGIN;

INSERT INTO public.notification_types
  (type_key, name, description, priority, allowed_channels, is_system)
VALUES
  (
    'account_profile_changed',
    'Account Profile Changed',
    'Alert the account owner when personal or Driver profile fields change.',
    'critical',
    ARRAY['email', 'in_app']::text[],
    true
  ),
  (
    'seller_store_profile_changed',
    'Seller Store Profile Changed',
    'Alert the Seller when store profile information changes.',
    'critical',
    ARRAY['email', 'in_app']::text[],
    true
  )
ON CONFLICT (type_key) DO NOTHING;

WITH seed(type_key, locale, subject, title, body, action_label) AS (
  VALUES
    (
      'account_profile_changed', 'sw',
      'Taarifa za wasifu zimebadilishwa',
      'Mabadiliko ya wasifu wa ZUNE',
      'Taarifa zifuatazo za wasifu wako zimebadilishwa: {{changed_fields_sw}}. Ikiwa hukufanya mabadiliko haya, kagua usalama wa akaunti yako mara moja.',
      'Kagua akaunti'
    ),
    (
      'account_profile_changed', 'en',
      'Your ZUNE profile was changed',
      'Profile information updated',
      'The following profile information was changed: {{changed_fields_en}}. If you did not make these changes, review your account security immediately.',
      'Review account'
    ),
    (
      'seller_store_profile_changed', 'sw',
      'Taarifa za duka lako zimebadilishwa',
      'Mabadiliko ya taarifa za duka',
      'Taarifa zifuatazo za duka lako zimebadilishwa: {{changed_fields_sw}}. Ikiwa hukufanya mabadiliko haya, kagua akaunti yako ya Seller.',
      'Kagua duka'
    ),
    (
      'seller_store_profile_changed', 'en',
      'Your ZUNE store details were changed',
      'Store information updated',
      'The following store information was changed: {{changed_fields_en}}. If you did not make these changes, review your Seller account.',
      'Review store'
    )
)
INSERT INTO public.notification_templates
  (type_id, channel, locale, version, subject, title, body, html_body, action_label, status)
SELECT
  nt.id, 'email', seed.locale, 1, seed.subject, seed.title, seed.body, NULL, seed.action_label, 'published'
FROM seed
JOIN public.notification_types nt ON nt.type_key = seed.type_key
ON CONFLICT (type_id, channel, locale, version) DO NOTHING;

CREATE OR REPLACE FUNCTION private.zune_notify_profile_field_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_sw text[];
  v_en text[];
BEGIN
  v_sw := pg_catalog.array_remove(ARRAY[
    CASE WHEN OLD.full_name IS DISTINCT FROM NEW.full_name THEN 'jina' END,
    CASE WHEN OLD.phone_number IS DISTINCT FROM NEW.phone_number THEN 'namba ya simu' END,
    CASE WHEN OLD.date_of_birth IS DISTINCT FROM NEW.date_of_birth THEN 'tarehe ya kuzaliwa' END,
    CASE WHEN OLD.gender IS DISTINCT FROM NEW.gender THEN 'jinsia' END,
    CASE WHEN OLD.residential_address IS DISTINCT FROM NEW.residential_address THEN 'anwani ya makazi' END,
    CASE WHEN OLD.avatar_path IS DISTINCT FROM NEW.avatar_path THEN 'picha ya wasifu' END
  ], NULL);
  v_en := pg_catalog.array_remove(ARRAY[
    CASE WHEN OLD.full_name IS DISTINCT FROM NEW.full_name THEN 'name' END,
    CASE WHEN OLD.phone_number IS DISTINCT FROM NEW.phone_number THEN 'phone number' END,
    CASE WHEN OLD.date_of_birth IS DISTINCT FROM NEW.date_of_birth THEN 'date of birth' END,
    CASE WHEN OLD.gender IS DISTINCT FROM NEW.gender THEN 'gender' END,
    CASE WHEN OLD.residential_address IS DISTINCT FROM NEW.residential_address THEN 'residential address' END,
    CASE WHEN OLD.avatar_path IS DISTINCT FROM NEW.avatar_path THEN 'profile photo' END
  ], NULL);

  IF pg_catalog.cardinality(v_sw) > 0 THEN
    INSERT INTO public.notifications
      (user_id, type, title_sw, title_en, body_sw, body_en, data)
    VALUES
      (
        NEW.id,
        'account_profile_changed',
        'Mabadiliko ya wasifu wa ZUNE',
        'ZUNE profile information changed',
        'Baadhi ya taarifa za wasifu wako zimebadilishwa.',
        'Some information in your profile was changed.',
        pg_catalog.jsonb_build_object(
          'changed_fields_sw', pg_catalog.array_to_string(v_sw, ', '),
          'changed_fields_en', pg_catalog.array_to_string(v_en, ', '),
          'source_table', 'profiles'
        )
      );
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS zune_notify_profile_field_changes ON public.profiles;
CREATE TRIGGER zune_notify_profile_field_changes
AFTER UPDATE OF full_name, phone_number, date_of_birth, gender, residential_address, avatar_path
ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION private.zune_notify_profile_field_changes();

CREATE OR REPLACE FUNCTION private.zune_notify_driver_profile_field_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_sw text[];
  v_en text[];
BEGIN
  v_sw := pg_catalog.array_remove(ARRAY[
    CASE WHEN OLD.full_name IS DISTINCT FROM NEW.full_name THEN 'jina' END,
    CASE WHEN OLD.phone_number IS DISTINCT FROM NEW.phone_number THEN 'namba ya simu' END,
    CASE WHEN OLD.date_of_birth IS DISTINCT FROM NEW.date_of_birth THEN 'tarehe ya kuzaliwa' END,
    CASE WHEN OLD.gender IS DISTINCT FROM NEW.gender THEN 'jinsia' END,
    CASE WHEN OLD.national_id IS DISTINCT FROM NEW.national_id OR OLD.national_id_photo_path IS DISTINCT FROM NEW.national_id_photo_path THEN 'taarifa za kitambulisho' END,
    CASE WHEN OLD.vehicle_type IS DISTINCT FROM NEW.vehicle_type OR OLD.vehicle_ownership IS DISTINCT FROM NEW.vehicle_ownership THEN 'aina au umiliki wa chombo' END,
    CASE WHEN OLD.vehicle_registration IS DISTINCT FROM NEW.vehicle_registration OR OLD.license_number IS DISTINCT FROM NEW.license_number OR OLD.license_photo_path IS DISTINCT FROM NEW.license_photo_path THEN 'taarifa za leseni au usajili' END,
    CASE WHEN OLD.profile_photo_path IS DISTINCT FROM NEW.profile_photo_path THEN 'picha ya wasifu' END,
    CASE WHEN OLD.vehicle_photo_path IS DISTINCT FROM NEW.vehicle_photo_path THEN 'picha ya chombo' END,
    CASE WHEN OLD.region IS DISTINCT FROM NEW.region OR OLD.district IS DISTINCT FROM NEW.district OR OLD.residential_area IS DISTINCT FROM NEW.residential_area THEN 'eneo la makazi' END,
    CASE WHEN OLD.emergency_phone IS DISTINCT FROM NEW.emergency_phone OR OLD.emergency_relation IS DISTINCT FROM NEW.emergency_relation THEN 'mawasiliano ya dharura' END
  ], NULL);
  v_en := pg_catalog.array_remove(ARRAY[
    CASE WHEN OLD.full_name IS DISTINCT FROM NEW.full_name THEN 'name' END,
    CASE WHEN OLD.phone_number IS DISTINCT FROM NEW.phone_number THEN 'phone number' END,
    CASE WHEN OLD.date_of_birth IS DISTINCT FROM NEW.date_of_birth THEN 'date of birth' END,
    CASE WHEN OLD.gender IS DISTINCT FROM NEW.gender THEN 'gender' END,
    CASE WHEN OLD.national_id IS DISTINCT FROM NEW.national_id OR OLD.national_id_photo_path IS DISTINCT FROM NEW.national_id_photo_path THEN 'identity details' END,
    CASE WHEN OLD.vehicle_type IS DISTINCT FROM NEW.vehicle_type OR OLD.vehicle_ownership IS DISTINCT FROM NEW.vehicle_ownership THEN 'vehicle type or ownership' END,
    CASE WHEN OLD.vehicle_registration IS DISTINCT FROM NEW.vehicle_registration OR OLD.license_number IS DISTINCT FROM NEW.license_number OR OLD.license_photo_path IS DISTINCT FROM NEW.license_photo_path THEN 'licence or registration details' END,
    CASE WHEN OLD.profile_photo_path IS DISTINCT FROM NEW.profile_photo_path THEN 'profile photo' END,
    CASE WHEN OLD.vehicle_photo_path IS DISTINCT FROM NEW.vehicle_photo_path THEN 'vehicle photo' END,
    CASE WHEN OLD.region IS DISTINCT FROM NEW.region OR OLD.district IS DISTINCT FROM NEW.district OR OLD.residential_area IS DISTINCT FROM NEW.residential_area THEN 'residential area' END,
    CASE WHEN OLD.emergency_phone IS DISTINCT FROM NEW.emergency_phone OR OLD.emergency_relation IS DISTINCT FROM NEW.emergency_relation THEN 'emergency contact details' END
  ], NULL);

  IF pg_catalog.cardinality(v_sw) > 0 THEN
    INSERT INTO public.notifications
      (user_id, type, title_sw, title_en, body_sw, body_en, data)
    VALUES
      (
        NEW.user_id,
        'account_profile_changed',
        'Mabadiliko ya wasifu wa ZUNE Driver',
        'ZUNE Driver profile information changed',
        'Baadhi ya taarifa za wasifu wako wa Driver zimebadilishwa.',
        'Some information in your Driver profile was changed.',
        pg_catalog.jsonb_build_object(
          'changed_fields_sw', pg_catalog.array_to_string(v_sw, ', '),
          'changed_fields_en', pg_catalog.array_to_string(v_en, ', '),
          'source_table', 'delivery_driver_profiles'
        )
      );
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS zune_notify_driver_profile_field_changes ON public.delivery_driver_profiles;
CREATE TRIGGER zune_notify_driver_profile_field_changes
AFTER UPDATE OF full_name, phone_number, date_of_birth, gender, national_id,
  national_id_photo_path, vehicle_type, vehicle_ownership, vehicle_registration,
  license_number, license_photo_path, profile_photo_path, vehicle_photo_path,
  region, district, residential_area, emergency_phone, emergency_relation
ON public.delivery_driver_profiles
FOR EACH ROW
EXECUTE FUNCTION private.zune_notify_driver_profile_field_changes();

CREATE OR REPLACE FUNCTION private.zune_notify_store_profile_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_sw text[];
  v_en text[];
BEGIN
  v_sw := pg_catalog.array_remove(ARRAY[
    CASE WHEN OLD.store_name IS DISTINCT FROM NEW.store_name THEN 'jina la duka' END,
    CASE WHEN OLD.description IS DISTINCT FROM NEW.description THEN 'maelezo ya duka' END,
    CASE WHEN OLD.category IS DISTINCT FROM NEW.category THEN 'kategoria ya duka' END,
    CASE WHEN OLD.phone IS DISTINCT FROM NEW.phone THEN 'namba ya simu ya duka' END,
    CASE WHEN OLD.email IS DISTINCT FROM NEW.email THEN 'barua pepe ya duka' END,
    CASE WHEN OLD.region IS DISTINCT FROM NEW.region OR OLD.district IS DISTINCT FROM NEW.district OR OLD.address IS DISTINCT FROM NEW.address THEN 'eneo au anwani ya duka' END,
    CASE WHEN OLD.logo_url IS DISTINCT FROM NEW.logo_url THEN 'nembo ya duka' END,
    CASE WHEN OLD.website IS DISTINCT FROM NEW.website THEN 'tovuti ya duka' END,
    CASE WHEN OLD.storefront_template IS DISTINCT FROM NEW.storefront_template THEN 'muundo wa duka' END,
    CASE WHEN OLD.cover_image_url IS DISTINCT FROM NEW.cover_image_url THEN 'picha ya jalada la duka' END,
    CASE WHEN OLD.theme_config IS DISTINCT FROM NEW.theme_config THEN 'mwonekano wa duka' END
  ], NULL);
  v_en := pg_catalog.array_remove(ARRAY[
    CASE WHEN OLD.store_name IS DISTINCT FROM NEW.store_name THEN 'store name' END,
    CASE WHEN OLD.description IS DISTINCT FROM NEW.description THEN 'store description' END,
    CASE WHEN OLD.category IS DISTINCT FROM NEW.category THEN 'store category' END,
    CASE WHEN OLD.phone IS DISTINCT FROM NEW.phone THEN 'store phone number' END,
    CASE WHEN OLD.email IS DISTINCT FROM NEW.email THEN 'store email' END,
    CASE WHEN OLD.region IS DISTINCT FROM NEW.region OR OLD.district IS DISTINCT FROM NEW.district OR OLD.address IS DISTINCT FROM NEW.address THEN 'store location or address' END,
    CASE WHEN OLD.logo_url IS DISTINCT FROM NEW.logo_url THEN 'store logo' END,
    CASE WHEN OLD.website IS DISTINCT FROM NEW.website THEN 'store website' END,
    CASE WHEN OLD.storefront_template IS DISTINCT FROM NEW.storefront_template THEN 'storefront layout' END,
    CASE WHEN OLD.cover_image_url IS DISTINCT FROM NEW.cover_image_url THEN 'store cover image' END,
    CASE WHEN OLD.theme_config IS DISTINCT FROM NEW.theme_config THEN 'store appearance' END
  ], NULL);

  IF NEW.owner_id IS NOT NULL AND pg_catalog.cardinality(v_sw) > 0 THEN
    INSERT INTO public.notifications
      (user_id, type, title_sw, title_en, body_sw, body_en, data)
    VALUES
      (
        NEW.owner_id,
        'seller_store_profile_changed',
        'Mabadiliko ya taarifa za duka',
        'ZUNE store information changed',
        'Baadhi ya taarifa za duka lako zimebadilishwa.',
        'Some information in your ZUNE store profile was changed.',
        pg_catalog.jsonb_build_object(
          'changed_fields_sw', pg_catalog.array_to_string(v_sw, ', '),
          'changed_fields_en', pg_catalog.array_to_string(v_en, ', '),
          'source_table', 'stores'
        )
      );
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS zune_notify_store_profile_changes ON public.stores;
CREATE TRIGGER zune_notify_store_profile_changes
AFTER UPDATE OF store_name, description, category, phone, email, region, district,
  address, logo_url, website, storefront_template, cover_image_url, theme_config
ON public.stores
FOR EACH ROW
EXECUTE FUNCTION private.zune_notify_store_profile_changes();

CREATE OR REPLACE FUNCTION private.zune_notify_auth_password_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF OLD.encrypted_password IS DISTINCT FROM NEW.encrypted_password THEN
    INSERT INTO public.notifications
      (user_id, type, title_sw, title_en, body_sw, body_en, data)
    VALUES
      (
        NEW.id,
        'account_password_changed',
        'Nenosiri la akaunti limebadilishwa',
        'Your account password was changed',
        'Nenosiri la akaunti yako ya ZUNE limebadilishwa. Ikiwa hukufanya mabadiliko haya, linda akaunti yako mara moja.',
        'Your ZUNE account password was changed. If you did not make this change, secure your account immediately.',
        pg_catalog.jsonb_build_object('source_table', 'auth.users')
      );
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS zune_notify_auth_password_change ON auth.users;
CREATE TRIGGER zune_notify_auth_password_change
AFTER UPDATE OF encrypted_password
ON auth.users
FOR EACH ROW
EXECUTE FUNCTION private.zune_notify_auth_password_change();

COMMIT;
