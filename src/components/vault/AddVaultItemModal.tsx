import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  FileEdit,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useVault } from '../../context/VaultContext';
import { localizeDigits } from '../../utils/formatters';
import { htmlToPlainText } from '../../utils/richText';
import { inspectPdfPageCount } from '../../utils/pdfUtils';
import {
  MAX_ATTACHMENT_SIZE_MB,
  formatFileSize,
  validateAttachmentFile,
} from '../../services/noteAttachmentsService';
import {
  createVaultAttachmentSignedUrl,
  uploadVaultAttachment,
} from '../../services/vaultService';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, Input, Select } from '../ui/Input';
import { RichTextEditor } from '../notes/RichTextEditor';

type CreationMode = 'write' | 'image' | 'pdf';

interface PendingImageItem {
  localId: string;
  file: File;
  customTitle: string;
  previewUrl: string;
  status: 'ready' | 'uploading' | 'done' | 'error' | 'cancelled';
  progress: number;
  error?: string;
  cancel?: () => void;
}

interface PendingPdfItem {
  localId: string;
  file: File;
  customTitle: string;
  pageCount: number | null;
  inspectingPages: boolean;
  status: 'ready' | 'uploading' | 'done' | 'error' | 'cancelled';
  progress: number;
  error?: string;
  cancel?: () => void;
}

interface AddVaultItemModalProps {
  open: boolean;
  onClose: () => void;
  defaultFolderId?: string;
  defaultTopicId?: string;
  onCreated?: (itemId: string) => void;
}

function stripExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx > 0 ? fileName.slice(0, idx) : fileName;
}

function ensureExtension(customName: string, originalFileName: string): string {
  const cleaned = customName.trim() || originalFileName;
  const origDot = originalFileName.lastIndexOf('.');
  const origExt = origDot > 0 ? originalFileName.slice(origDot) : '';
  if (!origExt) return cleaned;
  return cleaned.toLowerCase().endsWith(origExt.toLowerCase())
    ? cleaned
    : `${cleaned}${origExt}`;
}

