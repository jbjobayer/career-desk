import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  FileUp,
  Loader2,
  PenLine,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  BankQuestion,
  DraftMCQ,
  ExamSubject,
  ExamTopic,
  QuestionDifficulty,
} from '../../types/career';
import { useApp } from '../../context/AppContext';
import {
  checkAiServerStatus,
  generateMcqsFromPdfApi,
  generateMcqsFromTextApi,
  type QuestionInputPayload,
} from '../../services/examBankService';
import { parseBulkMcqText, validateDraftMcq } from '../../utils/bulkMcqParser';
import {
  extractPdfPagesForAi,
  getPdfPageCount,
  parsePageRange,
} from '../../utils/pdfQuestionExtractor';
import { localizeDigits } from '../../utils/formatters';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Field, Input, Select, Textarea } from '../ui/Input';
import { QuestionDraftReviewList } from './QuestionDraftReviewList';

export type CreationMethod = 'manual' | 'ai_text' | 'ai_pdf' | 'bulk_import';

interface QuestionCreationPanelProps {
  subjects: ExamSubject[];
  topics: ExamTopic[];
  existingQuestions: BankQuestion[];
  isAdmin: boolean;
  defaultMethod?: CreationMethod;
  onPublishQuestions: (items: QuestionInputPayload[]) => Promise<BankQuestion[]>;
  onDone?: () => void;
}

const SAMPLE_BULK_TEXT = `প্রশ্ন: বাংলাদেশের সংবিধান কবে কার্যকর হয়?
A. ২৬ মার্চ ১৯৭১
B. ১৬ ডিসেম্বর ১৯৭২
C. ৪ নভেম্বর ১৯৭২
D. ১০ এপ্রিল ১৯৭১
উত্তর: B
ব্যাখ্যা: ১৯৭২ সালের ১৬ ডিসেম্বর বাংলাদেশের সংবিধান কার্যকর হয়।

2. "অগ্নিবীণা" কাব্যগ্রন্থের রচয়িতা কে?
ক. রবীন্দ্রনাথ ঠাকুর
খ. কাজী নজরুল ইসলাম
গ. জসীমউদ্দীন
ঘ. জীবনানন্দ দাশ
উত্তর: খ
ব্যাখ্যা: কাজী নজরুল ইসলামের প্রথম কাব্যগ্রন্থ অগ্নিবীণা ১৯২২ সালে প্রকাশিত হয়।`;

