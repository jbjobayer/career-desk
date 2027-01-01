import { requireSupabaseClient, supabase } from '../lib/supabase';
import type {
  CircularCategory,
  CircularVerificationNotes,
  CircularVerificationStatus,
  JobCircular,
  JobCircularExtractionLog,
  JobCircularSourceRef,
  JobCircularUpdateHistoryItem,
  JobNotification,
  JobNotificationPreferences,
  JobNotificationType,
  JobScanStatus,
  JobSource,
  JobSourcePriorityTier,
  JobSourceScanLog,
  JobSourceSector,
  JobSourceType,
  Language,
} from '../types/career';
import type { Database, Json } from '../types/supabase';

export interface CollectorServiceResult<T> {
  data: T | null;
  error: string | null;
  missingSchema?: boolean;
}

export interface CollectionMetrics {
  totalSources: number;
  activeSources: number;
  todayScans: number;
  todayNewCirculars: number;
  autoPublishedCount: number;
  needsReviewCount: number;
  duplicateCount: number;
  expiredCount: number;
  failedScansCount: number;
}

function isMissingSchemaError(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  if (e.code === '42P01' || e.code === 'PGRST205') return true;
  const msg = (e.message ?? '').toLowerCase();
  return (
    msg.includes('could not find the table') ||
    (msg.includes('does not exist') &&
      (msg.includes('job_circulars') || msg.includes('job_sources') || msg.includes('is_job_admin')))
  );
}

function mapCollectorError(err: unknown, language: Language): { message: string; missingSchema: boolean } {
  const missingSchema = isMissingSchemaError(err);
  if (missingSchema) {
    return {
      missingSchema: true,
      message:
        language === 'bn'
          ? 'Automatic Job Collection-এর ডাটাবেস টেবিল এখনো তৈরি করা হয়নি। অনুগ্রহ করে supabase/migrations/20270102120000_create_automatic_job_collection.sql ফাইলটি Supabase SQL Editor-এ রান করুন।'
          : 'Automatic Job Collection tables are missing. Run supabase/migrations/20270102120000_create_automatic_job_collection.sql in the Supabase SQL Editor.',
    };
  }
  const msg =
    typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message?: string }).message ?? '')
      : err instanceof Error
        ? err.message
        : '';
  return {
    missingSchema: false,
    message:
      msg ||
      (language === 'bn'
        ? 'তথ্য লোড বা সংরক্ষণ করতে সমস্যা হয়েছে।'
        : 'Failed to load or save job collection data.'),
  };
}

function mapJobSourceRow(row: Record<string, unknown>): JobSource {
  return {
    id: String(row.id ?? ''),
    name: String(row.name ?? ''),
    nameBn: String(row.name_bn ?? ''),
    sector: row.sector === 'private' ? 'private' : 'government',
    sourceGroup: String(row.source_group ?? 'ministry_directorate'),
    categoryHint: (row.category_hint as CircularCategory) || 'other',
    baseUrl: String(row.base_url ?? ''),
    feedUrl: String(row.feed_url ?? ''),
    sourceType: (row.source_type as JobSourceType) || 'public_html',
    priorityTier: (row.priority_tier as JobSourcePriorityTier) || 'govt',
    scanIntervalMinutes: Number(row.scan_interval_minutes) || 60,
    adapterKey: String(row.adapter_key ?? 'generic_public'),
    respectRobotsTxt: row.respect_robots_txt !== false,
    isOfficialSource: row.is_official_source !== false,
    isActive: row.is_active !== false,
    lastScanAt: typeof row.last_scan_at === 'string' ? row.last_scan_at : null,
    nextScanAt: String(row.next_scan_at ?? new Date().toISOString()),
    lastStatus: (row.last_status as JobScanStatus) || 'idle',
    lastError: String(row.last_error ?? ''),
    consecutiveFailures: Number(row.consecutive_failures) || 0,
    config:
      row.config && typeof row.config === 'object' && !Array.isArray(row.config)
        ? (row.config as Record<string, unknown>)
        : {},
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  };
}

