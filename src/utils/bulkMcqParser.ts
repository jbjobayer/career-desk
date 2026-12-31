import type { BankQuestion, DraftMCQ, QuestionDifficulty } from '../types/career';

const LETTER_TO_INDEX: Record<string, number> = {
  a: 0,
  b: 1,
  c: 2,
  d: 3,
  'ক': 0,
  'খ': 1,
  'গ': 2,
  'ঘ': 3,
  '1': 0,
  '2': 1,
  '3': 2,
  '4': 3,
  '১': 0,
  '২': 1,
  '৩': 2,
  '৪': 3,
};

/**
 * Normalizes Bengali and English question text for reliable duplicate detection.
 */
export function normalizeQuestionText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[।,.;:!?'"“”‘’()[\]{}\-–—_/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeTempId(idx: number): string {
  return `draft-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`;
}

function parseAnswerToken(raw: string): number {
  const cleaned = raw
    .trim()
    .replace(/^[([{"'\s]+/, '')
    .replace(/[)\]}.,:;'"\s]+$/, '');

  const first = cleaned.charAt(0).toLowerCase();
  if (first in LETTER_TO_INDEX) return LETTER_TO_INDEX[first];

  // Match patterns like "Option B" or "উত্তর খ"
  const m = cleaned.match(/\b([a-dকখগঘ1-4১-৪])\b/i);
  if (m) {
    const ch = m[1].toLowerCase();
    if (ch in LETTER_TO_INDEX) return LETTER_TO_INDEX[ch];
  }
  return -1;
}

/**
 * Splits a raw pasted text block into candidate MCQ blocks.
 */
function splitIntoBlocks(rawText: string): string[] {
  const text = rawText.replace(/\r\n/g, '\n').trim();
  if (!text) return [];

  // First try splitting on explicit question markers at line starts
  const markerRegex = /^(?:(?:প্রশ্ন|question|q)\s*(?:\d+|[০-৯]+)?\s*[:.)\-–]|(?:\d+|[০-৯]+)\s*[.)]\s+)/gim;
  const matches = Array.from(text.matchAll(markerRegex));

  if (matches.length >= 2) {
    const blocks: string[] = [];
    for (let i = 0; i < matches.length; i += 1) {
      const start = matches[i].index ?? 0;
      const end = i + 1 < matches.length ? (matches[i + 1].index ?? text.length) : text.length;
      const slice = text.slice(start, end).trim();
      if (slice) blocks.push(slice);
    }
    return blocks;
  }

  // Fallback: split by blank lines
  return text
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);
}

/**
 * Extracts inline options such as "A. Foo B. Bar C. Baz D. Qux" on a single line.
 */
function extractInlineOptions(line: string): Partial<Record<number, string>> {
  const found: Partial<Record<number, string>> = {};
  const regex = /(?:^|\s)([A-Da-dকখগঘ])[.)\-:]\s*([^\n]+?)(?=(?:\s+[A-Da-dকখগঘ][.)\-:]\s)|$)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(line)) !== null) {
    const idx = LETTER_TO_INDEX[match[1].toLowerCase()];
    if (typeof idx === 'number') {
      found[idx] = match[2].trim();
    }
  }
  return found;
}

export interface BulkParseResult {
  drafts: DraftMCQ[];
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
}

