-- Career Desk — Supabase Migration: Exam & Question Bank + Row Level Security (RLS)
-- Apply this script in Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Safe and idempotent: will not overwrite or drop existing tables or user data.

-- 0. Optional admin registry for managing shared (public) question bank subjects, topics & questions
CREATE TABLE IF NOT EXISTS public.exam_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

REVOKE ALL ON TABLE public.exam_admins FROM anon;
REVOKE ALL ON TABLE public.exam_admins FROM public;
GRANT SELECT ON TABLE public.exam_admins TO authenticated;

ALTER TABLE public.exam_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_admins FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can check own exam admin status" ON public.exam_admins;
CREATE POLICY "Users can check own exam admin status"
  ON public.exam_admins
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.is_exam_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.exam_admins
    WHERE user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_exam_admin() FROM anon;
REVOKE ALL ON FUNCTION public.is_exam_admin() FROM public;
GRANT EXECUTE ON FUNCTION public.is_exam_admin() TO authenticated;

-- 1. Subjects table (shared defaults + per-user custom subjects)
CREATE TABLE IF NOT EXISTS public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  description text NOT NULL DEFAULT '',
  is_shared boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_subjects_unique_owner_name
  ON public.subjects (
    COALESCE(user_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(btrim(name))
  );

-- 2. Topics table (scoped under a subject)
CREATE TABLE IF NOT EXISTS public.topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  is_shared boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_topics_unique_subject_owner_name
  ON public.topics (
    subject_id,
    COALESCE(user_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(btrim(name))
  );

CREATE INDEX IF NOT EXISTS idx_topics_subject
  ON public.topics (subject_id, sort_order ASC, name ASC);

-- 3. Questions table (options stored as 4-element jsonb string array)
CREATE TABLE IF NOT EXISTS public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE RESTRICT,
  topic_id uuid REFERENCES public.topics(id) ON DELETE SET NULL,
  question_text text NOT NULL CHECK (char_length(btrim(question_text)) > 0),
  options jsonb NOT NULL
    CHECK (jsonb_typeof(options) = 'array' AND jsonb_array_length(options) = 4),
  correct_index integer NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
  explanation text NOT NULL DEFAULT '',
  difficulty text NOT NULL DEFAULT 'medium'
    CHECK (difficulty IN ('easy', 'medium', 'hard')),
  source text NOT NULL DEFAULT '',
  exam_name text NOT NULL DEFAULT '',
  source_type text NOT NULL DEFAULT 'manual'
    CHECK (source_type IN ('manual', 'ai_text', 'ai_pdf', 'bulk_import')),
  source_page text NOT NULL DEFAULT '',
  is_shared boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'published'
    CHECK (status IN ('draft', 'published')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_questions_subject_topic
  ON public.questions (subject_id, topic_id, difficulty, status);

CREATE INDEX IF NOT EXISTS idx_questions_user_created
  ON public.questions (user_id, created_at DESC);

-- 4. Exams configuration table (per user)
CREATE TABLE IF NOT EXISTS public.exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) > 0),
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  topic_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  question_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  difficulty text NOT NULL DEFAULT 'all'
    CHECK (difficulty IN ('all', 'easy', 'medium', 'hard')),
  total_questions integer NOT NULL CHECK (total_questions >= 1 AND total_questions <= 200),
  duration_minutes integer NOT NULL CHECK (duration_minutes >= 1 AND duration_minutes <= 300),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_exams_user_created
  ON public.exams (user_id, created_at DESC);

-- 5. Exam Attempts table (strictly per user)
CREATE TABLE IF NOT EXISTS public.exam_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  exam_id uuid REFERENCES public.exams(id) ON DELETE SET NULL,
  title text NOT NULL DEFAULT 'MCQ Exam',
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  subject_name text NOT NULL DEFAULT '',
  topic_names jsonb NOT NULL DEFAULT '[]'::jsonb,
  difficulty text NOT NULL DEFAULT 'all'
    CHECK (difficulty IN ('all', 'easy', 'medium', 'hard')),
  total_questions integer NOT NULL CHECK (total_questions >= 1),
  correct_count integer NOT NULL DEFAULT 0 CHECK (correct_count >= 0),
  wrong_count integer NOT NULL DEFAULT 0 CHECK (wrong_count >= 0),
  unanswered_count integer NOT NULL DEFAULT 0 CHECK (unanswered_count >= 0),
  score numeric(7, 2) NOT NULL DEFAULT 0,
  percentage numeric(5, 2) NOT NULL DEFAULT 0 CHECK (percentage >= 0 AND percentage <= 100),
  duration_seconds integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  allowed_minutes integer NOT NULL DEFAULT 15 CHECK (allowed_minutes >= 1),
  started_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  submitted_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_exam_attempts_user_submitted
  ON public.exam_attempts (user_id, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_exam_attempts_user_subject
  ON public.exam_attempts (user_id, subject_id, submitted_at DESC);

-- 6. Exam Answers table (stores snapshot so review stays intact even if a question changes later)
CREATE TABLE IF NOT EXISTS public.exam_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attempt_id uuid NOT NULL REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  question_id uuid REFERENCES public.questions(id) ON DELETE SET NULL,
  question_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  selected_index integer CHECK (selected_index IS NULL OR (selected_index BETWEEN 0 AND 3)),
  correct_index integer NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
  is_correct boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_exam_answers_attempt
  ON public.exam_answers (attempt_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_exam_answers_user
  ON public.exam_answers (user_id);

-- 7. Automatic updated_at trigger
CREATE OR REPLACE FUNCTION public.handle_exam_bank_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_subjects_updated_at ON public.subjects;
CREATE TRIGGER trg_subjects_updated_at
  BEFORE UPDATE ON public.subjects
  FOR EACH ROW EXECUTE FUNCTION public.handle_exam_bank_updated_at();

DROP TRIGGER IF EXISTS trg_topics_updated_at ON public.topics;
CREATE TRIGGER trg_topics_updated_at
  BEFORE UPDATE ON public.topics
  FOR EACH ROW EXECUTE FUNCTION public.handle_exam_bank_updated_at();

DROP TRIGGER IF EXISTS trg_questions_updated_at ON public.questions;
CREATE TRIGGER trg_questions_updated_at
  BEFORE UPDATE ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.handle_exam_bank_updated_at();

-- 8. Least-privilege table grants
REVOKE ALL ON TABLE public.subjects, public.topics, public.questions, public.exams, public.exam_attempts, public.exam_answers FROM anon;
REVOKE ALL ON TABLE public.subjects, public.topics, public.questions, public.exams, public.exam_attempts, public.exam_answers FROM public;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.subjects,
  public.topics,
  public.questions,
  public.exams,
  public.exam_attempts,
  public.exam_answers
TO authenticated;

-- 9. Enable & enforce Row Level Security (RLS) on all tables
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects FORCE ROW LEVEL SECURITY;

ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topics FORCE ROW LEVEL SECURITY;

ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams FORCE ROW LEVEL SECURITY;

ALTER TABLE public.exam_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_attempts FORCE ROW LEVEL SECURITY;

ALTER TABLE public.exam_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_answers FORCE ROW LEVEL SECURITY;

-- Policies: subjects
DROP POLICY IF EXISTS "Read shared or own subjects" ON public.subjects;
CREATE POLICY "Read shared or own subjects"
  ON public.subjects FOR SELECT TO authenticated
  USING (is_shared = true OR (SELECT auth.uid()) = user_id OR public.is_exam_admin());

DROP POLICY IF EXISTS "Insert own or admin shared subjects" ON public.subjects;
CREATE POLICY "Insert own or admin shared subjects"
  ON public.subjects FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (is_shared = false OR public.is_exam_admin())
  );

DROP POLICY IF EXISTS "Update own or admin subjects" ON public.subjects;
CREATE POLICY "Update own or admin subjects"
  ON public.subjects FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.is_exam_admin())
  WITH CHECK (
    ((SELECT auth.uid()) = user_id AND is_shared = false)
    OR public.is_exam_admin()
  );

DROP POLICY IF EXISTS "Delete own or admin subjects" ON public.subjects;
CREATE POLICY "Delete own or admin subjects"
  ON public.subjects FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.is_exam_admin());

