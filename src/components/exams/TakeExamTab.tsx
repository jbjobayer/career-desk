import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  LayoutGrid,
  List,
  Loader2,
  Play,
  Send,
} from 'lucide-react';
import type {
  BankQuestion,
  ExamAnswerRecord,
  ExamAttemptRecord,
  QuestionDifficulty,
} from '../../types/career';
import { useApp } from '../../context/AppContext';
import { useExamBank } from '../../context/ExamBankContext';
import { localizeDigits } from '../../utils/formatters';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Field, Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { ExamResultView } from './ExamResultView';

function shuffleArray<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const PRESET_COUNTS = [10, 20, 30, 50, 100];

export function TakeExamTab() {
  const { language } = useApp();
  const { subjects, topics, questions, saveExamAttempt } = useExamBank();

  // Builder state
  const [title, setTitle] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState<QuestionDifficulty | 'all'>('all');
  const [countMode, setCountMode] = useState<number | 'custom'>(10);
  const [customCount, setCustomCount] = useState(15);
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [builderError, setBuilderError] = useState<string | null>(null);

  // Active exam state
  const [phase, setPhase] = useState<'builder' | 'running' | 'result'>('builder');
  const [examQuestions, setExamQuestions] = useState<BankQuestion[]>([]);
  const [answersMap, setAnswersMap] = useState<Record<string, number>>({});
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [startedAtIso, setStartedAtIso] = useState('');
  const [examMeta, setExamMeta] = useState<{
    title: string;
    subjectId: string | null;
    subjectName: string;
    topicIds: string[];
    topicNames: string[];
    difficulty: QuestionDifficulty | 'all';
    allowedMinutes: number;
  } | null>(null);

  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Result state
  const [completedResult, setCompletedResult] = useState<{
    attempt: ExamAttemptRecord;
    answers: ExamAnswerRecord[];
  } | null>(null);

  const autoSubmittedRef = useRef(false);

  const publishedQuestions = useMemo(
    () => questions.filter((q) => q.status === 'published'),
    [questions],
  );

  const availableTopics = useMemo(() => {
    if (selectedSubjectId === 'all') return topics;
    return topics.filter((t) => t.subjectId === selectedSubjectId);
  }, [topics, selectedSubjectId]);

  const matchingPool = useMemo(() => {
    return publishedQuestions.filter((q) => {
      if (selectedSubjectId !== 'all' && q.subjectId !== selectedSubjectId) return false;
      if (selectedTopicIds.length > 0 && (!q.topicId || !selectedTopicIds.includes(q.topicId))) {
        return false;
      }
      if (difficulty !== 'all' && q.difficulty !== difficulty) return false;
      return true;
    });
  }, [publishedQuestions, selectedSubjectId, selectedTopicIds, difficulty]);

  const requestedCount = countMode === 'custom' ? Math.max(1, Number(customCount) || 1) : countMode;

  const toggleTopic = (topicId: string) => {
    setSelectedTopicIds((prev) =>
      prev.includes(topicId) ? prev.filter((id) => id !== topicId) : [...prev, topicId],
    );
  };

  const handleStartExam = () => {
    setBuilderError(null);
    if (matchingPool.length === 0) {
      setBuilderError(
        language === 'bn'
          ? 'নির্বাচিত বিষয়/টপিকে কোনো প্রশ্ন নেই। আগে প্রশ্নব্যাংকে প্রশ্ন যুক্ত করুন অথবা ফিল্টার পরিবর্তন করুন।'
          : 'No published questions match your selection. Add questions or adjust filters.',
      );
      return;
    }

    const finalCount = Math.min(requestedCount, matchingPool.length);
    const chosen = shuffleArray(matchingPool).slice(0, finalCount);
    const subjectObj = subjects.find((s) => s.id === selectedSubjectId);
    const topicNames = topics
      .filter((t) => selectedTopicIds.includes(t.id))
      .map((t) => t.name);
    const minutes = Math.max(1, Math.min(300, Number(durationMinutes) || 15));
    const examTitle =
      title.trim() ||
      (subjectObj
        ? `${subjectObj.name} (${language === 'bn' ? 'মডেল টেস্ট' : 'Mock Test'})`
        : language === 'bn'
        ? 'সমন্বিত মডেল টেস্ট'
        : 'Combined Mock Test');

    autoSubmittedRef.current = false;
    setExamQuestions(chosen);
    setAnswersMap({});
    setCurrentIndex(0);
    setSecondsLeft(minutes * 60);
    setStartedAtIso(new Date().toISOString());
    setExamMeta({
      title: examTitle,
      subjectId: selectedSubjectId === 'all' ? null : selectedSubjectId,
      subjectName: subjectObj?.name ?? (language === 'bn' ? 'সব বিষয়' : 'All Subjects'),
      topicIds: selectedTopicIds,
      topicNames,
      difficulty,
      allowedMinutes: minutes,
    });
    setSubmitError(null);
    setCompletedResult(null);
    setPhase('running');
  };

  const handleFinalizeSubmit = useCallback(async () => {
    if (!examMeta || isSubmitting) return;
    setSubmitConfirmOpen(false);
    setIsSubmitting(true);
    setSubmitError(null);

    const totalAllowedSeconds = examMeta.allowedMinutes * 60;
    const elapsedSeconds = Math.max(0, totalAllowedSeconds - secondsLeft);

    try {
      const result = await saveExamAttempt({
        title: examMeta.title,
        subjectId: examMeta.subjectId,
        subjectName: examMeta.subjectName,
        topicIds: examMeta.topicIds,
        topicNames: examMeta.topicNames,
        difficulty: examMeta.difficulty,
        allowedMinutes: examMeta.allowedMinutes,
        durationSeconds: elapsedSeconds,
        startedAt: startedAtIso,
        items: examQuestions.map((q) => ({
          question: q,
          selectedIndex: q.id in answersMap ? answersMap[q.id] : null,
          subjectName: subjects.find((s) => s.id === q.subjectId)?.name ?? '',
          topicName: topics.find((t) => t.id === q.topicId)?.name ?? '',
        })),
      });
      setCompletedResult(result);
      setPhase('result');
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : language === 'bn'
          ? 'ফলাফল সংরক্ষণ করতে ব্যর্থ হয়েছে।'
          : 'Failed to submit exam.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [
    examMeta,
    isSubmitting,
    secondsLeft,
    saveExamAttempt,
    startedAtIso,
    examQuestions,
    answersMap,
    subjects,
    topics,
    language,
  ]);

  // Countdown timer with auto-submit
  useEffect(() => {
    if (phase !== 'running') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase === 'running' && secondsLeft === 0 && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      void handleFinalizeSubmit();
    }
  }, [phase, secondsLeft, handleFinalizeSubmit]);

  const answeredCount = examQuestions.filter((q) => q.id in answersMap).length;
  const remainingCount = examQuestions.length - answeredCount;
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const timerUrgent = secondsLeft <= 60;

  if (phase === 'result' && completedResult) {
    return (
      <ExamResultView
        attempt={completedResult.attempt}
        answers={completedResult.answers}
        onBack={() => {
          setPhase('builder');
          setCompletedResult(null);
        }}
        backLabel={language === 'bn' ? 'নতুন পরীক্ষা তৈরি করুন' : 'Build New Exam'}
      />
    );
  }

  if (phase === 'running' && examMeta) {
    const activeQuestion = examQuestions[currentIndex];
    return (
      <div className="space-y-4 min-w-0">
        {/* Sticky exam status bar */}
        <Card className="sticky top-2 z-20 p-3.5 sm:p-4 border-violet-300/80 dark:border-violet-500/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                {examMeta.title}
              </h3>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums">
                {language === 'bn' ? 'উত্তর দিয়েছেন' : 'Answered'}:{' '}
                <strong className="text-emerald-700 dark:text-emerald-300 font-mono">
                  {localizeDigits(answeredCount, language)}
                </strong>{' '}
                · {language === 'bn' ? 'বাকি' : 'Remaining'}:{' '}
                <strong className="text-orange-700 dark:text-orange-300 font-mono">
                  {localizeDigits(remainingCount, language)}
                </strong>{' '}
                / {localizeDigits(examQuestions.length, language)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-mono text-sm font-bold tabular-nums ${
                  timerUrgent
                    ? 'border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                    : 'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-500/35 dark:bg-violet-500/15 dark:text-violet-200'
                }`}
              >
                <Clock className="h-4 w-4" />
                <span>
                  {localizeDigits(mm, language)}:{localizeDigits(ss, language)}
                </span>
              </div>

              <div className="inline-flex rounded-xl border border-[#DDE4F0] dark:border-[#273651] p-0.5 bg-[#F1F5F9] dark:bg-[#0E1626]">
                <button
                  type="button"
                  onClick={() => setViewMode('single')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    viewMode === 'single'
                      ? 'bg-white dark:bg-[#1B2740] text-violet-700 dark:text-violet-300 shadow-xs'
                      : 'text-[#475569] dark:text-[#94A3B8]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{language === 'bn' ? 'একটি করে' : 'One'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('all')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    viewMode === 'all'
                      ? 'bg-white dark:bg-[#1B2740] text-violet-700 dark:text-violet-300 shadow-xs'
                      : 'text-[#475569] dark:text-[#94A3B8]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{language === 'bn' ? 'সব একসাথে' : 'All'}</span>
                </button>
              </div>

              <Button
                variant="emerald"
                size="sm"
                onClick={() => setSubmitConfirmOpen(true)}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>{language === 'bn' ? 'জমা দিন' : 'Submit'}</span>
              </Button>
            </div>
          </div>
        </Card>

        {submitError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/35 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{submitError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Questions area */}
          <div className="lg:col-span-8 space-y-4 min-w-0">
            {viewMode === 'single' && activeQuestion ? (
              <Card className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569] dark:text-[#94A3B8]">
                  <span className="font-mono font-bold text-violet-700 dark:text-violet-300">
                    {language === 'bn' ? 'প্রশ্ন' : 'Question'}{' '}
                    {localizeDigits(currentIndex + 1, language)} /{' '}
                    {localizeDigits(examQuestions.length, language)}
                  </span>
                  <span>
                    {subjects.find((s) => s.id === activeQuestion.subjectId)?.name ?? ''}
                  </span>
                </div>

                <h4 className="text-[18px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.65]">
                  {activeQuestion.questionText}
                </h4>

                <div className="space-y-2.5">
                  {activeQuestion.options.map((opt, optIdx) => {
                    const selected = answersMap[activeQuestion.id] === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() =>
                          setAnswersMap((prev) => ({ ...prev, [activeQuestion.id]: optIdx }))
                        }
                        className={`w-full min-h-[50px] px-4 py-3 rounded-xl border text-left text-[14.5px] font-medium flex items-center gap-3 transition-all cursor-pointer ${
                          selected
                            ? 'border-violet-600 dark:border-violet-400 bg-violet-50 dark:bg-violet-500/20 text-[#0F172A] dark:text-[#F8FAFC] ring-1 ring-violet-500/30'
                            : 'border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#0E1626] text-[#1E293B] dark:text-[#E2E8F0] hover:border-violet-400'
                        }`}
                      >
                        <span
                          className={`h-7 w-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                            selected
                              ? 'bg-violet-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-violet-700 dark:text-violet-300'
                          }`}
                        >
                          {String.fromCharCode(65 + optIdx)}
                        </span>
                        <span className="break-words">{opt}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#DDE4F0] dark:border-[#273651]">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>{language === 'bn' ? 'পূর্ববর্তী' : 'Previous'}</span>
                  </Button>

                  {currentIndex < examQuestions.length - 1 ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() =>
                        setCurrentIndex((i) => Math.min(examQuestions.length - 1, i + 1))
                      }
                    >
                      <span>{language === 'bn' ? 'পরবর্তী' : 'Next'}</span>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  ) : (
                    <Button
                      variant="emerald"
                      size="sm"
                      onClick={() => setSubmitConfirmOpen(true)}
                    >
                      <Send className="h-4 w-4" />
                      <span>{language === 'bn' ? 'পরীক্ষা জমা দিন' : 'Submit Exam'}</span>
                    </Button>
                  )}
                </div>
              </Card>
            ) : (
              examQuestions.map((q, qIdx) => (
                <div key={q.id} id={`exam-q-${qIdx}`}>
                  <Card className="space-y-3.5 p-4 sm:p-5">
                  <p className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.6]">
                    <span className="font-mono text-violet-700 dark:text-violet-300 mr-2">
                      {localizeDigits(qIdx + 1, language)}.
                    </span>
                    {q.questionText}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, optIdx) => {
                      const selected = answersMap[q.id] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() =>
                            setAnswersMap((prev) => ({ ...prev, [q.id]: optIdx }))
                          }
                          className={`rounded-xl border px-3.5 py-2.5 text-left text-[13.5px] font-medium flex items-center gap-2.5 transition-all cursor-pointer ${
                            selected
                              ? 'border-violet-600 dark:border-violet-400 bg-violet-50 dark:bg-violet-500/20 text-[#0F172A] dark:text-[#F8FAFC]'
                              : 'border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#0E1626] text-[#334155] dark:text-[#CBD5E1] hover:border-violet-400'
                          }`}
                        >
                          <span
                            className={`h-6 w-6 rounded-md font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                              selected
                                ? 'bg-violet-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-violet-700 dark:text-violet-300'
                            }`}
                          >
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <span className="break-words">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                  </Card>
                </div>
              ))
            )}
          </div>

          {/* Question-number navigation panel */}
          <Card className="lg:col-span-4 space-y-3">
            <h4 className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {language === 'bn' ? 'প্রশ্ন নেভিগেশন' : 'Question Navigator'}
            </h4>
            <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2">
              {examQuestions.map((q, idx) => {
                const answered = q.id in answersMap;
                const isCurrent = viewMode === 'single' && idx === currentIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      if (viewMode === 'all') {
                        document
                          .getElementById(`exam-q-${idx}`)
                          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }
                    }}
                    className={`h-10 rounded-xl font-mono text-xs font-bold border transition-all cursor-pointer ${
                      isCurrent
                        ? 'ring-2 ring-violet-500 border-violet-600 bg-violet-600 text-white'
                        : answered
                        ? 'border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#0E1626] text-[#475569] dark:text-[#94A3B8]'
                    }`}
                  >
                    {localizeDigits(idx + 1, language)}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-4 pt-2 border-t border-[#E4E9F2] dark:border-[#233047] text-[11.5px] text-[#475569] dark:text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-emerald-400 inline-block" />
                {language === 'bn' ? 'উত্তর দেওয়া' : 'Answered'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded border border-slate-300 inline-block" />
                {language === 'bn' ? 'বাকি' : 'Unanswered'}
              </span>
            </div>
          </Card>
        </div>

        <Modal
          open={submitConfirmOpen}
          onClose={() => setSubmitConfirmOpen(false)}
          title={language === 'bn' ? 'পরীক্ষা জমা দেওয়ার নিশ্চিতকরণ' : 'Submit Exam?'}
        >
          <div className="space-y-4">
            <p className="text-sm text-[#334155] dark:text-[#CBD5E1] leading-[1.6]">
              {language === 'bn'
                ? `মোট ${localizeDigits(examQuestions.length, language)}টি প্রশ্নের মধ্যে ${localizeDigits(
                    answeredCount,
                    language,
                  )}টির উত্তর দিয়েছেন এবং ${localizeDigits(
                    remainingCount,
                    language,
                  )}টি বাকি আছে। এখনই জমা দিতে চান?`
                : `You answered ${answeredCount} of ${examQuestions.length} questions (${remainingCount} remaining). Submit now?`}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setSubmitConfirmOpen(false)}>
                {language === 'bn' ? 'ফিরে যান' : 'Cancel'}
              </Button>
              <Button variant="emerald" onClick={() => void handleFinalizeSubmit()}>
                <Send className="h-4 w-4" />
                <span>{language === 'bn' ? 'হ্যাঁ, জমা দিন' : 'Yes, Submit'}</span>
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  // Exam Builder view
  return (
    <Card className="max-w-3xl space-y-5">
      <div>
        <h3 className="text-[17px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
          {language === 'bn' ? 'নতুন পরীক্ষা তৈরি করুন' : 'Build Your Exam'}
        </h3>
        <p className="text-[13px] text-[#475569] dark:text-[#94A3B8]">
          {language === 'bn'
            ? 'বিষয়, এক বা একাধিক টপিক, প্রশ্নের সংখ্যা, সময় ও কঠিনতার মাত্রা নির্বাচন করে পরীক্ষা শুরু করুন।'
            : 'Choose subject, single or multiple topics, question count, timer, and difficulty.'}
        </p>
      </div>

      {builderError && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-950/35 px-3.5 py-3 text-sm text-rose-800 dark:text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{builderError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label={language === 'bn' ? 'পরীক্ষার শিরোনাম (ঐচ্ছিক)' : 'Exam Title (optional)'}>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              language === 'bn' ? 'যেমন: বিসিএস বাংলা মডেল টেস্ট ১' : 'e.g., BCS Bangla Mock 1'
            }
          />
        </Field>

        <Field label={language === 'bn' ? 'বিষয়' : 'Subject'}>
          <Select
            value={selectedSubjectId}
            onChange={(e) => {
              setSelectedSubjectId(e.target.value);
              setSelectedTopicIds([]);
            }}
          >
            <option value="all">{language === 'bn' ? 'সব বিষয়' : 'All Subjects'}</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {/* Topic multi-select checkboxes */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
            {language === 'bn'
              ? 'টপিক নির্বাচন করুন (ফাঁকা রাখলে সব টপিক)'
              : 'Topics (leave unchecked for all topics)'}
          </label>
          {selectedTopicIds.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedTopicIds([])}
              className="text-xs font-semibold text-violet-700 dark:text-violet-300 hover:underline cursor-pointer"
            >
              {language === 'bn' ? 'রিসেট' : 'Clear'}
            </button>
          )}
        </div>
        {availableTopics.length === 0 ? (
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            {language === 'bn' ? 'কোনো টপিক পাওয়া যায়নি।' : 'No topics available.'}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {availableTopics.map((t) => {
              const checked = selectedTopicIds.includes(t.id);
              return (
                <label
                  key={t.id}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    checked
                      ? 'border-violet-500 bg-violet-50 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200'
                      : 'border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#0E1626] text-[#334155] dark:text-[#CBD5E1]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleTopic(t.id)}
                    className="rounded border-slate-300"
                  />
                  <span>{t.name}</span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Question count */}
      <div className="space-y-2">
        <label className="block text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
          {language === 'bn' ? 'প্রশ্নের সংখ্যা' : 'Number of Questions'}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {PRESET_COUNTS.map((cnt) => (
            <button
              key={cnt}
              type="button"
              onClick={() => setCountMode(cnt)}
              className={`min-h-[40px] px-4 rounded-xl border text-sm font-mono font-bold transition-all cursor-pointer ${
                countMode === cnt
                  ? 'border-violet-600 bg-violet-600 text-white shadow-xs'
                  : 'border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#0E1626] text-[#334155] dark:text-[#CBD5E1]'
              }`}
            >
              {localizeDigits(cnt, language)}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setCountMode('custom')}
            className={`min-h-[40px] px-4 rounded-xl border text-sm font-semibold transition-all cursor-pointer ${
              countMode === 'custom'
                ? 'border-violet-600 bg-violet-600 text-white'
                : 'border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#0E1626] text-[#334155] dark:text-[#CBD5E1]'
            }`}
          >
            {language === 'bn' ? 'কাস্টম' : 'Custom'}
          </button>
          {countMode === 'custom' && (
            <Input
              type="number"
              min={1}
              max={200}
              value={customCount}
              onChange={(e) => setCustomCount(Number(e.target.value))}
              className="w-24 font-mono"
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label={language === 'bn' ? 'সময়সীমা (মিনিট)' : 'Duration (minutes)'}>
          <Input
            type="number"
            min={1}
            max={300}
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(Number(e.target.value))}
            className="font-mono"
          />
        </Field>

        <Field label={language === 'bn' ? 'কঠিনতার মাত্রা' : 'Difficulty'}>
          <Select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as QuestionDifficulty | 'all')}
          >
            <option value="all">{language === 'bn' ? 'সব মাত্রা (All)' : 'All Difficulties'}</option>
            <option value="easy">{language === 'bn' ? 'সহজ (Easy)' : 'Easy'}</option>
            <option value="medium">{language === 'bn' ? 'মাঝারি (Medium)' : 'Medium'}</option>
            <option value="hard">{language === 'bn' ? 'কঠিন (Hard)' : 'Hard'}</option>
          </Select>
        </Field>
      </div>

      <div className="pt-3 border-t border-[#DDE4F0] dark:border-[#273651] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-[13px] text-[#475569] dark:text-[#94A3B8]">
          {language === 'bn' ? 'উপলব্ধ প্রশ্ন:' : 'Matching questions:'}{' '}
          <strong className="font-mono text-[#0F172A] dark:text-[#F8FAFC]">
            {localizeDigits(matchingPool.length, language)}
          </strong>
          {matchingPool.length > 0 && requestedCount > matchingPool.length && (
            <span className="ml-1 text-amber-700 dark:text-amber-300">
              (
              {language === 'bn'
                ? `${localizeDigits(matchingPool.length, language)}টি প্রশ্ন নিয়ে শুরু হবে`
                : `will start with ${matchingPool.length}`}
              )
            </span>
          )}
        </p>

        <Button
          variant="primary"
          onClick={handleStartExam}
          disabled={matchingPool.length === 0}
        >
          <Play className="h-4 w-4" />
          <span>{language === 'bn' ? 'পরীক্ষা শুরু করুন' : 'Start Exam'}</span>
        </Button>
      </div>
    </Card>
  );
}
