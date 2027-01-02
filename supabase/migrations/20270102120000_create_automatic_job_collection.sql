-- Career Desk — Supabase Migration: Automatic Job Circular Collection System
-- Apply this script in Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Safe and idempotent: preserves existing tables (including job_applications) and user data.

-- ============================================================================
-- 0. Job Collection Admin Registry & Helper Functions
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.job_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'super_admin')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

REVOKE ALL ON TABLE public.job_admins FROM anon;
REVOKE ALL ON TABLE public.job_admins FROM public;
GRANT SELECT ON TABLE public.job_admins TO authenticated;

ALTER TABLE public.job_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_admins FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can check own job admin status" ON public.job_admins;
CREATE POLICY "Users can check own job admin status"
  ON public.job_admins
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.is_job_admin()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  has_job_admin boolean := false;
  has_exam_admin boolean := false;
BEGIN
  IF uid IS NULL THEN
    RETURN false;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.job_admins WHERE user_id = uid
  ) INTO has_job_admin;

  IF has_job_admin THEN
    RETURN true;
  END IF;

  IF to_regclass('public.exam_admins') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.exam_admins WHERE user_id = $1)'
      INTO has_exam_admin
      USING uid;
    IF has_exam_admin THEN
      RETURN true;
    END IF;
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.is_job_admin() FROM anon;
REVOKE ALL ON FUNCTION public.is_job_admin() FROM public;
GRANT EXECUTE ON FUNCTION public.is_job_admin() TO authenticated;

-- One-time atomic bootstrap: allows the first authenticated user to claim admin
-- ONLY when neither job_admins nor exam_admins has any rows yet.
CREATE OR REPLACE FUNCTION public.claim_initial_job_admin()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  existing_count integer := 0;
  exam_count integer := 0;
BEGIN
  IF uid IS NULL THEN
    RETURN false;
  END IF;

  SELECT count(*) INTO existing_count FROM public.job_admins;
  IF to_regclass('public.exam_admins') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.exam_admins' INTO exam_count;
  END IF;

  IF existing_count > 0 OR exam_count > 0 THEN
    RETURN public.is_job_admin();
  END IF;

  INSERT INTO public.job_admins (user_id, role)
  VALUES (uid, 'super_admin')
  ON CONFLICT (user_id) DO NOTHING;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_initial_job_admin() FROM anon;
REVOKE ALL ON FUNCTION public.claim_initial_job_admin() FROM public;
GRANT EXECUTE ON FUNCTION public.claim_initial_job_admin() TO authenticated;

-- ============================================================================
-- 1. job_sources: Configurable Govt & Private Job Circular Sources
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.job_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  name_bn text NOT NULL DEFAULT '',
  sector text NOT NULL DEFAULT 'government'
    CHECK (sector IN ('government', 'private')),
  source_group text NOT NULL DEFAULT 'ministry_directorate'
    CHECK (source_group IN (
      'teletalk_alljobs',
      'bpsc',
      'national_portal',
      'ministry_directorate',
      'govt_bank',
      'govt_university',
      'govt_health_edu',
      'bdjobs',
      'private_bank',
      'private_university',
      'ngo',
      'company_career'
    )),
  category_hint text NOT NULL DEFAULT 'other'
    CHECK (category_hint IN (
      'government',
      'bank',
      'private',
      'teacher',
      'university',
      'ngo',
      'defense',
      'other'
    )),
  base_url text NOT NULL CHECK (base_url ~* '^https?://'),
  feed_url text NOT NULL DEFAULT '',
  source_type text NOT NULL DEFAULT 'public_html'
    CHECK (source_type IN ('api', 'rss', 'sitemap', 'public_html')),
  priority_tier text NOT NULL DEFAULT 'govt'
    CHECK (priority_tier IN ('priority_govt', 'govt', 'private')),
  scan_interval_minutes integer NOT NULL DEFAULT 60
    CHECK (scan_interval_minutes >= 5 AND scan_interval_minutes <= 10080),
  adapter_key text NOT NULL DEFAULT 'generic_public',
  respect_robots_txt boolean NOT NULL DEFAULT true,
  is_official_source boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  last_scan_at timestamptz,
  next_scan_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  last_status text NOT NULL DEFAULT 'idle'
    CHECK (last_status IN ('idle', 'running', 'success', 'partial', 'blocked', 'failed')),
  last_error text NOT NULL DEFAULT '',
  consecutive_failures integer NOT NULL DEFAULT 0 CHECK (consecutive_failures >= 0),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_job_sources_unique_base_url
  ON public.job_sources (lower(btrim(base_url)));