function mapCircularRow(row: Record<string, unknown>): JobCircular {
  const fileType =
    row.circular_file_type === 'pdf' || row.circular_file_type === 'image'
      ? row.circular_file_type
      : 'html';
  return {
    id: String(row.id ?? ''),
    primarySourceId: typeof row.primary_source_id === 'string' ? row.primary_source_id : null,
    sourceType: row.source_type === 'manual' ? 'manual' : 'automatic',
    sector: row.sector === 'private' ? 'private' : 'government',
    category: (row.category as CircularCategory) || 'other',
    organizationName: String(row.organization_name ?? 'উল্লেখ নেই'),
    postTitle: String(row.post_title ?? 'উল্লেখ নেই'),
    vacancyCount: String(row.vacancy_count ?? 'উল্লেখ নেই'),
    jobType: String(row.job_type ?? 'উল্লেখ নেই'),
    educationalQualification: String(row.educational_qualification ?? 'উল্লেখ নেই'),
    experienceRequirement: String(row.experience_requirement ?? 'উল্লেখ নেই'),
    ageLimit: String(row.age_limit ?? 'উল্লেখ নেই'),
    genderRequirement: String(row.gender_requirement ?? 'উল্লেখ নেই'),
    salaryGrade: String(row.salary_grade ?? 'উল্লেখ নেই'),
    applicationStartDate:
      typeof row.application_start_date === 'string' ? row.application_start_date : null,
    applicationStartText: String(row.application_start_text ?? 'উল্লেখ নেই'),
    applicationDeadline:
      typeof row.application_deadline === 'string' ? row.application_deadline : null,
    applicationDeadlineText: String(row.application_deadline_text ?? 'উল্লেখ নেই'),
    applicationFee: String(row.application_fee ?? 'উল্লেখ নেই'),
    applicationProcess: String(row.application_process ?? 'উল্লেখ নেই'),
    organizationAddress: String(row.organization_address ?? 'উল্লেখ নেই'),
    circularFileUrl: String(row.circular_file_url ?? ''),
    circularFileStoragePath: String(row.circular_file_storage_path ?? ''),
    circularFileType: fileType,
    officialCircularUrl: String(row.official_circular_url ?? ''),
    officialApplicationUrl: String(row.official_application_url ?? ''),
    publishedDate: typeof row.published_date === 'string' ? row.published_date : null,
    publishedDateText: String(row.published_date_text ?? 'উল্লেখ নেই'),
    circularNumber: String(row.circular_number ?? ''),
    organizationLogoUrl: String(row.organization_logo_url ?? ''),
    division: String(row.division ?? ''),
    district: String(row.district ?? ''),
    educationLevel: String(row.education_level ?? ''),
    salaryMin: typeof row.salary_min === 'number' ? row.salary_min : null,
    salaryMax: typeof row.salary_max === 'number' ? row.salary_max : null,
    examDate: typeof row.exam_date === 'string' ? row.exam_date : null,
    examDateText: String(row.exam_date_text ?? ''),
    summary: String(row.summary ?? ''),
    confidenceScore: Number(row.confidence_score) || 0,
    verificationStatus: (row.verification_status as CircularVerificationStatus) || 'needs_review',
    verificationNotes:
      row.verification_notes && typeof row.verification_notes === 'object'
        ? (row.verification_notes as CircularVerificationNotes)
        : {},
    isOfficialVerified: Boolean(row.is_official_verified),
    isRevised: Boolean(row.is_revised),
    duplicateOfId: typeof row.duplicate_of_id === 'string' ? row.duplicate_of_id : null,
    collectedAt: String(row.collected_at ?? ''),
    publishedAt: typeof row.published_at === 'string' ? row.published_at : null,
    expiryCheckedAt: typeof row.expiry_checked_at === 'string' ? row.expiry_checked_at : null,
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  };
}

