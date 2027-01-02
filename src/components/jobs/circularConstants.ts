import type {
  CircularCategory,
  CircularVerificationStatus,
  JobCategory,
  Language,
} from '../../types/career';

export const CIRCULAR_CATEGORY_LIST: CircularCategory[] = [
  'government',
  'bank',
  'private',
  'teacher',
  'university',
  'ngo',
  'defense',
  'other',
];

export const CIRCULAR_CATEGORY_LABELS: Record<CircularCategory, { bn: string; en: string }> = {
  government: { bn: 'সরকারি চাকরি', en: 'Government' },
  bank: { bn: 'ব্যাংক ও আর্থিক', en: 'Bank & Finance' },
  private: { bn: 'বেসরকারি চাকরি', en: 'Private Sector' },
  teacher: { bn: 'শিক্ষক নিয়োগ', en: 'Teacher' },
  university: { bn: 'বিশ্ববিদ্যালয়', en: 'University' },
  ngo: { bn: 'এনজিও', en: 'NGO' },
  defense: { bn: 'ডিফেন্স / বাহিনী', en: 'Defense / Forces' },
  other: { bn: 'অন্যান্য', en: 'Other' },
};

export function getCircularCategoryLabel(category: CircularCategory, language: Language): string {
  return CIRCULAR_CATEGORY_LABELS[category]?.[language] ?? category;
}

export function getCircularCategoryBadgeClass(category: CircularCategory): string {
  switch (category) {
    case 'government':
      return 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30';
    case 'bank':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
    case 'private':
      return 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
    case 'teacher':
      return 'bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30';
    case 'university':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30';
    case 'ngo':
      return 'bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30';
    case 'defense':
      return 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30';
  }
}

export function getVerificationStatusLabel(
  status: CircularVerificationStatus,
  language: Language,
): string {
  const labels: Record<CircularVerificationStatus, { bn: string; en: string }> = {
    published: { bn: 'প্রকাশিত', en: 'Published' },
    verified: { bn: 'যাচাইকৃত', en: 'Verified' },
    needs_review: { bn: 'রিভিউ প্রয়োজন', en: 'Needs Review' },
    rejected: { bn: 'বাতিল', en: 'Rejected' },
    expired: { bn: 'মেয়াদোত্তীর্ণ', en: 'Expired' },
  };
  return labels[status]?.[language] ?? status;
}

export function getVerificationStatusClass(status: CircularVerificationStatus): string {
  switch (status) {
    case 'published':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
    case 'verified':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30';
    case 'needs_review':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
    case 'rejected':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
    case 'expired':
      return 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-500/20 dark:text-slate-300 dark:border-slate-500/35';
  }
}

export const BD_DIVISIONS = [
  'ঢাকা',
  'চট্টগ্রাম',
  'রাজশাহী',
  'খুলনা',
  'বরিশাল',
  'সিলেট',
  'রংপুর',
  'ময়মনসিংহ',
];

export const EDUCATION_FILTER_OPTIONS = [
  { value: 'ssc', bn: 'এসএসসি / সমমান', en: 'SSC / Equivalent' },
  { value: 'hsc', bn: 'এইচএসসি / সমমান', en: 'HSC / Equivalent' },
  { value: 'diploma', bn: 'ডিপ্লোমা', en: 'Diploma' },
  { value: 'bachelor', bn: 'স্নাতক / অনার্স', en: 'Bachelor / Honours' },
  { value: 'masters', bn: 'স্নাতকোত্তর / মাস্টার্স', en: 'Masters' },
];

export function isSafeHttpUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getOrgMonogram(name: string): string {
  const cleaned = name
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return 'CD';
  if (cleaned.length === 1) return cleaned[0].slice(0, 2).toUpperCase();
  return `${cleaned[0][0] ?? ''}${cleaned[1][0] ?? ''}`.toUpperCase();
}

export function isCircularNew(collectedAt: string): boolean {
  const ts = new Date(collectedAt).getTime();
  if (!Number.isFinite(ts)) return false;
  return Date.now() - ts <= 72 * 60 * 60 * 1000;
}

