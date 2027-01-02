-- Career Desk — Migration: Ensure Dhaka University & Multi-Notice Circulars Save Separately
-- Safe & idempotent: run in Supabase SQL Editor without affecting existing records.

-- 1. Allow multiple distinct circulars discovered on the same official notice URL
--    (e.g. Dhaka University notice boards / multi-notice PDFs) while preserving
--    strict uniqueness per (canonical_url_hash, dedup_fingerprint).
DROP INDEX IF EXISTS public.idx_job_circulars_unique_canonical_url;

CREATE UNIQUE INDEX IF NOT EXISTS idx_job_circulars_unique_canonical_url
  ON public.job_circulars (canonical_url_hash, dedup_fingerprint)
  WHERE canonical_url_hash <> '' AND duplicate_of_id IS NULL;

-- 2. Add helpful index for filtering & sorting active/expired circulars by closest deadline
CREATE INDEX IF NOT EXISTS idx_job_circulars_visible_deadline
  ON public.job_circulars (verification_status, application_deadline ASC NULLS LAST)
  WHERE duplicate_of_id IS NULL;

-- 3. Strengthen University of Dhaka (du.ac.bd) source discovery config
UPDATE public.job_sources
SET
  feed_url = 'https://www.du.ac.bd/body/notice',
  adapter_key = 'university_notice',
  config = jsonb_build_object(
    'official_domains', jsonb_build_array('du.ac.bd', 'jobs.du.ac.bd', 'ac.bd'),
    'split_multi_notices', true,
    'link_hints', jsonb_build_array(
      'নিয়োগ', 'নিয়োগ', 'বিজ্ঞপ্তি', 'প্রভাষক', 'অধ্যাপক', 'সহকারী অধ্যাপক',
      'recruitment', 'lecturer', 'professor', 'assistant professor', 'vacancy', 'circular', 'job'
    )
  )
WHERE lower(btrim(base_url)) IN ('https://www.du.ac.bd', 'https://du.ac.bd', 'https://jobs.du.ac.bd');
