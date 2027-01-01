import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Building2,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileText,
  History,
  Image as ImageIcon,
  Link2,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { fetchCircularDetailsExtras } from '../../services/jobCollectorService';
import type {
  JobCircular,
  JobCircularSourceRef,
  JobCircularUpdateHistoryItem,
  Language,
} from '../../types/career';
import {
  formatDateBD,
  formatDeadlineCountdown,
  getTodayIsoDate,
  localizeDigits,
} from '../../utils/formatters';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import {
  getCircularCategoryBadgeClass,
  getCircularCategoryLabel,
  getOrgMonogram,
  getVerificationStatusClass,
  getVerificationStatusLabel,
  isSafeHttpUrl,
} from './circularConstants';

interface JobCircularDetailModalProps {
  circular: JobCircular | null;
  open: boolean;
  onClose: () => void;
  language: Language;
  onSaveToTracker: (circular: JobCircular) => void;
  savingToTracker?: boolean;
  savedCircularIds?: Set<string>;
}

interface FieldRow {
  labelBn: string;
  labelEn: string;
  value: string;
}

export function JobCircularDetailModal({
  circular,
  open,
  onClose,
  language,
  onSaveToTracker,
  savingToTracker = false,
  savedCircularIds,
}: JobCircularDetailModalProps) {
  const isBn = language === 'bn';
  const todayIso = getTodayIsoDate();

  const [sources, setSources] = useState<JobCircularSourceRef[]>([]);
  const [history, setHistory] = useState<JobCircularUpdateHistoryItem[]>([]);
  const [loadingExtras, setLoadingExtras] = useState(false);

  useEffect(() => {
    if (!open || !circular?.id) {
      setSources([]);
      setHistory([]);
      return;
    }

    let cancelled = false;
    setLoadingExtras(true);
    void fetchCircularDetailsExtras(circular.id, language).then((res) => {
      if (cancelled) return;
      setSources(res.sources);
      setHistory(res.history);
      setLoadingExtras(false);
    });

    return () => {
      cancelled = true;
    };
  }, [open, circular?.id, language]);

  if (!circular) return null;

  const isSaved = Boolean(savedCircularIds?.has(circular.id));
  const safeCircularUrl = isSafeHttpUrl(circular.officialCircularUrl)
    ? circular.officialCircularUrl
    : '';
  const safeApplyUrl = isSafeHttpUrl(circular.officialApplicationUrl)
    ? circular.officialApplicationUrl
    : '';
  const safeFileUrl = isSafeHttpUrl(circular.circularFileUrl) ? circular.circularFileUrl : '';

  const fields: FieldRow[] = [
    {
      labelBn: '১. প্রতিষ্ঠানের নাম',
      labelEn: '1. Organization',
      value: circular.organizationName,
    },
    {
      labelBn: '২. পদের নাম',
      labelEn: '2. Post Title',
      value: circular.postTitle,
    },
    {
      labelBn: '৩. পদসংখ্যা / শূন্যপদ',
      labelEn: '3. Vacancy Count',
      value: circular.vacancyCount,
    },
    {
      labelBn: '৪. চাকরির ধরন',
      labelEn: '4. Job Type',
      value: circular.jobType,
    },
    {
      labelBn: '৫. শিক্ষাগত যোগ্যতা',
      labelEn: '5. Educational Qualification',
      value: circular.educationalQualification,
    },
    {
      labelBn: '৬. অভিজ্ঞতা',
      labelEn: '6. Experience',
      value: circular.experienceRequirement,
    },
    {
      labelBn: '৭. বয়সসীমা',
      labelEn: '7. Age Limit',
      value: circular.ageLimit,
    },
    {
      labelBn: '৮. লিঙ্গ',
      labelEn: '8. Gender',
      value: circular.genderRequirement,
    },
    {
      labelBn: '৯. বেতন ও গ্রেড',
      labelEn: '9. Salary & Grade',
      value: circular.salaryGrade,
    },
    {
      labelBn: '১০. আবেদন শুরুর তারিখ',
      labelEn: '10. Application Start Date',
      value: circular.applicationStartDate
        ? formatDateBD(circular.applicationStartDate, language)
        : circular.applicationStartText,
    },
    {
      labelBn: '১১. আবেদনের শেষ তারিখ',
      labelEn: '11. Application Deadline',
      value: circular.applicationDeadline
        ? `${formatDateBD(circular.applicationDeadline, language)} (${formatDeadlineCountdown(
            circular.applicationDeadline,
            language,
            todayIso,
          )})`
        : circular.applicationDeadlineText,
    },
    {
      labelBn: '১২. আবেদন ফি',
      labelEn: '12. Application Fee',
      value: circular.applicationFee,
    },
    {
      labelBn: '১৩. আবেদন প্রক্রিয়া',
      labelEn: '13. Application Process',
      value: circular.applicationProcess,
    },
    {
      labelBn: '১৪. প্রতিষ্ঠানের ঠিকানা',
      labelEn: '14. Organization Address',
      value: circular.organizationAddress,
    },
    {
      labelBn: '১৫. বিজ্ঞপ্তি প্রকাশের তারিখ',
      labelEn: '15. Published Date',
      value: circular.publishedDate
        ? formatDateBD(circular.publishedDate, language)
        : circular.publishedDateText,
    },
    {
      labelBn: '১৬. স্মারক / বিজ্ঞপ্তি নম্বর',
      labelEn: '16. Circular Number',
      value: circular.circularNumber || 'উল্লেখ নেই',
    },
    {
      labelBn: '১৭. বিভাগ ও জেলা',
      labelEn: '17. Division & District',
      value:
        [circular.division, circular.district].filter(Boolean).join(', ') || 'উল্লেখ নেই',
    },
    {
      labelBn: '১৮. পরীক্ষার তারিখ (যদি থাকে)',
      labelEn: '18. Exam Date',
      value: circular.examDate
        ? formatDateBD(circular.examDate, language)
        : circular.examDateText || 'উল্লেখ নেই',
    },
  ];

  const notes = circular.verificationNotes;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={circular.postTitle !== 'উল্লেখ নেই' ? circular.postTitle : circular.organizationName}
      maxWidth="max-w-3xl"
      footer={
        <div className="flex flex-wrap items-center justify-between w-full gap-2.5">
          <Button
            variant={isSaved ? 'secondary' : 'emerald'}
            onClick={() => onSaveToTracker(circular)}
            disabled={savingToTracker || isSaved}
          >
            <BookmarkPlus className="h-4 w-4" />
            <span>
              {isSaved
                ? isBn
                  ? 'আমার আবেদনে যুক্ত আছে'
                  : 'Saved to My Tracker'
                : isBn
                  ? 'আমার আবেদনে যুক্ত করুন'
                  : 'Save to My Applications'}
            </span>
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            {safeCircularUrl && (
              <a
                href={safeCircularUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-[13.5px] font-semibold bg-white dark:bg-[#1A263D] border border-[#CBD5E1] dark:border-[#36496C] text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5FD] dark:hover:bg-[#233252] transition-colors"
              >
                <FileText className="h-4 w-4 text-[#2563EB] dark:text-blue-400" />
                <span>{isBn ? 'মূল বিজ্ঞপ্তি' : 'View Circular'}</span>
                <ExternalLink className="h-3.5 w-3.5 opacity-70" />
              </a>
            )}
            {safeApplyUrl && (
              <a
                href={safeApplyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl text-[13.5px] font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors"
              >
                <span>{isBn ? 'আবেদন করুন' : 'Apply Now'}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <Button variant="secondary" onClick={onClose}>
              {isBn ? 'বন্ধ করুন' : 'Close'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Top Header Card */}
        <div className="rounded-2xl border border-[#DCE4F0] dark:border-[#24324D] bg-[#F8FAFE] dark:bg-[#0E1626] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="h-12 w-12 rounded-xl bg-[#0F2849] text-white font-bold text-base flex items-center justify-center shrink-0">
              {getOrgMonogram(circular.organizationName)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11.5px] font-semibold border ${getCircularCategoryBadgeClass(
                    circular.category,
                  )}`}
                >
                  {getCircularCategoryLabel(circular.category, language)}
                </span>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11.5px] font-semibold border ${getVerificationStatusClass(
                    circular.verificationStatus,
                  )}`}
                >
                  {getVerificationStatusLabel(circular.verificationStatus, language)}
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11.5px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-700/40 dark:text-slate-200">
                  {circular.sourceType === 'automatic'
                    ? isBn
                      ? 'স্বয়ংক্রিয় সংগ্রহ'
                      : 'Automatic'
                    : isBn
                      ? 'ম্যানুয়াল'
                      : 'Manual'}
                </span>
                {circular.isRevised && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11.5px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                    {isBn ? 'সংশোধিত' : 'Revised'}
                  </span>
                )}
              </div>

              <h3 className="mt-2 text-[17px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
                {circular.postTitle}
              </h3>
              <p className="mt-0.5 text-[14px] font-medium text-[#334155] dark:text-[#CBD5E1] flex items-center gap-1.5">
                <Building2 className="h-4 w-4 text-[#2563EB] dark:text-blue-400 shrink-0" />
                <span>{circular.organizationName}</span>
              </p>
              {(circular.division || circular.district) && (
                <p className="mt-1 text-[12.5px] text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>{[circular.division, circular.district].filter(Boolean).join(' · ')}</span>
                </p>
              )}
            </div>
          </div>

          {/* AI Verification Confidence Badge */}
          <div className="shrink-0 rounded-xl border border-[#DCE4F0] dark:border-[#24324D] bg-white dark:bg-[#121B2E] px-3.5 py-2.5 text-left sm:text-right">
            <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>{isBn ? 'AI যাচাই স্কোর' : 'Confidence'}</span>
            </div>
            <div className="mt-0.5 text-[20px] font-bold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
              {localizeDigits(circular.confidenceScore, language)}%
            </div>
            {circular.isOfficialVerified && (
              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                {isBn ? 'অফিসিয়াল ডোমেইন নিশ্চিত' : 'Official domain verified'}
              </div>
            )}
          </div>
        </div>

        {/* Summary */}
        {circular.summary && (
          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#24324D] bg-white dark:bg-[#121B2E] p-3.5 text-[13.5px] leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
            {circular.summary}
          </div>
        )}

        {/* Original PDF / Image Circular Preview Card */}
        {safeFileUrl && (
          <div className="rounded-xl border border-blue-200/80 dark:border-blue-500/30 bg-blue-50/50 dark:bg-blue-950/20 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {circular.circularFileType === 'image' ? (
                  <ImageIcon className="h-4 w-4 text-[#2563EB]" />
                ) : (
                  <FileText className="h-4 w-4 text-[#2563EB]" />
                )}
                <span>
                  {circular.circularFileType === 'pdf'
                    ? isBn
                      ? 'মূল সার্কুলার PDF সংযুক্তি'
                      : 'Original Circular PDF Attachment'
                    : circular.circularFileType === 'image'
                      ? isBn
                        ? 'মূল সার্কুলার ছবি'
                        : 'Original Circular Image'
                      : isBn
                        ? 'মূল সার্কুলার লিংক'
                        : 'Original Circular File'}
                </span>
              </div>
              <a
                href={safeFileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
              >
                <span>{isBn ? 'সম্পূর্ণ ফাইল খুলুন' : 'Open Full File'}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
            {circular.circularFileType === 'image' && (
              <div className="rounded-lg overflow-hidden border border-[#DCE4F0] dark:border-[#24324D] max-h-72 bg-white dark:bg-[#0E1626]">
                <img
                  src={safeFileUrl}
                  alt={circular.postTitle}
                  className="w-full max-h-72 object-contain"
                  loading="lazy"
                />
              </div>
            )}
          </div>
        )}

        {/* 18 Structured Fields Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {fields.map((f) => {
            const missing = !f.value || f.value === 'উল্লেখ নেই';
            return (
              <div
                key={f.labelEn}
                className="rounded-xl border border-[#E2E8F0] dark:border-[#24324D] bg-white dark:bg-[#121B2E] px-3.5 py-2.5"
              >
                <div className="text-[11.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {isBn ? f.labelBn : f.labelEn}
                </div>
                <div
                  className={`mt-1 text-[13.5px] leading-snug break-words ${
                    missing
                      ? 'text-[#94A3B8] italic font-normal'
                      : 'text-[#0F172A] dark:text-[#F8FAFC] font-medium'
                  }`}
                >
                  {f.value || 'উল্লেখ নেই'}
                </div>
              </div>
            );
          })}
        </div>

        {/* AI Verification Checks */}
        {notes && Object.keys(notes).length > 0 && (
          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#24324D] bg-[#F8FAFE] dark:bg-[#0E1626] p-3.5 space-y-2">
            <div className="text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC] flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>{isBn ? 'AI যাচাই ও মান নিয়ন্ত্রণ ফলাফল' : 'AI Verification Checks'}</span>
            </div>
            <div className="flex flex-wrap gap-2 text-[12px]">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
                  notes.organization_verified
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                    : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isBn ? 'প্রতিষ্ঠান সঠিক' : 'Org Verified'}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
                  notes.post_vacancy_consistent
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                    : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isBn ? 'পদ ও শূন্যপদ সামঞ্জস্যপূর্ণ' : 'Post/Vacancy Consistent'}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
                  notes.deadline_valid && !notes.is_already_expired
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                    : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                {notes.is_already_expired
                  ? isBn
                    ? 'সময়সীমা উত্তীর্ণ'
                    : 'Already Expired'
                  : notes.deadline_valid
                    ? isBn
                      ? 'শেষ তারিখ বৈধ'
                      : 'Deadline Valid'
                    : isBn
                      ? 'তারিখ যাচাইযোগ্য নয়'
                      : 'Deadline Unverified'}
              </span>
              {notes.pdf_webpage_mismatch && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {isBn ? 'PDF ও ওয়েবপেজের তথ্যে অমিল' : 'PDF/Webpage Mismatch'}
                </span>
              )}
            </div>
            {Array.isArray(notes.issues) && notes.issues.length > 0 && (
              <ul className="list-disc pl-5 text-[12px] text-[#64748B] dark:text-[#94A3B8] space-y-0.5">
                {notes.issues.map((issue, idx) => (
                  <li key={idx}>{issue}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Source References & Update History */}
        {loadingExtras ? (
          <div className="text-[12.5px] text-[#64748B] dark:text-[#94A3B8]">
            {isBn ? 'সংযুক্ত উৎস ও সংশোধন ইতিহাস লোড হচ্ছে...' : 'Loading sources & history...'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#24324D] bg-white dark:bg-[#121B2E] p-3.5 space-y-2">
              <div className="text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC] flex items-center gap-1.5">
                <Link2 className="h-4 w-4 text-[#2563EB]" />
                <span>{isBn ? 'সংযুক্ত উৎসসমূহ' : 'Linked Sources'}</span>
              </div>
              {sources.length === 0 ? (
                <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                  {isBn ? 'মূল উৎস থেকে সংগৃহীত।' : 'Collected from primary source.'}
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {sources.map((src) => (
                    <li
                      key={src.id}
                      className="text-[12px] text-[#334155] dark:text-[#CBD5E1] flex items-center justify-between gap-2"
                    >
                      <span className="truncate font-medium">
                        {src.sourceName} {src.isPrimary ? (isBn ? '(মূল)' : '(Primary)') : ''}
                      </span>
                      {isSafeHttpUrl(src.referenceUrl) && (
                        <a
                          href={src.referenceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#2563EB] dark:text-blue-400 hover:underline shrink-0"
                        >
                          {isBn ? 'লিংক' : 'Open'}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#24324D] bg-white dark:bg-[#121B2E] p-3.5 space-y-2">
              <div className="text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC] flex items-center gap-1.5">
                <History className="h-4 w-4 text-amber-600" />
                <span>{isBn ? 'সংশোধন ও আপডেট ইতিহাস' : 'Update History'}</span>
              </div>
              {history.length === 0 ? (
                <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                  {isBn ? 'এখনো কোনো সংশোধনী যুক্ত হয়নি।' : 'No revisions recorded yet.'}
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {history.map((item) => (
                    <li key={item.id} className="text-[12px] text-[#334155] dark:text-[#CBD5E1]">
                      <div className="font-semibold text-amber-700 dark:text-amber-300">
                        {item.changeSummary}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {formatDateBD(item.createdAt.slice(0, 10), language)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
