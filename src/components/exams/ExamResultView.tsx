import {
  ArrowLeft,
  Check,
  Clock,
  MinusCircle,
  Trophy,
  X,
} from 'lucide-react';
import type { ExamAnswerRecord, ExamAttemptRecord } from '../../types/career';
import { useApp } from '../../context/AppContext';
import { formatDateBD, localizeDigits } from '../../utils/formatters';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';

interface ExamResultViewProps {
  attempt: ExamAttemptRecord;
  answers: ExamAnswerRecord[];
  onBack: () => void;
  backLabel?: string;
}

export function formatDurationSeconds(seconds: number, language: 'bn' | 'en'): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return language === 'bn'
    ? `${localizeDigits(mm, 'bn')}মি ${localizeDigits(ss, 'bn')}সে`
    : `${mm}m ${ss}s`;
}

export function ExamResultView({ attempt, answers, onBack, backLabel }: ExamResultViewProps) {
  const { language } = useApp();

  const scoreTone =
    attempt.percentage >= 80
      ? 'text-emerald-700 dark:text-emerald-300'
      : attempt.percentage >= 50
      ? 'text-blue-700 dark:text-blue-300'
      : 'text-rose-700 dark:text-rose-300';

  return (
    <div className="space-y-5 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          <span>{backLabel ?? (language === 'bn' ? 'ফিরে যান' : 'Back')}</span>
        </Button>
        <span className="text-xs text-[#475569] dark:text-[#94A3B8]">
          {formatDateBD(attempt.submittedAt.slice(0, 10), language)}
        </span>
      </div>

      {/* Summary Score Card */}
      <Card className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="h-12 w-12 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Trophy className="h-6 w-6" />
            </span>
            <div>
              <h3 className="text-[18px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {attempt.title}
              </h3>
              <p className="text-[13px] text-[#475569] dark:text-[#94A3B8]">
                {attempt.subjectName}
                {attempt.topicNames.length > 0 ? ` · ${attempt.topicNames.join(', ')}` : ''}
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <p className={`text-3xl sm:text-4xl font-bold font-mono tabular-nums ${scoreTone}`}>
              {localizeDigits(attempt.percentage.toFixed(1), language)}%
            </p>
            <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
              {language === 'bn' ? 'মোট স্কোর' : 'Score'}:{' '}
              <span className="font-mono text-[#0F172A] dark:text-[#F8FAFC]">
                {localizeDigits(attempt.score, language)} /{' '}
                {localizeDigits(attempt.totalQuestions, language)}
              </span>
            </p>
          </div>
        </div>

        <ProgressBar
          value={attempt.percentage}
          barClassName={
            attempt.percentage >= 80
              ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
              : attempt.percentage >= 50
              ? 'bg-gradient-to-r from-blue-500 to-indigo-500'
              : 'bg-gradient-to-r from-rose-500 to-orange-500'
          }
        />

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-[#F8FAFC] dark:bg-[#0E1626] p-3">
            <p className="text-[11.5px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              {language === 'bn' ? 'মোট প্রশ্ন' : 'Total'}
            </p>
            <p className="text-xl font-bold font-mono text-[#0F172A] dark:text-[#F8FAFC]">
              {localizeDigits(attempt.totalQuestions, language)}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 p-3">
            <p className="text-[11.5px] font-semibold text-emerald-800 dark:text-emerald-300">
              {language === 'bn' ? 'সঠিক' : 'Correct'}
            </p>
            <p className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-300">
              {localizeDigits(attempt.correctCount, language)}
            </p>
          </div>
          <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 p-3">
            <p className="text-[11.5px] font-semibold text-rose-800 dark:text-rose-300">
              {language === 'bn' ? 'ভুল' : 'Wrong'}
            </p>
            <p className="text-xl font-bold font-mono text-rose-700 dark:text-rose-300">
              {localizeDigits(attempt.wrongCount, language)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-600/40 bg-slate-50 dark:bg-slate-800/40 p-3">
            <p className="text-[11.5px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              {language === 'bn' ? 'উত্তর দেননি' : 'Unanswered'}
            </p>
            <p className="text-xl font-bold font-mono text-[#334155] dark:text-[#CBD5E1]">
              {localizeDigits(attempt.unansweredCount, language)}
            </p>
          </div>
          <div className="rounded-xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/70 dark:bg-blue-500/10 p-3 col-span-2 sm:col-span-1">
            <p className="text-[11.5px] font-semibold text-blue-800 dark:text-blue-300 flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              <span>{language === 'bn' ? 'ব্যবহৃত সময়' : 'Time Used'}</span>
            </p>
            <p className="text-base font-bold font-mono text-blue-700 dark:text-blue-300 mt-1">
              {formatDurationSeconds(attempt.durationSeconds, language)}
            </p>
          </div>
        </div>
      </Card>

      {/* Question-by-question full review */}
      <div className="space-y-3">
        <h4 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
          {language === 'bn' ? 'সম্পূর্ণ উত্তর ও ব্যাখ্যা রিভিউ' : 'Full Answer & Explanation Review'}
        </h4>

        {answers.map((ans, idx) => {
          const isUnanswered = ans.selectedIndex === null;
          return (
            <Card key={ans.id} className="space-y-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-violet-700 dark:text-violet-300">
                    #{localizeDigits(idx + 1, language)}
                  </span>
                  {ans.questionSnapshot.subjectName && (
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#334155] dark:text-[#CBD5E1] font-medium">
                      {ans.questionSnapshot.subjectName}
                    </span>
                  )}
                  {ans.questionSnapshot.topicName && (
                    <span className="text-[#475569] dark:text-[#94A3B8]">
                      {ans.questionSnapshot.topicName}
                    </span>
                  )}
                </div>

                {isUnanswered ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 font-semibold">
                    <MinusCircle className="h-3.5 w-3.5" />
                    {language === 'bn' ? 'উত্তর দেননি' : 'Skipped'}
                  </span>
                ) : ans.isCorrect ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 font-semibold">
                    <Check className="h-3.5 w-3.5" />
                    {language === 'bn' ? 'সঠিক' : 'Correct'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300 font-semibold">
                    <X className="h-3.5 w-3.5" />
                    {language === 'bn' ? 'ভুল' : 'Wrong'}
                  </span>
                )}
              </div>

              <p className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.6]">
                {ans.questionSnapshot.questionText}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ans.questionSnapshot.options.map((opt, optIdx) => {
                  const isCorrect = optIdx === ans.correctIndex;
                  const isSelected = optIdx === ans.selectedIndex;
                  let rowClass =
                    'border-[#E4E9F2] dark:border-[#233047] bg-[#F8FAFC] dark:bg-[#0E1626] text-[#334155] dark:text-[#CBD5E1]';
                  if (isCorrect) {
                    rowClass =
                      'border-emerald-500 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/35 dark:text-emerald-100 font-semibold';
                  } else if (isSelected && !isCorrect) {
                    rowClass =
                      'border-rose-500 bg-rose-50 text-rose-950 dark:bg-rose-950/35 dark:text-rose-100 font-semibold';
                  }

                  return (
                    <div
                      key={optIdx}
                      className={`rounded-xl border px-3 py-2.5 text-[13.5px] flex items-center justify-between gap-2 ${rowClass}`}
                    >
                      <span className="break-words">
                        <strong className="font-mono mr-2">{String.fromCharCode(65 + optIdx)}.</strong>
                        {opt}
                      </span>
                      {isCorrect && <Check className="h-4 w-4 text-emerald-600 shrink-0" />}
                      {isSelected && !isCorrect && <X className="h-4 w-4 text-rose-600 shrink-0" />}
                    </div>
                  );
                })}
              </div>

              {ans.questionSnapshot.explanation && (
                <div className="rounded-xl bg-blue-50/70 dark:bg-blue-500/10 border border-blue-200/70 dark:border-blue-500/25 px-3.5 py-2.5 text-[13px] text-[#1E293B] dark:text-[#E2E8F0] leading-[1.6]">
                  <strong className="text-blue-800 dark:text-blue-300">
                    {language === 'bn' ? 'ব্যাখ্যা:' : 'Explanation:'}{' '}
                  </strong>
                  {ans.questionSnapshot.explanation}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
