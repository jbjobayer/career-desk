// Deterministic Bangla Unicode normalizer, Bijoy (SutonnyMJ) <-> Unicode converter,
// Romanized phonetic transliterator, and lightweight local spell/grammar checkers.

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const EN_DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function normalizeBanglaUnicode(
  input: string,
  options?: { digitMode?: 'keep' | 'to-bn' | 'to-en' },
): string {
  let text = input
    // Combine decomposed nukta forms
    .replace(/\u09AF\u09BC/g, 'য়')
    .replace(/\u09A1\u09BC/g, 'ড়')
    .replace(/\u09A2\u09BC/g, 'ঢ়')
    // Normalize two-part Bengali vowel signs
    .replace(/\u09C7\u09BE/g, 'ো')
    .replace(/\u09C7\u09D7/g, 'ৌ')
    // Normalize duplicate hasanta or stray zwj/zwnj spacing
    .replace(/্{2,}/g, '্')
    .replace(/\u200C+/g, '\u200C')
    .replace(/\u200D+/g, '\u200D')
    .normalize('NFC');

  if (options?.digitMode === 'to-bn') {
    EN_DIGITS.forEach((d, idx) => {
      text = text.split(d).join(BN_DIGITS[idx]);
    });
  } else if (options?.digitMode === 'to-en') {
    BN_DIGITS.forEach((d, idx) => {
      text = text.split(d).join(EN_DIGITS[idx]);
    });
  }
  return text;
}

const BIJOY_TO_UNICODE_MAP: Record<string, string> = {
  'Av': 'আ',
  'A': 'অ',
  'B': 'ই',
  'C': 'ঈ',
  'D': 'উ',
  'E': 'ঊ',
  'F': 'ঋ',
  'G': 'এ',
  'H': 'ঐ',
  'I': 'ও',
  'J': 'ঔ',
  'K': 'ক',
  'L': 'খ',
  'M': 'গ',
  'N': 'ঘ',
  'O': 'ঙ',
  'P': 'চ',
  'Q': 'ছ',
  'R': 'জ',
  'S': 'ঝ',
  'T': 'ঞ',
  'U': 'ট',
  'V': 'ঠ',
  'W': 'ড',
  'X': 'ঢ',
  'Y': 'ণ',
  'Z': 'ত',
  '_': 'থ',
  '`': 'দ',
  'a': 'ধ',
  'b': 'ন',
  'c': 'প',
  'd': 'ফ',
  'e': 'ব',
  'f': 'ভ',
  'g': 'ম',
  'h': 'য',
  'i': 'র',
  'j': 'ল',
  'k': 'শ',
  'l': 'ষ',
  'm': 'স',
  'n': 'হ',
  'o': 'ড়',
  'p': 'ঢ়',
  'q': 'য়',
  'r': 'ৎ',
  's': 'ং',
  't': 'ঃ',
  'u': 'ঁ',
  'v': 'া',
  'w': 'ি',
  'x': 'ী',
  'y': 'ু',
  '~': 'ু',
  'z': 'ূ',
  '„': 'ৃ',
  '‡': 'ে',
  '†': 'ে',
  '‰': 'ৈ',
  'Š': 'ৌ',
  'Ô': '‘',
  'Õ': '’',
  'Ò': '“',
  'Ó': '”',
  '|': '।',
  '&': '্',
  'ª': '্র',
  '«': '্র',
  '¨': '্য',
  '©': 'র্',
  'ÿ': 'ক্ষ',
  'Á': 'জ্ঞ',
  '³': 'ক্ত',
  'š—': 'ন্ত',
  '›`': 'ন্দ',
  '½': 'ঙ্গ',
  '¼': 'ঙ্ক',
  'ó': 'ষ্ট',
  '¯’': 'স্থ',
  '¯^': 'স্ব',
  '¤§': 'ম্ম',
  '¤ú': 'ম্প',
  '¤¢': 'ম্ভ',
  '¤£': 'ম্ভ্র',
  'È': 'ন্ট',
  'Û': 'ন্ড',
  '”Q': 'চ্ছ',
  '”P': 'চ্চ',
  '¾': 'জ্জ',
  'À': 'ঞ্জ',
  'Ë': 'ত্ত',
  'Ë¡': 'ত্ত্ব',
  'Ï': 'দ্দ',
  '×': 'দ্ধ',
  'Ø': 'দ্ব',
  '™¢': 'দ্ভ',
  'š’': 'ন্থ',
  'Ü': 'ন্ধ',
  'bœ': 'ন্ন',
  'cÖ': 'প্র',
  'eª': 'ব্র',
  'MÖ': 'গ্র',
  'K¬': 'ক্ল',
  'Î': 'ত্র',
  'kª': 'শ্র',
  '¯‹': 'স্ক',
  '¯—': 'স্ত',
  '¯Í': 'স্ত',
  '®‹': 'ষ্ক',
  '®ú': 'ষ্প',
  '¯ú': 'স্প',
  'nè': 'হ্ম',
  '0': '০',
  '1': '১',
  '2': '২',
  '3': '৩',
  '4': '৪',
  '5': '৫',
  '6': '৬',
  '7': '৭',
  '8': '৮',
  '9': '৯',
};

