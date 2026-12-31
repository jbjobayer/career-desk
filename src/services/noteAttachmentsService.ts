import { requireSupabaseClient } from '../lib/supabase';
import type {
  Language,
  NoteAttachment,
  SupportedAttachmentMime,
} from '../types/career';
import type { Database } from '../types/supabase';

export const NOTE_ATTACHMENTS_BUCKET = 'note-attachments';
export const MAX_ATTACHMENT_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_ATTACHMENT_SIZE_MB = 15;
export const SIGNED_URL_TTL_SECONDS = 3600; // 1 hour

export const SUPPORTED_ATTACHMENT_MIMES: readonly SupportedAttachmentMime[] = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
];

export const ATTACHMENT_ACCEPT_ATTR =
  'application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp';

const EXTENSION_TO_MIME: Record<string, SupportedAttachmentMime> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const MIME_TO_EXTENSION: Record<SupportedAttachmentMime, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export interface AttachmentResult<T> {
  data: T | null;
  error: string | null;
  missingSetup?: boolean;
  cancelled?: boolean;
}

const SELECT_COLUMNS =
  'id, user_id, note_id, subject_id, topic_id, topic_label, file_name, storage_path, file_type, file_size, page_count, created_at, updated_at';

const LEGACY_SELECT_COLUMNS =
  'id, user_id, note_id, topic_id, topic_label, file_name, storage_path, file_type, file_size, created_at, updated_at';

function getSupabasePublicEndpoint(): { url: string; anonKey: string } {
  const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const anonKey = (
    import.meta.env.VITE_SUPABASE_ANON_KEY ??
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
    ''
  ).trim();
  return { url, anonKey };
}

