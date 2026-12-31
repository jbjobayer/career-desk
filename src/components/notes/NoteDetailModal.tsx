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
  Save,
  Star,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useNotes } from '../../context/NotesContext';
import type { NoteAttachment, NoteItem, NoteTopic } from '../../types/career';
import { formatDateBD, localizeDigits } from '../../utils/formatters';
import { htmlToPlainText, plainTextToRichHtml } from '../../utils/richText';
import { formatFileSize, renameNoteAttachment } from '../../services/noteAttachmentsService';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, Input, Select } from '../ui/Input';
import { RichTextEditor } from './RichTextEditor';
import { SafeRichTextView } from './SafeRichTextView';
import { TopicAttachmentsSection } from './TopicAttachmentsSection';

type DetailMode = 'read' | 'edit';
type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

interface NoteDetailModalProps {
  open: boolean;
  note: NoteItem | null;
  initialMode: DetailMode;
  primaryAttachment: NoteAttachment | null;
  onClose: () => void;
  onOpenAttachment: (attachment: NoteAttachment) => void;
  onDownloadAttachment: (attachment: NoteAttachment) => void;
  onRequestDeleteNote: (note: NoteItem) => void;
}

export function NoteDetailModal({
  open,
  note,
  initialMode,
  primaryAttachment,
  onClose,
  onOpenAttachment,
  onDownloadAttachment,
  onRequestDeleteNote,
}: NoteDetailModalProps) {
  const { language, t } = useApp();
  const { user } = useAuth();
  const {
    subjects,
    topics,
    imageThumbUrls,
    saveNote,
    setAttachmentCount,
    upsertAttachmentLocal,
  } = useNotes();
  const isBn = language === 'bn';

  const [mode, setMode] = useState<DetailMode>(initialMode);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftHtml, setDraftHtml] = useState('');
  const [draftSubjectId, setDraftSubjectId] = useState('');
  const [draftTopicId, setDraftTopicId] = useState('');
  const [draftFileName, setDraftFileName] = useState('');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const dirtyRef = useRef(false);
  const loadedKeyRef = useRef('');
  const autoSaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open || !note) {
      loadedKeyRef.current = '';
      dirtyRef.current = false;
      return;
    }
    setMode(initialMode);
    const loadKey = `${note.id}-${open ? 'open' : 'closed'}`;
    if (loadedKeyRef.current === loadKey) return;
    loadedKeyRef.current = loadKey;
    dirtyRef.current = false;
    setDraftTitle(note.title);
    setDraftHtml(note.contentHtml ?? plainTextToRichHtml(note.content));
    setDraftSubjectId(note.subjectId ?? '');
    setDraftTopicId(note.topicId ?? '');
    setDraftFileName(primaryAttachment?.fileName ?? '');
    setSaveStatus('idle');
    setSaveError(null);
    setCopied(false);
  }, [open, note, initialMode, primaryAttachment?.fileName]);

  const noteType = useMemo(() => {
    if (note?.noteType === 'pdf' || note?.noteType === 'image') return note.noteType;
    if (primaryAttachment?.fileType === 'application/pdf') return 'pdf';
    if (primaryAttachment?.fileType.startsWith('image/')) return 'image';
    return 'text';
  }, [note?.noteType, primaryAttachment]);

  const availableTopics = useMemo(
    () => (draftSubjectId ? topics.filter((tp) => tp.subjectId === draftSubjectId) : []),
    [topics, draftSubjectId],
  );

  const subjectName = useMemo(
    () => subjects.find((s) => s.id === (draftSubjectId || note?.subjectId))?.name ?? '',
    [subjects, draftSubjectId, note?.subjectId],
  );

  const topicName = useMemo(
    () => topics.find((tp) => tp.id === (draftTopicId || note?.topicId))?.name ?? '',
    [topics, draftTopicId, note?.topicId],
  );

  const assignedTopicForAttachments = useMemo(() => {
    const tid = draftTopicId || note?.topicId;
    if (!tid) return null;
    const label = topics.find((tp) => tp.id === tid)?.name;
    return label ? { id: tid, label } : null;
  }, [draftTopicId, note?.topicId, topics]);

  const commitSave = useCallback(
    async (
      targetNoteId: string,
      payload: {
        title: string;
        contentHtml: string;
        subjectId: string | null;
        topicId: string | null;
        fileName?: string;
      },
    ) => {
      setSaveStatus('saving');
      setSaveError(null);

      const subLabel = payload.subjectId
        ? subjects.find((s) => s.id === payload.subjectId)?.name ?? ''
        : '';
      const topLabel = payload.topicId
        ? topics.find((tp) => tp.id === payload.topicId)?.name ?? ''
        : '';
      const categoryLabel =
        subLabel && topLabel
          ? `${subLabel} · ${topLabel}`
          : subLabel || (isBn ? 'সাধারণ' : 'General');

      try {
        await saveNote(targetNoteId, {
          title: payload.title.trim() || (isBn ? 'শিরোনামহীন নোট' : 'Untitled Note'),
          contentHtml: payload.contentHtml,
          subjectId: payload.subjectId,
          topicId: payload.topicId,
          category: categoryLabel,
        });

        if (
          user?.id &&
          primaryAttachment &&
          payload.fileName &&
          payload.fileName.trim() &&
          payload.fileName.trim() !== primaryAttachment.fileName
        ) {
          const renameRes = await renameNoteAttachment(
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
    [saveNote, subjects, topics, isBn, user?.id, primaryAttachment, language, upsertAttachmentLocal],
  );

  // Auto-save debounce in Edit mode
  useEffect(() => {
    if (!open || !note || mode !== 'edit' || !dirtyRef.current) return;

    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }

    const noteId = note.id;
    const payload = {
      title: draftTitle,
      contentHtml: draftHtml,
      subjectId: draftSubjectId || null,
      topicId: draftTopicId || null,
      fileName: draftFileName,
    };

    autoSaveTimerRef.current = window.setTimeout(() => {
      void commitSave(noteId, payload);
    }, 900);

    return () => {
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [
    open,
    note,
    mode,
    draftTitle,
    draftHtml,
    draftSubjectId,
    draftTopicId,
    draftFileName,
    commitSave,
  ]);

  const handleManualSave = () => {
    if (!note) return;
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    void commitSave(note.id, {
      title: draftTitle,
      contentHtml: draftHtml,
      subjectId: draftSubjectId || null,
      topicId: draftTopicId || null,
      fileName: draftFileName,
    });
  };

  const handleCopyPlainText = async () => {
    if (!note) return;
    const plain = htmlToPlainText(draftHtml) || note.content;
    try {
      await navigator.clipboard.writeText(`${draftTitle}\n\n${plain}`.trim());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleUpdateAttachmentTopics = useCallback(
    (noteId: string, updatedTopics: NoteTopic[]) => {
      void saveNote(noteId, { topics: updatedTopics });
    },
    [saveNote],
  );

  if (!open || !note) return null;

  const isFav = Boolean(note.isFavorite || note.pinned);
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
          ? draftTitle || note.title || t.notesModule.untitled
          : isBn
            ? 'নোট সম্পাদনা'
            : 'Edit Note'
      }
      maxWidth="max-w-4xl"
    >
      <div className="space-y-4">
        {/* Action Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DDE4F0] dark:border-[#273651]">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EAF0F8] dark:bg-[#1B2740] text-[#334155] dark:text-[#CBD5E1] font-semibold">
              {noteType === 'pdf'
                ? 'PDF'
                : noteType === 'image'
                  ? isBn
                    ? 'ছবি'
                    : 'Image'
                  : isBn
                    ? 'টেক্সট নোট'
                    : 'Text Note'}
            </span>
            {subjectName && (
              <span className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-medium">
                {subjectName}
              </span>
            )}
            {topicName && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 font-medium">
                {topicName}
              </span>
            )}
            <span className="text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
              {formatDateBD(note.updatedAt.slice(0, 10), language)}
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
              onClick={() => void saveNote(note.id, { isFavorite: !isFav })}
            >
              <Star
                className={`h-3.5 w-3.5 ${
                  isFav ? 'fill-amber-500 text-amber-500' : ''
                }`}
              />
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
                  <span>{isBn ? 'সম্পাদনা (Edit)' : 'Edit'}</span>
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
                  <span>{isBn ? 'সংরক্ষণ (Save)' : 'Save'}</span>
                </Button>
                {noteType === 'text' && (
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
              onClick={() => onRequestDeleteNote(note)}
              aria-label={t.common.delete}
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
            <div className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-[#F8FAFE] dark:bg-[#0F172A]/60 p-4 sm:p-5">
              <SafeRichTextView
                html={draftHtml}
                emptyFallback={
                  isBn ? 'এই নোটে কোনো লেখা যুক্ত করা হয়নি।' : 'This note has no text content yet.'
                }
              />
            </div>

            <TopicAttachmentsSection
              note={note}
              assignedTopic={assignedTopicForAttachments}
              onUpdateTopics={handleUpdateAttachmentTopics}
              onCountChange={setAttachmentCount}
            />
          </div>
        ) : (
          <div className="space-y-4">
            {/* Title */}
            <Field label={isBn ? 'নোটের শিরোনাম' : 'Note Title'}>
              <Input
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value);
                  dirtyRef.current = true;
                  setSaveStatus('unsaved');
                }}
                placeholder={t.notesModule.untitled}
              />
            </Field>

            {/* Primary Attachment Preview + Rename for Image / PDF cards */}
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
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onOpenAttachment(primaryAttachment)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>{isBn ? 'খুলুন / পড়ুন' : 'Open / Read'}</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onDownloadAttachment(primaryAttachment)}
                    >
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

            {/* Subject & Topic Change */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={isBn ? 'বিষয় (Subject)' : 'Subject'}>
                <Select
                  value={draftSubjectId}
                  onChange={(e) => {
                    setDraftSubjectId(e.target.value);
                    setDraftTopicId('');
                    dirtyRef.current = true;
                    setSaveStatus('unsaved');
                  }}
                >
                  <option value="">
                    {isBn ? 'সাধারণ / বিষয়হীন' : 'General / No Subject'}
                  </option>
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label={isBn ? 'টপিক (Topic)' : 'Topic'}>
                <Select
                  value={draftTopicId}
                  disabled={!draftSubjectId}
                  onChange={(e) => {
                    setDraftTopicId(e.target.value);
                    dirtyRef.current = true;
                    setSaveStatus('unsaved');
                  }}
                >
                  <option value="">
                    {draftSubjectId
                      ? isBn
                        ? 'সাধারণ / টপিকহীন'
                        : 'General / No Topic'
                      : isBn
                        ? 'প্রথমে বিষয় নির্বাচন করুন'
                        : 'Select subject first'}
                  </option>
                  {availableTopics.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            {/* Rich text editor */}
            <RichTextEditor
              noteId={note.id}
              initialHtml={note.contentHtml ?? plainTextToRichHtml(note.content)}
              placeholder={t.notesModule.contentPlaceholder}
              onChangeHtml={(html) => {
                setDraftHtml(html);
                dirtyRef.current = true;
                setSaveStatus('unsaved');
              }}
            />

            {/* Topic Attachments Manager */}
            <TopicAttachmentsSection
              note={note}
              assignedTopic={assignedTopicForAttachments}
              onUpdateTopics={handleUpdateAttachmentTopics}
              onCountChange={setAttachmentCount}
            />
          </div>
        )}
      </div>
    </Modal>
  );
}
