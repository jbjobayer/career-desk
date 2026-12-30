import { useMemo, useState } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { localizeDigits } from '../../utils/formatters';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/SegmentedControl';
import { EmptyState } from '../ui/EmptyState';
import { SampleNotice } from '../ui/SampleNotice';

export function ExamBankModule() {
  const { t, language, data } = useApp();
  const [subject, setSubject] = useState('all');
  const [index, setIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);

  const subjects = useMemo(() => {
    const unique = Array.from(new Set(data.examQuestions.map((q) => q.subject)));
    return [
      { value: 'all', label: t.common.all, count: data.examQuestions.length },
      ...unique.map((sub) => ({
        value: sub,
        label: sub,
        count: data.examQuestions.filter((q) => q.subject === sub).length,
      })),
    ];
  }, [data.examQuestions, t.common.all]);

  const filteredQuestions = useMemo(() => {
    return subject === 'all'
      ? data.examQuestions
      : data.examQuestions.filter((q) => q.subject === subject);
  }, [data.examQuestions, subject]);

  const currentQuestion = filteredQuestions[index % Math.max(1, filteredQuestions.length)];

  const resetSet = (nextSubject?: string) => {
    if (nextSubject) setSubject(nextSubject);
    setIndex(0);
    setSelectedOption(null);
    setRevealed(false);
    setScore(0);
    setAnsweredCount(0);
  };

  const handleCheck = () => {
    if (selectedOption === null || revealed || !currentQuestion) return;
    setRevealed(true);
    setAnsweredCount((c) => c + 1);
    if (selectedOption === currentQuestion.correctIndex) {
      setScore((s) => s + 1);
    }
  };

  const handleNext = () => {
    setIndex((i) => (i + 1) % filteredQuestions.length);
    setSelectedOption(null);
    setRevealed(false);
  };

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="exams"
        title={t.modules.exams.title}
        subtitle={t.modules.exams.subtitle}
        action={
          <div className="rounded-xl bg-violet-50 dark:bg-violet-500/15 border border-violet-200/70 dark:border-violet-500/30 px-3.5 py-2 text-xs font-medium text-violet-700 dark:text-violet-300">
            {t.exams.scoreSummary}:{' '}
            <span className="font-mono tabular-nums font-bold text-violet-800 dark:text-violet-200 ml-1">
              {localizeDigits(score, language)}/{localizeDigits(answeredCount, language)}
            </span>
          </div>
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
        <SegmentedControl
          ariaLabel={t.planner.subject}
          value={subject}
          onChange={(val) => resetSet(val)}
          options={subjects}
        />

        <Button variant="ghost" size="sm" onClick={() => resetSet()} className="self-start sm:self-auto">
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{t.exams.restartQuiz}</span>
        </Button>
      </div>

      {!currentQuestion ? (
        <Card>
          <EmptyState title={t.exams.emptyTitle} description={t.common.noResultsDesc} />
        </Card>
      ) : (
        <Card className="max-w-3xl space-y-5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#334155] dark:text-[#CBD5E1]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono tabular-nums font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {t.exams.questionOf} {localizeDigits(index + 1, language)} /{' '}
                {localizeDigits(filteredQuestions.length, language)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium">{currentQuestion.subject}</span>
              <span aria-hidden="true">·</span>
              <span>{t.exams[currentQuestion.difficulty]}</span>
            </div>
            {currentQuestion.origin === 'sample' && (
              <span className="text-xs text-[#475569] dark:text-[#94A3B8]">{t.common.sampleLabel}</span>
            )}
          </div>

          <h2 className="text-[18.5px] sm:text-xl font-bold leading-[1.65] text-[#0F172A] dark:text-[#F8FAFC]">
            {currentQuestion.question}
          </h2>

          <div className="space-y-2.5">
            {currentQuestion.options.map((opt, optIdx) => {
              const isSelected = selectedOption === optIdx;
              const isCorrect = optIdx === currentQuestion.correctIndex;

              let rowClass =
                'border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#0E1626] text-[#0F172A] dark:text-[#F8FAFC] hover:border-violet-400 dark:hover:border-violet-400/60 hover:bg-violet-50/50 dark:hover:bg-violet-500/12';

              if (revealed) {
                if (isCorrect) {
                  rowClass =
                    'border-emerald-500 dark:border-emerald-400 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-100';
                } else if (isSelected && !isCorrect) {
                  rowClass =
                    'border-rose-500 dark:border-rose-400 bg-rose-50 dark:bg-rose-950/35 text-rose-950 dark:text-rose-100';
                }
              } else if (isSelected) {
                rowClass =
                  'border-violet-500 dark:border-violet-400 bg-violet-50 dark:bg-violet-500/20 text-[#0F172A] dark:text-[#F8FAFC]';
              }

              return (
                <button
                  key={optIdx}
                  type="button"
                  disabled={revealed}
                  onClick={() => setSelectedOption(optIdx)}
                  className={`w-full min-h-[50px] px-4 py-3 rounded-xl border text-left text-[14.5px] font-medium leading-[1.55] flex items-center justify-between gap-3 transition-all duration-150 cursor-pointer disabled:cursor-default ${rowClass}`}
                >
                  <span>
                    <span className="font-mono text-[13px] font-bold text-violet-700 dark:text-violet-300 mr-2.5">
                      {String.fromCharCode(65 + optIdx)}.
                    </span>
                    {opt}
                  </span>
                  {revealed && isCorrect && (
                    <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                  {revealed && isSelected && !isCorrect && (
                    <X className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {revealed && (
            <div className="pt-4 border-t border-[#DDE4F0] dark:border-[#273651] space-y-1.5">
              <p
                className={`text-[13px] font-bold ${
                  selectedOption === currentQuestion.correctIndex
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-rose-700 dark:text-rose-300'
                }`}
              >
                {selectedOption === currentQuestion.correctIndex
                  ? t.exams.correct
                  : t.exams.incorrect}
              </p>
              <p className="text-[14.5px] text-[#334155] dark:text-[#CBD5E1] leading-[1.65]">
                {currentQuestion.explanation}
              </p>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            {!revealed ? (
              <Button
                variant="primary"
                disabled={selectedOption === null}
                onClick={handleCheck}
              >
                {t.exams.checkAnswer}
              </Button>
            ) : (
              <Button variant="primary" onClick={handleNext}>
                {t.exams.nextQuestion}
              </Button>
            )}
          </div>
        </Card>
      )}

      <SampleNotice hasSampleItems={data.examQuestions.some((q) => q.origin === 'sample')} />
    </div>
  );
}