export async function checkJobAdminStatus(): Promise<{
  isAdmin: boolean;
  canClaimInitial: boolean;
  missingSchema: boolean;
}> {
  if (!supabase) return { isAdmin: false, canClaimInitial: false, missingSchema: false };
  try {
    const { data, error } = await supabase.rpc('is_job_admin');
    if (error) {
      return {
        isAdmin: false,
        canClaimInitial: false,
        missingSchema: isMissingSchemaError(error),
      };
    }
    const isAdmin = Boolean(data);
    if (isAdmin) {
      return { isAdmin: true, canClaimInitial: false, missingSchema: false };
    }
    // Check if initial admin can still be claimed (only succeeds when zero admins exist)
    return { isAdmin: false, canClaimInitial: true, missingSchema: false };
  } catch {
    return { isAdmin: false, canClaimInitial: false, missingSchema: false };
  }
}

export async function claimInitialJobAdmin(language: Language): Promise<CollectorServiceResult<boolean>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client.rpc('claim_initial_job_admin');
    if (error) {
      const mapped = mapCollectorError(error, language);
      return { data: null, error: mapped.message, missingSchema: mapped.missingSchema };
    }
    return { data: Boolean(data), error: null };
  } catch (err) {
    const mapped = mapCollectorError(err, language);
    return { data: null, error: mapped.message, missingSchema: mapped.missingSchema };
  }
}

export async function fetchPublicJobCirculars(
  language: Language,
): Promise<CollectorServiceResult<JobCircular[]>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client
      .from('job_circulars')
      .select('*')
      .in('verification_status', ['published', 'expired'])
      .is('duplicate_of_id', null)
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      const mapped = mapCollectorError(error, language);
      return { data: null, error: mapped.message, missingSchema: mapped.missingSchema };
    }

    return {
      data: (data ?? []).map((r) => mapCircularRow(r as unknown as Record<string, unknown>)),
      error: null,
    };
  } catch (err) {
    const mapped = mapCollectorError(err, language);
    return { data: null, error: mapped.message, missingSchema: mapped.missingSchema };
  }
}

export async function fetchCircularDetailsExtras(
  circularId: string,
  language: Language,
): Promise<{
  sources: JobCircularSourceRef[];
  history: JobCircularUpdateHistoryItem[];
}> {
  try {
    const client = requireSupabaseClient(language);
    const [srcRes, histRes] = await Promise.all([
      client
        .from('job_circular_sources')
        .select('*')
        .eq('circular_id', circularId)
        .order('is_primary', { ascending: false }),
      client
        .from('job_circular_update_history')
        .select('*')
        .eq('circular_id', circularId)
        .order('created_at', { ascending: false }),
    ]);

    const sources: JobCircularSourceRef[] = (srcRes.data ?? []).map((r) => ({
      id: r.id,
      circularId: r.circular_id,
      sourceId: r.source_id,
      sourceName: r.source_name,
      referenceUrl: r.reference_url,
      fileUrl: r.file_url,
      isPrimary: r.is_primary,
      detectedAt: r.detected_at,
    }));

    const history: JobCircularUpdateHistoryItem[] = (histRes.data ?? []).map((r) => ({
      id: r.id,
      circularId: r.circular_id,
      changeType: r.change_type as JobCircularUpdateHistoryItem['changeType'],
      changeSummary: r.change_summary,
      previousSnapshot:
        r.previous_snapshot && typeof r.previous_snapshot === 'object'
          ? (r.previous_snapshot as Record<string, unknown>)
          : {},
      newSnapshot:
        r.new_snapshot && typeof r.new_snapshot === 'object'
          ? (r.new_snapshot as Record<string, unknown>)
          : {},
      sourceUrl: r.source_url,
      createdAt: r.created_at,
    }));

    return { sources, history };
  } catch {
    return { sources: [], history: [] };
  }
}

