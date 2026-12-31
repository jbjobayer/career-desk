import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Edit3,
  FolderPlus,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useNotes } from '../../context/NotesContext';
import type { NoteSubjectItem, NoteTopicItem } from '../../types/career';
import { localizeDigits } from '../../utils/formatters';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';

interface SubjectTopicManagerModalProps {
  open: boolean;
  onClose: () => void;
  initialSubjectId?: string;
}

export function SubjectTopicManagerModal({
  open,
  onClose,
  initialSubjectId = '',
}: SubjectTopicManagerModalProps) {
  const { language } = useApp();
  const isBn = language === 'bn';
  const {
    subjects,
    topics,
    notes,
    attachments,
    addSubject,
    renameSubject,
    removeSubject,
    addTopic,
    renameTopic,
    removeTopic,
  } = useNotes();

  const [newSubjectName, setNewSubjectName] = useState('');
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editingSubjectName, setEditingSubjectName] = useState('');

  const [selectedSubjectForTopic, setSelectedSubjectForTopic] = useState<string>(
    initialSubjectId || subjects[0]?.id || '',
  );
  const [newTopicName, setNewTopicName] = useState('');
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [editingTopicName, setEditingTopicName] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<
    | { type: 'subject'; item: NoteSubjectItem; noteCount: number; fileCount: number }
    | { type: 'topic'; item: NoteTopicItem; noteCount: number; fileCount: number }
    | null
  >(null);

  const activeTopicSubjectId = useMemo(() => {
    if (selectedSubjectForTopic && subjects.some((s) => s.id === selectedSubjectForTopic)) {
      return selectedSubjectForTopic;
    }
    if (initialSubjectId && subjects.some((s) => s.id === initialSubjectId)) {
      return initialSubjectId;
    }
    return subjects[0]?.id ?? '';
  }, [selectedSubjectForTopic, initialSubjectId, subjects]);

  const filteredTopics = useMemo(
    () => topics.filter((tp) => tp.subjectId === activeTopicSubjectId),
    [topics, activeTopicSubjectId],
  );

  const getSubjectStats = (subjectId: string) => {
    const noteList = notes.filter((n) => n.subjectId === subjectId);
    const noteIds = new Set(noteList.map((n) => n.id));
    const fileCount = attachments.filter(
      (att) => att.subjectId === subjectId || noteIds.has(att.noteId),
    ).length;
    return { noteCount: noteList.length, fileCount };
  };

  const getTopicStats = (topicId: string) => {
    const noteList = notes.filter((n) => n.topicId === topicId);
    const noteIds = new Set(noteList.map((n) => n.id));
    const fileCount = attachments.filter(
      (att) => att.topicId === topicId || noteIds.has(att.noteId),
    ).length;
    return { noteCount: noteList.length, fileCount };
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newSubjectName.trim();
    if (!cleaned || busy) return;
    setBusy(true);
    setError(null);
    try {
      const created = await addSubject(cleaned);
      setNewSubjectName('');
      setSelectedSubjectForTopic(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create subject.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSubjectRename = async (id: string) => {
    const cleaned = editingSubjectName.trim();
    if (!cleaned || busy) return;
    setBusy(true);
    setError(null);
    try {
      await renameSubject(id, cleaned);
      setEditingSubjectId(null);
      setEditingSubjectName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename subject.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTopicName.trim();
    if (!cleaned || !activeTopicSubjectId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await addTopic(activeTopicSubjectId, cleaned);
      setNewTopicName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create topic.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTopicRename = async (id: string) => {
    const cleaned = editingTopicName.trim();
    if (!cleaned || busy) return;
    setBusy(true);
    setError(null);
    try {
      await renameTopic(id, cleaned);
      setEditingTopicId(null);
      setEditingTopicName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename topic.');
    } finally {
      setBusy(false);
    }
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDelete || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (confirmDelete.type === 'subject') {
        await removeSubject(confirmDelete.item.id);
      } else {
        await removeTopic(confirmDelete.item.id);
      }
      setConfirmDelete(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isBn ? 'বিষয় ও টপিক পরিচালনা' : 'Manage Subjects & Topics'}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}

        {/* Delete confirmation warning when subject/topic has notes or files */}
        {confirmDelete && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/35 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-[13.5px] text-amber-950 dark:text-amber-100">
                <p className="font-bold">
                  {confirmDelete.type === 'subject'
                    ? isBn
                      ? `"${confirmDelete.item.name}" বিষয়টি মুছে ফেলতে চান?`
                      : `Delete subject "${confirmDelete.item.name}"?`
                    : isBn
                      ? `"${confirmDelete.item.name}" টপিকটি মুছে ফেলতে চান?`
                      : `Delete topic "${confirmDelete.item.name}"?`}
                </p>
                {(confirmDelete.noteCount > 0 || confirmDelete.fileCount > 0) ? (
                  <p className="leading-[1.6]">
                    {isBn
                      ? `সতর্কতা: এখানে ${localizeDigits(confirmDelete.noteCount, language)}টি নোট এবং ${localizeDigits(confirmDelete.fileCount, language)}টি সংযুক্ত ফাইল রয়েছে! মুছে ফেললে সেগুলো "সাধারণ" তালিকায় থেকে যাবে (অথবা এই বিষয়ের সব টপিক মুছে যাবে)।`
                      : `Warning: This contains ${confirmDelete.noteCount} note(s) and ${confirmDelete.fileCount} attachment(s). Deleting it will unlink them into General.`}
                  </p>
                ) : (
                  <p className="leading-[1.6]">
                    {isBn
                      ? 'এই কাজটি সম্পন্ন করলে আর ফিরিয়ে আনা যাবে না।'
                      : 'This action cannot be undone.'}
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => setConfirmDelete(null)}
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={busy}
                onClick={() => void executeConfirmedDelete()}
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{isBn ? 'হ্যাঁ, মুছে ফেলুন' : 'Yes, Delete'}</span>
              </Button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Left: Subjects */}
          <div className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-[#F8FAFE] dark:bg-[#0F172A]/60 p-3.5 space-y-3">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
              <h4 className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {isBn ? 'বিষয়সমূহ (Subjects)' : 'Subjects'}
              </h4>
              <span className="text-xs font-mono px-1.5 py-0.5 rounded-md bg-[#E2E8F0] dark:bg-[#1B2740] text-[#334155] dark:text-[#CBD5E1]">
                {localizeDigits(subjects.length, language)}
              </span>
            </div>

            <form onSubmit={handleAddSubject} className="flex items-center gap-2">
              <Input
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                placeholder={isBn ? 'নতুন বিষয়ের নাম...' : 'New subject name...'}
                className="h-9 min-h-[36px] text-[13px]"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!newSubjectName.trim() || busy}
                className="h-9 shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isBn ? 'যোগ' : 'Add'}</span>
              </Button>
            </form>

            <div className="space-y-1.5 max-h-[280px] overflow-y-auto pr-1">
              {subjects.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4 text-center">
                  {isBn ? 'এখনো কোনো বিষয় তৈরি হয়নি।' : 'No subjects created yet.'}
                </p>
              ) : (
                subjects.map((sub) => {
                  const stats = getSubjectStats(sub.id);
                  const isEditing = editingSubjectId === sub.id;
                  const isSelected = activeTopicSubjectId === sub.id;

                  return (
                    <div
                      key={sub.id}
                      onClick={() => {
                        if (!isEditing) setSelectedSubjectForTopic(sub.id);
                      }}
                      className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'border-[#3B82F6] bg-blue-50/70 dark:bg-blue-500/15'
                          : 'border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#131C2E] hover:border-[#BFDBFE]'
                      } cursor-pointer`}
                    >
                      {isEditing ? (
                        <div
                          className="flex items-center gap-1.5 flex-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Input
                            value={editingSubjectName}
                            onChange={(e) => setEditingSubjectName(e.target.value)}
                            className="h-8 min-h-[32px] text-[13px]"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveSubjectRename(sub.id)}
                            className="h-8 w-8 rounded-lg bg-emerald-600 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                            aria-label="Save"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSubjectId(null)}
                            className="h-8 w-8 rounded-lg bg-[#E2E8F0] dark:bg-[#1B2740] inline-flex items-center justify-center shrink-0 cursor-pointer"
                            aria-label="Cancel"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="min-w-0 flex-1">
                            <div className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                              {sub.name}
                            </div>
                            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
                              {isBn
                                ? `${localizeDigits(stats.noteCount, language)} নোট · ${localizeDigits(stats.fileCount, language)} ফাইল`
                                : `${stats.noteCount} notes · ${stats.fileCount} files`}
                            </div>
                          </div>
                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSubjectId(sub.id);
                                setEditingSubjectName(sub.name);
                              }}
                              aria-label={isBn ? 'সম্পাদনা' : 'Edit'}
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#475569] dark:text-[#CBD5E1] hover:bg-[#E2E8F0] dark:hover:bg-[#1B2740] cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  type: 'subject',
                                  item: sub,
                                  noteCount: stats.noteCount,
                                  fileCount: stats.fileCount,
                                })
                              }
                              aria-label={isBn ? 'মুছুন' : 'Delete'}
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Topics under selected Subject */}
          <div className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-[#F8FAFE] dark:bg-[#0F172A]/60 p-3.5 space-y-3">
            <div className="flex items-center gap-2">
              <FolderPlus className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h4 className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {isBn ? 'টপিকসমূহ (Topics)' : 'Topics'}
              </h4>
              <span className="text-xs font-mono px-1.5 py-0.5 rounded-md bg-[#E2E8F0] dark:bg-[#1B2740] text-[#334155] dark:text-[#CBD5E1]">
                {localizeDigits(filteredTopics.length, language)}
              </span>
            </div>

            <Select
              value={activeTopicSubjectId}
              onChange={(e) => setSelectedSubjectForTopic(e.target.value)}
              disabled={subjects.length === 0}
              className="h-9 min-h-[36px] text-[13px]"
            >
              {subjects.length === 0 ? (
                <option value="">
                  {isBn ? 'প্রথমে বিষয় তৈরি করুন' : 'Create a subject first'}
                </option>
              ) : (
                subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))
              )}
            </Select>

            <form onSubmit={handleAddTopic} className="flex items-center gap-2">
              <Input
                value={newTopicName}
                onChange={(e) => setNewTopicName(e.target.value)}
                disabled={!activeTopicSubjectId}
                placeholder={isBn ? 'নতুন টপিকের নাম...' : 'New topic name...'}
                className="h-9 min-h-[36px] text-[13px]"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!newTopicName.trim() || !activeTopicSubjectId || busy}
                className="h-9 shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isBn ? 'যোগ' : 'Add'}</span>
              </Button>
            </form>

            <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-1">
              {!activeTopicSubjectId ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4 text-center">
                  {isBn ? 'বাম দিক থেকে বিষয় তৈরি বা নির্বাচন করুন।' : 'Select a subject on the left.'}
                </p>
              ) : filteredTopics.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4 text-center">
                  {isBn ? 'এই বিষয়ে এখনো কোনো টপিক নেই।' : 'No topics in this subject yet.'}
                </p>
              ) : (
                filteredTopics.map((tp) => {
                  const stats = getTopicStats(tp.id);
                  const isEditing = editingTopicId === tp.id;

                  return (
                    <div
                      key={tp.id}
                      className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#131C2E] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      {isEditing ? (
                        <div className="flex items-center gap-1.5 flex-1">
                          <Input
                            value={editingTopicName}
                            onChange={(e) => setEditingTopicName(e.target.value)}
                            className="h-8 min-h-[32px] text-[13px]"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveTopicRename(tp.id)}
                            className="h-8 w-8 rounded-lg bg-emerald-600 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                            aria-label="Save"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTopicId(null)}
                            className="h-8 w-8 rounded-lg bg-[#E2E8F0] dark:bg-[#1B2740] inline-flex items-center justify-center shrink-0 cursor-pointer"
                            aria-label="Cancel"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="min-w-0 flex-1">
                            <div className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                              {tp.name}
                            </div>
                            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
                              {isBn
                                ? `${localizeDigits(stats.noteCount, language)} নোট · ${localizeDigits(stats.fileCount, language)} ফাইল`
                                : `${stats.noteCount} notes · ${stats.fileCount} files`}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTopicId(tp.id);
                                setEditingTopicName(tp.name);
                              }}
                              aria-label={isBn ? 'সম্পাদনা' : 'Edit'}
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#475569] dark:text-[#CBD5E1] hover:bg-[#E2E8F0] dark:hover:bg-[#1B2740] cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  type: 'topic',
                                  item: tp,
                                  noteCount: stats.noteCount,
                                  fileCount: stats.fileCount,
                                })
                              }
                              aria-label={isBn ? 'মুছুন' : 'Delete'}
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            {isBn ? 'সম্পন্ন' : 'Done'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
