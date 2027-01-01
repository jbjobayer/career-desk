import dns from 'node:dns/promises';
import net from 'node:net';

const BOT_USER_AGENT =
  'CareerDeskBot/1.0 (+https://careerdesk.app; Public Job Circular Aggregator; respects robots.txt)';

const robotsCache = new Map<string, { fetchedAt: number; text: string | null }>();
const hostLastFetch = new Map<string, number>();

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA
    if (lower.startsWith('fe80:')) return true; // link-local
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(lower.slice(7));
    }
    return false;
  }

  return true;
}

/**
 * Validates that a URL is a public http/https URL and does not resolve to
 * loopback, link-local metadata, or private network addresses.
 */
export async function assertSafePublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('অবৈধ URL ফরম্যাট।');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('শুধুমাত্র HTTP অথবা HTTPS URL অনুমোদিত।');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URL-এ এমবেডেড ক্রেডেনশিয়াল অনুমোদিত নয়।');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === 'ip6-localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('লোকাল বা অভ্যন্তরীণ নেটওয়ার্ক ঠিকানা অনুমোদিত নয়।');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('নিরাপত্তার কারণে প্রাইভেট বা রিজার্ভড IP ব্লক করা হয়েছে।');
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(host, { all: true, verbatim: true });
    if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
      throw new Error('ডোমেইনটি নিরাপদ পাবলিক IP-তে নির্দেশ করে না।');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('পাবলিক')) throw err;
    throw new Error(`ডোমেইন (${host}) খুঁজে পাওয়া যায়নি বা সংযোগ ব্যর্থ হয়েছে।`);
  }

  return parsed;
}

function parseRobotsAndCheck(robotsTxt: string, pathname: string): boolean {
  const lines = robotsTxt.split(/\r?\n/);
  let currentGroupMatches = false;
  let specificAgentFound = false;
  const specificRules: Array<{ allow: boolean; path: string }> = [];
  const wildcardRules: Array<{ allow: boolean; path: string }> = [];
  let activeAgent: 'specific' | 'wildcard' | null = null;

  for (const rawLine of lines) {
    const clean = rawLine.split('#')[0].trim();
    if (!clean) continue;
    const colonIdx = clean.indexOf(':');
    if (colonIdx === -1) continue;

    const directive = clean.slice(0, colonIdx).trim().toLowerCase();
    const value = clean.slice(colonIdx + 1).trim();

    if (directive === 'user-agent') {
      const ua = value.toLowerCase();
      if (ua.includes('careerdesk')) {
        activeAgent = 'specific';
        specificAgentFound = true;
        currentGroupMatches = true;
      } else if (ua === '*') {
        activeAgent = 'wildcard';
        currentGroupMatches = true;
      } else {
        activeAgent = null;
        currentGroupMatches = false;
      }
      continue;
    }

    if (!currentGroupMatches || !activeAgent) continue;
    if ((directive === 'disallow' || directive === 'allow') && value) {
      const bucket = activeAgent === 'specific' ? specificRules : wildcardRules;
      bucket.push({ allow: directive === 'allow', path: value });
    }
  }

  const rules = specificAgentFound ? specificRules : wildcardRules;
  let bestMatch: { allow: boolean; len: number } | null = null;

  for (const rule of rules) {
    const normalizedRule = rule.path.replace(/\*.*$/, '');
    if (!normalizedRule) continue;
    if (pathname.startsWith(normalizedRule)) {
      if (!bestMatch || normalizedRule.length > bestMatch.len) {
        bestMatch = { allow: rule.allow, len: normalizedRule.length };
      }
    }
  }

  return bestMatch ? bestMatch.allow : true;
}

export async function checkRobotsTxtPermission(
  targetUrl: string,
  respectRobots: boolean,
): Promise<{ allowed: boolean; reason: string }> {
  if (!respectRobots) {
    return { allowed: true, reason: 'Robots check disabled by source config' };
  }

  const parsed = await assertSafePublicHttpUrl(targetUrl);
  const origin = parsed.origin;
  const cached = robotsCache.get(origin);
  let robotsText: string | null = cached?.text ?? null;

  if (!cached || Date.now() - cached.fetchedAt > 15 * 60_000) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(`${origin}/robots.txt`, {
        headers: { 'User-Agent': BOT_USER_AGENT },
        signal: controller.signal,
        redirect: 'follow',
      });
      clearTimeout(timer);
      robotsText = res.ok ? await res.text() : null;
    } catch {
      robotsText = null;
    }
    robotsCache.set(origin, { fetchedAt: Date.now(), text: robotsText });
  }

  if (!robotsText) {
    return { allowed: true, reason: 'robots.txt not present or unreadable' };
  }

  const allowed = parseRobotsAndCheck(robotsText, parsed.pathname || '/');
  return {
    allowed,
    reason: allowed
      ? 'Allowed by robots.txt'
      : `Disallowed by ${origin}/robots.txt for path ${parsed.pathname}`,
  };
}