const BIJOY_KEYS_SORTED = Object.keys(BIJOY_TO_UNICODE_MAP).sort((a, b) => b.length - a.length);

const PRE_VOWELS_UNI = new Set(['ি', 'ে', 'ৈ']);
const POST_ONLY_CAR_MARK = new Set(['া', 'ী', 'ু', 'ূ', 'ৃ', 'ো', 'ৌ']);
const BN_CONSONANT_RE = /^[\u0995-\u09B9\u09DC\u09DD\u09DF]/;

function isConsonantChar(ch: string): boolean {
  return BN_CONSONANT_RE.test(ch);
}

/**
 * Converts Bijoy ANSI (SutonnyMJ) encoded text to standard Unicode Bengali.
 */
export function convertBijoyToUnicode(input: string): string {
  if (!input) return '';
  let out = '';
  let i = 0;

  // Step 1: Token replacement (longest-match first)
  while (i < input.length) {
    let matched = false;
    for (const key of BIJOY_KEYS_SORTED) {
      if (input.startsWith(key, i)) {
        out += BIJOY_TO_UNICODE_MAP[key];
        i += key.length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      out += input[i];
      i += 1;
    }
  }

  // Step 2: Reorder pre-vowels (ি, ে, ৈ) placed before base consonants, and reph (র্)
  const chars = Array.from(out);
  const reordered: string[] = [];
  let idx = 0;

  while (idx < chars.length) {
    const ch = chars[idx];
    if (PRE_VOWELS_UNI.has(ch) && idx + 1 < chars.length && isConsonantChar(chars[idx + 1])) {
      // Collect full consonant cluster (C + (্ + C)* + (্র/্য)?)
      let end = idx + 1;
      while (end + 1 < chars.length && chars[end + 1] === '্') {
        end += 2;
        if (end >= chars.length) {
          end = chars.length - 1;
          break;
        }
      }
      for (let k = idx + 1; k <= end; k += 1) {
        reordered.push(chars[k]);
      }
      // Handle ে + C + া -> C + ো, ে + C + ৗ -> C + ৌ
      if (ch === 'ে' && end + 1 < chars.length && chars[end + 1] === 'া') {
        reordered.push('ো');
        idx = end + 2;
      } else {
        reordered.push(ch);
        idx = end + 1;
      }
      continue;
    }
    reordered.push(ch);
    idx += 1;
  }

  // Step 3: Post-clean র্ (reph) when typed after base cluster in Bijoy ('©')
  let result = reordered.join('');
  result = result.replace(/([\u0995-\u09B9\u09DC-\u09DF](?:্[\u0995-\u09B9\u09DC-\u09DF])*)([া-ৌ]?)(র্)/g, 'র্$1$2');
  return normalizeBanglaUnicode(result);
}

const UNICODE_TO_BIJOY_CONSONANTS: Record<string, string> = {
  'অ': 'A',
  'আ': 'Av',
  'ই': 'B',
  'ঈ': 'C',
  'উ': 'D',
  'ঊ': 'E',
  'ঋ': 'F',
  'এ': 'G',
  'ঐ': 'H',
  'ও': 'I',
  'ঔ': 'J',
  'ক': 'K',
  'খ': 'L',
  'গ': 'M',
  'ঘ': 'N',
  'ঙ': 'O',
  'চ': 'P',
  'ছ': 'Q',
  'জ': 'R',
  'ঝ': 'S',
  'ঞ': 'T',
  'ট': 'U',
  'ঠ': 'V',
  'ড': 'W',
  'ঢ': 'X',
  'ণ': 'Y',
  'ত': 'Z',
  'থ': '_',
  'দ': '`',
  'ধ': 'a',
  'ন': 'b',
  'প': 'c',
  'ফ': 'd',
  'ব': 'e',
  'ভ': 'f',
  'ম': 'g',
  'য': 'h',
  'র': 'i',
  'ল': 'j',
  'শ': 'k',
  'ষ': 'l',
  'স': 'm',
  'হ': 'n',
  'ড়': 'o',
  'ঢ়': 'p',
  'য়': 'q',
  'ৎ': 'r',
  'ং': 's',
  'ঃ': 't',
  'ঁ': 'u',
  '।': '|',
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
  'ক্ষ': 'ÿ',
  'জ্ঞ': 'Á',
  'ক্ত': '³',
  'ন্ত': 'š—',
  'ন্দ': '›`',
  'ঙ্গ': '½',
  'ঙ্ক': '¼',
  'ষ্ট': 'ó',
  'স্থ': '¯’',
  'স্ব': '¯^',
  'ত্ত': 'Ë',
  'দ্দ': 'Ï',
  'দ্ধ': '×',
  'দ্ব': 'Ø',
  'ন্ন': 'bœ',
  'প্র': 'cÖ',
  'ত্র': 'Î',
  'শ্র': 'kª',
  'স্ক': '¯‹',
  'স্ত': '¯—',
};

const UNI_VOWEL_TO_BIJOY: Record<string, string> = {
  'া': 'v',
  'ি': 'w',
  'ী': 'x',
  'ু': 'y',
  'ূ': 'z',
  'ৃ': '„',
  'ে': '‡',
  'ৈ': '‰',
  'ৌ': 'Š',
};

/**
 * Converts standard Unicode Bengali text to Bijoy ANSI (SutonnyMJ).
 */
export function convertUnicodeToBijoy(input: string): string {
  if (!input) return '';
  const text = normalizeBanglaUnicode(input);
  const chars = Array.from(text);
  let out = '';
  let i = 0;

  while (i < chars.length) {
    // Check two-consonant ligature first (C + ্ + C)
    if (
      i + 2 < chars.length &&
      chars[i + 1] === '্' &&
      UNICODE_TO_BIJOY_CONSONANTS[chars[i] + '্' + chars[i + 2]]
    ) {
      const lig = UNICODE_TO_BIJOY_CONSONANTS[chars[i] + '্' + chars[i + 2]];
      const nextIdx = i + 3;
      const vowel = nextIdx < chars.length ? chars[nextIdx] : '';
      if (vowel === 'ি' || vowel === 'ে' || vowel === 'ৈ') {
        out += UNI_VOWEL_TO_BIJOY[vowel] + lig;
        i = nextIdx + 1;
        continue;
      }
      if (vowel === 'ো') {
        out += '‡' + lig + 'v';
        i = nextIdx + 1;
        continue;
      }
      out += lig;
      i = nextIdx;
      continue;
    }

    // Reph (র্ + consonant)
    if (
      chars[i] === 'র' &&
      i + 2 < chars.length &&
      chars[i + 1] === '্' &&
      isConsonantChar(chars[i + 2])
    ) {
      const base = UNICODE_TO_BIJOY_CONSONANTS[chars[i + 2]] ?? chars[i + 2];
      const nextIdx = i + 3;
      const vowel = nextIdx < chars.length ? chars[nextIdx] : '';
      if (vowel === 'ি' || vowel === 'ে' || vowel === 'ৈ') {
        out += UNI_VOWEL_TO_BIJOY[vowel] + base + '©';
        i = nextIdx + 1;
        continue;
      }
      if (vowel === 'ো') {
        out += '‡' + base + '©v';
        i = nextIdx + 1;
        continue;
      }
      if (POST_ONLY_CAR_MARK.has(vowel) && UNI_VOWEL_TO_BIJOY[vowel]) {
        out += base + UNI_VOWEL_TO_BIJOY[vowel] + '©';
        i = nextIdx + 1;
        continue;
      }
      out += base + '©';
      i = nextIdx;
      continue;
    }

    const ch = chars[i];
    if (isConsonantChar(ch)) {
      // Collect cluster
      let clusterEnd = i;
      let clusterBijoy = UNICODE_TO_BIJOY_CONSONANTS[ch] ?? ch;
      while (clusterEnd + 2 < chars.length && chars[clusterEnd + 1] === '্') {
        const nextC = chars[clusterEnd + 2];
        if (nextC === 'র') {
          clusterBijoy += 'ª';
        } else if (nextC === 'য') {
          clusterBijoy += '¨';
        } else {
          clusterBijoy += '&' + (UNICODE_TO_BIJOY_CONSONANTS[nextC] ?? nextC);
        }
        clusterEnd += 2;
      }
      const nextIdx = clusterEnd + 1;
      const vowel = nextIdx < chars.length ? chars[nextIdx] : '';
      if (vowel === 'ি' || vowel === 'ে' || vowel === 'ৈ') {
        out += UNI_VOWEL_TO_BIJOY[vowel] + clusterBijoy;
        i = nextIdx + 1;
        continue;
      }
      if (vowel === 'ো') {
        out += '‡' + clusterBijoy + 'v';
        i = nextIdx + 1;
        continue;
      }
      out += clusterBijoy;
      i = nextIdx;
      continue;
    }

    if (UNI_VOWEL_TO_BIJOY[ch]) {
      out += UNI_VOWEL_TO_BIJOY[ch];
      i += 1;
      continue;
    }
    if (ch === 'ো') {
      out += '‡v';
      i += 1;
      continue;
    }
    if (ch === '্') {
      out += '&';
      i += 1;
      continue;
    }

    out += UNICODE_TO_BIJOY_CONSONANTS[ch] ?? ch;
    i += 1;
  }

  return out;
}

const ROMAN_MAP: Record<string, string> = {
  'অ': 'o', 'আ': 'a', 'ই': 'i', 'ঈ': 'ee', 'উ': 'u', 'ঊ': 'oo', 'ঋ': 'ri',
  'এ': 'e', 'ঐ': 'oi', 'ও': 'o', 'ঔ': 'ou',
  'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh', 'ঙ': 'ng',
  'চ': 'ch', 'ছ': 'chh', 'জ': 'j', 'ঝ': 'jh', 'ঞ': 'n',
  'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh', 'ণ': 'n',
  'ত': 't', 'থ': 'th', 'দ': 'd', 'ধ': 'dh', 'ন': 'n',
  'প': 'p', 'ফ': 'ph', 'ব': 'b', 'ভ': 'bh', 'ম': 'm',
  'য': 'j', 'র': 'r', 'ল': 'l', 'শ': 'sh', 'ষ': 'sh', 'স': 's', 'হ': 'h',
  'ড়': 'r', 'ঢ়': 'rh', 'য়': 'y', 'ৎ': 't', 'ং': 'ng', 'ঃ': 'h', 'ঁ': 'n',
  'া': 'a', 'ি': 'i', 'ী': 'ee', 'ু': 'u', 'ূ': 'oo', 'ৃ': 'ri', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou',
  '্': '', '।': '.', '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
};

export function transliterateBanglaToRoman(input: string): string {
  return Array.from(normalizeBanglaUnicode(input))
    .map((ch) => (ch in ROMAN_MAP ? ROMAN_MAP[ch] : ch))
    .join('');
}

export interface LocalProofreadIssue {
  original: string;
  suggestion: string;
  reason: string;
}

const COMMON_BN_CORRECTIONS: Array<[RegExp, string, string]> = [
  [/পোষ্ট/g, 'পোস্ট', 'তৎসম/বিদেশি শব্দে "স্ট" ব্যবহৃত হয়'],
  [/মাষ্টার/g, 'মাস্টার', 'বিদেশি শব্দে "স্ট" ব্যবহৃত হয়'],
  [/ষ্টেশন/g, 'স্টেশন', 'বিদেশি শব্দে "স্ট" ব্যবহৃত হয়'],
  [/ষ্ট্যান্ড/g, 'স্ট্যান্ড', 'বিদেশি শব্দে "স্ট" ব্যবহৃত হয়'],
  [/ইন্সটিটিউট/g, 'ইনস্টিটিউট', 'প্রমিত বানান "ইনস্টিটিউট"'],
  [/রেজিষ্ট্রেশন/g, 'রেজিস্ট্রেশন', 'বিদেশি শব্দে "স্ট" ব্যবহৃত হয়'],
  [/সরকারী/g, 'সরকারি', 'বাংলা একাডেমি প্রমিত বানানে "সরকারি" (হ্রস্ব-ই কার)'],
  [/বেসরকারী/g, 'বেসরকারি', 'প্রমিত বানান "বেসরকারি"'],
  [/জরুরী/g, 'জরুরি', 'প্রমিত বানান "জরুরি"'],
  [/দরকারী/g, 'দরকারি', 'প্রমিত বানান "দরকারি"'],
  [/চাকরি\b/g, 'চাকরি', ''],
  [/চাকুরী/g, 'চাকরি', 'প্রমিত বানান "চাকরি"'],
  [/জানুয়ারী/g, 'জানুয়ারি', 'মাসের নামে ই-কার (হ্রস্ব-ই) ব্যবহৃত হয়'],
  [/ফেব্রুয়ারী/g, 'ফেব্রুয়ারি', 'মাসের নামে ই-কার ব্যবহৃত হয়'],
  [/ভূল/g, 'ভুল', 'সঠিক বানান "ভুল"'],
  [/সঠিক নয় কি\?/g, 'সঠিক নয় কী?', 'প্রশ্নের উত্তরে হ্যাঁ/না হলে "কি", নতুবা "কী"'],
  [/শ্রেণী/g, 'শ্রেণি', 'বাংলা একাডেমি প্রমিত বানান "শ্রেণি"'],
  [/বৈশিষ্ট/g, 'বৈশিষ্ট্য', 'সঠিক বানান "বৈশিষ্ট্য"'],
  [/অধ্যায়ন/g, 'অধ্যয়ন', 'সঠিক বানান "অধ্যয়ন"'],
  [/স্বাক্ষরতা/g, 'সাক্ষরতা', 'অক্ষরজ্ঞান অর্থে সঠিক বানান "সাক্ষরতা"'],
];

export function runLocalBanglaSpellCheck(text: string): {
  correctedText: string;
  issues: LocalProofreadIssue[];
} {
  let corrected = normalizeBanglaUnicode(text);
  const issues: LocalProofreadIssue[] = [];

  for (const [pattern, replacement, reason] of COMMON_BN_CORRECTIONS) {
    if (!reason) continue;
    const matches = corrected.match(pattern);
    if (matches && matches.length > 0) {
      issues.push({
        original: matches[0],
        suggestion: replacement,
        reason,
      });
      corrected = corrected.replace(pattern, replacement);
    }
  }
  return { correctedText: corrected, issues };
}

const COMMON_EN_CORRECTIONS: Array<[RegExp, string, string]> = [
  [/\bteh\b/gi, 'the', 'Common typo for "the"'],
  [/\brecieve\b/gi, 'receive', 'Correct spelling: "i" before "e" except after "c"'],
  [/\bseperate\b/gi, 'separate', 'Correct spelling is "separate"'],
  [/\bdefinately\b/gi, 'definitely', 'Correct spelling is "definitely"'],
  [/\boccured\b/gi, 'occurred', 'Double "r" in "occurred"'],
  [/\bgoverment\b/gi, 'government', 'Include "n" in "government"'],
  [/\benviroment\b/gi, 'environment', 'Include "n" before "m" in "environment"'],
  [/\bexperiance\b/gi, 'experience', 'Ends in "-ence"'],
  [/\bapplicaton\b/gi, 'application', 'Spelling typo'],
  [/\bi\b/g, 'I', 'Pronoun "I" should always be capitalized'],
  [/\s+,/g, ',', 'Remove space before comma'],
  [/\s+\./g, '.', 'Remove space before period'],
];

export function runLocalEnglishGrammarCheck(text: string): {
  correctedText: string;
  issues: LocalProofreadIssue[];
} {
  let corrected = text.replace(/ {2,}/g, ' ');
  const issues: LocalProofreadIssue[] = [];

  for (const [pattern, replacement, reason] of COMMON_EN_CORRECTIONS) {
    const matches = corrected.match(pattern);
    if (matches && matches.length > 0) {
      issues.push({
        original: matches[0],
        suggestion: replacement,
        reason,
      });
      corrected = corrected.replace(pattern, replacement);
    }
  }
  return { correctedText: corrected, issues };
}
