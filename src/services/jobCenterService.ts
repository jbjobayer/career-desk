import { requireSupabaseClient } from '../lib/supabase';
import type { JobApplication, JobCategory, JobStage, Language } from '../types/career';
import type { JobApplicationInput } from '../types/supabase';

export interface JobsResult<T> {
  data: T | null;
  error: string | null;
  missingTable?: boolean;
}

const VALID_CATEGORIES: readonly JobCategory[] = [
  'bcs',
  'government',
  'bank',
  'ntrca',
  'primary',
  'operator',
  'other',
];

const VALID_STAGES: readonly JobStage[] = [
  'not_applied',
  'in_progress',
  'applied',
  'waiting_exam',
  'exam_attended',
  'selected',
  'rejected',
];

const VALID_WORK_TYPES = ['remote', 'hybrid', 'onsite'] as const;

const SELECT_COLUMNS =
  'id, user_id, role, company, job_category, grade, location, work_type, status, applied_date, deadline, salary_range, source, notes, created_at, updated_at';

function normalizeCategory(value: unknown): JobCategory {
  if (typeof value === 'string' && (VALID_CATEGORIES as readonly string[]).includes(value)) {
    return value as JobCategory;
  }
  return 'other';
}

function normalizeStage(value: unknown): JobStage {
  if (typeof value === 'string' && (VALID_STAGES as readonly string[]).includes(value)) {
    return value as JobStage;
  }
  return 'not_applied';
}

function normalizeWorkType(value: unknown): 'remote' | 'hybrid' | 'onsite' {
  if (typeof value === 'string' && (VALID_WORK_TYPES as readonly string[]).includes(value)) {
    return value as 'remote' | 'hybrid' | 'onsite';
  }
  return 'onsite';
}

function normalizeJobRow(row: Record<string, unknown>): JobApplication {
  const grade = typeof row.grade === 'string' && row.grade.trim() ? row.grade.trim() : undefined;
  const appliedDate =
    typeof row.applied_date === 'string' && row.applied_date.trim()
      ? row.applied_date.trim()
      : undefined;
  const deadline =
    typeof row.deadline === 'string' && row.deadline.trim() ? row.deadline.trim() : undefined;
  const salaryRange =
    typeof row.salary_range === 'string' && row.salary_range.trim()
      ? row.salary_range.trim()
      : undefined;
  const notes = typeof row.notes === 'string' && row.notes.trim() ? row.notes.trim() : undefined;

  return {
    id: String(row.id ?? ''),
    origin: 'user',
    role: typeof row.role === 'string' ? row.role : '',
    company: typeof row.company === 'string' ? row.company : '',
    jobCategory: normalizeCategory(row.job_category),
    grade,
    location: typeof row.location === 'string' ? row.location : '',
    workType: normalizeWorkType(row.work_type),
    stage: normalizeStage(row.status),
    appliedDate,
    deadline,
    salaryRange,
    source: typeof row.source === 'string' ? row.source : '',
    notes,
    createdAt: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : new Date().toISOString(),
  };
}

function mapJobError(
  error: unknown,
  language: Language,
): { message: string; missingTable: boolean } {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code ?? '')
      : '';
  const raw =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: string }).message ?? '')
      : error instanceof Error
      ? error.message
      : '';
  const lower = raw.toLowerCase();

  const missingTable =
    code === '42P01' ||
    code === 'PGRST205' ||
    (lower.includes('job_applications') &&
      (lower.includes('does not exist') ||
        lower.includes('not found') ||
        lower.includes('schema cache')));

  if (language === 'bn') {
    if (missingTable) {
      return {
        message:
          'ডাটাবেসে job_applications টেবিল এখনো তৈরি করা হয়নি। supabase/migrations/20261231000000_create_job_applications.sql ফাইলটি Supabase SQL Editor-এ রান করুন।',
        missingTable: true,
      };
    }
    if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
      return {
        message: 'এই চাকরির তথ্য অ্যাক্সেস বা পরিবর্তনের অনুমতি নেই। অনুগ্রহ করে পুনরায় লগইন করুন।',
        missingTable: false,
      };
    }
    if (code === '22007' || lower.includes('applied_date') || lower.includes('deadline')) {
      return {
        message: 'তারিখের ফরম্যাট সঠিক নয়। অনুগ্রহ করে সঠিক তারিখ নির্বাচন করুন।',
        missingTable: false,
      };
    }
    if (code === '23514') {
      return {
        message: 'প্রদত্ত তথ্য বৈধ নয়। পদের নাম, প্রতিষ্ঠান ও অবস্থা যাচাই করে আবার চেষ্টা করুন।',
        missingTable: false,
      };
    }
    if (lower.includes('failed to fetch') || lower.includes('network')) {
      return {
        message: 'Supabase ডাটাবেসের সাথে সংযোগ করা যায়নি। ইন্টারনেট সংযোগ যাচাই করে আবার চেষ্টা করুন।',
        missingTable: false,
      };
    }
    return {
      message: 'চাকরির তথ্য লোড বা সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      missingTable: false,
    };
  }

  if (missingTable) {
    return {
      message:
        'The job_applications table does not exist yet. Run supabase/migrations/20261231000000_create_job_applications.sql in the Supabase SQL Editor.',
      missingTable: true,
    };
  }
  if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
    return {
      message: 'Permission denied by database security policy. Please sign in again and retry.',
      missingTable: false,
    };
  }
  if (code === '22007' || lower.includes('applied_date') || lower.includes('deadline')) {
    return {
      message: 'Invalid date format. Please choose a valid date.',
      missingTable: false,
    };
  }
  if (code === '23514') {
    return {
      message: 'Submitted job data failed validation. Please verify role, organization, and status.',
      missingTable: false,
    };
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return {
      message: 'Could not connect to Supabase. Please check your internet connection and retry.',
      missingTable: false,
    };
  }
  return {
    message: 'Could not load or save job data. Please try again.',
    missingTable: false,
  };
}