export async function fetchAdminJobSources(
  language: Language,
): Promise<CollectorServiceResult<JobSource[]>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client
      .from('job_sources')
      .select('*')
      .order('sector', { ascending: true })
      .order('scan_interval_minutes', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      const mapped = mapCollectorError(error, language);
      return { data: null, error: mapped.message, missingSchema: mapped.missingSchema };
    }
    return {
      data: (data ?? []).map((r) => mapJobSourceRow(r as unknown as Record<string, unknown>)),
      error: null,
    };
  } catch (err) {
    const mapped = mapCollectorError(err, language);
    return { data: null, error: mapped.message, missingSchema: mapped.missingSchema };
  }
}

export interface CreateOrUpdateSourceInput {
  name: string;
  nameBn: string;
  sector: JobSourceSector;
  sourceGroup: string;
  categoryHint: CircularCategory;
  baseUrl: string;
  feedUrl: string;
  sourceType: JobSourceType;
  priorityTier: JobSourcePriorityTier;
  scanIntervalMinutes: number;
  adapterKey?: string;
  respectRobotsTxt: boolean;
  isOfficialSource: boolean;
  isActive: boolean;
}

export async function createJobSource(
  input: CreateOrUpdateSourceInput,
  language: Language,
): Promise<CollectorServiceResult<JobSource>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client
      .from('job_sources')
      .insert({
        name: input.name.trim(),
        name_bn: input.nameBn.trim(),
        sector: input.sector,
        source_group: input.sourceGroup,
        category_hint: input.categoryHint,
        base_url: input.baseUrl.trim(),
        feed_url: input.feedUrl.trim() || input.baseUrl.trim(),
        source_type: input.sourceType,
        priority_tier: input.priorityTier,
        scan_interval_minutes: input.scanIntervalMinutes,
        adapter_key: input.adapterKey || 'generic_public',
        respect_robots_txt: input.respectRobotsTxt,
        is_official_source: input.isOfficialSource,
        is_active: input.isActive,
      })
      .select('*')
      .single();

    if (error) {
      const mapped = mapCollectorError(error, language);
      return { data: null, error: mapped.message, missingSchema: mapped.missingSchema };
    }
    return { data: mapJobSourceRow(data as unknown as Record<string, unknown>), error: null };
  } catch (err) {
    const mapped = mapCollectorError(err, language);
    return { data: null, error: mapped.message, missingSchema: mapped.missingSchema };
  }
}

export async function updateJobSource(
  sourceId: string,
  patch: Partial<CreateOrUpdateSourceInput>,
  language: Language,
): Promise<CollectorServiceResult<JobSource>> {
  try {
    const client = requireSupabaseClient(language);
    const dbPatch: Database['public']['Tables']['job_sources']['Update'] = {};
    if (patch.name !== undefined) dbPatch.name = patch.name.trim();
    if (patch.nameBn !== undefined) dbPatch.name_bn = patch.nameBn.trim();
    if (patch.sector !== undefined) dbPatch.sector = patch.sector;
    if (patch.sourceGroup !== undefined) dbPatch.source_group = patch.sourceGroup;
    if (patch.categoryHint !== undefined) dbPatch.category_hint = patch.categoryHint;
    if (patch.baseUrl !== undefined) dbPatch.base_url = patch.baseUrl.trim();
    if (patch.feedUrl !== undefined) dbPatch.feed_url = patch.feedUrl.trim();
    if (patch.sourceType !== undefined) dbPatch.source_type = patch.sourceType;
    if (patch.priorityTier !== undefined) dbPatch.priority_tier = patch.priorityTier;
    if (patch.scanIntervalMinutes !== undefined) dbPatch.scan_interval_minutes = patch.scanIntervalMinutes;
    if (patch.respectRobotsTxt !== undefined) dbPatch.respect_robots_txt = patch.respectRobotsTxt;
    if (patch.isOfficialSource !== undefined) dbPatch.is_official_source = patch.isOfficialSource;
    if (patch.isActive !== undefined) dbPatch.is_active = patch.isActive;

    const { data, error } = await client
      .from('job_sources')
      .update(dbPatch)
      .eq('id', sourceId)
      .select('*')
      .single();

    if (error) {
      const mapped = mapCollectorError(error, language);
      return { data: null, error: mapped.message, missingSchema: mapped.missingSchema };
    }
    return { data: mapJobSourceRow(data as unknown as Record<string, unknown>), error: null };
  } catch (err) {
    const mapped = mapCollectorError(err, language);
    return { data: null, error: mapped.message, missingSchema: mapped.missingSchema };
  }
}

