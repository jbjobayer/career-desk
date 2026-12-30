-- Career Desk — Supabase Migration: Study Planner (study_tasks + study_settings) + RLS
-- Apply this script in Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Safe and idempotent: will not overwrite or drop existing tables (user_profiles, job_applications) or user data.

-- 1. Create public.study_tasks table scoped per authenticated user
CREATE TABLE IF NOT EXISTS public.study_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) > 0),
  subject text NOT NULL DEFAULT 'সাধারণ',
  topic text NOT NULL DEFAULT '',
  routine_type text NOT NULL DEFAULT 'daily'
    CHECK (routine_type IN ('daily', 'weekly')),
  due_date date NOT NULL,
  start_time text NOT NULL DEFAULT '',
  duration_minutes integer NOT NULL DEFAULT 45
    CHECK (duration_minutes >= 5 AND duration_minutes <= 720),
  priority text NOT NULL DEFAULT 'medium'
    CHECK (priority IN ('high', 'medium', 'low')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'completed', 'missed')),
  completed boolean NOT NULL DEFAULT false,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.study_tasks IS 'Per-user daily and weekly study planner tasks and progress for Career Desk.';

-- 2. Helpful indexes for date/subject/status queries per user
CREATE INDEX IF NOT EXISTS idx_study_tasks_user_due_date
  ON public.study_tasks (user_id, due_date ASC, start_time ASC);

CREATE INDEX IF NOT EXISTS idx_study_tasks_user_status
  ON public.study_tasks (user_id, status);

CREATE INDEX IF NOT EXISTS idx_study_tasks_user_subject
  ON public.study_tasks (user_id, subject);

-- 3. Keep updated_at and completed flag synchronized on study_tasks
CREATE OR REPLACE FUNCTION public.handle_study_tasks_before_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.completed := (NEW.status = 'completed');
  IF TG_OP = 'UPDATE' THEN
    NEW.updated_at := timezone('utc', now());
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_study_tasks_before_write ON public.study_tasks;
CREATE TRIGGER trg_study_tasks_before_write
  BEFORE INSERT OR UPDATE ON public.study_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_study_tasks_before_write();

-- 4. Create public.study_settings table for per-user daily study target
CREATE TABLE IF NOT EXISTS public.study_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  daily_target_minutes integer NOT NULL DEFAULT 180
    CHECK (daily_target_minutes >= 15 AND daily_target_minutes <= 1440),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.study_settings IS 'Per-user daily study target settings for Career Desk Study Planner.';

CREATE OR REPLACE FUNCTION public.handle_study_settings_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_study_settings_updated_at ON public.study_settings;
CREATE TRIGGER trg_study_settings_updated_at
  BEFORE UPDATE ON public.study_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_study_settings_updated_at();

-- 5. Least-privilege grants
REVOKE ALL ON TABLE public.study_tasks FROM anon;
REVOKE ALL ON TABLE public.study_tasks FROM public;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.study_tasks TO authenticated;

REVOKE ALL ON TABLE public.study_settings FROM anon;
REVOKE ALL ON TABLE public.study_settings FROM public;
GRANT SELECT, INSERT, UPDATE ON TABLE public.study_settings TO authenticated;

-- 6. Enable & force Row Level Security (RLS)
ALTER TABLE public.study_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_tasks FORCE ROW LEVEL SECURITY;

ALTER TABLE public.study_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_settings FORCE ROW LEVEL SECURITY;

-- 7. Strict RLS policies for study_tasks
DROP POLICY IF EXISTS "Users can view own study tasks" ON public.study_tasks;
CREATE POLICY "Users can view own study tasks"
  ON public.study_tasks
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own study tasks" ON public.study_tasks;
CREATE POLICY "Users can insert own study tasks"
  ON public.study_tasks
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own study tasks" ON public.study_tasks;
CREATE POLICY "Users can update own study tasks"
  ON public.study_tasks
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own study tasks" ON public.study_tasks;
CREATE POLICY "Users can delete own study tasks"
  ON public.study_tasks
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 8. Strict RLS policies for study_settings
DROP POLICY IF EXISTS "Users can view own study settings" ON public.study_settings;
CREATE POLICY "Users can view own study settings"
  ON public.study_settings
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own study settings" ON public.study_settings;
CREATE POLICY "Users can insert own study settings"
  ON public.study_settings
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own study settings" ON public.study_settings;
CREATE POLICY "Users can update own study settings"
  ON public.study_settings
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
