-- Career Desk — Supabase Migration: job_applications + Row Level Security (RLS)
-- Apply this script in Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Safe and idempotent: will not overwrite or drop existing tables or user data.

-- 1. Create public.job_applications table scoped per authenticated user
CREATE TABLE IF NOT EXISTS public.job_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (char_length(btrim(role)) > 0),
  company text NOT NULL CHECK (char_length(btrim(company)) > 0),
  job_category text NOT NULL DEFAULT 'government'
    CHECK (job_category IN ('bcs', 'government', 'bank', 'ntrca', 'primary', 'operator', 'other')),
  grade text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  work_type text NOT NULL DEFAULT 'onsite'
    CHECK (work_type IN ('remote', 'hybrid', 'onsite')),
  status text NOT NULL DEFAULT 'not_applied'
    CHECK (status IN (
      'not_applied',
      'in_progress',
      'applied',
      'waiting_exam',
      'exam_attended',
      'selected',
      'rejected'
    )),
  applied_date date,
  deadline date,
  salary_range text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.job_applications IS 'Per-user job circulars, application tracking statuses, and deadlines for Career Desk.';

-- 2. Helpful indexes for deadline sorting and status filtering per user
CREATE INDEX IF NOT EXISTS idx_job_applications_user_deadline
  ON public.job_applications (user_id, deadline ASC NULLS LAST, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_job_applications_user_status
  ON public.job_applications (user_id, status);

-- 3. Keep updated_at automatically synchronized on every row update
CREATE OR REPLACE FUNCTION public.handle_job_applications_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_job_applications_updated_at ON public.job_applications;
CREATE TRIGGER trg_job_applications_updated_at
  BEFORE UPDATE ON public.job_applications
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_job_applications_updated_at();

-- 4. Lock down table privileges (least-privilege)
REVOKE ALL ON TABLE public.job_applications FROM anon;
REVOKE ALL ON TABLE public.job_applications FROM public;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.job_applications TO authenticated;

-- 5. Enable Row Level Security (RLS)
ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_applications FORCE ROW LEVEL SECURITY;

-- 6. Strict RLS policies: each authenticated user can only access their OWN job rows
DROP POLICY IF EXISTS "Users can view own job applications" ON public.job_applications;
CREATE POLICY "Users can view own job applications"
  ON public.job_applications
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own job applications" ON public.job_applications;
CREATE POLICY "Users can insert own job applications"
  ON public.job_applications
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own job applications" ON public.job_applications;
CREATE POLICY "Users can update own job applications"
  ON public.job_applications
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own job applications" ON public.job_applications;
CREATE POLICY "Users can delete own job applications"
  ON public.job_applications
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Optional RLS Verification Queries (run in Supabase SQL Editor)
-- ---------------------------------------------------------------------------
-- SELECT relname, relrowsecurity, relforcerowsecurity
-- FROM pg_class
-- WHERE relname = 'job_applications';
--
-- SELECT policyname, cmd, roles, qual, with_check
-- FROM pg_policies
-- WHERE schemaname = 'public' AND tablename = 'job_applications';
