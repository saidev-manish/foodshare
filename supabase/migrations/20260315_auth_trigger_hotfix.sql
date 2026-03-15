-- Hotfix: prevent signup failures from trigger exceptions while preserving role-based profile creation
-- Run this once in Supabase SQL editor.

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

  IF _role = 'restaurant' THEN
    BEGIN
      INSERT INTO public.restaurant_profiles (profile_id, business_name)
      VALUES (NEW.id, COALESCE(_name, 'My Restaurant'));
    EXCEPTION WHEN unique_violation THEN
      NULL;
    WHEN undefined_table THEN
      NULL;
    WHEN OTHERS THEN
      NULL;
    END;
  ELSIF _role = 'ngo' THEN
    BEGIN
      INSERT INTO public.ngo_profiles (profile_id, organization_name)
      VALUES (NEW.id, COALESCE(_name, 'My Organization'));
    EXCEPTION WHEN unique_violation THEN
      NULL;
    WHEN undefined_table THEN
      NULL;
    WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
