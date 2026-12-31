import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useApp } from './AppContext';
import { useAuth } from './AuthContext';
import type {
  BankQuestion,
  ExamAnswerRecord,
  ExamAttemptRecord,
  ExamSubject,
  ExamTopic,
} from '../types/career';
import {
  createQuestionsBatch,
  createSubject,
  createTopic,
  deleteExamAttempt,
  deleteQuestion,
  deleteSubject,
  deleteTopic,
  fetchAllExamBankData,
  fetchAttemptAnswers,
  formatExamBankError,
  submitExamAttempt,
  updateQuestion,
  updateSubject,
  updateTopic,
  type QuestionInputPayload,
  type SubmitExamPayload,
} from '../services/examBankService';

interface ExamBankContextValue {
  subjects: ExamSubject[];
  topics: ExamTopic[];
  questions: BankQuestion[];
  attempts: ExamAttemptRecord[];
  isAdmin: boolean;
  isLoading: boolean;
  error: string | null;
  refreshExamBank: () => Promise<void>;
  addSubject: (input: { name: string; description?: string; isShared?: boolean }) => Promise<ExamSubject>;
  editSubject: (id: string, input: { name: string; description?: string }) => Promise<ExamSubject>;
  removeSubject: (id: string) => Promise<void>;
  addTopic: (input: { subjectId: string; name: string; isShared?: boolean }) => Promise<ExamTopic>;
  editTopic: (id: string, input: { name: string }) => Promise<ExamTopic>;
  removeTopic: (id: string) => Promise<void>;
  addQuestions: (items: QuestionInputPayload[]) => Promise<BankQuestion[]>;
  editQuestion: (id: string, input: QuestionInputPayload) => Promise<BankQuestion>;
  removeQuestion: (id: string) => Promise<void>;
  saveExamAttempt: (payload: SubmitExamPayload) => Promise<{
    attempt: ExamAttemptRecord;
    answers: ExamAnswerRecord[];
  }>;
  loadAttemptAnswers: (attemptId: string) => Promise<ExamAnswerRecord[]>;
  removeAttempt: (attemptId: string) => Promise<void>;
  stats: {
    totalQuestions: number;
    publishedQuestions: number;
    subjectCounts: Array<{ subjectId: string; subjectName: string; count: number }>;
    totalAttempts: number;
    bestScorePercent: number;
    averageScorePercent: number;
    latestAttempt: ExamAttemptRecord | null;
  };
}

const ExamBankContext = createContext<ExamBankContextValue | null>(null);

