import { requireSupabaseClient } from '../lib/supabase';
import type {
  Language,
  NoteItem,
  NoteSubjectItem,
  NoteTopic,
  NoteTopicItem,
  NoteType,
} from '../types/career';
import type { Database, Json } from '../types/supabase';
import { htmlToPlainText, plainTextToRichHtml, sanitizeRichHtml } from '../utils/richText';

type SubjectRow = Database['public']['Tables']['note_subjects']['Row'];
type TopicRow = Database['public']['Tables']['note_topics']['Row'];
type NoteRow = Database['public']['Tables']['notes']['Row'];

export function isNotesSchemaMissing(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null;
  if (!err) return false;
  if (err.code === '42P01' || err.code === 'PGRST205') return true;
  const msg = (err.message ?? '').toLowerCase();
  return (
    msg.includes('could not find the table') &&
    (msg.includes('note_subjects') || msg.includes('note_topics') || msg.includes('notes'))
  );
}

export function formatNotesError(error: unknown, language: Language): string {
  if (isNotesSchemaMissing(error)) {
    return language === 'bn'
      ? 'Supabase-এ My Notes টেবিলগুলো এখনো তৈরি করা হয়নি। অনুগ্রহ করে Supabase SQL Editor-এ 20261231210000_create_notes_module.sql এবং 20261231220000_enhance_notes_cards_and_attachments.sql রান করুন।'
      : 'My Notes tables are missing in Supabase. Please run 20261231210000_create_notes_module.sql and 20261231220000_enhance_notes_cards_and_attachments.sql in Supabase SQL Editor.';
  }
  const code = (error as { code?: string })?.code ?? '';
  const msg =
    error instanceof Error
      ? error.message
      : String((error as { message?: string })?.message ?? '');
  if (code === '42703' || code === 'PGRST204' || msg.toLowerCase().includes('note_type')) {
    return language === 'bn'
      ? 'নতুন My Notes আপডেটের জন্য Supabase SQL Editor-এ 20261231220000_enhance_notes_cards_and_attachments.sql রান করুন।'
      : 'Please run 20261231220000_enhance_notes_cards_and_attachments.sql in Supabase SQL Editor to enable the new My Notes columns.';
  }
  if (msg.toLowerCase().includes('duplicate key')) {
    return language === 'bn'
      ? 'এই নামে ইতিমধ্যেই একটি আইটেম রয়েছে।'
      : 'An item with this name already exists.';
  }
  if (msg.toLowerCase().includes('row-level security')) {
    return language === 'bn'
      ? 'নিরাপত্তা নীতিমালার (RLS) কারণে এই পরিবর্তন অনুমোদিত নয়।'
      : 'Permission denied by Row Level Security (RLS).';
  }
  return msg || (language === 'bn' ? 'অজানা ত্রুটি ঘটেছে।' : 'An unexpected error occurred.');
}

