import { requireSupabaseClient, supabase } from '../lib/supabase';
import type {
  BankQuestion,
  ExamAnswerRecord,
  ExamAttemptRecord,
  ExamQuestionSnapshot,
  ExamSubject,
  ExamTopic,
  Language,
  QuestionDifficulty,
  QuestionSourceType,
  QuestionStatus,
} from '../types/career';
import type { Database } from '../types/supabase';

type SubjectRow = Database['public']['Tables']['subjects']['Row'];
type TopicRow = Database['public']['Tables']['topics']['Row'];
type QuestionRow = Database['public']['Tables']['questions']['Row'];
type AttemptRow = Database['public']['Tables']['exam_attempts']['Row'];
type AnswerRow = Database['public']['Tables']['exam_answers']['Row'];

export function isExamBankSchemaMissing(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null;
  if (!err) return false;
  if (err.code === '42P01' || err.code === 'PGRST205') return true;
  const msg = (err.message ?? '').toLowerCase();
  return (
    msg.includes('could not find the table') &&
    (msg.includes('subjects') ||
      msg.includes('topics') ||
      msg.includes('questions') ||
      msg.includes('exam_attempts') ||
      msg.includes('exam_answers'))
  );
}

export function formatExamBankError(error: unknown, language: Language): string {
  if (isExamBankSchemaMissing(error)) {
    return language === 'bn'
      ? 'Supabase-এ Exam & Question Bank টেবিলগুলো এখনো তৈরি করা হয়নি। অনুগ্রহ করে Supabase SQL Editor-এ 20261231200000_create_exam_question_bank.sql রান করুন।'
      : 'Exam & Question Bank tables are missing in Supabase. Please run 20261231200000_create_exam_question_bank.sql in Supabase SQL Editor.';
  }
  const msg = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? '');
  if (msg.toLowerCase().includes('row-level security')) {
    return language === 'bn'
      ? 'নিরাপত্তা নীতিমালার (RLS) কারণে এই পরিবর্তন অনুমোদিত নয়।'
      : 'Permission denied by Row Level Security (RLS).';
  }
  return msg || (language === 'bn' ? 'অজানা ত্রুটি ঘটেছে।' : 'An unexpected error occurred.');
}

