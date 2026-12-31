import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useApp } from './AppContext';
import { useAuth } from './AuthContext';
import type { NoteItem, NoteSubjectItem, NoteTopicItem } from '../types/career';
import {
  createNoteRecord,
  createNoteSubject,
  createNoteTopic,
  deleteNoteRecord,
  deleteNoteSubject,
  deleteNoteTopic,
  fetchAllNotesData,
  formatNotesError,
  updateNoteRecord,
  updateNoteSubject,
  updateNoteTopic,
  type CreateNoteInput,
  type UpdateNoteInput,
} from '../services/notesService';
import {
  deleteAllNoteAttachments,
  fetchUserNoteAttachments,
} from '../services/noteAttachmentsService';

interface NotesContextValue {
  subjects: NoteSubjectItem[];
  topics: NoteTopicItem[];
  notes: NoteItem[];
  attachmentCounts: Record<string, number>;
  isLoading: boolean;
  error: string | null;
  refreshNotes: () => Promise<void>;
  addSubject: (name: string) => Promise<NoteSubjectItem>;
  renameSubject: (id: string, name: string) => Promise<NoteSubjectItem>;
  removeSubject: (id: string) => Promise<void>;
  addTopic: (subjectId: string, name: string) => Promise<NoteTopicItem>;
  renameTopic: (id: string, name: string) => Promise<NoteTopicItem>;
  removeTopic: (id: string) => Promise<void>;
  addNote: (input: CreateNoteInput) => Promise<NoteItem>;
  saveNote: (noteId: string, patch: UpdateNoteInput) => Promise<NoteItem>;
  removeNote: (noteId: string) => Promise<void>;
  setAttachmentCount: (noteId: string, count: number) => void;
}

const NotesContext = createContext<NotesContextValue | null>(null);

export function NotesProvider({ children }: { children: React.ReactNode }) {
  const { language } = useApp();
  const { user, isConfigured } = useAuth();
  const [subjects, setSubjects] = useState<NoteSubjectItem[]>([]);
  const [topics, setTopics] = useState<NoteTopicItem[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [attachmentCounts, setAttachmentCounts] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshNotes = useCallback(async () => {
    if (!user?.id || !isConfigured) {
      setSubjects([]);
      setTopics([]);
      setNotes([]);
      setAttachmentCounts({});
      setError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const [notesData, attachmentsRes] = await Promise.all([
        fetchAllNotesData(user.id, language),
        fetchUserNoteAttachments(user.id, language),
      ]);
      setSubjects(notesData.subjects);
      setTopics(notesData.topics);
      setNotes(notesData.notes);

      const counts: Record<string, number> = {};
      if (attachmentsRes.data) {
        for (const att of attachmentsRes.data) {
          counts[att.noteId] = (counts[att.noteId] ?? 0) + 1;
        }
      }
      setAttachmentCounts(counts);
    } catch (err) {
      setError(formatNotesError(err, language));
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, isConfigured, language]);

  useEffect(() => {
    void refreshNotes();
  }, [refreshNotes]);

  const addSubject = useCallback(
    async (name: string) => {
      if (!user?.id) throw new Error('Not signed in');
      const created = await createNoteSubject(user.id, name, language);
      setSubjects((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      return created;
    },
    [user?.id, language],
  );

  const renameSubject = useCallback(
    async (id: string, name: string) => {
      if (!user?.id) throw new Error('Not signed in');
      const updated = await updateNoteSubject(user.id, id, name, language);
      setSubjects((prev) =>
        prev.map((s) => (s.id === id ? updated : s)).sort((a, b) => a.name.localeCompare(b.name)),
      );
      return updated;
    },
    [user?.id, language],
  );

  const removeSubject = useCallback(
    async (id: string) => {
      if (!user?.id) throw new Error('Not signed in');
      await deleteNoteSubject(user.id, id, language);
      setSubjects((prev) => prev.filter((s) => s.id !== id));
      setTopics((prev) => prev.filter((t) => t.subjectId !== id));
      setNotes((prev) =>
        prev.map((n) => (n.subjectId === id ? { ...n, subjectId: null, topicId: null } : n)),
      );
    },
    [user?.id, language],
  );

  const addTopic = useCallback(
    async (subjectId: string, name: string) => {
      if (!user?.id) throw new Error('Not signed in');
      const created = await createNoteTopic(user.id, subjectId, name, language);
      setTopics((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      return created;
    },
    [user?.id, language],
  );

  const renameTopic = useCallback(
    async (id: string, name: string) => {
      if (!user?.id) throw new Error('Not signed in');
      const updated = await updateNoteTopic(user.id, id, name, language);
      setTopics((prev) =>
        prev.map((t) => (t.id === id ? updated : t)).sort((a, b) => a.name.localeCompare(b.name)),
      );
      return updated;
    },
    [user?.id, language],
  );

  const removeTopic = useCallback(
    async (id: string) => {
      if (!user?.id) throw new Error('Not signed in');
      await deleteNoteTopic(user.id, id, language);
      setTopics((prev) => prev.filter((t) => t.id !== id));
      setNotes((prev) => prev.map((n) => (n.topicId === id ? { ...n, topicId: null } : n)));
    },
    [user?.id, language],
  );

  const addNote = useCallback(
    async (input: CreateNoteInput) => {
      if (!user?.id) throw new Error('Not signed in');
      const created = await createNoteRecord(user.id, input, language);
      setNotes((prev) => [created, ...prev]);
      return created;
    },
    [user?.id, language],
  );

  const saveNote = useCallback(
    async (noteId: string, patch: UpdateNoteInput) => {
      if (!user?.id) throw new Error('Not signed in');
      const updated = await updateNoteRecord(user.id, noteId, patch, language);
      setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
      return updated;
    },
    [user?.id, language],
  );

  const removeNote = useCallback(
    async (noteId: string) => {
      if (!user?.id) throw new Error('Not signed in');
      await deleteNoteRecord(user.id, noteId, language);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      if ((attachmentCounts[noteId] ?? 0) > 0) {
        void deleteAllNoteAttachments(user.id, noteId, language);
      }
      setAttachmentCounts((prev) => {
        const next = { ...prev };
        delete next[noteId];
        return next;
      });
    },
    [user?.id, language, attachmentCounts],
  );

  const setAttachmentCount = useCallback((noteId: string, count: number) => {
    setAttachmentCounts((prev) =>
      prev[noteId] === count ? prev : { ...prev, [noteId]: count },
    );
  }, []);

  const value = useMemo<NotesContextValue>(
    () => ({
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
    }),
    [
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
    ],
  );

  return <NotesContext.Provider value={value}>{children}</NotesContext.Provider>;
}

export function useNotes() {
  const ctx = useContext(NotesContext);
  if (!ctx) throw new Error('useNotes must be used inside NotesProvider');
  return ctx;
}
