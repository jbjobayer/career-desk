import express, { type Request, type Response } from 'express';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  extractCircularWithAiPayloadFromInput,
} from './jobIngestPipeline';
import {
  assertSafePublicHttpUrl,
  checkRobotsTxtPermission,
  detectProtectionOrLoginWall,
  politeFetch,
} from './jobSourceCompliance';
import { discoverCandidatesFromPayload } from './jobCollectorAdapters';
import type { JobSourceRow } from './jobCollectorTypes';

const DEFAULT_ENABLE_BACKGROUND_JOB_COLLECTOR = false;

export function isBackgroundJobCollectorEnabled(): boolean {
  const raw = (process.env.ENABLE_BACKGROUND_JOB_COLLECTOR ?? '').trim().toLowerCase();
  if (!raw) return DEFAULT_ENABLE_BACKGROUND_JOB_COLLECTOR;
  return raw === 'true';
}

function getSupabaseServerEnv(): { url: string; anonKey: string } {
  return {
    url: (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim(),
    anonKey: (
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      ''
    ).trim(),
  };
}

async function resolveVerifiedAdminClient(
  req: Request,
  res: Response,
): Promise<{ client: SupabaseClient; userId: string } | null> {
  const { url, anonKey } = getSupabaseServerEnv();
  if (!url || !anonKey) {
    res.status(503).json({
      error:
        'VITE_SUPABASE_URL এবং VITE_SUPABASE_ANON_KEY কনফিগার করা নেই। অটোমেটিক জব কালেক্টর চালাতে এনভায়রনমেন্ট ভ্যারিয়েবল যাচাই করুন।',
      code: 'SUPABASE_ENV_MISSING',
    });
    return null;
  }

  const authHeader = req.headers.authorization ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'লগইন সেশন পাওয়া যায়নি।', code: 'AUTH_REQUIRED' });
    return null;
  }

  const userScopedClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });

  const { data: userData, error: userErr } = await userScopedClient.auth.getUser(token);
  if (userErr || !userData?.user) {
    res.status(401).json({ error: 'অবৈধ বা মেয়াদোত্তীর্ণ সেশন।', code: 'INVALID_SESSION' });
    return null;
  }

  const { data: isAdmin, error: adminErr } = await userScopedClient.rpc('is_job_admin');
  if (adminErr || !isAdmin) {
    res.status(403).json({
      error: 'এই কার্যক্রম শুধুমাত্র অ্যাডমিন ব্যবহারকারীদের জন্য অনুমোদিত।',
      code: 'ADMIN_REQUIRED',
    });
    return null;
  }

  return { client: userScopedClient, userId: userData.user.id };
}

