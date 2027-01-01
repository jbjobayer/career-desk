// Supabase Edge Function: job-collector-cron
// Scheduled via pg_cron / HTTP POST: finds due active job_sources, enforces robots.txt
// and CAPTCHA/login rules, extracts public circular links (RSS / Sitemap / HTML),
// invokes job-circular-processor per candidate, expires old circulars, and logs runs.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const jsonHeaders = {
  'Content-Type': 'application/json',
};

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i += 1) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

function isAllowedByRobots(robotsTxt: string, targetPath: string): boolean {
  const lines = robotsTxt.split(/\r?\n/);
  let inStar = false;
  const disallows: string[] = [];
  const allows: string[] = [];

  for (const raw of lines) {
    const line = raw.split('#')[0].trim();
    if (!line) continue;
    const [kRaw, ...rest] = line.split(':');
    const key = (kRaw ?? '').trim().toLowerCase();
    const val = rest.join(':').trim();
    if (key === 'user-agent') {
      inStar = val === '*' || val.toLowerCase().includes('careerdesk');
    } else if (inStar && key === 'disallow' && val) {
      disallows.push(val);
    } else if (inStar && key === 'allow' && val) {
      allows.push(val);
    }
  }

  const matchedAllow = allows.filter((p) => targetPath.startsWith(p)).sort((a, b) => b.length - a.length)[0];
  const matchedDisallow = disallows.filter((p) => targetPath.startsWith(p)).sort((a, b) => b.length - a.length)[0];
  if (!matchedDisallow) return true;
  if (matchedAllow && matchedAllow.length >= matchedDisallow.length) return true;
  return false;
}

