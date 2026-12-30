-- Career Desk — Supabase Migration: user_profiles + Row Level Security (RLS)
-- Apply this script in Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Safe and idempotent: can be re-run without destroying existing user data.

-- 1. Create public.user_profiles table linked to auth.users
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  date_of_birth date,
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  education jsonb NOT NULL DEFAULT '[]'::jsonb,
  address text NOT NULL DEFAULT '',
  career_targets text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT user_profiles_education_is_array CHECK (jsonb_typeof(education) = 'array')
);

COMMENT ON TABLE public.user_profiles IS 'Private career profile records owned 1:1 by authenticated Supabase users.';

-- 2. Keep updated_at automatically synchronized on every row update
CREATE OR REPLACE FUNCTION public.handle_user_profiles_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_profiles_updated_at ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_user_profiles_updated_at();

-- 3. Auto-create a profile row whenever a new user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    COALESCE(NEW.email, '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_profile ON auth.users;
CREATE TRIGGER on_auth_user_created_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user_profile();

-- 4. Lock down table privileges (least-privilege)
REVOKE ALL ON TABLE public.user_profiles FROM anon;
REVOKE ALL ON TABLE public.user_profiles FROM public;
GRANT SELECT, INSERT, UPDATE ON TABLE public.user_profiles TO authenticated;

-- 5. Enable Row Level Security (RLS)
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles FORCE ROW LEVEL SECURITY;

-- 6. Policies: each authenticated user may only read, insert, and update their OWN row
DROP POLICY IF EXISTS "Users can view own profile" ON public.user_profiles;
CREATE POLICY "Users can view own profile"
  ON public.user_profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.user_profiles;
CREATE POLICY "Users can insert own profile"
  ON public.user_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.user_profiles;
CREATE POLICY "Users can update own profile"
  ON public.user_profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- ---------------------------------------------------------------------------
-- Optional: Backfill rows for any auth.users created before this migration
-- ---------------------------------------------------------------------------
-- INSERT INTO public.user_profiles (id, full_name, email)
-- SELECT id, COALESCE(raw_user_meta_data ->> 'full_name', ''), COALESCE(email, '')
-- FROM auth.users
-- ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Optional RLS Verification Queries (run as authenticated user in SQL Editor)
-- ---------------------------------------------------------------------------
-- Confirm RLS is enabled:
-- SELECT relname, relrowsecurity, relforcerowsecurity
-- FROM pg_class
-- WHERE relname = 'user_profiles';
--
-- Confirm policies exist:
-- SELECT policyname, cmd, roles, qual, with_check
-- FROM pg_policies
-- WHERE schemaname = 'public' AND tablename = 'user_profiles';
