import { requireSupabaseClient } from '../lib/supabase';
import type {
  Language,
  StudyRoutineType,
  StudyTask,
  StudyTaskStatus,
  TaskPriority,
} from '../types/career';
import type { StudyTaskInput } from '../types/supabase';

export const DEFAULT_DAILY_TARGET_MINUTES = 180;

export interface StudyResult<T> {
  data: T | null;
  error: string | null;
  missingTable?: boolean;
}

const VALID_ROUTINE_TYPES: readonly StudyRoutineType[] = ['daily', 'weekly'];
const VALID_PRIORITIES: readonly TaskPriority[] = ['high', 'medium', 'low'];
const VALID_STATUSES: readonly StudyTaskStatus[] = [
  'pending',
  'in_progress',
  'completed',
  'missed',
];

const TASK_SELECT_COLUMNS =
  'id, user_id, title, subject, topic, routine_type, due_date, start_time, duration_minutes, priority, status, completed, notes, created_at, updated_at';

function normalizeRoutineType(value: unknown): StudyRoutineType {
  if (typeof value === 'string' && (VALID_ROUTINE_TYPES as readonly string[]).includes(value)) {
    return value as StudyRoutineType;
  }
  return 'daily';
}

function normalizePriority(value: unknown): TaskPriority {
  if (typeof value === 'string' && (VALID_PRIORITIES as readonly string[]).includes(value)) {
    return value as TaskPriority;
  }
  return 'medium';
}

function normalizeStatus(value: unknown, fallbackCompleted = false): StudyTaskStatus {
  if (typeof value === 'string' && (VALID_STATUSES as readonly string[]).includes(value)) {
    return value as StudyTaskStatus;
  }
  return fallbackCompleted ? 'completed' : 'pending';
}

function normalizeStudyTaskRow(row: Record<string, unknown>): StudyTask {
  const status = normalizeStatus(row.status, Boolean(row.completed));
  const topic = typeof row.topic === 'string' && row.topic.trim() ? row.topic.trim() : undefined;
  const startTime =
    typeof row.start_time === 'string' && row.start_time.trim()
      ? row.start_time.trim()
      : undefined;
  const notes = typeof row.notes === 'string' && row.notes.trim() ? row.notes.trim() : undefined;
  const durationRaw = Number(row.duration_minutes);
  const durationMinutes = Number.isFinite(durationRaw)
    ? Math.min(720, Math.max(5, Math.round(durationRaw)))
    : 45;

  return {
    id: String(row.id ?? ''),
    origin: 'user',
    title: typeof row.title === 'string' ? row.title : '',
    subject:
      typeof row.subject === 'string' && row.subject.trim() ? row.subject.trim() : 'সাধারণ',
    topic,
    routineType: normalizeRoutineType(row.routine_type),
    dueDate: typeof row.due_date === 'string' ? row.due_date.slice(0, 10) : '',
    startTime,
    durationMinutes,
    priority: normalizePriority(row.priority),
    status,
    completed: status === 'completed',
    notes,
    createdAt: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : new Date().toISOString(),
  };
}