-- Policies: topics
DROP POLICY IF EXISTS "Read shared or own topics" ON public.topics;
CREATE POLICY "Read shared or own topics"
  ON public.topics FOR SELECT TO authenticated
  USING (is_shared = true OR (SELECT auth.uid()) = user_id OR public.is_exam_admin());

DROP POLICY IF EXISTS "Insert own or admin shared topics" ON public.topics;
CREATE POLICY "Insert own or admin shared topics"
  ON public.topics FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (is_shared = false OR public.is_exam_admin())
  );

DROP POLICY IF EXISTS "Update own or admin topics" ON public.topics;
CREATE POLICY "Update own or admin topics"
  ON public.topics FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.is_exam_admin())
  WITH CHECK (
    ((SELECT auth.uid()) = user_id AND is_shared = false)
    OR public.is_exam_admin()
  );

DROP POLICY IF EXISTS "Delete own or admin topics" ON public.topics;
CREATE POLICY "Delete own or admin topics"
  ON public.topics FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.is_exam_admin());

-- Policies: questions
DROP POLICY IF EXISTS "Read published shared or own questions" ON public.questions;
CREATE POLICY "Read published shared or own questions"
  ON public.questions FOR SELECT TO authenticated
  USING (
    (is_shared = true AND status = 'published')
    OR (SELECT auth.uid()) = user_id
    OR public.is_exam_admin()
  );

