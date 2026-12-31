import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Edit3,
  FolderPlus,
  Loader2,
  Paperclip,
  Plus,
  RefreshCw,
  Save,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useNotes } from '../../context/NotesContext';
import type { NoteItem, NoteSubjectItem, NoteTopic, NoteTopicItem } from '../../types/career';
import { formatDateBD, localizeDigits } from '../../utils/formatters';
import { htmlToPlainText, plainTextToRichHtml } from '../../utils/richText';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Field, Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { EmptyState } from '../ui/EmptyState';
import { RichTextEditor } from '../notes/RichTextEditor';
import { TopicAttachmentsSection } from '../notes/TopicAttachmentsSection';

type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

export function NotesModule() {
  const { t, language } = useApp();
  const isBn = language === 'bn';
  const {
    subjects,
    topics,
    notes,
    attachmentCounts,
    isLoading,
    error,
    refreshNotes,
    addSubject,
    renameSubject,
    removeSubject,
    addTopic,
    renameTopic,
    removeTopic,
    addNote,
    saveNote,
    removeNote,
    setAttachmentCount,
  } = useNotes();

  // Filter & Sort state
  const [query, setQuery] = useState('');
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [filterTopicId, setFilterTopicId] = useState<string>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Local editor draft state for smooth auto-save + manual save
  const [draftTitle, setDraftTitle] = useState('');
  const [draftHtml, setDraftHtml] = useState('');
  const [draftSubjectId, setDraftSubjectId] = useState<string>('');
  const [draftTopicId, setDraftTopicId] = useState<string>('');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isCreatingNote, setIsCreatingNote] = useState(false);

  const loadedNoteIdRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const autoSaveTimerRef = useRef<number | null>(null);

  // Subject / Topic management modals
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<NoteSubjectItem | null>(null);
  const [subjectNameInput, setSubjectNameInput] = useState('');

  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<NoteTopicItem | null>(null);
  const [topicSubjectInput, setTopicSubjectInput] = useState('');
  const [topicNameInput, setTopicNameInput] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<
    | { type: 'note'; id: string; label: string }
    | { type: 'subject'; id: string; label: string }
    | { type: 'topic'; id: string; label: string }
    | null
  >(null);
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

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

  const filterTopics = useMemo(() => {
    if (filterSubjectId === 'all') return topics;
    return topics.filter((tp) => tp.subjectId === filterSubjectId);
  }, [topics, filterSubjectId]);

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = notes.filter((note) => {
      if (filterSubjectId !== 'all' && note.subjectId !== filterSubjectId) return false;
      if (filterTopicId !== 'all' && note.topicId !== filterTopicId) return false;
      if (onlyFavorites && !(note.isFavorite || note.pinned)) return false;
      if (!q) return true;

      const subName = note.subjectId ? subjectNameMap.get(note.subjectId) ?? '' : '';
      const topName = note.topicId ? topicNameMap.get(note.topicId) ?? '' : '';
      const hay = `${note.title} ${note.content} ${note.category} ${subName} ${topName}`.toLowerCase();
      return hay.includes(q);
    });

    return [...list].sort((a, b) => {
      const aFav = Boolean(a.isFavorite || a.pinned);
      const bFav = Boolean(b.isFavorite || b.pinned);
      if (aFav !== bFav) return aFav ? -1 : 1;
      return sortOrder === 'newest'
        ? b.updatedAt.localeCompare(a.updatedAt)
        : a.updatedAt.localeCompare(b.updatedAt);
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
  ]);

  const activeNote: NoteItem | null = useMemo(
    () => notes.find((n) => n.id === selectedId) ?? filteredNotes[0] ?? null,
    [notes, selectedId, filteredNotes],
  );

  // Sync draft state when selecting a different note
  useEffect(() => {
    if (!activeNote) {
      loadedNoteIdRef.current = null;
      dirtyRef.current = false;
      setDraftTitle('');
      setDraftHtml('');
      setDraftSubjectId('');
      setDraftTopicId('');
      setSaveStatus('idle');
      setSaveError(null);
      return;
    }

    if (loadedNoteIdRef.current === activeNote.id) return;
    loadedNoteIdRef.current = activeNote.id;
    dirtyRef.current = false;
    setDraftTitle(activeNote.title);
    setDraftHtml(activeNote.contentHtml ?? plainTextToRichHtml(activeNote.content));
    setDraftSubjectId(activeNote.subjectId ?? '');
    setDraftTopicId(activeNote.topicId ?? '');
    setSaveStatus('idle');
    setSaveError(null);
  }, [activeNote]);

  const editorTopics = useMemo(() => {
    if (!draftSubjectId) return [];
    return topics.filter((tp) => tp.subjectId === draftSubjectId);
  }, [topics, draftSubjectId]);

  const commitSave = useCallback(
    async (
      noteId: string,
      payload: {
        title: string;
        contentHtml: string;
        subjectId: string | null;
        topicId: string | null;
      },
    ) => {
      setSaveStatus('saving');
      setSaveError(null);
      const subName = payload.subjectId ? subjectNameMap.get(payload.subjectId) ?? '' : '';
      const topName = payload.topicId ? topicNameMap.get(payload.topicId) ?? '' : '';
      const categoryLabel =
        subName && topName
          ? `${subName} · ${topName}`
          : subName || (isBn ? 'সাধারণ' : 'General');

      try {
        await saveNote(noteId, {
          title: payload.title,
          contentHtml: payload.contentHtml,
          subjectId: payload.subjectId,
          topicId: payload.topicId,
          category: categoryLabel,
        });
        dirtyRef.current = false;
        setSaveStatus('saved');
      } catch (err) {
        setSaveStatus('error');
        setSaveError(
          err instanceof Error
            ? err.message
            : isBn
            ? 'নোট সংরক্ষণ করা যায়নি।'
            : 'Failed to save note.',
        );
      }
    },
    [saveNote, subjectNameMap, topicNameMap, isBn],
  );

  // Auto-save debounce (900ms after editing stops)
  useEffect(() => {
    if (!activeNote || !dirtyRef.current) return;

    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }

    const targetNoteId = activeNote.id;
    const payload = {
      title: draftTitle,
      contentHtml: draftHtml,
      subjectId: draftSubjectId || null,
      topicId: draftTopicId || null,
    };

    autoSaveTimerRef.current = window.setTimeout(() => {
      void commitSave(targetNoteId, payload);
    }, 900);

    return () => {
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [activeNote, draftTitle, draftHtml, draftSubjectId, draftTopicId, commitSave]);

  const handleManualSave = () => {
    if (!activeNote) return;
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    void commitSave(activeNote.id, {
      title: draftTitle,
      contentHtml: draftHtml,
      subjectId: draftSubjectId || null,
      topicId: draftTopicId || null,
    });
  };

  const handleCreateNote = async () => {
    if (isCreatingNote) return;
    setIsCreatingNote(true);
    setSaveError(null);
    const subId = filterSubjectId !== 'all' ? filterSubjectId : subjects[0]?.id ?? null;
    const topId =
      filterTopicId !== 'all'
        ? filterTopicId
        : subId
        ? topics.find((tp) => tp.subjectId === subId)?.id ?? null
        : null;
    const subName = subId ? subjectNameMap.get(subId) ?? '' : '';
    const topName = topId ? topicNameMap.get(topId) ?? '' : '';

    try {
      const created = await addNote({
        subjectId: subId,
        topicId: topId,
        title: t.notesModule.untitled,
        category:
          subName && topName
            ? `${subName} · ${topName}`
            : subName || (isBn ? 'সাধারণ' : 'General'),
        contentHtml: '',
        isFavorite: false,
        topics: [],
      });
      loadedNoteIdRef.current = null;
      setSelectedId(created.id);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : isBn
          ? 'নতুন নোট তৈরি করা যায়নি।'
          : 'Could not create note.',
      );
    } finally {
      setIsCreatingNote(false);
    }
  };

  const handleToggleFavorite = async (note: NoteItem) => {
    const nextFav = !(note.isFavorite || note.pinned);
    try {
      await saveNote(note.id, { isFavorite: nextFav });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to update favourite.');
    }
  };

  const handleUpdateAttachmentTopics = useCallback(
    (noteId: string, updatedTopics: NoteTopic[]) => {
      void saveNote(noteId, { topics: updatedTopics });
    },
    [saveNote],
  );

  // Subject & Topic Modal Handlers
  const openSubjectModal = (subject?: NoteSubjectItem) => {
    setModalError(null);
    if (subject) {
      setEditingSubject(subject);
      setSubjectNameInput(subject.name);
    } else {
      setEditingSubject(null);
      setSubjectNameInput('');
    }
    setSubjectModalOpen(true);
  };

  const handleSaveSubjectModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectNameInput.trim()) return;
    setModalBusy(true);
    setModalError(null);
    try {
      if (editingSubject) {
        await renameSubject(editingSubject.id, subjectNameInput);
      } else {
        const created = await addSubject(subjectNameInput);
        setFilterSubjectId(created.id);
        setFilterTopicId('all');
        if (activeNote) {
          setDraftSubjectId(created.id);
          setDraftTopicId('');
          dirtyRef.current = true;
          setSaveStatus('unsaved');
        }
      }
      setSubjectModalOpen(false);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to save subject.');
    } finally {
      setModalBusy(false);
    }
  };

  const openTopicModal = (topic?: NoteTopicItem) => {
    setModalError(null);
    if (topic) {
      setEditingTopic(topic);
      setTopicSubjectInput(topic.subjectId);
      setTopicNameInput(topic.name);
    } else {
      setEditingTopic(null);
      setTopicSubjectInput(
        draftSubjectId ||
          (filterSubjectId !== 'all' ? filterSubjectId : subjects[0]?.id ?? ''),
      );
      setTopicNameInput('');
    }
    setTopicModalOpen(true);
  };

  const handleSaveTopicModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicNameInput.trim() || !topicSubjectInput) return;
    setModalBusy(true);
    setModalError(null);
    try {
      if (editingTopic) {
        await renameTopic(editingTopic.id, topicNameInput);
      } else {
        const created = await addTopic(topicSubjectInput, topicNameInput);
        if (activeNote && draftSubjectId === created.subjectId) {
          setDraftTopicId(created.id);
          dirtyRef.current = true;
          setSaveStatus('unsaved');
        }
      }
      setTopicModalOpen(false);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to save topic.');
    } finally {
      setModalBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setModalBusy(true);
    setModalError(null);
    try {
      if (deleteTarget.type === 'note') {
        await removeNote(deleteTarget.id);
        if (selectedId === deleteTarget.id) {
          loadedNoteIdRef.current = null;
          setSelectedId(null);
        }
      } else if (deleteTarget.type === 'subject') {
        await removeSubject(deleteTarget.id);
        if (filterSubjectId === deleteTarget.id) {
          setFilterSubjectId('all');
          setFilterTopicId('all');
        }
        if (draftSubjectId === deleteTarget.id) {
          setDraftSubjectId('');
          setDraftTopicId('');
        }
      } else {
        await removeTopic(deleteTarget.id);
        if (filterTopicId === deleteTarget.id) setFilterTopicId('all');
        if (draftTopicId === deleteTarget.id) setDraftTopicId('');
      }
      setDeleteTarget(null);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setModalBusy(false);
    }
  };

  const assignedTopicForAttachments = useMemo(() => {
    if (!activeNote?.topicId) return null;
    const label = topicNameMap.get(activeNote.topicId);
    if (!label) return null;
    return { id: activeNote.topicId, label };
  }, [activeNote?.topicId, topicNameMap]);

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
              onClick={() => openSubjectModal()}
              disabled={isLoading || Boolean(error)}
            >
              <BookOpen className="h-4 w-4" />
              <span>{isBn ? 'নতুন বিষয়' : 'New Subject'}</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openTopicModal()}
              disabled={isLoading || Boolean(error) || subjects.length === 0}
            >
              <FolderPlus className="h-4 w-4" />
              <span>{isBn ? 'নতুন টপিক' : 'New Topic'}</span>
            </Button>
            <Button
              variant="primary"
              onClick={() => void handleCreateNote()}
              disabled={isLoading || Boolean(error) || isCreatingNote}
            >
              {isCreatingNote ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>{t.notesModule.newNote}</span>
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <Card className="py-12 flex flex-col items-center justify-center gap-3 text-sm text-[#334155] dark:text-[#CBD5E1]">
          <Loader2 className="h-5 w-5 animate-spin text-amber-600 dark:text-amber-400" />
          <span>
            {isBn
              ? 'Supabase থেকে আপনার নোট, বিষয় ও টপিক লোড হচ্ছে…'
              : 'Loading notes, subjects, and topics from Supabase…'}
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left column: Search, Subject/Topic Filter, Sort & Note list */}
          <Card padded={false} className="lg:col-span-4 flex flex-col overflow-hidden min-w-0">
            <div className="p-3 border-b border-[#DDE4F0] dark:border-[#273651] space-y-2.5">
              <div className="relative">
                <Search className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.common.search}
                  className="pl-9 h-10 min-h-[40px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Select
                  value={filterSubjectId}
                  onChange={(e) => {
                    setFilterSubjectId(e.target.value);
                    setFilterTopicId('all');
                  }}
                  aria-label={isBn ? 'বিষয় ফিল্টার' : 'Filter by subject'}
                  className="h-9 min-h-[36px] text-xs px-2.5"
                >
                  <option value="all">{isBn ? 'সব বিষয়' : 'All Subjects'}</option>
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </Select>

                <Select
                  value={filterTopicId}
                  onChange={(e) => setFilterTopicId(e.target.value)}
                  aria-label={isBn ? 'টপিক ফিল্টার' : 'Filter by topic'}
                  className="h-9 min-h-[36px] text-xs px-2.5"
                >
                  <option value="all">{isBn ? 'সব টপিক' : 'All Topics'}</option>
                  {filterTopics.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setOnlyFavorites((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                    onlyFavorites
                      ? 'border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                      : 'border-[#DDE4F0] dark:border-[#273651] text-[#334155] dark:text-[#CBD5E1]'
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${onlyFavorites ? 'fill-amber-500 text-amber-500' : ''}`} />
                  <span>{isBn ? 'প্রিয় নোট' : 'Favourites'}</span>
                </button>

                <Select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
                  aria-label={isBn ? 'তারিখ অনুযায়ী সাজান' : 'Sort by date'}
                  className="h-8 min-h-[32px] w-auto text-xs px-2"
                >
                  <option value="newest">{isBn ? 'নতুন আগে' : 'Newest First'}</option>
                  <option value="oldest">{isBn ? 'পুরনো আগে' : 'Oldest First'}</option>
                </Select>
              </div>

              {/* Manage active subject / topic quick edit-delete pills */}
              {(filterSubjectId !== 'all' || filterTopicId !== 'all') && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                  {filterSubjectId !== 'all' && (() => {
                    const sub = subjects.find((s) => s.id === filterSubjectId);
                    if (!sub) return null;
                    return (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-medium">
                        {sub.name}
                        <button
                          type="button"
                          onClick={() => openSubjectModal(sub)}
                          aria-label={`Edit ${sub.name}`}
                          className="hover:text-blue-900 cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({ type: 'subject', id: sub.id, label: sub.name })
                          }
                          aria-label={`Delete ${sub.name}`}
                          className="hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })()}
                  {filterTopicId !== 'all' && (() => {
                    const tp = topics.find((item) => item.id === filterTopicId);
                    if (!tp) return null;
                    return (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 font-medium">
                        {tp.name}
                        <button
                          type="button"
                          onClick={() => openTopicModal(tp)}
                          aria-label={`Edit ${tp.name}`}
                          className="hover:text-amber-950 cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({ type: 'topic', id: tp.id, label: tp.name })
                          }
                          aria-label={`Delete ${tp.name}`}
                          className="hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })()}
                </div>
              )}
            </div>

            <div className="divide-y divide-[#DDE4F0] dark:divide-[#273651] max-h-[560px] overflow-y-auto flex-1">
              {filteredNotes.length === 0 ? (
                <div className="p-6 text-center text-[14px] text-[#334155] dark:text-[#CBD5E1] space-y-2">
                  <p>
                    {notes.length === 0
                      ? isBn
                        ? 'আপনার কোনো নোট এখনো সংরক্ষিত নেই।'
                        : 'You do not have any notes yet.'
                      : t.common.noResults}
                  </p>
                  {notes.length === 0 && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void handleCreateNote()}
                    >
                      <Plus className="h-4 w-4" />
                      <span>{t.notesModule.newNote}</span>
                    </Button>
                  )}
                </div>
              ) : (
                filteredNotes.map((note) => {
                  const isSelected = activeNote?.id === note.id;
                  const count = attachmentCounts[note.id] ?? 0;
                  const isFav = Boolean(note.isFavorite || note.pinned);
                  const subLabel = note.subjectId ? subjectNameMap.get(note.subjectId) : '';
                  const topLabel = note.topicId ? topicNameMap.get(note.topicId) : '';
                  const snippet =
                    note.content ||
                    htmlToPlainText(note.contentHtml ?? '') ||
                    '—';

                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => {
                        if (activeNote && activeNote.id !== note.id && dirtyRef.current) {
                          if (autoSaveTimerRef.current) {
                            window.clearTimeout(autoSaveTimerRef.current);
                          }
                          void commitSave(activeNote.id, {
                            title: draftTitle,
                            contentHtml: draftHtml,
                            subjectId: draftSubjectId || null,
                            topicId: draftTopicId || null,
                          });
                        }
                        loadedNoteIdRef.current = null;
                        setSelectedId(note.id);
                      }}
                      className={`w-full text-left px-4 py-3.5 transition-colors duration-150 cursor-pointer ${
                        isSelected
                          ? 'bg-amber-50 dark:bg-amber-500/15'
                          : 'hover:bg-[#F5F8FD] dark:hover:bg-[#19243A]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[14.5px] font-semibold leading-[1.5] py-0.5 truncate ${
                            isSelected
                              ? 'text-amber-800 dark:text-amber-300'
                              : 'text-[#0F172A] dark:text-[#F8FAFC]'
                          }`}
                        >
                          {note.title || t.notesModule.untitled}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {count > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-mono text-[#475569] dark:text-[#94A3B8]">
                              <Paperclip className="h-3 w-3" />
                              {localizeDigits(count, language)}
                            </span>
                          )}
                          {isFav && (
                            <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500 shrink-0" />
                          )}
                        </div>
                      </div>
                      <p className="mt-1 text-[13px] text-[#334155] dark:text-[#CBD5E1] line-clamp-2 leading-[1.6]">
                        {snippet}
                      </p>
                      <p className="mt-1.5 text-xs text-[#475569] dark:text-[#94A3B8] font-mono tabular-nums truncate">
                        {subLabel
                          ? `${subLabel}${topLabel ? ` · ${topLabel}` : ''}`
                          : note.category || (isBn ? 'সাধারণ' : 'General')}{' '}
                        · {formatDateBD(note.updatedAt.slice(0, 10), language)}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </Card>

          {/* Right column: Rich Text Editor + Subject/Topic Selector + Topic Attachments */}
          <Card className="lg:col-span-8 flex flex-col min-h-[460px] min-w-0">
            {!activeNote ? (
              <EmptyState
                title={t.notesModule.selectNote}
                description={t.notesModule.selectNoteDesc}
                actionLabel={t.notesModule.newNote}
                onAction={() => void handleCreateNote()}
              />
            ) : (
              <div className="flex flex-col h-full gap-4">
                {/* Title + Save state + Favourite + Manual Save + Delete */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#DDE4F0] dark:border-[#273651]">
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => {
                      setDraftTitle(e.target.value);
                      dirtyRef.current = true;
                      setSaveStatus('unsaved');
                    }}
                    placeholder={t.notesModule.untitled}
                    aria-label={t.common.title}
                    className="text-lg font-bold bg-transparent text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none w-full leading-[1.5]"
                  />

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                    {saveStatus === 'unsaved' && (
                      <span className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                        {isBn ? 'অসংরক্ষিত' : 'Unsaved'}
                      </span>
                    )}

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleManualSave}
                      disabled={saveStatus === 'saving'}
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{isBn ? 'সংরক্ষণ' : 'Save'}</span>
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleToggleFavorite(activeNote)}
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${
                          activeNote.isFavorite || activeNote.pinned
                            ? 'fill-amber-500 text-amber-500'
                            : ''
                        }`}
                      />
                      <span>
                        {activeNote.isFavorite || activeNote.pinned
                          ? isBn
                            ? 'প্রিয় সরান'
                            : 'Unfavourite'
                          : isBn
                          ? 'প্রিয় করুন'
                          : 'Favourite'}
                      </span>
                    </Button>

                    <Button
                      variant="danger"
                      size="icon"
                      className="h-9 w-9"
                      onClick={() =>
                        setDeleteTarget({
                          type: 'note',
                          id: activeNote.id,
                          label: activeNote.title || t.notesModule.untitled,
                        })
                      }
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

                {/* Subject & Topic assignment for active note */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex items-end gap-1.5">
                    <div className="flex-1 min-w-0">
                      <Field label={isBn ? 'বিষয়' : 'Subject'}>
                        <Select
                          value={draftSubjectId}
                          onChange={(e) => {
                            setDraftSubjectId(e.target.value);
                            setDraftTopicId('');
                            dirtyRef.current = true;
                            setSaveStatus('unsaved');
                          }}
                          className="h-10 min-h-[40px] text-[13px]"
                        >
                          <option value="">
                            {isBn ? 'বিষয় নির্বাচন করুন' : 'Select subject'}
                          </option>
                          {subjects.map((sub) => (
                            <option key={sub.id} value={sub.id}>
                              {sub.name}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openSubjectModal()}
                      title={isBn ? 'নতুন বিষয় যোগ করুন' : 'Add subject'}
                      className="h-10 w-10 border border-[#CBD5E1] dark:border-[#334666]"
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>

                  <div className="flex items-end gap-1.5">
                    <div className="flex-1 min-w-0">
                      <Field label={isBn ? 'টপিক' : 'Topic'}>
                        <Select
                          value={draftTopicId}
                          onChange={(e) => {
                            setDraftTopicId(e.target.value);
                            dirtyRef.current = true;
                            setSaveStatus('unsaved');
                          }}
                          disabled={!draftSubjectId}
                          className="h-10 min-h-[40px] text-[13px]"
                        >
                          <option value="">
                            {draftSubjectId
                              ? isBn
                                ? 'টপিক নির্বাচন করুন'
                                : 'Select topic'
                              : isBn
                              ? 'প্রথমে বিষয় দিন'
                              : 'Choose subject first'}
                          </option>
                          {editorTopics.map((tp) => (
                            <option key={tp.id} value={tp.id}>
                              {tp.name}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={subjects.length === 0}
                      onClick={() => openTopicModal()}
                      title={isBn ? 'নতুন টপিক যোগ করুন' : 'Add topic'}
                      className="h-10 w-10 border border-[#CBD5E1] dark:border-[#334666]"
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Rich Text Editor (Bold, Italic, Underline, Bullet List, Numbered List) */}
                <RichTextEditor
                  noteId={activeNote.id}
                  initialHtml={activeNote.contentHtml ?? plainTextToRichHtml(activeNote.content)}
                  placeholder={t.notesModule.contentPlaceholder}
                  onChangeHtml={(html) => {
                    setDraftHtml(html);
                    dirtyRef.current = true;
                    setSaveStatus('unsaved');
                  }}
                />

                {/* Preserved Topic-wise PDF & Image Attachment System */}
                <TopicAttachmentsSection
                  note={activeNote}
                  assignedTopic={assignedTopicForAttachments}
                  onUpdateTopics={handleUpdateAttachmentTopics}
                  onCountChange={setAttachmentCount}
                />
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Create / Rename Subject Modal */}
      <Modal
        open={subjectModalOpen}
        onClose={() => setSubjectModalOpen(false)}
        title={
          editingSubject
            ? isBn
              ? 'বিষয় সম্পাদনা'
              : 'Rename Subject'
            : isBn
            ? 'নতুন বিষয় তৈরি করুন'
            : 'Create Subject'
        }
      >
        <form onSubmit={handleSaveSubjectModal} className="space-y-4">
          {modalError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/35 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
              {modalError}
            </div>
          )}
          <Field label={isBn ? 'বিষয়ের নাম *' : 'Subject Name *'}>
            <Input
              required
              autoFocus
              value={subjectNameInput}
              onChange={(e) => setSubjectNameInput(e.target.value)}
              placeholder={isBn ? 'যেমন: বাংলা সাহিত্য, সংবিধান' : 'e.g., Bangla Literature'}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setSubjectModalOpen(false)}>
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button type="submit" variant="primary" disabled={modalBusy}>
              {modalBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{isBn ? 'সংরক্ষণ করুন' : 'Save'}</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create / Rename Topic Modal */}
      <Modal
        open={topicModalOpen}
        onClose={() => setTopicModalOpen(false)}
        title={
          editingTopic
            ? isBn
              ? 'টপিক সম্পাদনা'
              : 'Rename Topic'
            : isBn
            ? 'নতুন টপিক তৈরি করুন'
            : 'Create Topic'
        }
      >
        <form onSubmit={handleSaveTopicModal} className="space-y-4">
          {modalError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/35 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
              {modalError}
            </div>
          )}
          {!editingTopic && (
            <Field label={isBn ? 'বিষয় *' : 'Subject *'}>
              <Select
                value={topicSubjectInput}
                onChange={(e) => setTopicSubjectInput(e.target.value)}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label={isBn ? 'টপিকের নাম *' : 'Topic Name *'}>
            <Input
              required
              autoFocus
              value={topicNameInput}
              onChange={(e) => setTopicNameInput(e.target.value)}
              placeholder={isBn ? 'যেমন: প্রাচীন যুগ, মৌলিক অধিকার' : 'e.g., Ancient Period'}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setTopicModalOpen(false)}>
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button type="submit" variant="primary" disabled={modalBusy}>
              {modalBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{isBn ? 'সংরক্ষণ করুন' : 'Save'}</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={isBn ? 'মুছে ফেলার নিশ্চিতকরণ' : 'Confirm Delete'}
      >
        <div className="space-y-4">
          {modalError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/35 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
              {modalError}
            </div>
          )}
          <p className="text-sm text-[#334155] dark:text-[#CBD5E1] leading-[1.6]">
            {isBn
              ? `আপনি কি নিশ্চিতভাবে "${deleteTarget?.label ?? ''}" মুছে ফেলতে চান? এই কাজটি আর ফিরিয়ে আনা যাবে না।`
              : `Are you sure you want to delete "${deleteTarget?.label ?? ''}"? This cannot be undone.`}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button variant="danger" onClick={() => void handleConfirmDelete()} disabled={modalBusy}>
              {modalBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{isBn ? 'মুছে ফেলুন' : 'Delete'}</span>
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
