-- Career Desk — Supabase Migration: Private Profile Avatars Bucket + RLS + user_profiles avatar columns
-- Safe and idempotent: can be run in Supabase Dashboard -> SQL Editor without affecting existing data.

-- 1. Add optional avatar metadata columns to public.user_profiles
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS avatar_bucket text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS avatar_path text NOT NULL DEFAULT '';

-- 2. Create/update private Supabase Storage bucket for profile avatars (5 MB limit, images only)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'profile-avatars',
  'profile-avatars',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 3. Strict Storage RLS policies (users can access ONLY their own <uid>/... folder)
DROP POLICY IF EXISTS "Users can read own profile avatar files" ON storage.objects;
CREATE POLICY "Users can read own profile avatar files"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'profile-avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "Users can upload own profile avatar files" ON storage.objects;
CREATE POLICY "Users can upload own profile avatar files"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'profile-avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "Users can update own profile avatar files" ON storage.objects;
CREATE POLICY "Users can update own profile avatar files"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'profile-avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'profile-avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "Users can delete own profile avatar files" ON storage.objects;
CREATE POLICY "Users can delete own profile avatar files"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'profile-avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