DROP POLICY IF EXISTS "Insert own or admin shared questions" ON public.questions;
CREATE POLICY "Insert own or admin shared questions"
  ON public.questions FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (is_shared = false OR public.is_exam_admin())
  );

DROP POLICY IF EXISTS "Update own or admin questions" ON public.questions;
CREATE POLICY "Update own or admin questions"
  ON public.questions FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.is_exam_admin())
  WITH CHECK (
    ((SELECT auth.uid()) = user_id AND is_shared = false)
    OR public.is_exam_admin()
  );

DROP POLICY IF EXISTS "Delete own or admin questions" ON public.questions;
CREATE POLICY "Delete own or admin questions"
  ON public.questions FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.is_exam_admin());

-- Policies: exams (strictly private per user)
DROP POLICY IF EXISTS "Users manage own exams" ON public.exams;
CREATE POLICY "Users manage own exams"
  ON public.exams FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- Policies: exam_attempts (strictly private per user)
DROP POLICY IF EXISTS "Users manage own exam attempts" ON public.exam_attempts;
CREATE POLICY "Users manage own exam attempts"
  ON public.exam_attempts FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- Policies: exam_answers (strictly private per user)
DROP POLICY IF EXISTS "Users manage own exam answers" ON public.exam_answers;
CREATE POLICY "Users manage own exam answers"
  ON public.exam_answers FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 10. Idempotent seed data for default subjects & topics (shared, read-only for regular users)
DO $$
DECLARE
  v_bn uuid;
  v_en uuid;
  v_bd uuid;
  v_intl uuid;
  v_math uuid;
  v_sci uuid;
  v_ict uuid;
  v_isl uuid;