function toDbPayload(input: JobApplicationInput) {
  return {
    role: input.role.trim(),
    company: input.company.trim(),
    job_category: normalizeCategory(input.jobCategory),
    grade: (input.grade ?? '').trim(),
    location: input.location.trim(),
    work_type: normalizeWorkType(input.workType),
    status: normalizeStage(input.stage),
    applied_date: input.appliedDate?.trim() ? input.appliedDate.trim() : null,
    deadline: input.deadline?.trim() ? input.deadline.trim() : null,
    salary_range: (input.salaryRange ?? '').trim(),
    source: (input.source ?? '').trim(),
    notes: (input.notes ?? '').trim(),
  };
}

export async function fetchUserJobs(
  userId: string,
  language: Language,
): Promise<JobsResult<JobApplication[]>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client
      .from('job_applications')
      .select(SELECT_COLUMNS)
      .eq('user_id', userId)
      .order('deadline', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (error) {
      const mapped = mapJobError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    const rows = Array.isArray(data) ? data : [];
    return {
      data: rows.map((row) => normalizeJobRow(row as unknown as Record<string, unknown>)),
      error: null,
    };
  } catch (err) {
    const mapped = mapJobError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}

export async function createUserJob(
  userId: string,
  input: JobApplicationInput,
  language: Language,
): Promise<JobsResult<JobApplication>> {
  try {
    const client = requireSupabaseClient(language);
    const payload = toDbPayload(input);

    if (!payload.role || !payload.company) {
      return {
        data: null,
        error:
          language === 'bn'
            ? 'পদের নাম এবং প্রতিষ্ঠান / দপ্তর আবশ্যক।'
            : 'Post / role and organization are required.',
      };
    }

    const { data, error } = await client
      .from('job_applications')
      .insert({
        user_id: userId,
        ...payload,
      })
      .select(SELECT_COLUMNS)
      .single();

    if (error) {
      const mapped = mapJobError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    return { data: normalizeJobRow(data as unknown as Record<string, unknown>), error: null };
  } catch (err) {
    const mapped = mapJobError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}

export async function updateUserJob(
  userId: string,
  jobId: string,
  input: JobApplicationInput,
  language: Language,
): Promise<JobsResult<JobApplication>> {
  try {
    const client = requireSupabaseClient(language);
    const payload = toDbPayload(input);

    if (!payload.role || !payload.company) {
      return {
        data: null,
        error:
          language === 'bn'
            ? 'পদের নাম এবং প্রতিষ্ঠান / দপ্তর আবশ্যক।'
            : 'Post / role and organization are required.',
      };
    }

    const { data, error } = await client
      .from('job_applications')
      .update(payload)
      .eq('id', jobId)
      .eq('user_id', userId)
      .select(SELECT_COLUMNS)
      .single();

    if (error) {
      const mapped = mapJobError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    return { data: normalizeJobRow(data as unknown as Record<string, unknown>), error: null };
  } catch (err) {
    const mapped = mapJobError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}

export async function updateUserJobStatus(
  userId: string,
  jobId: string,
  status: JobStage,
  language: Language,
): Promise<JobsResult<JobApplication>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client
      .from('job_applications')
      .update({ status: normalizeStage(status) })
      .eq('id', jobId)
      .eq('user_id', userId)
      .select(SELECT_COLUMNS)
      .single();

    if (error) {
      const mapped = mapJobError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    return { data: normalizeJobRow(data as unknown as Record<string, unknown>), error: null };
  } catch (err) {
    const mapped = mapJobError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}

export async function deleteUserJob(
  userId: string,
  jobId: string,
  language: Language,
): Promise<JobsResult<boolean>> {
  try {
    const client = requireSupabaseClient(language);
    const { error } = await client
      .from('job_applications')
      .delete()
      .eq('id', jobId)
      .eq('user_id', userId);

    if (error) {
      const mapped = mapJobError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    return { data: true, error: null };
  } catch (err) {
    const mapped = mapJobError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}
