-- Emergency fix for "Database error saving new user | unexpected_failure"
-- If an auth.users trigger fails, Supabase blocks signup entirely.
-- Disable the trigger so auth signup succeeds, then app-side bootstrap creates profiles after first login.

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- Keep function for later debugging/re-enable; only trigger is removed.
