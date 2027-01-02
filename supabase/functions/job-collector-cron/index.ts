// Supabase Edge Function: job-collector-cron
// Deploy path: supabase/functions/job-collector-cron/index.ts
// Runtime: Deno + TypeScript (Supabase Edge Runtime)
//
// Scheduled via pg_cron / HTTP POST:
//   1. Automatically expires past-deadline circulars (`expire_past_deadline_job_circulars`)
//   2. Scans due active `job_sources` respecting `robots.txt` and skipping CAPTCHA/login walls
//   3. Discovers public circular links (API / RSS / Sitemap / HTML) restricted to `official_domains`
//   4. Invokes `job-circular-processor` per candidate using `x-cron-secret`
//   5. Updates `job_sources` schedule/status & writes `job_source_scan_logs`
//
// Environment Variables (Supabase Edge Secrets / Runtime):
//   - SUPABASE_URL (auto-injected by Supabase)
//   - SUPABASE_SERVICE_ROLE_KEY (auto-injected by Supabase; DB/Storage client ONLY)
//   - JOB_COLLECTOR_CRON_SECRET (set via `supabase secrets set JOB_COLLECTOR_CRON_SECRET=...`)

import { createClient } from 'npm:@supabase/supabase-js@2';

const jsonHeaders = {
  'Content-Type': 'application/json',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: jsonHeaders });
}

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

function isPrivateIpv4Octets(a: number, b: number, c: number, _d: number): boolean {
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // Link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // Private RFC1918
  if (a === 192 && b === 0 && c === 0) return true; // IETF protocol
  if (a === 192 && b === 0 && c === 2) return true; // TEST-NET-1
  if (a === 192 && b === 168) return true; // Private RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function parseIpv4(ip: string): [number, number, number, number] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return null;
  const nums = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return [nums[0], nums[1], nums[2], nums[3]];
}

