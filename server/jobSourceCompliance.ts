import dns from 'node:dns/promises';
import net from 'node:net';

const BOT_USER_AGENT =
  'CareerDeskBot/1.0 (+https://careerdesk.app; Public Job Circular Aggregator; respects robots.txt)';

const robotsCache = new Map<string, { fetchedAt: number; text: string | null }>();
const hostLastFetch = new Map<string, number>();

function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (!ip) return true;

  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b, c] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // Link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
    if (a === 192 && b === 168) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a === 198 && b === 51 && c === 100) return true;
    if (a === 203 && b === 0 && c === 113) return true;
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(ip)) {
    if (ip.includes('%')) return true;
    if (ip === '::1' || ip === '::' || ip === '0:0:0:0:0:0:0:1' || ip === '0:0:0:0:0:0:0:0') {
      return true;
    }
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // ULA fc00::/7
    if (/^fe[89ab][0-9a-f]:/.test(ip) || /^fe[cdef][0-9a-f]:/.test(ip)) return true; // link/site-local
    if (ip.startsWith('ff')) return true; // multicast
    if (ip.startsWith('2001:db8:') || ip.startsWith('2001:0db8:') || ip.startsWith('100::')) {
      return true;
    }
    if (ip.startsWith('::ffff:')) {
      const mapped = ip.slice(7);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIp(mapped);
      const hexParts = mapped.split(':');
      if (hexParts.length === 2 && hexParts.every((p) => /^[0-9a-f]{1,4}$/.test(p))) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        return isPrivateOrReservedIp(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`);
      }
      return true;
    }
    if (ip.startsWith('64:ff9b:')) return true;
    return false;
  }

  return true;
}

/**
 * Validates that a URL is a public http/https URL and does not resolve to
 * loopback, link-local metadata, or private network addresses.
 */
export async function assertSafePublicHttpUrl(rawUrl: string): Promise<URL> {
  if (!rawUrl || rawUrl.length > 2048) {
    throw new Error('অবৈধ URL ফরম্যাট।');
  }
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

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host === 'localhost.localdomain' ||
    host === 'ip6-localhost' ||
    host === 'ip6-loopback' ||
    host === 'metadata' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host.endsWith('.arpa') ||
    host.includes('%') ||
    /^\d+$/.test(host) ||
    /^0x[0-9a-f]+$/i.test(host)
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
      let robotsUrl = `${origin}/robots.txt`;
      let res: globalThis.Response | null = null;
      for (let hop = 0; hop <= 3; hop += 1) {
        await assertSafePublicHttpUrl(robotsUrl);
        res = await fetch(robotsUrl, {
          headers: { 'User-Agent': BOT_USER_AGENT },
          signal: controller.signal,
          redirect: 'manual',
        });
        if ([301, 302, 303, 307, 308].includes(res.status)) {
          await res.body?.cancel().catch(() => {});
          const loc = res.headers.get('location');
          if (!loc) break;
          robotsUrl = new URL(loc, robotsUrl).toString();
          continue;
        }
        break;
      }
      clearTimeout(timer);
      robotsText = res && res.ok ? await res.text() : null;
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
      let currentUrl = parsed.toString();
      let res: globalThis.Response | null = null;

      for (let hop = 0; hop <= 5; hop += 1) {
        await assertSafePublicHttpUrl(currentUrl);
        res = await fetch(currentUrl, {
          headers: {
            'User-Agent': BOT_USER_AGENT,
            Accept:
              options.accept ??
              'text/html,application/xhtml+xml,application/xml,application/json,application/pdf,image/*;q=0.9,*/*;q=0.8',
            'Accept-Language': 'bn-BD,bn;q=0.9,en-US;q=0.8,en;q=0.7',
          },
          signal: controller.signal,
          redirect: 'manual',
        });

        if ([301, 302, 303, 307, 308].includes(res.status)) {
          await res.body?.cancel().catch(() => {});
          const location = res.headers.get('location');
          if (!location) {
            throw new Error('রিডাইরেক্ট লিংকে Location হেডার পাওয়া যায়নি।');
          }
          currentUrl = new URL(location, currentUrl).toString();
          if (hop === 5) {
            throw new Error('অতিরিক্ত রিডাইরেক্ট থাকার কারণে সংযোগ বন্ধ করা হয়েছে।');
          }
          continue;
        }
        break;
      }

      clearTimeout(timer);
      if (!res) {
        throw new Error('উৎস থেকে কোনো রেসপন্স পাওয়া যায়নি।');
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
        finalUrl: currentUrl,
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
