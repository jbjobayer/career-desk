-- Career Desk — Incremental Supabase Migration: My Notes Cards, Note Types, & Attachment Page Count
-- Apply this script in Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Prerequisites:
--   1. 20261231150000_create_note_attachments.sql (note-attachments private bucket & note_attachments table)
--   2. 20261231210000_create_notes_module.sql (note_subjects, note_topics, notes tables & RLS)
-- Safe and idempotent: updates existing tables without duplicating Exam Bank's subjects/topics tables or creating extra buckets.

-- 1. Add note_type ('text' | 'image' | 'pdf') to public.notes
ALTER TABLE public.notes
  ADD COLUMN IF NOT EXISTS note_type text NOT NULL DEFAULT 'text';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'notes_note_type_check'
      AND conrelid = 'public.notes'::regclass
  ) THEN
    ALTER TABLE public.notes
      ADD CONSTRAINT notes_note_type_check
      CHECK (note_type IN ('text', 'image', 'pdf'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_notes_user_type_updated
  ON public.notes (user_id, note_type, updated_at DESC);

-- 2. Add subject_id & page_count to public.note_attachments
ALTER TABLE public.note_attachments
  ADD COLUMN IF NOT EXISTS subject_id uuid REFERENCES public.note_subjects(id) ON DELETE SET NULL;

ALTER TABLE public.note_attachments
  ADD COLUMN IF NOT EXISTS page_count integer;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'note_attachments_page_count_check'
      AND conrelid = 'public.note_attachments'::regclass
  ) THEN
    ALTER TABLE public.note_attachments
      ADD CONSTRAINT note_attachments_page_count_check
      CHECK (page_count IS NULL OR page_count > 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_note_attachments_user_subject_topic
  ON public.note_attachments (user_id, subject_id, topic_id, created_at DESC);

-- 3. Backfill subject_id / topic metadata on existing note_attachments where note_id matches a UUID in public.notes
UPDATE public.note_attachments AS na
SET
  subject_id = COALESCE(na.subject_id, n.subject_id)
FROM public.notes AS n
WHERE na.note_id = n.id::text
  AND na.user_id = n.user_id
  AND na.subject_id IS NULL
  AND n.subject_id IS NOT NULL;
