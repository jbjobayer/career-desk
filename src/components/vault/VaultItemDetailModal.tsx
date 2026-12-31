import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Plus,
  Save,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useVault } from '../../context/VaultContext';
import type { VaultAttachment, VaultItem } from '../../types/career';
import { formatDateBD, localizeDigits } from '../../utils/formatters';
import { htmlToPlainText, plainTextToRichHtml } from '../../utils/richText';
import { inspectPdfPageCount } from '../../utils/pdfUtils';
import {
  ATTACHMENT_ACCEPT_ATTR,
  formatFileSize,
} from '../../services/noteAttachmentsService';
import {
  createVaultAttachmentSignedUrl,
  deleteVaultAttachment,
  renameVaultAttachment,
  uploadVaultAttachment,
} from '../../services/vaultService';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, Input, Select } from '../ui/Input';
import { RichTextEditor } from '../notes/RichTextEditor';
import { SafeRichTextView } from '../notes/SafeRichTextView';

type DetailMode = 'read' | 'edit';
type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

interface UploadBarItem {
  localId: string;
  fileName: string;
  fileSize: number;
  progress: number;
  status: 'uploading' | 'error' | 'cancelled';
  error?: string;
  cancel?: () => void;
}

interface VaultItemDetailModalProps {
  open: boolean;
  item: VaultItem | null;
  initialMode: DetailMode;
  itemAttachments: VaultAttachment[];
  onClose: () => void;
  onOpenAttachment: (attachment: VaultAttachment) => void;
  onDownloadAttachment: (attachment: VaultAttachment) => void;
  onRequestDeleteItem: (item: VaultItem) => void;
}