CREATE INDEX IF NOT EXISTS idx_job_sources_due_scan
  ON public.job_sources (is_active, next_scan_at ASC);

-- ============================================================================
-- 2. job_source_scan_logs: Per-source Scan Execution & Error History
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.job_source_scan_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES public.job_sources(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  finished_at timestamptz,
  status text NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'success', 'partial', 'blocked', 'failed')),
  trigger_type text NOT NULL DEFAULT 'scheduled'
    CHECK (trigger_type IN ('scheduled', 'manual', 'edge_cron')),
  items_found integer NOT NULL DEFAULT 0 CHECK (items_found >= 0),
  new_circulars integer NOT NULL DEFAULT 0 CHECK (new_circulars >= 0),
  duplicates_found integer NOT NULL DEFAULT 0 CHECK (duplicates_found >= 0),
  revised_found integer NOT NULL DEFAULT 0 CHECK (revised_found >= 0),
  http_status integer,
  robots_allowed boolean NOT NULL DEFAULT true,
  error_message text NOT NULL DEFAULT '',
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_job_source_scan_logs_source_started
  ON public.job_source_scan_logs (source_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_job_source_scan_logs_status_started
  ON public.job_source_scan_logs (status, started_at DESC);

-- ============================================================================
-- 3. job_circulars: Extracted, Verified & Published Job Circulars (18 Fields)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.job_circulars (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  primary_source_id uuid REFERENCES public.job_sources(id) ON DELETE SET NULL,
  source_type text NOT NULL DEFAULT 'automatic'
    CHECK (source_type IN ('automatic', 'manual')),
  sector text NOT NULL DEFAULT 'government'
    CHECK (sector IN ('government', 'private')),
  category text NOT NULL DEFAULT 'other'
    CHECK (category IN (
      'government',
      'bank',
      'private',
      'teacher',
      'university',
      'ngo',
      'defense',
      'other'
    )),

  -- 18 core structured extraction fields
  organization_name text NOT NULL CHECK (char_length(btrim(organization_name)) > 0),
  post_title text NOT NULL CHECK (char_length(btrim(post_title)) > 0),
  vacancy_count text NOT NULL DEFAULT 'উল্লেখ নেই',
  job_type text NOT NULL DEFAULT 'উল্লেখ নেই',
  educational_qualification text NOT NULL DEFAULT 'উল্লেখ নেই',
  experience_requirement text NOT NULL DEFAULT 'উল্লেখ নেই',
  age_limit text NOT NULL DEFAULT 'উল্লেখ নেই',
  gender_requirement text NOT NULL DEFAULT 'উল্লেখ নেই',
  salary_grade text NOT NULL DEFAULT 'উল্লেখ নেই',
  application_start_date date,
  application_start_text text NOT NULL DEFAULT 'উল্লেখ নেই',
  application_deadline date,
  application_deadline_text text NOT NULL DEFAULT 'উল্লেখ নেই',
  application_fee text NOT NULL DEFAULT 'উল্লেখ নেই',
  application_process text NOT NULL DEFAULT 'উল্লেখ নেই',
  organization_address text NOT NULL DEFAULT 'উল্লেখ নেই',
  circular_file_url text NOT NULL DEFAULT '',
  circular_file_storage_path text NOT NULL DEFAULT '',
  circular_file_type text NOT NULL DEFAULT 'html'
    CHECK (circular_file_type IN ('pdf', 'image', 'html')),
  official_circular_url text NOT NULL DEFAULT '',
  official_application_url text NOT NULL DEFAULT '',
  published_date date,
  published_date_text text NOT NULL DEFAULT 'উল্লেখ নেই',

  -- Classification, filtering & verification fields
  circular_number text NOT NULL DEFAULT '',
  organization_logo_url text NOT NULL DEFAULT '',
  division text NOT NULL DEFAULT '',
  district text NOT NULL DEFAULT '',
  education_level text NOT NULL DEFAULT '',
  salary_min integer,
  salary_max integer,
  exam_date date,
  exam_date_text text NOT NULL DEFAULT '',
  summary text NOT NULL DEFAULT '',

  -- Deduplication & AI verification state
  dedup_fingerprint text NOT NULL DEFAULT '',
  canonical_url_hash text NOT NULL DEFAULT '',
  content_hash text NOT NULL DEFAULT '',
  confidence_score integer NOT NULL DEFAULT 0
    CHECK (confidence_score >= 0 AND confidence_score <= 100),
  verification_status text NOT NULL DEFAULT 'needs_review'
    CHECK (verification_status IN ('verified', 'needs_review', 'rejected', 'published', 'expired')),
  verification_notes jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_official_verified boolean NOT NULL DEFAULT false,
  is_revised boolean NOT NULL DEFAULT false,
  duplicate_of_id uuid REFERENCES public.job_circulars(id) ON DELETE SET NULL,

  collected_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  published_at timestamptz,
  expiry_checked_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_job_circulars_status_deadline
  ON public.job_circulars (verification_status, application_deadline ASC NULLS LAST, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_job_circulars_category_status
  ON public.job_circulars (category, verification_status, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_job_circulars_dedup_fingerprint
  ON public.job_circulars (dedup_fingerprint)
  WHERE dedup_fingerprint <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_job_circulars_unique_canonical_url
  ON public.job_circulars (canonical_url_hash)
  WHERE canonical_url_hash <> '' AND duplicate_of_id IS NULL;

-- ============================================================================
-- 4. job_circular_sources: Multi-source References When Duplicates Are Found
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.job_circular_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circular_id uuid NOT NULL REFERENCES public.job_circulars(id) ON DELETE CASCADE,
  source_id uuid REFERENCES public.job_sources(id) ON DELETE SET NULL,
  source_name text NOT NULL,
  reference_url text NOT NULL,
  file_url text NOT NULL DEFAULT '',
  content_hash text NOT NULL DEFAULT '',
  is_primary boolean NOT NULL DEFAULT false,
  detected_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_job_circular_sources_unique_ref
  ON public.job_circular_sources (circular_id, reference_url);

CREATE INDEX IF NOT EXISTS idx_job_circular_sources_ref_url
  ON public.job_circular_sources (reference_url);

-- ============================================================================
-- 5. job_circular_extraction_logs: AI & OCR Extraction Audit Trail
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.job_circular_extraction_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circular_id uuid REFERENCES public.job_circulars(id) ON DELETE SET NULL,
  source_id uuid REFERENCES public.job_sources(id) ON DELETE SET NULL,
  source_url text NOT NULL DEFAULT '',
  extraction_method text NOT NULL DEFAULT 'html_ai'
    CHECK (extraction_method IN ('html_ai', 'pdf_text_ai', 'pdf_ocr_ai', 'image_ocr_ai', 'rss_ai')),
  ai_model text NOT NULL DEFAULT '',
  pages_processed integer NOT NULL DEFAULT 1 CHECK (pages_processed >= 0),
  confidence_score integer NOT NULL DEFAULT 0 CHECK (confidence_score >= 0 AND confidence_score <= 100),
  verification_status text NOT NULL DEFAULT 'needs_review',
  raw_excerpt text NOT NULL DEFAULT '',
  verification_checks jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_message text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_job_circular_extraction_logs_created
  ON public.job_circular_extraction_logs (created_at DESC);

-- ============================================================================
-- 6. job_circular_update_history: Revisions, Deadline Extensions & Exam Dates
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.job_circular_update_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circular_id uuid NOT NULL REFERENCES public.job_circulars(id) ON DELETE CASCADE,
  change_type text NOT NULL DEFAULT 'revised_circular'
    CHECK (change_type IN (
      'revised_circular',
      'deadline_extended',
      'exam_date_updated',
      'admin_edited',
      'status_changed'
    )),
  change_summary text NOT NULL DEFAULT '',
  previous_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  new_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_url text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_job_circular_update_history_circular
  ON public.job_circular_update_history (circular_id, created_at DESC);

-- ============================================================================
-- 7. job_notifications & Preferences
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.job_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  circular_id uuid REFERENCES public.job_circulars(id) ON DELETE CASCADE,
  notification_type text NOT NULL
    CHECK (notification_type IN (
      'new_government',
      'new_bank',
      'new_private',
      'deadline_soon',
      'revised_circular',
      'exam_date'
    )),
  title text NOT NULL,
  message text NOT NULL DEFAULT '',
  target_url text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_job_notifications_created
  ON public.job_notifications (created_at DESC);

CREATE TABLE IF NOT EXISTS public.job_notification_reads (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  notification_id uuid NOT NULL REFERENCES public.job_notifications(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (user_id, notification_id)
);

CREATE TABLE IF NOT EXISTS public.job_notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  new_government boolean NOT NULL DEFAULT true,
  new_bank boolean NOT NULL DEFAULT true,
  new_private boolean NOT NULL DEFAULT true,
  deadline_soon boolean NOT NULL DEFAULT true,
  revised_circular boolean NOT NULL DEFAULT true,
  exam_date boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- 8. Automatic updated_at Triggers & Expiry Management Function
-- ============================================================================
CREATE OR REPLACE FUNCTION public.touch_job_collection_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_job_sources_updated_at ON public.job_sources;
CREATE TRIGGER trg_job_sources_updated_at
  BEFORE UPDATE ON public.job_sources
  FOR EACH ROW EXECUTE FUNCTION public.touch_job_collection_updated_at();

DROP TRIGGER IF EXISTS trg_job_circulars_updated_at ON public.job_circulars;
CREATE TRIGGER trg_job_circulars_updated_at
  BEFORE UPDATE ON public.job_circulars
  FOR EACH ROW EXECUTE FUNCTION public.touch_job_collection_updated_at();

DROP TRIGGER IF EXISTS trg_job_notif_prefs_updated_at ON public.job_notification_preferences;
CREATE TRIGGER trg_job_notif_prefs_updated_at
  BEFORE UPDATE ON public.job_notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.touch_job_collection_updated_at();

-- Automatically marks expired circulars once application_deadline has passed
CREATE OR REPLACE FUNCTION public.expire_past_deadline_job_circulars()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  affected_count integer := 0;
BEGIN
  WITH to_expire AS (
    SELECT id, verification_status, application_deadline
    FROM public.job_circulars
    WHERE verification_status IN ('published', 'verified')
      AND application_deadline IS NOT NULL
      AND application_deadline < (timezone('Asia/Dhaka', now()))::date
    FOR UPDATE
  ),
  expired_rows AS (
    UPDATE public.job_circulars c
    SET verification_status = 'expired',
        expiry_checked_at = timezone('utc', now())
    FROM to_expire t
    WHERE c.id = t.id
    RETURNING t.id, t.verification_status AS prev_status, t.application_deadline
  )
  INSERT INTO public.job_circular_update_history (
    circular_id,
    change_type,
    change_summary,
    previous_snapshot,
    new_snapshot
  )
  SELECT
    id,
    'status_changed',
    'আবেদনের শেষ তারিখ অতিক্রান্ত হওয়ায় স্বয়ংক্রিয়ভাবে মেয়াদোত্তীর্ণ চিহ্নিত করা হয়েছে।',
    jsonb_build_object('verification_status', prev_status, 'application_deadline', application_deadline),
    jsonb_build_object('verification_status', 'expired', 'application_deadline', application_deadline)
  FROM expired_rows;

  GET DIAGNOSTICS affected_count = ROW_COUNT;
  RETURN affected_count;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_past_deadline_job_circulars() FROM anon;
REVOKE ALL ON FUNCTION public.expire_past_deadline_job_circulars() FROM public;
GRANT EXECUTE ON FUNCTION public.expire_past_deadline_job_circulars() TO authenticated;

-- ============================================================================
-- 9. Strict Least-Privilege Table Grants & RLS Policies
-- ============================================================================
REVOKE ALL ON TABLE public.job_sources FROM anon, public;
REVOKE ALL ON TABLE public.job_source_scan_logs FROM anon, public;
REVOKE ALL ON TABLE public.job_circulars FROM anon, public;
REVOKE ALL ON TABLE public.job_circular_sources FROM anon, public;
REVOKE ALL ON TABLE public.job_circular_extraction_logs FROM anon, public;
REVOKE ALL ON TABLE public.job_circular_update_history FROM anon, public;
REVOKE ALL ON TABLE public.job_notifications FROM anon, public;
REVOKE ALL ON TABLE public.job_notification_reads FROM anon, public;
REVOKE ALL ON TABLE public.job_notification_preferences FROM anon, public;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.job_sources TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.job_source_scan_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.job_circulars TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.job_circular_sources TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.job_circular_extraction_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.job_circular_update_history TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.job_notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.job_notification_reads TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.job_notification_preferences TO authenticated;

ALTER TABLE public.job_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_sources FORCE ROW LEVEL SECURITY;
ALTER TABLE public.job_source_scan_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_source_scan_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.job_circulars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_circulars FORCE ROW LEVEL SECURITY;
ALTER TABLE public.job_circular_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_circular_sources FORCE ROW LEVEL SECURITY;
ALTER TABLE public.job_circular_extraction_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_circular_extraction_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.job_circular_update_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_circular_update_history FORCE ROW LEVEL SECURITY;
ALTER TABLE public.job_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_notifications FORCE ROW LEVEL SECURITY;
ALTER TABLE public.job_notification_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_notification_reads FORCE ROW LEVEL SECURITY;
ALTER TABLE public.job_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_notification_preferences FORCE ROW LEVEL SECURITY;

-- job_sources: Admin only
DROP POLICY IF EXISTS "Admins manage job sources" ON public.job_sources;
CREATE POLICY "Admins manage job sources"
  ON public.job_sources FOR ALL TO authenticated
  USING (public.is_job_admin())
  WITH CHECK (public.is_job_admin());

-- job_source_scan_logs: Admin only
DROP POLICY IF EXISTS "Admins manage scan logs" ON public.job_source_scan_logs;
CREATE POLICY "Admins manage scan logs"
  ON public.job_source_scan_logs FOR ALL TO authenticated
  USING (public.is_job_admin())
  WITH CHECK (public.is_job_admin());

-- job_circulars: Authenticated users read Published/Expired public circulars; Admins manage all
DROP POLICY IF EXISTS "Users read published or expired job circulars" ON public.job_circulars;
CREATE POLICY "Users read published or expired job circulars"
  ON public.job_circulars FOR SELECT TO authenticated
  USING (
    verification_status IN ('published', 'expired')
    OR public.is_job_admin()
  );

DROP POLICY IF EXISTS "Admins insert job circulars" ON public.job_circulars;
CREATE POLICY "Admins insert job circulars"
  ON public.job_circulars FOR INSERT TO authenticated
  WITH CHECK (public.is_job_admin());

DROP POLICY IF EXISTS "Admins update job circulars" ON public.job_circulars;
CREATE POLICY "Admins update job circulars"
  ON public.job_circulars FOR UPDATE TO authenticated
  USING (public.is_job_admin())
  WITH CHECK (public.is_job_admin());

DROP POLICY IF EXISTS "Admins delete job circulars" ON public.job_circulars;
CREATE POLICY "Admins delete job circulars"
  ON public.job_circulars FOR DELETE TO authenticated
  USING (public.is_job_admin());

-- job_circular_sources: readable for published/expired circulars; writable by Admins
DROP POLICY IF EXISTS "Users read source references for visible circulars" ON public.job_circular_sources;
CREATE POLICY "Users read source references for visible circulars"
  ON public.job_circular_sources FOR SELECT TO authenticated
  USING (
    public.is_job_admin()
    OR EXISTS (
      SELECT 1 FROM public.job_circulars c
      WHERE c.id = circular_id AND c.verification_status IN ('published', 'expired')
    )
  );

DROP POLICY IF EXISTS "Admins manage job circular sources" ON public.job_circular_sources;
CREATE POLICY "Admins manage job circular sources"
  ON public.job_circular_sources FOR ALL TO authenticated
  USING (public.is_job_admin())
  WITH CHECK (public.is_job_admin());

-- job_circular_extraction_logs: Admin only
DROP POLICY IF EXISTS "Admins manage extraction logs" ON public.job_circular_extraction_logs;
CREATE POLICY "Admins manage extraction logs"
  ON public.job_circular_extraction_logs FOR ALL TO authenticated
  USING (public.is_job_admin())
  WITH CHECK (public.is_job_admin());

-- job_circular_update_history: readable for visible circulars; writable by Admins
DROP POLICY IF EXISTS "Users read update history for visible circulars" ON public.job_circular_update_history;
CREATE POLICY "Users read update history for visible circulars"
  ON public.job_circular_update_history FOR SELECT TO authenticated
  USING (
    public.is_job_admin()
    OR EXISTS (
      SELECT 1 FROM public.job_circulars c
      WHERE c.id = circular_id AND c.verification_status IN ('published', 'expired')
    )
  );

DROP POLICY IF EXISTS "Admins manage update history" ON public.job_circular_update_history;
CREATE POLICY "Admins manage update history"
  ON public.job_circular_update_history FOR ALL TO authenticated
  USING (public.is_job_admin())
  WITH CHECK (public.is_job_admin());

-- job_notifications: global (user_id IS NULL) or user's own notifications
DROP POLICY IF EXISTS "Users view relevant job notifications" ON public.job_notifications;
CREATE POLICY "Users view relevant job notifications"
  ON public.job_notifications FOR SELECT TO authenticated
  USING (user_id IS NULL OR user_id = (SELECT auth.uid()) OR public.is_job_admin());

DROP POLICY IF EXISTS "Admins manage job notifications" ON public.job_notifications;
CREATE POLICY "Admins manage job notifications"
  ON public.job_notifications FOR ALL TO authenticated
  USING (public.is_job_admin())
  WITH CHECK (public.is_job_admin());

-- job_notification_reads: strictly own rows
DROP POLICY IF EXISTS "Users manage own notification reads" ON public.job_notification_reads;
CREATE POLICY "Users manage own notification reads"
  ON public.job_notification_reads FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- job_notification_preferences: strictly own row
DROP POLICY IF EXISTS "Users manage own notification preferences" ON public.job_notification_preferences;
CREATE POLICY "Users manage own notification preferences"
  ON public.job_notification_preferences FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- ============================================================================
-- 10. Storage Bucket for Verified Official Circular PDFs & Images
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'job-circulars',
  'job-circulars',
  true,
  15728640,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Authenticated users read job circular files" ON storage.objects;
CREATE POLICY "Authenticated users read job circular files"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'job-circulars');

DROP POLICY IF EXISTS "Admins upload job circular files" ON storage.objects;
CREATE POLICY "Admins upload job circular files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'job-circulars' AND public.is_job_admin());

DROP POLICY IF EXISTS "Admins update job circular files" ON storage.objects;
CREATE POLICY "Admins update job circular files"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'job-circulars' AND public.is_job_admin());

DROP POLICY IF EXISTS "Admins delete job circular files" ON storage.objects;
CREATE POLICY "Admins delete job circular files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'job-circulars' AND public.is_job_admin());

-- ============================================================================
-- 11. Seed Initial Government & Private Official Sources (Idempotent)
-- ============================================================================
INSERT INTO public.job_sources (
  name, name_bn, sector, source_group, category_hint,
  base_url, feed_url, source_type, priority_tier,
  scan_interval_minutes, adapter_key, respect_robots_txt,
  is_official_source, is_active, config
)
VALUES
  (
    'Teletalk Alljobs',
    'টেলিটক অলজবস (Teletalk Alljobs)',
    'government', 'teletalk_alljobs', 'government',
    'https://alljobs.teletalk.com.bd',
    'https://alljobs.teletalk.com.bd/bn/',
    'public_html', 'priority_govt', 30, 'teletalk_alljobs', true, true, true,
    '{"official_domains":["teletalk.com.bd","alljobs.teletalk.com.bd"],"link_hints":["circular","job","apply","pdf"]}'::jsonb
  ),
  (
    'Bangladesh Public Service Commission (BPSC)',
    'বাংলাদেশ সরকারি কর্ম কমিশন (BPSC)',
    'government', 'bpsc', 'government',
    'https://bpsc.gov.bd',
    'https://bpsc.gov.bd/site/view/notices',
    'public_html', 'priority_govt', 30, 'national_portal_notice', true, true, true,
    '{"official_domains":["bpsc.gov.bd"],"link_hints":["bcs","circular","recruitment","notice","pdf"]}'::jsonb
  ),
  (
    'Bangladesh National Portal',
    'বাংলাদেশ সরকারি জাতীয় পোর্টাল',
    'government', 'national_portal', 'government',
    'https://bangladesh.gov.bd',
    'https://bangladesh.gov.bd/site/view/notices',
    'public_html', 'priority_govt', 30, 'national_portal_notice', true, true, true,
    '{"official_domains":["bangladesh.gov.bd","gov.bd"],"link_hints":["নিয়োগ","বিজ্ঞপ্তি","notice","circular"]}'::jsonb
  ),
  (
    'Ministry of Public Administration (MOPA)',
    'মন্ত্রণালয় ও অধিদপ্তরের নিয়োগ (MOPA)',
    'government', 'ministry_directorate', 'government',
    'https://mopa.gov.bd',
    'https://mopa.gov.bd/site/view/notices',
    'public_html', 'govt', 60, 'national_portal_notice', true, true, true,
    '{"official_domains":["mopa.gov.bd","gov.bd"],"link_hints":["নিয়োগ","বিজ্ঞপ্তি","recruitment","circular"]}'::jsonb
  ),
  (
    'Bangladesh Bank e-Recruitment',
    'বাংলাদেশ ব্যাংক ও সরকারি ব্যাংক নিয়োগ',
    'government', 'govt_bank', 'bank',
    'https://erecruitment.bb.org.bd',
    'https://erecruitment.bb.org.bd/onlineapp/joblist.php',
    'public_html', 'govt', 60, 'bangladesh_bank_erecruit', true, true, true,
    '{"official_domains":["bb.org.bd","erecruitment.bb.org.bd"],"link_hints":["job","circular","bank","pdf"]}'::jsonb
  ),
  (
    'University of Dhaka Jobs',
    'সরকারি বিশ্ববিদ্যালয় নিয়োগ (ঢাকা বিশ্ববিদ্যালয়)',
    'government', 'govt_university', 'university',
    'https://www.du.ac.bd',
    'https://www.du.ac.bd/body/notice',
    'public_html', 'govt', 60, 'university_notice', true, true, true,
    '{"official_domains":["du.ac.bd","ac.bd"],"link_hints":["নিয়োগ","recruitment","lecturer","professor","vacancy"]}'::jsonb
  ),
  (
    'DGHS & DSHE Recruitment Notices',
    'সরকারি হাসপাতাল ও শিক্ষা প্রতিষ্ঠান (DGHS)',
    'government', 'govt_health_edu', 'teacher',
    'https://dghs.gov.bd',
    'https://dghs.gov.bd/site/view/notices',
    'public_html', 'govt', 60, 'national_portal_notice', true, true, true,
    '{"official_domains":["dghs.gov.bd","dshe.gov.bd","gov.bd"],"link_hints":["নিয়োগ","বিজ্ঞপ্তি","hospital","teacher","circular"]}'::jsonb
  ),
  (
    'Bdjobs Public Listings',
    'বিডিজবস (Bdjobs)',
    'private', 'bdjobs', 'private',
    'https://www.bdjobs.com',
    'https://jobs.bdjobs.com/jobsearch.asp',
    'public_html', 'private', 120, 'bdjobs_public', true, false, true,
    '{"official_domains":["bdjobs.com","jobs.bdjobs.com"],"link_hints":["jobdetails","circular"]}'::jsonb
  ),
  (
    'BRAC Bank Career Portal',
    'বেসরকারি ব্যাংক ক্যারিয়ার পেজ (BRAC Bank)',
    'private', 'private_bank', 'bank',
    'https://www.bracbank.com',
    'https://www.bracbank.com/en/career',
    'public_html', 'private', 120, 'generic_career', true, true, true,
    '{"official_domains":["bracbank.com"],"link_hints":["career","job","vacancy","officer"]}'::jsonb
  ),
  (
    'BRAC University Careers',
    'বেসরকারি বিশ্ববিদ্যালয় ক্যারিয়ার (BRACU)',
    'private', 'private_university', 'university',
    'https://www.bracu.ac.bd',
    'https://www.bracu.ac.bd/about/get-involved',
    'public_html', 'private', 120, 'university_notice', true, true, true,
    '{"official_domains":["bracu.ac.bd"],"link_hints":["career","faculty","staff","job"]}'::jsonb
  ),
  (
    'BRAC NGO Careers',
    'এনজিও ও উন্নয়ন সংস্থা ক্যারিয়ার (BRAC)',
    'private', 'ngo', 'ngo',
    'https://careers.brac.net',
    'https://careers.brac.net/',
    'public_html', 'private', 120, 'ngo_career', true, true, true,
    '{"official_domains":["brac.net","careers.brac.net"],"link_hints":["job","circular","apply","vacancy"]}'::jsonb
  ),
  (
    'Corporate Official Career Template',
    'বেসরকারি কোম্পানির অফিশিয়াল ক্যারিয়ার পেজ',
    'private', 'company_career', 'private',
    'https://www.grameenphone.com',
    'https://www.grameenphone.com/about/career',
    'public_html', 'private', 120, 'generic_career', true, true, false,
    '{"official_domains":["grameenphone.com"],"link_hints":["career","job","vacancy","apply"]}'::jsonb
  )
ON CONFLICT (lower(btrim(base_url))) DO NOTHING;

-- ============================================================================
-- 12. Optional Supabase pg_cron + pg_net Schedules (Safe Guard)
-- ============================================================================
-- Enable pg_cron & pg_net in Supabase Dashboard -> Database -> Extensions,
-- and set project_url / edge_secret in Vault before scheduling live HTTP invocations.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    -- Expire past-deadline circulars every 30 minutes directly inside Postgres
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'career_desk_expire_job_circulars') THEN
      PERFORM cron.schedule(
        'career_desk_expire_job_circulars',
        '*/30 * * * *',
        'SELECT public.expire_past_deadline_job_circulars();'
      );
    END IF;
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- Safely ignore if pg_cron permissions are unavailable during initial SQL Editor run
  NULL;
END
$$;

-- Example pg_cron + pg_net Edge Function trigger (run manually once Vault secrets are configured):
-- SELECT cron.schedule(
--   'career_desk_collect_due_jobs',
--   '*/30 * * * *',
--   $$
--   SELECT net.http_post(
--     url := 'https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/job-collector-cron',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-cron-secret', '<YOUR_JOB_COLLECTOR_CRON_SECRET>'
--     ),
--     body := '{"mode":"due_sources"}'::jsonb
--   );
--   $$
-- );
