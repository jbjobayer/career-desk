import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Loader2,
  Trash2,
} from 'lucide-react';
import type { BankQuestion, DraftMCQ, ExamSubject, ExamTopic, QuestionDifficulty } from '../../types/career';
import { useApp } from '../../context/AppContext';
import { validateDraftMcq } from '../../utils/bulkMcqParser';
import { localizeDigits } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { Field, Input, Select, Textarea } from '../ui/Input';

interface QuestionDraftReviewListProps {
  drafts: DraftMCQ[];
  onChangeDrafts: (next: DraftMCQ[]) => void;
  existingQuestions: BankQuestion[];
  subjects: ExamSubject[];
  topics: ExamTopic[];
  isPublishing: boolean;
  onPublishAllValid: (validDrafts: DraftMCQ[]) => Promise<void>;
  onClearDrafts: () => void;
  bannerTitle: string;
}

export function QuestionDraftReviewList({
  drafts,
  onChangeDrafts,
  existingQuestions,
  subjects,
  topics,
  isPublishing,
  onPublishAllValid,
  onClearDrafts,
  bannerTitle,
}: QuestionDraftReviewListProps) {
  const { language } = useApp();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [includeDuplicates, setIncludeDuplicates] = useState(false);

  const revalidateAll = (list: DraftMCQ[]) =>
    list.map((item) => validateDraftMcq(item, existingQuestions, list));

  const handleUpdateField = <K extends keyof DraftMCQ>(
    tempId: string,
    key: K,
    value: DraftMCQ[K],
  ) => {
    const updated = drafts.map((d) => (d.tempId === tempId ? { ...d, [key]: value } : d));
    onChangeDrafts(revalidateAll(updated));
  };

  const handleOptionChange = (tempId: string, optIdx: number, value: string) => {
    const updated = drafts.map((d) => {
      if (d.tempId !== tempId) return d;
      const nextOpts: [string, string, string, string] = [...d.options] as [
        string,
        string,
        string,
        string,
      ];
      nextOpts[optIdx] = value;
      return { ...d, options: nextOpts };
    });
    onChangeDrafts(revalidateAll(updated));
  };

  const handleRemove = (tempId: string) => {
    const updated = drafts.filter((d) => d.tempId !== tempId);
    if (editingId === tempId) setEditingId(null);
    onChangeDrafts(revalidateAll(updated));
  };

  const publishableDrafts = drafts.filter(
    (d) => (!d.errors || d.errors.length === 0) && (includeDuplicates || !d.isDuplicate),
  );
  const invalidCount = drafts.filter((d) => d.errors && d.errors.length > 0).length;
  const duplicateCount = drafts.filter((d) => d.isDuplicate).length;

  return (
    <div className="space-y-4 rounded-2xl border border-violet-200/80 dark:border-violet-500/30 bg-violet-50/40 dark:bg-violet-500/5 p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h4 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {bannerTitle}
          </h4>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 font-semibold">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {language === 'bn' ? 'প্রকাশযোগ্য' : 'Ready'}:{' '}
              {localizeDigits(publishableDrafts.length, language)}
            </span>
            {invalidCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5" />
                {language === 'bn' ? 'ত্রুটিপূর্ণ' : 'Invalid'}:{' '}
                {localizeDigits(invalidCount, language)}
              </span>
            )}
            {duplicateCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 font-semibold">
                <Copy className="h-3.5 w-3.5" />
                {language === 'bn' ? 'ডুপ্লিকেট' : 'Duplicate'}:{' '}
                {localizeDigits(duplicateCount, language)}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {duplicateCount > 0 && (
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={includeDuplicates}
                onChange={(e) => setIncludeDuplicates(e.target.checked)}
                className="rounded border-slate-300"
              />
              {language === 'bn' ? 'ডুপ্লিকেটসহ ইমপোর্ট' : 'Include duplicates'}
            </label>
          )}
          <Button variant="ghost" size="sm" onClick={onClearDrafts} disabled={isPublishing}>
            {language === 'bn' ? 'সব বাতিল' : 'Clear'}
          </Button>
          <Button
            variant="emerald"
            size="sm"
            disabled={publishableDrafts.length === 0 || isPublishing}
            onClick={() => void onPublishAllValid(publishableDrafts)}
          >
            {isPublishing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            <span>
              {language === 'bn'
                ? `যাচাইকৃত প্রশ্ন প্রকাশ (${localizeDigits(publishableDrafts.length, language)})`
                : `Publish Valid (${publishableDrafts.length})`}
            </span>
          </Button>
        </div>
      </div>

      <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
        {language === 'bn'
          ? 'নিরাপত্তা ও নির্ভুলতার জন্য প্রশ্নগুলো সরাসরি প্রকাশ করা হয় না। প্রকাশের আগে প্রতিটি প্রশ্ন যাচাই ও প্রয়োজনে সম্পাদনা করুন।'
          : 'For accuracy, drafted questions are never auto-published. Review and edit any item before publishing to the question bank.'}
      </p>

      <div className="space-y-3">
        {drafts.map((draft, idx) => {
          const isEditing = editingId === draft.tempId;
          const hasErrors = Boolean(draft.errors && draft.errors.length > 0);
          const subjectTopics = topics.filter((t) => t.subjectId === draft.subjectId);
          const subjectName = subjects.find((s) => s.id === draft.subjectId)?.name ?? '';

          return (
            <div
              key={draft.tempId}
              className={`rounded-xl border p-4 bg-white dark:bg-[#131C2E] space-y-3 transition-colors ${
                hasErrors
                  ? 'border-rose-300 dark:border-rose-500/50'
                  : draft.isDuplicate
                  ? 'border-amber-300 dark:border-amber-500/50'
                  : 'border-[#DDE4F0] dark:border-[#273651]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-bold text-violet-700 dark:text-violet-300">
                    #{localizeDigits(idx + 1, language)}
                  </span>
                  {subjectName && (
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#334155] dark:text-[#CBD5E1] font-medium">
                      {subjectName}
                    </span>
                  )}
                  {draft.sourcePage && (
                    <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-medium">
                      {draft.sourcePage}
                    </span>
                  )}
                  {hasErrors && (
                    <span className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 font-semibold">
                      {draft.errors!.join(' · ')}
                    </span>
                  )}
                  {draft.isDuplicate && (
                    <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold">
                      {draft.duplicateReason ?? (language === 'bn' ? 'ডুপ্লিকেট' : 'Duplicate')}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditingId(isEditing ? null : draft.tempId)}
                    className="h-8 px-2.5 text-xs"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>
                      {isEditing
                        ? language === 'bn'
                          ? 'সম্পন্ন'
                          : 'Done'
                        : language === 'bn'
                        ? 'এডিট'
                        : 'Edit'}
                    </span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleRemove(draft.tempId)}
                    aria-label="Remove draft"
                    className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {isEditing ? (
                <div className="space-y-3 pt-1">
                  <Field label={language === 'bn' ? 'প্রশ্ন' : 'Question'}>
                    <Textarea
                      rows={2}
                      value={draft.questionText}
                      onChange={(e) =>
                        handleUpdateField(draft.tempId, 'questionText', e.target.value)
                      }
                    />
                  </Field>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {draft.options.map((opt, optIdx) => (
                      <Field
                        key={optIdx}
                        label={`${language === 'bn' ? 'অপশন' : 'Option'} ${String.fromCharCode(
                          65 + optIdx,
                        )}`}
                      >
                        <Input
                          value={opt}
                          onChange={(e) =>
                            handleOptionChange(draft.tempId, optIdx, e.target.value)
                          }
                        />
                      </Field>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <Field label={language === 'bn' ? 'সঠিক উত্তর' : 'Correct Answer'}>
                      <Select
                        value={String(draft.correctIndex)}
                        onChange={(e) =>
                          handleUpdateField(draft.tempId, 'correctIndex', Number(e.target.value))
                        }
                      >
                        {[0, 1, 2, 3].map((i) => (
                          <option key={i} value={String(i)}>
                            {String.fromCharCode(65 + i)}
                          </option>
                        ))}
                      </Select>
                    </Field>

                    <Field label={language === 'bn' ? 'কঠিনতার মাত্রা' : 'Difficulty'}>
                      <Select
                        value={draft.difficulty}
                        onChange={(e) =>
                          handleUpdateField(
                            draft.tempId,
                            'difficulty',
                            e.target.value as QuestionDifficulty,
                          )
                        }
                      >
                        <option value="easy">{language === 'bn' ? 'সহজ' : 'Easy'}</option>
                        <option value="medium">{language === 'bn' ? 'মাঝারি' : 'Medium'}</option>
                        <option value="hard">{language === 'bn' ? 'কঠিন' : 'Hard'}</option>
                      </Select>
                    </Field>

                    <Field label={language === 'bn' ? 'বিষয়' : 'Subject'}>
                      <Select
                        value={draft.subjectId}
                        onChange={(e) => {
                          const updated = drafts.map((d) =>
                            d.tempId === draft.tempId
                              ? { ...d, subjectId: e.target.value, topicId: null }
                              : d,
                          );
                          onChangeDrafts(revalidateAll(updated));
                        }}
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
                        value={draft.topicId ?? ''}
                        onChange={(e) =>
                          handleUpdateField(draft.tempId, 'topicId', e.target.value || null)
                        }
                      >
                        <option value="">
                          {language === 'bn' ? 'নির্বাচন নেই' : 'None'}
                        </option>
                        {subjectTopics.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Field label={language === 'bn' ? 'উৎস / পৃষ্ঠা' : 'Source / Page'}>
                      <Input
                        value={draft.source}
                        placeholder={draft.sourcePage || (language === 'bn' ? 'যেমন: পৃষ্ঠা ১২' : 'e.g., Page 12')}
                        onChange={(e) => handleUpdateField(draft.tempId, 'source', e.target.value)}
                      />
                    </Field>
                    <Field label={language === 'bn' ? 'পরীক্ষার নাম (ঐচ্ছিক)' : 'Exam Name'}>
                      <Input
                        value={draft.examName}
                        onChange={(e) =>
                          handleUpdateField(draft.tempId, 'examName', e.target.value)
                        }
                      />
                    </Field>
                  </div>

                  <Field label={language === 'bn' ? 'ব্যাখ্যা' : 'Explanation'}>
                    <Textarea
                      rows={2}
                      value={draft.explanation}
                      onChange={(e) =>
                        handleUpdateField(draft.tempId, 'explanation', e.target.value)
                      }
                    />
                  </Field>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-[14.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.6]">
                    {draft.questionText || (language === 'bn' ? '(প্রশ্নের লেখা অনুপস্থিত)' : '(Missing question text)')}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {draft.options.map((opt, optIdx) => {
                      const isCorrect = optIdx === draft.correctIndex;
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
                          <span className="break-words flex-1">{opt || '—'}</span>
                          {isCorrect && <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                        </div>
                      );
                    })}
                  </div>
                  {draft.explanation && (
                    <p className="text-xs text-[#475569] dark:text-[#94A3B8] leading-[1.55]">
                      <span className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                        {language === 'bn' ? 'ব্যাখ্যা:' : 'Explanation:'}{' '}
                      </span>
                      {draft.explanation}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
