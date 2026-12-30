import { useCallback, useEffect, useMemo, useState } from 'react';
import { Paperclip, Pin, Plus, Search, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import type { NoteItem, NoteTopic } from '../../types/career';
import { createRecordId } from '../../services/careerService';
import {
  deleteAllNoteAttachments,
  fetchUserNoteAttachments,
} from '../../services/noteAttachmentsService';
import { formatDateBD } from '../../utils/formatters';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input, Textarea } from '../ui/Input';
import { EmptyState } from '../ui/EmptyState';
import { SampleNotice } from '../ui/SampleNotice';
import { TopicAttachmentsSection } from '../notes/TopicAttachmentsSection';

export function NotesModule() {
  const { t, language, data, updateData } = useApp();
  const { user, isConfigured } = useAuth();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(data.notes[0]?.id ?? null);
  const [attachmentCounts, setAttachmentCounts] = useState<Record<string, number>>({});

  // Load per-note attachment counts from Supabase so the note list displays badges.
  useEffect(() => {
    if (!user || !isConfigured) {
      setAttachmentCounts({});
      return;
    }
    let active = true;
    void fetchUserNoteAttachments(user.id, language).then((res) => {
      if (!active || !res.data) return;
      const counts: Record<string, number> = {};
      for (const att of res.data) {
        counts[att.noteId] = (counts[att.noteId] ?? 0) + 1;
      }
      setAttachmentCounts(counts);
    });
    return () => {
      active = false;
    };
  }, [user, isConfigured, language]);

  const handleCountChange = useCallback((noteId: string, count: number) => {
    setAttachmentCounts((prev) =>
      prev[noteId] === count ? prev : { ...prev, [noteId]: count },
    );
  }, []);

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = data.notes.filter((note) => {
      if (!q) return true;
      return (
        note.title.toLowerCase().includes(q) ||
        note.content.toLowerCase().includes(q) ||
        note.category.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [data.notes, query]);

  const activeNote = data.notes.find((n) => n.id === selectedId) ?? filteredNotes[0] ?? null;

  const createNote = () => {
    const now = new Date().toISOString();
    const note: NoteItem = {
      id: createRecordId('note'),
      origin: 'user',
      title: t.notesModule.untitled,
      category: language === 'bn' ? 'সাধারণ' : 'General',
      content: '',
      pinned: false,
      topics: [],
      createdAt: now,
      updatedAt: now,
    };
    updateData((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
    setSelectedId(note.id);
  };

  const updateNote = (id: string, patch: Partial<NoteItem>) => {
    updateData((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n,
      ),
    }));
  };

  const handleUpdateTopics = useCallback(
    (noteId: string, topics: NoteTopic[]) => {
      updateData((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id === noteId ? { ...n, topics, updatedAt: new Date().toISOString() } : n,
        ),
      }));
    },
    [updateData],
  );

  const deleteNote = (id: string) => {
    const remaining = data.notes.filter((n) => n.id !== id);
    updateData((prev) => ({ ...prev, notes: prev.notes.filter((n) => n.id !== id) }));
    if (selectedId === id) setSelectedId(remaining[0]?.id ?? null);
    if (user && isConfigured && (attachmentCounts[id] ?? 0) > 0) {
      void deleteAllNoteAttachments(user.id, id, language);
    }
    setAttachmentCounts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="notes"
        title={t.modules.notes.title}
        subtitle={t.modules.notes.subtitle}
        action={
          <Button variant="primary" onClick={createNote}>
            <Plus className="h-4 w-4" />
            <span>{t.notesModule.newNote}</span>
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Note list pane */}
        <Card padded={false} className="lg:col-span-4 flex flex-col overflow-hidden min-w-0">
          <div className="p-3 border-b border-[#DDE4F0] dark:border-[#273651]">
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
          </div>

          <div className="divide-y divide-[#DDE4F0] dark:divide-[#273651] max-h-[520px] overflow-y-auto flex-1">
            {filteredNotes.length === 0 ? (
              <div className="p-6 text-center text-[14px] text-[#334155] dark:text-[#CBD5E1]">
                {t.common.noResults}
              </div>
            ) : (
              filteredNotes.map((note) => {
                const isSelected = activeNote?.id === note.id;
                const count = attachmentCounts[note.id] ?? 0;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => setSelectedId(note.id)}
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
                            {count}
                          </span>
                        )}
                        {note.pinned && (
                          <Pin className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        )}
                      </div>
                    </div>
                    <p className="mt-1 text-[13px] text-[#334155] dark:text-[#CBD5E1] line-clamp-2 leading-[1.6]">
                      {note.content || '—'}
                    </p>
                    <p className="mt-1.5 text-xs text-[#475569] dark:text-[#94A3B8] font-mono tabular-nums">
                      {note.category} · {formatDateBD(note.updatedAt.slice(0, 10), language)}
                      {note.origin === 'sample' ? ` · ${t.common.sampleLabel}` : ''}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Note editor + topic attachments pane */}
        <Card className="lg:col-span-8 flex flex-col min-h-[420px] min-w-0">
          {!activeNote ? (
            <EmptyState
              title={t.notesModule.selectNote}
              description={t.notesModule.selectNoteDesc}
              actionLabel={t.notesModule.newNote}
              onAction={createNote}
            />
          ) : (
            <div className="flex flex-col h-full gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#DDE4F0] dark:border-[#273651]">
                <input
                  type="text"
                  value={activeNote.title}
                  onChange={(e) => updateNote(activeNote.id, { title: e.target.value })}
                  placeholder={t.notesModule.untitled}
                  aria-label={t.common.title}
                  className="text-lg font-bold bg-transparent text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none w-full leading-[1.5]"
                />

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => updateNote(activeNote.id, { pinned: !activeNote.pinned })}
                  >
                    <Pin className="h-3.5 w-3.5" />
                    <span>
                      {activeNote.pinned ? t.notesModule.unpinNote : t.notesModule.pinNote}
                    </span>
                  </Button>
                  <Button
                    variant="danger"
                    size="icon"
                    className="h-9 w-9"
                    onClick={() => deleteNote(activeNote.id)}
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="max-w-xs">
                <Input
                  value={activeNote.category}
                  onChange={(e) => updateNote(activeNote.id, { category: e.target.value })}
                  placeholder={t.notesModule.categoryPlaceholder}
                  className="h-10 min-h-[40px] text-[13px]"
                />
              </div>

              <Textarea
                value={activeNote.content}
                onChange={(e) => updateNote(activeNote.id, { content: e.target.value })}
                placeholder={t.notesModule.contentPlaceholder}
                className="min-h-[200px] resize-y text-[14.5px] leading-[1.75]"
              />

              <TopicAttachmentsSection
                note={activeNote}
                onUpdateTopics={handleUpdateTopics}
                onCountChange={handleCountChange}
              />
            </div>
          )}
        </Card>
      </div>

      <SampleNotice hasSampleItems={data.notes.some((n) => n.origin === 'sample')} />
    </div>
  );
}