export function AddVaultItemModal({
  open,
  onClose,
  defaultFolderId = '',
  defaultTopicId = '',
  onCreated,
}: AddVaultItemModalProps) {
  const { language } = useApp();
  const { user, session, isConfigured } = useAuth();
  const {
    folders,
    topics,
    addFolder,
    addTopic,
    addItem,
    removeItem,
    upsertAttachmentLocal,
    seedStarterFolders,
  } = useVault();
  const isBn = language === 'bn';

  const [folderId, setFolderId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [mode, setMode] = useState<CreationMode>('write');

  // Inline quick category / topic creation
  const [addingFolder, setAddingFolder] = useState(false);
  const [quickFolderName, setQuickFolderName] = useState('');
  const [addingTopic, setAddingTopic] = useState(false);
  const [quickTopicName, setQuickTopicName] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);

  // Mode 1: Write / Copy-Paste
  const [editorSessionKey, setEditorSessionKey] = useState(0);
  const [writeTitle, setWriteTitle] = useState('');
  const [writeHtml, setWriteHtml] = useState('');
  const [writeFavorite, setWriteFavorite] = useState(false);

  // Mode 2: Images
  const [pendingImages, setPendingImages] = useState<PendingImageItem[]>([]);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const imageUrlsRef = useRef<string[]>([]);

  // Mode 3: PDFs
  const [pendingPdfs, setPendingPdfs] = useState<PendingPdfItem[]>([]);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      for (const url of imageUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      imageUrlsRef.current = [];
      return;
    }

    const initialFolder =
      defaultFolderId && defaultFolderId !== 'all'
        ? defaultFolderId
        : folders[0]?.id ?? '';
    const folderTopics = topics.filter((tp) => tp.folderId === initialFolder);
    const initialTopic =
      defaultTopicId &&
      defaultTopicId !== 'all' &&
      folderTopics.some((tp) => tp.id === defaultTopicId)
        ? defaultTopicId
        : folderTopics[0]?.id ?? '';

    setFolderId(initialFolder);
    setTopicId(initialTopic);
    setExpiryDate('');
    setMode('write');
    setAddingFolder(false);
    setQuickFolderName('');
    setAddingTopic(false);
    setQuickTopicName('');
    setWriteTitle('');
    setWriteHtml('');
    setWriteFavorite(false);
    setEditorSessionKey((k) => k + 1);
    setPendingImages([]);
    setPendingPdfs([]);
    setFormError(null);
    setSubmitting(false);
  }, [open, defaultFolderId, defaultTopicId, folders, topics]);

  const availableTopics = useMemo(
    () => (folderId ? topics.filter((tp) => tp.folderId === folderId) : []),
    [topics, folderId],
  );

  const selectedFolderName = useMemo(
    () => folders.find((f) => f.id === folderId)?.name ?? '',
    [folders, folderId],
  );

  const selectedTopicName = useMemo(
    () => availableTopics.find((tp) => tp.id === topicId)?.name ?? '',
    [availableTopics, topicId],
  );

  const buildCategoryLabel = () => {
    if (selectedFolderName && selectedTopicName) {
      return `${selectedFolderName} · ${selectedTopicName}`;
    }
    if (selectedFolderName) return selectedFolderName;
    return isBn ? 'সাধারণ' : 'General';
  };

  const handleQuickAddFolder = async () => {
    const cleaned = quickFolderName.trim();
    if (!cleaned || quickBusy) return;
    setQuickBusy(true);
    setFormError(null);
    try {
      const created = await addFolder(cleaned);
      setFolderId(created.id);
      setTopicId('');
      setQuickFolderName('');
      setAddingFolder(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create category.');
    } finally {
      setQuickBusy(false);
    }
  };

  const handleQuickAddTopic = async () => {
    const cleaned = quickTopicName.trim();
    if (!cleaned || !folderId || quickBusy) return;
    setQuickBusy(true);
    setFormError(null);
    try {
      const created = await addTopic(folderId, cleaned);
      setTopicId(created.id);
      setQuickTopicName('');
      setAddingTopic(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create topic.');
    } finally {
      setQuickBusy(false);
    }
  };

  const handleSeedDefaults = async () => {
    if (quickBusy) return;
    setQuickBusy(true);
    setFormError(null);
    try {
      await seedStarterFolders();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to add default categories.');
    } finally {
      setQuickBusy(false);
    }
  };

  const handleSelectImageFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setFormError(null);
    const selected = Array.from(files);
    if (imageInputRef.current) imageInputRef.current.value = '';

    const errors: string[] = [];
    const accepted: PendingImageItem[] = [];

    for (const file of selected) {
      const validation = await validateAttachmentFile(file, language);
      if (!validation.valid) {
        errors.push(validation.error);
        continue;
      }
      if (!validation.mime.startsWith('image/')) {
        errors.push(
          isBn
            ? `"${file.name}" বৈধ ছবি নয়। JPG, JPEG, PNG বা WEBP নির্বাচন করুন।`
            : `"${file.name}" is not a valid image file.`,
        );
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      imageUrlsRef.current.push(previewUrl);
      accepted.push({
        localId: `vimg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        customTitle: stripExtension(file.name),
        previewUrl,
        status: 'ready',
        progress: 0,
      });
    }

    if (accepted.length > 0) {
      setMode('image');
      setPendingImages((prev) => [...prev, ...accepted]);
    }
    if (errors.length > 0) {
      setFormError(errors.join(' '));
    }
  };

  const handleSelectPdfFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setFormError(null);
    const selected = Array.from(files);
    if (pdfInputRef.current) pdfInputRef.current.value = '';

    const errors: string[] = [];
    const accepted: PendingPdfItem[] = [];

    for (const file of selected) {
      const validation = await validateAttachmentFile(file, language);
      if (!validation.valid) {
        errors.push(validation.error);
        continue;
      }
      if (validation.mime !== 'application/pdf') {
        errors.push(
          isBn
            ? `"${file.name}" বৈধ PDF ফাইল নয়।`
            : `"${file.name}" is not a valid PDF file.`,
        );
        continue;
      }
      accepted.push({
        localId: `vpdf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        customTitle: stripExtension(file.name),
        pageCount: null,
        inspectingPages: true,
        status: 'ready',
        progress: 0,
      });
    }

    if (accepted.length > 0) {
      setMode('pdf');
      setPendingPdfs((prev) => [...prev, ...accepted]);

      for (const item of accepted) {
        void inspectPdfPageCount(item.file).then((pages) => {
          setPendingPdfs((prev) =>
            prev.map((curr) =>
              curr.localId === item.localId
                ? { ...curr, pageCount: pages, inspectingPages: false }
                : curr,
            ),
          );
        });
      }
    }

    if (errors.length > 0) {
      setFormError(errors.join(' '));
    }
  };

  const removePendingImage = (localId: string) => {
    setPendingImages((prev) => {
      const target = prev.find((item) => item.localId === localId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.localId !== localId);
    });
  };

  const removePendingPdf = (localId: string) => {
    setPendingPdfs((prev) => prev.filter((item) => item.localId !== localId));
  };

  const handleSaveWrittenInfo = async () => {
    const cleanTitle = writeTitle.trim();
    const plain = htmlToPlainText(writeHtml);

    if (!cleanTitle && !plain) {
      setFormError(
        isBn
          ? 'অনুগ্রহ করে তথ্যের শিরোনাম বা মূল লেখা লিখুন।'
          : 'Please enter a title or content.',
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const created = await addItem({
        folderId: folderId || null,
        topicId: topicId || null,
        itemType: 'text',
        title: cleanTitle || (isBn ? 'শিরোনামহীন তথ্য' : 'Untitled Record'),
        category: buildCategoryLabel(),
        contentHtml: writeHtml,
        isFavorite: writeFavorite,
        expiryDate: expiryDate.trim() || null,
        topics: [],
      });
      onCreated?.(created.id);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save record.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveImages = async () => {
    const queued = pendingImages.filter((item) => item.status !== 'done');
    if (queued.length === 0) {
      setFormError(
        isBn ? 'অনুগ্রহ করে অন্তত একটি ছবি নির্বাচন করুন।' : 'Please select at least one image.',
      );
      return;
    }
    if (!user || !session?.access_token || !isConfigured) {
      setFormError(
        isBn
          ? 'ছবি সংরক্ষণ করতে Supabase-এ লগইন করা থাকতে হবে।'
          : 'Please sign in with Supabase to upload images.',
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);

    const resolvedTopicId = topicId || 'general';
    const resolvedTopicLabel = selectedTopicName || (isBn ? 'সাধারণ' : 'General');
    let firstCreatedId: string | null = null;
    let hadErrors = false;

    for (const item of queued) {
      const displayTitle =
        item.customTitle.trim() || stripExtension(item.file.name) || 'Image Document';
      const uploadFileName = ensureExtension(displayTitle, item.file.name);

      setPendingImages((prev) =>
        prev.map((curr) =>
          curr.localId === item.localId
            ? { ...curr, status: 'uploading', progress: 4, error: undefined }
            : curr,
        ),
      );

      let createdItemId: string | null = null;
      try {
        const createdItem = await addItem({
          folderId: folderId || null,
          topicId: topicId || null,
          itemType: 'image',
          title: displayTitle,
          category: buildCategoryLabel(),
          contentHtml: '',
          isFavorite: false,
          expiryDate: expiryDate.trim() || null,
          topics: [],
        });
        createdItemId = createdItem.id;

        const uploadRes = await uploadVaultAttachment({
          userId: user.id,
          accessToken: session.access_token,
          itemId: createdItem.id,
          folderId: folderId || null,
          topicId: resolvedTopicId,
          topicLabel: resolvedTopicLabel,
          file: item.file,
          customFileName: uploadFileName,
          language,
          onProgress: (pct) => {
            setPendingImages((prev) =>
              prev.map((curr) =>
                curr.localId === item.localId ? { ...curr, progress: pct } : curr,
              ),
            );
          },
          onRegisterCancel: (cancelFn) => {
            setPendingImages((prev) =>
              prev.map((curr) =>
                curr.localId === item.localId ? { ...curr, cancel: cancelFn } : curr,
              ),
            );
          },
        });

        if (uploadRes.cancelled || uploadRes.error || !uploadRes.data) {
          hadErrors = true;
          await removeItem(createdItem.id).catch(() => {});
          setPendingImages((prev) =>
            prev.map((curr) =>
              curr.localId === item.localId
                ? {
                    ...curr,
                    status: uploadRes.cancelled ? 'cancelled' : 'error',
                    error: uploadRes.error ?? undefined,
                    cancel: undefined,
                  }
                : curr,
            ),
          );
          continue;
        }

        const signedRes = await createVaultAttachmentSignedUrl(uploadRes.data.storagePath, language);
        upsertAttachmentLocal(uploadRes.data, signedRes.data ?? undefined);
        if (!firstCreatedId) firstCreatedId = createdItem.id;

        setPendingImages((prev) =>
          prev.map((curr) =>
            curr.localId === item.localId
              ? { ...curr, status: 'done', progress: 100, cancel: undefined }
              : curr,
          ),
        );
      } catch (err) {
        hadErrors = true;
        if (createdItemId) await removeItem(createdItemId).catch(() => {});
        setPendingImages((prev) =>
          prev.map((curr) =>
            curr.localId === item.localId
              ? {
                  ...curr,
                  status: 'error',
                  error: err instanceof Error ? err.message : 'Upload failed.',
                  cancel: undefined,
                }
              : curr,
          ),
        );
      }
    }

    setSubmitting(false);
    if (!hadErrors && firstCreatedId) {
      onCreated?.(firstCreatedId);
      onClose();
    }
  };

  const handleSavePdfs = async () => {
    const queued = pendingPdfs.filter((item) => item.status !== 'done');
    if (queued.length === 0) {
      setFormError(
        isBn ? 'অনুগ্রহ করে অন্তত একটি PDF নির্বাচন করুন।' : 'Please select at least one PDF.',
      );
      return;
    }
    if (!user || !session?.access_token || !isConfigured) {
      setFormError(
        isBn
          ? 'PDF সংরক্ষণ করতে Supabase-এ লগইন করা থাকতে হবে।'
          : 'Please sign in with Supabase to upload PDFs.',
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);

    const resolvedTopicId = topicId || 'general';
    const resolvedTopicLabel = selectedTopicName || (isBn ? 'সাধারণ' : 'General');
    let firstCreatedId: string | null = null;
    let hadErrors = false;

    for (const item of queued) {
      const displayTitle =
        item.customTitle.trim() || stripExtension(item.file.name) || 'PDF Document';
      const uploadFileName = ensureExtension(displayTitle, item.file.name);

      setPendingPdfs((prev) =>
        prev.map((curr) =>
          curr.localId === item.localId
            ? { ...curr, status: 'uploading', progress: 4, error: undefined }
            : curr,
        ),
      );

      let createdItemId: string | null = null;
      try {
        const createdItem = await addItem({
          folderId: folderId || null,
          topicId: topicId || null,
          itemType: 'pdf',
          title: displayTitle,
          category: buildCategoryLabel(),
          contentHtml: '',
          isFavorite: false,
          expiryDate: expiryDate.trim() || null,
          topics: [],
        });
        createdItemId = createdItem.id;

        const uploadRes = await uploadVaultAttachment({
          userId: user.id,
          accessToken: session.access_token,
          itemId: createdItem.id,
          folderId: folderId || null,
          topicId: resolvedTopicId,
          topicLabel: resolvedTopicLabel,
          file: item.file,
          customFileName: uploadFileName,
          pageCount: item.pageCount,
          language,
          onProgress: (pct) => {
            setPendingPdfs((prev) =>
              prev.map((curr) =>
                curr.localId === item.localId ? { ...curr, progress: pct } : curr,
              ),
            );
          },
          onRegisterCancel: (cancelFn) => {
            setPendingPdfs((prev) =>
              prev.map((curr) =>
                curr.localId === item.localId ? { ...curr, cancel: cancelFn } : curr,
              ),
            );
          },
        });

        if (uploadRes.cancelled || uploadRes.error || !uploadRes.data) {
          hadErrors = true;
          await removeItem(createdItem.id).catch(() => {});
          setPendingPdfs((prev) =>
            prev.map((curr) =>
              curr.localId === item.localId
                ? {
                    ...curr,
                    status: uploadRes.cancelled ? 'cancelled' : 'error',
                    error: uploadRes.error ?? undefined,
                    cancel: undefined,
                  }
                : curr,
            ),
          );
          continue;
        }

        upsertAttachmentLocal(uploadRes.data);
        if (!firstCreatedId) firstCreatedId = createdItem.id;

        setPendingPdfs((prev) =>
          prev.map((curr) =>
            curr.localId === item.localId
              ? { ...curr, status: 'done', progress: 100, cancel: undefined }
              : curr,
          ),
        );
      } catch (err) {
        hadErrors = true;
        if (createdItemId) await removeItem(createdItemId).catch(() => {});
        setPendingPdfs((prev) =>
          prev.map((curr) =>
            curr.localId === item.localId
              ? {
                  ...curr,
                  status: 'error',
                  error: err instanceof Error ? err.message : 'Upload failed.',
                  cancel: undefined,
                }
              : curr,
          ),
        );
      }
    }

    setSubmitting(false);
    if (!hadErrors && firstCreatedId) {
      onCreated?.(firstCreatedId);
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={isBn ? 'প্রয়োজনীয় তথ্য যুক্ত করুন' : 'Add Important Info'}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        {/* Step 1: Cascading Category & Topic Selection (+ optional Expiry Date) */}
        <div className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-[#F8FAFE] dark:bg-[#0F172A]/60 p-3.5 space-y-3">
          {folders.length === 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DDE4F0] dark:border-[#273651] text-xs">
              <span className="text-[#475569] dark:text-[#94A3B8]">
                {isBn
                  ? 'দ্রুত শুরু করতে ডিফল্ট বিভাগসমূহ যুক্ত করতে পারেন:'
                  : 'Quick start with default personal info categories:'}
              </span>
              <button
                type="button"
                disabled={quickBusy || submitting}
                onClick={() => void handleSeedDefaults()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200 font-semibold hover:opacity-90 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{isBn ? 'ডিফল্ট বিভাগ যোগ করুন' : 'Add Default Categories'}</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <div className="flex items-end gap-1.5">
                <div className="flex-1 min-w-0">
                  <Field label={isBn ? '১. বিভাগ নির্বাচন' : '1. Category'}>
                    <Select
                      value={folderId}
                      disabled={submitting}
                      onChange={(e) => {
                        const nextFolder = e.target.value;
                        setFolderId(nextFolder);
                        const firstTop = topics.find((tp) => tp.folderId === nextFolder)?.id ?? '';
                        setTopicId(firstTop);
                      }}
                      className="h-10 min-h-[40px] text-[13.5px]"
                    >
                      <option value="">
                        {isBn ? 'সাধারণ / বিভাগহীন' : 'General / No Category'}
                      </option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  disabled={submitting}
                  onClick={() => setAddingFolder((v) => !v)}
                  title={isBn ? 'নতুন বিভাগ যোগ করুন' : 'Add category'}
                  className="h-10 w-10 shrink-0"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>

              {addingFolder && (
                <div className="flex items-center gap-1.5 pt-1">
                  <Input
                    value={quickFolderName}
                    onChange={(e) => setQuickFolderName(e.target.value)}
                    placeholder={isBn ? 'বিভাগের নাম...' : 'Category name...'}
                    className="h-8 min-h-[32px] text-xs"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={!quickFolderName.trim() || quickBusy}
                    onClick={() => void handleQuickAddFolder()}
                    className="h-8 px-2.5 text-xs shrink-0"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-end gap-1.5">
                <div className="flex-1 min-w-0">
                  <Field label={isBn ? '২. টপিক নির্বাচন' : '2. Topic'}>
                    <Select
                      value={topicId}
                      disabled={submitting || !folderId}
                      onChange={(e) => setTopicId(e.target.value)}
                      className="h-10 min-h-[40px] text-[13.5px]"
                    >
                      <option value="">
                        {folderId
                          ? isBn
                            ? 'সাধারণ / টপিকহীন'
                            : 'General / No Topic'
                          : isBn
                            ? 'প্রথমে বিভাগ দিন'
                            : 'Select category first'}
                      </option>
                      {availableTopics.map((tp) => (
                        <option key={tp.id} value={tp.id}>
                          {tp.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  disabled={submitting || !folderId}
                  onClick={() => setAddingTopic((v) => !v)}
                  title={isBn ? 'নতুন টপিক যোগ করুন' : 'Add topic'}
                  className="h-10 w-10 shrink-0"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>

              {addingTopic && folderId && (
                <div className="flex items-center gap-1.5 pt-1">
                  <Input
                    value={quickTopicName}
                    onChange={(e) => setQuickTopicName(e.target.value)}
                    placeholder={isBn ? 'টপিকের নাম...' : 'Topic name...'}
                    className="h-8 min-h-[32px] text-xs"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={!quickTopicName.trim() || quickBusy}
                    onClick={() => void handleQuickAddTopic()}
                    className="h-8 px-2.5 text-xs shrink-0"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </div>

            <div>
              <Field label={isBn ? 'মেয়াদ শেষ (ঐচ্ছিক)' : 'Expiry Date (Optional)'}>
                <Input
                  type="date"
                  value={expiryDate}
                  disabled={submitting}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="h-10 min-h-[40px] text-[13px]"
                />
              </Field>
            </div>
          </div>
        </div>

        {/* Step 2: Three prominent action buttons matching My Notes */}
        <input
          ref={imageInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          onChange={(e) => void handleSelectImageFiles(e.target.files)}
          className="hidden"
        />
        <input
          ref={pdfInputRef}
          type="file"
          multiple
          accept="application/pdf,.pdf"
          onChange={(e) => void handleSelectPdfFiles(e.target.files)}
          className="hidden"
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setMode('write');
              setFormError(null);
            }}
            className={`rounded-xl border-2 p-3.5 text-left transition-all cursor-pointer flex sm:flex-col items-center sm:items-start gap-3 sm:gap-2 ${
              mode === 'write'
                ? 'border-[#2563EB] bg-blue-50/80 dark:bg-blue-500/15 shadow-xs'
                : 'border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#131C2E] hover:border-[#93C5FD]'
            }`}
          >
            <span className="h-10 w-10 rounded-xl bg-blue-100 dark:bg-blue-500/20 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <FileEdit className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {isBn ? 'লিখুন / Copy-Paste' : 'Write / Copy-Paste'}
              </div>
              <div className="text-[11.5px] text-[#475569] dark:text-[#94A3B8]">
                {isBn ? 'গুরুত্বপূর্ণ নম্বর বা তথ্য লিখুন' : 'Rich text record'}
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setMode('image');
              setFormError(null);
              imageInputRef.current?.click();
            }}
            className={`rounded-xl border-2 p-3.5 text-left transition-all cursor-pointer flex sm:flex-col items-center sm:items-start gap-3 sm:gap-2 ${
              mode === 'image'
                ? 'border-emerald-600 bg-emerald-50/80 dark:bg-emerald-500/15 shadow-xs'
                : 'border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#131C2E] hover:border-emerald-400'
            }`}
          >
            <span className="h-10 w-10 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <ImageIcon className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {isBn ? 'ছবি যুক্ত করুন' : 'Add Images'}
              </div>
              <div className="text-[11.5px] text-[#475569] dark:text-[#94A3B8]">
                {isBn ? 'NID, সনদ বা ছবি (JPG/PNG/WEBP)' : 'JPG, PNG, WEBP'}
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setMode('pdf');
              setFormError(null);
              pdfInputRef.current?.click();
            }}
            className={`rounded-xl border-2 p-3.5 text-left transition-all cursor-pointer flex sm:flex-col items-center sm:items-start gap-3 sm:gap-2 ${
              mode === 'pdf'
                ? 'border-rose-600 bg-rose-50/80 dark:bg-rose-500/15 shadow-xs'
                : 'border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#131C2E] hover:border-rose-400'
            }`}
          >
            <span className="h-10 w-10 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {isBn ? 'PDF যুক্ত করুন' : 'Add PDF'}
              </div>
              <div className="text-[11.5px] text-[#475569] dark:text-[#94A3B8]">
                {isBn ? `সিভি, সনদ বা ডকুমেন্ট (${MAX_ATTACHMENT_SIZE_MB} MB)` : `Max ${MAX_ATTACHMENT_SIZE_MB} MB`}
              </div>
            </div>
          </button>
        </div>

        {formError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-950/35 px-3.5 py-2.5 text-[13px] text-rose-800 dark:text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span className="leading-[1.55]">{formError}</span>
          </div>
        )}

        {/* Mode Content Area */}
        {mode === 'write' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="flex-1">
                <Field label={isBn ? 'তথ্যের শিরোনাম' : 'Record Title'}>
                  <Input
                    value={writeTitle}
                    onChange={(e) => setWriteTitle(e.target.value)}
                    placeholder={
                      isBn
                        ? 'যেমন: NID নম্বর, পাসপোর্ট বা ব্যাংক অ্যাকাউন্টের তথ্য'
                        : 'e.g., NID Number, Passport, Bank Account Details'
                    }
                  />
                </Field>
              </div>
              <button
                type="button"
                onClick={() => setWriteFavorite((v) => !v)}
                className={`h-11 px-3.5 rounded-xl border inline-flex items-center gap-2 text-[13px] font-semibold cursor-pointer transition-colors shrink-0 ${
                  writeFavorite
                    ? 'border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                    : 'border-[#CBD5E1] dark:border-[#334666] text-[#334155] dark:text-[#CBD5E1]'
                }`}
              >
                <Star className={`h-4 w-4 ${writeFavorite ? 'fill-amber-500 text-amber-500' : ''}`} />
                <span>{isBn ? 'প্রিয়' : 'Favourite'}</span>
              </button>
            </div>

            <RichTextEditor
              noteId={`new-vault-${editorSessionKey}`}
              initialHtml=""
              placeholder={
                isBn
                  ? 'বাংলা বা ইংরেজিতে লিখুন অথবা সরাসরি Copy-Paste করুন…'
                  : 'Write or paste important information in Bangla or English…'
              }
              onChangeHtml={setWriteHtml}
            />

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" onClick={onClose} disabled={submitting}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button
                variant="primary"
                onClick={() => void handleSaveWrittenInfo()}
                disabled={submitting}
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{isBn ? 'তথ্য সংরক্ষণ করুন' : 'Save Info'}</span>
              </Button>
            </div>
          </div>
        )}

        {mode === 'image' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] text-[#475569] dark:text-[#94A3B8]">
                {isBn
                  ? 'আপলোডের আগে ছবির Preview দেখুন এবং প্রয়োজনে শিরোনাম পরিবর্তন করুন।'
                  : 'Preview images and customize titles before uploading.'}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={submitting}
                onClick={() => imageInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{isBn ? '+ ছবি নির্বাচন করুন' : '+ Choose Images'}</span>
              </Button>
            </div>

            {pendingImages.length === 0 ? (
              <div
                onClick={() => imageInputRef.current?.click()}
                className="rounded-2xl border-2 border-dashed border-[#CBD5E1] dark:border-[#334666] bg-[#F8FAFE] dark:bg-[#0F172A]/60 py-10 px-4 text-center space-y-2 cursor-pointer hover:border-emerald-500 transition-colors"
              >
                <ImageIcon className="h-9 w-9 text-emerald-600 dark:text-emerald-400 mx-auto" />
                <p className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {isBn ? 'ডিভাইস থেকে ছবি বাছাই করতে ক্লিক করুন' : 'Click to select images'}
                </p>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {isBn
                    ? `একাধিক ছবি একসাথে নির্বাচন করা যাবে (JPG, JPEG, PNG, WEBP · সর্বোচ্চ ${MAX_ATTACHMENT_SIZE_MB} MB)`
                    : `Multiple images supported (JPG, PNG, WEBP · Max ${MAX_ATTACHMENT_SIZE_MB} MB)`}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[340px] overflow-y-auto pr-1">
                {pendingImages.map((item) => (
                  <div
                    key={item.localId}
                    className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#131C2E] p-3 space-y-2.5"
                  >
                    <div className="relative h-36 rounded-lg overflow-hidden bg-[#F1F5F9] dark:bg-[#0F172A]">
                      <img
                        src={item.previewUrl}
                        alt={item.customTitle}
                        className="w-full h-full object-contain"
                      />
                      {item.status !== 'uploading' && item.status !== 'done' && (
                        <button
                          type="button"
                          onClick={() => removePendingImage(item.localId)}
                          aria-label={isBn ? 'সরান' : 'Remove'}
                          className="absolute top-2 right-2 h-7 w-7 rounded-lg bg-[#0F172A]/75 text-white hover:bg-rose-600 inline-flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <Input
                      value={item.customTitle}
                      disabled={item.status === 'uploading' || item.status === 'done'}
                      onChange={(e) =>
                        setPendingImages((prev) =>
                          prev.map((curr) =>
                            curr.localId === item.localId
                              ? { ...curr, customTitle: e.target.value }
                              : curr,
                          ),
                        )
                      }
                      placeholder={isBn ? 'ছবির শিরোনাম লিখুন' : 'Image title'}
                      className="h-9 min-h-[36px] text-[13px]"
                    />

                    <div className="flex items-center justify-between text-[11.5px] text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
                      <span>{formatFileSize(item.file.size, language)}</span>
                      {item.status === 'done' && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          {isBn ? 'সংরক্ষিত' : 'Saved'}
                        </span>
                      )}
                      {item.status === 'uploading' && (
                        <button
                          type="button"
                          onClick={() => item.cancel?.()}
                          className="text-rose-600 dark:text-rose-400 font-semibold hover:underline cursor-pointer"
                        >
                          {isBn ? 'বাতিল করুন' : 'Cancel'}
                        </button>
                      )}
                    </div>

                    {item.status === 'uploading' && (
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-[#E2E8F0] dark:bg-[#273651] overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 transition-all duration-150"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-mono tabular-nums w-8 text-right">
                          {item.progress}%
                        </span>
                      </div>
                    )}

                    {item.error && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 leading-[1.4]">
                        {item.error}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" onClick={onClose} disabled={submitting}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button
                variant="primary"
                onClick={() => void handleSaveImages()}
                disabled={submitting || pendingImages.length === 0}
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {isBn
                    ? `ছবি সংরক্ষণ (${localizeDigits(pendingImages.length, language)})`
                    : `Save Images (${pendingImages.length})`}
                </span>
              </Button>
            </div>
          </div>
        )}

        {mode === 'pdf' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] text-[#475569] dark:text-[#94A3B8]">
                {isBn
                  ? 'আপলোডের আগে PDF-এর নাম পরিবর্তন করতে পারবেন এবং পৃষ্ঠার সংখ্যা দেখতে পাবেন।'
                  : 'Rename PDF files and inspect page counts before uploading.'}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={submitting}
                onClick={() => pdfInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{isBn ? '+ PDF নির্বাচন করুন' : '+ Choose PDF'}</span>
              </Button>
            </div>

            {pendingPdfs.length === 0 ? (
              <div
                onClick={() => pdfInputRef.current?.click()}
                className="rounded-2xl border-2 border-dashed border-[#CBD5E1] dark:border-[#334666] bg-[#F8FAFE] dark:bg-[#0F172A]/60 py-10 px-4 text-center space-y-2 cursor-pointer hover:border-rose-500 transition-colors"
              >
                <FileText className="h-9 w-9 text-rose-600 dark:text-rose-400 mx-auto" />
                <p className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {isBn ? 'ডিভাইস থেকে PDF বাছাই করতে ক্লিক করুন' : 'Click to select PDF files'}
                </p>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {isBn
                    ? `একসাথে একাধিক PDF যুক্ত করা যাবে (সর্বোচ্চ ${MAX_ATTACHMENT_SIZE_MB} MB / ফাইল)`
                    : `Multiple PDFs supported (Max ${MAX_ATTACHMENT_SIZE_MB} MB each)`}
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {pendingPdfs.map((item) => (
                  <div
                    key={item.localId}
                    className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#131C2E] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start gap-3">
                      <span className="h-11 w-11 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 flex flex-col items-center justify-center shrink-0">
                        <FileText className="h-5 w-5" />
                        <span className="text-[8.5px] font-bold leading-none mt-0.5">PDF</span>
                      </span>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <Input
                          value={item.customTitle}
                          disabled={item.status === 'uploading' || item.status === 'done'}
                          onChange={(e) =>
                            setPendingPdfs((prev) =>
                              prev.map((curr) =>
                                curr.localId === item.localId
                                  ? { ...curr, customTitle: e.target.value }
                                  : curr,
                              ),
                            )
                          }
                          placeholder={isBn ? 'PDF ফাইলের নাম লিখুন' : 'PDF title'}
                          className="h-9 min-h-[36px] text-[13.5px]"
                        />
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#475569] dark:text-[#94A3B8] font-mono tabular-nums">
                          <span>{formatFileSize(item.file.size, language)}</span>
                          <span>·</span>
                          <span>
                            {item.inspectingPages
                              ? isBn
                                ? 'পৃষ্ঠা গণনা হচ্ছে…'
                                : 'Counting pages…'
                              : item.pageCount
                                ? isBn
                                  ? `মোট ${localizeDigits(item.pageCount, language)} পৃষ্ঠা`
                                  : `${item.pageCount} pages`
                                : isBn
                                  ? 'পৃষ্ঠা সংখ্যা অজানা'
                                  : 'Pages unknown'}
                          </span>
                          <span className="truncate opacity-80">({item.file.name})</span>
                        </div>
                      </div>

                      {item.status !== 'uploading' && item.status !== 'done' ? (
                        <button
                          type="button"
                          onClick={() => removePendingPdf(item.localId)}
                          aria-label={isBn ? 'মুছুন' : 'Remove'}
                          className="h-8 w-8 rounded-lg text-[#64748B] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 inline-flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      ) : item.status === 'uploading' ? (
                        <button
                          type="button"
                          onClick={() => item.cancel?.()}
                          className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline px-2 py-1 cursor-pointer shrink-0"
                        >
                          {isBn ? 'বাতিল' : 'Cancel'}
                        </button>
                      ) : null}
                    </div>

                    {item.status === 'uploading' && (
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-[#E2E8F0] dark:bg-[#273651] overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#2563EB] to-[#4F46E5] transition-all duration-150"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-mono tabular-nums w-9 text-right">
                          {item.progress}%
                        </span>
                      </div>
                    )}

                    {item.error && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 leading-[1.4]">
                        {item.error}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" onClick={onClose} disabled={submitting}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button
                variant="primary"
                onClick={() => void handleSavePdfs()}
                disabled={submitting || pendingPdfs.length === 0}
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {isBn
                    ? `PDF সংরক্ষণ (${localizeDigits(pendingPdfs.length, language)})`
                    : `Save PDFs (${pendingPdfs.length})`}
                </span>
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