function extractCandidateLinks(bodyText: string, baseUrl: string, sourceType: string): Array<{ url: string; title: string }> {
  const results: Array<{ url: string; title: string }> = [];
  const seen = new Set<string>();

  if (sourceType === 'rss' || sourceType === 'sitemap') {
    const matches = bodyText.matchAll(/<(?:link|loc)>([^<]+)<\/(?:link|loc)>/gi);
    for (const m of matches) {
      const candidate = m[1]?.trim();
      if (!candidate || seen.has(candidate)) continue;
      seen.add(candidate);
      results.push({ url: candidate, title: '' });
    }
    return results.slice(0, 12);
  }

  const anchorRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of bodyText.matchAll(anchorRegex)) {
    const href = (m[1] ?? '').trim();
    const text = (m[2] ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) continue;

    let abs = '';
    try {
      abs = new URL(href, baseUrl).toString();
    } catch {
      continue;
    }

    const combined = `${abs} ${text}`.toLowerCase();
    const looksLikeCircular =
      /\.pdf(\?|$)/i.test(abs) ||
      /(circular|recruit|vacancy|job|career|notice|নিয়োগ|নিয়োগ|বিজ্ঞপ্তি|চাকরি)/i.test(combined);

    if (looksLikeCircular && !seen.has(abs)) {
      seen.add(abs);
      results.push({ url: abs, title: text });
    }
  }

  return results.slice(0, 10);
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
      status: 405,
      headers: jsonHeaders,
    });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(JSON.stringify({ error: 'Missing Supabase server configuration' }), {
        status: 500,
        headers: jsonHeaders,
      });
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!bearer || !constantTimeEqual(bearer, serviceRoleKey)) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: jsonHeaders,
      });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // 1. Run automatic expiry management
    await supabase.rpc('expire_past_deadline_job_circulars');

    // 2. Fetch due active sources
    const nowIso = new Date().toISOString();
    const { data: sources, error: srcErr } = await supabase
      .from('job_sources')
      .select('*')
      .eq('is_active', true)
      .lte('next_scan_at', nowIso)
      .order('priority_tier', { ascending: true })
      .limit(8);

    if (srcErr) {
      return new Response(JSON.stringify({ error: srcErr.message }), {
        status: 500,
        headers: jsonHeaders,
      });
    }

    const summary: Array<Record<string, unknown>> = [];

    for (const src of sources ?? []) {
      const startedAt = new Date().toISOString();
      const targetUrl = (src.feed_url || src.base_url).trim();
      let status: 'success' | 'partial' | 'blocked' | 'failed' = 'success';
      let errorMessage = '';
      let robotsAllowed = true;
      let httpStatus: number | null = null;
      let itemsFound = 0;
      let newCount = 0;
      let dupCount = 0;

      try {
        const parsed = new URL(targetUrl);
        if (src.respect_robots_txt) {
          try {
            const robotsRes = await fetch(`${parsed.origin}/robots.txt`, {
              headers: { 'User-Agent': 'CareerDeskBot/1.0' },
            });
            if (robotsRes.ok) {
              const robotsTxt = await robotsRes.text();
              robotsAllowed = isAllowedByRobots(robotsTxt, parsed.pathname);
            }
          } catch {
            // Proceed cautiously if robots.txt is absent
          }
        }

        if (!robotsAllowed) {
          status = 'blocked';
          errorMessage = 'Blocked by target site robots.txt policy.';
        } else {
          const pageRes = await fetch(targetUrl, {
            headers: { 'User-Agent': 'CareerDeskBot/1.0 (+https://careerdesk.app)' },
          });
          httpStatus = pageRes.status;
          if (!pageRes.ok) {
            status = pageRes.status === 403 || pageRes.status === 401 ? 'blocked' : 'failed';
            errorMessage = `HTTP ${pageRes.status}`;
          } else {
            const bodyText = await pageRes.text();
            const lower = bodyText.toLowerCase();
            if (
              lower.includes('g-recaptcha') ||
              lower.includes('cf-turnstile') ||
              lower.includes('attention required! | cloudflare')
            ) {
              status = 'blocked';
              errorMessage = 'CAPTCHA or anti-bot login protection detected; skipped respectfully.';
            } else {
              const candidates = extractCandidateLinks(bodyText, targetUrl, src.source_type);
              itemsFound = candidates.length;
              for (const cand of candidates) {
                const procRes = await fetch(
                  `${supabaseUrl}/functions/v1/job-circular-processor`,
                  {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${serviceRoleKey}`,
                    },
                    body: JSON.stringify({
                      circularUrl: cand.url,
                      sourceId: src.id,
                      sourceName: src.name_bn || src.name,
                      isOfficialSource: src.is_official_source,
                      categoryHint: src.category_hint,
                      sectorHint: src.sector,
                      titleHint: cand.title,
                    }),
                  },
                );
                if (procRes.ok) {
                  const procJson = await procRes.json() as { circularId?: string; duplicate?: boolean };
                  if (procJson.duplicate) dupCount += 1;
                  else if (procJson.circularId) newCount += 1;
                }
              }
            }
          }
        }
      } catch (err) {
        status = 'failed';
        errorMessage = err instanceof Error ? err.message : 'Scan failed';
      }

      const nextScan = new Date(Date.now() + (src.scan_interval_minutes || 60) * 60_000).toISOString();
      await supabase
        .from('job_sources')
        .update({
          last_scan_at: startedAt,
          next_scan_at: nextScan,
          last_status: status,
          last_error: errorMessage,
          consecutive_failures: status === 'failed' || status === 'blocked' ? (src.consecutive_failures || 0) + 1 : 0,
        })
        .eq('id', src.id);

      await supabase.from('job_source_scan_logs').insert({
        source_id: src.id,
        started_at: startedAt,
        finished_at: new Date().toISOString(),
        status,
        trigger_type: 'edge_cron',
        items_found: itemsFound,
        new_circulars: newCount,
        duplicates_found: dupCount,
        http_status: httpStatus,
        robots_allowed: robotsAllowed,
        error_message: errorMessage,
      });

      summary.push({ sourceId: src.id, name: src.name, status, itemsFound, newCount, dupCount, errorMessage });
    }

    return new Response(JSON.stringify({ processed: summary.length, results: summary }), {
      headers: jsonHeaders,
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Cron failed' }),
      { status: 500, headers: jsonHeaders },
    );
  }
});
