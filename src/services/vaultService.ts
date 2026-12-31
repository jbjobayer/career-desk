import { requireSupabaseClient } from '../lib/supabase';
import type {
  Language,
  NoteAttachment,
  NoteTopic,
  NoteType,
  SupportedAttachmentMime,
  VaultAttachment,
  VaultFolderItem,
  VaultItem,
  VaultTopicItem,
} from '../types/career';
import type { Database, Json } from '../types/supabase';
import { htmlToPlainText, plainTextToRichHtml, sanitizeRichHtml } from '../utils/richText';
import {
  MAX_ATTACHMENT_SIZE_MB,
  SIGNED_URL_TTL_SECONDS,
  SUPPORTED_ATTACHMENT_MIMES,
  isSafeHttpUrl,
  validateAttachmentFile,
  type AttachmentResult,
} from './noteAttachmentsService';

export const VAULT_ATTACHMENTS_BUCKET = 'vault-attachments';

type FolderRow = Database['public']['Tables']['vault_folders']['Row'];
type TopicRow = Database['public']['Tables']['vault_topics']['Row'];
type ItemRow = Database['public']['Tables']['vault_items']['Row'];
type AttachmentRow = Database['public']['Tables']['vault_attachments']['Row'];

const MIME_TO_EXTENSION: Record<SupportedAttachmentMime, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function getSupabasePublicEndpoint(): { url: string; anonKey: string } {
  const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const anonKey = (
    import.meta.env.VITE_SUPABASE_ANON_KEY ??
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
    ''
  ).trim();
  return { url, anonKey };
}

export function isVaultSchemaMissing(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null;
  if (!err) return false;
  if (err.code === '42P01' || err.code === 'PGRST205') return true;
  const msg = (err.message ?? '').toLowerCase();
  return (
    (msg.includes('could not find the table') || msg.includes('does not exist')) &&
    (msg.includes('vault_folders') ||
      msg.includes('vault_topics') ||
      msg.includes('vault_items') ||
      msg.includes('vault_attachments') ||
      msg.includes('vault-attachments'))
  );
}

