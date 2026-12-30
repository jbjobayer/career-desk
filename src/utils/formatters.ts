import type { Language } from '../types/career';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

const BN_MONTHS_SHORT = [
  'জানু',
  'ফেব্রু',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টে',
  'অক্টো',
  'নভে',
  'ডিসে',
];

const BN_MONTHS_FULL = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const EN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** Converts ASCII digits (0-9) to Bengali digits (০-৯) when language is 'bn'. */
export function localizeDigits(value: string | number, language: Language): string {
  const str = String(value);
  if (language !== 'bn') return str;
  return str.replace(/\d/g, (digit) => BENGALI_DIGITS[Number(digit)] ?? digit);
}

/**
 * Formats an ISO date string (YYYY-MM-DD) into Bangladeshi style DD/MM/YYYY.
 * In Bengali mode uses Bengali numerals (e.g., ৩০/১২/২০২৬).
 */
export function formatDateBD(isoDate: string | undefined, language: Language): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return localizeDigits(isoDate, language);
  const [, year, month, day] = match;
  const formatted = `${day}/${month}/${year}`;
  return localizeDigits(formatted, language);
}

/**
 * Formats an ISO date string (YYYY-MM-DD) into a readable label
 * (e.g., "৩০ ডিসেম্বর ২০২৬" or "30 Dec 2026").
 */
export function formatReadableDateBD(
  isoDate: string | undefined,
  language: Language,
  fullMonth = false,
): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return localizeDigits(isoDate, language);
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11) return formatDateBD(isoDate, language);

  if (language === 'bn') {
    const monthName = fullMonth ? BN_MONTHS_FULL[monthIdx] : BN_MONTHS_SHORT[monthIdx];
    return `${localizeDigits(day, 'bn')} ${monthName} ${localizeDigits(year, 'bn')}`;
  }
  return `${day} ${EN_MONTHS_SHORT[monthIdx]} ${year}`;
}

/** Formats 24-hour time string (HH:MM) with localized numerals and BD morning/afternoon suffix when in Bengali. */
export function formatTimeBD(time24: string | undefined, language: Language): string {
  if (!time24) return '—';
  const match = /^(\d{1,2}):(\d{2})$/.exec(time24.trim());
  if (!match) return localizeDigits(time24, language);
  const hour = Number(match[1]);
  const minute = match[2];
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;

  if (language === 'bn') {
    const period =
      hour < 5
        ? 'রাত'
        : hour < 12
        ? 'সকাল'
        : hour < 15
        ? 'দুপুর'
        : hour < 18
        ? 'বিকাল'
        : hour < 20
        ? 'সন্ধ্যা'
        : 'রাত';
    return `${period} ${localizeDigits(hour12, 'bn')}:${localizeDigits(minute, 'bn')}`;
  }

  const suffix = hour >= 12 ? 'PM' : 'AM';
  return `${hour12}:${minute} ${suffix}`;
}

/** Returns the user's current local calendar date formatted as YYYY-MM-DD. */
export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Returns remaining days from a reference date (or today) for deadline urgency labeling. */
export function getDaysRemaining(targetIsoDate: string | undefined, referenceIsoDate?: string): number | null {
  if (!targetIsoDate) return null;
  const targetMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(targetIsoDate);
  if (!targetMatch) return null;
  const refDate = referenceIsoDate ? new Date(`${referenceIsoDate}T00:00:00`) : new Date();
  refDate.setHours(0, 0, 0, 0);
  const targetDate = new Date(
    Number(targetMatch[1]),
    Number(targetMatch[2]) - 1,
    Number(targetMatch[3]),
  );
  const diffMs = targetDate.getTime() - refDate.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function formatDeadlineCountdown(
  targetIsoDate: string | undefined,
  language: Language,
  referenceIsoDate?: string,
): string {
  const days = getDaysRemaining(targetIsoDate, referenceIsoDate);
  if (days === null) return '';
  if (language === 'bn') {
    if (days < 0) return 'সময় শেষ';
    if (days === 0) return 'আজ শেষ দিন';
    if (days === 1) return '১ দিন বাকি';
    return `${localizeDigits(days, 'bn')} দিন বাকি`;
  }
  if (days < 0) return 'Closed';
  if (days === 0) return 'Due today';
  if (days === 1) return '1 day left';
  return `${days} days left`;
}
