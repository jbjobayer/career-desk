import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Eye,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useNotes } from '../../context/NotesContext';
import type { NoteAttachment, NoteItem, NoteTopic } from '../../types/career';
import {
  ATTACHMENT_ACCEPT_ATTR,
  MAX_ATTACHMENT_SIZE_MB,
  createAttachmentSignedUrl,
  createAttachmentSignedUrlsBatch,
  deleteNoteAttachment,
  downloadNoteAttachment,
  fetchUserNoteAttachments,
  formatFileSize,
  getAttachmentExtensionLabel,
  uploadNoteAttachment,
} from '../../services/noteAttachmentsService';
import { createRecordId } from '../../services/careerService';
import { formatDateBD, localizeDigits } from '../../utils/formatters';
import { inspectPdfPageCount } from '../../utils/pdfUtils';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { PdfViewerModal } from './PdfViewerModal';
import { ImageViewerModal } from './ImageViewerModal';

interface UploadQueueItem {
  localId: string;
  topicId: string;
  fileName: string;
  fileSize: number;
  progress: number;
  status: 'uploading' | 'error' | 'cancelled';
  error?: string;
  cancel?: () => void;
}

interface TopicAttachmentsSectionProps {
  note: NoteItem;
  assignedTopic?: { id: string; label: string } | null;
  onUpdateTopics: (noteId: string, topics: NoteTopic[]) => void;
  onCountChange?: (noteId: string, count: number) => void;
}

const DEFAULT_TOPIC_ID = 'general';

