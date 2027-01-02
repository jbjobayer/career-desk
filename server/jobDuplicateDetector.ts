import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExtractedCircularData } from './jobCollectorTypes';

export function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function normalizeCompareText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenJaccardSimilarity(a: string, b: string): number {
  const ta = new Set(normalizeCompareText(a).split(' ').filter((w) => w.length > 1));
  const tb = new Set(normalizeCompareText(b).split(' ').filter((w) => w.length > 1));
  if (ta.size === 0 || tb.size === 0) return 0;
  let intersection = 0;
  for (const w of ta) {
    if (tb.has(w)) intersection += 1;
  }
  const union = ta.size + tb.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function buildDedupFingerprint(extracted: ExtractedCircularData): string {
  const org = normalizeCompareText(extracted.organization_name);
  const post = normalizeCompareText(extracted.post_title);
  const circ = normalizeCompareText(extracted.circular_number);
  const deadline = extracted.application_deadline ?? '';
  return sha256(`${org}|${post}|${circ}|${deadline}`);
}

export interface DuplicateMatchResult {
  kind: 'new' | 'exact_duplicate' | 'revision';
  existingCircular?: Record<string, unknown>;
  changeType?: 'revised_circular' | 'deadline_extended' | 'exam_date_updated';
  changeSummary?: string;
}

export async function detectDuplicateOrRevision(
  supabase: SupabaseClient,
  extracted: ExtractedCircularData,
  circularUrl: string,
  contentHash: string,
  options: { isSplitMultiNotice?: boolean } = {},
): Promise<DuplicateMatchResult> {
  const canonicalUrlHash = sha256(circularUrl);
  const fingerprint = buildDedupFingerprint(extracted);

  // 1. Check exact fingerprint first (strictest match: same org + post + circular no + deadline)
  const { data: fpMatch } = await supabase
    .from('job_circulars')
    .select('*')
    .eq('dedup_fingerprint', fingerprint)
    .is('duplicate_of_id', null)
    .neq('verification_status', 'rejected')
    .limit(1)
    .maybeSingle();

  if (fpMatch) {
    return evaluateRevisionVsDuplicate(
      fpMatch as Record<string, unknown>,
      extracted,
      contentHash,
    );
  }

  // 2. Check URL match ONLY when post title & deadline match (never merge distinct DU notices on one page)
  if (!options.isSplitMultiNotice) {
    const { data: urlMatches } = await supabase
      .from('job_circulars')
      .select('*')
      .eq('canonical_url_hash', canonicalUrlHash)
      .is('duplicate_of_id', null)
      .neq('verification_status', 'rejected')
      .limit(10);

    for (const row of (urlMatches ?? []) as Array<Record<string, unknown>>) {
      const postSim = tokenJaccardSimilarity(String(row.post_title ?? ''), extracted.post_title);
      const rowDeadline = String(row.application_deadline ?? '');
      const sameOrSingleDeadline =
        !extracted.application_deadline ||
        !rowDeadline ||
        extracted.application_deadline === rowDeadline ||
        extracted.is_revision;
      if (postSim >= 0.65 && sameOrSingleDeadline) {
        return evaluateRevisionVsDuplicate(row, extracted, contentHash);
      }
    }

    const { data: refMatches } = await supabase
      .from('job_circular_sources')
      .select('circular_id')
      .eq('reference_url', circularUrl)
      .limit(10);

    if (refMatches && refMatches.length > 0) {
      const ids = refMatches.map((r) => r.circular_id).filter(Boolean);
      if (ids.length > 0) {
        const { data: linkedRows } = await supabase
          .from('job_circulars')
          .select('*')
          .in('id', ids)
          .is('duplicate_of_id', null)
          .neq('verification_status', 'rejected');
        for (const row of (linkedRows ?? []) as Array<Record<string, unknown>>) {
          const postSim = tokenJaccardSimilarity(String(row.post_title ?? ''), extracted.post_title);
          const rowDeadline = String(row.application_deadline ?? '');
          const sameOrSingleDeadline =
            !extracted.application_deadline ||
            !rowDeadline ||
            extracted.application_deadline === rowDeadline ||
            extracted.is_revision;
          if (postSim >= 0.65 && sameOrSingleDeadline) {
            return evaluateRevisionVsDuplicate(row, extracted, contentHash);
          }
        }
      }
    }
  }

  // 3. Check recent circulars (last 150) across org + post + circular_number + dates
  const { data: recentRows } = await supabase
    .from('job_circulars')
    .select('*')
    .is('duplicate_of_id', null)
    .neq('verification_status', 'rejected')
    .order('created_at', { ascending: false })
    .limit(150);

  const normCircNo = normalizeCompareText(extracted.circular_number);

  for (const row of (recentRows ?? []) as Array<Record<string, unknown>>) {
    const rowOrg = String(row.organization_name ?? '');
    const rowPost = String(row.post_title ?? '');
    const rowCircNo = normalizeCompareText(String(row.circular_number ?? ''));
    const rowDeadline = String(row.application_deadline ?? '');
    const rowPublished = String(row.published_date ?? '');

    const orgSim = tokenJaccardSimilarity(rowOrg, extracted.organization_name);
    const postSim = tokenJaccardSimilarity(rowPost, extracted.post_title);

    // Explicitly different circular numbers without revision flag => distinct notices!
    if (normCircNo && rowCircNo && normCircNo !== rowCircNo && !extracted.is_revision) {
      continue;
    }

    // Same circular number AND matching post title from same org => duplicate or revision
    const postCompatible =
      postSim >= 0.65 ||
      extracted.post_title === 'উল্লেখ নেই' ||
      rowPost === 'উল্লেখ নেই';
    if (normCircNo && rowCircNo && normCircNo === rowCircNo && orgSim >= 0.55 && postCompatible) {
      return evaluateRevisionVsDuplicate(row, extracted, contentHash);
    }

    // High similarity on organization + post title + matching dates OR changed deadline/exam revision
    const rowExam = String(row.exam_date ?? '');
    const sameDeadline =
      Boolean(extracted.application_deadline) &&
      rowDeadline === extracted.application_deadline;
    const samePublished =
      Boolean(extracted.published_date) &&
      rowPublished === extracted.published_date;
    const deadlineDiffDays =
      extracted.application_deadline && rowDeadline
        ? Math.abs(
            Math.round(
              (Date.parse(`${extracted.application_deadline}T00:00:00Z`) -
                Date.parse(`${rowDeadline}T00:00:00Z`)) /
                86_400_000,
            ),
          )
        : Number.POSITIVE_INFINITY;
    const changedDeadlineClose =
      Boolean(extracted.application_deadline && rowDeadline) &&
      extracted.application_deadline !== rowDeadline &&
      deadlineDiffDays <= 120;
    const examAddedOrChanged = Boolean(extracted.exam_date && extracted.exam_date !== rowExam);

    if (
      orgSim >= 0.72 &&
      postSim >= 0.75 &&
      (sameDeadline ||
        (samePublished && (!extracted.application_deadline || !rowDeadline || sameDeadline)) ||
        extracted.is_revision ||
        (orgSim >= 0.85 && postSim >= 0.85 && (changedDeadlineClose || examAddedOrChanged)))
    ) {
      return evaluateRevisionVsDuplicate(row, extracted, contentHash);
    }
  }

  return { kind: 'new' };
}

function evaluateRevisionVsDuplicate(
  existing: Record<string, unknown>,
  extracted: ExtractedCircularData,
  contentHash: string,
): DuplicateMatchResult {
  const prevDeadline = typeof existing.application_deadline === 'string' ? existing.application_deadline : null;
  const prevExamDate = typeof existing.exam_date === 'string' ? existing.exam_date : null;
  const prevHash = typeof existing.content_hash === 'string' ? existing.content_hash : '';

  const deadlineExtended = Boolean(
    extracted.application_deadline &&
      (!prevDeadline || extracted.application_deadline > prevDeadline),
  );

  const examDateUpdated = Boolean(
    extracted.exam_date && extracted.exam_date !== prevExamDate,
  );

  const meaningfulRevision =
    extracted.is_revision ||
    deadlineExtended ||
    examDateUpdated ||
    (Boolean(contentHash) && Boolean(prevHash) && contentHash !== prevHash && prevDeadline !== extracted.application_deadline);

  if (meaningfulRevision) {
    if (deadlineExtended) {
      return {
        kind: 'revision',
        existingCircular: existing,
        changeType: 'deadline_extended',
        changeSummary: `আবেদনের শেষ তারিখ ${prevDeadline || 'পূর্বের তারিখ'} থেকে ${extracted.application_deadline} পর্যন্ত বর্ধিত হয়েছে।`,
      };
    }
    if (examDateUpdated) {
      return {
        kind: 'revision',
        existingCircular: existing,
        changeType: 'exam_date_updated',
        changeSummary: `পরীক্ষার নতুন তারিখ (${extracted.exam_date}) যুক্ত হয়েছে।`,
      };
    }
    return {
      kind: 'revision',
      existingCircular: existing,
      changeType: 'revised_circular',
      changeSummary: 'সংশোধিত নিয়োগ বিজ্ঞপ্তি পাওয়া গেছে এবং মূল রেকর্ড আপডেট করা হয়েছে।',
    };
  }

  return {
    kind: 'exact_duplicate',
    existingCircular: existing,
  };
}