function mapStudyError(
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
    ((lower.includes('study_tasks') || lower.includes('study_settings')) &&
      (lower.includes('does not exist') ||
        lower.includes('not found') ||
        lower.includes('schema cache')));

  if (language === 'bn') {
    if (missingTable) {
      return {
        message:
          'ডাটাবেসে study_tasks / study_settings টেবিল এখনো তৈরি করা হয়নি। supabase/migrations/20261231120000_create_study_planner.sql ফাইলটি Supabase SQL Editor-এ রান করুন।',
        missingTable: true,
      };
    }
    if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
      return {
        message: 'এই স্টাডি প্ল্যানার ডেটা অ্যাক্সেস বা পরিবর্তনের অনুমতি নেই। পুনরায় লগইন করুন।',
        missingTable: false,
      };
    }
    if (code === '22007' || lower.includes('due_date')) {
      return {
        message: 'তারিখের ফরম্যাট সঠিক নয়। অনুগ্রহ করে সঠিক তারিখ নির্বাচন করুন।',
        missingTable: false,
      };
    }
    if (code === '23514') {
      return {
        message: 'প্রদত্ত তথ্য বৈধ নয়। শিরোনাম, সময়কাল ও স্ট্যাটাস যাচাই করে আবার চেষ্টা করুন।',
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
      message: 'স্টাডি প্ল্যানার তথ্য লোড বা সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      missingTable: false,
    };
  }

  if (missingTable) {
    return {
      message:
        'The study_tasks / study_settings tables do not exist yet. Run supabase/migrations/20261231120000_create_study_planner.sql in the Supabase SQL Editor.',
      missingTable: true,
    };
  }
  if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
    return {
      message: 'Permission denied by database security policy. Please sign in again and retry.',
      missingTable: false,
    };
  }
  if (code === '22007' || lower.includes('due_date')) {
    return {
      message: 'Invalid date format. Please pick a valid date.',
      missingTable: false,
    };
  }
  if (code === '23514') {
    return {
      message: 'Submitted study task failed validation. Check title, duration, and status.',
      missingTable: false,
    };
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return {
      message: 'Could not connect to Supabase. Please check your connection and retry.',
      missingTable: false,
    };
  }
  return {
    message: 'Could not load or save study planner data. Please try again.',
    missingTable: false,
  };
}

function toDbTaskPayload(input: StudyTaskInput) {
  const status = normalizeStatus(input.status);
  const durationMinutes = Math.min(720, Math.max(5, Math.round(Number(input.durationMinutes) || 45)));
  return {
    title: input.title.trim(),
    subject: input.subject.trim() || 'সাধারণ',
    topic: (input.topic ?? '').trim(),
    routine_type: normalizeRoutineType(input.routineType),
    due_date: input.dueDate.trim(),
    start_time: (input.startTime ?? '').trim(),
    duration_minutes: durationMinutes,
    priority: normalizePriority(input.priority),
    status,
    completed: status === 'completed',
    notes: (input.notes ?? '').trim(),
  };
}

export async function fetchUserStudyTasks(
  userId: string,
  language: Language,
): Promise<StudyResult<StudyTask[]>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client
      .from('study_tasks')
      .select(TASK_SELECT_COLUMNS)
      .eq('user_id', userId)
      .order('due_date', { ascending: true })
      .order('start_time', { ascending: true })
      .order('created_at', { ascending: false });

    if (error) {
      const mapped = mapStudyError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    const rows = Array.isArray(data) ? data : [];
    return {
      data: rows.map((row) => normalizeStudyTaskRow(row as unknown as Record<string, unknown>)),
      error: null,
    };
  } catch (err) {
    const mapped = mapStudyError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}