export function formatVaultError(error: unknown, language: Language): string {
  if (isVaultSchemaMissing(error)) {
    return language === 'bn'
      ? 'Supabase-এ "আমার প্রয়োজনীয় তথ্য" টেবিল বা Bucket এখনো তৈরি হয়নি। অনুগ্রহ করে Supabase SQL Editor-এ supabase/migrations/20261231230000_create_personal_vault_module.sql ফাইলটি রান করুন।'
      : 'My Important Info tables or Storage bucket are not set up yet. Please run supabase/migrations/20261231230000_create_personal_vault_module.sql in Supabase SQL Editor.';
  }
  const msg =
    error instanceof Error
      ? error.message
      : String((error as { message?: string })?.message ?? '');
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

function normalizeTopics(raw: Json): NoteTopic[] {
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

function normalizeItemType(raw: unknown): NoteType {
  if (raw === 'image' || raw === 'pdf') return raw;
  return 'text';
}

function mapFolder(row: FolderRow): VaultFolderItem {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTopic(row: TopicRow): VaultTopicItem {
  return {
    id: row.id,
    userId: row.user_id,
    folderId: row.folder_id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapItem(row: ItemRow): VaultItem {
  const safeHtml = sanitizeRichHtml(row.content_html || plainTextToRichHtml(row.content || ''));
  const plain = (row.content || '').trim() || htmlToPlainText(safeHtml);
  const fav = Boolean(row.is_favorite);

  return {
    id: row.id,
    origin: 'user',
    folderId: row.folder_id,
    topicId: row.topic_id,
    itemType: normalizeItemType(row.item_type),
    title: row.title ?? '',
    category: row.category ?? '',
    content: plain,
    contentHtml: safeHtml,
    isFavorite: fav,
    expiryDate: row.expiry_date ?? undefined,
    topics: normalizeTopics(row.topics),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAttachment(row: AttachmentRow): VaultAttachment {
  const fileType = (SUPPORTED_ATTACHMENT_MIMES as readonly string[]).includes(row.file_type)
    ? (row.file_type as SupportedAttachmentMime)
    : 'application/pdf';
  return {
    id: row.id,
    userId: row.user_id,
    itemId: row.item_id,
    folderId: row.folder_id,
    topicId: row.topic_id || 'general',
    topicLabel: row.topic_label || 'সাধারণ',
    fileName: row.file_name || 'document',
    storagePath: row.storage_path || '',
    fileType,
    fileSize: Math.max(0, Number(row.file_size) || 0),
    pageCount:
      typeof row.page_count === 'number' && Number.isFinite(row.page_count) && row.page_count > 0
        ? Math.round(row.page_count)
        : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Adapts a VaultAttachment to the viewer-compatible attachment shape.
 */
export function toViewerAttachment(att: VaultAttachment): NoteAttachment {
  return {
    id: att.id,
    userId: att.userId,
    noteId: att.itemId,
    subjectId: att.folderId,
    topicId: att.topicId,
    topicLabel: att.topicLabel,
    fileName: att.fileName,
    storagePath: att.storagePath,
    fileType: att.fileType,
    fileSize: att.fileSize,
    pageCount: att.pageCount,
    createdAt: att.createdAt,
    updatedAt: att.updatedAt,
  };
}

export async function fetchAllVaultData(userId: string, language: Language) {
  const client = requireSupabaseClient(language);
  const [foldersRes, topicsRes, itemsRes, attachmentsRes] = await Promise.all([
    client.from('vault_folders').select('*').eq('user_id', userId).order('name', { ascending: true }),
    client.from('vault_topics').select('*').eq('user_id', userId).order('name', { ascending: true }),
    client
      .from('vault_items')
      .select('*')
      .eq('user_id', userId)
      .order('is_favorite', { ascending: false })
      .order('updated_at', { ascending: false }),
    client
      .from('vault_attachments')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ]);

  if (foldersRes.error) throw foldersRes.error;
  if (topicsRes.error) throw topicsRes.error;
  if (itemsRes.error) throw itemsRes.error;
  if (attachmentsRes.error) throw attachmentsRes.error;

  return {
    folders: (foldersRes.data ?? []).map(mapFolder),
    topics: (topicsRes.data ?? []).map(mapTopic),
    items: (itemsRes.data ?? []).map(mapItem),
    attachments: (attachmentsRes.data ?? []).map(mapAttachment),
  };
}

export async function fetchUserVaultAttachments(
  userId: string,
  language: Language,
  itemId?: string,
): Promise<AttachmentResult<VaultAttachment[]>> {
  try {
    const client = requireSupabaseClient(language);
    let query = client
      .from('vault_attachments')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (itemId) query = query.eq('item_id', itemId);

    const { data, error } = await query;
    if (error) {
      return {
        data: null,
        error: formatVaultError(error, language),
        missingSetup: isVaultSchemaMissing(error),
      };
    }
    return {
      data: (data ?? []).map(mapAttachment),
      error: null,
    };
  } catch (err) {
    return {
      data: null,
      error: formatVaultError(err, language),
      missingSetup: isVaultSchemaMissing(err),
    };
  }
}

export async function createVaultFolder(
  userId: string,
  name: string,
  language: Language,
): Promise<VaultFolderItem> {
  const client = requireSupabaseClient(language);
  const { data, error } = await client
    .from('vault_folders')
    .insert({ user_id: userId, name: name.trim() })
    .select('*')
    .single();
  if (error || !data) throw error ?? new Error('Failed to create category.');
  return mapFolder(data);
}

export async function updateVaultFolder(
  userId: string,
  id: string,
  name: string,
  language: Language,
): Promise<VaultFolderItem> {
  const client = requireSupabaseClient(language);
  const { data, error } = await client
    .from('vault_folders')
    .update({ name: name.trim() })
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error || !data) throw error ?? new Error('Failed to rename category.');
  return mapFolder(data);
}

export async function deleteVaultFolder(
  userId: string,
  id: string,
  language: Language,
): Promise<void> {
  const client = requireSupabaseClient(language);
  const { error } = await client
    .from('vault_folders')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function createVaultTopic(
  userId: string,
  folderId: string,
  name: string,
  language: Language,
): Promise<VaultTopicItem> {
  const client = requireSupabaseClient(language);
  const { data, error } = await client
    .from('vault_topics')
    .insert({ user_id: userId, folder_id: folderId, name: name.trim() })
    .select('*')
    .single();
  if (error || !data) throw error ?? new Error('Failed to create topic.');
  return mapTopic(data);
}

export async function updateVaultTopic(
  userId: string,
  id: string,
  name: string,
  language: Language,
): Promise<VaultTopicItem> {
  const client = requireSupabaseClient(language);
  const { data, error } = await client
    .from('vault_topics')
    .update({ name: name.trim() })
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error || !data) throw error ?? new Error('Failed to rename topic.');
  return mapTopic(data);
}

export async function deleteVaultTopic(
  userId: string,
  id: string,
  language: Language,
): Promise<void> {
  const client = requireSupabaseClient(language);
  const { error } = await client
    .from('vault_topics')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

export interface CreateVaultItemInput {
  folderId?: string | null;
  topicId?: string | null;
  itemType?: NoteType;
  title: string;
  category?: string;
  contentHtml?: string;
  isFavorite?: boolean;
  expiryDate?: string | null;
  topics?: NoteTopic[];
}

export async function createVaultItemRecord(
  userId: string,
  input: CreateVaultItemInput,
  language: Language,
): Promise<VaultItem> {
  const client = requireSupabaseClient(language);
  const safeHtml = sanitizeRichHtml(input.contentHtml ?? '');
  const plain = htmlToPlainText(safeHtml);

  const { data, error } = await client
    .from('vault_items')
    .insert({
      user_id: userId,
      folder_id: input.folderId || null,
      topic_id: input.topicId || null,
      item_type: input.itemType ?? 'text',
      title: input.title,
      category: (input.category ?? '').trim(),
      content: plain,
      content_html: safeHtml,
      is_favorite: Boolean(input.isFavorite),
      expiry_date: input.expiryDate || null,
      topics: (input.topics ?? []) as unknown as Json,
    })
    .select('*')
    .single();

  if (error || !data) throw error ?? new Error('Failed to save item.');
  return mapItem(data);
}

export interface UpdateVaultItemInput {
  folderId?: string | null;
  topicId?: string | null;
  itemType?: NoteType;
  title?: string;
  category?: string;
  contentHtml?: string;
  isFavorite?: boolean;
  expiryDate?: string | null;
  topics?: NoteTopic[];
}

export async function updateVaultItemRecord(
  userId: string,
  itemId: string,
  patch: UpdateVaultItemInput,
  language: Language,
): Promise<VaultItem> {
  const client = requireSupabaseClient(language);
  const dbPatch: Database['public']['Tables']['vault_items']['Update'] = {};

  if (patch.folderId !== undefined) dbPatch.folder_id = patch.folderId || null;
  if (patch.topicId !== undefined) dbPatch.topic_id = patch.topicId || null;
  if (patch.itemType !== undefined) dbPatch.item_type = patch.itemType;
  if (patch.title !== undefined) dbPatch.title = patch.title;
  if (patch.category !== undefined) dbPatch.category = patch.category.trim();
  if (patch.contentHtml !== undefined) {
    const safeHtml = sanitizeRichHtml(patch.contentHtml);
    dbPatch.content_html = safeHtml;
    dbPatch.content = htmlToPlainText(safeHtml);
  }
  if (patch.isFavorite !== undefined) dbPatch.is_favorite = Boolean(patch.isFavorite);
  if (patch.expiryDate !== undefined) dbPatch.expiry_date = patch.expiryDate || null;
  if (patch.topics !== undefined) dbPatch.topics = patch.topics as unknown as Json;

  const { data, error } = await client
    .from('vault_items')
    .update(dbPatch)
    .eq('id', itemId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error || !data) throw error ?? new Error('Failed to update item.');
  return mapItem(data);
}

export async function deleteVaultItemRecord(
  userId: string,
  itemId: string,
  language: Language,
): Promise<void> {
  const client = requireSupabaseClient(language);
  const { error } = await client
    .from('vault_items')
    .delete()
    .eq('id', itemId)
    .eq('user_id', userId);
  if (error) throw error;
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

function encodeStorageObjectPath(path: string): string {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export interface UploadVaultAttachmentParams {
  userId: string;
  accessToken: string;
  itemId: string;
  folderId?: string | null;
  topicId: string;
  topicLabel: string;
  file: File;
  customFileName?: string;
  pageCount?: number | null;
  language: Language;
  onProgress?: (percent: number) => void;
  onRegisterCancel?: (cancelFn: () => void) => void;
}

function mapVaultAttachmentError(
  error: unknown,
  language: Language,
): { message: string; missingSetup: boolean } {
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

  if (
    isVaultSchemaMissing(error) ||
    lower.includes('bucket not found') ||
    (lower.includes('vault-attachments') && lower.includes('not found'))
  ) {
    return {
      missingSetup: true,
      message: formatVaultError({ code: '42P01', message: 'vault-attachments' }, language),
    };
  }

  if (statusCode === '413' || lower.includes('maximum allowed size')) {
    return {
      missingSetup: false,
      message:
        language === 'bn'
          ? `ফাইলের সাইজ ${MAX_ATTACHMENT_SIZE_MB} MB সীমার চেয়ে বড়।`
          : `File exceeds the ${MAX_ATTACHMENT_SIZE_MB} MB upload limit.`,
    };
  }

  return {
    missingSetup: false,
    message: formatVaultError(error, language),
  };
}

export async function uploadVaultAttachment({
  userId,
  accessToken,
  itemId,
  folderId = null,
  topicId,
  topicLabel,
  file,
  customFileName,
  pageCount = null,
  language,
  onProgress,
  onRegisterCancel,
}: UploadVaultAttachmentParams): Promise<AttachmentResult<VaultAttachment>> {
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

  const safeItem = sanitizePathSegment(itemId, 'item');
  const safeTopic = sanitizePathSegment(topicId, 'general');
  const ext = MIME_TO_EXTENSION[validation.mime];
  const storagePath = `${userId}/${safeItem}/${safeTopic}/${buildUniqueFileId()}.${ext}`;
  const uploadUrl = `${supabaseUrl}/storage/v1/object/${encodeURIComponent(
    VAULT_ATTACHMENTS_BUCKET,
  )}/${encodeStorageObjectPath(storagePath)}`;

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
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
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

    xhr.onerror = () => resolve({ ok: false, errorMessage: 'network error' });
    xhr.onabort = () => resolve({ ok: false, cancelled: true });
    onRegisterCancel?.(() => xhr.abort());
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
    const mapped = mapVaultAttachmentError(
      { statusCode: uploadOutcome.status, message: uploadOutcome.errorMessage },
      language,
    );
    return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
  }

  try {
    const client = requireSupabaseClient(language);
    const resolvedName = (customFileName ?? file.name).trim() || file.name.trim() || 'attachment';

    const { data, error } = await client
      .from('vault_attachments')
      .insert({
        user_id: userId,
        item_id: itemId,
        folder_id: folderId || null,
        topic_id: topicId,
        topic_label: topicLabel.trim() || 'সাধারণ',
        file_name: resolvedName,
        storage_path: storagePath,
        file_type: validation.mime,
        file_size: file.size,
        page_count: pageCount && pageCount > 0 ? Math.round(pageCount) : null,
      })
      .select('*')
      .single();

    if (error || !data) {
      await client.storage.from(VAULT_ATTACHMENTS_BUCKET).remove([storagePath]).catch(() => {});
      const mapped = mapVaultAttachmentError(error ?? new Error('Insert failed'), language);
      return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
    }

    onProgress?.(100);
    return { data: mapAttachment(data), error: null };
  } catch (err) {
    try {
      const client = requireSupabaseClient(language);
      await client.storage.from(VAULT_ATTACHMENTS_BUCKET).remove([storagePath]);
    } catch {
      // Best-effort cleanup
    }
    const mapped = mapVaultAttachmentError(err, language);
    return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
  }
}

export async function renameVaultAttachment(
  userId: string,
  attachmentId: string,
  fileName: string,
  language: Language,
): Promise<AttachmentResult<VaultAttachment>> {
  try {
    const client = requireSupabaseClient(language);
    const cleaned = fileName.trim();
    if (!cleaned) {
      return {
        data: null,
        error: language === 'bn' ? 'ফাইলের নাম খালি রাখা যাবে না।' : 'File name cannot be empty.',
      };
    }

    const { data, error } = await client
      .from('vault_attachments')
      .update({ file_name: cleaned })
      .eq('id', attachmentId)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error || !data) {
      const mapped = mapVaultAttachmentError(error ?? new Error('Rename failed'), language);
      return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
    }
    return { data: mapAttachment(data), error: null };
  } catch (err) {
    const mapped = mapVaultAttachmentError(err, language);
    return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
  }
}

export async function syncVaultAttachmentsForItem(
  userId: string,
  itemId: string,
  patch: { folderId?: string | null; topicId?: string; topicLabel?: string },
  language: Language,
): Promise<void> {
  try {
    const client = requireSupabaseClient(language);
    const payload: Database['public']['Tables']['vault_attachments']['Update'] = {};
    if (patch.folderId !== undefined) payload.folder_id = patch.folderId || null;
    if (patch.topicId !== undefined) payload.topic_id = patch.topicId || 'general';
    if (patch.topicLabel !== undefined) payload.topic_label = patch.topicLabel || 'সাধারণ';
    if (Object.keys(payload).length === 0) return;

    await client
      .from('vault_attachments')
      .update(payload)
      .eq('user_id', userId)
      .eq('item_id', itemId);
  } catch {
    // Non-blocking
  }
}

export async function syncVaultAttachmentsForTopicRename(
  userId: string,
  topicId: string,
  topicLabel: string,
  language: Language,
): Promise<void> {
  try {
    const client = requireSupabaseClient(language);
    await client
      .from('vault_attachments')
      .update({ topic_label: topicLabel.trim() || 'সাধারণ' })
      .eq('user_id', userId)
      .eq('topic_id', topicId);
  } catch {
    // Non-blocking
  }
}

export async function createVaultAttachmentSignedUrl(
  storagePath: string,
  language: Language,
): Promise<AttachmentResult<string>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client.storage
      .from(VAULT_ATTACHMENTS_BUCKET)
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

    if (error || !data?.signedUrl) {
      const mapped = mapVaultAttachmentError(error ?? new Error('Signed URL unavailable'), language);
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
    const mapped = mapVaultAttachmentError(err, language);
    return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
  }
}

export async function createVaultAttachmentSignedUrlsBatch(
  storagePaths: string[],
  language: Language,
): Promise<Record<string, string>> {
  if (storagePaths.length === 0) return {};
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client.storage
      .from(VAULT_ATTACHMENTS_BUCKET)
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

export async function downloadVaultAttachment(
  attachment: Pick<VaultAttachment, 'storagePath' | 'fileName'>,
  language: Language,
): Promise<AttachmentResult<boolean>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client.storage
      .from(VAULT_ATTACHMENTS_BUCKET)
      .download(attachment.storagePath);

    if (error || !data) {
      const mapped = mapVaultAttachmentError(error ?? new Error('Download failed'), language);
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
    const mapped = mapVaultAttachmentError(err, language);
    return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
  }
}

export async function deleteVaultAttachment(
  userId: string,
  attachment: Pick<VaultAttachment, 'id' | 'storagePath'>,
  language: Language,
): Promise<AttachmentResult<boolean>> {
  try {
    const client = requireSupabaseClient(language);
    const { error: storageError } = await client.storage
      .from(VAULT_ATTACHMENTS_BUCKET)
      .remove([attachment.storagePath]);

    if (storageError && !storageError.message.toLowerCase().includes('not found')) {
      const mapped = mapVaultAttachmentError(storageError, language);
      return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
    }

    const { error: dbError } = await client
      .from('vault_attachments')
      .delete()
      .eq('id', attachment.id)
      .eq('user_id', userId);

    if (dbError) {
      const mapped = mapVaultAttachmentError(dbError, language);
      return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
    }
    return { data: true, error: null };
  } catch (err) {
    const mapped = mapVaultAttachmentError(err, language);
    return { data: null, error: mapped.message, missingSetup: mapped.missingSetup };
  }
}

export async function deleteAllVaultAttachments(
  userId: string,
  itemId: string,
  language: Language,
): Promise<void> {
  try {
    const listRes = await fetchUserVaultAttachments(userId, language, itemId);
    if (!listRes.data || listRes.data.length === 0) return;
    const client = requireSupabaseClient(language);
    const paths = listRes.data.map((item) => item.storagePath).filter(Boolean);
    if (paths.length > 0) {
      await client.storage.from(VAULT_ATTACHMENTS_BUCKET).remove(paths);
    }
    await client
      .from('vault_attachments')
      .delete()
      .eq('user_id', userId)
      .eq('item_id', itemId);
  } catch {
    // Best-effort cleanup
  }
}
