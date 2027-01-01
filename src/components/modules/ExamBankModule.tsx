import { useState } from 'react';
import { Award, RefreshCw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useExamBank } from '../../context/ExamBankContext';
import { localizeDigits } from '../../utils/formatters';
import { ExamHistoryTab } from '../exams/ExamHistoryTab';
import { QuestionBankTab } from '../exams/QuestionBankTab';
import { TakeExamTab } from '../exams/TakeExamTab';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { SectionHeader } from '../ui/SectionHeader';
import { SegmentedControl } from '../ui/SegmentedControl';
import { CardSkeleton } from '../ui/Skeleton';
import { StateNotice } from '../ui/StateNotice';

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
            <Badge tone="purple" className="px-3 py-1.5 text-xs">
              <span>{language === 'bn' ? 'মোট MCQ' : 'MCQs'}:</span>
              <span className="font-mono tabular-nums font-bold">
                {isLoading || error ? '—' : localizeDigits(stats.totalQuestions, language)}
              </span>
            </Badge>
            <Badge tone="emerald" className="px-3 py-1.5 text-xs">
              <Award className="h-3.5 w-3.5" />
              <span>{language === 'bn' ? 'সেরা স্কোর' : 'Best'}:</span>
              <span className="font-mono tabular-nums font-bold">
                {isLoading || error
                  ? '—'
                  : `${localizeDigits(stats.bestScorePercent.toFixed(0), language)}%`}
              </span>
            </Badge>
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <CardSkeleton rows={4} />
          <CardSkeleton rows={4} />
        </div>
      ) : error ? (
        <StateNotice
          tone="error"
          title={
            language === 'bn'
              ? 'Exam & Question Bank লোড করা যায়নি'
              : 'Unable to load Exam & Question Bank'
          }
          message={error}
          retryLabel={language === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}
          onRetry={() => void refreshExamBank()}
        />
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
