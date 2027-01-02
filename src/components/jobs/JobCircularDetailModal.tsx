import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellRing,
  BookmarkCheck,
  Calendar,
  ExternalLink,
  FileText,
  History,
  Link2,
  Loader2,
} from 'lucide-react';
import { fetchCircularDetailsExtras } from '../../services/jobCollectorService';
import type {
  JobCircular,
  JobCircularSourceRef,
  JobCircularUpdateHistoryItem,
  Language,
} from '../../types/career';
import {
  extractVacancyNumber,
  formatCircularCountdown,
  formatNoticeValue,
  formatReadableDateBD,
  getDaysRemaining,
  getDeadlineBlockParts,
  getTodayIsoDate,
  localizeDigits,
} from '../../utils/formatters';
import {
  getCircularCategoryLabel,
  getCircularUrgencyAccent,
  getSafeDomainHost,
  getShortApplicationMode,
  isOnlineApplicationCircular,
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
  focusRulesOnOpen?: boolean;
}

function buildDeadlineSubLabel(circular: JobCircular, language: Language): string {
  const rawText = (circular.applicationDeadlineText ?? '').trim();
  const hasExplicitTime = /(?:বিকাল|সকাল|দুপুর|সন্ধ্যা|রাত|am|pm|\d{1,2}[:.]\d{2}|টা)/i.test(rawText);

  if (circular.applicationDeadline) {
    const formattedDate = formatReadableDateBD(circular.applicationDeadline, language, true);
    if (hasExplicitTime && rawText !== 'উল্লেখ নেই') {
      return rawText.length <= 42 ? rawText : formattedDate;
    }
    return formattedDate;
  }

  return formatNoticeValue(circular.applicationDeadlineText, language);
}

