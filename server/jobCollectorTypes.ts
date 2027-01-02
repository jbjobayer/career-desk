export type JobSector = 'government' | 'private';

export type CircularCategory =
  | 'government'
  | 'bank'
  | 'private'
  | 'teacher'
  | 'university'
  | 'ngo'
  | 'defense'
  | 'other';

export type SourceType = 'api' | 'rss' | 'sitemap' | 'public_html';
export type PriorityTier = 'priority_govt' | 'govt' | 'private';
export type VerificationStatus =
  | 'verified'
  | 'needs_review'
  | 'rejected'
  | 'published'
  | 'expired';

export interface JobSourceRow {
  id: string;
  name: string;
  name_bn: string;
  sector: JobSector;
  source_group: string;
  category_hint: CircularCategory;
  base_url: string;
  feed_url: string;
  source_type: SourceType;
  priority_tier: PriorityTier;
  scan_interval_minutes: number;
  adapter_key: string;
  respect_robots_txt: boolean;
  is_official_source: boolean;
  is_active: boolean;
  last_scan_at: string | null;
  next_scan_at: string;
  last_status: string;
  last_error: string;
  consecutive_failures: number;
  config: Record<string, unknown>;
}

export interface DiscoveredCandidate {
  url: string;
  titleHint: string;
  publishedHint?: string;
  fileTypeHint?: 'pdf' | 'image' | 'html';
  organizationLogoUrl?: string;
}

export interface VerificationNotes {
  organization_verified: boolean;
  post_vacancy_consistent: boolean;
  deadline_valid: boolean;
  pdf_webpage_mismatch: boolean;
  is_already_expired: boolean;
  duplicate_risk: boolean;
  official_domain_verified: boolean;
  issues: string[];
  checked_at: string;
}

export interface ExtractedCircularData {
  is_valid_job_circular: boolean;
  organization_name: string;
  post_title: string;
  vacancy_count: string;
  job_type: string;
  educational_qualification: string;
  experience_requirement: string;
  age_limit: string;
  gender_requirement: string;
  salary_grade: string;
  application_start_date: string | null;
  application_start_text: string;
  application_deadline: string | null;
  application_deadline_text: string;
  application_fee: string;
  application_process: string;
  organization_address: string;
  official_application_url: string;
  published_date: string | null;
  published_date_text: string;
  circular_number: string;
  category: CircularCategory;
  sector: JobSector;
  division: string;
  district: string;
  education_level: string;
  salary_min: number | null;
  salary_max: number | null;
  exam_date: string | null;
  exam_date_text: string;
  is_revision: boolean;
  department_or_unit?: string;
  summary: string;
  confidence_score: number;
  verification_notes: VerificationNotes;
}