function mapSubject(row: SubjectRow): NoteSubjectItem {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTopic(row: TopicRow): NoteTopicItem {
  return {
    id: row.id,
    userId: row.user_id,
    subjectId: row.subject_id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeNoteTopics(raw: Json): NoteTopic[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
      const obj = item as { id?: unknown; label?: unknown; createdAt?: unknown };
      if (typeof obj.id !== 'string' || typeof obj.label !== 'string') return null;
      return {
        id: obj.id,
        label: obj.label,
        createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
      };
    })
    .filter((item): item is NoteTopic => Boolean(item));
}

function normalizeNoteType(raw: unknown): NoteType {
  if (raw === 'image' || raw === 'pdf') return raw;
  return 'text';
}

function mapNote(row: NoteRow): NoteItem {
  const safeHtml = sanitizeRichHtml(row.content_html || plainTextToRichHtml(row.content || ''));
  const plain = (row.content || '').trim() || htmlToPlainText(safeHtml);
  const fav = Boolean(row.is_favorite || row.pinned);

  return {
    id: row.id,
    origin: 'user',
    subjectId: row.subject_id,
    topicId: row.topic_id,
    noteType: normalizeNoteType((row as { note_type?: unknown }).note_type),
    title: row.title ?? '',
    category: row.category ?? '',
    content: plain,
    contentHtml: safeHtml,
    isFavorite: fav,
    pinned: fav,
    topics: normalizeNoteTopics(row.topics),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function fetchAllNotesData(userId: string, language: Language) {
  const client = requireSupabaseClient(language);
  const [subjectsRes, topicsRes, notesRes] = await Promise.all([
    client.from('note_subjects').select('*').eq('user_id', userId).order('name', { ascending: true }),
    client.from('note_topics').select('*').eq('user_id', userId).order('name', { ascending: true }),
    client
      .from('notes')
      .select('*')
      .eq('user_id', userId)
      .order('is_favorite', { ascending: false })
      .order('updated_at', { ascending: false }),
  ]);

  if (subjectsRes.error) throw subjectsRes.error;
  if (topicsRes.error) throw topicsRes.error;
  if (notesRes.error) throw notesRes.error;

  return {
    subjects: (subjectsRes.data ?? []).map(mapSubject),
    topics: (topicsRes.data ?? []).map(mapTopic),
    notes: (notesRes.data ?? []).map(mapNote),
  };
}

export async function createNoteSubject(
  userId: string,
  name: string,
  language: Language,
): Promise<NoteSubjectItem> {
  const client = requireSupabaseClient(language);
  const { data, error } = await client
    .from('note_subjects')
    .insert({ user_id: userId, name: name.trim() })
    .select('*')
    .single();
  if (error) throw error;
  return mapSubject(data);
}

export async function updateNoteSubject(
  userId: string,
  id: string,
  name: string,
  language: Language,
): Promise<NoteSubjectItem> {
  const client = requireSupabaseClient(language);
  const { data, error } = await client
    .from('note_subjects')
    .update({ name: name.trim() })
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error) throw error;
  return mapSubject(data);
}

export async function deleteNoteSubject(
  userId: string,
  id: string,
  language: Language,
): Promise<void> {
  const client = requireSupabaseClient(language);
  const { error } = await client
    .from('note_subjects')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function createNoteTopic(
  userId: string,
  subjectId: string,
  name: string,
  language: Language,
): Promise<NoteTopicItem> {
  const client = requireSupabaseClient(language);
  const { data, error } = await client
    .from('note_topics')
    .insert({ user_id: userId, subject_id: subjectId, name: name.trim() })
    .select('*')
    .single();
  if (error) throw error;
  return mapTopic(data);
}

export async function updateNoteTopic(
  userId: string,
  id: string,
  name: string,
  language: Language,
): Promise<NoteTopicItem> {
  const client = requireSupabaseClient(language);
  const { data, error } = await client
    .from('note_topics')
    .update({ name: name.trim() })
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error) throw error;
  return mapTopic(data);
}

export async function deleteNoteTopic(
  userId: string,
  id: string,
  language: Language,
): Promise<void> {
  const client = requireSupabaseClient(language);
  const { error } = await client
    .from('note_topics')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

export interface CreateNoteInput {
  subjectId?: string | null;
  topicId?: string | null;
  noteType?: NoteType;
  title: string;
  category?: string;
  contentHtml?: string;
  isFavorite?: boolean;
  topics?: NoteTopic[];
}

function isMissingNoteTypeColumn(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null;
  if (!err) return false;
  const msg = (err.message ?? '').toLowerCase();
  return (
    (err.code === '42703' || err.code === 'PGRST204') &&
    msg.includes('note_type')
  );
}

export async function createNoteRecord(
  userId: string,
  input: CreateNoteInput,
  language: Language,
): Promise<NoteItem> {
  const client = requireSupabaseClient(language);
  const safeHtml = sanitizeRichHtml(input.contentHtml ?? '');
  const plain = htmlToPlainText(safeHtml);
  const fav = Boolean(input.isFavorite);
  const noteType = input.noteType ?? 'text';

  const baseInsert = {
    user_id: userId,
    subject_id: input.subjectId || null,
    topic_id: input.topicId || null,
    title: input.title,
    category: (input.category ?? '').trim(),
    content: plain,
    content_html: safeHtml,
    is_favorite: fav,
    pinned: fav,
    topics: (input.topics ?? []) as unknown as Json,
  };

  let { data, error } = await client
    .from('notes')
    .insert({ ...baseInsert, note_type: noteType })
    .select('*')
    .single();

  // Fallback if user has not yet applied 20261231220000_enhance_notes_cards_and_attachments.sql
  if (error && isMissingNoteTypeColumn(error)) {
    const retry = await client.from('notes').insert(baseInsert).select('*').single();
    data = retry.data;
    error = retry.error;
    if (!error && data) {
      return { ...mapNote(data), noteType };
    }
  }

  if (error || !data) throw error ?? new Error('Failed to create note.');
  return mapNote(data);
}

export interface UpdateNoteInput {
  subjectId?: string | null;
  topicId?: string | null;
  noteType?: NoteType;
  title?: string;
  category?: string;
  contentHtml?: string;
  isFavorite?: boolean;
  topics?: NoteTopic[];
}

export async function updateNoteRecord(
  userId: string,
  noteId: string,
  patch: UpdateNoteInput,
  language: Language,
): Promise<NoteItem> {
  const client = requireSupabaseClient(language);
  const dbPatch: Database['public']['Tables']['notes']['Update'] = {};

  if (patch.subjectId !== undefined) dbPatch.subject_id = patch.subjectId || null;
  if (patch.topicId !== undefined) dbPatch.topic_id = patch.topicId || null;
  if (patch.noteType !== undefined) dbPatch.note_type = patch.noteType;
  if (patch.title !== undefined) dbPatch.title = patch.title;
  if (patch.category !== undefined) dbPatch.category = patch.category.trim();
  if (patch.contentHtml !== undefined) {
    const safeHtml = sanitizeRichHtml(patch.contentHtml);
    dbPatch.content_html = safeHtml;
    dbPatch.content = htmlToPlainText(safeHtml);
  }
  if (patch.isFavorite !== undefined) {
    dbPatch.is_favorite = Boolean(patch.isFavorite);
    dbPatch.pinned = Boolean(patch.isFavorite);
  }
  if (patch.topics !== undefined) {
    dbPatch.topics = patch.topics as unknown as Json;
  }

  let { data, error } = await client
    .from('notes')
    .update(dbPatch)
    .eq('id', noteId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error && isMissingNoteTypeColumn(error) && 'note_type' in dbPatch) {
    const fallbackPatch = { ...dbPatch };
    delete fallbackPatch.note_type;
    const retry = await client
      .from('notes')
      .update(fallbackPatch)
      .eq('id', noteId)
      .eq('user_id', userId)
      .select('*')
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) throw error ?? new Error('Failed to update note.');
  return mapNote(data);
}

export async function deleteNoteRecord(
  userId: string,
  noteId: string,
  language: Language,
): Promise<void> {
  const client = requireSupabaseClient(language);
  const { error } = await client
    .from('notes')
    .delete()
    .eq('id', noteId)
    .eq('user_id', userId);
  if (error) throw error;
}
