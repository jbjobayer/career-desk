import { useState } from 'react';
import { AlertCircle, Award, Loader2, RefreshCw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useExamBank } from '../../context/ExamBankContext';
import { localizeDigits } from '../../utils/formatters';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/SegmentedControl';
import { QuestionBankTab } from '../exams/QuestionBankTab';
import { TakeExamTab } from '../exams/TakeExamTab';
import { ExamHistoryTab } from '../exams/ExamHistoryTab';

type ExamModuleTab = 'bank' | 'take' | 'history';

export function ExamBankModule() {
  const { t, language } = useApp();
  const { isLoading, error, refreshExamBank, stats } = useExamBank();
  const [activeTab, setActiveTab] = useState<ExamModuleTab>('bank');

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="exams"
        title={t.modules.exams.title}
        subtitle={
          language === 'bn'
            ? 'Supabase প্রশ্নব্যাংক, ৪টি প্রশ্ন যুক্ত করার পদ্ধতি, লাইভ মডেল টেস্ট ও বিস্তারিত ফলাফল।'
            : 'Supabase Question Bank, 4 creation methods, timed mock exams, and analytics.'
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl bg-violet-50 dark:bg-violet-500/15 border border-violet-200/70 dark:border-violet-500/30 px-3 py-2 text-xs font-medium text-violet-700 dark:text-violet-300">
              {language === 'bn' ? 'মোট MCQ' : 'MCQs'}:{' '}
              <span className="font-mono tabular-nums font-bold text-violet-900 dark:text-violet-100 ml-1">
                {isLoading || error ? '—' : localizeDigits(stats.totalQuestions, language)}
              </span>
            </div>
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/30 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5">
              <Award className="h-3.5 w-3.5" />
              <span>{language === 'bn' ? 'সেরা স্কোর' : 'Best'}:</span>
              <span className="font-mono tabular-nums font-bold text-emerald-900 dark:text-emerald-100">
                {isLoading || error
                  ? '—'
                  : `${localizeDigits(stats.bestScorePercent.toFixed(0), language)}%`}
              </span>
            </div>
          </div>
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SegmentedControl<ExamModuleTab>
          ariaLabel={language === 'bn' ? 'পরীক্ষা মডিউল ট্যাব' : 'Exam Module Tabs'}
          value={activeTab}
          onChange={setActiveTab}
          options={[
            {
              value: 'bank',
              label: language === 'bn' ? 'প্রশ্নব্যাংক (Question Bank)' : 'Question Bank',
              count: isLoading || error ? undefined : stats.totalQuestions,
            },
            {
              value: 'take',
              label: language === 'bn' ? 'পরীক্ষা দিন (Take Exam)' : 'Take Exam',
            },
            {
              value: 'history',
              label: language === 'bn' ? 'পরীক্ষার ইতিহাস' : 'Exam History',
              count: isLoading || error ? undefined : stats.totalAttempts,
            },
          ]}
        />

        <Button
          variant="ghost"
          size="sm"
          onClick={() => void refreshExamBank()}
          disabled={isLoading}
          className="self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>{language === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
        </Button>
      </div>

      {isLoading ? (
        <Card className="py-12 flex flex-col items-center justify-center gap-3 text-sm text-[#334155] dark:text-[#CBD5E1]">
          <Loader2 className="h-5 w-5 animate-spin text-violet-600 dark:text-violet-400" />
          <span>
            {language === 'bn'
              ? 'Supabase থেকে প্রশ্নব্যাংক ও পরীক্ষার তথ্য লোড হচ্ছে…'
              : 'Loading Question Bank and exam history from Supabase…'}
          </span>
        </Card>
      ) : error ? (
        <Card className="space-y-3 border-rose-200 dark:border-rose-500/35 bg-rose-50/60 dark:bg-rose-950/20">
          <div className="flex items-start gap-2.5 text-sm text-rose-800 dark:text-rose-200">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <div className="space-y-1 min-w-0">
              <p className="font-bold">
                {language === 'bn'
                  ? 'Exam & Question Bank লোড করা যায়নি'
                  : 'Unable to load Exam & Question Bank'}
              </p>
              <p className="break-words text-[13.5px] leading-relaxed">{error}</p>
            </div>
          </div>
          <div>
            <Button variant="secondary" size="sm" onClick={() => void refreshExamBank()}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{language === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}</span>
            </Button>
          </div>
        </Card>
      ) : activeTab === 'bank' ? (
        <QuestionBankTab />
      ) : activeTab === 'take' ? (
        <TakeExamTab />
      ) : (
        <ExamHistoryTab />
      )}
    </div>
  );
}
