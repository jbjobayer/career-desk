-- Career Desk — Supabase Migration: My Notes Topic-wise File Attachments + Private Storage Bucket + RLS
-- Apply this script in Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Safe and idempotent: will not drop or overwrite existing tables or user data.

-- 1. Create public.note_attachments metadata table scoped per authenticated user
CREATE TABLE IF NOT EXISTS public.note_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  note_id text NOT NULL CHECK (char_length(btrim(note_id)) > 0),
  topic_id text NOT NULL DEFAULT 'general' CHECK (char_length(btrim(topic_id)) > 0),
  topic_label text NOT NULL DEFAULT 'সাধারণ',
  file_name text NOT NULL CHECK (char_length(btrim(file_name)) > 0),
  storage_path text NOT NULL UNIQUE
    CHECK (char_length(btrim(storage_path)) > 0)
    CHECK (storage_path LIKE user_id::text || '/%'),
  file_type text NOT NULL
    CHECK (file_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  file_size bigint NOT NULL
    CHECK (file_size > 0 AND file_size <= 15728640),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.note_attachments IS 'Per-user topic-wise PDF and image attachment metadata for Career Desk My Notes.';

-- 2. Helpful indexes for fast lookups per user / note / topic
CREATE INDEX IF NOT EXISTS idx_note_attachments_user_note_topic
  ON public.note_attachments (user_id, note_id, topic_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_note_attachments_user_created
  ON public.note_attachments (user_id, created_at DESC);

-- 3. Keep updated_at current automatically on UPDATE
CREATE OR REPLACE FUNCTION public.handle_note_attachments_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_note_attachments_updated_at ON public.note_attachments;
CREATE TRIGGER trg_note_attachments_updated_at
  BEFORE UPDATE ON public.note_attachments
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_note_attachments_updated_at();

-- 4. Least-privilege table grants
REVOKE ALL ON TABLE public.note_attachments FROM anon;
REVOKE ALL ON TABLE public.note_attachments FROM public;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.note_attachments TO authenticated;

-- 5. Enable & force Row Level Security (RLS) on metadata table
ALTER TABLE public.note_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.note_attachments FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own note attachments" ON public.note_attachments;
CREATE POLICY "Users can view own note attachments"
  ON public.note_attachments
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own note attachments" ON public.note_attachments;
CREATE POLICY "Users can insert own note attachments"
  ON public.note_attachments
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own note attachments" ON public.note_attachments;
CREATE POLICY "Users can update own note attachments"
  ON public.note_attachments
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own note attachments" ON public.note_attachments;
CREATE POLICY "Users can delete own note attachments"
  ON public.note_attachments
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 6. Create/update private Supabase Storage bucket (15 MB limit, PDF & images only)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'note-attachments',
  'note-attachments',
  false,
  15728640,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 7. Strict Storage RLS policies (users can access ONLY their own <uid>/... folder)
DROP POLICY IF EXISTS "Users can read own note attachment files" ON storage.objects;
CREATE POLICY "Users can read own note attachment files"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'note-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "Users can upload own note attachment files" ON storage.objects;
CREATE POLICY "Users can upload own note attachment files"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'note-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "Users can update own note attachment files" ON storage.objects;
CREATE POLICY "Users can update own note attachment files"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'note-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'note-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "Users can delete own note attachment files" ON storage.objects;
CREATE POLICY "Users can delete own note attachment files"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'note-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