export async function runSourceScan(
  supabase: SupabaseClient,
  source: JobSourceRow,
  triggerType: 'scheduled' | 'manual' | 'edge_cron',
) {
  const startedAt = new Date().toISOString();
  const targetUrl = (source.feed_url || source.base_url).trim();

  await supabase
    .from('job_sources')
    .update({ last_status: 'running' })
    .eq('id', source.id);

  let logId: string | null = null;
  const { data: logInsert } = await supabase
    .from('job_source_scan_logs')
    .insert({
      source_id: source.id,
      started_at: startedAt,
      status: 'running',
      trigger_type: triggerType,
    })
    .select('id')
    .single();
  if (logInsert?.id) logId = String(logInsert.id);

  let finalStatus: 'success' | 'partial' | 'blocked' | 'failed' = 'success';
  let errorMessage = '';
  let robotsAllowed = true;
  let httpStatus: number | null = null;
  let itemsFound = 0;
  let newCirculars = 0;
  let duplicatesFound = 0;
  let revisedFound = 0;
  const candidateResults: Array<Record<string, unknown>> = [];

  try {
    await assertSafePublicHttpUrl(targetUrl);

    const robotsRes = await checkRobotsTxtPermission(targetUrl, source.respect_robots_txt);
    if (!robotsRes.allowed) {
      robotsAllowed = false;
      finalStatus = 'blocked';
      errorMessage = robotsRes.reason;
    } else {
      const fetched = await politeFetch(targetUrl, { timeoutMs: 15000, retries: 1 });
      httpStatus = fetched.status;
      const bodyText = fetched.buffer.toString('utf8');
      const protection = detectProtectionOrLoginWall(
        fetched.status,
        fetched.finalUrl,
        bodyText.toLowerCase(),
      );

      if (protection.blocked) {
        finalStatus = 'blocked';
        errorMessage = protection.reason;
      } else if (!fetched.ok) {
        finalStatus = 'failed';
        errorMessage = `HTTP ${fetched.status} (${fetched.finalUrl})`;
      } else {
        const candidates = discoverCandidatesFromPayload(source, bodyText, fetched.finalUrl);
        itemsFound = candidates.length;

        let failedCount = 0;
        const maxCandidates =
          source.source_group === 'govt_university' || /du\.ac\.bd/i.test(targetUrl) ? 10 : 6;
        for (const cand of candidates.slice(0, maxCandidates)) {
          try {
            const outcome = await extractCircularWithAiPayloadFromInput(supabase, {
              circularUrl: cand.url,
              sourceId: source.id,
              sourceName: source.name_bn || source.name,
              isOfficialSource: source.is_official_source,
              categoryHint: source.category_hint,
              sectorHint: source.sector,
              titleHint: cand.titleHint,
              publishedHint: cand.publishedHint,
              organizationLogoUrl: cand.organizationLogoUrl,
              respectRobotsTxt: source.respect_robots_txt,
            });
            candidateResults.push({ url: cand.url, ...outcome });
            if (typeof outcome.createdCount === 'number' || typeof outcome.duplicateCount === 'number') {
              newCirculars += outcome.createdCount ?? 0;
              duplicatesFound += outcome.duplicateCount ?? 0;
              revisedFound += outcome.revisedCount ?? 0;
            } else if (outcome.outcome === 'created') {
              newCirculars += 1;
            } else if (outcome.outcome === 'duplicate') {
              duplicatesFound += 1;
            } else if (outcome.outcome === 'revised') {
              revisedFound += 1;
            }
          } catch (candErr) {
            failedCount += 1;
            candidateResults.push({
              url: cand.url,
              outcome: 'error',
              error: candErr instanceof Error ? candErr.message : 'Candidate extraction failed',
            });
          }
        }

        if (failedCount > 0 && failedCount === Math.min(candidates.length, maxCandidates)) {
          finalStatus = 'partial';
          errorMessage = 'কিছু লিংক প্রসেস করতে সমস্যা হয়েছে (Extraction Log দেখুন)।';
        } else if (failedCount > 0) {
          finalStatus = 'partial';
        }
      }
    }
  } catch (err) {
    finalStatus = 'failed';
    errorMessage = err instanceof Error ? err.message : 'Source scan failed';
  }

  const finishedAt = new Date().toISOString();
  const nextFailures =
    finalStatus === 'failed' || finalStatus === 'blocked'
      ? (source.consecutive_failures ?? 0) + 1
      : 0;
  // Backoff retry interval slightly on repeated consecutive failures (capped at 4h)
  const effectiveIntervalMins =
    nextFailures > 0
      ? Math.min(240, (source.scan_interval_minutes || 60) * Math.min(3, nextFailures))
      : source.scan_interval_minutes || 60;
  const nextScanAt = new Date(Date.now() + effectiveIntervalMins * 60_000).toISOString();

  await supabase
    .from('job_sources')
    .update({
      last_scan_at: finishedAt,
      next_scan_at: nextScanAt,
      last_status: finalStatus,
      last_error: errorMessage,
      consecutive_failures: nextFailures,
    })
    .eq('id', source.id);

  if (logId) {
    await supabase
      .from('job_source_scan_logs')
      .update({
        finished_at: finishedAt,
        status: finalStatus,
        items_found: itemsFound,
        new_circulars: newCirculars,
        duplicates_found: duplicatesFound,
        revised_found: revisedFound,
        http_status: httpStatus,
        robots_allowed: robotsAllowed,
        error_message: errorMessage,
        details: { candidates: candidateResults },
      })
      .eq('id', logId);
  }

  return {
    sourceId: source.id,
    sourceName: source.name_bn || source.name,
    status: finalStatus,
    itemsFound,
    newCirculars,
    duplicatesFound,
    revisedFound,
    httpStatus,
    robotsAllowed,
    errorMessage,
    candidates: candidateResults,
  };
}