export function TopicAttachmentsSection({
  note,
  assignedTopic,
  onUpdateTopics,
  onCountChange,
}: TopicAttachmentsSectionProps) {
  const { language } = useApp();
  const { user, session, isConfigured } = useAuth();
  const { upsertAttachmentLocal, removeAttachmentLocal } = useNotes();
  const isBn = language === 'bn';

  const [attachments, setAttachments] = useState<NoteAttachment[]>([]);
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [missingSetup, setMissingSetup] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);

  const [addingTopic, setAddingTopic] = useState(false);
  const [newTopicName, setNewTopicName] = useState('');

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NoteAttachment | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [topicToRemove, setTopicToRemove] = useState<NoteTopic | null>(null);

  const [viewerAttachment, setViewerAttachment] = useState<NoteAttachment | null>(null);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);

  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Combine default topic + assigned topic + note's custom topics + any topics discovered from Supabase metadata.
  const topics = useMemo<NoteTopic[]>(() => {
    const map = new Map<string, NoteTopic>();
    const defaultLabel = isBn ? 'সাধারণ' : 'General';
    map.set(DEFAULT_TOPIC_ID, {
      id: DEFAULT_TOPIC_ID,
      label: defaultLabel,
      createdAt: note.createdAt,
    });

    if (assignedTopic && assignedTopic.id && assignedTopic.id !== DEFAULT_TOPIC_ID) {
      map.set(assignedTopic.id, {
        id: assignedTopic.id,
        label: assignedTopic.label,
        createdAt: note.createdAt,
      });
    }

    for (const t of note.topics ?? []) {
      if (t.id && t.id !== DEFAULT_TOPIC_ID && !map.has(t.id)) {
        map.set(t.id, t);
      }
    }

    for (const att of attachments) {
      if (att.topicId && !map.has(att.topicId)) {
        map.set(att.topicId, {
          id: att.topicId,
          label: att.topicLabel || defaultLabel,
          createdAt: att.createdAt,
        });
      }
    }

    return Array.from(map.values());
  }, [note.topics, note.createdAt, assignedTopic, attachments, isBn]);

  const loadAttachments = useCallback(async () => {
    if (!user || !isConfigured) {
      setAttachments([]);
      setThumbnailUrls({});
      setLoadError(null);
      setMissingSetup(false);
      onCountChange?.(note.id, 0);
      return;
    }

    setLoading(true);
    setLoadError(null);
    setMissingSetup(false);

    const res = await fetchUserNoteAttachments(user.id, language, note.id);
    if (res.error) {
      setLoadError(res.error);
      setMissingSetup(Boolean(res.missingSetup));
      setAttachments([]);
      onCountChange?.(note.id, 0);
      setLoading(false);
      return;
    }

    const items = res.data ?? [];
    setAttachments(items);
    onCountChange?.(note.id, items.length);
    setLoading(false);

    // Fetch batch signed URLs only for image thumbnails.
    const imagePaths = items
      .filter((item) => item.fileType.startsWith('image/'))
      .map((item) => item.storagePath);
    if (imagePaths.length > 0) {
      const urls = await createAttachmentSignedUrlsBatch(imagePaths, language);
      setThumbnailUrls(urls);
    } else {
      setThumbnailUrls({});
    }
  }, [user, isConfigured, language, note.id, onCountChange]);

  useEffect(() => {
    setSearchQuery('');
    setActionError(null);
    setAddingTopic(false);
    setNewTopicName('');
    void loadAttachments();
  }, [loadAttachments]);

  const filteredAttachments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return attachments;
    return attachments.filter(
      (att) =>
        att.fileName.toLowerCase().includes(q) ||
        att.topicLabel.toLowerCase().includes(q),
    );
  }, [attachments, searchQuery]);

  const handleAddTopic = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTopicName.trim();
    if (!cleaned) return;
    const newTopic: NoteTopic = {
      id: createRecordId('topic'),
      label: cleaned,
      createdAt: new Date().toISOString(),
    };
    const existingCustom = (note.topics ?? []).filter((t) => t.id !== DEFAULT_TOPIC_ID);
    onUpdateTopics(note.id, [...existingCustom, newTopic]);
    setNewTopicName('');
    setAddingTopic(false);
  };

  const confirmRemoveTopic = () => {
    if (!topicToRemove) return;
    const updated = (note.topics ?? []).filter((t) => t.id !== topicToRemove.id);
    onUpdateTopics(note.id, updated);
    setTopicToRemove(null);
  };

  const handleFilesSelected = async (topic: NoteTopic, files: FileList | null) => {
    if (!files || files.length === 0) return;
    setActionError(null);

    if (!user || !session?.access_token || !isConfigured) {
      setActionError(
        isBn
          ? 'ফাইল আপলোড করার জন্য Supabase-এ লগইন করা থাকতে হবে।'
          : 'Please sign in with Supabase to upload files.',
      );
      return;
    }

    const fileArray = Array.from(files);

    // Clear input so the user can pick the exact same file again if desired.
    const inputEl = fileInputRefs.current[topic.id];
    if (inputEl) inputEl.value = '';

    await Promise.all(
      fileArray.map(async (file) => {
        const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        setUploadQueue((prev) => [
          {
            localId,
            topicId: topic.id,
            fileName: file.name,
            fileSize: file.size,
            progress: 2,
            status: 'uploading',
          },
          ...prev,
        ]);

        const isPdfCandidate =
          file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        const pageCount = isPdfCandidate ? await inspectPdfPageCount(file) : null;

        const result = await uploadNoteAttachment({
          userId: user.id,
          accessToken: session.access_token,
          noteId: note.id,
          subjectId: note.subjectId ?? null,
          topicId: topic.id,
          topicLabel: topic.label,
          file,
          pageCount,
          language,
          onProgress: (percent) => {
            setUploadQueue((prev) =>
              prev.map((item) =>
                item.localId === localId ? { ...item, progress: percent } : item,
              ),
            );
          },
          onRegisterCancel: (cancelFn) => {
            setUploadQueue((prev) =>
              prev.map((item) =>
                item.localId === localId ? { ...item, cancel: cancelFn } : item,
              ),
            );
          },
        });

        if (result.cancelled) {
          setUploadQueue((prev) =>
            prev.map((item) =>
              item.localId === localId
                ? { ...item, status: 'cancelled', error: result.error ?? undefined, cancel: undefined }
                : item,
            ),
          );
          return;
        }

        if (result.error || !result.data) {
          if (result.missingSetup) setMissingSetup(true);
          setUploadQueue((prev) =>
            prev.map((item) =>
              item.localId === localId
                ? {
                    ...item,
                    status: 'error',
                    error: result.error ?? (isBn ? 'আপলোড ব্যর্থ হয়েছে।' : 'Upload failed.'),
                    cancel: undefined,
                  }
                : item,
            ),
          );
          return;
        }

        // Remove completed upload bar and prepend newly saved attachment.
        setUploadQueue((prev) => prev.filter((item) => item.localId !== localId));
        const created = result.data;
        setAttachments((prev) => {
          const next = [created, ...prev];
          onCountChange?.(note.id, next.length);
          return next;
        });

        let signedThumb: string | undefined;
        if (created.fileType.startsWith('image/')) {
          const signedRes = await createAttachmentSignedUrl(created.storagePath, language);
          if (signedRes.data) {
            signedThumb = signedRes.data;
            setThumbnailUrls((prev) => ({ ...prev, [created.storagePath]: signedRes.data! }));
          }
        }
        upsertAttachmentLocal(created, signedThumb);
      }),
    );
  };

  const handleDismissQueueItem = (localId: string) => {
    setUploadQueue((prev) => prev.filter((item) => item.localId !== localId));
  };

  const handleOpenViewer = async (attachment: NoteAttachment) => {
    setActionError(null);
    setOpeningId(attachment.id);
    const res = await createAttachmentSignedUrl(attachment.storagePath, language);
    setOpeningId(null);

    if (res.error || !res.data) {
      setActionError(
        res.error ?? (isBn ? 'ফাইলটি খোলা যায়নি।' : 'Could not open this file.'),
      );
      return;
    }

    if (attachment.fileType.startsWith('image/')) {
      setThumbnailUrls((prev) => ({ ...prev, [attachment.storagePath]: res.data! }));
    }
    setViewerAttachment(attachment);
    setViewerUrl(res.data);
  };

  const handleDownload = async (attachment: NoteAttachment) => {
    setActionError(null);
    setDownloadingId(attachment.id);
    const res = await downloadNoteAttachment(attachment, language);
    setDownloadingId(null);
    if (res.error) {
      setActionError(res.error);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !user) return;
    setIsDeleting(true);
    setActionError(null);
    const res = await deleteNoteAttachment(user.id, deleteTarget, language);
    setIsDeleting(false);

    if (res.error) {
      setActionError(res.error);
      setDeleteTarget(null);
      return;
    }

    const removedId = deleteTarget.id;
    const removedPath = deleteTarget.storagePath;
    setAttachments((prev) => {
      const next = prev.filter((item) => item.id !== removedId);
      onCountChange?.(note.id, next.length);
      return next;
    });
    removeAttachmentLocal(removedId, removedPath);
    setThumbnailUrls((prev) => {
      const next = { ...prev };
      delete next[removedPath];
      return next;
    });
    if (viewerAttachment?.id === removedId) {
      setViewerAttachment(null);
      setViewerUrl(null);
    }
    setDeleteTarget(null);
  };

  return (
    <section
      aria-label={isBn ? 'টপিক অনুযায়ী ফাইল সংযুক্তি' : 'Topic-wise file attachments'}
      className="pt-4 mt-2 border-t border-[#DDE4F0] dark:border-[#273651] space-y-4"
    >
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="h-7 w-7 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Paperclip className="h-4 w-4" />
            </span>
            <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {isBn ? 'টপিক ও ফাইল সংযুক্তি' : 'Topics & Attachments'}
            </h3>
            <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-lg bg-[#EAF0F8] dark:bg-[#1B2740] text-[#334155] dark:text-[#CBD5E1]">
              {attachments.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8] leading-[1.5]">
            {isBn
              ? `সমর্থিত ফাইল: PDF, JPG, JPEG, PNG, WEBP · সর্বোচ্চ ${MAX_ATTACHMENT_SIZE_MB} MB / ফাইল`
              : `Supported: PDF, JPG, JPEG, PNG, WEBP · Max ${MAX_ATTACHMENT_SIZE_MB} MB per file`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setAddingTopic((prev) => !prev)}
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>{isBn ? 'নতুন টপিক' : 'New Topic'}</span>
          </Button>
          {user && isConfigured && (
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={() => {
                void loadAttachments();
              }}
              aria-label={isBn ? 'রিফ্রেশ করুন' : 'Refresh'}
              title={isBn ? 'ফাইল তালিকা রিফ্রেশ করুন' : 'Refresh attachments'}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          )}
        </div>
      </div>

      {/* Inline add-topic form */}
      {addingTopic && (
        <form
          onSubmit={handleAddTopic}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-3 rounded-xl bg-[#F5F8FD] dark:bg-[#19243A] border border-[#DDE4F0] dark:border-[#273651]"
        >
          <Input
            value={newTopicName}
            onChange={(e) => setNewTopicName(e.target.value)}
            placeholder={
              isBn
                ? 'টপিকের নাম লিখুন (যেমন: অধ্যায় ১, বিগত প্রশ্ন)'
                : 'Topic name (e.g. Chapter 1, Past Papers)'
            }
            className="h-9 min-h-[36px] text-[13.5px]"
            autoFocus
          />
          <div className="flex items-center gap-2 shrink-0">
            <Button type="submit" variant="primary" size="sm" disabled={!newTopicName.trim()}>
              {isBn ? 'টপিক যুক্ত করুন' : 'Add Topic'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setAddingTopic(false);
                setNewTopicName('');
              }}
            >
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
          </div>
        </form>
      )}

      {/* Search attachments */}
      {attachments.length > 0 && (
        <div className="relative max-w-sm">
          <Search className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isBn ? 'ফাইলের নাম দিয়ে খুঁজুন...' : 'Search files by name...'}
            className="pl-9 h-9 min-h-[36px] text-[13px]"
          />
        </div>
      )}

      {/* Auth / Setup / Action Errors */}
      {!isConfigured || !user ? (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-[13px] text-amber-900 dark:text-amber-200 leading-[1.55]">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            {isBn
              ? 'ফাইল আপলোড, দেখা ও নিরাপদে সংরক্ষণের জন্য Supabase-এ লগইন থাকা প্রয়োজন।'
              : 'Sign in with Supabase to upload, view, and securely store topic attachments.'}
          </span>
        </div>
      ) : null}

      {loadError && (
        <div className="flex items-start justify-between gap-2.5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-[13px] text-rose-800 dark:text-rose-200 leading-[1.55]">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p>{loadError}</p>
              {missingSetup && (
                <p className="text-xs opacity-90">
                  {isBn
                    ? 'Storage Bucket: note-attachments (Private, 15 MB)'
                    : 'Storage bucket: note-attachments (Private, 15 MB)'}
                </p>
              )}
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void loadAttachments();
            }}
            className="shrink-0"
          >
            {isBn ? 'আবার চেষ্টা' : 'Retry'}
          </Button>
        </div>
      )}

      {actionError && (
        <div className="flex items-start justify-between gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-[13px] text-rose-800 dark:text-rose-200 leading-[1.55]">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label={isBn ? 'বন্ধ করুন' : 'Dismiss'}
            className="p-0.5 hover:opacity-75 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Topics grid / list */}
      <div className="space-y-3.5">
        {topics.map((topic) => {
          const isDefault = topic.id === DEFAULT_TOPIC_ID;
          const topicFiles = filteredAttachments.filter((att) => att.topicId === topic.id);
          const totalTopicFiles = attachments.filter((att) => att.topicId === topic.id).length;
          const topicUploads = uploadQueue.filter((item) => item.topicId === topic.id);

          // Hide empty non-matching topics while actively searching.
          if (searchQuery.trim() && topicFiles.length === 0 && topicUploads.length === 0) {
            return null;
          }

          const isCustomRemovable =
            !isDefault &&
            totalTopicFiles === 0 &&
            (note.topics ?? []).some((t) => t.id === topic.id);

          return (
            <div
              key={topic.id}
              className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-[#F8FAFE] dark:bg-[#0F172A]/60 overflow-hidden"
            >
              {/* Topic bar */}
              <div className="px-3.5 py-2.5 bg-white/80 dark:bg-[#131C2E] border-b border-[#DDE4F0] dark:border-[#273651] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                    {topic.label}
                  </span>
                  <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-[#EAF0F8] dark:bg-[#1B2740] text-[#475569] dark:text-[#94A3B8]">
                    {totalTopicFiles}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    ref={(el) => {
                      fileInputRefs.current[topic.id] = el;
                    }}
                    type="file"
                    multiple
                    accept={ATTACHMENT_ACCEPT_ATTR}
                    onChange={(e) => {
                      void handleFilesSelected(topic, e.target.files);
                    }}
                    className="hidden"
                    aria-hidden="true"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={!user || !isConfigured}
                    onClick={() => fileInputRefs.current[topic.id]?.click()}
                    className="h-8 px-2.5 text-[12.5px]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isBn ? 'ফাইল যুক্ত করুন' : 'Add File'}</span>
                  </Button>

                  {isCustomRemovable && (
                    <button
                      type="button"
                      onClick={() => setTopicToRemove(topic)}
                      aria-label={isBn ? 'টপিক মুছুন' : 'Remove topic'}
                      title={isBn ? 'খালি টপিক মুছুন' : 'Remove empty topic'}
                      className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#64748B] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Active uploads queue for this topic */}
              {topicUploads.length > 0 && (
                <div className="p-3 space-y-2 border-b border-[#DDE4F0] dark:border-[#273651] bg-[#EFF6FF]/60 dark:bg-[#1B2740]/50">
                  {topicUploads.map((item) => (
                    <div
                      key={item.localId}
                      className="rounded-xl bg-white dark:bg-[#131C2E] border border-[#DDE4F0] dark:border-[#273651] p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex items-center gap-2">
                          {item.status === 'uploading' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB] shrink-0" />
                          ) : (
                            <AlertCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                          )}
                          <span className="text-[13px] font-medium text-[#0F172A] dark:text-[#F8FAFC] truncate">
                            {item.fileName}
                          </span>
                          <span className="text-[11px] font-mono text-[#64748B] shrink-0">
                            {formatFileSize(item.fileSize, language)}
                          </span>
                        </div>

                        {item.status === 'uploading' ? (
                          <button
                            type="button"
                            onClick={() => item.cancel?.()}
                            className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline px-2 py-0.5 cursor-pointer shrink-0"
                          >
                            {isBn ? 'বাতিল' : 'Cancel'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDismissQueueItem(item.localId)}
                            aria-label={isBn ? 'বন্ধ করুন' : 'Dismiss'}
                            className="text-[#64748B] hover:text-[#0F172A] dark:hover:text-white cursor-pointer shrink-0"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {item.status === 'uploading' ? (
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 rounded-full bg-[#E2E8F0] dark:bg-[#273651] overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-[#2563EB] to-[#4F46E5] transition-all duration-150"
                              style={{ width: `${item.progress}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-mono tabular-nums text-[#334155] dark:text-[#CBD5E1] w-9 text-right">
                            {item.progress}%
                          </span>
                        </div>
                      ) : (
                        <p className="text-xs text-rose-700 dark:text-rose-300 leading-[1.45]">
                          {item.error}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Attachment list */}
              <div className="p-3">
                {loading && attachments.length === 0 ? (
                  <div className="py-5 flex items-center justify-center gap-2 text-[13px] text-[#475569] dark:text-[#94A3B8]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
                    <span>{isBn ? 'ফাইল লোড হচ্ছে...' : 'Loading files...'}</span>
                  </div>
                ) : topicFiles.length === 0 ? (
                  <div className="py-5 text-center text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                    {searchQuery.trim()
                      ? isBn
                        ? 'এই নামে কোনো ফাইল পাওয়া যায়নি'
                        : 'No matching files found'
                      : isBn
                        ? 'এখনো কোনো ফাইল যুক্ত করা হয়নি'
                        : 'No files attached yet'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {topicFiles.map((file) => {
                      const isPdf = file.fileType === 'application/pdf';
                      const thumbUrl = !isPdf ? thumbnailUrls[file.storagePath] : undefined;
                      const extLabel = getAttachmentExtensionLabel(file.fileType, file.fileName);

                      return (
                        <div
                          key={file.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white dark:bg-[#131C2E] border border-[#DDE4F0] dark:border-[#273651] hover:border-[#BFDBFE] dark:hover:border-[#3B527A] transition-colors"
                        >
                          {/* Thumbnail / Icon + metadata */}
                          <button
                            type="button"
                            onClick={() => {
                              void handleOpenViewer(file);
                            }}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                          >
                            {isPdf ? (
                              <span className="h-12 w-12 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 flex flex-col items-center justify-center shrink-0">
                                <FileText className="h-5 w-5" />
                                <span className="text-[9px] font-bold leading-none mt-0.5">
                                  PDF
                                </span>
                              </span>
                            ) : thumbUrl ? (
                              <img
                                src={thumbUrl}
                                alt={file.fileName}
                                loading="lazy"
                                className="h-12 w-12 rounded-xl object-cover border border-[#DDE4F0] dark:border-[#273651] shrink-0 group-hover:scale-[1.03] transition-transform"
                              />
                            ) : (
                              <span className="h-12 w-12 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                                <ImageIcon className="h-5 w-5" />
                              </span>
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate group-hover:text-[#2563EB] dark:group-hover:text-[#60A5FA] transition-colors">
                                {file.fileName}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#475569] dark:text-[#94A3B8] font-mono tabular-nums">
                                <span
                                  className={`font-semibold ${
                                    isPdf
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-[#2563EB] dark:text-[#60A5FA]'
                                  }`}
                                >
                                  {extLabel}
                                </span>
                                <span>·</span>
                                <span>{formatFileSize(file.fileSize, language)}</span>
                                {isPdf && file.pageCount ? (
                                  <>
                                    <span>·</span>
                                    <span>
                                      {isBn
                                        ? `${localizeDigits(file.pageCount, language)} পৃষ্ঠা`
                                        : `${file.pageCount} pages`}
                                    </span>
                                  </>
                                ) : null}
                                <span>·</span>
                                <span>{formatDateBD(file.createdAt.slice(0, 10), language)}</span>
                              </div>
                            </div>
                          </button>

                          {/* Actions: View / Download / Delete */}
                          <div className="flex items-center gap-1.5 shrink-0 justify-end">
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={openingId === file.id}
                              onClick={() => {
                                void handleOpenViewer(file);
                              }}
                              className="h-8 px-2.5 text-[12px]"
                            >
                              {openingId === file.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                              <span>{isBn ? 'দেখুন' : 'View'}</span>
                            </Button>

                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 border border-[#DDE4F0] dark:border-[#273651]"
                              disabled={downloadingId === file.id}
                              onClick={() => {
                                void handleDownload(file);
                              }}
                              aria-label={isBn ? 'ডাউনলোড' : 'Download'}
                              title={isBn ? 'ডাউনলোড করুন' : 'Download file'}
                            >
                              {downloadingId === file.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Download className="h-3.5 w-3.5" />
                              )}
                            </Button>

                            <Button
                              variant="danger"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => setDeleteTarget(file)}
                              aria-label={isBn ? 'মুছুন' : 'Delete'}
                              title={isBn ? 'ফাইল মুছুন' : 'Delete file'}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {searchQuery.trim() &&
          filteredAttachments.length === 0 &&
          uploadQueue.length === 0 && (
            <div className="py-6 text-center text-[13.5px] text-[#64748B] dark:text-[#94A3B8] rounded-xl border border-dashed border-[#DDE4F0] dark:border-[#273651]">
              {isBn
                ? `"${searchQuery.trim()}" নামে কোনো ফাইল পাওয়া যায়নি।`
                : `No files matched "${searchQuery.trim()}".`}
            </div>
          )}
      </div>

      {/* Delete file confirmation modal */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => {
          if (!isDeleting) setDeleteTarget(null);
        }}
        title={isBn ? 'ফাইলটি মুছে ফেলবেন?' : 'Delete attachment?'}
        maxWidth="max-w-md"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
            >
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={isDeleting}
              onClick={() => {
                void handleConfirmDelete();
              }}
            >
              {isDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{isBn ? 'হ্যাঁ, মুছে ফেলুন' : 'Delete'}</span>
            </Button>
          </>
        }
      >
        <p className="text-[14px] text-[#334155] dark:text-[#CBD5E1] leading-[1.65]">
          {isBn
            ? `"${deleteTarget?.fileName ?? ''}" ফাইলটি স্থায়ীভাবে Supabase Storage থেকে মুছে যাবে। এই কাজটি আর ফিরিয়ে আনা যাবে না।`
            : `"${deleteTarget?.fileName ?? ''}" will be permanently deleted from Supabase Storage. This action cannot be undone.`}
        </p>
      </Modal>

      {/* Delete empty topic confirmation modal */}
      <Modal
        open={topicToRemove !== null}
        onClose={() => setTopicToRemove(null)}
        title={isBn ? 'টপিকটি মুছে ফেলবেন?' : 'Remove topic?'}
        maxWidth="max-w-sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setTopicToRemove(null)}>
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button variant="danger" size="sm" onClick={confirmRemoveTopic}>
              {isBn ? 'মুছুন' : 'Remove'}
            </Button>
          </>
        }
      >
        <p className="text-[14px] text-[#334155] dark:text-[#CBD5E1] leading-[1.6]">
          {isBn
            ? `"${topicToRemove?.label ?? ''}" টপিকটি এই নোট থেকে সরানো হবে।`
            : `Remove "${topicToRemove?.label ?? ''}" topic from this note?`}
        </p>
      </Modal>

      {/* In-app PDF Viewer */}
      <PdfViewerModal
        open={viewerAttachment?.fileType === 'application/pdf'}
        attachment={viewerAttachment}
        signedUrl={viewerUrl}
        onClose={() => {
          setViewerAttachment(null);
          setViewerUrl(null);
        }}
        onDownload={(att) => {
          void handleDownload(att);
        }}
        isDownloading={Boolean(viewerAttachment && downloadingId === viewerAttachment.id)}
      />

      {/* Fullscreen Zoomable Image Viewer */}
      <ImageViewerModal
        open={Boolean(viewerAttachment && viewerAttachment.fileType.startsWith('image/'))}
        attachment={viewerAttachment}
        signedUrl={viewerUrl}
        onClose={() => {
          setViewerAttachment(null);
          setViewerUrl(null);
        }}
        onDownload={(att) => {
          void handleDownload(att);
        }}
        isDownloading={Boolean(viewerAttachment && downloadingId === viewerAttachment.id)}
      />
    </section>
  );
}