export function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatFileSize(bytes: number, language: Language): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) {
    return language === 'bn' ? `${safe} B` : `${safe} B`;
  }
  const kb = safe / 1024;
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 2 : 1)} MB`;
}

export function getAttachmentExtensionLabel(mime: SupportedAttachmentMime, fileName: string): string {
  if (mime === 'application/pdf') return 'PDF';
  if (mime === 'image/png') return 'PNG';
  if (mime === 'image/webp') return 'WEBP';
  const ext = fileName.split('.').pop()?.toUpperCase();
  if (ext === 'JPEG') return 'JPEG';
  return 'JPG';
}

function getFileExtension(fileName: string): string {
  const parts = fileName.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function detectMimeByMagicBytes(bytes: Uint8Array): SupportedAttachmentMime | null {
  if (bytes.length >= 5) {
    // %PDF-
    if (
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d
    ) {
      return 'application/pdf';
    }
  }
  if (bytes.length >= 3) {
    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
  }
  if (bytes.length >= 8) {
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return 'image/png';
    }
  }
  if (bytes.length >= 12) {
    // WEBP: RIFF....WEBP
    if (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
  }
  return null;
}

export async function validateAttachmentFile(
  file: File,
  language: Language,
): Promise<{ valid: true; mime: SupportedAttachmentMime } | { valid: false; error: string }> {
  const isBn = language === 'bn';

  if (file.size <= 0) {
    return {
      valid: false,
      error: isBn
        ? `"${file.name}" ফাইলটি খালি।`
        : `"${file.name}" is empty.`,
    };
  }

  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return {
      valid: false,
      error: isBn
        ? `"${file.name}" ফাইলের সাইজ ${MAX_ATTACHMENT_SIZE_MB} MB সীমা অতিক্রম করেছে।`
        : `"${file.name}" exceeds the ${MAX_ATTACHMENT_SIZE_MB} MB limit.`,
    };
  }

  const ext = getFileExtension(file.name);
  const mimeFromExt = EXTENSION_TO_MIME[ext] ?? null;
  const mimeFromBrowser = (SUPPORTED_ATTACHMENT_MIMES as readonly string[]).includes(file.type)
    ? (file.type as SupportedAttachmentMime)
    : null;

  if (!mimeFromExt && !mimeFromBrowser) {
    return {
      valid: false,
      error: isBn
        ? `"${file.name}" সমর্থিত নয়। শুধুমাত্র PDF, JPG, JPEG, PNG বা WEBP আপলোড করা যাবে।`
        : `"${file.name}" is not supported. Only PDF, JPG, JPEG, PNG, or WEBP files are allowed.`,
    };
  }

  // Verify actual file header bytes to reject disguised or corrupted files.
  let headerMime: SupportedAttachmentMime | null = null;
  try {
    const headerBuffer = await file.slice(0, 16).arrayBuffer();
    headerMime = detectMimeByMagicBytes(new Uint8Array(headerBuffer));
  } catch {
    headerMime = null;
  }

  if (!headerMime) {
    return {
      valid: false,
      error: isBn
        ? `"${file.name}" ফাইলটি বৈধ PDF বা ছবি হিসেবে শনাক্ত করা যায়নি।`
        : `"${file.name}" could not be verified as a valid PDF or image.`,
    };
  }

  return { valid: true, mime: headerMime };
}

function sanitizePathSegment(value: string, fallback: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

function buildUniqueFileId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function buildStoragePath(
  userId: string,
  noteId: string,
  topicId: string,
  mime: SupportedAttachmentMime,
): string {
  const safeNote = sanitizePathSegment(noteId, 'note');
  const safeTopic = sanitizePathSegment(topicId, 'general');
  const ext = MIME_TO_EXTENSION[mime];
  return `${userId}/${safeNote}/${safeTopic}/${buildUniqueFileId()}.${ext}`;
}

function normalizeRow(row: Record<string, unknown>): NoteAttachment {
  const rawMime = typeof row.file_type === 'string' ? row.file_type : 'application/pdf';
  const fileType = (SUPPORTED_ATTACHMENT_MIMES as readonly string[]).includes(rawMime)
    ? (rawMime as SupportedAttachmentMime)
    : 'application/pdf';
  const rawPageCount = row.page_count;
  const parsedPageCount =
    typeof rawPageCount === 'number' && Number.isFinite(rawPageCount) && rawPageCount > 0
      ? Math.round(rawPageCount)
      : null;

  return {
    id: String(row.id ?? ''),
    userId: String(row.user_id ?? ''),
    noteId: String(row.note_id ?? ''),
    subjectId: typeof row.subject_id === 'string' && row.subject_id.trim() ? row.subject_id.trim() : null,
    topicId: typeof row.topic_id === 'string' && row.topic_id.trim() ? row.topic_id.trim() : 'general',
    topicLabel:
      typeof row.topic_label === 'string' && row.topic_label.trim()
        ? row.topic_label.trim()
        : 'সাধারণ',
    fileName: typeof row.file_name === 'string' ? row.file_name : 'document',
    storagePath: typeof row.storage_path === 'string' ? row.storage_path : '',
    fileType,
    fileSize: Math.max(0, Number(row.file_size) || 0),
    pageCount: parsedPageCount,
    createdAt: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : new Date().toISOString(),
  };
}

function isMissingOptionalAttachmentColumns(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null;
  if (!err) return false;
  const msg = (err.message ?? '').toLowerCase();
  return (
    (err.code === '42703' || err.code === 'PGRST204') &&
    (msg.includes('subject_id') || msg.includes('page_count'))
  );
}

function mapAttachmentError(
  error: unknown,
  language: Language,
): { message: string; missingSetup: boolean } {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code ?? '')
      : '';
  const statusCode =
    typeof error === 'object' && error !== null && 'statusCode' in error
      ? String((error as { statusCode?: string | number }).statusCode ?? '')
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
    (lower.includes('note_attachments') &&
      (lower.includes('does not exist') ||
        lower.includes('not found') ||
        lower.includes('schema cache')));

  const missingBucket =
    lower.includes('bucket not found') ||
    (lower.includes('note-attachments') && lower.includes('not found'));

  const missingSetup = missingTable || missingBucket;
  const isBn = language === 'bn';

  if (missingSetup) {
    return {
      missingSetup: true,
      message: isBn
        ? 'Supabase-এ note_attachments টেবিল বা note-attachments Storage Bucket এখনো তৈরি করা হয়নি। supabase/migrations/20261231150000_create_note_attachments.sql ফাইলটি Supabase SQL Editor-এ রান করুন।'
        : 'The note_attachments table or note-attachments Storage bucket is not set up yet. Run supabase/migrations/20261231150000_create_note_attachments.sql in the Supabase SQL Editor.',
    };
  }

  if (
    code === '42501' ||
    statusCode === '403' ||
    lower.includes('row-level security') ||
    lower.includes('permission denied') ||
    lower.includes('not authorized')
  ) {
    return {
      missingSetup: false,
      message: isBn
        ? 'নিরাপত্তা নীতির কারণে এই ফাইলে অনুমতি পাওয়া যায়নি। অনুগ্রহ করে পুনরায় লগইন করুন বা Storage RLS Policy যাচাই করুন।'
        : 'Permission denied by security policy. Please sign in again or check your Storage RLS policies.',
    };
  }

  if (lower.includes('payload too large') || lower.includes('maximum allowed size') || statusCode === '413') {
    return {
      missingSetup: false,
      message: isBn
        ? `ফাইলের সাইজ ${MAX_ATTACHMENT_SIZE_MB} MB সীমার চেয়ে বড়।`
        : `File exceeds the ${MAX_ATTACHMENT_SIZE_MB} MB upload limit.`,
    };
  }

  if (lower.includes('mime') && lower.includes('not supported')) {
    return {
      missingSetup: false,
      message: isBn
        ? 'এই ফাইল ফরম্যাট সমর্থিত নয়। শুধুমাত্র PDF, JPG, JPEG, PNG বা WEBP আপলোড করুন।'
        : 'Unsupported file format. Upload only PDF, JPG, JPEG, PNG, or WEBP files.',
    };
  }

  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return {
      missingSetup: false,
      message: isBn
        ? 'Supabase-এর সাথে সংযোগ করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
        : 'Could not connect to Supabase. Please check your internet connection and retry.',
    };
  }

  return {
    missingSetup: false,
    message: isBn
      ? raw
        ? `ফাইল প্রক্রিয়াকরণে সমস্যা হয়েছে: ${raw}`
        : 'ফাইল লোড বা আপলোড করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
      : raw || 'Could not load or upload attachment. Please try again.',
  };
}

export async function fetchUserNoteAttachments(
  userId: string,
  language: Language,
  noteId?: string,
): Promise<AttachmentResult<NoteAttachment[]>> {
  try {
    const client = requireSupabaseClient(language);
    let query = client
      .from('note_attachments')
      .select(SELECT_COLUMNS)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (noteId) {
      query = query.eq('note_id', noteId);
    }

    let { data, error } = await query;
    if (error && isMissingOptionalAttachmentColumns(error)) {
      let legacyQuery = client
        .from('note_attachments')
        .select(LEGACY_SELECT_COLUMNS)
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      if (noteId) {
        legacyQuery = legacyQuery.eq('note_id', noteId);
      }
      const retry = await legacyQuery;
      data = retry.data as typeof data;
      error = retry.error;
    }

    if (error) {
      const mapped = mapAttachmentError(error, language);
      return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
    }

    const rows = Array.isArray(data) ? data : [];
    return {
      data: rows.map((row) => normalizeRow(row as unknown as Record<string, unknown>)),
      error: null,
    };
  } catch (err) {
    const mapped = mapAttachmentError(err, language);
    return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
  }
}

export interface UploadNoteAttachmentParams {
  userId: string;
  accessToken: string;
  noteId: string;
  subjectId?: string | null;
  topicId: string;
  topicLabel: string;
  file: File;
  customFileName?: string;
  pageCount?: number | null;
  language: Language;
  onProgress?: (percent: number) => void;
  onRegisterCancel?: (cancelFn: () => void) => void;
}

function encodeStorageObjectPath(path: string): string {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export async function uploadNoteAttachment({
  userId,
  accessToken,
  noteId,
  subjectId = null,
  topicId,
  topicLabel,
  file,
  customFileName,
  pageCount = null,
  language,
  onProgress,
  onRegisterCancel,
}: UploadNoteAttachmentParams): Promise<AttachmentResult<NoteAttachment>> {
  const validation = await validateAttachmentFile(file, language);
  if (!validation.valid) {
    return { data: null, error: validation.error };
  }

  const { url: supabaseUrl, anonKey } = getSupabasePublicEndpoint();
  if (!supabaseUrl || !anonKey) {
    return {
      data: null,
      error:
        language === 'bn'
          ? 'Supabase কনফিগারেশন পাওয়া যায়নি।'
          : 'Supabase configuration is missing.',
    };
  }

  const storagePath = buildStoragePath(userId, noteId, topicId, validation.mime);
  const uploadUrl = `${supabaseUrl}/storage/v1/object/${encodeURIComponent(
    NOTE_ATTACHMENTS_BUCKET,
  )}/${encodeStorageObjectPath(storagePath)}`;

  // Step 1: Upload binary directly via XHR for real byte progress & instant Cancel.
  const uploadOutcome = await new Promise<{
    ok: boolean;
    cancelled?: boolean;
    status?: number;
    errorMessage?: string;
  }>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', uploadUrl, true);
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    xhr.setRequestHeader('apikey', anonKey);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.setRequestHeader('Content-Type', validation.mime);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ ok: true, status: xhr.status });
        return;
      }
      let serverMsg = '';
      try {
        const parsed = JSON.parse(xhr.responseText) as { message?: string; error?: string };
        serverMsg = parsed.message || parsed.error || '';
      } catch {
        serverMsg = xhr.statusText || '';
      }
      resolve({ ok: false, status: xhr.status, errorMessage: serverMsg });
    };

    xhr.onerror = () => {
      resolve({ ok: false, errorMessage: 'network error' });
    };

    xhr.onabort = () => {
      resolve({ ok: false, cancelled: true });
    };

    onRegisterCancel?.(() => {
      xhr.abort();
    });

    xhr.send(file);
  });

  if (uploadOutcome.cancelled) {
    return {
      data: null,
      cancelled: true,
      error: language === 'bn' ? 'আপলোড বাতিল করা হয়েছে।' : 'Upload cancelled.',
    };
  }

  if (!uploadOutcome.ok) {
    const mapped = mapAttachmentError(
      { statusCode: uploadOutcome.status, message: uploadOutcome.errorMessage },
      language,
    );
    return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
  }

  // Step 2: Persist metadata record in PostgreSQL. Clean up Storage object on failure.
  try {
    const client = requireSupabaseClient(language);
    const resolvedName = (customFileName ?? file.name).trim() || file.name.trim() || 'attachment';
    const baseInsert = {
      user_id: userId,
      note_id: noteId,
      topic_id: topicId,
      topic_label: topicLabel.trim() || 'সাধারণ',
      file_name: resolvedName,
      storage_path: storagePath,
      file_type: validation.mime,
      file_size: file.size,
    };

    let { data, error } = await client
      .from('note_attachments')
      .insert({
        ...baseInsert,
        subject_id: subjectId || null,
        page_count: pageCount && pageCount > 0 ? Math.round(pageCount) : null,
      })
      .select(SELECT_COLUMNS)
      .single();

    if (error && isMissingOptionalAttachmentColumns(error)) {
      const retry = await client
        .from('note_attachments')
        .insert(baseInsert)
        .select(LEGACY_SELECT_COLUMNS)
        .single();
      data = retry.data as typeof data;
      error = retry.error;
    }

    if (error) {
      await client.storage.from(NOTE_ATTACHMENTS_BUCKET).remove([storagePath]).catch(() => {});
      const mapped = mapAttachmentError(error, language);
      return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
    }

    onProgress?.(100);
    return {
      data: normalizeRow(data as unknown as Record<string, unknown>),
      error: null,
    };
  } catch (err) {
    try {
      const client = requireSupabaseClient(language);
      await client.storage.from(NOTE_ATTACHMENTS_BUCKET).remove([storagePath]);
    } catch {
      // Best-effort cleanup
    }
    const mapped = mapAttachmentError(err, language);
    return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
  }
}

export async function renameNoteAttachment(
  userId: string,
  attachmentId: string,
  fileName: string,
  language: Language,
): Promise<AttachmentResult<NoteAttachment>> {
  try {
    const client = requireSupabaseClient(language);
    const cleaned = fileName.trim();
    if (!cleaned) {
      return {
        data: null,
        error: language === 'bn' ? 'ফাইলের নাম খালি রাখা যাবে না।' : 'File name cannot be empty.',
      };
    }

    let { data, error } = await client
      .from('note_attachments')
      .update({ file_name: cleaned })
      .eq('id', attachmentId)
      .eq('user_id', userId)
      .select(SELECT_COLUMNS)
      .single();

    if (error && isMissingOptionalAttachmentColumns(error)) {
      const retry = await client
        .from('note_attachments')
        .update({ file_name: cleaned })
        .eq('id', attachmentId)
        .eq('user_id', userId)
        .select(LEGACY_SELECT_COLUMNS)
        .single();
      data = retry.data as typeof data;
      error = retry.error;
    }

    if (error || !data) {
      const mapped = mapAttachmentError(error ?? new Error('Rename failed'), language);
      return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
    }

    return {
      data: normalizeRow(data as unknown as Record<string, unknown>),
      error: null,
    };
  } catch (err) {
    const mapped = mapAttachmentError(err, language);
    return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
  }
}

export async function syncAttachmentsForNote(
  userId: string,
  noteId: string,
  patch: { subjectId?: string | null; topicId?: string; topicLabel?: string },
  language: Language,
): Promise<void> {
  try {
    const client = requireSupabaseClient(language);
    const updatePayload: Database['public']['Tables']['note_attachments']['Update'] = {};
    if (patch.subjectId !== undefined) updatePayload.subject_id = patch.subjectId || null;
    if (patch.topicId !== undefined) updatePayload.topic_id = patch.topicId || 'general';
    if (patch.topicLabel !== undefined) updatePayload.topic_label = patch.topicLabel || 'সাধারণ';
    if (Object.keys(updatePayload).length === 0) return;

    const { error } = await client
      .from('note_attachments')
      .update(updatePayload)
      .eq('user_id', userId)
      .eq('note_id', noteId);

    if (error && isMissingOptionalAttachmentColumns(error) && 'subject_id' in updatePayload) {
      const fallback: Database['public']['Tables']['note_attachments']['Update'] = {
        ...updatePayload,
      };
      delete fallback.subject_id;
      if (Object.keys(fallback).length > 0) {
        await client
          .from('note_attachments')
          .update(fallback)
          .eq('user_id', userId)
          .eq('note_id', noteId);
      }
    }
  } catch {
    // Non-blocking sync
  }
}

export async function syncAttachmentsForTopicRename(
  userId: string,
  topicId: string,
  topicLabel: string,
  language: Language,
): Promise<void> {
  try {
    const client = requireSupabaseClient(language);
    await client
      .from('note_attachments')
      .update({ topic_label: topicLabel.trim() || 'সাধারণ' })
      .eq('user_id', userId)
      .eq('topic_id', topicId);
  } catch {
    // Non-blocking sync
  }
}

export async function createAttachmentSignedUrl(
  storagePath: string,
  language: Language,
): Promise<AttachmentResult<string>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client.storage
      .from(NOTE_ATTACHMENTS_BUCKET)
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

    if (error || !data?.signedUrl) {
      const mapped = mapAttachmentError(error ?? new Error('Signed URL unavailable'), language);
      return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
    }

    if (!isSafeHttpUrl(data.signedUrl)) {
      return {
        data: null,
        error: language === 'bn' ? 'অবৈধ ফাইল লিংক পাওয়া গেছে।' : 'Invalid signed URL returned.',
      };
    }

    return { data: data.signedUrl, error: null };
  } catch (err) {
    const mapped = mapAttachmentError(err, language);
    return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
  }
}

export async function createAttachmentSignedUrlsBatch(
  storagePaths: string[],
  language: Language,
): Promise<Record<string, string>> {
  if (storagePaths.length === 0) return {};
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client.storage
      .from(NOTE_ATTACHMENTS_BUCKET)
      .createSignedUrls(storagePaths, SIGNED_URL_TTL_SECONDS);

    if (error || !Array.isArray(data)) return {};

    const urlMap: Record<string, string> = {};
    for (const item of data) {
      if (item.path && item.signedUrl && !item.error && isSafeHttpUrl(item.signedUrl)) {
        urlMap[item.path] = item.signedUrl;
      }
    }
    return urlMap;
  } catch {
    return {};
  }
}

export async function downloadNoteAttachment(
  attachment: NoteAttachment,
  language: Language,
): Promise<AttachmentResult<boolean>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client.storage
      .from(NOTE_ATTACHMENTS_BUCKET)
      .download(attachment.storagePath);

    if (error || !data) {
      const mapped = mapAttachmentError(error ?? new Error('Download failed'), language);
      return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
    }

    const blobUrl = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = attachment.fileName || 'download';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);

    return { data: true, error: null };
  } catch (err) {
    const mapped = mapAttachmentError(err, language);
    return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
  }
}

export async function deleteNoteAttachment(
  userId: string,
  attachment: NoteAttachment,
  language: Language,
): Promise<AttachmentResult<boolean>> {
  try {
    const client = requireSupabaseClient(language);

    // Delete file from Storage first (ignore if object was already removed).
    const { error: storageError } = await client.storage
      .from(NOTE_ATTACHMENTS_BUCKET)
      .remove([attachment.storagePath]);

    if (
      storageError &&
      !storageError.message.toLowerCase().includes('not found')
    ) {
      const mapped = mapAttachmentError(storageError, language);
      return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
    }

    const { error: dbError } = await client
      .from('note_attachments')
      .delete()
      .eq('id', attachment.id)
      .eq('user_id', userId);

    if (dbError) {
      const mapped = mapAttachmentError(dbError, language);
      return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
    }

    return { data: true, error: null };
  } catch (err) {
    const mapped = mapAttachmentError(err, language);
    return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
  }
}

export async function deleteAllNoteAttachments(
  userId: string,
  noteId: string,
  language: Language,
): Promise<void> {
  try {
    const listRes = await fetchUserNoteAttachments(userId, language, noteId);
    if (!listRes.data || listRes.data.length === 0) return;
    const client = requireSupabaseClient(language);
    const paths = listRes.data.map((item) => item.storagePath).filter(Boolean);
    if (paths.length > 0) {
      await client.storage.from(NOTE_ATTACHMENTS_BUCKET).remove(paths);
    }
    await client
      .from('note_attachments')
      .delete()
      .eq('user_id', userId)
      .eq('note_id', noteId);
  } catch {
    // Best-effort cleanup when parent note is removed
  }
}
