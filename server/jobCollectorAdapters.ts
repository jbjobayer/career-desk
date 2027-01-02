import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import type { DiscoveredCandidate, JobSourceRow } from './jobCollectorTypes';

export function htmlToReadableText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|tr|h1|h2|h3|h4|td|th)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : ' ';
    })
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractOrganizationLogoUrl(html: string, baseUrl: string): string {
  const iconMatch =
    html.match(/<link[^>]+rel=["'][^"']*(?:icon|apple-touch-icon)[^"']*["'][^>]+href=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
  if (!iconMatch?.[1]) return '';
  try {
    return new URL(iconMatch[1].trim(), baseUrl).toString();
  } catch {
    return '';
  }
}

export function findCircularAttachmentsInHtml(
  html: string,
  pageUrl: string,
): Array<{ url: string; fileType: 'pdf' | 'image'; label: string }> {
  const out: Array<{ url: string; fileType: 'pdf' | 'image'; label: string }> = [];
  const seen = new Set<string>();

  const anchorRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of html.matchAll(anchorRegex)) {
    const href = (m[1] ?? '').trim();
    const label = htmlToReadableText(m[2] ?? '').slice(0, 120);
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) continue;

    let abs = '';
    try {
      abs = new URL(href, pageUrl).toString();
    } catch {
      continue;
    }

    if (/\.pdf(\?|$)/i.test(abs) && !seen.has(abs)) {
      seen.add(abs);
      out.push({ url: abs, fileType: 'pdf', label });
    } else if (
      /\.(png|jpe?g|webp)(\?|$)/i.test(abs) &&
      /(circular|notice|job|recruit|বিজ্ঞপ্তি|নিয়োগ|নিয়োগ|ad|banner)/i.test(`${abs} ${label}`) &&
      !seen.has(abs)
    ) {
      seen.add(abs);
      out.push({ url: abs, fileType: 'image', label });
    }
  }

  // Also inspect embedded <iframe>/<embed> PDFs or circular images
  const embedRegex = /<(?:iframe|embed|img)[^>]+src=["']([^"']+)["'][^>]*>/gi;
  for (const m of html.matchAll(embedRegex)) {
    const src = (m[1] ?? '').trim();
    if (!src || src.startsWith('data:')) continue;
    let abs = '';
    try {
      abs = new URL(src, pageUrl).toString();
    } catch {
      continue;
    }
    if (/\.pdf(\?|$)/i.test(abs) && !seen.has(abs)) {
      seen.add(abs);
      out.push({ url: abs, fileType: 'pdf', label: 'Embedded PDF' });
    } else if (
      /\.(png|jpe?g|webp)(\?|$)/i.test(abs) &&
      /(circular|notice|recruit|নিয়োগ|বিজ্ঞপ্তি)/i.test(abs) &&
      !seen.has(abs)
    ) {
      seen.add(abs);
      out.push({ url: abs, fileType: 'image', label: 'Circular Image' });
    }
  }

  return out.slice(0, 4);
}

function scoreCandidateRelevance(url: string, title: string, hints: string[]): number {
  const combined = `${url} ${title}`.toLowerCase();
  let score = 0;

  if (/\.pdf(\?|$)/i.test(url)) score += 6;
  if (/(circular|recruitment|vacancy|career|job|notice|নিয়োগ|নিয়োগ|বিজ্ঞপ্তি|চাকরি)/i.test(combined)) {
    score += 5;
  }
  if (/(bcs|teletalk|admit|exam|bank|officer|assistant|lecturer|প্রজ্ঞাপন)/i.test(combined)) {
    score += 3;
  }
  for (const h of hints) {
    if (h && combined.includes(h.toLowerCase())) score += 2;
  }
  if (/(facebook\.com|twitter\.com|youtube\.com|instagram\.com|linkedin\.com|login|signin|privacy|terms|contact)/i.test(combined)) {
    score -= 10;
  }
  return score;
}

function resolveAllowedDomains(source: JobSourceRow): string[] {
  const out = new Set<string>();
  const rawDomains = source.config?.official_domains;
  if (Array.isArray(rawDomains)) {
    for (const d of rawDomains) {
      if (typeof d !== 'string') continue;
      const clean = d.trim().toLowerCase().replace(/^\*\./, '');
      if (clean && !clean.includes('/')) {
        out.add(clean);
      }
    }
  }
  if (out.size === 0) {
    for (const u of [source.base_url, source.feed_url]) {
      if (!u) continue;
      try {
        const host = new URL(u).hostname.toLowerCase().replace(/^www\./, '');
        if (host) out.add(host);
      } catch {
        // ignore
      }
    }
  }
  return Array.from(out);
}

function isUrlWithinAllowedDomains(rawUrl: string, allowedDomains: string[]): boolean {
  if (allowedDomains.length === 0) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    return allowedDomains.some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}