export function JobCircularDetailModal({
  circular,
  open,
  onClose,
  language,
  onSaveToTracker,
  savingToTracker = false,
  savedCircularIds,
  focusRulesOnOpen = false,
}: JobCircularDetailModalProps) {
  const isBn = language === 'bn';
  const todayIso = getTodayIsoDate();

  const [sources, setSources] = useState<JobCircularSourceRef[]>([]);
  const [history, setHistory] = useState<JobCircularUpdateHistoryItem[]>([]);
  const [loadingExtras, setLoadingExtras] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const rulesSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    if (focusRulesOnOpen) {
      const timer = window.setTimeout(() => {
        rulesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
      return () => window.clearTimeout(timer);
    }
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    return undefined;
  }, [open, circular?.id, focusRulesOnOpen]);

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

  if (!open || !circular) return null;

  const isSaved = Boolean(savedCircularIds?.has(circular.id));
  const safeCircularUrl = isSafeHttpUrl(circular.officialCircularUrl)
    ? circular.officialCircularUrl
    : '';
  const safeApplyUrl = isSafeHttpUrl(circular.officialApplicationUrl)
    ? circular.officialApplicationUrl
    : '';
  const safeFileUrl = isSafeHttpUrl(circular.circularFileUrl) ? circular.circularFileUrl : '';
  const noticeLinkUrl = safeFileUrl || safeCircularUrl;

  const daysRemaining = getDaysRemaining(circular.applicationDeadline ?? undefined, todayIso);
  const isExpired =
    circular.verificationStatus === 'expired' ||
    (daysRemaining !== null && daysRemaining < 0);
  const accent = getCircularUrgencyAccent(daysRemaining, isExpired);
  const deadlineParts = getDeadlineBlockParts(circular.applicationDeadline, language);
  const countdownText = formatCircularCountdown(circular.applicationDeadline, language, todayIso);
  const isOnlineApply = isOnlineApplicationCircular(
    circular.officialApplicationUrl,
    circular.applicationProcess,
  );
  const modeLabel = getShortApplicationMode(
    circular.officialApplicationUrl,
    circular.applicationProcess,
    language,
  );

  const vacancyNum = extractVacancyNumber(circular.vacancyCount);
  const vacancyBadgeText =
    vacancyNum > 0
      ? localizeDigits(vacancyNum, language)
      : formatNoticeValue(circular.vacancyCount, language);

  const vacancySummary =
    vacancyNum > 0
      ? isBn
        ? `${localizeDigits(vacancyNum, 'bn')} পদ`
        : `${vacancyNum} Posts`
      : formatNoticeValue(circular.vacancyCount, language);

  const locationSummary =
    [circular.division, circular.district].filter(Boolean).join(', ') ||
    (isBn ? 'মূল বিজ্ঞপ্তিতে দেখুন' : 'See official notice');

  const publishedDisplay = circular.publishedDate
    ? formatReadableDateBD(circular.publishedDate, language, true)
    : formatNoticeValue(circular.publishedDateText, language);

  const startDisplay = circular.applicationStartDate
    ? formatReadableDateBD(circular.applicationStartDate, language, true)
    : formatNoticeValue(circular.applicationStartText, language);

  const deadlineDisplay = circular.applicationDeadline
    ? formatReadableDateBD(circular.applicationDeadline, language, true)
    : formatNoticeValue(circular.applicationDeadlineText, language);

  const timelineRows = [
    {
      label: isBn ? 'বিজ্ঞপ্তির প্রকাশ' : 'Published Date',
      value: publishedDisplay,
    },
    {
      label: isBn ? 'আবেদন শুরু' : 'Application Start',
      value: startDisplay,
    },
    {
      label: isBn ? 'আবেদন শেষ' : 'Application Deadline',
      value: deadlineDisplay,
    },
    ...(circular.examDate || circular.examDateText
      ? [
          {
            label: isBn ? 'পরীক্ষার তারিখ' : 'Exam Date',
            value: circular.examDate
              ? formatReadableDateBD(circular.examDate, language, true)
              : formatNoticeValue(circular.examDateText, language),
          },
        ]
      : []),
  ];

  const primaryDomainHost = getSafeDomainHost(safeApplyUrl || safeCircularUrl, language);
  const primaryDomainHref = safeApplyUrl || safeCircularUrl;

  const atAGlanceRows = [
    {
      label: isBn ? 'বয়সসীমা' : 'Age Limit',
      value: formatNoticeValue(circular.ageLimit, language),
    },
    {
      label: isBn ? 'আবেদন ফি' : 'Application Fee',
      value: formatNoticeValue(circular.applicationFee, language),
    },
    {
      label: isBn ? 'বেতন স্কেল' : 'Salary Scale',
      value: formatNoticeValue(circular.salaryGrade, language),
    },
    {
      label: isBn ? 'অভিজ্ঞতা' : 'Experience',
      value: formatNoticeValue(circular.experienceRequirement, language),
    },
    {
      label: isBn ? 'পদ্ধতি' : 'Method',
      value: formatNoticeValue(circular.applicationProcess, language),
    },
    {
      label: isBn ? 'ঠিকানা' : 'Address',
      value: formatNoticeValue(circular.organizationAddress, language),
    },
    ...(circular.circularNumber
      ? [
          {
            label: isBn ? 'স্মারক নম্বর' : 'Circular No.',
            value: circular.circularNumber,
          },
        ]
      : []),
  ];

  const scrollToRules = () => {
    rulesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const missingNoticeText = isBn ? 'মূল বিজ্ঞপ্তিতে দেখুন' : 'See official notice';
  const eduText = formatNoticeValue(circular.educationalQualification, language);
  const gradeText = formatNoticeValue(circular.salaryGrade, language);
  const jobTypeText = formatNoticeValue(circular.jobType, language);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={circular.organizationName}
      className="fixed inset-0 z-50 bg-[#F1EEFA] dark:bg-[#0F0C1D] text-[#1D1733] dark:text-[#F4F1FF] font-hind flex flex-col"
    >
      {/* Scrollable Page Content */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto">
        {/* Green Header (scrolls naturally so mobile sticky surface stays under 15%) */}
        <header className="bg-[#0B6E4F] text-white">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-3 pb-5 sm:py-5">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-2 min-h-[44px] -ml-2 px-2.5 rounded-xl text-[14px] font-semibold text-white/95 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span>
                {isBn
                  ? `সার্কুলার · ${getCircularCategoryLabel(circular.category, language)}`
                  : `Circular · ${getCircularCategoryLabel(circular.category, language)}`}
              </span>
            </button>

            <h1 className="mt-1.5 text-[22px] sm:text-[26px] font-bold leading-snug tracking-tight text-white">
              {circular.organizationName}
            </h1>

            <p className="mt-1 text-[13.5px] sm:text-[14px] text-white/90 font-medium leading-relaxed">
              {[
                vacancySummary,
                getCircularCategoryLabel(circular.category, language),
                locationSummary !== missingNoticeText ? locationSummary : '',
                modeLabel !== missingNoticeText ? modeLabel : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </header>

        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 pb-10 space-y-6">
          {/* Deadline Highlight Card */}
          <div className="bg-white dark:bg-[#19142B] rounded-[20px] p-4 sm:p-5 flex items-center gap-4 border border-[#E7E2F7] dark:border-[#2C2447] shadow-[0_3px_14px_rgba(29,23,51,0.05)]">
            <div
              className="w-[70px] h-[74px] sm:w-[76px] sm:h-[80px] rounded-[16px] text-white flex flex-col items-center justify-center shrink-0 select-none"
              style={{ backgroundColor: accent.hex }}
            >
              {deadlineParts ? (
                <>
                  <span className="text-[27px] sm:text-[30px] font-bold leading-none tabular-nums">
                    {deadlineParts.day}
                  </span>
                  <span className="text-[13px] font-medium mt-1 leading-none opacity-95">
                    {deadlineParts.month}
                  </span>
                </>
              ) : (
                <>
                  <Calendar className="h-6 w-6 opacity-95" />
                  <span className="text-[11px] font-semibold mt-1 leading-none">
                    {isBn ? 'দেখুন' : 'Notice'}
                  </span>
                </>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-[#5C5470] dark:text-[#B9B2D3]">
                {isBn ? 'আবেদনের শেষ সময়' : 'Application Deadline'}
              </p>
              <p className="text-[18px] sm:text-[20px] font-bold text-[#1D1733] dark:text-[#F4F1FF] leading-snug mt-0.5 break-words">
                {buildDeadlineSubLabel(circular, language)}
              </p>
              <p className={`text-[14px] font-bold mt-1 ${accent.softTextClass}`}>
                {countdownText}
              </p>
            </div>
          </div>

          {/* Section: সময়রেখা (Timeline) */}
          <section className="space-y-2.5">
            <h2 className="text-[18px] sm:text-[19px] font-bold text-[#1D1733] dark:text-[#F4F1FF] px-0.5">
              {isBn ? 'সময়রেখা' : 'Timeline'}
            </h2>
            <div className="bg-white dark:bg-[#19142B] rounded-[20px] border border-[#E7E2F7] dark:border-[#2C2447] divide-y divide-[#EFEBF9] dark:divide-[#2A2244] shadow-[0_2px_10px_rgba(29,23,51,0.04)] overflow-hidden">
              {timelineRows.map((row) => (
                <div
                  key={row.label}
                  className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-[14px] sm:text-[15px]"
                >
                  <span className="text-[#5C5470] dark:text-[#B9B2D3] font-medium">
                    {row.label}
                  </span>
                  <span
                    className={`font-semibold text-right ${
                      row.value === missingNoticeText
                        ? 'text-[#6E6687] dark:text-[#9D95B8]'
                        : 'text-[#1D1733] dark:text-[#F4F1FF]'
                    }`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Section: পদ ও যোগ্যতা */}
          <section className="space-y-2.5">
            <h2 className="text-[18px] sm:text-[19px] font-bold text-[#1D1733] dark:text-[#F4F1FF] px-0.5">
              {isBn ? 'পদ ও যোগ্যতা' : 'Post & Qualification'}
            </h2>

            <div className="bg-white dark:bg-[#19142B] rounded-[20px] relative overflow-hidden p-4 sm:p-5 border border-[#E7E2F7] dark:border-[#2C2447] shadow-[0_2px_10px_rgba(29,23,51,0.04)]">
              <span
                aria-hidden="true"
                className="absolute left-0 top-0 bottom-0 w-[6px]"
                style={{ backgroundColor: accent.hex }}
              />
              <div className="pl-2.5 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <h3 className="text-[16.5px] sm:text-[18px] font-bold text-[#1D1733] dark:text-[#F4F1FF] leading-snug break-words">
                    {formatNoticeValue(circular.postTitle, language)}
                  </h3>
                  <p className="text-[13.5px] sm:text-[14px] text-[#5C5470] dark:text-[#B9B2D3] leading-relaxed break-words">
                    {eduText}
                    {gradeText !== missingNoticeText ? ` · ${gradeText}` : ''}
                  </p>
                  {jobTypeText !== missingNoticeText && (
                    <p className="text-[12.5px] font-medium text-[#6E6687] dark:text-[#9D95B8]">
                      {isBn ? 'চাকরির ধরন:' : 'Type:'} {jobTypeText}
                    </p>
                  )}
                </div>

                <div className="shrink-0 text-right">
                  <span
                    className={`text-[21px] sm:text-[24px] font-bold tabular-nums leading-none ${
                      vacancyNum > 0
                        ? accent.softTextClass
                        : 'text-[13px] font-semibold text-[#5C5470] dark:text-[#B9B2D3]'
                    }`}
                  >
                    {vacancyBadgeText}
                  </span>
                  {vacancyNum > 0 && (
                    <span className="block text-[11.5px] font-medium text-[#5C5470] dark:text-[#B9B2D3] mt-1">
                      {isBn ? 'পদ' : 'Posts'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Section: এক নজরে */}
          <section className="space-y-2.5">
            <h2 className="text-[18px] sm:text-[19px] font-bold text-[#1D1733] dark:text-[#F4F1FF] px-0.5">
              {isBn ? 'এক নজরে' : 'At a Glance'}
            </h2>
            <div className="bg-white dark:bg-[#19142B] rounded-[20px] border border-[#E7E2F7] dark:border-[#2C2447] divide-y divide-[#EFEBF9] dark:divide-[#2A2244] shadow-[0_2px_10px_rgba(29,23,51,0.04)] overflow-hidden">
              {atAGlanceRows.map((row) => (
                <div
                  key={row.label}
                  className="px-4 sm:px-5 py-3.5 flex items-start justify-between gap-4 text-[14px] sm:text-[15px]"
                >
                  <span className="text-[#5C5470] dark:text-[#B9B2D3] font-medium shrink-0">
                    {row.label}
                  </span>
                  <span className="font-semibold text-right text-[#1D1733] dark:text-[#F4F1FF] break-words">
                    {row.value}
                  </span>
                </div>
              ))}

              <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 text-[14px] sm:text-[15px]">
                <span className="text-[#5C5470] dark:text-[#B9B2D3] font-medium shrink-0">
                  {isBn ? 'লিংক' : 'Link'}
                </span>
                {primaryDomainHref ? (
                  <a
                    href={primaryDomainHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-right text-[#0B6E4F] dark:text-[#34D399] hover:underline inline-flex items-center gap-1 break-all"
                  >
                    <span>{primaryDomainHost}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                ) : (
                  <span className="font-semibold text-right text-[#6E6687] dark:text-[#9D95B8]">
                    {missingNoticeText}
                  </span>
                )}
              </div>
            </div>
          </section>

          {/* Application Instructions & Summary (Target for "আবেদনের নিয়ম") */}
          <section ref={rulesSectionRef} id="circular-rules-section" className="space-y-2.5">
            <h2 className="text-[18px] sm:text-[19px] font-bold text-[#1D1733] dark:text-[#F4F1FF] px-0.5">
              {isBn ? 'আবেদনের নিয়ম ও সারসংক্ষেপ' : 'Application Guidelines & Summary'}
            </h2>
            <div className="bg-white dark:bg-[#19142B] rounded-[20px] border border-[#E7E2F7] dark:border-[#2C2447] p-4 sm:p-5 space-y-3 shadow-[0_2px_10px_rgba(29,23,51,0.04)]">
              <div className="text-[14px] sm:text-[15px] leading-relaxed text-[#1D1733] dark:text-[#E7E2F9]">
                <span className="font-bold">{isBn ? 'আবেদন পদ্ধতি: ' : 'Process: '}</span>
                <span>{formatNoticeValue(circular.applicationProcess, language)}</span>
              </div>
              {circular.organizationAddress &&
                circular.organizationAddress !== 'উল্লেখ নেই' && (
                  <div className="text-[13.5px] sm:text-[14px] leading-relaxed text-[#5C5470] dark:text-[#B9B2D3]">
                    <span className="font-semibold text-[#1D1733] dark:text-[#F4F1FF]">
                      {isBn ? 'ঠিকানা: ' : 'Address: '}
                    </span>
                    <span>{circular.organizationAddress}</span>
                  </div>
                )}
              {circular.summary && (
                <p className="text-[13.5px] sm:text-[14px] leading-relaxed text-[#5C5470] dark:text-[#C8C1DF] pt-2 border-t border-[#EFEBF9] dark:border-[#2A2244]">
                  {circular.summary}
                </p>
              )}
              {circular.circularFileType === 'image' && safeFileUrl && (
                <div className="rounded-[14px] overflow-hidden border border-[#E7E2F7] dark:border-[#2C2447] bg-[#F9F8FD] dark:bg-[#120E21] mt-2">
                  <img
                    src={safeFileUrl}
                    alt={circular.postTitle}
                    className="w-full max-h-80 object-contain"
                    loading="lazy"
                  />
                </div>
              )}
            </div>
          </section>

          {/* Original Notice Button: মূল বিজ্ঞপ্তি দেখুন (PDF) */}
          {noticeLinkUrl ? (
            <a
              href={noticeLinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[48px] rounded-[20px] bg-white dark:bg-[#19142B] border border-[#E5DFF6] dark:border-[#2C2447] px-5 py-3.5 text-[15px] font-bold text-[#1D1733] dark:text-[#F4F1FF] flex items-center justify-center gap-2 shadow-[0_2px_10px_rgba(29,23,51,0.04)] hover:bg-[#FAF8FE] dark:hover:bg-[#221B3A] transition-colors"
            >
              <FileText className="h-4 w-4 text-[#0B6E4F] dark:text-[#34D399]" />
              <span>
                {circular.circularFileType === 'pdf'
                  ? isBn
                    ? 'মূল বিজ্ঞপ্তি দেখুন (PDF)'
                    : 'View Original Notice (PDF)'
                  : isBn
                    ? 'মূল বিজ্ঞপ্তি দেখুন'
                    : 'View Original Notice'}
              </span>
              <ExternalLink className="h-4 w-4 opacity-70" />
            </a>
          ) : (
            <div className="w-full min-h-[48px] rounded-[20px] bg-white/80 dark:bg-[#19142B]/80 border border-[#E5DFF6] dark:border-[#2C2447] px-5 py-3.5 text-[14px] font-semibold text-[#5C5470] dark:text-[#B9B2D3] flex items-center justify-center gap-2">
              <FileText className="h-4 w-4 opacity-70" />
              <span>{missingNoticeText}</span>
            </div>
          )}

          {/* Preserved Sources & Revision History */}
          {!loadingExtras && (sources.length > 0 || history.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {sources.length > 0 && (
                <div className="bg-white dark:bg-[#19142B] rounded-[20px] border border-[#E7E2F7] dark:border-[#2C2447] p-4 space-y-2">
                  <div className="text-[13.5px] font-bold flex items-center gap-1.5 text-[#1D1733] dark:text-[#F4F1FF]">
                    <Link2 className="h-4 w-4 text-[#0B6E4F] dark:text-[#34D399]" />
                    <span>{isBn ? 'সংযুক্ত উৎসসমূহ' : 'Linked Sources'}</span>
                  </div>
                  <ul className="space-y-1.5">
                    {sources.map((src) => (
                      <li
                        key={src.id}
                        className="text-[12.5px] text-[#5C5470] dark:text-[#B9B2D3] flex items-center justify-between gap-2"
                      >
                        <span className="truncate font-medium">
                          {src.sourceName} {src.isPrimary ? (isBn ? '(মূল)' : '(Primary)') : ''}
                        </span>
                        {isSafeHttpUrl(src.referenceUrl) && (
                          <a
                            href={src.referenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#0B6E4F] dark:text-[#34D399] font-semibold hover:underline shrink-0"
                          >
                            {isBn ? 'লিংক' : 'Open'}
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {history.length > 0 && (
                <div className="bg-white dark:bg-[#19142B] rounded-[20px] border border-[#E7E2F7] dark:border-[#2C2447] p-4 space-y-2">
                  <div className="text-[13.5px] font-bold flex items-center gap-1.5 text-[#1D1733] dark:text-[#F4F1FF]">
                    <History className="h-4 w-4 text-[#D96B08]" />
                    <span>{isBn ? 'সংশোধন ও আপডেট ইতিহাস' : 'Update History'}</span>
                  </div>
                  <ul className="space-y-1.5">
                    {history.map((item) => (
                      <li key={item.id} className="text-[12.5px] text-[#5C5470] dark:text-[#B9B2D3]">
                        <div className="font-semibold text-[#D96B08] dark:text-[#FB923C]">
                          {item.changeSummary}
                        </div>
                        <div className="text-[11.5px]">
                          {formatReadableDateBD(item.createdAt.slice(0, 10), language)}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Fixed Bottom Action Bar (<= 15% mobile viewport height, min-h-[48px] touch targets) */}
      <div className="shrink-0 bg-white/95 dark:bg-[#151026]/95 backdrop-blur-md border-t border-[#E5DFF6] dark:border-[#2B2345] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <button
            type="button"
            disabled={savingToTracker || isSaved}
            onClick={() => onSaveToTracker(circular)}
            className={`min-h-[48px] px-4 sm:px-5 rounded-[16px] text-[14.5px] font-bold shrink-0 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-default ${
              isSaved
                ? 'bg-[#E3F5EE] text-[#0B6E4F] dark:bg-[#0B6E4F]/25 dark:text-[#34D399]'
                : 'bg-[#F1EEFA] hover:bg-[#E4DDF8] text-[#1D1733] dark:bg-[#251E3E] dark:hover:bg-[#312852] dark:text-[#F4F1FF]'
            }`}
          >
            {savingToTracker ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isSaved ? (
              <BookmarkCheck className="h-4 w-4" />
            ) : (
              <BellRing className="h-4 w-4" />
            )}
            <span>
              {isSaved
                ? isBn
                  ? 'সংরক্ষিত'
                  : 'Saved'
                : isBn
                  ? 'রিমাইন্ডার'
                  : 'Reminder'}
            </span>
          </button>

          {isOnlineApply && safeApplyUrl ? (
            <a
              href={safeApplyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-h-[48px] px-5 rounded-[16px] bg-[#1D1733] hover:bg-[#2B224B] dark:bg-[#0B6E4F] dark:hover:bg-[#09593F] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <span>{isBn ? 'অনলাইনে আবেদন করুন' : 'Apply Online'}</span>
              <ExternalLink className="h-4 w-4 shrink-0" />
            </a>
          ) : (
            <button
              type="button"
              onClick={scrollToRules}
              className="flex-1 min-h-[48px] px-5 rounded-[16px] bg-[#1D1733] hover:bg-[#2B224B] dark:bg-[#0B6E4F] dark:hover:bg-[#09593F] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <span>{isBn ? 'আবেদনের নিয়ম' : 'Application Rules'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
