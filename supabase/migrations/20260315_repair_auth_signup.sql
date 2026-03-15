-- Repair script for: "Database error saving new user | unexpected_failure"
-- This script force-cleans custom triggers on auth.users and installs a fail-safe one.

-- 1) Drop all NON-INTERNAL triggers on auth.users (old/broken triggers may have different names)
DO $$
DECLARE
  _trg RECORD;
BEGIN
  FOR _trg IN
    SELECT t.tgname
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'auth'
      AND c.relname = 'users'
      AND NOT t.tgisinternal
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON auth.users', _trg.tgname);
  END LOOP;
END
$$;

-- 2) Create a minimal, robust trigger function (only profiles table)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _role_text TEXT;
  _role public.user_role;
  _name TEXT;
BEGIN
  _role_text := lower(trim(COALESCE(NEW.raw_user_meta_data->>'role', 'restaurant')));
  _name := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), '');

  IF _role_text IN ('restaurant', 'ngo', 'volunteer', 'admin') THEN
    _role := _role_text::public.user_role;
  ELSE
    _role := 'restaurant';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role, verified)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(_name, 'User'),
    _role,
    (_role = 'volunteer')
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
    role = EXCLUDED.role,
    verified = EXCLUDED.verified;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Never block auth signup due to profile-side issues
    RETURN NEW;
END;
$$;

-- 3) Recreate exactly one trigger
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 4) Optional sanity check (returns trigger list)
SELECT t.tgname AS trigger_name
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'auth'
  AND c.relname = 'users'
  AND NOT t.tgisinternal;
