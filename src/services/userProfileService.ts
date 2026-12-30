import { requireSupabaseClient } from '../lib/supabase';
import type { Language } from '../types/career';
import type { EducationEntry, Json, UserProfileInput, UserProfileRow } from '../types/supabase';

export interface ProfileResult<T> {
  data: T | null;
  error: string | null;
  missingTable?: boolean;
}

function normalizeEducation(value: unknown): EducationEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null)
    .map((entry, index) => ({
      id: typeof entry.id === 'string' && entry.id.trim() ? entry.id : `edu-${index + 1}`,
      degree: typeof entry.degree === 'string' ? entry.degree : '',
      institution: typeof entry.institution === 'string' ? entry.institution : '',
      period: typeof entry.period === 'string' ? entry.period : '',
      grade: typeof entry.grade === 'string' ? entry.grade : '',
    }));
}

function normalizeProfileRow(row: Record<string, unknown>): UserProfileRow {
  return {
    id: String(row.id ?? ''),
    full_name: typeof row.full_name === 'string' ? row.full_name : '',
    date_of_birth:
      typeof row.date_of_birth === 'string' && row.date_of_birth.trim()
        ? row.date_of_birth
        : null,
    phone: typeof row.phone === 'string' ? row.phone : '',
    email: typeof row.email === 'string' ? row.email : '',
    education: normalizeEducation(row.education),
    address: typeof row.address === 'string' ? row.address : '',
    career_targets: typeof row.career_targets === 'string' ? row.career_targets : '',
    created_at: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : new Date().toISOString(),
  };
}

function mapProfileError(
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
    (lower.includes('user_profiles') &&
      (lower.includes('does not exist') || lower.includes('not found') || lower.includes('schema cache')));

  if (language === 'bn') {
    if (missingTable) {
      return {
        message:
          'ডাটাবেসে user_profiles টেবিল এখনো তৈরি করা হয়নি। প্রদত্ত SQL মাইগ্রেশনটি Supabase SQL Editor-এ রান করুন।',
        missingTable: true,
      };
    }
    if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
      return {
        message: 'এই প্রোফাইল তথ্য অ্যাক্সেস বা পরিবর্তনের অনুমতি নেই। পুনরায় লগইন করে চেষ্টা করুন।',
        missingTable: false,
      };
    }
    if (lower.includes('date_of_birth') || code === '22007') {
      return {
        message: 'জন্মতারিখের ফরম্যাট সঠিক নয়।',
        missingTable: false,
      };
    }
    if (lower.includes('failed to fetch') || lower.includes('network')) {
      return {
        message: 'ডাটাবেসের সাথে সংযোগ করা যায়নি। ইন্টারনেট সংযোগ যাচাই করে আবার চেষ্টা করুন।',
        missingTable: false,
      };
    }
    return {
      message: 'প্রোফাইল তথ্য লোড বা সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      missingTable: false,
    };
  }

  if (missingTable) {
    return {
      message:
        'The user_profiles table does not exist yet. Run the provided SQL migration in the Supabase SQL Editor.',
      missingTable: true,
    };
  }
  if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
    return {
      message: 'Permission denied by database security policy. Please sign in again and retry.',
      missingTable: false,
    };
  }
  if (lower.includes('date_of_birth') || code === '22007') {
    return {
      message: 'Please enter a valid date of birth.',
      missingTable: false,
    };
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return {
      message: 'Could not connect to the database. Please check your connection and retry.',
      missingTable: false,
    };
  }
  return {
    message: 'Could not load or save your profile. Please try again.',
    missingTable: false,
  };
}

export async function fetchUserProfile(
  userId: string,
  language: Language,
): Promise<ProfileResult<UserProfileRow | null>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client
      .from('user_profiles')
      .select(
        'id, full_name, date_of_birth, phone, email, education, address, career_targets, created_at, updated_at',
      )
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      const mapped = mapProfileError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    if (!data) {
      return { data: null, error: null };
    }

    return { data: normalizeProfileRow(data as unknown as Record<string, unknown>), error: null };
  } catch (err) {
    const mapped = mapProfileError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}

export async function saveUserProfile(
  userId: string,
  payload: UserProfileInput,
  language: Language,
): Promise<ProfileResult<UserProfileRow>> {
  try {
    const client = requireSupabaseClient(language);

    const sanitizedEducation: EducationEntry[] = payload.education
      .map((entry) => ({
        id: entry.id.trim() || `edu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        degree: entry.degree.trim(),
        institution: entry.institution.trim(),
        period: entry.period.trim(),
        grade: entry.grade.trim(),
      }))
      .filter((entry) => entry.degree || entry.institution || entry.period || entry.grade);

    const rowToSave = {
      id: userId,
      full_name: payload.full_name.trim(),
      date_of_birth: payload.date_of_birth && payload.date_of_birth.trim() ? payload.date_of_birth.trim() : null,
      phone: payload.phone.trim(),
      email: payload.email.trim(),
      education: sanitizedEducation as unknown as Json,
      address: payload.address.trim(),
      career_targets: payload.career_targets.trim(),
    };

    const { data, error } = await client
      .from('user_profiles')
      .upsert(rowToSave, { onConflict: 'id' })
      .select(
        'id, full_name, date_of_birth, phone, email, education, address, career_targets, created_at, updated_at',
      )
      .single();

    if (error) {
      const mapped = mapProfileError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    return { data: normalizeProfileRow(data as unknown as Record<string, unknown>), error: null };
  } catch (err) {
    const mapped = mapProfileError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}
