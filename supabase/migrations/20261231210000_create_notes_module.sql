-- Career Desk — Supabase Migration: My Notes (Subjects, Topics, Rich-Text Notes + RLS)
-- Apply this script in Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Also ensure 20261231150000_create_note_attachments.sql has been applied for the note-attachments Private Storage Bucket & metadata table.
-- Safe and idempotent: will not drop or overwrite existing tables or user data.

-- 1. User-scoped Note Subjects table
CREATE TABLE IF NOT EXISTS public.note_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_note_subjects_user_name
  ON public.note_subjects (user_id, lower(btrim(name)));

-- 2. User-scoped Note Topics table (multiple topics per Subject)
CREATE TABLE IF NOT EXISTS public.note_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.note_subjects(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_note_topics_user_subject_name
  ON public.note_topics (user_id, subject_id, lower(btrim(name)));

CREATE INDEX IF NOT EXISTS idx_note_topics_user_subject
  ON public.note_topics (user_id, subject_id, name ASC);

-- 3. User-scoped Notes table (rich text HTML + plain text, favourite flag, Subject & Topic links)
CREATE TABLE IF NOT EXISTS public.notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.note_subjects(id) ON DELETE SET NULL,
  topic_id uuid REFERENCES public.note_topics(id) ON DELETE SET NULL,
  title text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT '',
  content text NOT NULL DEFAULT '',
  content_html text NOT NULL DEFAULT '',
  is_favorite boolean NOT NULL DEFAULT false,
  pinned boolean NOT NULL DEFAULT false,
  topics jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.notes IS 'Per-user rich text notes with Subject/Topic organization, favourites, and attachment topic metadata for Career Desk.';

CREATE INDEX IF NOT EXISTS idx_notes_user_updated
  ON public.notes (user_id, is_favorite DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_notes_user_subject_topic
  ON public.notes (user_id, subject_id, topic_id);

-- 4. Automatic updated_at triggers
CREATE OR REPLACE FUNCTION public.handle_notes_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_note_subjects_updated_at ON public.note_subjects;
CREATE TRIGGER trg_note_subjects_updated_at
  BEFORE UPDATE ON public.note_subjects
  FOR EACH ROW EXECUTE FUNCTION public.handle_notes_updated_at();

DROP TRIGGER IF EXISTS trg_note_topics_updated_at ON public.note_topics;
CREATE TRIGGER trg_note_topics_updated_at
  BEFORE UPDATE ON public.note_topics
  FOR EACH ROW EXECUTE FUNCTION public.handle_notes_updated_at();

DROP TRIGGER IF EXISTS trg_notes_updated_at ON public.notes;
CREATE TRIGGER trg_notes_updated_at
  BEFORE UPDATE ON public.notes
  FOR EACH ROW EXECUTE FUNCTION public.handle_notes_updated_at();

-- 5. Least-privilege grants
REVOKE ALL ON TABLE public.note_subjects, public.note_topics, public.notes FROM anon;
REVOKE ALL ON TABLE public.note_subjects, public.note_topics, public.notes FROM public;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.note_subjects,
  public.note_topics,
  public.notes
TO authenticated;

-- 6. Strict Row Level Security (RLS) scoped strictly per authenticated user
ALTER TABLE public.note_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.note_subjects FORCE ROW LEVEL SECURITY;

ALTER TABLE public.note_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.note_topics FORCE ROW LEVEL SECURITY;

ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own note subjects" ON public.note_subjects;
CREATE POLICY "Users manage own note subjects"
  ON public.note_subjects
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users manage own note topics" ON public.note_topics;
CREATE POLICY "Users manage own note topics"
  ON public.note_topics
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users manage own notes" ON public.notes;
CREATE POLICY "Users manage own notes"
  ON public.notes
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