export function VaultItemDetailModal({
  open,
  item,
  initialMode,
  itemAttachments,
  onClose,
  onOpenAttachment,
  onDownloadAttachment,
  onRequestDeleteItem,
}: VaultItemDetailModalProps) {
  const { language } = useApp();
  const { user, session, isConfigured } = useAuth();
  const {
    folders,
    topics,
    imageThumbUrls,
    saveItem,
    upsertAttachmentLocal,
    removeAttachmentLocal,
  } = useVault();
  const isBn = language === 'bn';

  const [mode, setMode] = useState<DetailMode>(initialMode);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftHtml, setDraftHtml] = useState('');
  const [draftFolderId, setDraftFolderId] = useState('');
  const [draftTopicId, setDraftTopicId] = useState('');
  const [draftExpiryDate, setDraftExpiryDate] = useState('');
  const [draftFileName, setDraftFileName] = useState('');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [uploadQueue, setUploadQueue] = useState<UploadBarItem[]>([]);
  const [deletingAttId, setDeletingAttId] = useState<string | null>(null);
  const extraFileInputRef = useRef<HTMLInputElement | null>(null);

  const dirtyRef = useRef(false);
  const loadedKeyRef = useRef('');
  const autoSaveTimerRef = useRef<number | null>(null);

  const primaryAttachment = itemAttachments[0] ?? null;

  useEffect(() => {
    if (!open || !item) {
      loadedKeyRef.current = '';
      dirtyRef.current = false;
      return;
    }
    setMode(initialMode);
    const loadKey = `${item.id}-${open ? 'open' : 'closed'}`;
    if (loadedKeyRef.current === loadKey) return;
    loadedKeyRef.current = loadKey;
    dirtyRef.current = false;
    setDraftTitle(item.title);
    setDraftHtml(item.contentHtml ?? plainTextToRichHtml(item.content));
    setDraftFolderId(item.folderId ?? '');
    setDraftTopicId(item.topicId ?? '');
    setDraftExpiryDate(item.expiryDate ?? '');
    setDraftFileName(primaryAttachment?.fileName ?? '');
    setSaveStatus('idle');
    setSaveError(null);
    setCopied(false);
    setUploadQueue([]);
  }, [open, item, initialMode, primaryAttachment?.fileName]);

  const itemType = useMemo(() => {
    if (item?.itemType === 'pdf' || item?.itemType === 'image') return item.itemType;
    if (primaryAttachment?.fileType === 'application/pdf') return 'pdf';
    if (primaryAttachment?.fileType.startsWith('image/')) return 'image';
    return 'text';
  }, [item?.itemType, primaryAttachment]);

  const availableTopics = useMemo(
    () => (draftFolderId ? topics.filter((tp) => tp.folderId === draftFolderId) : []),
    [topics, draftFolderId],
  );

  const folderName = useMemo(
    () => folders.find((f) => f.id === (draftFolderId || item?.folderId))?.name ?? '',
    [folders, draftFolderId, item?.folderId],
  );

  const topicName = useMemo(
    () => topics.find((tp) => tp.id === (draftTopicId || item?.topicId))?.name ?? '',
    [topics, draftTopicId, item?.topicId],
  );

  const commitSave = useCallback(
    async (
      targetId: string,
      payload: {
        title: string;
        contentHtml: string;
        folderId: string | null;
        topicId: string | null;
        expiryDate: string | null;
        fileName?: string;
      },
    ) => {
      setSaveStatus('saving');
      setSaveError(null);

      const folderLabel = payload.folderId
        ? folders.find((f) => f.id === payload.folderId)?.name ?? ''
        : '';
      const topicLabel = payload.topicId
        ? topics.find((tp) => tp.id === payload.topicId)?.name ?? ''
        : '';
      const categoryLabel =
        folderLabel && topicLabel
          ? `${folderLabel} · ${topicLabel}`
          : folderLabel || (isBn ? 'সাধারণ' : 'General');

      try {
        await saveItem(targetId, {
          title: payload.title.trim() || (isBn ? 'শিরোনামহীন তথ্য' : 'Untitled Record'),
          contentHtml: payload.contentHtml,
          folderId: payload.folderId,
          topicId: payload.topicId,
          category: categoryLabel,
          expiryDate: payload.expiryDate,
        });

        if (
          user?.id &&
          primaryAttachment &&
          payload.fileName &&
          payload.fileName.trim() &&
          payload.fileName.trim() !== primaryAttachment.fileName
        ) {
          const renameRes = await renameVaultAttachment(
            user.id,
            primaryAttachment.id,
            payload.fileName.trim(),
            language,
          );
          if (renameRes.data) {
            upsertAttachmentLocal(renameRes.data);
          }
        }

        dirtyRef.current = false;
        setSaveStatus('saved');
      } catch (err) {
        setSaveStatus('error');
        setSaveError(err instanceof Error ? err.message : 'Failed to save changes.');
      }
    },
    [saveItem, folders, topics, isBn, user?.id, primaryAttachment, language, upsertAttachmentLocal],
  );

  useEffect(() => {
    if (!open || !item || mode !== 'edit' || !dirtyRef.current) return;

    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }

    const itemId = item.id;
    const payload = {
      title: draftTitle,
      contentHtml: draftHtml,
      folderId: draftFolderId || null,
      topicId: draftTopicId || null,
      expiryDate: draftExpiryDate.trim() || null,
      fileName: draftFileName,
    };

    autoSaveTimerRef.current = window.setTimeout(() => {
      void commitSave(itemId, payload);
    }, 900);

    return () => {
      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    };
  }, [
    open,
    item,
    mode,
    draftTitle,
    draftHtml,
    draftFolderId,
    draftTopicId,
    draftExpiryDate,
    draftFileName,
    commitSave,
  ]);

  const handleManualSave = () => {
    if (!item) return;
    if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    void commitSave(item.id, {
      title: draftTitle,
      contentHtml: draftHtml,
      folderId: draftFolderId || null,
      topicId: draftTopicId || null,
      expiryDate: draftExpiryDate.trim() || null,
      fileName: draftFileName,
    });
  };

  const handleCopyPlainText = async () => {
    if (!item) return;
    const plain = htmlToPlainText(draftHtml) || item.content;
    try {
      await navigator.clipboard.writeText(`${draftTitle}\n\n${plain}`.trim());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleExtraFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0 || !item) return;
    if (extraFileInputRef.current) extraFileInputRef.current.value = '';
    if (!user || !session?.access_token || !isConfigured) {
      setSaveError(
        isBn
          ? 'ফাইল আপলোড করার জন্য Supabase-এ লগইন থাকতে হবে।'
          : 'Sign in with Supabase to upload files.',
      );
      return;
    }

    const fileArray = Array.from(files);
    const resolvedTopicId = draftTopicId || item.topicId || 'general';
    const resolvedTopicLabel =
      topics.find((tp) => tp.id === resolvedTopicId)?.name ?? (isBn ? 'সাধারণ' : 'General');

    await Promise.all(
      fileArray.map(async (file) => {
        const localId = `extra-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        setUploadQueue((prev) => [
          {
            localId,
            fileName: file.name,
            fileSize: file.size,
            progress: 4,
            status: 'uploading',
          },
          ...prev,
        ]);

        const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        const pageCount = isPdf ? await inspectPdfPageCount(file) : null;

        const res = await uploadVaultAttachment({
          userId: user.id,
          accessToken: session.access_token,
          itemId: item.id,
          folderId: draftFolderId || item.folderId || null,
          topicId: resolvedTopicId,
          topicLabel: resolvedTopicLabel,
          file,
          pageCount,
          language,
          onProgress: (pct) => {
            setUploadQueue((prev) =>
              prev.map((q) => (q.localId === localId ? { ...q, progress: pct } : q)),
            );
          },
          onRegisterCancel: (cancelFn) => {
            setUploadQueue((prev) =>
              prev.map((q) => (q.localId === localId ? { ...q, cancel: cancelFn } : q)),
            );
          },
        });

        if (res.cancelled || res.error || !res.data) {
          setUploadQueue((prev) =>
            prev.map((q) =>
              q.localId === localId
                ? {
                    ...q,
                    status: res.cancelled ? 'cancelled' : 'error',
                    error: res.error ?? 'Upload failed',
                    cancel: undefined,
                  }
                : q,
            ),
          );
          return;
        }

        setUploadQueue((prev) => prev.filter((q) => q.localId !== localId));
        let thumb: string | undefined;
        if (res.data.fileType.startsWith('image/')) {
          const signed = await createVaultAttachmentSignedUrl(res.data.storagePath, language);
          if (signed.data) thumb = signed.data;
        }
        upsertAttachmentLocal(res.data, thumb);
      }),
    );
  };

  const handleDeleteSingleAttachment = async (att: VaultAttachment) => {
    if (!user?.id || deletingAttId) return;
    setDeletingAttId(att.id);
    const res = await deleteVaultAttachment(user.id, att, language);
    setDeletingAttId(null);
    if (res.error) {
      setSaveError(res.error);
      return;
    }
    removeAttachmentLocal(att.id, att.storagePath);
  };

  if (!open || !item) return null;

  const isFav = Boolean(item.isFavorite);
  const thumbUrl =
    primaryAttachment && primaryAttachment.fileType.startsWith('image/')
      ? imageThumbUrls[primaryAttachment.storagePath]
      : undefined;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        mode === 'read'
          ? draftTitle || item.title || (isBn ? 'শিরোনামহীন তথ্য' : 'Untitled')
          : isBn
            ? 'তথ্য সম্পাদনা'
            : 'Edit Info'
      }
      maxWidth="max-w-4xl"
    >
      <div className="space-y-4">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DDE4F0] dark:border-[#273651]">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EAF0F8] dark:bg-[#1B2740] text-[#334155] dark:text-[#CBD5E1] font-semibold">
              {itemType === 'pdf' ? 'PDF' : itemType === 'image' ? (isBn ? 'ছবি' : 'Image') : isBn ? 'টেক্সট' : 'Text'}
            </span>
            {folderName && (
              <span className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium">
                {folderName}
              </span>
            )}
            {topicName && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 font-medium">
                {topicName}
              </span>
            )}
            <span className="text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
              {formatDateBD(item.updatedAt.slice(0, 10), language)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'edit' && (
              <>
                {saveStatus === 'saving' && (
                  <span className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 font-medium">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{isBn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…'}</span>
                  </span>
                )}
                {saveStatus === 'saved' && (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                    <Check className="h-3.5 w-3.5" />
                    <span>{isBn ? 'সংরক্ষিত' : 'Saved'}</span>
                  </span>
                )}
              </>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={() => void saveItem(item.id, { isFavorite: !isFav })}
            >
              <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-amber-500 text-amber-500' : ''}`} />
              <span>{isFav ? (isBn ? 'প্রিয়' : 'Favourited') : isBn ? 'প্রিয় করুন' : 'Favourite'}</span>
            </Button>

            {mode === 'read' ? (
              <>
                <Button variant="secondary" size="sm" onClick={() => void handleCopyPlainText()}>
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কপি' : 'Copy'}</span>
                </Button>
                <Button variant="primary" size="sm" onClick={() => setMode('edit')}>
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{isBn ? 'সম্পাদনা' : 'Edit'}</span>
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleManualSave}
                  disabled={saveStatus === 'saving'}
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{isBn ? 'সংরক্ষণ' : 'Save'}</span>
                </Button>
                {itemType === 'text' && (
                  <Button variant="secondary" size="sm" onClick={() => setMode('read')}>
                    <Eye className="h-3.5 w-3.5" />
                    <span>{isBn ? 'পড়ার মোড' : 'Read Mode'}</span>
                  </Button>
                )}
              </>
            )}

            <Button
              variant="danger"
              size="icon"
              className="h-9 w-9"
              onClick={() => onRequestDeleteItem(item)}
              aria-label={isBn ? 'মুছুন' : 'Delete'}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {saveError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-950/35 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{saveError}</span>
          </div>
        )}

        {mode === 'read' ? (
          <div className="space-y-4">
            {item.expiryDate && (
              <div className="text-xs font-medium text-amber-700 dark:text-amber-300 font-mono tabular-nums">
                {isBn ? 'মেয়াদ শেষ:' : 'Expiry Date:'} {formatDateBD(item.expiryDate, language)}
              </div>
            )}

            <div className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-[#F8FAFE] dark:bg-[#0F172A]/60 p-4 sm:p-5">
              <SafeRichTextView
                html={draftHtml}
                emptyFallback={isBn ? 'এখানে কোনো লেখা যুক্ত করা হয়নি।' : 'No text content yet.'}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <Field label={isBn ? 'তথ্যের শিরোনাম' : 'Title'}>
              <Input
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value);
                  dirtyRef.current = true;
                  setSaveStatus('unsaved');
                }}
              />
            </Field>

            {primaryAttachment && (
              <div className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-[#F8FAFE] dark:bg-[#0F172A]/60 p-3.5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {primaryAttachment.fileType === 'application/pdf' ? (
                      <span className="h-12 w-12 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 flex flex-col items-center justify-center shrink-0">
                        <FileText className="h-5 w-5" />
                        <span className="text-[9px] font-bold">PDF</span>
                      </span>
                    ) : thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt={primaryAttachment.fileName}
                        className="h-12 w-12 rounded-xl object-cover border border-[#DDE4F0] dark:border-[#273651] shrink-0"
                      />
                    ) : (
                      <span className="h-12 w-12 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
                        <ImageIcon className="h-5 w-5" />
                      </span>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                        {primaryAttachment.fileName}
                      </div>
                      <div className="text-xs text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
                        {formatFileSize(primaryAttachment.fileSize, language)}
                        {primaryAttachment.pageCount
                          ? isBn
                            ? ` · ${localizeDigits(primaryAttachment.pageCount, language)} পৃষ্ঠা`
                            : ` · ${primaryAttachment.pageCount} pages`
                          : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button variant="secondary" size="sm" onClick={() => onOpenAttachment(primaryAttachment)}>
                      <Eye className="h-3.5 w-3.5" />
                      <span>{isBn ? 'খুলুন / পড়ুন' : 'Open / Read'}</span>
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => onDownloadAttachment(primaryAttachment)}>
                      <Download className="h-3.5 w-3.5" />
                      <span>{isBn ? 'ডাউনলোড' : 'Download'}</span>
                    </Button>
                  </div>
                </div>

                <Field label={isBn ? 'সংযুক্ত ফাইলের নাম সম্পাদনা' : 'Attachment File Name'}>
                  <Input
                    value={draftFileName}
                    onChange={(e) => {
                      setDraftFileName(e.target.value);
                      dirtyRef.current = true;
                      setSaveStatus('unsaved');
                    }}
                    className="h-9 min-h-[36px] text-[13px]"
                  />
                </Field>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label={isBn ? 'বিভাগ (Category)' : 'Category'}>
                <Select
                  value={draftFolderId}
                  onChange={(e) => {
                    setDraftFolderId(e.target.value);
                    setDraftTopicId('');
                    dirtyRef.current = true;
                    setSaveStatus('unsaved');
                  }}
                >
                  <option value="">{isBn ? 'সাধারণ / বিভাগহীন' : 'General / No Category'}</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label={isBn ? 'টপিক (Topic)' : 'Topic'}>
                <Select
                  value={draftTopicId}
                  disabled={!draftFolderId}
                  onChange={(e) => {
                    setDraftTopicId(e.target.value);
                    dirtyRef.current = true;
                    setSaveStatus('unsaved');
                  }}
                >
                  <option value="">
                    {draftFolderId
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

              <Field label={isBn ? 'মেয়াদ শেষ (ঐচ্ছিক)' : 'Expiry Date'}>
                <Input
                  type="date"
                  value={draftExpiryDate}
                  onChange={(e) => {
                    setDraftExpiryDate(e.target.value);
                    dirtyRef.current = true;
                    setSaveStatus('unsaved');
                  }}
                />
              </Field>
            </div>

            <RichTextEditor
              noteId={`vault-item-${item.id}`}
              initialHtml={item.contentHtml ?? plainTextToRichHtml(item.content)}
              placeholder={
                isBn
                  ? 'বিস্তারিত তথ্য লিখুন বা Copy-Paste করুন…'
                  : 'Write or paste details…'
              }
              onChangeHtml={(html) => {
                setDraftHtml(html);
                dirtyRef.current = true;
                setSaveStatus('unsaved');
              }}
            />
          </div>
        )}

        {/* Attachments Section for this Vault Item */}
        <div className="pt-3 border-t border-[#DDE4F0] dark:border-[#273651] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Paperclip className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {isBn ? 'সংযুক্ত ফাইলসমূহ (PDF ও ছবি)' : 'Attached Files (PDF & Images)'}
              </span>
              <span className="text-xs font-mono px-1.5 py-0.5 rounded-md bg-[#EAF0F8] dark:bg-[#1B2740]">
                {localizeDigits(itemAttachments.length, language)}
              </span>
            </div>

            <div>
              <input
                ref={extraFileInputRef}
                type="file"
                multiple
                accept={ATTACHMENT_ACCEPT_ATTR}
                onChange={(e) => void handleExtraFilesSelected(e.target.files)}
                className="hidden"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => extraFileInputRef.current?.click()}
                disabled={!user || !isConfigured}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isBn ? 'আরও ফাইল যুক্ত করুন' : 'Attach File'}</span>
              </Button>
            </div>
          </div>

          {uploadQueue.length > 0 && (
            <div className="space-y-2">
              {uploadQueue.map((u) => (
                <div
                  key={u.localId}
                  className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#131C2E] p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium truncate">{u.fileName}</span>
                    {u.status === 'uploading' ? (
                      <button
                        type="button"
                        onClick={() => u.cancel?.()}
                        className="text-rose-600 font-semibold hover:underline cursor-pointer"
                      >
                        {isBn ? 'বাতিল' : 'Cancel'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setUploadQueue((prev) => prev.filter((x) => x.localId !== u.localId))
                        }
                        className="text-[#64748B] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {u.status === 'uploading' ? (
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 rounded-full bg-[#E2E8F0] dark:bg-[#273651] overflow-hidden">
                        <div className="h-full bg-sky-600" style={{ width: `${u.progress}%` }} />
                      </div>
                      <span className="text-[11px] font-mono w-8 text-right">{u.progress}%</span>
                    </div>
                  ) : (
                    <p className="text-xs text-rose-600">{u.error}</p>
                  )}
                </div>
              ))}
            </div>
          )}

          {itemAttachments.length === 0 ? (
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {isBn ? 'এই তথ্যের সাথে কোনো ফাইল যুক্ত নেই।' : 'No files attached to this item.'}
            </p>
          ) : (
            <div className="space-y-2">
              {itemAttachments.map((att) => {
                const isPdf = att.fileType === 'application/pdf';
                const attThumb = !isPdf ? imageThumbUrls[att.storagePath] : undefined;
                return (
                  <div
                    key={att.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#131C2E]"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenAttachment(att)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      {isPdf ? (
                        <span className="h-10 w-10 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                          <FileText className="h-5 w-5" />
                        </span>
                      ) : attThumb ? (
                        <img
                          src={attThumb}
                          alt={att.fileName}
                          className="h-10 w-10 rounded-xl object-cover shrink-0"
                        />
                      ) : (
                        <span className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
                          <ImageIcon className="h-5 w-5" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-semibold truncate group-hover:text-sky-600">
                          {att.fileName}
                        </div>
                        <div className="text-[11px] text-[#64748B] font-mono tabular-nums">
                          {formatFileSize(att.fileSize, language)}
                          {isPdf && att.pageCount
                            ? isBn
                              ? ` · ${localizeDigits(att.pageCount, language)} পৃষ্ঠা`
                              : ` · ${att.pageCount} pages`
                            : ''}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0 justify-end">
                      <Button variant="secondary" size="sm" onClick={() => onOpenAttachment(att)}>
                        <Eye className="h-3.5 w-3.5" />
                        <span>{isBn ? 'পড়ুন' : 'View'}</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 border border-[#DDE4F0] dark:border-[#273651]"
                        onClick={() => onDownloadAttachment(att)}
                        aria-label="Download"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="danger"
                        size="icon"
                        className="h-8 w-8"
                        disabled={deletingAttId === att.id}
                        onClick={() => void handleDeleteSingleAttachment(att)}
                        aria-label="Delete"
                      >
                        {deletingAttId === att.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