export function createJobCollectorRouter() {
  const router = express.Router();

  // Status check (never leaks secrets)
  router.get('/status', (_req, res) => {
    const env = getSupabaseServerEnv();
    const geminiConfigured = Boolean(
      (process.env.GEMINI_API_KEY ?? '').trim() &&
        process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
    );
    res.json({
      geminiConfigured,
      supabaseConfigured: Boolean(env.url && env.anonKey),
      backgroundCollectorEnabled: isBackgroundJobCollectorEnabled(),
      edgeCronRecommended: true,
    });
  });

  // Scan a single source immediately
  router.post('/scan-source', async (req, res) => {
    const auth = await resolveVerifiedAdminClient(req, res);
    if (!auth) return;

    const sourceId = typeof req.body?.sourceId === 'string' ? req.body.sourceId.trim() : '';
    if (!sourceId) {
      res.status(400).json({ error: 'sourceId আবশ্যক।' });
      return;
    }

    const { data: source, error } = await auth.client
      .from('job_sources')
      .select('*')
      .eq('id', sourceId)
      .single();

    if (error || !source) {
      res.status(404).json({ error: 'উৎসটি ডাটাবেসে পাওয়া যায়নি।' });
      return;
    }

    try {
      const result = await runSourceScan(auth.client, source as unknown as JobSourceRow, 'manual');
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'সোর্স স্ক্যান করতে ব্যর্থ হয়েছে।',
      });
    }
  });

  // Scan all due (or all active if forceAll=true) sources; one failure never halts others
  router.post('/scan-due', async (req, res) => {
    const auth = await resolveVerifiedAdminClient(req, res);
    if (!auth) return;

    const forceAll = Boolean(req.body?.forceAll);
    await auth.client.rpc('expire_past_deadline_job_circulars');

    let query = auth.client
      .from('job_sources')
      .select('*')
      .eq('is_active', true)
      .order('priority_tier', { ascending: true })
      .limit(12);

    if (!forceAll) {
      query = query.lte('next_scan_at', new Date().toISOString());
    }

    const { data: sources, error } = await query;
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    const results = [];
    for (const src of (sources ?? []) as unknown as JobSourceRow[]) {
      try {
        const resItem = await runSourceScan(auth.client, src, 'manual');
        results.push(resItem);
      } catch (err) {
        results.push({
          sourceId: src.id,
          sourceName: src.name_bn || src.name,
          status: 'failed',
          errorMessage: err instanceof Error ? err.message : 'Scan failed',
        });
      }
    }

    res.json({ scanned: results.length, results });
  });

  // Direct Official Circular URL OR Uploaded PDF/Image ingestion + full AI/OCR extraction & verification
  router.post('/ingest-circular', async (req, res) => {
    const auth = await resolveVerifiedAdminClient(req, res);
    if (!auth) return;

    const body = req.body as {
      circularUrl?: unknown;
      fileBase64?: unknown;
      fileMimeType?: unknown;
      fileName?: unknown;
      sourceId?: unknown;
      sourceName?: unknown;
      isOfficialSource?: unknown;
      categoryHint?: unknown;
      sectorHint?: unknown;
    };

    const circularUrl = typeof body?.circularUrl === 'string' ? body.circularUrl.trim() : '';
    const fileBase64 = typeof body?.fileBase64 === 'string' ? body.fileBase64.trim() : '';
    const fileMimeType = typeof body?.fileMimeType === 'string' ? body.fileMimeType.trim() : '';

    if (!circularUrl && !fileBase64) {
      res.status(400).json({
        error: 'অফিশিয়াল সার্কুলার URL অথবা PDF/Image ফাইল প্রদান করুন।',
      });
      return;
    }

    try {
      const outcome = await extractCircularWithAiPayloadFromInput(auth.client, {
        circularUrl: circularUrl || undefined,
        uploadedFileBase64: fileBase64 || undefined,
        uploadedFileMimeType: fileMimeType || undefined,
        uploadedFileName: typeof body?.fileName === 'string' ? body.fileName.trim() : undefined,
        sourceId: typeof body?.sourceId === 'string' && body.sourceId.trim() ? body.sourceId.trim() : null,
        sourceName:
          typeof body?.sourceName === 'string' && body.sourceName.trim()
            ? body.sourceName.trim()
            : 'অফিশিয়াল সার্কুলার (Direct Submit)',
        isOfficialSource: body?.isOfficialSource !== false,
        categoryHint:
          typeof body?.categoryHint === 'string' ? (body.categoryHint as JobSourceRow['category_hint']) : undefined,
        sectorHint:
          body?.sectorHint === 'private' ? 'private' : 'government',
        respectRobotsTxt: true,
        adminUserId: auth.userId,
      });

      res.json(outcome);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'সার্কুলার বিশ্লেষণ করতে ব্যর্থ হয়েছে।',
      });
    }
  });

  // Expiry check trigger
  router.post('/run-expiry-check', async (req, res) => {
    const auth = await resolveVerifiedAdminClient(req, res);
    if (!auth) return;

    const { data, error } = await auth.client.rpc('expire_past_deadline_job_circulars');
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    res.json({ expiredCount: Number(data) || 0 });
  });

  return router;
}

/**
 * Background scheduled job collection runs via Supabase Edge Functions (`job-collector-cron`
 * + `job-circular-processor`) using Supabase Edge Function Secrets (`SUPABASE_SERVICE_ROLE_KEY`).
 * The Node server keeps `ENABLE_BACKGROUND_JOB_COLLECTOR="false"` by default so privileged
 * service_role keys never reside in the web/app server or frontend environment.
 */
export function startBackgroundJobCollectorScheduler() {
  if (!isBackgroundJobCollectorEnabled()) return;
  console.info(
    '[JobCollector] ENABLE_BACKGROUND_JOB_COLLECTOR=true; scheduled background scans run via Supabase Edge Function (job-collector-cron) using Edge Secrets.',
  );
}