export function detectProtectionOrLoginWall(
  status: number,
  finalUrl: string,
  bodyLower: string,
): { blocked: boolean; reason: string } {
  if (status === 401 || status === 403) {
    return {
      blocked: true,
      reason: `ওয়েবসাইটটি HTTP ${status} অ্যাক্সেস সীমাবদ্ধতা দেখিয়েছে। কোনো বাইপাস চেষ্টা না করে এড়িয়ে যাওয়া হয়েছে।`,
    };
  }
  if (status === 429) {
    return {
      blocked: true,
      reason: 'রেট লিমিট (HTTP 429) সক্রিয় রয়েছে। পরে আবার চেষ্টা করা হবে।',
    };
  }
  if (
    bodyLower.includes('g-recaptcha') ||
    bodyLower.includes('hcaptcha') ||
    bodyLower.includes('cf-turnstile') ||
    bodyLower.includes('attention required! | cloudflare') ||
    bodyLower.includes('just a moment...') ||
    bodyLower.includes('verify you are human')
  ) {
    return {
      blocked: true,
      reason: 'CAPTCHA বা Anti-Bot Protection শনাক্ত হওয়ায় সাইটটি স্কিপ করা হয়েছে।',
    };
  }

  const urlLower = finalUrl.toLowerCase();
  if (
    (urlLower.includes('/login') || urlLower.includes('/signin')) &&
    bodyLower.includes('type="password"')
  ) {
    return {
      blocked: true,
      reason: 'Login Protection শনাক্ত হওয়ায় স্কিপ করা হয়েছে।',
    };
  }

  return { blocked: false, reason: '' };
}

export async function politeFetch(
  rawUrl: string,
  options: { timeoutMs?: number; retries?: number; accept?: string } = {},
): Promise<{
  ok: boolean;
  status: number;
  finalUrl: string;
  contentType: string;
  buffer: Buffer;
}> {
  const timeoutMs = options.timeoutMs ?? 15000;
  const maxRetries = options.retries ?? 1;
  const parsed = await assertSafePublicHttpUrl(rawUrl);

  // Polite per-host rate limiting (minimum 800ms gap)
  const lastAt = hostLastFetch.get(parsed.host) ?? 0;
  const gap = Date.now() - lastAt;
  if (gap < 800) {
    await new Promise((resolve) => setTimeout(resolve, 800 - gap));
  }
  hostLastFetch.set(parsed.host, Date.now());

  let lastErr: Error | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(parsed.toString(), {
        headers: {
          'User-Agent': BOT_USER_AGENT,
          Accept:
            options.accept ??
            'text/html,application/xhtml+xml,application/xml,application/json,application/pdf,image/*;q=0.9,*/*;q=0.8',
          'Accept-Language': 'bn-BD,bn;q=0.9,en-US;q=0.8,en;q=0.7',
        },
        signal: controller.signal,
        redirect: 'follow',
      });
      clearTimeout(timer);

      if (res.url && res.url !== parsed.toString()) {
        await assertSafePublicHttpUrl(res.url);
      }

      const arrayBuf = await res.arrayBuffer();
      if (arrayBuf.byteLength > 15 * 1024 * 1024) {
        throw new Error('ফাইলের আকার ১৫ মেগাবাইটের বেশি হওয়ায় প্রসেস করা যায়নি।');
      }

      if (res.status >= 500 && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
        continue;
      }

      return {
        ok: res.ok,
        status: res.status,
        finalUrl: res.url || parsed.toString(),
        contentType: (res.headers.get('content-type') ?? '').toLowerCase(),
        buffer: Buffer.from(arrayBuf),
      };
    } catch (err) {
      clearTimeout(timer);
      lastErr = err instanceof Error ? err : new Error('Network fetch error');
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
        continue;
      }
    }
  }

  throw lastErr ?? new Error('উৎসের সাথে সংযোগ ব্যর্থ হয়েছে।');
}