export function QuestionCreationPanel({
  subjects,
  topics,
  existingQuestions,
  isAdmin,
  defaultMethod = 'manual',
  onPublishQuestions,
  onDone,
}: QuestionCreationPanelProps) {
  const { language } = useApp();
  const [method, setMethod] = useState<CreationMethod>(defaultMethod);
  const [subjectId, setSubjectId] = useState<string>(subjects[0]?.id ?? '');
  const [topicId, setTopicId] = useState<string>('');
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>('medium');
  const [source, setSource] = useState('');
  const [examName, setExamName] = useState('');
  const [publishShared, setPublishShared] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  // Manual entry state
  const [manualQuestion, setManualQuestion] = useState('');
  const [manualOptions, setManualOptions] = useState<[string, string, string, string]>([
    '',
    '',
    '',
    '',
  ]);
  const [manualCorrectIndex, setManualCorrectIndex] = useState(0);
  const [manualExplanation, setManualExplanation] = useState('');

  // AI from Text state
  const [aiText, setAiText] = useState('');
  const [aiTextCount, setAiTextCount] = useState(5);
  const [aiTextDrafts, setAiTextDrafts] = useState<DraftMCQ[]>([]);
  const [isGeneratingText, setIsGeneratingText] = useState(false);

  // AI from PDF state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfTotalPages, setPdfTotalPages] = useState(0);
  const [pdfScope, setPdfScope] = useState<'all' | 'range'>('all');
  const [pdfRangeInput, setPdfRangeInput] = useState('1-3');
  const [pdfCount, setPdfCount] = useState(5);
  const [pdfForceOcr, setPdfForceOcr] = useState(false);
  const [pdfProgressText, setPdfProgressText] = useState('');
  const [pdfDrafts, setPdfDrafts] = useState<DraftMCQ[]>([]);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Bulk import state
  const [bulkText, setBulkText] = useState('');
  const [bulkDrafts, setBulkDrafts] = useState<DraftMCQ[]>([]);

  useEffect(() => {
    if (!subjectId && subjects.length > 0) {
      setSubjectId(subjects[0].id);
    }
  }, [subjects, subjectId]);

  useEffect(() => {
    let active = true;
    void checkAiServerStatus().then((status) => {
      if (active) setAiConfigured(status.configured);
    });
    return () => {
      active = false;
    };
  }, []);

  const subjectTopics = topics.filter((t) => t.subjectId === subjectId);
  const selectedSubject = subjects.find((s) => s.id === subjectId);
  const selectedTopic = topics.find((t) => t.id === topicId);

  const methodTabs: Array<{
    id: CreationMethod;
    labelBn: string;
    labelEn: string;
    descBn: string;
    descEn: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'manual',
      labelBn: 'ম্যানুয়াল এন্ট্রি',
      labelEn: 'Manual Entry',
      descBn: 'নিজে প্রশ্ন লিখে যুক্ত করুন',
      descEn: 'Write MCQ with explanation',
      icon: PenLine,
    },
    {
      id: 'ai_text',
      labelBn: 'AI (টেক্সট থেকে)',
      labelEn: 'AI from Text',
      descBn: 'নোট বা অধ্যায় পেস্ট করুন',
      descEn: 'Paste notes to draft MCQs',
      icon: Sparkles,
    },
    {
      id: 'ai_pdf',
      labelBn: 'AI (PDF / OCR)',
      labelEn: 'AI from PDF',
      descBn: 'PDF বা স্ক্যানড পৃষ্ঠা আপলোড',
      descEn: 'Upload PDF or scanned pages',
      icon: FileUp,
    },
    {
      id: 'bulk_import',
      labelBn: 'বাল্ক ইমপোর্ট',
      labelEn: 'Bulk Import',
      descBn: 'কপি-পেস্টে একসাথে অনেক প্রশ্ন',
      descEn: 'Paste multiple MCQs at once',
      icon: ClipboardPaste,
    },
  ];

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!subjectId) {
      setFeedback({
        type: 'error',
        message: language === 'bn' ? 'অনুগ্রহ করে একটি বিষয় নির্বাচন করুন।' : 'Please select a subject.',
      });
      return;
    }
    if (!manualQuestion.trim()) {
      setFeedback({
        type: 'error',
        message: language === 'bn' ? 'প্রশ্নের লেখা লিখুন।' : 'Please enter question text.',
      });
      return;
    }
    if (manualOptions.some((o) => !o.trim())) {
      setFeedback({
        type: 'error',
        message: language === 'bn' ? 'চারটি অপশনই পূরণ করুন।' : 'All four options are required.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await onPublishQuestions([
        {
          subjectId,
          topicId: topicId || null,
          questionText: manualQuestion.trim(),
          options: [
            manualOptions[0].trim(),
            manualOptions[1].trim(),
            manualOptions[2].trim(),
            manualOptions[3].trim(),
          ],
          correctIndex: manualCorrectIndex,
          explanation: manualExplanation.trim(),
          difficulty,
          source: source.trim(),
          examName: examName.trim(),
          sourceType: 'manual',
          isShared: isAdmin && publishShared,
          status: 'published',
        },
      ]);
      setManualQuestion('');
      setManualOptions(['', '', '', '']);
      setManualCorrectIndex(0);
      setManualExplanation('');
      setFeedback({
        type: 'success',
        message: language === 'bn' ? 'প্রশ্নটি সফলভাবে প্রশ্নব্যাংকে যুক্ত হয়েছে।' : 'Question added to the bank.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save question.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGenerateFromText = async () => {
    setFeedback(null);
    if (!subjectId) {
      setFeedback({
        type: 'error',
        message: language === 'bn' ? 'আগে একটি বিষয় নির্বাচন করুন।' : 'Please choose a subject first.',
      });
      return;
    }
    if (aiText.trim().length < 30) {
      setFeedback({
        type: 'error',
        message:
          language === 'bn'
            ? 'কমপক্ষে ৩০ অক্ষরের নোট বা পাঠ্য পেস্ট করুন।'
            : 'Please paste at least 30 characters of content.',
      });
      return;
    }

    setIsGeneratingText(true);
    try {
      const generated = await generateMcqsFromTextApi({
        text: aiText.trim(),
        count: aiTextCount,
        difficulty,
        subjectName: selectedSubject?.name ?? '',
        topicName: selectedTopic?.name ?? '',
        language,
      });

      const rawDrafts: DraftMCQ[] = generated.map((item, idx) => ({
        tempId: `aitext-${Date.now()}-${idx}`,
        questionText: item.question,
        options: item.options,
        correctIndex: item.correctIndex,
        explanation: item.explanation,
        difficulty: item.difficulty,
        source: source.trim() || (language === 'bn' ? 'AI টেক্সট নোট' : 'AI Text Note'),
        examName: examName.trim(),
        sourceType: 'ai_text',
        sourcePage: '',
        subjectId,
        topicId: topicId || null,
      }));

      setAiTextDrafts(rawDrafts.map((d) => validateDraftMcq(d, existingQuestions, rawDrafts)));
      setFeedback({
        type: 'success',
        message:
          language === 'bn'
            ? `${localizeDigits(rawDrafts.length, language)}টি খসড়া MCQ তৈরি হয়েছে। প্রকাশের আগে যাচাই ও সম্পাদনা করুন।`
            : `${rawDrafts.length} draft MCQs generated. Review and edit before publishing.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'AI generation failed.',
      });
    } finally {
      setIsGeneratingText(false);
    }
  };

  const handleSelectPdfFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setFeedback(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setFeedback({
        type: 'error',
        message: language === 'bn' ? 'শুধু PDF ফাইল নির্বাচন করুন।' : 'Please select a PDF file.',
      });
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setFeedback({
        type: 'error',
        message: language === 'bn' ? 'PDF ফাইল সর্বোচ্চ ২৫ MB হতে পারে।' : 'Maximum PDF size is 25 MB.',
      });
      return;
    }

    try {
      const count = await getPdfPageCount(file);
      setPdfFile(file);
      setPdfTotalPages(count);
      setPdfRangeInput(count > 3 ? '1-3' : `1-${count}`);
    } catch {
      setFeedback({
        type: 'error',
        message: language === 'bn' ? 'PDF ফাইলটি পড়া যায়নি।' : 'Could not read this PDF file.',
      });
    }
  };

  const handleGenerateFromPdf = async () => {
    setFeedback(null);
    if (!pdfFile) {
      setFeedback({
        type: 'error',
        message: language === 'bn' ? 'একটি PDF ফাইল আপলোড করুন।' : 'Please upload a PDF file.',
      });
      return;
    }
    if (!subjectId) {
      setFeedback({
        type: 'error',
        message: language === 'bn' ? 'একটি বিষয় নির্বাচন করুন।' : 'Please select a subject.',
      });
      return;
    }

    const pages =
      pdfScope === 'all'
        ? Array.from({ length: Math.min(pdfTotalPages, 15) }, (_, i) => i + 1)
        : parsePageRange(pdfRangeInput, pdfTotalPages).slice(0, 15);

    if (pages.length === 0) {
      setFeedback({
        type: 'error',
        message:
          language === 'bn'
            ? 'সঠিক পেজ রেঞ্জ দিন (যেমন: 1-3 বা 2, 5)।'
            : 'Enter a valid page range (e.g., 1-3 or 2, 5).',
      });
      return;
    }

    const pageRangeLabel =
      pdfScope === 'all'
        ? `পৃষ্ঠা 1–${Math.min(pdfTotalPages, 15)}`
        : `পৃষ্ঠা ${pages.join(', ')}`;

    setIsGeneratingPdf(true);
    setPdfProgressText(
      language === 'bn' ? 'PDF পৃষ্ঠাগুলো প্রক্রিয়াকরণ হচ্ছে…' : 'Extracting PDF pages…',
    );
    try {
      const extracted = await extractPdfPagesForAi(pdfFile, pages, {
        forceOcr: pdfForceOcr,
        onProgress: (cur, tot) => {
          setPdfProgressText(
            language === 'bn'
              ? `পৃষ্ঠা ${localizeDigits(cur, language)}/${localizeDigits(tot, language)} পড়া হচ্ছে…`
              : `Processing page ${cur}/${tot}…`,
          );
        },
      });

      setPdfProgressText(
        language === 'bn'
          ? `AI দিয়ে MCQ তৈরি হচ্ছে (OCR পৃষ্ঠা: ${localizeDigits(extracted.ocrPageCount, language)})…`
          : `Generating MCQs with AI (OCR pages: ${extracted.ocrPageCount})…`,
      );

      const generated = await generateMcqsFromPdfApi({
        pages: extracted.pages,
        count: pdfCount,
        difficulty,
        subjectName: selectedSubject?.name ?? '',
        topicName: selectedTopic?.name ?? '',
        pageRangeLabel,
        language,
      });

      const rawDrafts: DraftMCQ[] = generated.map((item, idx) => {
        const pageTag = item.sourcePage || pageRangeLabel;
        return {
          tempId: `aipdf-${Date.now()}-${idx}`,
          questionText: item.question,
          options: item.options,
          correctIndex: item.correctIndex,
          explanation: item.explanation,
          difficulty: item.difficulty,
          source: `${pdfFile.name}${pageTag ? ` — ${pageTag}` : ''}`,
          examName: examName.trim(),
          sourceType: 'ai_pdf',
          sourcePage: pageTag,
          subjectId,
          topicId: topicId || null,
        };
      });

      setPdfDrafts(rawDrafts.map((d) => validateDraftMcq(d, existingQuestions, rawDrafts)));
      setFeedback({
        type: 'success',
        message:
          language === 'bn'
            ? `PDF থেকে ${localizeDigits(rawDrafts.length, language)}টি খসড়া MCQ তৈরি হয়েছে। প্রকাশের আগে যাচাই করুন।`
            : `${rawDrafts.length} draft MCQs generated from PDF. Review before publishing.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'PDF MCQ generation failed.',
      });
    } finally {
      setIsGeneratingPdf(false);
      setPdfProgressText('');
    }
  };

  const handleParseBulk = () => {
    setFeedback(null);
    if (!bulkText.trim()) {
      setFeedback({
        type: 'error',
        message: language === 'bn' ? 'প্রশ্নগুলো টেক্সট বক্সে পেস্ট করুন।' : 'Paste your MCQ text first.',
      });
      return;
    }
    const res = parseBulkMcqText(bulkText, {
      subjectId,
      topicId: topicId || null,
      difficulty,
      source: source.trim(),
      examName: examName.trim(),
      existingQuestions,
    });
    setBulkDrafts(res.drafts);
    if (res.drafts.length === 0) {
      setFeedback({
        type: 'error',
        message:
          language === 'bn'
            ? 'কোনো প্রশ্ন শনাক্ত করা যায়নি। নমুনা ফরম্যাট দেখে চেষ্টা করুন।'
            : 'No MCQs detected. Check the sample format and try again.',
      });
    }
  };

  const handlePublishDrafts = async (
    validDrafts: DraftMCQ[],
    clearCallback: () => void,
  ) => {
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const payloads: QuestionInputPayload[] = validDrafts.map((d) => ({
        subjectId: d.subjectId || subjectId,
        topicId: d.topicId || null,
        questionText: d.questionText,
        options: d.options,
        correctIndex: d.correctIndex,
        explanation: d.explanation,
        difficulty: d.difficulty,
        source: d.source || d.sourcePage,
        examName: d.examName,
        sourceType: d.sourceType,
        sourcePage: d.sourcePage,
        isShared: isAdmin && publishShared,
        status: 'published',
      }));
      await onPublishQuestions(payloads);
      clearCallback();
      setFeedback({
        type: 'success',
        message:
          language === 'bn'
            ? `${localizeDigits(payloads.length, language)}টি প্রশ্ন সফলভাবে প্রশ্নব্যাংকে যুক্ত হয়েছে।`
            : `${payloads.length} questions published to the question bank.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Publish failed.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="space-y-5 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-[16.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {language === 'bn' ? 'নতুন প্রশ্ন যুক্ত করুন (৪টি পদ্ধতি)' : 'Add Questions (4 Methods)'}
          </h3>
          <p className="text-[13px] text-[#475569] dark:text-[#94A3B8]">
            {language === 'bn'
              ? 'ম্যানুয়াল এন্ট্রি, AI টেক্সট, AI PDF/OCR অথবা কপি-পেস্ট বাল্ক ইমপোর্ট বেছে নিন।'
              : 'Choose manual entry, AI from text, AI from PDF/OCR, or bulk copy-paste import.'}
          </p>
        </div>
        {onDone && (
          <Button variant="ghost" size="sm" onClick={onDone} className="self-start sm:self-auto">
            {language === 'bn' ? 'তালিকায় ফিরুন' : 'Back to List'}
          </Button>
        )}
      </div>

      {/* 4 Creation method cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {methodTabs.map((tab) => {
          const Icon = tab.icon;
          const active = method === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMethod(tab.id);
                setFeedback(null);
              }}
              className={`text-left rounded-xl p-3 border transition-all cursor-pointer space-y-1.5 ${
                active
                  ? 'border-violet-500 dark:border-violet-400 bg-violet-50 dark:bg-violet-500/20 ring-1 ring-violet-500/20'
                  : 'border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#0E1626] hover:border-violet-300 dark:hover:border-violet-500/40'
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                    active
                      ? 'bg-violet-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-[#334155] dark:text-[#CBD5E1]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
                  {language === 'bn' ? tab.labelBn : tab.labelEn}
                </span>
              </div>
              <p className="text-[11.5px] text-[#475569] dark:text-[#94A3B8] leading-snug">
                {language === 'bn' ? tab.descBn : tab.descEn}
              </p>
            </button>
          );
        })}
      </div>

      {/* Shared Subject / Topic / Difficulty / Source selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
        <Field label={language === 'bn' ? 'বিষয় *' : 'Subject *'}>
          <Select
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setTopicId('');
            }}
          >
            {subjects.length === 0 && (
              <option value="">{language === 'bn' ? 'কোনো বিষয় নেই' : 'No subjects'}</option>
            )}
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label={language === 'bn' ? 'টপিক' : 'Topic'}>
          <Select value={topicId} onChange={(e) => setTopicId(e.target.value)}>
            <option value="">{language === 'bn' ? 'নির্বাচন নেই (ঐচ্ছিক)' : 'Optional / None'}</option>
            {subjectTopics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label={language === 'bn' ? 'কঠিনতার মাত্রা' : 'Difficulty'}>
          <Select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as QuestionDifficulty)}
          >
            <option value="easy">{language === 'bn' ? 'সহজ (Easy)' : 'Easy'}</option>
            <option value="medium">{language === 'bn' ? 'মাঝারি (Medium)' : 'Medium'}</option>
            <option value="hard">{language === 'bn' ? 'কঠিন (Hard)' : 'Hard'}</option>
          </Select>
        </Field>

        <Field label={language === 'bn' ? 'পরীক্ষার নাম (ঐচ্ছিক)' : 'Exam Name (optional)'}>
          <Input
            value={examName}
            onChange={(e) => setExamName(e.target.value)}
            placeholder={language === 'bn' ? 'যেমন: ৪৫তম বিসিএস' : 'e.g., 45th BCS'}
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <Field label={language === 'bn' ? 'প্রশ্নের উৎস / বই / পৃষ্ঠা (ঐচ্ছিক)' : 'Source / Book / Page'}>
          <Input
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder={language === 'bn' ? 'যেমন: MP3 জর্জ, পৃষ্ঠা ৪২' : 'e.g., Textbook Ch. 3, p. 42'}
          />
        </Field>
        {isAdmin && (
          <label className="inline-flex items-center gap-2 min-h-[42px] text-[13px] font-medium text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={publishShared}
              onChange={(e) => setPublishShared(e.target.checked)}
              className="rounded border-slate-300"
            />
            {language === 'bn'
              ? 'শেয়ার্ড (সবার জন্য উন্মুক্ত) প্রশ্নব্যাংকে প্রকাশ করুন'
              : 'Publish to shared question bank (Admin)'}
          </label>
        )}
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[13.5px] ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/35 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/35 dark:text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          )}
          <span className="break-words">{feedback.message}</span>
        </div>
      )}

      {/* Server AI key notice only for AI tabs */}
      {(method === 'ai_text' || method === 'ai_pdf') && aiConfigured === false && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-950/30 px-3.5 py-3 text-[13px] text-amber-900 dark:text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div>
            {language === 'bn'
              ? 'সার্ভারে GEMINI_API_KEY এখনো কনফিগার করা হয়নি। AI জেনারেট ব্যবহার করতে সার্ভারের Secrets/Environment-এ GEMINI_API_KEY যুক্ত করুন। ফেক কোনো ফলাফল দেখানো হবে না।'
              : 'GEMINI_API_KEY is not configured on the server yet. Add it in your server environment / Secrets panel to enable real AI generation. No mock questions are generated.'}
          </div>
        </div>
      )}

      {/* Method A: Manual Entry */}
      {method === 'manual' && (
        <form onSubmit={handleManualSubmit} className="space-y-4 pt-2 border-t border-[#DDE4F0] dark:border-[#273651]">
          <Field label={language === 'bn' ? 'প্রশ্নের লেখা *' : 'Question Text *'}>
            <Textarea
              rows={3}
              value={manualQuestion}
              onChange={(e) => setManualQuestion(e.target.value)}
              placeholder={
                language === 'bn' ? 'এখানে সম্পূর্ণ প্রশ্নটি লিখুন…' : 'Write the full MCQ question…'
              }
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {manualOptions.map((val, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    {language === 'bn' ? 'অপশন' : 'Option'} {String.fromCharCode(65 + idx)} *
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 cursor-pointer">
                    <input
                      type="radio"
                      name="manual-correct"
                      checked={manualCorrectIndex === idx}
                      onChange={() => setManualCorrectIndex(idx)}
                    />
                    {language === 'bn' ? 'সঠিক উত্তর' : 'Correct'}
                  </label>
                </div>
                <Input
                  value={val}
                  onChange={(e) => {
                    const next: [string, string, string, string] = [...manualOptions] as [
                      string,
                      string,
                      string,
                      string,
                    ];
                    next[idx] = e.target.value;
                    setManualOptions(next);
                  }}
                  placeholder={`${String.fromCharCode(65 + idx)}...`}
                />
              </div>
            ))}
          </div>

          <Field label={language === 'bn' ? 'প্রশ্নের ব্যাখ্যা' : 'Explanation'}>
            <Textarea
              rows={2}
              value={manualExplanation}
              onChange={(e) => setManualExplanation(e.target.value)}
              placeholder={
                language === 'bn'
                  ? 'কেন এই উত্তরটি সঠিক তার সংক্ষিপ্ত ব্যাখ্যা…'
                  : 'Short explanation of why the answer is correct…'
              }
            />
          </Field>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{language === 'bn' ? 'প্রশ্ন সংরক্ষণ করুন' : 'Save Question'}</span>
            </Button>
          </div>
        </form>
      )}

      {/* Method B: AI Generate from Text */}
      {method === 'ai_text' && (
        <div className="space-y-4 pt-2 border-t border-[#DDE4F0] dark:border-[#273651]">
          <Field
            label={
              language === 'bn'
                ? 'পাঠ্য, নোট বা অধ্যায়ের তথ্য পেস্ট করুন *'
                : 'Paste text, notes, or chapter content *'
            }
          >
            <Textarea
              rows={6}
              value={aiText}
              onChange={(e) => setAiText(e.target.value)}
              placeholder={
                language === 'bn'
                  ? 'এখানে যেকোনো শিক্ষামূলক নোট, প্রবন্ধ বা বইয়ের অংশ পেস্ট করুন। AI সেখান থেকে MCQ তৈরি করবে…'
                  : 'Paste study notes, an article, or chapter text here…'
              }
            />
          </Field>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="w-full sm:w-44">
              <Field label={language === 'bn' ? 'প্রশ্নের সংখ্যা' : 'Question Count'}>
                <Select
                  value={String(aiTextCount)}
                  onChange={(e) => setAiTextCount(Number(e.target.value))}
                >
                  {[3, 5, 10, 15, 20, 30].map((num) => (
                    <option key={num} value={String(num)}>
                      {localizeDigits(num, language)} {language === 'bn' ? 'টি প্রশ্ন' : 'MCQs'}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <Button
              variant="primary"
              onClick={() => void handleGenerateFromText()}
              disabled={isGeneratingText || !aiText.trim()}
            >
              {isGeneratingText ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>
                {isGeneratingText
                  ? language === 'bn'
                    ? 'তৈরি হচ্ছে…'
                    : 'Generating…'
                  : language === 'bn'
                  ? 'AI দিয়ে MCQ তৈরি করুন'
                  : 'Generate MCQs'}
              </span>
            </Button>
          </div>

          {aiTextDrafts.length > 0 && (
            <QuestionDraftReviewList
              drafts={aiTextDrafts}
              onChangeDrafts={setAiTextDrafts}
              existingQuestions={existingQuestions}
              subjects={subjects}
              topics={topics}
              isPublishing={isSubmitting}
              bannerTitle={
                language === 'bn' ? 'AI টেক্সট খসড়া যাচাই করুন' : 'Review AI Text Drafts'
              }
              onClearDrafts={() => setAiTextDrafts([])}
              onPublishAllValid={(valid) =>
                handlePublishDrafts(valid, () => {
                  setAiTextDrafts([]);
                  setAiText('');
                })
              }
            />
          )}
        </div>
      )}

      {/* Method C: AI Generate from PDF */}
      {method === 'ai_pdf' && (
        <div className="space-y-4 pt-2 border-t border-[#DDE4F0] dark:border-[#273651]">
          <div className="rounded-xl border border-dashed border-violet-300 dark:border-violet-500/40 bg-violet-50/40 dark:bg-violet-500/5 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <span className="h-11 w-11 rounded-xl bg-violet-600 text-white flex items-center justify-center shrink-0">
                <FileText className="h-5 w-5" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {pdfFile
                    ? pdfFile.name
                    : language === 'bn'
                    ? 'ডিভাইস থেকে PDF ফাইল নির্বাচন করুন'
                    : 'Choose a PDF file from your device'}
                </p>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  {pdfFile
                    ? language === 'bn'
                      ? `মোট ${localizeDigits(pdfTotalPages, language)} পৃষ্ঠা · একবারে সর্বোচ্চ ১৫টি পৃষ্ঠা বিশ্লেষণ করা যাবে।`
                      : `${pdfTotalPages} pages total · Up to 15 pages per generation.`
                    : language === 'bn'
                    ? 'সাধারণ টেক্সট PDF ও স্ক্যানড PDF (OCR) উভয়ই সমর্থিত (সর্বোচ্চ ২৫ MB)।'
                    : 'Supports both text-based and scanned PDFs via Gemini OCR (max 25 MB).'}
                </p>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => void handleSelectPdfFile(e)}
              className="hidden"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="shrink-0"
            >
              <Upload className="h-4 w-4" />
              <span>
                {pdfFile
                  ? language === 'bn'
                    ? 'অন্য PDF দিন'
                    : 'Change PDF'
                  : language === 'bn'
                  ? 'PDF নির্বাচন'
                  : 'Select PDF'}
              </span>
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label={language === 'bn' ? 'পৃষ্ঠার পরিসর' : 'Page Scope'}>
              <Select
                value={pdfScope}
                onChange={(e) => setPdfScope(e.target.value as 'all' | 'range')}
              >
                <option value="all">
                  {language === 'bn' ? 'সম্পূর্ণ PDF (প্রথম ১৫ পৃষ্ঠা)' : 'Full PDF (up to 15 pages)'}
                </option>
                <option value="range">
                  {language === 'bn' ? 'নির্দিষ্ট পেজ রেঞ্জ' : 'Specific Page Range'}
                </option>
              </Select>
            </Field>

            {pdfScope === 'range' && (
              <Field label={language === 'bn' ? 'পেজ নম্বর (যেমন: 1-3, 5)' : 'Pages (e.g. 1-3, 5)'}>
                <Input
                  value={pdfRangeInput}
                  onChange={(e) => setPdfRangeInput(e.target.value)}
                  placeholder="1-3"
                />
              </Field>
            )}

            <Field label={language === 'bn' ? 'প্রশ্নের সংখ্যা' : 'Question Count'}>
              <Select
                value={String(pdfCount)}
                onChange={(e) => setPdfCount(Number(e.target.value))}
              >
                {[3, 5, 10, 15, 20].map((num) => (
                  <option key={num} value={String(num)}>
                    {localizeDigits(num, language)} {language === 'bn' ? 'টি প্রশ্ন' : 'MCQs'}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-[13px] text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={pdfForceOcr}
                onChange={(e) => setPdfForceOcr(e.target.checked)}
                className="rounded border-slate-300"
              />
              {language === 'bn'
                ? 'সব পৃষ্ঠায় OCR (ছবি বিশ্লেষণ) চালু করুন — বাংলা স্ক্যানড PDF-এর জন্য উপযোগী'
                : 'Force visual OCR on all pages (recommended for scanned Bengali PDFs)'}
            </label>

            <Button
              variant="primary"
              onClick={() => void handleGenerateFromPdf()}
              disabled={isGeneratingPdf || !pdfFile}
            >
              {isGeneratingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>
                {isGeneratingPdf
                  ? pdfProgressText || (language === 'bn' ? 'বিশ্লেষণ হচ্ছে…' : 'Analyzing…')
                  : language === 'bn'
                  ? 'PDF থেকে MCQ তৈরি করুন'
                  : 'Generate from PDF'}
              </span>
            </Button>
          </div>

          {pdfDrafts.length > 0 && (
            <QuestionDraftReviewList
              drafts={pdfDrafts}
              onChangeDrafts={setPdfDrafts}
              existingQuestions={existingQuestions}
              subjects={subjects}
              topics={topics}
              isPublishing={isSubmitting}
              bannerTitle={
                language === 'bn' ? 'AI PDF খসড়া যাচাই করুন' : 'Review AI PDF Drafts'
              }
              onClearDrafts={() => setPdfDrafts([])}
              onPublishAllValid={(valid) =>
                handlePublishDrafts(valid, () => setPdfDrafts([]))
              }
            />
          )}
        </div>
      )}

      {/* Method D: Bulk MCQ Import */}
      {method === 'bulk_import' && (
        <div className="space-y-4 pt-2 border-t border-[#DDE4F0] dark:border-[#273651]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-[13px] text-[#475569] dark:text-[#94A3B8]">
              {language === 'bn'
                ? 'বাংলা বা ইংরেজিতে প্রশ্ন, A/B/C/D (বা ক/খ/গ/ঘ), উত্তর এবং ব্যাখ্যা কপি-পেস্ট করুন।'
                : 'Paste multiple MCQs in Bengali or English with A/B/C/D, Answer, and Explanation.'}
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setBulkText(SAMPLE_BULK_TEXT)}
              className="self-start sm:self-auto"
            >
              {language === 'bn' ? 'নমুনা ফরম্যাট বসান' : 'Insert Sample'}
            </Button>
          </div>

          <Textarea
            rows={8}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={SAMPLE_BULK_TEXT}
          />

          <div className="flex justify-end">
            <Button variant="primary" onClick={handleParseBulk} disabled={!bulkText.trim()}>
              <ClipboardPaste className="h-4 w-4" />
              <span>
                {language === 'bn' ? 'প্রিভিউ ও ডুপ্লিকেট যাচাই করুন' : 'Parse & Preview'}
              </span>
            </Button>
          </div>

          {bulkDrafts.length > 0 && (
            <QuestionDraftReviewList
              drafts={bulkDrafts}
              onChangeDrafts={setBulkDrafts}
              existingQuestions={existingQuestions}
              subjects={subjects}
              topics={topics}
              isPublishing={isSubmitting}
              bannerTitle={
                language === 'bn' ? 'বাল্ক ইমপোর্ট প্রিভিউ' : 'Bulk Import Preview'
              }
              onClearDrafts={() => setBulkDrafts([])}
              onPublishAllValid={(valid) =>
                handlePublishDrafts(valid, () => {
                  setBulkDrafts([]);
                  setBulkText('');
                })
              }
            />
          )}
        </div>
      )}
    </Card>
  );
}