export function ExamBankProvider({ children }: { children: React.ReactNode }) {
  const { language } = useApp();
  const { user } = useAuth();
  const [subjects, setSubjects] = useState<ExamSubject[]>([]);
  const [topics, setTopics] = useState<ExamTopic[]>([]);
  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [attempts, setAttempts] = useState<ExamAttemptRecord[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshExamBank = useCallback(async () => {
    if (!user?.id) {
      setSubjects([]);
      setTopics([]);
      setQuestions([]);
      setAttempts([]);
      setIsAdmin(false);
      setError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchAllExamBankData(user.id, language);
      setSubjects(result.subjects);
      setTopics(result.topics);
      setQuestions(result.questions);
      setAttempts(result.attempts);
      setIsAdmin(result.isAdmin);
    } catch (err) {
      setError(formatExamBankError(err, language));
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, language]);

  useEffect(() => {
    void refreshExamBank();
  }, [refreshExamBank]);

  const addSubject = useCallback(
    async (input: { name: string; description?: string; isShared?: boolean }) => {
      if (!user?.id) throw new Error('Not signed in');
      const created = await createSubject(user.id, input, language);
      setSubjects((prev) => [...prev, created]);
      return created;
    },
    [user?.id, language],
  );

  const editSubject = useCallback(
    async (id: string, input: { name: string; description?: string }) => {
      const updated = await updateSubject(id, input, language);
      setSubjects((prev) => prev.map((s) => (s.id === id ? updated : s)));
      return updated;
    },
    [language],
  );

  const removeSubject = useCallback(
    async (id: string) => {
      await deleteSubject(id, language);
      setSubjects((prev) => prev.filter((s) => s.id !== id));
      setTopics((prev) => prev.filter((t) => t.subjectId !== id));
    },
    [language],
  );

  const addTopic = useCallback(
    async (input: { subjectId: string; name: string; isShared?: boolean }) => {
      if (!user?.id) throw new Error('Not signed in');
      const created = await createTopic(user.id, input, language);
      setTopics((prev) => [...prev, created]);
      return created;
    },
    [user?.id, language],
  );

  const editTopic = useCallback(
    async (id: string, input: { name: string }) => {
      const updated = await updateTopic(id, input, language);
      setTopics((prev) => prev.map((t) => (t.id === id ? updated : t)));
      return updated;
    },
    [language],
  );

  const removeTopic = useCallback(
    async (id: string) => {
      await deleteTopic(id, language);
      setTopics((prev) => prev.filter((t) => t.id !== id));
      setQuestions((prev) =>
        prev.map((q) => (q.topicId === id ? { ...q, topicId: null } : q)),
      );
    },
    [language],
  );

  const addQuestions = useCallback(
    async (items: QuestionInputPayload[]) => {
      if (!user?.id) throw new Error('Not signed in');
      const created = await createQuestionsBatch(user.id, items, language);
      setQuestions((prev) => [...created, ...prev]);
      return created;
    },
    [user?.id, language],
  );

  const editQuestion = useCallback(
    async (id: string, input: QuestionInputPayload) => {
      const updated = await updateQuestion(id, input, language);
      setQuestions((prev) => prev.map((q) => (q.id === id ? updated : q)));
      return updated;
    },
    [language],
  );

  const removeQuestion = useCallback(
    async (id: string) => {
      await deleteQuestion(id, language);
      setQuestions((prev) => prev.filter((q) => q.id !== id));
    },
    [language],
  );

  const saveExamAttempt = useCallback(
    async (payload: SubmitExamPayload) => {
      if (!user?.id) throw new Error('Not signed in');
      const res = await submitExamAttempt(user.id, payload, language);
      setAttempts((prev) => [res.attempt, ...prev]);
      return res;
    },
    [user?.id, language],
  );

  const loadAttemptAnswers = useCallback(
    async (attemptId: string) => fetchAttemptAnswers(attemptId, language),
    [language],
  );

  const removeAttempt = useCallback(
    async (attemptId: string) => {
      await deleteExamAttempt(attemptId, language);
      setAttempts((prev) => prev.filter((a) => a.id !== attemptId));
    },
    [language],
  );

  const stats = useMemo(() => {
    const published = questions.filter((q) => q.status === 'published');
    const countMap = new Map<string, number>();
    for (const q of published) {
      countMap.set(q.subjectId, (countMap.get(q.subjectId) ?? 0) + 1);
    }
    const subjectCounts = subjects.map((s) => ({
      subjectId: s.id,
      subjectName: s.name,
      count: countMap.get(s.id) ?? 0,
    }));

    const bestScorePercent =
      attempts.length > 0 ? Math.max(...attempts.map((a) => a.percentage)) : 0;
    const averageScorePercent =
      attempts.length > 0
        ? Math.round(
            (attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length) * 10,
          ) / 10
        : 0;

    return {
      totalQuestions: questions.length,
      publishedQuestions: published.length,
      subjectCounts,
      totalAttempts: attempts.length,
      bestScorePercent,
      averageScorePercent,
      latestAttempt: attempts[0] ?? null,
    };
  }, [questions, subjects, attempts]);

  const value = useMemo<ExamBankContextValue>(
    () => ({
      subjects,
      topics,
      questions,
      attempts,
      isAdmin,
      isLoading,
      error,
      refreshExamBank,
      addSubject,
      editSubject,
      removeSubject,
      addTopic,
      editTopic,
      removeTopic,
      addQuestions,
      editQuestion,
      removeQuestion,
      saveExamAttempt,
      loadAttemptAnswers,
      removeAttempt,
      stats,
    }),
    [
      subjects,
      topics,
      questions,
      attempts,
      isAdmin,
      isLoading,
      error,
      refreshExamBank,
      addSubject,
      editSubject,
      removeSubject,
      addTopic,
      editTopic,
      removeTopic,
      addQuestions,
      editQuestion,
      removeQuestion,
      saveExamAttempt,
      loadAttemptAnswers,
      removeAttempt,
      stats,
    ],
  );

  return <ExamBankContext.Provider value={value}>{children}</ExamBankContext.Provider>;
}

export function useExamBank() {
  const ctx = useContext(ExamBankContext);
  if (!ctx) throw new Error('useExamBank must be used inside ExamBankProvider');
  return ctx;
}