function mapSubject(row: SubjectRow): ExamSubject {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    description: row.description ?? '',
    isShared: Boolean(row.is_shared),
    sortOrder: row.sort_order ?? 100,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTopic(row: TopicRow): ExamTopic {
  return {
    id: row.id,
    userId: row.user_id,
    subjectId: row.subject_id,
    name: row.name,
    isShared: Boolean(row.is_shared),
    sortOrder: row.sort_order ?? 100,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeOptions(raw: unknown): [string, string, string, string] {
  if (Array.isArray(raw)) {
    return [
      String(raw[0] ?? ''),
      String(raw[1] ?? ''),
      String(raw[2] ?? ''),
      String(raw[3] ?? ''),
    ];
  }
  return ['', '', '', ''];
}

function mapQuestion(row: QuestionRow): BankQuestion {
  const diff: QuestionDifficulty =
    row.difficulty === 'easy' || row.difficulty === 'medium' || row.difficulty === 'hard'
      ? row.difficulty
      : 'medium';
  const sourceType: QuestionSourceType =
    row.source_type === 'manual' ||
    row.source_type === 'ai_text' ||
    row.source_type === 'ai_pdf' ||
    row.source_type === 'bulk_import'
      ? row.source_type
      : 'manual';
  const status: QuestionStatus = row.status === 'draft' ? 'draft' : 'published';

  return {
    id: row.id,
    userId: row.user_id,
    subjectId: row.subject_id,
    topicId: row.topic_id,
    questionText: row.question_text,
    options: normalizeOptions(row.options),
    correctIndex: Math.min(3, Math.max(0, Number(row.correct_index) || 0)),
    explanation: row.explanation ?? '',
    difficulty: diff,
    source: row.source ?? '',
    examName: row.exam_name ?? '',
    sourceType,
    sourcePage: row.source_page ?? '',
    isShared: Boolean(row.is_shared),
    status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAttempt(row: AttemptRow): ExamAttemptRecord {
  const diff =
    row.difficulty === 'easy' || row.difficulty === 'medium' || row.difficulty === 'hard'
      ? row.difficulty
      : 'all';
  return {
    id: row.id,
    userId: row.user_id,
    examId: row.exam_id,
    title: row.title,
    subjectId: row.subject_id,
    subjectName: row.subject_name ?? '',
    topicNames: Array.isArray(row.topic_names) ? row.topic_names.map(String) : [],
    difficulty: diff,
    totalQuestions: Number(row.total_questions) || 0,
    correctCount: Number(row.correct_count) || 0,
    wrongCount: Number(row.wrong_count) || 0,
    unansweredCount: Number(row.unanswered_count) || 0,
    score: Number(row.score) || 0,
    percentage: Number(row.percentage) || 0,
    durationSeconds: Number(row.duration_seconds) || 0,
    allowedMinutes: Number(row.allowed_minutes) || 15,
    startedAt: row.started_at,
    submittedAt: row.submitted_at,
  };
}

function mapAnswer(row: AnswerRow): ExamAnswerRecord {
  const snap = (row.question_snapshot ?? {}) as Partial<ExamQuestionSnapshot>;
  return {
    id: row.id,
    userId: row.user_id,
    attemptId: row.attempt_id,
    questionId: row.question_id,
    questionSnapshot: {
      questionText: snap.questionText ?? '',
      options: normalizeOptions(snap.options),
      explanation: snap.explanation ?? '',
      subjectName: snap.subjectName ?? '',
      topicName: snap.topicName ?? '',
      difficulty:
        snap.difficulty === 'easy' || snap.difficulty === 'medium' || snap.difficulty === 'hard'
          ? snap.difficulty
          : 'medium',
      source: snap.source ?? '',
      examName: snap.examName ?? '',
    },
    selectedIndex: row.selected_index,
    correctIndex: Math.min(3, Math.max(0, Number(row.correct_index) || 0)),
    isCorrect: Boolean(row.is_correct),
    createdAt: row.created_at,
  };
}

export async function fetchIsExamAdmin(userId: string): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase
    .from('exam_admins')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return false;
  return Boolean(data?.user_id);
}

export async function fetchAllExamBankData(userId: string, language: Language) {
  const client = requireSupabaseClient(language);
  const [subjectsRes, topicsRes, questionsRes, attemptsRes, isAdmin] = await Promise.all([
    client.from('subjects').select('*').order('sort_order', { ascending: true }).order('name', { ascending: true }),
    client.from('topics').select('*').order('sort_order', { ascending: true }).order('name', { ascending: true }),
    client.from('questions').select('*').order('created_at', { ascending: false }),
    client
      .from('exam_attempts')
      .select('*')
      .eq('user_id', userId)
      .order('submitted_at', { ascending: false }),
    fetchIsExamAdmin(userId),
  ]);

  if (subjectsRes.error) throw subjectsRes.error;
  if (topicsRes.error) throw topicsRes.error;
  if (questionsRes.error) throw questionsRes.error;
  if (attemptsRes.error) throw attemptsRes.error;

  return {
    subjects: (subjectsRes.data ?? []).map(mapSubject),
    topics: (topicsRes.data ?? []).map(mapTopic),
    questions: (questionsRes.data ?? []).map(mapQuestion),
    attempts: (attemptsRes.data ?? []).map(mapAttempt),
    isAdmin,
  };
}

export async function createSubject(
  userId: string,
  input: { name: string; description?: string; isShared?: boolean },
  language: Language,
): Promise<ExamSubject> {
  const client = requireSupabaseClient(language);
  const { data, error } = await client
    .from('subjects')
    .insert({
      user_id: userId,
      name: input.name.trim(),
      description: (input.description ?? '').trim(),
      is_shared: Boolean(input.isShared),
      sort_order: 50,
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapSubject(data);
}

export async function updateSubject(
  id: string,
  input: { name: string; description?: string },
  language: Language,
): Promise<ExamSubject> {
  const client = requireSupabaseClient(language);
  const { data, error } = await client
    .from('subjects')
    .update({
      name: input.name.trim(),
      description: (input.description ?? '').trim(),
    })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return mapSubject(data);
}

export async function deleteSubject(id: string, language: Language): Promise<void> {
  const client = requireSupabaseClient(language);
  const { error } = await client.from('subjects').delete().eq('id', id);
  if (error) throw error;
}

export async function createTopic(
  userId: string,
  input: { subjectId: string; name: string; isShared?: boolean },
  language: Language,
): Promise<ExamTopic> {
  const client = requireSupabaseClient(language);
  const { data, error } = await client
    .from('topics')
    .insert({
      user_id: userId,
      subject_id: input.subjectId,
      name: input.name.trim(),
      is_shared: Boolean(input.isShared),
      sort_order: 50,
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapTopic(data);
}

export async function updateTopic(
  id: string,
  input: { name: string },
  language: Language,
): Promise<ExamTopic> {
  const client = requireSupabaseClient(language);
  const { data, error } = await client
    .from('topics')
    .update({ name: input.name.trim() })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return mapTopic(data);
}

export async function deleteTopic(id: string, language: Language): Promise<void> {
  const client = requireSupabaseClient(language);
  const { error } = await client.from('topics').delete().eq('id', id);
  if (error) throw error;
}

export interface QuestionInputPayload {
  subjectId: string;
  topicId: string | null;
  questionText: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation?: string;
  difficulty: QuestionDifficulty;
  source?: string;
  examName?: string;
  sourceType: QuestionSourceType;
  sourcePage?: string;
  isShared?: boolean;
  status?: QuestionStatus;
}

export async function createQuestionsBatch(
  userId: string,
  items: QuestionInputPayload[],
  language: Language,
): Promise<BankQuestion[]> {
  if (items.length === 0) return [];
  const client = requireSupabaseClient(language);
  const rows = items.map((item) => ({
    user_id: userId,
    subject_id: item.subjectId,
    topic_id: item.topicId || null,
    question_text: item.questionText.trim(),
    options: item.options.map((o) => o.trim()),
    correct_index: Math.min(3, Math.max(0, item.correctIndex)),
    explanation: (item.explanation ?? '').trim(),
    difficulty: item.difficulty,
    source: (item.source ?? '').trim(),
    exam_name: (item.examName ?? '').trim(),
    source_type: item.sourceType,
    source_page: (item.sourcePage ?? '').trim(),
    is_shared: Boolean(item.isShared),
    status: item.status ?? 'published',
  }));
  const { data, error } = await client.from('questions').insert(rows).select('*');
  if (error) throw error;
  return (data ?? []).map(mapQuestion);
}

export async function updateQuestion(
  id: string,
  input: QuestionInputPayload,
  language: Language,
): Promise<BankQuestion> {
  const client = requireSupabaseClient(language);
  const { data, error } = await client
    .from('questions')
    .update({
      subject_id: input.subjectId,
      topic_id: input.topicId || null,
      question_text: input.questionText.trim(),
      options: input.options.map((o) => o.trim()),
      correct_index: Math.min(3, Math.max(0, input.correctIndex)),
      explanation: (input.explanation ?? '').trim(),
      difficulty: input.difficulty,
      source: (input.source ?? '').trim(),
      exam_name: (input.examName ?? '').trim(),
      source_page: (input.sourcePage ?? '').trim(),
      status: input.status ?? 'published',
    })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return mapQuestion(data);
}

export async function deleteQuestion(id: string, language: Language): Promise<void> {
  const client = requireSupabaseClient(language);
  const { error } = await client.from('questions').delete().eq('id', id);
  if (error) throw error;
}

export interface SubmitExamPayload {
  title: string;
  subjectId: string | null;
  subjectName: string;
  topicIds: string[];
  topicNames: string[];
  difficulty: QuestionDifficulty | 'all';
  allowedMinutes: number;
  durationSeconds: number;
  startedAt: string;
  items: Array<{
    question: BankQuestion;
    selectedIndex: number | null;
    subjectName: string;
    topicName: string;
  }>;
}

export async function submitExamAttempt(
  userId: string,
  payload: SubmitExamPayload,
  language: Language,
): Promise<{ attempt: ExamAttemptRecord; answers: ExamAnswerRecord[] }> {
  const client = requireSupabaseClient(language);

  const totalQuestions = payload.items.length;
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;

  for (const item of payload.items) {
    if (item.selectedIndex === null) {
      unansweredCount += 1;
    } else if (item.selectedIndex === item.question.correctIndex) {
      correctCount += 1;
    } else {
      wrongCount += 1;
    }
  }

  const score = correctCount;
  const percentage = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 10000) / 100 : 0;

  // Create exam config record
  const examRes = await client
    .from('exams')
    .insert({
      user_id: userId,
      title: payload.title,
      subject_id: payload.subjectId,
      topic_ids: payload.topicIds,
      question_ids: payload.items.map((i) => i.question.id),
      difficulty: payload.difficulty,
      total_questions: totalQuestions,
      duration_minutes: payload.allowedMinutes,
    })
    .select('id')
    .single();

  if (examRes.error) throw examRes.error;

  const attemptRes = await client
    .from('exam_attempts')
    .insert({
      user_id: userId,
      exam_id: examRes.data.id,
      title: payload.title,
      subject_id: payload.subjectId,
      subject_name: payload.subjectName,
      topic_names: payload.topicNames,
      difficulty: payload.difficulty,
      total_questions: totalQuestions,
      correct_count: correctCount,
      wrong_count: wrongCount,
      unanswered_count: unansweredCount,
      score,
      percentage,
      duration_seconds: Math.max(0, Math.round(payload.durationSeconds)),
      allowed_minutes: payload.allowedMinutes,
      started_at: payload.startedAt,
      submitted_at: new Date().toISOString(),
    })
    .select('*')
    .single();

  if (attemptRes.error) throw attemptRes.error;

  const answerRows = payload.items.map((item) => ({
    user_id: userId,
    attempt_id: attemptRes.data.id,
    question_id: item.question.id,
    question_snapshot: {
      questionText: item.question.questionText,
      options: item.question.options,
      explanation: item.question.explanation,
      subjectName: item.subjectName,
      topicName: item.topicName,
      difficulty: item.question.difficulty,
      source: item.question.source,
      examName: item.question.examName,
    },
    selected_index: item.selectedIndex,
    correct_index: item.question.correctIndex,
    is_correct: item.selectedIndex !== null && item.selectedIndex === item.question.correctIndex,
  }));

  const answersRes = await client.from('exam_answers').insert(answerRows).select('*');
  if (answersRes.error) throw answersRes.error;

  return {
    attempt: mapAttempt(attemptRes.data),
    answers: (answersRes.data ?? []).map(mapAnswer),
  };
}

export async function fetchAttemptAnswers(
  attemptId: string,
  language: Language,
): Promise<ExamAnswerRecord[]> {
  const client = requireSupabaseClient(language);
  const { data, error } = await client
    .from('exam_answers')
    .select('*')
    .eq('attempt_id', attemptId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(mapAnswer);
}

export async function deleteExamAttempt(attemptId: string, language: Language): Promise<void> {
  const client = requireSupabaseClient(language);
  const { error } = await client.from('exam_attempts').delete().eq('id', attemptId);
  if (error) throw error;
}

// =====================================================================
// Safe server-side AI MCQ Generation API calls (no API keys in browser)
// =====================================================================

export interface AiGeneratedMcqItem {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  difficulty: QuestionDifficulty;
  sourcePage: string;
}

export interface AiStatusResponse {
  configured: boolean;
  model: string;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }
  return headers;
}

export async function checkAiServerStatus(): Promise<AiStatusResponse> {
  try {
    const res = await fetch('/api/exams/ai-status', { method: 'GET' });
    if (!res.ok) return { configured: false, model: '' };
    const data = (await res.json()) as Partial<AiStatusResponse>;
    return { configured: Boolean(data.configured), model: String(data.model ?? '') };
  } catch {
    return { configured: false, model: '' };
  }
}

export async function generateMcqsFromTextApi(payload: {
  text: string;
  count: number;
  difficulty: QuestionDifficulty;
  subjectName: string;
  topicName: string;
  language: Language;
}): Promise<AiGeneratedMcqItem[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/exams/generate-text', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => null)) as {
    questions?: AiGeneratedMcqItem[];
    error?: string;
    code?: string;
  } | null;

  if (!res.ok) {
    throw new Error(
      data?.error ||
        (payload.language === 'bn'
          ? 'সার্ভার AI API-এ যোগাযোগ করা যায়নি। অনুগ্রহ করে নিশ্চিত করুন সার্ভার চালু আছে এবং GEMINI_API_KEY কনফিগার করা আছে।'
          : 'Failed to reach server-side AI endpoint. Ensure the server is running and GEMINI_API_KEY is configured.'),
    );
  }

  return Array.isArray(data?.questions) ? data.questions : [];
}

export interface PdfPagePayload {
  pageNumber: number;
  text: string;
  imageBase64?: string;
  mimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
}

export async function generateMcqsFromPdfApi(payload: {
  pages: PdfPagePayload[];
  count: number;
  difficulty: QuestionDifficulty;
  subjectName: string;
  topicName: string;
  pageRangeLabel: string;
  language: Language;
}): Promise<AiGeneratedMcqItem[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/exams/generate-pdf', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => null)) as {
    questions?: AiGeneratedMcqItem[];
    error?: string;
  } | null;

  if (!res.ok) {
    throw new Error(
      data?.error ||
        (payload.language === 'bn'
          ? 'সার্ভার PDF/OCR AI API-এ যোগাযোগ করা যায়নি। অনুগ্রহ করে GEMINI_API_KEY কনফিগারেশন যাচাই করুন।'
          : 'Failed to reach server-side PDF/OCR AI endpoint. Verify GEMINI_API_KEY configuration.'),
    );
  }

  return Array.isArray(data?.questions) ? data.questions : [];
}