BEGIN
  INSERT INTO public.subjects (user_id, name, description, is_shared, sort_order)
  SELECT NULL, 'বাংলা', 'বাংলা ভাষা, ব্যাকরণ ও সাহিত্য', true, 1
  WHERE NOT EXISTS (SELECT 1 FROM public.subjects WHERE user_id IS NULL AND lower(btrim(name)) = lower('বাংলা'));

  INSERT INTO public.subjects (user_id, name, description, is_shared, sort_order)
  SELECT NULL, 'ইংরেজি', 'English Grammar, Vocabulary & Literature', true, 2
  WHERE NOT EXISTS (SELECT 1 FROM public.subjects WHERE user_id IS NULL AND lower(btrim(name)) = lower('ইংরেজি'));

  INSERT INTO public.subjects (user_id, name, description, is_shared, sort_order)
  SELECT NULL, 'বাংলাদেশ বিষয়াবলি', 'মুক্তিযুদ্ধ, সংবিধান, ইতিহাস ও ভূগোল', true, 3
  WHERE NOT EXISTS (SELECT 1 FROM public.subjects WHERE user_id IS NULL AND lower(btrim(name)) = lower('বাংলাদেশ বিষয়াবলি'));

  INSERT INTO public.subjects (user_id, name, description, is_shared, sort_order)
  SELECT NULL, 'আন্তর্জাতিক বিষয়াবলি', 'বিশ্ব রাজনীতি, সংস্থা ও সাম্প্রতিক বিষয়াবলি', true, 4
  WHERE NOT EXISTS (SELECT 1 FROM public.subjects WHERE user_id IS NULL AND lower(btrim(name)) = lower('আন্তর্জাতিক বিষয়াবলি'));

  INSERT INTO public.subjects (user_id, name, description, is_shared, sort_order)
  SELECT NULL, 'গণিত', 'পাটিগণিত, বীজগণিত, জ্যামিতি ও মানসিক দক্ষতা', true, 5
  WHERE NOT EXISTS (SELECT 1 FROM public.subjects WHERE user_id IS NULL AND lower(btrim(name)) = lower('গণিত'));

  INSERT INTO public.subjects (user_id, name, description, is_shared, sort_order)
  SELECT NULL, 'সাধারণ বিজ্ঞান', 'পদার্থ, রসায়ন, জীববিজ্ঞান ও দৈনন্দিন বিজ্ঞান', true, 6
  WHERE NOT EXISTS (SELECT 1 FROM public.subjects WHERE user_id IS NULL AND lower(btrim(name)) = lower('সাধারণ বিজ্ঞান'));

  INSERT INTO public.subjects (user_id, name, description, is_shared, sort_order)
  SELECT NULL, 'ICT', 'কম্পিউটার, নেটওয়ার্কিং ও তথ্যপ্রযুক্তি', true, 7
  WHERE NOT EXISTS (SELECT 1 FROM public.subjects WHERE user_id IS NULL AND lower(btrim(name)) = lower('ICT'));

  INSERT INTO public.subjects (user_id, name, description, is_shared, sort_order)
  SELECT NULL, 'ইসলামিক স্টাডিজ', 'ইসলামের ইতিহাস, ফিকহ ও নৈতিকতা', true, 8
  WHERE NOT EXISTS (SELECT 1 FROM public.subjects WHERE user_id IS NULL AND lower(btrim(name)) = lower('ইসলামিক স্টাডিজ'));

  SELECT id INTO v_bn FROM public.subjects WHERE user_id IS NULL AND name = 'বাংলা' LIMIT 1;
  SELECT id INTO v_en FROM public.subjects WHERE user_id IS NULL AND name = 'ইংরেজি' LIMIT 1;
  SELECT id INTO v_bd FROM public.subjects WHERE user_id IS NULL AND name = 'বাংলাদেশ বিষয়াবলি' LIMIT 1;
  SELECT id INTO v_intl FROM public.subjects WHERE user_id IS NULL AND name = 'আন্তর্জাতিক বিষয়াবলি' LIMIT 1;
  SELECT id INTO v_math FROM public.subjects WHERE user_id IS NULL AND name = 'গণিত' LIMIT 1;
  SELECT id INTO v_sci FROM public.subjects WHERE user_id IS NULL AND name = 'সাধারণ বিজ্ঞান' LIMIT 1;
  SELECT id INTO v_ict FROM public.subjects WHERE user_id IS NULL AND name = 'ICT' LIMIT 1;
  SELECT id INTO v_isl FROM public.subjects WHERE user_id IS NULL AND name = 'ইসলামিক স্টাডিজ' LIMIT 1;

  -- বাংলা topics
  INSERT INTO public.topics (user_id, subject_id, name, is_shared, sort_order)
  SELECT NULL, v_bn, t.name, true, t.ord
  FROM (VALUES ('বাংলা সাহিত্য', 1), ('ব্যাকরণ', 2), ('প্রাচীন ও মধ্যযুগ', 3), ('আধুনিক যুগ', 4)) AS t(name, ord)
  WHERE v_bn IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.topics WHERE subject_id = v_bn AND user_id IS NULL AND lower(btrim(name)) = lower(t.name));

  -- ইংরেজি topics
  INSERT INTO public.topics (user_id, subject_id, name, is_shared, sort_order)
  SELECT NULL, v_en, t.name, true, t.ord
  FROM (VALUES ('Grammar', 1), ('Vocabulary', 2), ('Literature', 3)) AS t(name, ord)
  WHERE v_en IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.topics WHERE subject_id = v_en AND user_id IS NULL AND lower(btrim(name)) = lower(t.name));

  -- বাংলাদেশ বিষয়াবলি topics
  INSERT INTO public.topics (user_id, subject_id, name, is_shared, sort_order)
  SELECT NULL, v_bd, t.name, true, t.ord
  FROM (VALUES ('মুক্তিযুদ্ধ', 1), ('সংবিধান', 2), ('ইতিহাস', 3), ('ভূগোল', 4)) AS t(name, ord)
  WHERE v_bd IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.topics WHERE subject_id = v_bd AND user_id IS NULL AND lower(btrim(name)) = lower(t.name));

  -- আন্তর্জাতিক বিষয়াবলি topics
  INSERT INTO public.topics (user_id, subject_id, name, is_shared, sort_order)
  SELECT NULL, v_intl, t.name, true, t.ord
  FROM (VALUES ('আন্তর্জাতিক সংস্থা', 1), ('বিশ্ব ভূগোল ও রাজনীতি', 2), ('সাম্প্রতিক বিশ্ব', 3)) AS t(name, ord)
  WHERE v_intl IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.topics WHERE subject_id = v_intl AND user_id IS NULL AND lower(btrim(name)) = lower(t.name));

  -- গণিত topics
  INSERT INTO public.topics (user_id, subject_id, name, is_shared, sort_order)
  SELECT NULL, v_math, t.name, true, t.ord
  FROM (VALUES ('পাটিগণিত', 1), ('বীজগণিত', 2), ('জ্যামিতি', 3)) AS t(name, ord)
  WHERE v_math IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.topics WHERE subject_id = v_math AND user_id IS NULL AND lower(btrim(name)) = lower(t.name));

  -- সাধারণ বিজ্ঞান topics
  INSERT INTO public.topics (user_id, subject_id, name, is_shared, sort_order)
  SELECT NULL, v_sci, t.name, true, t.ord
  FROM (VALUES ('পদার্থবিজ্ঞান', 1), ('রসায়ন', 2), ('জীববিজ্ঞান', 3)) AS t(name, ord)
  WHERE v_sci IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.topics WHERE subject_id = v_sci AND user_id IS NULL AND lower(btrim(name)) = lower(t.name));

  -- ICT topics
  INSERT INTO public.topics (user_id, subject_id, name, is_shared, sort_order)
  SELECT NULL, v_ict, t.name, true, t.ord
  FROM (VALUES ('কম্পিউটার মৌলিক ধারণা', 1), ('নেটওয়ার্কিং ও ইন্টারনেট', 2), ('সফটওয়্যার ও নিরাপত্তা', 3)) AS t(name, ord)
  WHERE v_ict IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.topics WHERE subject_id = v_ict AND user_id IS NULL AND lower(btrim(name)) = lower(t.name));

  -- ইসলামিক স্টাডিজ topics
  INSERT INTO public.topics (user_id, subject_id, name, is_shared, sort_order)
  SELECT NULL, v_isl, t.name, true, t.ord
  FROM (VALUES ('কুরআন ও হাদিস', 1), ('ইসলামের ইতিহাস', 2), ('আকাইদ ও ফিকহ', 3)) AS t(name, ord)
  WHERE v_isl IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.topics WHERE subject_id = v_isl AND user_id IS NULL AND lower(btrim(name)) = lower(t.name));
END $$;

-- Note: To grant a specific user admin rights over shared subjects/topics/questions, run:
-- INSERT INTO public.exam_admins (user_id) VALUES ('<USER_UUID>') ON CONFLICT DO NOTHING;
