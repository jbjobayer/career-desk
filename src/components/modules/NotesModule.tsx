import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Download,
  Edit3,
  Eye,
  FileText,
  FolderCog,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useNotes } from '../../context/NotesContext';
import type { NoteAttachment, NoteItem, NoteType } from '../../types/career';
import { formatDateBD, localizeDigits } from '../../utils/formatters';
import { htmlToPlainText } from '../../utils/richText';
import {
  createAttachmentSignedUrl,
  downloadNoteAttachment,
  formatFileSize,
} from '../../services/noteAttachmentsService';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { EmptyState } from '../ui/EmptyState';
import { AddNoteModal } from '../notes/AddNoteModal';
import { NoteDetailModal } from '../notes/NoteDetailModal';
import { SubjectTopicManagerModal } from '../notes/SubjectTopicManagerModal';
import { PdfViewerModal } from '../notes/PdfViewerModal';
import { ImageViewerModal } from '../notes/ImageViewerModal';

export function NotesModule() {
  const { t, language } = useApp();
  const isBn = language === 'bn';
  const {
    subjects,
    topics,
    notes,
    attachments,
    attachmentCounts,
    imageThumbUrls,
    isLoading,
    error,
    refreshNotes,
    saveNote,
    removeNote,
    setAttachmentThumbUrl,
  } = useNotes();

  // Filters & sorting
  const [query, setQuery] = useState('');
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [filterTopicId, setFilterTopicId] = useState<string>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');

  // Modals state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [managerModalOpen, setManagerModalOpen] = useState(false);
  const [detailState, setDetailState] = useState<{
    noteId: string;
    mode: 'read' | 'edit';
  } | null>(null);

  // Fullscreen File Viewers
  const [viewerAttachment, setViewerAttachment] = useState<NoteAttachment | null>(null);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const [openingNoteId, setOpeningNoteId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<NoteItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const subjectNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of subjects) map.set(s.id, s.name);
    return map;
  }, [subjects]);

  const topicNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const tp of topics) map.set(tp.id, tp.name);
    return map;
  }, [topics]);

  const attachmentsByNoteId = useMemo(() => {
    const map = new Map<string, NoteAttachment[]>();
    for (const att of attachments) {
      const list = map.get(att.noteId);
      if (list) {
        list.push(att);
      } else {
        map.set(att.noteId, [att]);
      }
    }
    return map;
  }, [attachments]);

  const filterTopics = useMemo(() => {
    if (filterSubjectId === 'all') return topics;
    return topics.filter((tp) => tp.subjectId === filterSubjectId);
  }, [topics, filterSubjectId]);

  const resolveNoteType = (note: NoteItem, noteAtts: NoteAttachment[]): NoteType => {
    if (note.noteType === 'pdf' || note.noteType === 'image') return note.noteType;
    const primary = noteAtts[0];
    if (primary?.fileType === 'application/pdf') return 'pdf';
    if (primary?.fileType.startsWith('image/')) return 'image';
    return 'text';
  };

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = notes.filter((note) => {
      if (filterSubjectId !== 'all' && note.subjectId !== filterSubjectId) return false;
      if (filterTopicId !== 'all' && note.topicId !== filterTopicId) return false;
      if (onlyFavorites && !(note.isFavorite || note.pinned)) return false;
      if (!q) return true;

      const subName = note.subjectId ? subjectNameMap.get(note.subjectId) ?? '' : '';
      const topName = note.topicId ? topicNameMap.get(note.topicId) ?? '' : '';
      const noteAtts = attachmentsByNoteId.get(note.id) ?? [];
      const fileNames = noteAtts.map((a) => a.fileName).join(' ');
      const hay =
        `${note.title} ${note.content} ${note.category} ${subName} ${topName} ${fileNames}`.toLowerCase();
      return hay.includes(q);
    });

    return [...list].sort((a, b) => {
      const aFav = Boolean(a.isFavorite || a.pinned);
      const bFav = Boolean(b.isFavorite || b.pinned);
      if (aFav !== bFav) return aFav ? -1 : 1;
      return sortOrder === 'newest'
        ? b.createdAt.localeCompare(a.createdAt)
        : a.createdAt.localeCompare(b.createdAt);
    });
  }, [
    notes,
    query,
    filterSubjectId,
    filterTopicId,
    onlyFavorites,
    sortOrder,
    subjectNameMap,
    topicNameMap,
    attachmentsByNoteId,
  ]);

  const activeDetailNote = useMemo(
    () => (detailState ? notes.find((n) => n.id === detailState.noteId) ?? null : null),
    [detailState, notes],
  );

  const activeDetailPrimaryAttachment = useMemo(() => {
    if (!activeDetailNote) return null;
    const list = attachmentsByNoteId.get(activeDetailNote.id) ?? [];
    return list[0] ?? null;
  }, [activeDetailNote, attachmentsByNoteId]);

  const handleOpenAttachmentViewer = async (attachment: NoteAttachment, sourceNoteId?: string) => {
    setActionError(null);
    setOpeningNoteId(sourceNoteId ?? attachment.noteId);
    const res = await createAttachmentSignedUrl(attachment.storagePath, language);
    setOpeningNoteId(null);

    if (res.error || !res.data) {
      setActionError(
        res.error ?? (isBn ? 'ফাইলটি খোলা যায়নি।' : 'Could not open this file.'),
      );
      return;
    }

    if (attachment.fileType.startsWith('image/')) {
      setAttachmentThumbUrl(attachment.storagePath, res.data);
    }
    setViewerAttachment(attachment);
    setViewerUrl(res.data);
  };

  const handleOpenCard = (note: NoteItem, primaryAtt: NoteAttachment | null, resolvedType: NoteType) => {
    if ((resolvedType === 'pdf' || resolvedType === 'image') && primaryAtt) {
      void handleOpenAttachmentViewer(primaryAtt, note.id);
      return;
    }
    setDetailState({ noteId: note.id, mode: 'read' });
  };

  const handleDownloadAttachment = async (attachment: NoteAttachment) => {
    setActionError(null);
    setDownloadingId(attachment.id);
    const res = await downloadNoteAttachment(attachment, language);
    setDownloadingId(null);
    if (res.error) {
      setActionError(res.error);
    }
  };

  const handleToggleFavorite = async (note: NoteItem) => {
    setActionError(null);
    try {
      await saveNote(note.id, { isFavorite: !(note.isFavorite || note.pinned) });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update favourite.');
    }
  };

  const handleConfirmDeleteNote = async () => {
    if (!deleteTarget || deleteBusy) return;
    setDeleteBusy(true);
    setActionError(null);
    try {
      const targetId = deleteTarget.id;
      await removeNote(targetId);
      if (detailState?.noteId === targetId) {
        setDetailState(null);
      }
      if (viewerAttachment?.noteId === targetId) {
        setViewerAttachment(null);
        setViewerUrl(null);
      }
      setDeleteTarget(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete note.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="notes"
        title={t.modules.notes.title}
        subtitle={t.modules.notes.subtitle}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setManagerModalOpen(true)}
              disabled={isLoading || Boolean(error)}
            >
              <FolderCog className="h-4 w-4" />
              <span>{isBn ? 'বিষয় ও টপিক' : 'Subjects & Topics'}</span>
            </Button>
            <Button
              variant="primary"
              onClick={() => setAddModalOpen(true)}
              disabled={isLoading || Boolean(error)}
            >
              <Plus className="h-4 w-4" />
              <span>{isBn ? '+ নোট যুক্ত করুন' : '+ Add Note'}</span>
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <Card className="py-14 flex flex-col items-center justify-center gap-3 text-sm text-[#334155] dark:text-[#CBD5E1]">
          <Loader2 className="h-6 w-6 animate-spin text-amber-600 dark:text-amber-400" />
          <span>
            {isBn
              ? 'Supabase থেকে আপনার নোট, বিষয় ও ফাইল লোড হচ্ছে…'
              : 'Loading notes, subjects, and files from Supabase…'}
          </span>
        </Card>
      ) : error ? (
        <Card className="space-y-3 border-rose-200 dark:border-rose-500/35 bg-rose-50/60 dark:bg-rose-950/20">
          <div className="flex items-start gap-2.5 text-sm text-rose-800 dark:text-rose-200">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <div className="space-y-1 min-w-0">
              <p className="font-bold">
                {isBn ? 'My Notes লোড করা যায়নি' : 'Unable to load My Notes'}
              </p>
              <p className="break-words text-[13.5px] leading-relaxed">{error}</p>
            </div>
          </div>
          <div>
            <Button variant="secondary" size="sm" onClick={() => void refreshNotes()}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</span>
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {/* Top Filter Bar: Subject Dropdown, Topic Dropdown, Search, Favourites, Date Sort */}
          <Card className="p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
              <div className="lg:col-span-3">
                <Select
                  value={filterSubjectId}
                  onChange={(e) => {
                    setFilterSubjectId(e.target.value);
                    setFilterTopicId('all');
                  }}
                  aria-label={isBn ? 'বিষয় নির্বাচন' : 'Select Subject'}
                  className="h-10 min-h-[40px] text-[13.5px]"
                >
                  <option value="all">{isBn ? 'সব বিষয় (All Subjects)' : 'All Subjects'}</option>
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="lg:col-span-3">
                <Select
                  value={filterTopicId}
                  onChange={(e) => setFilterTopicId(e.target.value)}
                  aria-label={isBn ? 'টপিক নির্বাচন' : 'Select Topic'}
                  className="h-10 min-h-[40px] text-[13.5px]"
                >
                  <option value="all">{isBn ? 'সব টপিক (All Topics)' : 'All Topics'}</option>
                  {filterTopics.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="lg:col-span-4 relative">
                <Search className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    isBn
                      ? 'নোট বা ফাইলের নাম দিয়ে খুঁজুন…'
                      : 'Search notes or file names…'
                  }
                  className="pl-9 h-10 min-h-[40px] text-[13.5px]"
                />
              </div>

              <div className="lg:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOnlyFavorites((v) => !v)}
                  title={isBn ? 'শুধু প্রিয় নোট' : 'Only Favourites'}
                  className={`h-10 px-3 rounded-xl border inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
                    onlyFavorites
                      ? 'border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                      : 'border-[#CBD5E1] dark:border-[#334666] text-[#334155] dark:text-[#CBD5E1]'
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${onlyFavorites ? 'fill-amber-500 text-amber-500' : ''}`} />
                  <span className="hidden xl:inline">{isBn ? 'প্রিয়' : 'Starred'}</span>
                </button>

                <Select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
                  aria-label={isBn ? 'তারিখ অনুযায়ী সাজান' : 'Sort by date'}
                  className="h-10 min-h-[40px] text-xs px-2.5"
                >
                  <option value="newest">{isBn ? 'নতুন আগে' : 'Newest'}</option>
                  <option value="oldest">{isBn ? 'পুরনো আগে' : 'Oldest'}</option>
                </Select>
              </div>
            </div>

            {/* Active filter status summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569] dark:text-[#94A3B8]">
              <span>
                {isBn
                  ? `মোট ${localizeDigits(filteredNotes.length, language)}টি নোট প্রদর্শিত হচ্ছে`
                  : `Showing ${filteredNotes.length} note${filteredNotes.length === 1 ? '' : 's'}`}
              </span>

              {(filterSubjectId !== 'all' || filterTopicId !== 'all' || onlyFavorites || query.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterSubjectId('all');
                    setFilterTopicId('all');
                    setOnlyFavorites(false);
                    setQuery('');
                  }}
                  className="inline-flex items-center gap-1 text-[#2563EB] dark:text-[#60A5FA] font-semibold hover:underline cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{isBn ? 'ফিল্টার রিসেট করুন' : 'Reset Filters'}</span>
                </button>
              )}
            </div>
          </Card>

          {actionError && (
            <div className="flex items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-950/35 px-4 py-3 text-[13px] text-rose-800 dark:text-rose-200">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{actionError}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionError(null)}
                aria-label={isBn ? 'বন্ধ করুন' : 'Dismiss'}
                className="p-0.5 hover:opacity-75 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Notes Card Grid */}
          {filteredNotes.length === 0 ? (
            <Card className="py-6">
              <EmptyState
                title={
                  notes.length === 0
                    ? isBn
                      ? 'এখনো কোনো নোট যুক্ত করা হয়নি'
                      : 'No notes added yet'
                    : isBn
                      ? 'এই ফিল্টার অনুযায়ী কোনো নোট পাওয়া যায়নি'
                      : 'No notes match your filters'
                }
                description={
                  notes.length === 0
                    ? isBn
                      ? 'উপরের "+ নোট যুক্ত করুন" বাটনে ক্লিক করে লেখা, ছবি অথবা PDF নোট সংরক্ষণ করুন।'
                      : 'Click "+ Add Note" above to save rich-text notes, images, or PDF documents.'
                    : isBn
                      ? 'বিষয়, টপিক বা সার্চ শব্দ পরিবর্তন করে দেখুন।'
                      : 'Try changing the subject, topic, or search query.'
                }
                actionLabel={isBn ? '+ নোট যুক্ত করুন' : '+ Add Note'}
                onAction={() => setAddModalOpen(true)}
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredNotes.map((note) => {
                const noteAtts = attachmentsByNoteId.get(note.id) ?? [];
                const primaryAtt = noteAtts[0] ?? null;
                const resolvedType = resolveNoteType(note, noteAtts);
                const subName = note.subjectId ? subjectNameMap.get(note.subjectId) : '';
                const topName = note.topicId ? topicNameMap.get(note.topicId) : '';
                const isFav = Boolean(note.isFavorite || note.pinned);
                const totalFiles = attachmentCounts[note.id] ?? noteAtts.length;
                const snippet =
                  note.content || htmlToPlainText(note.contentHtml ?? '') || '';
                const thumbUrl =
                  resolvedType === 'image' && primaryAtt
                    ? imageThumbUrls[primaryAtt.storagePath]
                    : undefined;
                const isOpening = openingNoteId === note.id;

                const typeBadgeClass =
                  resolvedType === 'pdf'
                    ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                    : resolvedType === 'image'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                      : 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30';

                const typeLabel =
                  resolvedType === 'pdf'
                    ? 'PDF'
                    : resolvedType === 'image'
                      ? 'Image'
                      : 'Text';

                const cardTitle =
                  note.title.trim() ||
                  primaryAtt?.fileName ||
                  t.notesModule.untitled;

                return (
                  <Card
                    key={note.id}
                    padded={false}
                    className="flex flex-col overflow-hidden hover:border-[#93C5FD] dark:hover:border-[#3B527A] transition-all"
                  >
                    {/* Top strip: Type Badge + Extra files count + Favourite Star */}
                    <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-[11px] font-bold tracking-wide ${typeBadgeClass}`}
                        >
                          {resolvedType === 'pdf' ? (
                            <FileText className="h-3 w-3" />
                          ) : resolvedType === 'image' ? (
                            <ImageIcon className="h-3 w-3" />
                          ) : (
                            <BookOpen className="h-3 w-3" />
                          )}
                          <span>{typeLabel}</span>
                        </span>

                        {totalFiles > 1 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#475569] dark:text-[#94A3B8]">
                            <Paperclip className="h-3 w-3" />
                            {localizeDigits(totalFiles, language)}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleToggleFavorite(note)}
                        aria-label={isFav ? 'Unfavourite' : 'Favourite'}
                        className="h-8 w-8 rounded-lg inline-flex items-center justify-center hover:bg-[#F1F5F9] dark:hover:bg-[#1B2740] transition-colors cursor-pointer"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            isFav
                              ? 'fill-amber-500 text-amber-500'
                              : 'text-[#64748B] dark:text-[#94A3B8]'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Visual Preview Area */}
                    <div
                      onClick={() => handleOpenCard(note, primaryAtt, resolvedType)}
                      className="px-4 pb-3 flex-1 space-y-2.5 cursor-pointer group"
                    >
                      {resolvedType === 'image' && primaryAtt ? (
                        <div className="h-36 rounded-xl overflow-hidden bg-[#F1F5F9] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#273651] flex items-center justify-center">
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={cardTitle}
                              loading="lazy"
                              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                            />
                          ) : (
                            <ImageIcon className="h-8 w-8 text-emerald-500 opacity-70" />
                          )}
                        </div>
                      ) : resolvedType === 'pdf' && primaryAtt ? (
                        <div className="rounded-xl bg-[#FFF5F5] dark:bg-rose-950/20 border border-rose-200/80 dark:border-rose-500/25 p-3 flex items-center gap-3">
                          <span className="h-11 w-11 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex flex-col items-center justify-center shrink-0">
                            <FileText className="h-5 w-5" />
                            <span className="text-[8.5px] font-bold leading-none mt-0.5">PDF</span>
                          </span>
                          <div className="min-w-0 flex-1 text-xs">
                            <div className="font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                              {primaryAtt.fileName}
                            </div>
                            <div className="mt-0.5 text-[#475569] dark:text-[#94A3B8] font-mono tabular-nums">
                              {formatFileSize(primaryAtt.fileSize, language)}
                              {primaryAtt.pageCount
                                ? isBn
                                  ? ` · ${localizeDigits(primaryAtt.pageCount, language)} পৃষ্ঠা`
                                  : ` · ${primaryAtt.pageCount} pages`
                                : ''}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-xl bg-[#F8FAFE] dark:bg-[#0F172A]/60 border border-[#E2E8F0] dark:border-[#273651] p-3 min-h-[76px]">
                          <p className="text-[13px] text-[#334155] dark:text-[#CBD5E1] line-clamp-3 leading-[1.65]">
                            {snippet ||
                              (isBn
                                ? 'বিস্তারিত পড়তে Open / Read বাটনে ক্লিক করুন।'
                                : 'Click Open / Read to view full note.')}
                          </p>
                        </div>
                      )}

                      <h3 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] line-clamp-2 group-hover:text-[#2563EB] dark:group-hover:text-[#60A5FA] transition-colors">
                        {cardTitle}
                      </h3>

                      {/* Subject · Topic · Date */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-medium truncate max-w-[160px]">
                          {subName || (isBn ? 'সাধারণ' : 'General')}
                        </span>
                        {topName && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 font-medium truncate max-w-[160px]">
                            {topName}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
                        <Calendar className="h-3.5 w-3.5 shrink-0" />
                        <span>{formatDateBD(note.createdAt.slice(0, 10), language)}</span>
                      </div>
                    </div>

                    {/* Card Footer Action Buttons */}
                    <div className="px-4 py-3 bg-[#F8FAFC] dark:bg-[#0F172A]/80 border-t border-[#DDE4F0] dark:border-[#273651] flex items-center justify-between gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={isOpening}
                        onClick={() => handleOpenCard(note, primaryAtt, resolvedType)}
                        className="h-8.5 px-3 text-[12.5px]"
                      >
                        {isOpening ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                        <span>{isBn ? 'পড়ুন' : 'Open / Read'}</span>
                      </Button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailState({ noteId: note.id, mode: 'edit' })}
                          title={isBn ? 'সম্পাদনা (Edit)' : 'Edit'}
                          aria-label={isBn ? 'সম্পাদনা' : 'Edit'}
                          className="h-8.5 w-8.5 rounded-lg border border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#131C2E] text-[#334155] dark:text-[#CBD5E1] hover:border-[#3B82F6] hover:text-[#2563EB] inline-flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>

                        {primaryAtt && (
                          <button
                            type="button"
                            disabled={downloadingId === primaryAtt.id}
                            onClick={() => void handleDownloadAttachment(primaryAtt)}
                            title={isBn ? 'ডাউনলোড' : 'Download'}
                            aria-label={isBn ? 'ডাউনলোড' : 'Download'}
                            className="h-8.5 w-8.5 rounded-lg border border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#131C2E] text-[#334155] dark:text-[#CBD5E1] hover:border-emerald-500 hover:text-emerald-600 inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {downloadingId === primaryAtt.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Download className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(note)}
                          title={isBn ? 'মুছুন' : 'Delete'}
                          aria-label={isBn ? 'মুছুন' : 'Delete'}
                          className="h-8.5 w-8.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/25 inline-flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* + Add Note Modal */}
      <AddNoteModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        defaultSubjectId={filterSubjectId}
        defaultTopicId={filterTopicId}
      />

      {/* Subject & Topic Manager Modal */}
      <SubjectTopicManagerModal
        open={managerModalOpen}
        onClose={() => setManagerModalOpen(false)}
        initialSubjectId={filterSubjectId !== 'all' ? filterSubjectId : ''}
      />

      {/* Open / Read / Edit Note Modal */}
      <NoteDetailModal
        open={Boolean(activeDetailNote)}
        note={activeDetailNote}
        initialMode={detailState?.mode ?? 'read'}
        primaryAttachment={activeDetailPrimaryAttachment}
        onClose={() => setDetailState(null)}
        onOpenAttachment={(att) => void handleOpenAttachmentViewer(att)}
        onDownloadAttachment={(att) => void handleDownloadAttachment(att)}
        onRequestDeleteNote={(noteToDelete) => setDeleteTarget(noteToDelete)}
      />

      {/* Continuous Scroll Full-Screen PDF Reader */}
      <PdfViewerModal
        open={viewerAttachment?.fileType === 'application/pdf'}
        attachment={viewerAttachment}
        signedUrl={viewerUrl}
        onClose={() => {
          setViewerAttachment(null);
          setViewerUrl(null);
        }}
        onDownload={(att) => void handleDownloadAttachment(att)}
        isDownloading={Boolean(viewerAttachment && downloadingId === viewerAttachment.id)}
      />

      {/* Full-Screen Zoomable Image Viewer */}
      <ImageViewerModal
        open={Boolean(viewerAttachment && viewerAttachment.fileType.startsWith('image/'))}
        attachment={viewerAttachment}
        signedUrl={viewerUrl}
        onClose={() => {
          setViewerAttachment(null);
          setViewerUrl(null);
        }}
        onDownload={(att) => void handleDownloadAttachment(att)}
        isDownloading={Boolean(viewerAttachment && downloadingId === viewerAttachment.id)}
      />

      {/* Delete Note Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleteBusy) setDeleteTarget(null);
        }}
        title={isBn ? 'নোট মুছে ফেলার নিশ্চিতকরণ' : 'Confirm Delete Note'}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-[14px] text-[#334155] dark:text-[#CBD5E1] leading-[1.65]">
            {isBn
              ? `আপনি কি নিশ্চিতভাবে "${deleteTarget?.title || 'এই নোটটি'}" এবং এর সাথে যুক্ত ফাইলগুলো স্থায়ীভাবে মুছে ফেলতে চান? এই কাজটি আর ফিরিয়ে আনা যাবে না।`
              : `Are you sure you want to permanently delete "${deleteTarget?.title || 'this note'}" and any attached files? This action cannot be undone.`}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              disabled={deleteBusy}
              onClick={() => setDeleteTarget(null)}
            >
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              variant="danger"
              disabled={deleteBusy}
              onClick={() => void handleConfirmDeleteNote()}
            >
              {deleteBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{isBn ? 'হ্যাঁ, মুছে ফেলুন' : 'Delete'}</span>
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
