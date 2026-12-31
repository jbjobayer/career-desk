import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useApp } from './AppContext';
import { useAuth } from './AuthContext';
import type { NoteAttachment, NoteItem, NoteSubjectItem, NoteTopicItem } from '../types/career';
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
  createAttachmentSignedUrlsBatch,
  deleteAllNoteAttachments,
  fetchUserNoteAttachments,
  syncAttachmentsForNote,
  syncAttachmentsForTopicRename,
} from '../services/noteAttachmentsService';

interface NotesContextValue {
  subjects: NoteSubjectItem[];
  topics: NoteTopicItem[];
  notes: NoteItem[];
  attachments: NoteAttachment[];
  attachmentCounts: Record<string, number>;
  imageThumbUrls: Record<string, string>;
  isLoading: boolean;
  error: string | null;
  refreshNotes: () => Promise<void>;
  refreshAttachments: () => Promise<void>;
  addSubject: (name: string) => Promise<NoteSubjectItem>;
  renameSubject: (id: string, name: string) => Promise<NoteSubjectItem>;
  removeSubject: (id: string) => Promise<void>;
  addTopic: (subjectId: string, name: string) => Promise<NoteTopicItem>;
  renameTopic: (id: string, name: string) => Promise<NoteTopicItem>;
  removeTopic: (id: string) => Promise<void>;
  addNote: (input: CreateNoteInput) => Promise<NoteItem>;
  saveNote: (noteId: string, patch: UpdateNoteInput) => Promise<NoteItem>;
  removeNote: (noteId: string) => Promise<void>;
  upsertAttachmentLocal: (attachment: NoteAttachment, thumbUrl?: string) => void;
  removeAttachmentLocal: (attachmentId: string, storagePath?: string) => void;
  setAttachmentThumbUrl: (storagePath: string, signedUrl: string) => void;
  setAttachmentCount: (noteId: string, count: number) => void;
}

const NotesContext = createContext<NotesContextValue | null>(null);