export async function fetchAdminAllCirculars(
  language: Language,
): Promise<CollectorServiceResult<JobCircular[]>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client
      .from('job_circulars')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(250);

    if (error) {
      const mapped = mapCollectorError(error, language);
      return { data: null, error: mapped.message, missingSchema: mapped.missingSchema };
    }
    return {
      data: (data ?? []).map((r) => mapCircularRow(r as unknown as Record<string, unknown>)),
      error: null,
    };
  } catch (err) {
    const mapped = mapCollectorError(err, language);
    return { data: null, error: mapped.message, missingSchema: mapped.missingSchema };
  }
}

export async function fetchAdminScanAndExtractionLogs(language: Language): Promise<{
  scanLogs: JobSourceScanLog[];
  extractionLogs: JobCircularExtractionLog[];
}> {
  try {
    const client = requireSupabaseClient(language);
    const [scanRes, extRes] = await Promise.all([
      client
        .from('job_source_scan_logs')
        .select('*')
        .order('started_at', { ascending: false })
        .limit(80),
      client
        .from('job_circular_extraction_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(80),
    ]);

    const scanLogs: JobSourceScanLog[] = (scanRes.data ?? []).map((r) => ({
      id: r.id,
      sourceId: r.source_id,
      startedAt: r.started_at,
      finishedAt: r.finished_at,
      status: (r.status as JobSourceScanLog['status']) || 'failed',
      triggerType: (r.trigger_type as JobSourceScanLog['triggerType']) || 'manual',
      itemsFound: Number(r.items_found) || 0,
      newCirculars: Number(r.new_circulars) || 0,
      duplicatesFound: Number(r.duplicates_found) || 0,
      revisedFound: Number(r.revised_found) || 0,
      httpStatus: r.http_status,
      robotsAllowed: Boolean(r.robots_allowed),
      errorMessage: r.error_message ?? '',
      details:
        r.details && typeof r.details === 'object' ? (r.details as Record<string, unknown>) : {},
      createdAt: r.created_at,
    }));

    const extractionLogs: JobCircularExtractionLog[] = (extRes.data ?? []).map((r) => ({
      id: r.id,
      circularId: r.circular_id,
      sourceId: r.source_id,
      sourceUrl: r.source_url,
      extractionMethod:
        (r.extraction_method as JobCircularExtractionLog['extractionMethod']) || 'html_ai',
      aiModel: r.ai_model,
      pagesProcessed: Number(r.pages_processed) || 1,
      confidenceScore: Number(r.confidence_score) || 0,
      verificationStatus: r.verification_status,
      rawExcerpt: r.raw_excerpt,
      verificationChecks:
        r.verification_checks && typeof r.verification_checks === 'object'
          ? (r.verification_checks as Record<string, unknown>)
          : {},
      errorMessage: r.error_message,
      createdAt: r.created_at,
    }));

    return { scanLogs, extractionLogs };
  } catch {
    return { scanLogs: [], extractionLogs: [] };
  }
}

export async function approveAndPublishCircular(
  circularId: string,
  userId: string,
  edits: Partial<JobCircular> | null,
  language: Language,
): Promise<CollectorServiceResult<JobCircular>> {
  try {
    const client = requireSupabaseClient(language);
    const patch: Database['public']['Tables']['job_circulars']['Update'] = {
      verification_status: 'published',
      published_at: new Date().toISOString(),
      reviewed_by: userId,
      reviewed_at: new Date().toISOString(),
    };
    if (edits) {
      if (edits.organizationName !== undefined) patch.organization_name = edits.organizationName;
      if (edits.postTitle !== undefined) patch.post_title = edits.postTitle;
      if (edits.vacancyCount !== undefined) patch.vacancy_count = edits.vacancyCount;
      if (edits.jobType !== undefined) patch.job_type = edits.jobType;
      if (edits.educationalQualification !== undefined) patch.educational_qualification = edits.educationalQualification;
      if (edits.experienceRequirement !== undefined) patch.experience_requirement = edits.experienceRequirement;
      if (edits.ageLimit !== undefined) patch.age_limit = edits.ageLimit;
      if (edits.genderRequirement !== undefined) patch.gender_requirement = edits.genderRequirement;
      if (edits.salaryGrade !== undefined) patch.salary_grade = edits.salaryGrade;
      if (edits.applicationStartDate !== undefined) patch.application_start_date = edits.applicationStartDate || null;
      if (edits.applicationDeadline !== undefined) patch.application_deadline = edits.applicationDeadline || null;
      if (edits.applicationDeadlineText !== undefined) patch.application_deadline_text = edits.applicationDeadlineText;
      if (edits.applicationFee !== undefined) patch.application_fee = edits.applicationFee;
      if (edits.applicationProcess !== undefined) patch.application_process = edits.applicationProcess;
      if (edits.organizationAddress !== undefined) patch.organization_address = edits.organizationAddress;
      if (edits.officialCircularUrl !== undefined) patch.official_circular_url = edits.officialCircularUrl;
      if (edits.officialApplicationUrl !== undefined) patch.official_application_url = edits.officialApplicationUrl;
      if (edits.category !== undefined) patch.category = edits.category;
      if (edits.division !== undefined) patch.division = edits.division;
      if (edits.district !== undefined) patch.district = edits.district;
    }

    const { data, error } = await client
      .from('job_circulars')
      .update(patch)
      .eq('id', circularId)
      .select('*')
      .single();

    if (error) {
      const mapped = mapCollectorError(error, language);
      return { data: null, error: mapped.message };
    }

    const mappedRow = mapCircularRow(data as unknown as Record<string, unknown>);
    const notifType: JobNotificationType =
      mappedRow.category === 'bank'
        ? 'new_bank'
        : mappedRow.sector === 'private'
          ? 'new_private'
          : 'new_government';

    await client.from('job_notifications').insert({
      circular_id: mappedRow.id,
      notification_type: notifType,
      title: `${mappedRow.organizationName} — ${mappedRow.postTitle}`,
      message: `পদসংখ্যা: ${mappedRow.vacancyCount} · শেষ তারিখ: ${mappedRow.applicationDeadlineText}`,
      target_url: mappedRow.officialCircularUrl,
    });

    return { data: mappedRow, error: null };
  } catch (err) {
    const mapped = mapCollectorError(err, language);
    return { data: null, error: mapped.message };
  }
}

export async function rejectCircular(
  circularId: string,
  userId: string,
  language: Language,
): Promise<CollectorServiceResult<boolean>> {
  try {
    const client = requireSupabaseClient(language);
    const { error } = await client
      .from('job_circulars')
      .update({
        verification_status: 'rejected',
        reviewed_by: userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', circularId);

    if (error) {
      return { data: null, error: mapCollectorError(error, language).message };
    }
    return { data: true, error: null };
  } catch (err) {
    return { data: null, error: mapCollectorError(err, language).message };
  }
}

export async function markCircularAsDuplicate(
  circularId: string,
  targetCircularId: string,
  userId: string,
  language: Language,
): Promise<CollectorServiceResult<boolean>> {
  try {
    const client = requireSupabaseClient(language);
    const { data: dupRow } = await client
      .from('job_circulars')
      .select('official_circular_url, circular_file_url')
      .eq('id', circularId)
      .single();

    if (dupRow?.official_circular_url) {
      await client.from('job_circular_sources').upsert(
        {
          circular_id: targetCircularId,
          source_name: 'Admin Linked Duplicate Source',
          reference_url: dupRow.official_circular_url,
          file_url: dupRow.circular_file_url ?? '',
          is_primary: false,
        },
        { onConflict: 'circular_id,reference_url' },
      );
    }

    const { error } = await client
      .from('job_circulars')
      .update({
        duplicate_of_id: targetCircularId,
        verification_status: 'rejected',
        reviewed_by: userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', circularId);

    if (error) {
      return { data: null, error: mapCollectorError(error, language).message };
    }
    return { data: true, error: null };
  } catch (err) {
    return { data: null, error: mapCollectorError(err, language).message };
  }
}

async function callBackendCollectorEndpoint<T>(
  endpoint: string,
  body: Record<string, unknown>,
  language: Language,
): Promise<CollectorServiceResult<T>> {
  try {
    const client = requireSupabaseClient(language);
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      return {
        data: null,
        error: language === 'bn' ? 'দয়া করে লগইন করুন।' : 'Please sign in first.',
      };
    }

    const res = await fetch(`/api/jobs/collector${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

    const json = (await res.json().catch(() => ({}))) as { error?: string } & T;
    if (!res.ok) {
      return {
        data: null,
        error:
          json.error ||
          (language === 'bn' ? 'সার্ভার অনুরোধ ব্যর্থ হয়েছে।' : 'Server request failed.'),
      };
    }
    return { data: json, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export function triggerSingleSourceScan(sourceId: string, language: Language) {
  return callBackendCollectorEndpoint<{
    status: string;
    itemsFound: number;
    newCirculars: number;
    duplicatesFound: number;
    revisedFound: number;
    errorMessage?: string;
  }>('/scan-source', { sourceId }, language);
}

export function triggerDueSourcesScan(forceAll: boolean, language: Language) {
  return callBackendCollectorEndpoint<{ scanned: number; results: unknown[] }>(
    '/scan-due',
    { forceAll },
    language,
  );
}

export function ingestDirectCircular(
  payload: {
    circularUrl?: string;
    fileBase64?: string;
    fileMimeType?: string;
    fileName?: string;
    sourceName?: string;
    isOfficialSource?: boolean;
    categoryHint?: CircularCategory;
    sectorHint?: JobSourceSector;
  },
  language: Language,
) {
  return callBackendCollectorEndpoint<{
    outcome: string;
    circularId?: string;
    status?: string;
    confidenceScore?: number;
    message: string;
  }>('/ingest-circular', payload, language);
}

export function triggerExpiryCheck(language: Language) {
  return callBackendCollectorEndpoint<{ expiredCount: number }>(
    '/run-expiry-check',
    {},
    language,
  );
}

export const DEFAULT_JOB_NOTIFICATION_PREFS: JobNotificationPreferences = {
  newGovernment: true,
  newBank: true,
  newPrivate: true,
  deadlineSoon: true,
  revisedCircular: true,
  examDate: true,
};

export async function fetchJobNotificationPrefs(
  userId: string,
  language: Language,
): Promise<JobNotificationPreferences> {
  if (!supabase) return DEFAULT_JOB_NOTIFICATION_PREFS;
  try {
    const { data } = await supabase
      .from('job_notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (!data) return DEFAULT_JOB_NOTIFICATION_PREFS;
    return {
      newGovernment: Boolean(data.new_government),
      newBank: Boolean(data.new_bank),
      newPrivate: Boolean(data.new_private),
      deadlineSoon: Boolean(data.deadline_soon),
      revisedCircular: Boolean(data.revised_circular),
      examDate: Boolean(data.exam_date),
    };
  } catch {
    void language;
    return DEFAULT_JOB_NOTIFICATION_PREFS;
  }
}

export async function saveJobNotificationPrefs(
  userId: string,
  prefs: JobNotificationPreferences,
  language: Language,
): Promise<CollectorServiceResult<JobNotificationPreferences>> {
  try {
    const client = requireSupabaseClient(language);
    const { error } = await client.from('job_notification_preferences').upsert(
      {
        user_id: userId,
        new_government: prefs.newGovernment,
        new_bank: prefs.newBank,
        new_private: prefs.newPrivate,
        deadline_soon: prefs.deadlineSoon,
        revised_circular: prefs.revisedCircular,
        exam_date: prefs.examDate,
      },
      { onConflict: 'user_id' },
    );
    if (error) return { data: null, error: mapCollectorError(error, language).message };
    return { data: prefs, error: null };
  } catch (err) {
    return { data: null, error: mapCollectorError(err, language).message };
  }
}

export async function fetchUserJobNotifications(
  userId: string,
  prefs: JobNotificationPreferences,
): Promise<JobNotification[]> {
  if (!supabase) return [];
  try {
    const [notifRes, readRes] = await Promise.all([
      supabase
        .from('job_notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(35),
      supabase
        .from('job_notification_reads')
        .select('notification_id')
        .eq('user_id', userId),
    ]);

    const readSet = new Set((readRes.data ?? []).map((r) => r.notification_id));
    const allowed = new Set<JobNotificationType>();
    if (prefs.newGovernment) allowed.add('new_government');
    if (prefs.newBank) allowed.add('new_bank');
    if (prefs.newPrivate) allowed.add('new_private');
    if (prefs.deadlineSoon) allowed.add('deadline_soon');
    if (prefs.revisedCircular) allowed.add('revised_circular');
    if (prefs.examDate) allowed.add('exam_date');

    return (notifRes.data ?? [])
      .filter((r) => allowed.has(r.notification_type as JobNotificationType))
      .map((r) => ({
        id: r.id,
        userId: r.user_id,
        circularId: r.circular_id,
        notificationType: r.notification_type as JobNotificationType,
        title: r.title,
        message: r.message,
        targetUrl: r.target_url,
        isRead: readSet.has(r.id),
        createdAt: r.created_at,
      }));
  } catch {
    return [];
  }
}

export async function markJobNotificationRead(
  userId: string,
  notificationId: string,
): Promise<void> {
  if (!supabase) return;
  try {
    await supabase
      .from('job_notification_reads')
      .upsert({ user_id: userId, notification_id: notificationId }, { onConflict: 'user_id,notification_id' });
  } catch {
    // ignore
  }
}

export function computeCollectionMetrics(
  sources: JobSource[],
  circulars: JobCircular[],
  scanLogs: JobSourceScanLog[],
): CollectionMetrics {
  const todayUtc = new Date().toISOString().slice(0, 10);
  return {
    totalSources: sources.length,
    activeSources: sources.filter((s) => s.isActive).length,
    todayScans: scanLogs.filter((l) => l.startedAt.startsWith(todayUtc)).length,
    todayNewCirculars: circulars.filter((c) => c.collectedAt.startsWith(todayUtc)).length,
    autoPublishedCount: circulars.filter(
      (c) => c.sourceType === 'automatic' && c.verificationStatus === 'published',
    ).length,
    needsReviewCount: circulars.filter((c) => c.verificationStatus === 'needs_review').length,
    duplicateCount: circulars.filter((c) => Boolean(c.duplicateOfId)).length,
    expiredCount: circulars.filter((c) => c.verificationStatus === 'expired').length,
    failedScansCount: scanLogs.filter((l) => l.status === 'failed' || l.status === 'blocked').length,
  };
}

export function buildEmptyCircularDraft(overrides?: Partial<JobCircular>): Record<string, Json> {
  return {
    organization_name: overrides?.organizationName ?? '',
    post_title: overrides?.postTitle ?? '',
  };
}