export function mapCircularCategoryToTrackerCategory(category: CircularCategory): JobCategory {
  switch (category) {
    case 'bank':
      return 'bank';
    case 'teacher':
      return 'ntrca';
    case 'government':
    case 'defense':
    case 'university':
      return 'government';
    default:
      return 'other';
  }
}

export interface CircularUrgencyAccent {
  hex: string;
  softTextClass: string;
}

export function getCircularUrgencyAccent(
  daysRemaining: number | null,
  isExpired: boolean,
): CircularUrgencyAccent {
  if (isExpired || (daysRemaining !== null && daysRemaining < 0)) {
    return {
      hex: '#64748B',
      softTextClass: 'text-[#64748B] dark:text-[#94A3B8]',
    };
  }
  if (daysRemaining !== null && daysRemaining <= 2) {
    return {
      hex: '#D9234B',
      softTextClass: 'text-[#D9234B] dark:text-[#FB7185]',
    };
  }
  if (daysRemaining !== null && daysRemaining <= 10) {
    return {
      hex: '#D96B08',
      softTextClass: 'text-[#D96B08] dark:text-[#FB923C]',
    };
  }
  if (daysRemaining !== null && daysRemaining <= 16) {
    return {
      hex: '#5B46DF',
      softTextClass: 'text-[#5B46DF] dark:text-[#A78BFA]',
    };
  }
  return {
    hex: '#0B6E4F',
    softTextClass: 'text-[#0B6E4F] dark:text-[#34D399]',
  };
}

export function isOnlineApplicationCircular(
  officialApplicationUrl: string | null | undefined,
  applicationProcess: string | null | undefined,
): boolean {
  const safeUrl = isSafeHttpUrl(officialApplicationUrl);
  const proc = (applicationProcess ?? '').toLowerCase();
  const hasExplicitOnlineKeyword =
    proc.includes('অনলাইন') ||
    proc.includes('online') ||
    proc.includes('teletalk') ||
    proc.includes('টেলিটক');
  const hasOfflineOnlyKeyword =
    (proc.includes('ডাকযোগে') ||
      proc.includes('সরাসরি') ||
      proc.includes('সশরীরে') ||
      proc.includes('কুরিয়ার') ||
      proc.includes('হাতে হাতে') ||
      proc.includes('offline') ||
      proc.includes('postal') ||
      proc.includes('in-person') ||
      proc.includes('walk-in')) &&
    !hasExplicitOnlineKeyword;

  if (hasOfflineOnlyKeyword) return false;
  return safeUrl;
}

export function getShortApplicationMode(
  officialApplicationUrl: string | null | undefined,
  applicationProcess: string | null | undefined,
  language: Language,
): string {
  const proc = (applicationProcess ?? '').trim();
  const lower = proc.toLowerCase();
  if (
    lower.includes('অনলাইন') ||
    lower.includes('online') ||
    lower.includes('teletalk') ||
    lower.includes('টেলিটক')
  ) {
    return language === 'bn' ? 'অনলাইন' : 'Online';
  }
  if (lower.includes('ডাকযোগে') || lower.includes('postal') || lower.includes('কুরিয়ার')) {
    return language === 'bn' ? 'ডাকযোগে' : 'Postal';
  }
  if (lower.includes('সরাসরি') || lower.includes('সশরীরে') || lower.includes('walk-in')) {
    return language === 'bn' ? 'সরাসরি' : 'Direct';
  }
  if (proc && proc !== 'উল্লেখ নেই' && proc !== '—') {
    return proc.length > 26 ? `${proc.slice(0, 24)}…` : proc;
  }
  if (isSafeHttpUrl(officialApplicationUrl)) {
    return language === 'bn' ? 'অনলাইন' : 'Online';
  }
  return language === 'bn' ? 'মূল বিজ্ঞপ্তিতে দেখুন' : 'See notice';
}

export function getSafeDomainHost(rawUrl: string | null | undefined, language: Language): string {
  if (!isSafeHttpUrl(rawUrl)) {
    return language === 'bn' ? 'মূল বিজ্ঞপ্তিতে দেখুন' : 'See official notice';
  }
  try {
    return new URL((rawUrl ?? '').trim()).hostname.replace(/^www\./, '');
  } catch {
    return language === 'bn' ? 'মূল বিজ্ঞপ্তিতে দেখুন' : 'See official notice';
  }
}
