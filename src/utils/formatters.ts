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

/** Returns the current calendar date in Asia/Dhaka (UTC+6) formatted as YYYY-MM-DD. */
export function getTodayIsoDate(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback to fixed Bangladesh Standard Time (UTC+6, no DST)
  }
  const dhakaNow = new Date(Date.now() + 6 * 60 * 60 * 1000);
  const year = dhakaNow.getUTCFullYear();
  const month = String(dhakaNow.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dhakaNow.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Returns remaining calendar days from Asia/Dhaka today (or referenceIsoDate) using UTC date math. */
export function getDaysRemaining(targetIsoDate: string | undefined, referenceIsoDate?: string): number | null {
  if (!targetIsoDate) return null;
  const targetMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(targetIsoDate.trim());
  if (!targetMatch) return null;

  const refIso = referenceIsoDate && /^\d{4}-\d{2}-\d{2}/.test(referenceIsoDate.trim())
    ? referenceIsoDate.trim()
    : getTodayIsoDate();
  const refMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(refIso);
  if (!refMatch) return null;

  const refUtc = Date.UTC(Number(refMatch[1]), Number(refMatch[2]) - 1, Number(refMatch[3]));
  const targetUtc = Date.UTC(
    Number(targetMatch[1]),
    Number(targetMatch[2]) - 1,
    Number(targetMatch[3]),
  );
  return Math.round((targetUtc - refUtc) / 86_400_000);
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

export function formatCircularCountdown(
  targetIsoDate: string | null | undefined,
  language: Language,
  referenceIsoDate?: string,
): string {
  const days = getDaysRemaining(targetIsoDate ?? undefined, referenceIsoDate);
  if (days === null) {
    return language === 'bn' ? 'মূল বিজ্ঞপ্তিতে দেখুন' : 'See notice';
  }
  if (language === 'bn') {
    if (days < 0) return 'মেয়াদোত্তীর্ণ';
    if (days === 0) return 'আজ শেষ';
    if (days === 1) return 'কাল শেষ';
    return `${localizeDigits(days, 'bn')} দিন বাকি`;
  }
  if (days < 0) return 'Expired';
  if (days === 0) return 'Ends today';
  if (days === 1) return 'Ends tomorrow';
  return `${days} days left`;
}

const BN_CALENDAR_BLOCK_MONTHS = [
  'জানু',
  'ফেব',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্ট',
  'অক্টো',
  'নভে',
  'ডিসে',
];

export function getDeadlineBlockParts(
  isoDate: string | null | undefined,
  language: Language,
): { day: string; month: string } | null {
  if (!isoDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return null;
  const monthIdx = Number(match[2]) - 1;
  const dayNum = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11 || !Number.isFinite(dayNum)) return null;

  return {
    day: localizeDigits(dayNum, language),
    month: language === 'bn' ? BN_CALENDAR_BLOCK_MONTHS[monthIdx] : EN_MONTHS_SHORT[monthIdx],
  };
}

/** Converts Bengali numerals (০-৯) to ASCII digits (0-9). */
export function normalizeDigitsToAscii(value: string): string {
  return value.replace(/[০-৯]/g, (ch) => {
    const idx = BENGALI_DIGITS.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
}

/** Parses numeric vacancy count from a circular vacancy string (supports Bengali & ASCII numerals). */
export function extractVacancyNumber(vacancyText: string | null | undefined): number {
  if (!vacancyText) return 0;
  const trimmed = vacancyText.trim();
  if (!trimmed || trimmed === 'উল্লেখ নেই' || trimmed === '—') return 0;

  const ascii = normalizeDigitsToAscii(trimmed).replace(/(\d),(?=\d{3})/g, '$1');
  const tagged = /(\d+)\s*(?:জন|টি|পদে|পদ|posts?|vacanc)/i.exec(ascii);
  const match = tagged ?? /(\d+)/.exec(ascii);
  if (!match) return 0;

  const count = Number.parseInt(match[1], 10);
  if (!Number.isFinite(count) || count <= 0 || count > 500_000) return 0;
  return count;
}

/** Returns original field value if meaningful, otherwise the required fallback notice string. */
export function formatNoticeValue(
  value: string | null | undefined,
  language: Language = 'bn',
): string {
  const trimmed = (value ?? '').trim();
  if (
    !trimmed ||
    trimmed === 'উল্লেখ নেই' ||
    trimmed === '—' ||
    trimmed === '-' ||
    trimmed.toLowerCase() === 'n/a' ||
    trimmed.toLowerCase() === 'not mentioned' ||
    trimmed.toLowerCase() === 'null'
  ) {
    return language === 'bn' ? 'মূল বিজ্ঞপ্তিতে দেখুন' : 'See official notice';
  }
  return trimmed;
}

const BN_WEEKDAYS = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
];

const EN_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const BN_SOLAR_MONTHS = [
  'বৈশাখ',
  'জ্যৈষ্ঠ',
  'আষাঢ়',
  'শ্রাবণ',
  'ভাদ্র',
  'আশ্বিন',
  'কার্তিক',
  'অগ্রহায়ণ',
  'পৌষ',
  'মাঘ',
  'ফাল্গুন',
  'চৈত্র',
];

const EN_SOLAR_MONTHS = [
  'Boishakh',
  'Joishtho',
  'Asharh',
  'Srabon',
  'Bhadro',
  'Ashwin',
  'Kartik',
  'Agrohayon',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
];

/** Formats an ISO date (YYYY-MM-DD) as "বৃহস্পতিবার, ৩১ ডিসেম্বর ২০২৬" or "Thursday, 31 Dec 2026". */
export function formatWeekdayDateBD(isoDate: string | undefined, language: Language): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return formatReadableDateBD(isoDate, language, true);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(year, month - 1, day);
  const weekday = language === 'bn' ? BN_WEEKDAYS[d.getDay()] : EN_WEEKDAYS[d.getDay()];
  const datePart = formatReadableDateBD(isoDate, language, language === 'bn');
  return `${weekday}, ${datePart}`;
}

/**
 * Computes the official Bangladesh Bangla Academy Revised Calendar date (বঙ্গাব্দ)
 * for a given Gregorian ISO date (YYYY-MM-DD).
 */
export function formatBanglaCalendarDate(isoDate: string | undefined, language: Language): string {
  if (!isoDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return '';
  const gy = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const afterPohelaBoishakh = month > 4 || (month === 4 && day >= 14);
  const banglaYear = afterPohelaBoishakh ? gy - 593 : gy - 594;
  const startGregYear = afterPohelaBoishakh ? gy : gy - 1;
  const falgunGregYear = startGregYear + 1;
  const isLeap =
    (falgunGregYear % 4 === 0 && falgunGregYear % 100 !== 0) || falgunGregYear % 400 === 0;

  const monthLengths = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, isLeap ? 30 : 29, 30];
  let daysElapsed = Math.round(
    (Date.UTC(gy, month - 1, day) - Date.UTC(startGregYear, 3, 14)) / 86_400_000,
  );
  if (daysElapsed < 0) daysElapsed = 0;

  let bMonthIdx = 0;
  for (let i = 0; i < monthLengths.length; i++) {
    if (daysElapsed < monthLengths[i]) {
      bMonthIdx = i;
      break;
    }
    daysElapsed -= monthLengths[i];
  }
  const bDay = daysElapsed + 1;

  if (language === 'bn') {
    return `${localizeDigits(bDay, 'bn')} ${BN_SOLAR_MONTHS[bMonthIdx]} ${localizeDigits(banglaYear, 'bn')}`;
  }
  return `${bDay} ${EN_SOLAR_MONTHS[bMonthIdx]} ${banglaYear}`;
}

/** Formats an ISO timestamp into relative time like "২ ঘণ্টা আগে" or "2h ago". */
export function formatRelativeTimeBD(isoDateTime: string | undefined, language: Language): string {
  if (!isoDateTime) return '';
  const ts = new Date(isoDateTime).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));

  if (diffSec < 60) {
    return language === 'bn' ? 'এইমাত্র' : 'Just now';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return language === 'bn' ? `${localizeDigits(diffMin, 'bn')} মিনিট আগে` : `${diffMin}m ago`;
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return language === 'bn' ? `${localizeDigits(diffHr, 'bn')} ঘণ্টা আগে` : `${diffHr}h ago`;
  }
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) {
    return language === 'bn' ? 'গতকাল' : 'Yesterday';
  }
  if (diffDay < 7) {
    return language === 'bn' ? `${localizeDigits(diffDay, 'bn')} দিন আগে` : `${diffDay}d ago`;
  }
  return formatReadableDateBD(isoDateTime.slice(0, 10), language);
}

