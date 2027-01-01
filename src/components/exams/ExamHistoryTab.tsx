import { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Eye,
  Loader2,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { ExamAnswerRecord, ExamAttemptRecord } from '../../types/career';
import { useApp } from '../../context/AppContext';
import { useExamBank } from '../../context/ExamBankContext';
import { formatDateBD, localizeDigits } from '../../utils/formatters';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Field, Input, Select } from '../ui/Input';
import { EmptyState } from '../ui/EmptyState';
import { ExamResultView, formatDurationSeconds } from './ExamResultView';

export function ExamHistoryTab() {
  const { language } = useApp();
  const { attempts, subjects, loadAttemptAnswers, removeAttempt } = useExamBank();

  const [subjectFilter, setSubjectFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [reviewData, setReviewData] = useState<{
    attempt: ExamAttemptRecord;
    answers: ExamAnswerRecord[];
  } | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filteredAttempts = useMemo(() => {
    return attempts.filter((a) => {
      if (subjectFilter !== 'all' && a.subjectId !== subjectFilter) return false;
      if (dateFilter && a.submittedAt.slice(0, 10) !== dateFilter) return false;
      return true;
    });
  }, [attempts, subjectFilter, dateFilter]);

  const bestScore = useMemo(
    () =>
      filteredAttempts.length > 0
        ? Math.max(...filteredAttempts.map((a) => a.percentage))
        : 0,
    [filteredAttempts],
  );

  const averageScore = useMemo(
    () =>
      filteredAttempts.length > 0
        ? Math.round(
            (filteredAttempts.reduce((sum, a) => sum + a.percentage, 0) /
              filteredAttempts.length) *
              10,
          ) / 10
        : 0,
    [filteredAttempts],
  );

  const chartAttempts = useMemo(
    () => [...filteredAttempts].slice(0, 10).reverse(),
    [filteredAttempts],
  );

  const handleOpenReview = async (attempt: ExamAttemptRecord) => {
    setLoadingId(attempt.id);
    try {
      const answers = await loadAttemptAnswers(attempt.id);
      setReviewData({ attempt, answers });
    } finally {
      setLoadingId(null);
    }
  };

  const handleDeleteAttempt = async (id: string) => {
    setDeletingId(id);
    try {
      await removeAttempt(id);
    } finally {
      setDeletingId(null);
    }
  };

  if (reviewData) {
    return (
      <ExamResultView
        attempt={reviewData.attempt}
        answers={reviewData.answers}
        onBack={() => setReviewData(null)}
        backLabel={language === 'bn' ? 'ইতিহাসে ফিরুন' : 'Back to History'}
      />
    );
  }

  return (
    <div className="space-y-5 min-w-0">
      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 flex items-center gap-3.5">
          <span className="h-10 w-10 rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400 flex items-center justify-center shrink-0">
            <BarChart3 className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
              {language === 'bn' ? 'মোট পরীক্ষা' : 'Total Exams'}
            </p>
            <p className="text-2xl font-bold font-mono text-[#0F172A] dark:text-[#F8FAFC]">
              {localizeDigits(filteredAttempts.length, language)}
            </p>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-3.5">
          <span className="h-10 w-10 rounded-xl bg-emerald-50 text-[#059669] dark:bg-emerald-500/15 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Award className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
              {language === 'bn' ? 'সেরা স্কোর' : 'Best Score'}
            </p>
            <p className="text-2xl font-bold font-mono text-[#059669] dark:text-emerald-300">
              {localizeDigits(bestScore.toFixed(1), language)}%
            </p>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-3.5">
          <span className="h-10 w-10 rounded-xl bg-blue-50 text-[#2563EB] dark:bg-blue-500/15 dark:text-blue-400 flex items-center justify-center shrink-0">
            <TrendingUp className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
              {language === 'bn' ? 'গড় স্কোর' : 'Average Score'}
            </p>
            <p className="text-2xl font-bold font-mono text-[#2563EB] dark:text-blue-300">
              {localizeDigits(averageScore.toFixed(1), language)}%
            </p>
          </div>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <Field label={language === 'bn' ? 'বিষয় অনুযায়ী ফিল্টার' : 'Filter by Subject'}>
            <Select value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
              <option value="all">{language === 'bn' ? 'সব বিষয়' : 'All Subjects'}</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label={language === 'bn' ? 'তারিখ' : 'Date'}>
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
          </Field>

          {(subjectFilter !== 'all' || dateFilter) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSubjectFilter('all');
                setDateFilter('');
              }}
              className="self-start sm:self-end"
            >
              {language === 'bn' ? 'ফিল্টার রিসেট' : 'Reset Filters'}
            </Button>
          )}
        </div>
      </Card>

      {/* Progress Chart (last 10 attempts) */}
      {chartAttempts.length > 0 && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {language === 'bn' ? 'অগ্রগতি চার্ট (সর্বশেষ ১০টি পরীক্ষা)' : 'Progress Chart (Last 10 Exams)'}
            </h4>
            <span className="text-xs text-[#475569] dark:text-[#94A3B8]">0% – 100%</span>
          </div>
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 items-end h-44 pt-4">
            {chartAttempts.map((item) => {
              const barHeight = Math.max(8, Math.round(item.percentage));
              const barColor =
                item.percentage >= 80
                  ? 'bg-[#059669] dark:bg-emerald-500'
                  : item.percentage >= 50
                  ? 'bg-[#2563EB] dark:bg-blue-500'
                  : 'bg-rose-500 dark:bg-rose-400';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleOpenReview(item)}
                  title={`${item.title}: ${item.percentage.toFixed(1)}%`}
                  className="flex flex-col items-center justify-end gap-1.5 h-full group cursor-pointer"
                >
                  <span className="text-[11px] font-mono font-bold text-[#334155] dark:text-[#CBD5E1]">
                    {localizeDigits(Math.round(item.percentage), language)}%
                  </span>
                  <div className="w-full max-w-[34px] h-28 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-end overflow-hidden">
                    <div
                      className={`w-full rounded-t-lg ${barColor} transition-all duration-300 group-hover:opacity-85`}
                      style={{ height: `${barHeight}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8] font-mono">
                    {formatDateBD(item.submittedAt.slice(0, 10), language).slice(0, 5)}
                  </span>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {/* History List */}
      {filteredAttempts.length === 0 ? (
        <Card>
          <EmptyState
            title={
              language === 'bn' ? 'কোনো পরীক্ষার ইতিহাস নেই' : 'No exam attempts yet'
            }
            description={
              language === 'bn'
                ? 'পরীক্ষা দিন ট্যাব থেকে একটি মডেল টেস্ট সম্পন্ন করলে আপনার ফলাফল এখানে সংরক্ষিত হবে।'
                : 'Complete an exam from the Take Exam tab to see your score history and progress here.'
            }
          />
        </Card>
      ) : (
        <Card padded={false} className="overflow-hidden">
          <div className="divide-y divide-[#E4E9F2] dark:divide-[#233047]">
            {filteredAttempts.map((item) => (
              <div
                key={item.id}
                className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F5F8FE] dark:hover:bg-[#19243A] transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC] break-words">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                    {item.subjectName}
                    {item.topicNames.length > 0 ? ` · ${item.topicNames.join(', ')}` : ''} ·{' '}
                    {formatDateBD(item.submittedAt.slice(0, 10), language)} ·{' '}
                    {formatDurationSeconds(item.durationSeconds, language)}
                  </p>
                  <p className="text-xs tabular-nums">
                    <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                      {language === 'bn' ? 'সঠিক' : 'Correct'}:{' '}
                      {localizeDigits(item.correctCount, language)}
                    </span>{' '}
                    ·{' '}
                    <span className="text-rose-700 dark:text-rose-300 font-semibold">
                      {language === 'bn' ? 'ভুল' : 'Wrong'}:{' '}
                      {localizeDigits(item.wrongCount, language)}
                    </span>{' '}
                    ·{' '}
                    <span className="text-[#475569] dark:text-[#94A3B8]">
                      {language === 'bn' ? 'বাকি' : 'Skipped'}:{' '}
                      {localizeDigits(item.unansweredCount, language)}
                    </span>
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <div className="text-left sm:text-right">
                    <p
                      className={`text-lg font-bold font-mono tabular-nums ${
                        item.percentage >= 80
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : item.percentage >= 50
                          ? 'text-blue-700 dark:text-blue-300'
                          : 'text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {localizeDigits(item.percentage.toFixed(1), language)}%
                    </p>
                    <p className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                      {localizeDigits(item.score, language)}/{localizeDigits(item.totalQuestions, language)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={loadingId === item.id}
                      onClick={() => void handleOpenReview(item)}
                    >
                      {loadingId === item.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      <span>{language === 'bn' ? 'রিভিউ' : 'Review'}</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={deletingId === item.id}
                      onClick={() => void handleDeleteAttempt(item.id)}
                      aria-label="Delete attempt"
                      className="h-9 w-9 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      {deletingId === item.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