export function NotesProvider({ children }: { children: React.ReactNode }) {
  const { language } = useApp();
  const { user, isConfigured } = useAuth();
  const [subjects, setSubjects] = useState<NoteSubjectItem[]>([]);
  const [topics, setTopics] = useState<NoteTopicItem[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [attachments, setAttachments] = useState<NoteAttachment[]>([]);
  const [imageThumbUrls, setImageThumbUrls] = useState<Record<string, string>>({});
  const [manualCountOverrides, setManualCountOverrides] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadThumbUrls = useCallback(
    async (items: NoteAttachment[]) => {
      const imagePaths = items
        .filter((att) => att.fileType.startsWith('image/') && Boolean(att.storagePath))
        .map((att) => att.storagePath);
      if (imagePaths.length === 0) {
        setImageThumbUrls({});
        return;
      }
      const urls = await createAttachmentSignedUrlsBatch(imagePaths, language);
      setImageThumbUrls((prev) => ({ ...prev, ...urls }));
    },
    [language],
  );

  const refreshAttachments = useCallback(async () => {
    if (!user?.id || !isConfigured) {
      setAttachments([]);
      setImageThumbUrls({});
      return;
    }
    const attachmentsRes = await fetchUserNoteAttachments(user.id, language);
    if (attachmentsRes.data) {
      setAttachments(attachmentsRes.data);
      setManualCountOverrides({});
      void loadThumbUrls(attachmentsRes.data);
    }
  }, [user?.id, isConfigured, language, loadThumbUrls]);

  const refreshNotes = useCallback(async () => {
    if (!user?.id || !isConfigured) {
      setSubjects([]);
      setTopics([]);
      setNotes([]);
      setAttachments([]);
      setImageThumbUrls({});
      setManualCountOverrides({});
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

      const attList = attachmentsRes.data ?? [];
      setAttachments(attList);
      setManualCountOverrides({});
      void loadThumbUrls(attList);
    } catch (err) {
      setError(formatNotesError(err, language));
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, isConfigured, language, loadThumbUrls]);

  useEffect(() => {
    void refreshNotes();
  }, [refreshNotes]);

  const attachmentCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const att of attachments) {
      counts[att.noteId] = (counts[att.noteId] ?? 0) + 1;
    }
    return { ...counts, ...manualCountOverrides };
  }, [attachments, manualCountOverrides]);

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
      const removedTopicIds = new Set(topics.filter((t) => t.subjectId === id).map((t) => t.id));
      setSubjects((prev) => prev.filter((s) => s.id !== id));
      setTopics((prev) => prev.filter((t) => t.subjectId !== id));
      setNotes((prev) =>
        prev.map((n) => (n.subjectId === id ? { ...n, subjectId: null, topicId: null } : n)),
      );
      setAttachments((prev) =>
        prev.map((att) =>
          att.subjectId === id || removedTopicIds.has(att.topicId)
            ? { ...att, subjectId: null, topicId: 'general', topicLabel: 'সাধারণ' }
            : att,
        ),
      );
    },
    [user?.id, language, topics],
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
      setAttachments((prev) =>
        prev.map((att) => (att.topicId === id ? { ...att, topicLabel: updated.name } : att)),
      );
      void syncAttachmentsForTopicRename(user.id, id, updated.name, language);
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
      setAttachments((prev) =>
        prev.map((att) =>
          att.topicId === id ? { ...att, topicId: 'general', topicLabel: 'সাধারণ' } : att,
        ),
      );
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

      // Keep attachments' subject_id & topic metadata in sync when note's subject/topic changes
      if (patch.subjectId !== undefined || patch.topicId !== undefined) {
        const nextSubjectId =
          patch.subjectId !== undefined ? patch.subjectId : updated.subjectId ?? null;
        const nextTopicId =
          patch.topicId !== undefined ? patch.topicId : updated.topicId ?? null;
        const matchedTopic = nextTopicId ? topics.find((tp) => tp.id === nextTopicId) : undefined;
        const resolvedTopicId = nextTopicId || 'general';
        const resolvedTopicLabel = matchedTopic?.name ?? (language === 'bn' ? 'সাধারণ' : 'General');

        setAttachments((prev) =>
          prev.map((att) =>
            att.noteId === noteId
              ? {
                  ...att,
                  subjectId: nextSubjectId,
                  topicId: resolvedTopicId,
                  topicLabel: resolvedTopicLabel,
                }
              : att,
          ),
        );
        void syncAttachmentsForNote(
          user.id,
          noteId,
          {
            subjectId: nextSubjectId,
            topicId: resolvedTopicId,
            topicLabel: resolvedTopicLabel,
          },
          language,
        );
      }

      return updated;
    },
    [user?.id, language, topics],
  );

  const removeNote = useCallback(
    async (noteId: string) => {
      if (!user?.id) throw new Error('Not signed in');
      const hadAttachments =
        (attachmentCounts[noteId] ?? 0) > 0 || attachments.some((att) => att.noteId === noteId);
      await deleteNoteRecord(user.id, noteId, language);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      setAttachments((prev) => prev.filter((att) => att.noteId !== noteId));
      if (hadAttachments) {
        void deleteAllNoteAttachments(user.id, noteId, language);
      }
      setManualCountOverrides((prev) => {
        const next = { ...prev };
        delete next[noteId];
        return next;
      });
    },
    [user?.id, language, attachmentCounts, attachments],
  );

  const upsertAttachmentLocal = useCallback((attachment: NoteAttachment, thumbUrl?: string) => {
    setAttachments((prev) => {
      const exists = prev.some((item) => item.id === attachment.id);
      if (exists) {
        return prev.map((item) => (item.id === attachment.id ? attachment : item));
      }
      return [attachment, ...prev];
    });
    setManualCountOverrides((prev) => {
      if (!(attachment.noteId in prev)) return prev;
      const next = { ...prev };
      delete next[attachment.noteId];
      return next;
    });
    if (thumbUrl) {
      setImageThumbUrls((prev) => ({ ...prev, [attachment.storagePath]: thumbUrl }));
    }
  }, []);

  const removeAttachmentLocal = useCallback((attachmentId: string, storagePath?: string) => {
    setAttachments((prev) => {
      const removed = prev.find((item) => item.id === attachmentId);
      if (removed) {
        setManualCountOverrides((curr) => {
          if (!(removed.noteId in curr)) return curr;
          const next = { ...curr };
          delete next[removed.noteId];
          return next;
        });
      }
      return prev.filter((item) => item.id !== attachmentId);
    });
    if (storagePath) {
      setImageThumbUrls((prev) => {
        const next = { ...prev };
        delete next[storagePath];
        return next;
      });
    }
  }, []);

  const setAttachmentThumbUrl = useCallback((storagePath: string, signedUrl: string) => {
    setImageThumbUrls((prev) =>
      prev[storagePath] === signedUrl ? prev : { ...prev, [storagePath]: signedUrl },
    );
  }, []);

  const setAttachmentCount = useCallback((noteId: string, count: number) => {
    setManualCountOverrides((prev) =>
      prev[noteId] === count ? prev : { ...prev, [noteId]: count },
    );
  }, []);

  const value = useMemo<NotesContextValue>(
    () => ({
      subjects,
      topics,
      notes,
      attachments,
      attachmentCounts,
      imageThumbUrls,
      isLoading,
      error,
      refreshNotes,
      refreshAttachments,
      addSubject,
      renameSubject,
      removeSubject,
      addTopic,
      renameTopic,
      removeTopic,
      addNote,
      saveNote,
      removeNote,
      upsertAttachmentLocal,
      removeAttachmentLocal,
      setAttachmentThumbUrl,
      setAttachmentCount,
    }),
    [
      subjects,
      topics,
      notes,
      attachments,
      attachmentCounts,
      imageThumbUrls,
      isLoading,
      error,
      refreshNotes,
      refreshAttachments,
      addSubject,
      renameSubject,
      removeSubject,
      addTopic,
      renameTopic,
      removeTopic,
      addNote,
      saveNote,
      removeNote,
      upsertAttachmentLocal,
      removeAttachmentLocal,
      setAttachmentThumbUrl,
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