export function discoverCandidatesFromPayload(
  source: JobSourceRow,
  bodyText: string,
  fetchedUrl: string,
): DiscoveredCandidate[] {
  const allowedDomains = resolveAllowedDomains(source);
  const hints = Array.isArray(source.config?.link_hints)
    ? (source.config.link_hints as unknown[]).map((x) => String(x))
    : [];

  // 1. JSON API adapter
  if (source.source_type === 'api') {
    try {
      const parsed = JSON.parse(bodyText) as unknown;
      const items = Array.isArray(parsed)
        ? parsed
        : Array.isArray((parsed as { jobs?: unknown[] })?.jobs)
          ? (parsed as { jobs: unknown[] }).jobs
          : Array.isArray((parsed as { data?: unknown[] })?.data)
            ? (parsed as { data: unknown[] }).data
            : Array.isArray((parsed as { circulars?: unknown[] })?.circulars)
              ? (parsed as { circulars: unknown[] }).circulars
              : [];

      const out: DiscoveredCandidate[] = [];
      for (const raw of items.slice(0, 15)) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        const rawUrl = String(item.url ?? item.link ?? item.circular_url ?? item.pdf_url ?? '').trim();
        if (!rawUrl) continue;
        let abs = '';
        try {
          abs = new URL(rawUrl, fetchedUrl).toString();
        } catch {
          continue;
        }
        if (!isUrlWithinAllowedDomains(abs, allowedDomains)) continue;
        out.push({
          url: abs,
          titleHint: String(item.title ?? item.post_title ?? item.name ?? '').trim(),
          publishedHint: String(item.published_at ?? item.date ?? item.pubDate ?? '').trim(),
          fileTypeHint: /\.pdf(\?|$)/i.test(abs) ? 'pdf' : 'html',
        });
      }
      return out;
    } catch {
      return [];
    }
  }

  // 2. RSS / Atom XML adapter
  if (source.source_type === 'rss') {
    const out: DiscoveredCandidate[] = [];
    const seen = new Set<string>();
    const itemMatches = bodyText.matchAll(/<(?:item|entry)[\s\S]*?<\/(?:item|entry)>/gi);
    for (const blockMatch of itemMatches) {
      const block = blockMatch[0];
      const linkMatch =
        block.match(/<link[^>]*href=["']([^"']+)["']/i) ??
        block.match(/<link[^>]*>([^<]+)<\/link>/i);
      const titleMatch = block.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
      const dateMatch = block.match(/<(?:pubDate|published|updated)>([^<]+)<\/(?:pubDate|published|updated)>/i);
      const rawUrl = (linkMatch?.[1] ?? '').trim();
      if (!rawUrl) continue;
      let abs = '';
      try {
        abs = new URL(rawUrl, fetchedUrl).toString();
      } catch {
        continue;
      }
      if (!isUrlWithinAllowedDomains(abs, allowedDomains)) continue;
      if (seen.has(abs)) continue;
      seen.add(abs);
      out.push({
        url: abs,
        titleHint: (titleMatch?.[1] ?? '').replace(/<[^>]+>/g, '').trim(),
        publishedHint: (dateMatch?.[1] ?? '').trim(),
        fileTypeHint: /\.pdf(\?|$)/i.test(abs) ? 'pdf' : 'html',
      });
    }
    return out.slice(0, 12);
  }

  // 3. Sitemap XML adapter
  if (source.source_type === 'sitemap') {
    const out: Array<{ cand: DiscoveredCandidate; score: number }> = [];
    const seen = new Set<string>();
    for (const m of bodyText.matchAll(/<url>[\s\S]*?<loc>([^<]+)<\/loc>[\s\S]*?(?:<lastmod>([^<]+)<\/lastmod>)?[\s\S]*?<\/url>/gi)) {
      const rawUrl = (m[1] ?? '').trim();
      if (!rawUrl || seen.has(rawUrl)) continue;
      if (!isUrlWithinAllowedDomains(rawUrl, allowedDomains)) continue;
      seen.add(rawUrl);
      const score = scoreCandidateRelevance(rawUrl, '', hints);
      if (score >= 4) {
        out.push({
          cand: {
            url: rawUrl,
            titleHint: '',
            publishedHint: (m[2] ?? '').trim(),
            fileTypeHint: /\.pdf(\?|$)/i.test(rawUrl) ? 'pdf' : 'html',
          },
          score,
        });
      }
    }
    return out
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((x) => x.cand);
  }

  // 4. Public HTML notice board & career page adapter
  const logoUrl = extractOrganizationLogoUrl(bodyText, fetchedUrl);
  const scored: Array<{ cand: DiscoveredCandidate; score: number }> = [];
  const seen = new Set<string>();
  const anchorRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  for (const m of bodyText.matchAll(anchorRegex)) {
    const href = (m[1] ?? '').trim();
    const rawTitle = htmlToReadableText(m[2] ?? '').slice(0, 220);
    if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:')) {
      continue;
    }

    let abs = '';
    try {
      abs = new URL(href, fetchedUrl).toString();
    } catch {
      continue;
    }
    if (!isUrlWithinAllowedDomains(abs, allowedDomains)) continue;
    if (seen.has(abs)) continue;
    seen.add(abs);

    const idx = m.index ?? 0;
    const isGenericLink = /^(view|details|read\s*more|download|বিস্তারিত|ডাউনলোড|দেখুন)$/i.test(
      rawTitle.trim(),
    );
    const contextText = isGenericLink
      ? htmlToReadableText(
          bodyText.slice(Math.max(0, idx - 240), Math.min(bodyText.length, idx + (m[0]?.length ?? 0) + 120)),
        ).slice(0, 240)
      : '';
    const title = isGenericLink && contextText ? contextText : rawTitle;

    let score = scoreCandidateRelevance(abs, title, hints);
    if (/(\/webPost\/|\/notice|প্রভাষক|সহকারী\s*অধ্যাপক|অধ্যাপক)/i.test(`${abs} ${title}`)) {
      score += 4;
    }
    if (score >= 5) {
      const fileTypeHint = /\.pdf(\?|$)/i.test(abs)
        ? 'pdf'
        : /\.(png|jpe?g|webp)(\?|$)/i.test(abs)
          ? 'image'
          : 'html';
      scored.push({
        cand: {
          url: abs,
          titleHint: title,
          fileTypeHint,
          organizationLogoUrl: logoUrl,
        },
        score,
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 14)
    .map((x) => x.cand);
}

export interface PdfExtractionResult {
  pageCount: number;
  pageTexts: Array<{ pageNumber: number; text: string }>;
  totalTextLength: number;
  isLikelyScanned: boolean;
  pdfChunksBase64: Array<{ pageRange: string; base64: string }>;
}

/**
 * Extracts text per page from a PDF buffer using pdfjs-dist,
 * and if the PDF is scanned/image-based (or sparse text), splits large PDFs
 * into <= 8 page chunks via pdf-lib for accurate multimodal Gemini OCR.
 */
export async function extractPdfPagesOnServer(pdfBuffer: Buffer): Promise<PdfExtractionResult> {
  let pageCount = 1;
  const pageTexts: Array<{ pageNumber: number; text: string }> = [];
  let totalTextLength = 0;

  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const standardFontDataUrl = path.resolve(
      process.cwd(),
      'node_modules/pdfjs-dist/standard_fonts/',
    );
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(pdfBuffer),
      useSystemFonts: true,
      disableFontFace: true,
      standardFontDataUrl,
    });
    const doc = await loadingTask.promise;
    pageCount = doc.numPages;

    const maxTextPages = Math.min(doc.numPages, 24);
    for (let i = 1; i <= maxTextPages; i += 1) {
      const page = await doc.getPage(i);
      const textContent = await page.getTextContent();
      const pageStr = textContent.items
        .map((item) => ('str' in item ? String(item.str) : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      pageTexts.push({ pageNumber: i, text: pageStr });
      totalTextLength += pageStr.length;
    }
    await loadingTask.destroy();
  } catch {
    // Fallback to pdf-lib page count + multimodal PDF OCR
    try {
      const loaded = await PDFDocument.load(pdfBuffer, { ignoreEncryption: true });
      pageCount = loaded.getPageCount();
    } catch {
      pageCount = 1;
    }
  }

  const avgCharsPerPage = totalTextLength / Math.max(1, pageTexts.length || pageCount);
  const isLikelyScanned = totalTextLength < 160 || avgCharsPerPage < 90;

  const pdfChunksBase64: Array<{ pageRange: string; base64: string }> = [];
  if (isLikelyScanned || pageCount <= 8) {
    try {
      const srcDoc = await PDFDocument.load(pdfBuffer, { ignoreEncryption: true });
      const total = srcDoc.getPageCount();
      pageCount = total;

      if (total <= 8 && pdfBuffer.byteLength <= 7_500_000) {
        pdfChunksBase64.push({
          pageRange: `1-${total}`,
          base64: pdfBuffer.toString('base64'),
        });
      } else {
        // Process large scanned PDFs page-by-page in chunks of 4 pages (up to first 16 pages)
        const limitPages = Math.min(total, 16);
        const chunkSize = 4;
        for (let start = 0; start < limitPages; start += chunkSize) {
          const end = Math.min(limitPages, start + chunkSize);
          const subDoc = await PDFDocument.create();
          const indices = Array.from({ length: end - start }, (_, idx) => start + idx);
          const copied = await subDoc.copyPages(srcDoc, indices);
          copied.forEach((p) => subDoc.addPage(p));
          const subBytes = await subDoc.save();
          if (subBytes.byteLength <= 7_500_000) {
            pdfChunksBase64.push({
              pageRange: `${start + 1}-${end}`,
              base64: Buffer.from(subBytes).toString('base64'),
            });
          }
        }
      }
    } catch {
      if (pdfBuffer.byteLength <= 7_500_000) {
        pdfChunksBase64.push({
          pageRange: `1-${pageCount}`,
          base64: pdfBuffer.toString('base64'),
        });
      }
    }
  }

  return {
    pageCount,
    pageTexts,
    totalTextLength,
    isLikelyScanned,
    pdfChunksBase64,
  };
}
