import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Edit3,
  Eye,
  FolderPlus,
  Loader2,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  BankQuestion,
  ExamSubject,
  ExamTopic,
  QuestionDifficulty,
} from '../../types/career';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useExamBank } from '../../context/ExamBankContext';
import { localizeDigits } from '../../utils/formatters';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Field, Input, Select, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { EmptyState } from '../ui/EmptyState';
import { QuestionCreationPanel, type CreationMethod } from './QuestionCreationPanel';

export function QuestionBankTab() {
  const { language } = useApp();
  const { user } = useAuth();
  const {
    subjects,
    topics,
    questions,
    isAdmin,
    addSubject,
    editSubject,
    removeSubject,
    addTopic,
    editTopic,
    removeTopic,
    addQuestions,
    editQuestion,
    removeQuestion,
  } = useExamBank();

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<QuestionDifficulty | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [showCreator, setShowCreator] = useState(false);
  const [creatorMethod, setCreatorMethod] = useState<CreationMethod>('manual');

  // Subject/Topic modals
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<ExamSubject | null>(null);
  const [subjectName, setSubjectName] = useState('');
  const [subjectDesc, setSubjectDesc] = useState('');
  const [subjectShared, setSubjectShared] = useState(false);

  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<ExamTopic | null>(null);
  const [topicSubjectId, setTopicSubjectId] = useState('');
  const [topicName, setTopicName] = useState('');
  const [topicShared, setTopicShared] = useState(false);

  // Question preview / edit / delete modals
  const [previewQuestion, setPreviewQuestion] = useState<BankQuestion | null>(null);
  const [editingQuestion, setEditingQuestion] = useState<BankQuestion | null>(null);
  const [editForm, setEditForm] = useState<{
    subjectId: string;
    topicId: string;
    questionText: string;
    options: [string, string, string, string];
    correctIndex: number;
    explanation: string;
    difficulty: QuestionDifficulty;
    source: string;
    examName: string;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<
    | { type: 'question'; id: string; label: string }
    | { type: 'subject'; id: string; label: string }
    | { type: 'topic'; id: string; label: string }
    | null
  >(null);

  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const canManage = (ownerId: string | null) =>
    isAdmin || (Boolean(user?.id) && ownerId === user?.id);

  const subjectCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of questions) {
      map.set(q.subjectId, (map.get(q.subjectId) ?? 0) + 1);
    }
    return map;
  }, [questions]);

  const topicCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of questions) {
      if (q.topicId) {
        map.set(q.topicId, (map.get(q.topicId) ?? 0) + 1);
      }
    }
    return map;
  }, [questions]);

  const visibleTopics = useMemo(() => {
    if (selectedSubjectId === 'all') return topics;
    return topics.filter((t) => t.subjectId === selectedSubjectId);
  }, [topics, selectedSubjectId]);

  const filteredQuestions = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    return questions.filter((q) => {
      if (selectedSubjectId !== 'all' && q.subjectId !== selectedSubjectId) return false;
      if (selectedTopicId !== 'all' && q.topicId !== selectedTopicId) return false;
      if (difficultyFilter !== 'all' && q.difficulty !== difficultyFilter) return false;
      if (qLower) {
        const hay = `${q.questionText} ${q.options.join(' ')} ${q.source} ${q.examName} ${q.explanation}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });
  }, [questions, selectedSubjectId, selectedTopicId, difficultyFilter, searchQuery]);

  const openCreatorWith = (method: CreationMethod) => {
    setCreatorMethod(method);
    setShowCreator(true);
  };

  const openSubjectModal = (subject?: ExamSubject) => {
    setActionError(null);
    if (subject) {
      setEditingSubject(subject);
      setSubjectName(subject.name);
      setSubjectDesc(subject.description);
      setSubjectShared(subject.isShared);
    } else {
      setEditingSubject(null);
      setSubjectName('');
      setSubjectDesc('');
      setSubjectShared(false);
    }
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectName.trim()) return;
    setActionBusy(true);
    setActionError(null);
    try {
      if (editingSubject) {
        await editSubject(editingSubject.id, { name: subjectName, description: subjectDesc });
      } else {
        await addSubject({
          name: subjectName,
          description: subjectDesc,
          isShared: isAdmin && subjectShared,
        });
      }
      setSubjectModalOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save subject.');
    } finally {
      setActionBusy(false);
    }
  };

  const openTopicModal = (topic?: ExamTopic) => {
    setActionError(null);
    if (topic) {
      setEditingTopic(topic);
      setTopicSubjectId(topic.subjectId);
      setTopicName(topic.name);
      setTopicShared(topic.isShared);
    } else {
      setEditingTopic(null);
      setTopicSubjectId(selectedSubjectId !== 'all' ? selectedSubjectId : subjects[0]?.id ?? '');
      setTopicName('');
      setTopicShared(false);
    }
    setTopicModalOpen(true);
  };

  const handleSaveTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicName.trim() || !topicSubjectId) return;
    setActionBusy(true);
    setActionError(null);
    try {
      if (editingTopic) {
        await editTopic(editingTopic.id, { name: topicName });
      } else {
        await addTopic({
          subjectId: topicSubjectId,
          name: topicName,
          isShared: isAdmin && topicShared,
        });
      }
      setTopicModalOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save topic.');
    } finally {
      setActionBusy(false);
    }
  };

  const openEditQuestion = (q: BankQuestion) => {
    setActionError(null);
    setEditingQuestion(q);
    setEditForm({
      subjectId: q.subjectId,
      topicId: q.topicId ?? '',
      questionText: q.questionText,
      options: [...q.options] as [string, string, string, string],
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      difficulty: q.difficulty,
      source: q.source,
      examName: q.examName,
    });
  };

  const handleSaveQuestionEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQuestion || !editForm) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await editQuestion(editingQuestion.id, {
        subjectId: editForm.subjectId,
        topicId: editForm.topicId || null,
        questionText: editForm.questionText,
        options: editForm.options,
        correctIndex: editForm.correctIndex,
        explanation: editForm.explanation,
        difficulty: editForm.difficulty,
        source: editForm.source,
        examName: editForm.examName,
        sourceType: editingQuestion.sourceType,
        sourcePage: editingQuestion.sourcePage,
      });
      setEditingQuestion(null);
      setEditForm(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update question.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setActionBusy(true);
    setActionError(null);
    try {
      if (deleteTarget.type === 'question') {
        await removeQuestion(deleteTarget.id);
      } else if (deleteTarget.type === 'subject') {
        await removeSubject(deleteTarget.id);
        if (selectedSubjectId === deleteTarget.id) setSelectedSubjectId('all');
      } else {
        await removeTopic(deleteTarget.id);
        if (selectedTopicId === deleteTarget.id) setSelectedTopicId('all');
      }
      setDeleteTarget(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const difficultyLabel = (d: QuestionDifficulty) =>
    language === 'bn'
      ? d === 'easy'
        ? 'সহজ'
        : d === 'hard'
        ? 'কঠিন'
        : 'মাঝারি'
      : d === 'easy'
      ? 'Easy'
      : d === 'hard'
      ? 'Hard'
      : 'Medium';

  const difficultyBadgeClass = (d: QuestionDifficulty) =>
    d === 'easy'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
      : d === 'hard'
      ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
      : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';

  const sourceTypeLabel = (type: BankQuestion['sourceType']) => {
    if (language === 'bn') {
      if (type === 'ai_text') return 'AI টেক্সট';
      if (type === 'ai_pdf') return 'AI PDF';
      if (type === 'bulk_import') return 'বাল্ক ইমপোর্ট';
      return 'ম্যানুয়াল';
    }
    if (type === 'ai_text') return 'AI Text';
    if (type === 'ai_pdf') return 'AI PDF';
    if (type === 'bulk_import') return 'Bulk';
    return 'Manual';
  };

  return (
    <div className="space-y-5 min-w-0">
      {/* Quick 4-Method Creation Trigger Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-violet-200/80 dark:border-violet-500/30 bg-gradient-to-r from-violet-50/90 via-white to-indigo-50/70 dark:from-violet-500/15 dark:via-[#131C2E] dark:to-indigo-500/10 p-4">
        <div className="space-y-0.5">
          <p className="text-[14.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === 'bn'
              ? `মোট ${localizeDigits(questions.length, language)}টি প্রশ্ন · ${localizeDigits(
                  subjects.length,
                  language,
                )}টি বিষয়`
              : `${questions.length} Total Questions · ${subjects.length} Subjects`}
          </p>
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
            {language === 'bn'
              ? 'নতুন প্রশ্ন যুক্ত করতে নিচের যেকোনো পদ্ধতি বেছে নিন।'
              : 'Add questions quickly using manual entry, AI, or bulk import.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" onClick={() => openCreatorWith('manual')}>
            <Plus className="h-4 w-4" />
            <span>{language === 'bn' ? 'ম্যানুয়াল' : 'Manual'}</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={() => openCreatorWith('ai_text')}>
            <span>{language === 'bn' ? 'AI টেক্সট' : 'AI Text'}</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={() => openCreatorWith('ai_pdf')}>
            <span>{language === 'bn' ? 'AI PDF' : 'AI PDF'}</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={() => openCreatorWith('bulk_import')}>
            <span>{language === 'bn' ? 'বাল্ক ইমপোর্ট' : 'Bulk Import'}</span>
          </Button>
        </div>
      </div>

      {/* Expandable 4-method creation panel */}
      {showCreator && (
        <QuestionCreationPanel
          key={creatorMethod}
          subjects={subjects}
          topics={topics}
          existingQuestions={questions}
          isAdmin={isAdmin}
          defaultMethod={creatorMethod}
          onPublishQuestions={addQuestions}
          onDone={() => setShowCreator(false)}
        />
      )}

      {/* Main layout: Subjects & Topics sidebar | Question list */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Sidebar: Subjects & Topics */}
        <Card className="lg:col-span-4 space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC] flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <span>{language === 'bn' ? 'বিষয় ও টপিক' : 'Subjects & Topics'}</span>
            </h3>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openSubjectModal()}
                className="h-8 px-2.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{language === 'bn' ? 'বিষয়' : 'Subject'}</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openTopicModal()}
                disabled={subjects.length === 0}
                className="h-8 px-2.5 text-xs"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>{language === 'bn' ? 'টপিক' : 'Topic'}</span>
              </Button>
            </div>
          </div>

          <div className="space-y-1 max-h-[340px] overflow-y-auto pr-1">
            <button
              type="button"
              onClick={() => {
                setSelectedSubjectId('all');
                setSelectedTopicId('all');
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13.5px] font-semibold transition-colors cursor-pointer ${
                selectedSubjectId === 'all'
                  ? 'bg-violet-50 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200'
                  : 'text-[#334155] dark:text-[#CBD5E1] hover:bg-[#F5F8FE] dark:hover:bg-[#19243A]'
              }`}
            >
              <span className="truncate">{language === 'bn' ? 'সব বিষয়' : 'All Subjects'}</span>
              <span className="font-mono text-xs tabular-nums">
                {localizeDigits(questions.length, language)}
              </span>
            </button>

            {subjects.map((sub) => {
              const active = selectedSubjectId === sub.id;
              const count = subjectCounts.get(sub.id) ?? 0;
              return (
                <div
                  key={sub.id}
                  className={`flex items-center justify-between gap-1 px-3 py-2 rounded-xl transition-colors ${
                    active
                      ? 'bg-violet-50 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200'
                      : 'text-[#334155] dark:text-[#CBD5E1] hover:bg-[#F5F8FE] dark:hover:bg-[#19243A]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubjectId(sub.id);
                      setSelectedTopicId('all');
                    }}
                    className="flex-1 text-left flex items-center justify-between gap-2 min-w-0 cursor-pointer"
                  >
                    <span className="text-[13.5px] font-semibold truncate">{sub.name}</span>
                    <span className="font-mono text-xs tabular-nums shrink-0">
                      {localizeDigits(count, language)}
                    </span>
                  </button>
                  {canManage(sub.userId) && (
                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        onClick={() => openSubjectModal(sub)}
                        aria-label={`Edit ${sub.name}`}
                        className="p-1 text-[#64748B] hover:text-blue-600 cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ type: 'subject', id: sub.id, label: sub.name })
                        }
                        aria-label={`Delete ${sub.name}`}
                        className="p-1 text-[#64748B] hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Topics under selected subject */}
          <div className="pt-3 border-t border-[#DDE4F0] dark:border-[#273651] space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]">
              {language === 'bn' ? 'টপিক তালিকা' : 'Topics'}
            </p>
            {visibleTopics.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {language === 'bn' ? 'কোনো টপিক নেই।' : 'No topics yet.'}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedTopicId('all')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                    selectedTopicId === 'all'
                      ? 'bg-violet-600 text-white border-violet-600'
                      : 'bg-white dark:bg-[#0E1626] border-[#DDE4F0] dark:border-[#273651] text-[#334155] dark:text-[#CBD5E1]'
                  }`}
                >
                  {language === 'bn' ? 'সব' : 'All'}
                </button>
                {visibleTopics.map((topic) => {
                  const active = selectedTopicId === topic.id;
                  const count = topicCounts.get(topic.id) ?? 0;
                  return (
                    <div
                      key={topic.id}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                        active
                          ? 'bg-violet-600 text-white border-violet-600'
                          : 'bg-white dark:bg-[#0E1626] border-[#DDE4F0] dark:border-[#273651] text-[#334155] dark:text-[#CBD5E1]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedTopicId(topic.id)}
                        className="cursor-pointer"
                      >
                        {topic.name}{' '}
                        <span className="font-mono opacity-80">
                          ({localizeDigits(count, language)})
                        </span>
                      </button>
                      {canManage(topic.userId) && (
                        <>
                          <button
                            type="button"
                            onClick={() => openTopicModal(topic)}
                            className="opacity-70 hover:opacity-100 cursor-pointer"
                            aria-label={`Edit ${topic.name}`}
                          >
                            <Edit3 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({ type: 'topic', id: topic.id, label: topic.name })
                            }
                            className="opacity-70 hover:opacity-100 cursor-pointer"
                            aria-label={`Delete ${topic.name}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>

        {/* Right: Search, Filters & Question list */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          <Card className="p-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 min-w-0">
                <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    language === 'bn'
                      ? 'প্রশ্ন, অপশন, উৎস বা পরীক্ষার নাম দিয়ে খুঁজুন…'
                      : 'Search questions, options, source, or exam…'
                  }
                  className="pl-9"
                />
              </div>

              <div className="w-full sm:w-44 shrink-0">
                <Select
                  value={difficultyFilter}
                  onChange={(e) =>
                    setDifficultyFilter(e.target.value as QuestionDifficulty | 'all')
                  }
                >
                  <option value="all">{language === 'bn' ? 'সব মাত্রা' : 'All Difficulty'}</option>
                  <option value="easy">{language === 'bn' ? 'সহজ' : 'Easy'}</option>
                  <option value="medium">{language === 'bn' ? 'মাঝারি' : 'Medium'}</option>
                  <option value="hard">{language === 'bn' ? 'কঠিন' : 'Hard'}</option>
                </Select>
              </div>
            </div>
          </Card>

          {filteredQuestions.length === 0 ? (
            <Card>
              <EmptyState
                title={
                  language === 'bn'
                    ? 'কোনো প্রশ্ন পাওয়া যায়নি'
                    : 'No questions found'
                }
                description={
                  language === 'bn'
                    ? 'উপরের যেকোনো পদ্ধতি (ম্যানুয়াল, AI টেক্সট, AI PDF, বা বাল্ক ইমপোর্ট) ব্যবহার করে প্রথম MCQ যুক্ত করুন।'
                    : 'Use Manual Entry, AI Text, AI PDF, or Bulk Import above to add your first MCQ.'
                }
                actionLabel={language === 'bn' ? 'প্রশ্ন যুক্ত করুন' : 'Add Question'}
                onAction={() => openCreatorWith('manual')}
              />
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredQuestions.map((q, idx) => {
                const subName = subjects.find((s) => s.id === q.subjectId)?.name ?? '';
                const topName = topics.find((t) => t.id === q.topicId)?.name ?? '';
                return (
                  <Card key={q.id} className="space-y-3 p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                        <span className="font-mono font-bold text-violet-700 dark:text-violet-300">
                          #{localizeDigits(idx + 1, language)}
                        </span>
                        {subName && (
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 font-semibold">
                            {subName}
                          </span>
                        )}
                        {topName && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[#334155] dark:bg-slate-800 dark:text-[#CBD5E1] font-medium">
                            {topName}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-md border font-semibold ${difficultyBadgeClass(
                            q.difficulty,
                          )}`}
                        >
                          {difficultyLabel(q.difficulty)}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300 font-medium">
                          {sourceTypeLabel(q.sourceType)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setPreviewQuestion(q)}
                          aria-label="Preview question"
                          className="h-8 w-8"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {canManage(q.userId) && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditQuestion(q)}
                              aria-label="Edit question"
                              className="h-8 w-8"
                            >
                              <Edit3 className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setDeleteTarget({
                                  type: 'question',
                                  id: q.id,
                                  label: q.questionText.slice(0, 60),
                                })
                              }
                              aria-label="Delete question"
                              className="h-8 w-8 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    <p className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.6]">
                      {q.questionText}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, optIdx) => {
                        const isCorrect = optIdx === q.correctIndex;
                        return (
                          <div
                            key={optIdx}
                            className={`rounded-lg px-3 py-2 text-[13.5px] border flex items-center gap-2 ${
                              isCorrect
                                ? 'border-emerald-400/80 bg-emerald-50/90 text-emerald-950 dark:bg-emerald-500/15 dark:border-emerald-500/40 dark:text-emerald-100 font-semibold'
                                : 'border-[#E4E9F2] dark:border-[#233047] bg-[#F8FAFC] dark:bg-[#0E1626] text-[#334155] dark:text-[#CBD5E1]'
                            }`}
                          >
                            <span className="font-mono text-xs font-bold shrink-0">
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            <span className="break-words flex-1">{opt}</span>
                            {isCorrect && (
                              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {(q.explanation || q.source || q.examName) && (
                      <div className="pt-2 border-t border-[#E4E9F2] dark:border-[#233047] space-y-1 text-xs text-[#475569] dark:text-[#94A3B8]">
                        {q.explanation && (
                          <p className="leading-relaxed">
                            <span className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                              {language === 'bn' ? 'ব্যাখ্যা:' : 'Explanation:'}{' '}
                            </span>
                            {q.explanation}
                          </p>
                        )}
                        {(q.source || q.examName) && (
                          <p>
                            {q.examName && <span>{q.examName}</span>}
                            {q.examName && q.source && ' · '}
                            {q.source && <span>{q.source}</span>}
                          </p>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Subject Create/Edit Modal */}
      <Modal
        open={subjectModalOpen}
        onClose={() => setSubjectModalOpen(false)}
        title={
          editingSubject
            ? language === 'bn'
              ? 'বিষয় সম্পাদনা'
              : 'Edit Subject'
            : language === 'bn'
            ? 'নতুন বিষয় যোগ করুন'
            : 'Add Subject'
        }
      >
        <form onSubmit={handleSaveSubject} className="space-y-4">
          {actionError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/35 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}
          <Field label={language === 'bn' ? 'বিষয়ের নাম *' : 'Subject Name *'}>
            <Input
              required
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              placeholder={language === 'bn' ? 'যেমন: মানসিক দক্ষতা' : 'e.g., Mental Ability'}
            />
          </Field>
          <Field label={language === 'bn' ? 'বিবরণ (ঐচ্ছিক)' : 'Description (optional)'}>
            <Textarea
              rows={2}
              value={subjectDesc}
              onChange={(e) => setSubjectDesc(e.target.value)}
            />
          </Field>
          {isAdmin && !editingSubject && (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={subjectShared}
                onChange={(e) => setSubjectShared(e.target.checked)}
              />
              {language === 'bn' ? 'সবার জন্য শেয়ার্ড বিষয় হিসেবে যোগ করুন' : 'Create as shared subject'}
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setSubjectModalOpen(false)}>
              {language === 'bn' ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button type="submit" variant="primary" disabled={actionBusy}>
              {actionBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{language === 'bn' ? 'সংরক্ষণ করুন' : 'Save'}</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* Topic Create/Edit Modal */}
      <Modal
        open={topicModalOpen}
        onClose={() => setTopicModalOpen(false)}
        title={
          editingTopic
            ? language === 'bn'
              ? 'টপিক সম্পাদনা'
              : 'Edit Topic'
            : language === 'bn'
            ? 'নতুন টপিক যোগ করুন'
            : 'Add Topic'
        }
      >
        <form onSubmit={handleSaveTopic} className="space-y-4">
          {actionError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/35 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}
          {!editingTopic && (
            <Field label={language === 'bn' ? 'বিষয় *' : 'Subject *'}>
              <Select
                value={topicSubjectId}
                onChange={(e) => setTopicSubjectId(e.target.value)}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label={language === 'bn' ? 'টপিকের নাম *' : 'Topic Name *'}>
            <Input
              required
              value={topicName}
              onChange={(e) => setTopicName(e.target.value)}
              placeholder={language === 'bn' ? 'যেমন: চর্যাপদ' : 'e.g., Syntax'}
            />
          </Field>
          {isAdmin && !editingTopic && (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={topicShared}
                onChange={(e) => setTopicShared(e.target.checked)}
              />
              {language === 'bn' ? 'শেয়ার্ড টপিক হিসেবে তৈরি করুন' : 'Create as shared topic'}
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setTopicModalOpen(false)}>
              {language === 'bn' ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button type="submit" variant="primary" disabled={actionBusy}>
              {actionBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{language === 'bn' ? 'সংরক্ষণ করুন' : 'Save'}</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* Preview Question Modal */}
      <Modal
        open={Boolean(previewQuestion)}
        onClose={() => setPreviewQuestion(null)}
        title={language === 'bn' ? 'প্রশ্ন প্রিভিউ' : 'Question Preview'}
      >
        {previewQuestion && (
          <div className="space-y-4">
            <p className="text-[16px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.65]">
              {previewQuestion.questionText}
            </p>
            <div className="space-y-2">
              {previewQuestion.options.map((opt, i) => {
                const isCorrect = i === previewQuestion.correctIndex;
                return (
                  <div
                    key={i}
                    className={`rounded-xl border px-3.5 py-2.5 text-sm flex items-center justify-between gap-2 ${
                      isCorrect
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/35 dark:text-emerald-100 font-semibold'
                        : 'border-[#DDE4F0] dark:border-[#273651] text-[#334155] dark:text-[#CBD5E1]'
                    }`}
                  >
                    <span>
                      <strong className="font-mono mr-2">{String.fromCharCode(65 + i)}.</strong>
                      {opt}
                    </span>
                    {isCorrect && <Check className="h-4 w-4 text-emerald-600 shrink-0" />}
                  </div>
                );
              })}
            </div>
            {previewQuestion.explanation && (
              <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#0E1626] border border-[#DDE4F0] dark:border-[#273651] p-3.5 text-sm text-[#334155] dark:text-[#CBD5E1] leading-[1.6]">
                <strong className="block mb-1 text-[#0F172A] dark:text-[#F8FAFC]">
                  {language === 'bn' ? 'ব্যাখ্যা:' : 'Explanation:'}
                </strong>
                {previewQuestion.explanation}
              </div>
            )}
            <div className="text-xs text-[#475569] dark:text-[#94A3B8] space-y-1">
              <p>
                {language === 'bn' ? 'উৎস:' : 'Source:'} {previewQuestion.source || '—'}
              </p>
              <p>
                {language === 'bn' ? 'পরীক্ষা:' : 'Exam:'} {previewQuestion.examName || '—'}
              </p>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Question Modal */}
      <Modal
        open={Boolean(editingQuestion && editForm)}
        onClose={() => {
          setEditingQuestion(null);
          setEditForm(null);
        }}
        title={language === 'bn' ? 'প্রশ্ন সম্পাদনা' : 'Edit Question'}
        maxWidth="max-w-2xl"
      >
        {editForm && (
          <form onSubmit={handleSaveQuestionEdit} className="space-y-4">
            {actionError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/35 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label={language === 'bn' ? 'বিষয়' : 'Subject'}>
                <Select
                  value={editForm.subjectId}
                  onChange={(e) =>
                    setEditForm({ ...editForm, subjectId: e.target.value, topicId: '' })
                  }
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={language === 'bn' ? 'টপিক' : 'Topic'}>
                <Select
                  value={editForm.topicId}
                  onChange={(e) => setEditForm({ ...editForm, topicId: e.target.value })}
                >
                  <option value="">{language === 'bn' ? 'নেই' : 'None'}</option>
                  {topics
                    .filter((t) => t.subjectId === editForm.subjectId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label={language === 'bn' ? 'কঠিনতা' : 'Difficulty'}>
                <Select
                  value={editForm.difficulty}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      difficulty: e.target.value as QuestionDifficulty,
                    })
                  }
                >
                  <option value="easy">{language === 'bn' ? 'সহজ' : 'Easy'}</option>
                  <option value="medium">{language === 'bn' ? 'মাঝারি' : 'Medium'}</option>
                  <option value="hard">{language === 'bn' ? 'কঠিন' : 'Hard'}</option>
                </Select>
              </Field>
            </div>
            <Field label={language === 'bn' ? 'প্রশ্ন' : 'Question'}>
              <Textarea
                rows={3}
                required
                value={editForm.questionText}
                onChange={(e) => setEditForm({ ...editForm, questionText: e.target.value })}
              />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {editForm.options.map((opt, idx) => (
                <Field
                  key={idx}
                  label={`${language === 'bn' ? 'অপশন' : 'Option'} ${String.fromCharCode(65 + idx)}`}
                >
                  <Input
                    required
                    value={opt}
                    onChange={(e) => {
                      const next: [string, string, string, string] = [...editForm.options] as [
                        string,
                        string,
                        string,
                        string,
                      ];
                      next[idx] = e.target.value;
                      setEditForm({ ...editForm, options: next });
                    }}
                  />
                </Field>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label={language === 'bn' ? 'সঠিক উত্তর' : 'Correct Answer'}>
                <Select
                  value={String(editForm.correctIndex)}
                  onChange={(e) =>
                    setEditForm({ ...editForm, correctIndex: Number(e.target.value) })
                  }
                >
                  {[0, 1, 2, 3].map((i) => (
                    <option key={i} value={String(i)}>
                      {String.fromCharCode(65 + i)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={language === 'bn' ? 'উৎস' : 'Source'}>
                <Input
                  value={editForm.source}
                  onChange={(e) => setEditForm({ ...editForm, source: e.target.value })}
                />
              </Field>
              <Field label={language === 'bn' ? 'পরীক্ষার নাম' : 'Exam Name'}>
                <Input
                  value={editForm.examName}
                  onChange={(e) => setEditForm({ ...editForm, examName: e.target.value })}
                />
              </Field>
            </div>
            <Field label={language === 'bn' ? 'ব্যাখ্যা' : 'Explanation'}>
              <Textarea
                rows={2}
                value={editForm.explanation}
                onChange={(e) => setEditForm({ ...editForm, explanation: e.target.value })}
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="ghost"
                onClick={() => {
                  setEditingQuestion(null);
                  setEditForm(null);
                }}
              >
                {language === 'bn' ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={actionBusy}>
                {actionBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{language === 'bn' ? 'আপডেট করুন' : 'Update'}</span>
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Confirm Delete Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={language === 'bn' ? 'মুছে ফেলার নিশ্চিতকরণ' : 'Confirm Delete'}
      >
        <div className="space-y-4">
          {actionError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/35 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
              {actionError}
            </div>
          )}
          <p className="text-sm text-[#334155] dark:text-[#CBD5E1] leading-[1.6]">
            {language === 'bn'
              ? `আপনি কি নিশ্চিতভাবে "${deleteTarget?.label ?? ''}" মুছে ফেলতে চান? এটি পুনরুদ্ধার করা যাবে না।`
              : `Are you sure you want to delete "${deleteTarget?.label ?? ''}"? This cannot be undone.`}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              {language === 'bn' ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button variant="danger" onClick={() => void handleConfirmDelete()} disabled={actionBusy}>
              {actionBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{language === 'bn' ? 'মুছে ফেলুন' : 'Delete'}</span>
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