export function parseBulkMcqText(
  rawText: string,
  options: {
    subjectId: string;
    topicId: string | null;
    difficulty: QuestionDifficulty;
    source: string;
    examName: string;
    existingQuestions: BankQuestion[];
  },
): BulkParseResult {
  const existingSet = new Set(
    options.existingQuestions.map((q) => normalizeQuestionText(q.questionText)),
  );
  const seenInBatch = new Set<string>();

  const blocks = splitIntoBlocks(rawText);
  const drafts: DraftMCQ[] = [];

  blocks.forEach((block, blockIndex) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const questionLines: string[] = [];
    const parsedOptions: [string, string, string, string] = ['', '', '', ''];
    let correctIndex = -1;
    let explanation = '';
    let readingExplanation = false;
    let foundAnyOption = false;

    for (const line of lines) {
      // Explanation line
      const expMatch = line.match(/^(?:ব্যাখ্যা|explanation|note|বিস্তারিত)\s*[:.\-–]\s*(.*)$/i);
      if (expMatch) {
        explanation = expMatch[1].trim();
        readingExplanation = true;
        continue;
      }

      // Answer line
      const ansMatch = line.match(/^(?:উত্তর|সঠিক উত্তর|ans(?:wer)?)\s*[:.\-–]\s*(.+)$/i);
      if (ansMatch) {
        correctIndex = parseAnswerToken(ansMatch[1]);
        readingExplanation = false;
        continue;
      }

      if (readingExplanation) {
        explanation = `${explanation} ${line}`.trim();
        continue;
      }

      // Check inline multiple options on one line (e.g., "A. X B. Y C. Z D. W")
      const inlineMatches = extractInlineOptions(line);
      const inlineCount = Object.keys(inlineMatches).length;
      if (inlineCount >= 2) {
        for (const [k, v] of Object.entries(inlineMatches)) {
          const idx = Number(k);
          if (idx >= 0 && idx <= 3 && v) {
            parsedOptions[idx] = v;
            foundAnyOption = true;
          }
        }
        continue;
      }

      // Single option per line (e.g., "A. Option" or "ক) Option")
      const optMatch = line.match(/^(?:[\[(])?([A-Da-dকখগঘ])[)\].\-:]\s*(.+)$/);
      if (optMatch) {
        const idx = LETTER_TO_INDEX[optMatch[1].toLowerCase()];
        if (typeof idx === 'number') {
          parsedOptions[idx] = optMatch[2].trim();
          foundAnyOption = true;
          continue;
        }
      }

      if (!foundAnyOption) {
        const stripped = line.replace(
          /^(?:(?:প্রশ্ন|question|q)\s*(?:\d+|[০-৯]+)?\s*[:.)\-–]|(?:\d+|[০-৯]+)\s*[.)]\s*)/i,
          '',
        );
        questionLines.push(stripped.trim());
      }
    }

    const questionText = questionLines.join(' ').trim();
    const errors: string[] = [];

    if (!questionText) {
      errors.push('প্রশ্নের লেখা পাওয়া যায়নি');
    }
    const missingOpts = parsedOptions
      .map((val, idx) => (!val.trim() ? String.fromCharCode(65 + idx) : null))
      .filter(Boolean);
    if (missingOpts.length > 0) {
      errors.push(`অপশন অনুপস্থিত: ${missingOpts.join(', ')}`);
    }
    if (correctIndex < 0 || correctIndex > 3) {
      errors.push('সঠিক উত্তর (A/B/C/D বা ক/খ/গ/ঘ) শনাক্ত হয়নি');
    }

    // If correct answer was written as exact option text, try matching it
    if (correctIndex === -1 && questionText) {
      const ansLine = lines.find((l) => /^(?:উত্তর|সঠিক উত্তর|ans(?:wer)?)\s*[:.\-–]/i.test(l));
      if (ansLine) {
        const rawAns = ansLine.replace(/^(?:উত্তর|সঠিক উত্তর|ans(?:wer)?)\s*[:.\-–]\s*/i, '').trim();
        const exactIdx = parsedOptions.findIndex(
          (opt) => opt && normalizeQuestionText(opt) === normalizeQuestionText(rawAns),
        );
        if (exactIdx >= 0) {
          correctIndex = exactIdx;
          const errPos = errors.findIndex((e) => e.startsWith('সঠিক উত্তর'));
          if (errPos >= 0) errors.splice(errPos, 1);
        }
      }
    }

    const norm = normalizeQuestionText(questionText);
    let isDuplicate = false;
    let duplicateReason: string | undefined;

    if (norm) {
      if (existingSet.has(norm)) {
        isDuplicate = true;
        duplicateReason = 'প্রশ্নব্যাংকে আগে থেকেই আছে';
      } else if (seenInBatch.has(norm)) {
        isDuplicate = true;
        duplicateReason = 'এই ব্যাচের মধ্যেই ডুপ্লিকেট';
      } else {
        seenInBatch.add(norm);
      }
    }

    drafts.push({
      tempId: makeTempId(blockIndex),
      questionText,
      options: parsedOptions,
      correctIndex: correctIndex >= 0 && correctIndex <= 3 ? correctIndex : 0,
      explanation,
      difficulty: options.difficulty,
      source: options.source,
      examName: options.examName,
      sourceType: 'bulk_import',
      sourcePage: '',
      subjectId: options.subjectId,
      topicId: options.topicId,
      errors,
      isDuplicate,
      duplicateReason,
    });
  });

  const validCount = drafts.filter((d) => (!d.errors || d.errors.length === 0) && !d.isDuplicate).length;
  const invalidCount = drafts.filter((d) => d.errors && d.errors.length > 0).length;
  const duplicateCount = drafts.filter((d) => d.isDuplicate).length;

  return { drafts, validCount, invalidCount, duplicateCount };
}

export function validateDraftMcq(
  draft: DraftMCQ,
  existingQuestions: BankQuestion[],
  allDrafts: DraftMCQ[],
): DraftMCQ {
  const errors: string[] = [];
  if (!draft.questionText.trim()) errors.push('প্রশ্নের লেখা লিখুন');
  const missingOpts = draft.options
    .map((v, i) => (!v.trim() ? String.fromCharCode(65 + i) : null))
    .filter(Boolean);
  if (missingOpts.length > 0) errors.push(`অপশন পূরণ করুন: ${missingOpts.join(', ')}`);
  if (draft.correctIndex < 0 || draft.correctIndex > 3) errors.push('সঠিক উত্তর নির্বাচন করুন');
  if (!draft.subjectId) errors.push('বিষয় নির্বাচন করুন');

  const norm = normalizeQuestionText(draft.questionText);
  let isDuplicate = false;
  let duplicateReason: string | undefined;
  if (norm) {
    if (existingQuestions.some((q) => normalizeQuestionText(q.questionText) === norm)) {
      isDuplicate = true;
      duplicateReason = 'প্রশ্নব্যাংকে আগে থেকেই আছে';
    } else if (
      allDrafts.some(
        (other) => other.tempId !== draft.tempId && normalizeQuestionText(other.questionText) === norm,
      )
    ) {
      isDuplicate = true;
      duplicateReason = 'এই ব্যাচের মধ্যেই ডুপ্লিকেট';
    }
  }

  return { ...draft, errors, isDuplicate, duplicateReason };
}