export async function createUserStudyTask(
  userId: string,
  input: StudyTaskInput,
  language: Language,
): Promise<StudyResult<StudyTask>> {
  try {
    const client = requireSupabaseClient(language);
    const payload = toDbTaskPayload(input);

    if (!payload.title) {
      return {
        data: null,
        error:
          language === 'bn'
            ? 'পড়ার কাজের শিরোনাম আবশ্যক।'
            : 'Please enter a study task title.',
      };
    }
    if (!payload.due_date) {
      return {
        data: null,
        error:
          language === 'bn'
            ? 'তারিখ নির্বাচন করুন।'
            : 'Please choose a date.',
      };
    }

    const { data, error } = await client
      .from('study_tasks')
      .insert({ user_id: userId, ...payload })
      .select(TASK_SELECT_COLUMNS)
      .single();

    if (error) {
      const mapped = mapStudyError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    return { data: normalizeStudyTaskRow(data as unknown as Record<string, unknown>), error: null };
  } catch (err) {
    const mapped = mapStudyError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}

export async function updateUserStudyTask(
  userId: string,
  taskId: string,
  input: StudyTaskInput,
  language: Language,
): Promise<StudyResult<StudyTask>> {
  try {
    const client = requireSupabaseClient(language);
    const payload = toDbTaskPayload(input);

    if (!payload.title) {
      return {
        data: null,
        error:
          language === 'bn'
            ? 'পড়ার কাজের শিরোনাম আবশ্যক।'
            : 'Please enter a study task title.',
      };
    }
    if (!payload.due_date) {
      return {
        data: null,
        error:
          language === 'bn'
            ? 'তারিখ নির্বাচন করুন।'
            : 'Please choose a date.',
      };
    }

    const { data, error } = await client
      .from('study_tasks')
      .update(payload)
      .eq('id', taskId)
      .eq('user_id', userId)
      .select(TASK_SELECT_COLUMNS)
      .single();

    if (error) {
      const mapped = mapStudyError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    return { data: normalizeStudyTaskRow(data as unknown as Record<string, unknown>), error: null };
  } catch (err) {
    const mapped = mapStudyError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}

export async function updateUserStudyTaskStatus(
  userId: string,
  taskId: string,
  status: StudyTaskStatus,
  language: Language,
): Promise<StudyResult<StudyTask>> {
  try {
    const client = requireSupabaseClient(language);
    const normalized = normalizeStatus(status);
    const { data, error } = await client
      .from('study_tasks')
      .update({
        status: normalized,
        completed: normalized === 'completed',
      })
      .eq('id', taskId)
      .eq('user_id', userId)
      .select(TASK_SELECT_COLUMNS)
      .single();

    if (error) {
      const mapped = mapStudyError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    return { data: normalizeStudyTaskRow(data as unknown as Record<string, unknown>), error: null };
  } catch (err) {
    const mapped = mapStudyError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}

export async function deleteUserStudyTask(
  userId: string,
  taskId: string,
  language: Language,
): Promise<StudyResult<boolean>> {
  try {
    const client = requireSupabaseClient(language);
    const { error } = await client
      .from('study_tasks')
      .delete()
      .eq('id', taskId)
      .eq('user_id', userId);

    if (error) {
      const mapped = mapStudyError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    return { data: true, error: null };
  } catch (err) {
    const mapped = mapStudyError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}

export async function fetchUserStudyTarget(
  userId: string,
  language: Language,
): Promise<StudyResult<number>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client
      .from('study_settings')
      .select('daily_target_minutes')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      const mapped = mapStudyError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    if (!data) {
      return { data: DEFAULT_DAILY_TARGET_MINUTES, error: null };
    }

    const minutes = Number((data as { daily_target_minutes?: number }).daily_target_minutes);
    const normalized = Number.isFinite(minutes)
      ? Math.min(1440, Math.max(15, Math.round(minutes)))
      : DEFAULT_DAILY_TARGET_MINUTES;
    return { data: normalized, error: null };
  } catch (err) {
    const mapped = mapStudyError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}

export async function saveUserStudyTarget(
  userId: string,
  dailyTargetMinutes: number,
  language: Language,
): Promise<StudyResult<number>> {
  try {
    const client = requireSupabaseClient(language);
    const clamped = Math.min(1440, Math.max(15, Math.round(Number(dailyTargetMinutes) || DEFAULT_DAILY_TARGET_MINUTES)));

    const { data, error } = await client
      .from('study_settings')
      .upsert(
        {
          user_id: userId,
          daily_target_minutes: clamped,
        },
        { onConflict: 'user_id' },
      )
      .select('daily_target_minutes')
      .single();

    if (error) {
      const mapped = mapStudyError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    return {
      data: Number((data as { daily_target_minutes?: number }).daily_target_minutes ?? clamped),
      error: null,
    };
  } catch (err) {
    const mapped = mapStudyError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}
