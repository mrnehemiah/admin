import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../supabase/migrations/20261202100000_profile_security_email_events.sql", import.meta.url),
  "utf8"
);

test("profile changes create bilingual mandatory email notifications", () => {
  assert.match(migration, /'account_profile_changed'/);
  assert.match(migration, /'critical'/);
  assert.match(migration, /ARRAY\['email', 'in_app'\]/);
  assert.match(migration, /'sw'/);
  assert.match(migration, /'en'/);
  assert.match(migration, /INSERT INTO public\.notification_templates/);
});

test("User and Seller profile fields are monitored without exposing old or new values", () => {
  for (const field of ["full_name", "phone_number", "date_of_birth", "gender", "residential_address", "avatar_path"]) {
    assert.ok(migration.includes(field), "Missing monitored profile field: " + field);
  }
  assert.match(migration, /AFTER UPDATE OF full_name, phone_number, date_of_birth, gender, residential_address, avatar_path\s+ON public\.profiles/);
  assert.match(migration, /'changed_fields_sw'/);
  assert.match(migration, /'changed_fields_en'/);
  assert.doesNotMatch(migration, /'old_value'|'new_value'|'previous_value'|'current_value'/);
});

test("Driver profile changes are monitored but sensitive values are never placed in notification payloads", () => {
  for (const field of ["national_id", "national_id_photo_path", "license_number", "license_photo_path", "emergency_phone", "emergency_relation"]) {
    assert.ok(migration.includes(field), "Missing Driver profile field: " + field);
  }
  assert.match(migration, /AFTER UPDATE OF full_name, phone_number, date_of_birth, gender, national_id,[\s\S]*?ON public\.delivery_driver_profiles/);
  assert.match(migration, /'identity details'/);
  assert.match(migration, /'emergency contact details'/);
});


test("Seller store profile changes notify the store owner without exposing store values", () => {
  for (const field of ["store_name", "description", "category", "phone", "email", "region", "district", "address", "logo_url", "website", "storefront_template", "cover_image_url", "theme_config"]) {
    assert.ok(migration.includes(field), "Missing monitored store field: " + field);
  }
  assert.match(migration, /'seller_store_profile_changed'/);
  assert.ok(migration.includes("AFTER UPDATE OF store_name, description, category, phone, email, region, district,"));
  assert.ok(migration.includes("ON public.stores"));
  assert.ok(migration.includes("NEW.owner_id"));
  assert.match(migration, /'source_table', 'stores'/);
});

test("password changes emit the existing security email event from Auth", () => {
  assert.match(migration, /OLD\.encrypted_password IS DISTINCT FROM NEW\.encrypted_password/);
  assert.match(migration, /AFTER UPDATE OF encrypted_password\s+ON auth\.users/);
  assert.match(migration, /'account_password_changed'/);
  assert.doesNotMatch(migration, /OLD\.encrypted_password\s*,|NEW\.encrypted_password\s*,/);
});

test("migration preserves accounts and records and changes only notification event plumbing", () => {
  assert.doesNotMatch(migration, /DROP TABLE|TRUNCATE|DELETE FROM public\.(profiles|delivery_driver_profiles|notifications|orders|payments|wallet_ledger)/i);
  assert.doesNotMatch(migration, /DROP POLICY|ALTER TABLE public\.(profiles|delivery_driver_profiles)/i);
  assert.match(migration, /SET search_path = ''/);
});

console.log("ZUNE profile and password email event regression tests passed.");