function parseIpv6Hextets(raw: string): number[] | null {
  const ip = raw.toLowerCase();
  if (!ip.includes(':') || ip.includes('%')) return null;

  let working = ip;
  const lastColon = working.lastIndexOf(':');
  const tail = working.slice(lastColon + 1);
  if (tail.includes('.')) {
    const v4 = parseIpv4(tail);
    if (!v4) return null;
    const hi = ((v4[0] << 8) | v4[1]).toString(16);
    const lo = ((v4[2] << 8) | v4[3]).toString(16);
    working = `${working.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const parts = working.split('::');
  if (parts.length > 2) return null;

  const left = parts[0] ? parts[0].split(':') : [];
  const right = parts.length === 2 && parts[1] ? parts[1].split(':') : [];
  const missing = 8 - (left.length + right.length);
  if (parts.length === 1 && left.length !== 8) return null;
  if (parts.length === 2 && missing < 1) return null;

  const full = [
    ...left,
    ...Array.from({ length: Math.max(0, missing) }, () => '0'),
    ...right,
  ];
  if (full.length !== 8) return null;

  const hextets: number[] = [];
  for (const h of full) {
    if (!/^[0-9a-f]{1,4}$/.test(h)) return null;
    hextets.push(parseInt(h, 16));
  }
  return hextets;
}

function isPrivateOrReservedIp(rawIp: string): boolean {
  const clean = rawIp.trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (!clean) return true;

  const v4 = parseIpv4(clean);
  if (v4) {
    return isPrivateIpv4Octets(v4[0], v4[1], v4[2], v4[3]);
  }

  const v6 = parseIpv6Hextets(clean);
  if (!v6) return true;

  const isAllZeroPrefix = v6.slice(0, 7).every((x) => x === 0);
  if (isAllZeroPrefix && (v6[7] === 0 || v6[7] === 1)) return true; // :: and ::1
  if ((v6[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
  if ((v6[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((v6[0] & 0xffc0) === 0xfec0) return true; // fec0::/10 deprecated site-local
  if ((v6[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (v6[0] === 0x2001 && v6[1] === 0x0db8) return true; // documentation
  if (v6[0] === 0x0100 && v6[1] === 0 && v6[2] === 0 && v6[3] === 0) return true; // discard

  // IPv4-mapped (::ffff:0:0/96) or NAT64 (64:ff9b::/96) or IPv4-compatible (::/96)
  const isV4Mapped =
    v6[0] === 0 &&
    v6[1] === 0 &&
    v6[2] === 0 &&
    v6[3] === 0 &&
    v6[4] === 0 &&
    (v6[5] === 0xffff || v6[5] === 0);
  const isNat64 = v6[0] === 0x0064 && v6[1] === 0xff9b && v6[2] === 0 && v6[3] === 0 && v6[4] === 0 && v6[5] === 0;
  if (isV4Mapped || isNat64) {
    const a = (v6[6] >> 8) & 0xff;
    const b = v6[6] & 0xff;
    const c = (v6[7] >> 8) & 0xff;
    const d = v6[7] & 0xff;
    return isPrivateIpv4Octets(a, b, c, d);
  }

  return false;
}

function isSafeHttpUrlSyntax(raw: string): boolean {
  if (!raw || raw.length > 2048) return false;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    if (u.username || u.password) return false;

    const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      !h ||
      h === 'localhost' ||
      h === 'localhost.localdomain' ||
      h === 'ip6-localhost' ||
      h === 'ip6-loopback' ||
      h === 'metadata' ||
      h === 'metadata.google.internal' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      h.endsWith('.localhost') ||
      h.endsWith('.arpa') ||
      h.includes('%') ||
      /^\d+$/.test(h) ||
      /^0x[0-9a-f]+$/i.test(h)
    ) {
      return false;
    }

    if (parseIpv4(h) || h.includes(':')) {
      return !isPrivateOrReservedIp(h);
    }

    return true;
  } catch {
    return false;
  }
}

async function assertSafePublicUrl(raw: string): Promise<URL> {
  if (!isSafeHttpUrlSyntax(raw)) {
    throw new Error('Blocked unsafe URL.');
  }

  const parsed = new URL(raw.trim());
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (!parseIpv4(host) && !host.includes(':')) {
    const dnsResolver = (Deno as unknown as {
      resolveDns?: (query: string, recordType: 'A' | 'AAAA') => Promise<string[]>;
    }).resolveDns;

    if (typeof dnsResolver === 'function') {
      for (const rrType of ['A', 'AAAA'] as const) {
        try {
          const ips = await dnsResolver(host, rrType);
          if (ips.some((ip) => isPrivateOrReservedIp(ip))) {
            throw new Error('Domain resolved to a restricted network address.');
          }
        } catch (err) {
          if (err instanceof Error && err.message.includes('restricted network address')) {
            throw err;
          }
          // Ignore unsupported record type or Deno runtime permission limitations
        }
      }
    }
  }

  return parsed;
}

async function safeFetchWithTimeout(
  rawUrl: string,
  init: RequestInit = {},
  options: { timeoutMs?: number; maxRedirects?: number } = {},
): Promise<{ response: Response; finalUrl: string }> {
  const timeoutMs = options.timeoutMs ?? 12_000;
  const maxRedirects = options.maxRedirects ?? 5;
  let currentUrl = rawUrl.trim();
  let currentMethod = (init.method ?? 'GET').toUpperCase();

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    await assertSafePublicUrl(currentUrl);
    const res = await fetch(currentUrl, {
      ...init,
      method: currentMethod,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      await res.body?.cancel().catch(() => {});
      const location = res.headers.get('location');
      if (!location) {
        throw new Error('Redirect response missing Location header.');
      }
      currentUrl = new URL(location, currentUrl).toString();
      if (res.status === 303 || ((res.status === 301 || res.status === 302) && currentMethod === 'POST')) {
        currentMethod = 'GET';
      }
      continue;
    }

    return { response: res, finalUrl: currentUrl };
  }

  throw new Error('Exceeded maximum redirect limit.');
}

function getAllowedDomainsForSource(
  config: unknown,
  baseUrl: string,
  feedUrl: string,
): string[] {
  const out = new Set<string>();
  const cfg = (config && typeof config === 'object' ? config : {}) as Record<string, unknown>;
  if (Array.isArray(cfg.official_domains)) {
    for (const entry of cfg.official_domains) {
      if (typeof entry !== 'string') continue;
      const clean = entry.trim().toLowerCase().replace(/^\*\./, '');
      if (clean && !clean.includes('/')) {
        out.add(clean);
      }
    }
  }

  if (out.size === 0) {
    for (const u of [baseUrl, feedUrl]) {
      try {
        const host = new URL(u).hostname.toLowerCase();
        if (host) out.add(host.replace(/^www\./, ''));
      } catch {
        // ignore
      }
    }
  }

  return Array.from(out);
}

function isUrlAllowedForSource(rawUrl: string, allowedDomains: string[]): boolean {
  if (!isSafeHttpUrlSyntax(rawUrl)) return false;
  if (allowedDomains.length === 0) return false;
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^\[|\]$/g, '');
    return allowedDomains.some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch {
    return false;
  }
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

  const matchedAllow = allows
    .filter((p) => targetPath.startsWith(p))
    .sort((a, b) => b.length - a.length)[0];
  const matchedDisallow = disallows
    .filter((p) => targetPath.startsWith(p))
    .sort((a, b) => b.length - a.length)[0];

  if (!matchedDisallow) return true;
  if (matchedAllow && matchedAllow.length >= matchedDisallow.length) return true;
  return false;
}

function extractCandidateLinks(
  bodyText: string,
  baseUrl: string,
  sourceType: string,
  allowedDomains: string[],
): Array<{ url: string; title: string }> {
  const results: Array<{ url: string; title: string }> = [];
  const seen = new Set<string>();

  // Biddabari has a Laravel detail route; ignore category and popular/sidebar links.
  // Its listing cards may use linked images, so include image alt/title metadata.
  if (baseUrl.includes('biddabari.com')) {
    const detailAnchor = /<a\b[^>]*href=["']([^"']*\/job-circular-details\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    for (const match of bodyText.matchAll(detailAnchor)) {
      const rawHref = (match[1] ?? '').replace(/&amp;/gi, '&').trim();
      const inner = match[2] ?? '';
      const title = [
        inner.replace(/<[^>]+>/g, ' '),
        ...[...inner.matchAll(/<img\b[^>]*\balt=["']([^"']+)["'][^>]*>/gi)].map((m) => m[1] ?? ''),
      ].join(' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
      try {
        const absolute = new URL(rawHref, baseUrl).toString();
        if (isUrlAllowedForSource(absolute, allowedDomains) && !seen.has(absolute)) {
          seen.add(absolute);
          results.push({ url: absolute, title: title.slice(0, 300) });
        }
      } catch {
        // Ignore malformed detail links.
      }
    }
    return results.slice(0, 20);
  }

  // Bangladesh National Portal's official mixed listing exposes recruitment rows
  // with a generic "View" link rather than a recruitment-specific anchor label.
  if (baseUrl.includes('bangladesh.gov.bd/views/mixed')) {
    const rowPattern = /<tr\b[\s\S]*?<\/tr>/gi;
    for (const rowMatch of bodyText.matchAll(rowPattern)) {
      const rowHtml = rowMatch[0] ?? '';
      const rowText = rowHtml
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;|&#160;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/\s+/g, ' ')
        .trim();
      if (!/(?:\bjob\b|চাকরি|নিয়োগ|নিয়োগ)/i.test(rowText)) continue;
      const firstCell = rowHtml.match(/<td\b[^>]*>([\s\S]*?)<\/td>/i)?.[1] ?? rowHtml;
      const title = firstCell.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/\s+/g, ' ').trim();
      for (const linkMatch of rowHtml.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi)) {
        const href = (linkMatch[1] ?? '').trim();
        try {
          const abs = new URL(href, baseUrl).toString();
          if (isUrlAllowedForSource(abs, allowedDomains) && !seen.has(abs)) {
            seen.add(abs);
            results.push({ url: abs, title: rowText.slice(0, 300) || title });
          }
        } catch {
          // Ignore malformed row links.
        }
      }
    }
    return results.slice(0, 20);
  }

  if (sourceType === 'api') {
    try {
      const parsed = JSON.parse(bodyText) as unknown;
      const items = Array.isArray(parsed)
        ? parsed
        : (parsed as Record<string, unknown>)?.data ??
          (parsed as Record<string, unknown>)?.items ??
          (parsed as Record<string, unknown>)?.jobs ??
          [];
      if (Array.isArray(items)) {
        for (const item of items) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as Record<string, unknown>;
          const rawUrl = String(rec.url ?? rec.link ?? rec.circular_url ?? '').trim();
          const title = String(rec.title ?? rec.post_title ?? rec.name ?? '').trim();
          if (!rawUrl) continue;
          try {
            const abs = new URL(rawUrl, baseUrl).toString();
            if (isUrlAllowedForSource(abs, allowedDomains) && !seen.has(abs)) {
              seen.add(abs);
              results.push({ url: abs, title });
            }
          } catch {
            // skip invalid URL
          }
        }
      }
      return results.slice(0, 20);
    } catch {
      return [];
    }
  }

  if (sourceType === 'rss' || sourceType === 'sitemap') {
    const matches = bodyText.matchAll(/<(?:link|loc)>([^<]+)<\/(?:link|loc)>/gi);
    for (const m of matches) {
      const candidate = (m[1] ?? '').trim();
      if (!candidate) continue;
      try {
        const abs = new URL(candidate, baseUrl).toString();
        if (isUrlAllowedForSource(abs, allowedDomains) && !seen.has(abs)) {
          seen.add(abs);
          results.push({ url: abs, title: '' });
        }
      } catch {
        // skip invalid URL
      }
    }
    return results.slice(0, 20);
  }

  const anchorRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of bodyText.matchAll(anchorRegex)) {
    const href = (m[1] ?? '').trim();
    const anchorHtml = m[0] ?? '';
    const anchorInner = m[2] ?? '';
    const imgAlt = [...anchorInner.matchAll(/<img\\b[^>]*\\balt=["']([^"']+)["'][^>]*>/gi)]
      .map((x) => x[1] ?? '').join(' ');
    const titleAttr = anchorHtml.match(/\\btitle=["']([^"']+)["']/i)?.[1] ?? '';
    const ariaLabel = anchorHtml.match(/\\baria-label=["']([^"']+)["']/i)?.[1] ?? '';
    const text = [anchorInner.replace(/<[^>]+>/g, ' '), imgAlt, titleAttr, ariaLabel]
      .join(' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&')
      .replace(/\\s+/g, ' ').trim();
    if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:')) {
      continue;
    }

    let abs = '';
    try {
      abs = new URL(href, baseUrl).toString();
    } catch {
      continue;
    }
    if (!isUrlAllowedForSource(abs, allowedDomains)) continue;

    // Ignore navigation, taxonomy, search, and pagination URLs; only send
    // individual detail-page links to the AI extraction function.
    let candidatePath = '';
    try {
      const candidateUrl = new URL(abs);
      candidatePath = candidateUrl.pathname.toLowerCase();
      if (
        candidatePath === '/' ||
        /^\/(notice|saptahik-chakrir-khobor)(\/|$)/i.test(candidatePath) ||
        /^\/(category|tag|author|page|search|wp-content|wp-admin|feed)(\/|$)/i.test(candidatePath) ||
        candidateUrl.searchParams.has('job_category') ||
        candidateUrl.searchParams.has('paged') ||
        candidateUrl.searchParams.has('page')
      ) continue;
    } catch {
      continue;
    }

    const titleLooksLikeCircular =
      /(নিয়োগ|নিয়োগ|job\s*circular|recruitment|circular)/i.test(text);
    const looksLikeCircular =
      /\.pdf(\\?|$)/i.test(abs) ||
      titleLooksLikeCircular;

    if (looksLikeCircular && !seen.has(abs)) {
      seen.add(abs);
      results.push({ url: abs, title: text });
    }
  }

  return results.slice(0, 20);
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed' }, 405);
  }

  try {
    const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').trim();
    const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
    const cronSecret = (Deno.env.get('JOB_COLLECTOR_CRON_SECRET') ?? '').trim();

    if (!supabaseUrl || !serviceRoleKey || !cronSecret) {
      return jsonResponse({ error: 'Missing required server configuration' }, 500);
    }

    if (cronSecret.length < 16 || constantTimeEqual(cronSecret, serviceRoleKey)) {
      return jsonResponse({ error: 'Invalid server cron secret configuration' }, 500);
    }

    const headerSecret = (req.headers.get('x-cron-secret') ?? '').trim();
    const authHeader = req.headers.get('Authorization') ?? '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const presentedSecret = headerSecret || bearerToken;

    if (!presentedSecret || !constantTimeEqual(presentedSecret, cronSecret)) {
      return jsonResponse({ error: 'Forbidden' }, 403);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const body = (await req.json().catch(() => ({}))) as {
      sourceId?: string;
      forceAll?: boolean;
    };

    // 1. Run automatic expiry management inside Postgres and verify result
    let expiredCount = 0;
    const { data: expData, error: expErr } = await supabase.rpc('expire_past_deadline_job_circulars');
    if (expErr) {
      console.error('[job-collector-cron] expire_past_deadline_job_circulars RPC error:', expErr.message);
    } else {
      expiredCount = Number(expData) || 0;
    }

    // 2. Fetch due active sources (or specific sourceId if requested)
    const nowIso = new Date().toISOString();
    let query = supabase
      .from('job_sources')
      .select('*')
      .eq('is_active', true)
      .order('priority_tier', { ascending: true })
      .limit(1); // Process one due source per minute to stay within the Edge Function runtime budget.

    if (typeof body.sourceId === 'string' && body.sourceId.trim()) {
      query = query.eq('id', body.sourceId.trim());
    } else if (!body.forceAll) {
      query = query.lte('next_scan_at', nowIso);
    }

    const { count: pendingQueueCount } = await supabase
      .from('job_candidate_queue')
      .select('id', { count: 'exact', head: true })
      .in('status', ['queued', 'processing']);

    let sources: typeof query extends never ? never : any[] | null = [];
    let srcErr: { message: string } | null = null;
    if ((pendingQueueCount ?? 0) === 0) {
      const sourceResult = await query;
      sources = sourceResult.data;
      srcErr = sourceResult.error;
    }
    if (srcErr) {
      console.error('[job-collector-cron] source query error:', srcErr.message);
      return jsonResponse({ error: 'Failed to load scheduled job sources' }, 500);
    }

    const summary: Array<Record<string, unknown>> = [];

    for (const src of sources ?? []) {
      const startedAt = new Date().toISOString();
      const targetUrl = String(src.feed_url || src.base_url || '').trim();
      const allowedDomains = getAllowedDomainsForSource(
        src.config,
        String(src.base_url || ''),
        String(src.feed_url || ''),
      );

      let status: 'success' | 'partial' | 'blocked' | 'failed' = 'success';
      let errorMessage = '';
      let robotsAllowed = true;
      let httpStatus: number | null = null;
      let itemsFound = 0;
      let newCount = 0;
      let dupCount = 0;
      let revisedCount = 0;

      try {
        const parsed = await assertSafePublicUrl(targetUrl);

        if (src.respect_robots_txt) {
          try {
            const { response: robotsRes } = await safeFetchWithTimeout(
              `${parsed.origin}/robots.txt`,
              { headers: { 'User-Agent': 'CareerDeskBot/1.0' } },
              { timeoutMs: 7_000, maxRedirects: 3 },
            );
            if (robotsRes.ok) {
              const robotsTxt = await robotsRes.text();
              robotsAllowed = isAllowedByRobots(robotsTxt, parsed.pathname);
            } else {
              await robotsRes.body?.cancel().catch(() => {});
            }
          } catch {
            // Proceed cautiously if robots.txt is unreachable
          }
        }

        if (!robotsAllowed) {
          status = 'blocked';
          errorMessage = 'Blocked by target site robots.txt policy.';
        } else {
          const { response: pageRes, finalUrl } = await safeFetchWithTimeout(
            targetUrl,
            { headers: { 'User-Agent': 'CareerDeskBot/1.0 (+https://careerdesk.app)' } },
            { timeoutMs: 14_000, maxRedirects: 5 },
          );
          httpStatus = pageRes.status;

          if (!pageRes.ok) {
            await pageRes.body?.cancel().catch(() => {});
            status = pageRes.status === 403 || pageRes.status === 401 ? 'blocked' : 'failed';
            errorMessage = `HTTP ${pageRes.status}`;
          } else {
            const bodyText = await pageRes.text();
            const lower = bodyText.toLowerCase();
            if (
              lower.includes('g-recaptcha') ||
              lower.includes('cf-turnstile') ||
              lower.includes('attention required! | cloudflare') ||
              lower.includes('checking your browser')
            ) {
              status = 'blocked';
              errorMessage = 'CAPTCHA or anti-bot login protection detected; skipped respectfully.';
            } else {
              const candidates = extractCandidateLinks(
                bodyText,
                finalUrl || targetUrl,
                String(src.source_type || 'public_html'),
                allowedDomains,
              );
              itemsFound = candidates.length;

              // Queue every discovered detail URL. A separate one-at-a-time worker
              // drains this queue on each cron tick, avoiding the old first-two-only loss.
              const queueRows = candidates.map((cand) => ({
                source_id: src.id,
                candidate_url: cand.url,
                title_hint: cand.title.slice(0, 500),
              }));
              if (queueRows.length) {
                const { data: insertedQueueRows, error: queueInsertError } = await supabase
                  .from('job_candidate_queue')
                  .upsert(queueRows, {
                    onConflict: 'source_id,candidate_url',
                    ignoreDuplicates: true,
                  })
                  .select('id');
                if (queueInsertError) {
                  status = 'partial';
                  errorMessage = `Candidate queue insert failed: ${queueInsertError.message.slice(0, 300)}`;
                } else {
                  const queuedNow = insertedQueueRows?.length ?? 0;
                  console.log(`[job-collector-cron] queued ${queuedNow} new candidate(s) from ${src.name}`);
                }
              }
            }
          }
        }
      } catch (err) {
        status = 'failed';
        errorMessage = err instanceof Error ? err.message : 'Scan failed';
      }

      const nextFailures =
        status === 'failed' || status === 'blocked'
          ? Number(src.consecutive_failures || 0) + 1
          : 0;
      const baseInterval = Number(src.scan_interval_minutes || 60);
      const effectiveInterval =
        nextFailures > 0
          ? Math.min(240, baseInterval * Math.min(3, nextFailures))
          : baseInterval;
      const nextScan = new Date(Date.now() + effectiveInterval * 60_000).toISOString();

      await supabase
        .from('job_sources')
        .update({
          last_scan_at: startedAt,
          next_scan_at: nextScan,
          last_status: status,
          last_error: errorMessage,
          consecutive_failures: nextFailures,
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
        revised_found: revisedCount,
        http_status: httpStatus,
        robots_allowed: robotsAllowed,
        error_message: errorMessage,
      });

      summary.push({
        sourceId: src.id,
        name: src.name,
        status,
        itemsFound,
        newCount,
        dupCount,
        revisedCount,
        errorMessage,
      });
    }

    // Recover work interrupted by a worker restart, then claim up to two candidates.
    // Two parallel processor calls fit the 60-second cron request budget while increasing throughput.
    const staleBefore = new Date(Date.now() - 10 * 60_000).toISOString();
    await supabase
      .from('job_candidate_queue')
      .update({ status: 'queued', updated_at: new Date().toISOString() })
      .eq('status', 'processing')
      .lt('updated_at', staleBefore);

    const { data: pendingCandidates } = await supabase
      .from('job_candidate_queue')
      .select('id,source_id,candidate_url,title_hint,attempts')
      .eq('status', 'queued')
      .lte('next_attempt_at', new Date().toISOString())
      .order('created_at', { ascending: true })
      .limit(2);

    const claimedCandidates: Array<Record<string, any>> = [];
    for (const candidate of pendingCandidates ?? []) {
      const { data: claimed } = await supabase
        .from('job_candidate_queue')
        .update({ status: 'processing', updated_at: new Date().toISOString() })
        .eq('id', candidate.id)
        .eq('status', 'queued')
        .select('id')
        .maybeSingle();
      if (claimed) claimedCandidates.push(candidate);
    }

    const queueResults = await Promise.all(claimedCandidates.map(async (candidate) => {
      const { data: sourceMeta } = await supabase
        .from('job_sources')
        .select('name,name_bn,is_official_source,category_hint,sector')
        .eq('id', candidate.source_id)
        .maybeSingle();

      try {
        const procRes = await fetch(
          `${supabaseUrl}/functions/v1/job-circular-processor`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-cron-secret': cronSecret,
            },
            signal: AbortSignal.timeout(56_000),
            body: JSON.stringify({
              circularUrl: candidate.candidate_url,
              sourceId: candidate.source_id,
              sourceName: sourceMeta?.name_bn || sourceMeta?.name || 'Job portal',
              isOfficialSource: sourceMeta?.is_official_source ?? false,
              categoryHint: sourceMeta?.category_hint ?? 'government',
              sectorHint: sourceMeta?.sector ?? 'government',
              titleHint: candidate.title_hint,
            }),
          },
        );

        if (procRes.ok) {
          const procJson = (await procRes.json()) as {
            circularId?: string;
            duplicate?: boolean;
            revised?: boolean;
            skipped?: boolean;
          };
          const resultState = procJson.revised
            ? 'revised'
            : procJson.duplicate
              ? 'duplicate'
              : procJson.skipped
                ? 'skipped'
                : procJson.circularId
                  ? 'processed'
                  : 'processed_without_new_record';
          await supabase
            .from('job_candidate_queue')
            .update({
              status: 'completed',
              result_circular_id: procJson.circularId ?? null,
              result_state: resultState,
              last_error: '',
              updated_at: new Date().toISOString(),
            })
            .eq('id', candidate.id);
          return { id: candidate.id, state: resultState };
        }

        const responseText = (await procRes.text().catch(() => '')).slice(0, 500);
        throw new Error(`Processor HTTP ${procRes.status}: ${responseText}`);
      } catch (queueErr) {
        const attempts = Number(candidate.attempts || 0) + 1;
        const terminal = attempts >= 3;
        const message = queueErr instanceof Error ? queueErr.message.slice(0, 500) : 'Unknown processor error';
        await supabase
          .from('job_candidate_queue')
          .update({
            status: terminal ? 'failed' : 'queued',
            attempts,
            next_attempt_at: new Date(Date.now() + (terminal ? 0 : 5 * 60_000)).toISOString(),
            last_error: message,
            updated_at: new Date().toISOString(),
          })
          .eq('id', candidate.id);
        return { id: candidate.id, state: terminal ? 'failed' : 'retry_scheduled', attempts, error: message };
      }
    }));

    return jsonResponse({
      expiredCount,
      processed: summary.length,
      results: summary,
      queueProcessed: queueResults.length,
      queueResults,
    });
  } catch (err) {
    console.error('[job-collector-cron] unhandled error:', err instanceof Error ? err.message : String(err));
    return jsonResponse({ error: 'Cron execution failed' }, 500);
  }
});
