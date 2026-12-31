-- Career Desk — Supabase Migration: Enhance Study Planner (end_time, weekly_target_minutes, subject_targets)
-- Apply this script in Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Safe and idempotent: preserves all existing tables and user data (user_profiles, job_applications, study_tasks, study_settings, note_attachments).

-- 1. Ensure base tables exist (no-op if 20261231120000_create_study_planner.sql was already run)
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
  end_time text NOT NULL DEFAULT '',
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

CREATE TABLE IF NOT EXISTS public.study_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  daily_target_minutes integer NOT NULL DEFAULT 180
    CHECK (daily_target_minutes >= 15 AND daily_target_minutes <= 1440),
  weekly_target_minutes integer NOT NULL DEFAULT 1260
    CHECK (weekly_target_minutes >= 15 AND weekly_target_minutes <= 10080),
  subject_targets jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(subject_targets) = 'object'),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- 2. Add new columns safely if upgrading from the earlier Study Planner migration
ALTER TABLE public.study_tasks
  ADD COLUMN IF NOT EXISTS end_time text NOT NULL DEFAULT '';

ALTER TABLE public.study_settings
  ADD COLUMN IF NOT EXISTS weekly_target_minutes integer NOT NULL DEFAULT 1260;

ALTER TABLE public.study_settings
  ADD COLUMN IF NOT EXISTS subject_targets jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 3. Add checks safely only if absent
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'study_settings_weekly_target_minutes_check'
  ) THEN
    ALTER TABLE public.study_settings
      ADD CONSTRAINT study_settings_weekly_target_minutes_check
      CHECK (weekly_target_minutes >= 15 AND weekly_target_minutes <= 10080);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'study_settings_subject_targets_object_check'
  ) THEN
    ALTER TABLE public.study_settings
      ADD CONSTRAINT study_settings_subject_targets_object_check
      CHECK (jsonb_typeof(subject_targets) = 'object');
  END IF;
END $$;

-- 4. Indexes (idempotent)
CREATE INDEX IF NOT EXISTS idx_study_tasks_user_due_date
  ON public.study_tasks (user_id, due_date ASC, start_time ASC);

CREATE INDEX IF NOT EXISTS idx_study_tasks_user_status
  ON public.study_tasks (user_id, status);

CREATE INDEX IF NOT EXISTS idx_study_tasks_user_subject
  ON public.study_tasks (user_id, subject);

-- 5. Sync triggers (idempotent)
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

-- 6. Least-privilege grants
REVOKE ALL ON TABLE public.study_tasks FROM anon;
REVOKE ALL ON TABLE public.study_tasks FROM public;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.study_tasks TO authenticated;

REVOKE ALL ON TABLE public.study_settings FROM anon;
REVOKE ALL ON TABLE public.study_settings FROM public;
GRANT SELECT, INSERT, UPDATE ON TABLE public.study_settings TO authenticated;

-- 7. Enable & force Row Level Security (RLS)
ALTER TABLE public.study_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_tasks FORCE ROW LEVEL SECURITY;

ALTER TABLE public.study_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_settings FORCE ROW LEVEL SECURITY;

-- 8. Strict RLS policies for study_tasks
DROP POLICY IF EXISTS "Users can view own study tasks" ON public.study_tasks;
CREATE POLICY "Users can view own study tasks"
  ON public.study_tasks FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own study tasks" ON public.study_tasks;
CREATE POLICY "Users can insert own study tasks"
  ON public.study_tasks FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own study tasks" ON public.study_tasks;
CREATE POLICY "Users can update own study tasks"
  ON public.study_tasks FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own study tasks" ON public.study_tasks;
CREATE POLICY "Users can delete own study tasks"
  ON public.study_tasks FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 9. Strict RLS policies for study_settings
DROP POLICY IF EXISTS "Users can view own study settings" ON public.study_settings;
CREATE POLICY "Users can view own study settings"
  ON public.study_settings FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own study settings" ON public.study_settings;
CREATE POLICY "Users can insert own study settings"
  ON public.study_settings FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own study settings" ON public.study_settings;
CREATE POLICY "Users can update own study settings"
  ON public.study_settings FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
