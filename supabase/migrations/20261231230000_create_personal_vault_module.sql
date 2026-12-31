-- Career Desk — Supabase Migration: আমার প্রয়োজনীয় তথ্য (My Important Info / Personal Vault)
-- Apply this script in Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Safe and idempotent: creates dedicated user-scoped tables & private Storage bucket without affecting My Notes or Exam Bank.

-- 1. User-scoped Folders / Categories (বিভাগসমূহ)
CREATE TABLE IF NOT EXISTS public.vault_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_vault_folders_user_name
  ON public.vault_folders (user_id, lower(btrim(name)));

-- 2. User-scoped Topics under each Folder (উপ-বিষয়/টপিক)
CREATE TABLE IF NOT EXISTS public.vault_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  folder_id uuid NOT NULL REFERENCES public.vault_folders(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_vault_topics_user_folder_name
  ON public.vault_topics (user_id, folder_id, lower(btrim(name)));

CREATE INDEX IF NOT EXISTS idx_vault_topics_user_folder
  ON public.vault_topics (user_id, folder_id, name ASC);

-- 3. User-scoped Important Info Items (Text, Image, PDF)
CREATE TABLE IF NOT EXISTS public.vault_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  folder_id uuid REFERENCES public.vault_folders(id) ON DELETE SET NULL,
  topic_id uuid REFERENCES public.vault_topics(id) ON DELETE SET NULL,
  item_type text NOT NULL DEFAULT 'text' CHECK (item_type IN ('text', 'image', 'pdf')),
  title text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT '',
  content text NOT NULL DEFAULT '',
  content_html text NOT NULL DEFAULT '',
  is_favorite boolean NOT NULL DEFAULT false,
  expiry_date text,
  topics jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_vault_items_user_updated
  ON public.vault_items (user_id, is_favorite DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_vault_items_user_folder_topic
  ON public.vault_items (user_id, folder_id, topic_id);

-- 4. Attachment Metadata Table for PDFs & Images stored in Private Storage Bucket
CREATE TABLE IF NOT EXISTS public.vault_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_id text NOT NULL CHECK (char_length(btrim(item_id)) > 0),
  folder_id uuid REFERENCES public.vault_folders(id) ON DELETE SET NULL,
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
  page_count integer CHECK (page_count IS NULL OR page_count > 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_vault_attachments_user_item
  ON public.vault_attachments (user_id, item_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_vault_attachments_user_folder_topic
  ON public.vault_attachments (user_id, folder_id, topic_id, created_at DESC);

-- 5. Automatic updated_at triggers
CREATE OR REPLACE FUNCTION public.handle_vault_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_vault_folders_updated_at ON public.vault_folders;
CREATE TRIGGER trg_vault_folders_updated_at
  BEFORE UPDATE ON public.vault_folders
  FOR EACH ROW EXECUTE FUNCTION public.handle_vault_updated_at();

DROP TRIGGER IF EXISTS trg_vault_topics_updated_at ON public.vault_topics;
CREATE TRIGGER trg_vault_topics_updated_at
  BEFORE UPDATE ON public.vault_topics
  FOR EACH ROW EXECUTE FUNCTION public.handle_vault_updated_at();

DROP TRIGGER IF EXISTS trg_vault_items_updated_at ON public.vault_items;
CREATE TRIGGER trg_vault_items_updated_at
  BEFORE UPDATE ON public.vault_items
  FOR EACH ROW EXECUTE FUNCTION public.handle_vault_updated_at();

DROP TRIGGER IF EXISTS trg_vault_attachments_updated_at ON public.vault_attachments;
CREATE TRIGGER trg_vault_attachments_updated_at
  BEFORE UPDATE ON public.vault_attachments
  FOR EACH ROW EXECUTE FUNCTION public.handle_vault_updated_at();

-- 6. Least-privilege grants
REVOKE ALL ON TABLE
  public.vault_folders,
  public.vault_topics,
  public.vault_items,
  public.vault_attachments
FROM anon;
REVOKE ALL ON TABLE
  public.vault_folders,
  public.vault_topics,
  public.vault_items,
  public.vault_attachments
FROM public;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.vault_folders,
  public.vault_topics,
  public.vault_items,
  public.vault_attachments
TO authenticated;

-- 7. Strict Row Level Security (RLS) scoped strictly per authenticated user
ALTER TABLE public.vault_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vault_folders FORCE ROW LEVEL SECURITY;

ALTER TABLE public.vault_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vault_topics FORCE ROW LEVEL SECURITY;

ALTER TABLE public.vault_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vault_items FORCE ROW LEVEL SECURITY;

ALTER TABLE public.vault_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vault_attachments FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own vault folders" ON public.vault_folders;
CREATE POLICY "Users manage own vault folders"
  ON public.vault_folders FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users manage own vault topics" ON public.vault_topics;
CREATE POLICY "Users manage own vault topics"
  ON public.vault_topics FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users manage own vault items" ON public.vault_items;
CREATE POLICY "Users manage own vault items"
  ON public.vault_items FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users manage own vault attachments" ON public.vault_attachments;
CREATE POLICY "Users manage own vault attachments"
  ON public.vault_attachments FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 8. Private Supabase Storage bucket (15 MB limit, PDF & images only)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'vault-attachments',
  'vault-attachments',
  false,
  15728640,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 9. Strict Storage RLS policies (access ONLY own <uid>/... folder)
DROP POLICY IF EXISTS "Users read own vault attachment files" ON storage.objects;
CREATE POLICY "Users read own vault attachment files"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'vault-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "Users upload own vault attachment files" ON storage.objects;
CREATE POLICY "Users upload own vault attachment files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'vault-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "Users update own vault attachment files" ON storage.objects;
CREATE POLICY "Users update own vault attachment files"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'vault-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'vault-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "Users delete own vault attachment files" ON storage.objects;
CREATE POLICY "Users delete own vault attachment files"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'vault-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
