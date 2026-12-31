import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { pdfjsLib } from './pdfUtils';

export interface RenderedPdfPageInfo {
  pageNumber: number;
  width: number;
  height: number;
  dataUrl: string;
}

export function parsePageRangeExpression(expr: string, maxPages: number): number[] {
  const cleaned = expr.trim();
  if (!cleaned) return [];
  const chosen: number[] = [];
  const seen = new Set<number>();

  for (const part of cleaned.split(',')) {
    const token = part.trim();
    if (!token) continue;
    if (token.includes('-')) {
      const [rawStart, rawEnd] = token.split('-').map((s) => Number(s.trim()));
      if (!Number.isInteger(rawStart) || !Number.isInteger(rawEnd)) continue;
      const start = Math.max(1, Math.min(maxPages, rawStart));
      const end = Math.max(1, Math.min(maxPages, rawEnd));
      const step = start <= end ? 1 : -1;
      for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
        if (!seen.has(p)) {
          seen.add(p);
          chosen.push(p);
        }
      }
    } else {
      const num = Number(token);
      if (Number.isInteger(num) && num >= 1 && num <= maxPages && !seen.has(num)) {
        seen.add(num);
        chosen.push(num);
      }
    }
  }
  return chosen;
}

export async function mergePdfFiles(files: File[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const doc = await PDFDocument.load(bytes);
    const copied = await merged.copyPages(doc, doc.getPageIndices());
    for (const page of copied) {
      merged.addPage(page);
    }
  }
  return merged.save();
}

export async function exportPdfSelectedPages(
  file: File,
  oneBasedPages: number[],
): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const max = src.getPageCount();
  const validIndices = oneBasedPages
    .filter((p) => Number.isInteger(p) && p >= 1 && p <= max)
    .map((p) => p - 1);
  if (validIndices.length === 0) {
    throw new Error('No valid pages selected.');
  }
  const copied = await out.copyPages(src, validIndices);
  for (const p of copied) out.addPage(p);
  return out.save();
}

export async function splitPdfIntoChunks(
  file: File,
  rangeGroups: string[],
): Promise<{ label: string; bytes: Uint8Array }[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const src = await PDFDocument.load(bytes);
  const total = src.getPageCount();
  const outputs: { label: string; bytes: Uint8Array }[] = [];

  for (const group of rangeGroups) {
    const pages = parsePageRangeExpression(group, total);
    if (pages.length === 0) continue;
    const out = await PDFDocument.create();
    const copied = await out.copyPages(
      src,
      pages.map((p) => p - 1),
    );
    for (const p of copied) out.addPage(p);
    outputs.push({
      label: group.replace(/\s+/g, ''),
      bytes: await out.save(),
    });
  }
  return outputs;
}

export async function compressPdfDocument(
  file: File,
  mode: 'structure' | 'raster',
  opts: { quality: number; scale: number; onProgress?: (pct: number) => void },
): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (mode === 'structure') {
    opts.onProgress?.(40);
    const doc = await PDFDocument.load(bytes);
    const out = await doc.save({ useObjectStreams: true });
    opts.onProgress?.(100);
    return out;
  }

  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  const outDoc = await PDFDocument.create();

  try {
    const total = pdf.numPages;
    for (let p = 1; p <= total; p += 1) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: opts.scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, canvas, viewport }).promise;

      const jpgBytes = await new Promise<Uint8Array>((resolve, reject) => {
        canvas.toBlob(
          async (blob) => {
            if (!blob) return reject(new Error('Failed to encode PDF page'));
            resolve(new Uint8Array(await blob.arrayBuffer()));
          },
          'image/jpeg',
          opts.quality,
        );
      });

      const embedded = await outDoc.embedJpg(jpgBytes);
      const origViewport = page.getViewport({ scale: 1 });
      const newPage = outDoc.addPage([origViewport.width, origViewport.height]);
      newPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: origViewport.width,
        height: origViewport.height,
      });

      page.cleanup();
      opts.onProgress?.(Math.round((p / total) * 100));
    }
    return await outDoc.save({ useObjectStreams: true });
  } finally {
    try {
      await pdf.cleanup();
      await loadingTask.destroy();
    } catch {
      // ignore
    }
  }
}

export async function rotatePdfDocument(
  file: File,
  rotationDeg: 90 | 180 | 270,
  targetPages?: number[],
): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages();
  const targetSet = targetPages && targetPages.length > 0 ? new Set(targetPages) : null;

  pages.forEach((page, idx) => {
    if (targetSet && !targetSet.has(idx + 1)) return;
    const current = page.getRotation().angle;
    page.setRotation(degrees((current + rotationDeg) % 360));
  });
  return doc.save();
}

export async function addPageNumbersToPdf(
  file: File,
  opts: {
    position: 'bottom-center' | 'bottom-right' | 'top-right';
    format: 'number' | 'page-of' | 'dash';
    startFrom: number;
  },
): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();
  const total = pages.length;

  pages.forEach((page, idx) => {
    const num = idx + opts.startFrom;
    const label =
      opts.format === 'page-of'
        ? `Page ${num} of ${total + opts.startFrom - 1}`
        : opts.format === 'dash'
          ? `- ${num} -`
          : `${num}`;
    const { width, height } = page.getSize();
    const fontSize = 11;
    const textWidth = font.widthOfTextAtSize(label, fontSize);
    const x =
      opts.position === 'bottom-center'
        ? (width - textWidth) / 2
        : width - textWidth - 28;
    const y = opts.position === 'top-right' ? height - 28 : 22;

    page.drawText(label, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(0.2, 0.25, 0.35),
    });
  });

  return doc.save();
}

export async function addWatermarkToPdf(
  file: File,
  opts: { text: string; opacity: number; fontSize: number; angleDeg: number },
): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const text = opts.text.trim() || 'CONFIDENTIAL';

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const textW = font.widthOfTextAtSize(text, opts.fontSize);
    page.drawText(text, {
      x: Math.max(20, (width - textW * 0.7) / 2),
      y: height / 2,
      size: opts.fontSize,
      font,
      color: rgb(0.4, 0.45, 0.55),
      opacity: Math.max(0.05, Math.min(0.85, opts.opacity)),
      rotate: degrees(opts.angleDeg),
    });
  }
  return doc.save();
}

export async function cropPdfMargins(
  file: File,
  marginsPct: { top: number; right: number; bottom: number; left: number },
): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await PDFDocument.load(bytes);
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const leftPt = (Math.max(0, Math.min(40, marginsPct.left)) / 100) * width;
    const rightPt = (Math.max(0, Math.min(40, marginsPct.right)) / 100) * width;
    const bottomPt = (Math.max(0, Math.min(40, marginsPct.bottom)) / 100) * height;
    const topPt = (Math.max(0, Math.min(40, marginsPct.top)) / 100) * height;
    const cropW = Math.max(40, width - leftPt - rightPt);
    const cropH = Math.max(40, height - bottomPt - topPt);
    page.setCropBox(leftPt, bottomPt, cropW, cropH);
  }
  return doc.save();
}

export interface PdfHighlightRect {
  pageNumber: number; // 1-based
  xNorm: number; // 0..1 from left
  yNorm: number; // 0..1 from top
  wNorm: number;
  hNorm: number;
  color: 'yellow' | 'green' | 'pink';
}

export async function applyHighlightsToPdf(
  file: File,
  highlights: PdfHighlightRect[],
): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages();

  for (const hl of highlights) {
    const page = pages[hl.pageNumber - 1];
    if (!page) continue;
    const { width, height } = page.getSize();
    const rectW = hl.wNorm * width;
    const rectH = hl.hNorm * height;
    const x = hl.xNorm * width;
    const y = height - (hl.yNorm + hl.hNorm) * height;

    const color =
      hl.color === 'green'
        ? rgb(0.55, 0.95, 0.55)
        : hl.color === 'pink'
          ? rgb(0.98, 0.65, 0.8)
          : rgb(1, 0.92, 0.25);

    page.drawRectangle({
      x,
      y,
      width: rectW,
      height: rectH,
      color,
      opacity: 0.42,
    });
  }
  return doc.save();
}

export async function embedSignatureInPdf(
  file: File,
  signaturePngDataUrl: string,
  placement: {
    pageNumber: number;
    xNorm: number;
    yNorm: number;
    widthNorm: number;
  },
): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages();
  const page = pages[Math.max(0, Math.min(pages.length - 1, placement.pageNumber - 1))];

  const res = await fetch(signaturePngDataUrl);
  const sigBytes = new Uint8Array(await res.arrayBuffer());
  const sigImg = signaturePngDataUrl.includes('image/jpeg')
    ? await doc.embedJpg(sigBytes)
    : await doc.embedPng(sigBytes);

  const { width, height } = page.getSize();
  const drawW = Math.max(40, placement.widthNorm * width);
  const drawH = drawW * (sigImg.height / Math.max(1, sigImg.width));
  const x = placement.xNorm * width;
  const y = height - placement.yNorm * height - drawH;

  page.drawImage(sigImg, { x, y, width: drawW, height: drawH });
  return doc.save();
}

/**
 * Unlocks an encrypted PDF when the authorized user supplies the valid password.
 */
export async function unlockAuthorizedPdf(
  file: File,
  password: string,
  onProgress?: (pct: number) => void,
): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: bytes, password });
  const pdf = await loadingTask.promise;
  const outDoc = await PDFDocument.create();

  try {
    const total = pdf.numPages;
    for (let p = 1; p <= total; p += 1) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, canvas, viewport }).promise;

      const jpgBytes = await new Promise<Uint8Array>((resolve, reject) => {
        canvas.toBlob(
          async (blob) => {
            if (!blob) return reject(new Error('Failed to render unlocked page'));
            resolve(new Uint8Array(await blob.arrayBuffer()));
          },
          'image/jpeg',
          0.92,
        );
      });

      const img = await outDoc.embedJpg(jpgBytes);
      const origVp = page.getViewport({ scale: 1 });
      const outPage = outDoc.addPage([origVp.width, origVp.height]);
      outPage.drawImage(img, { x: 0, y: 0, width: origVp.width, height: origVp.height });
      page.cleanup();
      onProgress?.(Math.round((p / total) * 100));
    }
    return await outDoc.save();
  } finally {
    try {
      await pdf.cleanup();
      await loadingTask.destroy();
    } catch {
      // ignore
    }
  }
}

export async function createPrintLayoutPdf(
  file: File,
  pagesPerSheet: 2 | 4,
  orientation: 'portrait' | 'landscape',
): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();

  const sheetW = orientation === 'landscape' ? 841.89 : 595.28;
  const sheetH = orientation === 'landscape' ? 595.28 : 841.89;
  const cols = pagesPerSheet === 4 ? 2 : orientation === 'landscape' ? 2 : 1;
  const rows = pagesPerSheet === 4 ? 2 : orientation === 'landscape' ? 1 : 2;
  const margin = 20;
  const gap = 14;
  const cellW = (sheetW - margin * 2 - (cols - 1) * gap) / cols;
  const cellH = (sheetH - margin * 2 - (rows - 1) * gap) / rows;

  const total = src.getPageCount();
  const embeddedPages = await out.embedPages(src.getPages());

  for (let i = 0; i < total; i += pagesPerSheet) {
    const sheet = out.addPage([sheetW, sheetH]);
    for (let slot = 0; slot < pagesPerSheet; slot += 1) {
      const ep = embeddedPages[i + slot];
      if (!ep) break;
      const col = slot % cols;
      const row = Math.floor(slot / cols);
      const scale = Math.min(cellW / ep.width, cellH / ep.height);
      const drawW = ep.width * scale;
      const drawH = ep.height * scale;
      const x = margin + col * (cellW + gap) + (cellW - drawW) / 2;
      const y = sheetH - margin - (row + 1) * cellH - row * gap + (cellH - drawH) / 2;
      sheet.drawPage(ep, { x, y, width: drawW, height: drawH });
    }
  }

  return out.save();
}

export async function imagesToPdfDocument(
  blobsOrFiles: Blob[],
  opts: { pageSize: 'a4' | 'fit'; marginPt: number; onProgress?: (pct: number) => void },
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < blobsOrFiles.length; i += 1) {
    const item = blobsOrFiles[i];
    const mime = item.type.toLowerCase();
    let embedded;

    if (mime === 'image/jpeg' || mime === 'image/jpg') {
      const arr = new Uint8Array(await item.arrayBuffer());
      embedded = await doc.embedJpg(arr);
    } else if (mime === 'image/png') {
      const arr = new Uint8Array(await item.arrayBuffer());
      embedded = await doc.embedPng(arr);
    } else {
      // Convert WebP/other browser image formats cleanly via canvas
      const url = URL.createObjectURL(item);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Unsupported image'));
          el.src = url;
        });
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext('2d')!.drawImage(img, 0, 0);
        const pngArr = await new Promise<Uint8Array>((resolve, reject) => {
          canvas.toBlob(
            async (b) => {
              if (!b) return reject(new Error('Conversion failed'));
              resolve(new Uint8Array(await b.arrayBuffer()));
            },
            'image/png',
            1,
          );
        });
        embedded = await doc.embedPng(pngArr);
      } finally {
        URL.revokeObjectURL(url);
      }
    }

    if (opts.pageSize === 'fit') {
      const pW = embedded.width + opts.marginPt * 2;
      const pH = embedded.height + opts.marginPt * 2;
      const page = doc.addPage([pW, pH]);
      page.drawImage(embedded, {
        x: opts.marginPt,
        y: opts.marginPt,
        width: embedded.width,
        height: embedded.height,
      });
    } else {
      const a4W = 595.28;
      const a4H = 841.89;
      const landscape = embedded.width > embedded.height * 1.15;
      const pW = landscape ? a4H : a4W;
      const pH = landscape ? a4W : a4H;
      const availW = pW - opts.marginPt * 2;
      const availH = pH - opts.marginPt * 2;
      const scale = Math.min(availW / embedded.width, availH / embedded.height);
      const drawW = embedded.width * scale;
      const drawH = embedded.height * scale;
      const page = doc.addPage([pW, pH]);
      page.drawImage(embedded, {
        x: (pW - drawW) / 2,
        y: (pH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
    opts.onProgress?.(Math.round(((i + 1) / blobsOrFiles.length) * 100));
  }
  return doc.save();
}

export async function renderPdfPagesToImages(
  file: File,
  opts: {
    scale: number;
    format: 'image/png' | 'image/jpeg';
    maxPages?: number;
    onProgress?: (pct: number) => void;
  },
): Promise<RenderedPdfPageInfo[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  const results: RenderedPdfPageInfo[] = [];

  try {
    const limit = Math.min(pdf.numPages, opts.maxPages ?? pdf.numPages);
    for (let p = 1; p <= limit; p += 1) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: opts.scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, canvas, viewport }).promise;
      results.push({
        pageNumber: p,
        width: canvas.width,
        height: canvas.height,
        dataUrl: canvas.toDataURL(opts.format, 0.92),
      });
      page.cleanup();
      opts.onProgress?.(Math.round((p / limit) * 100));
    }
    return results;
  } finally {
    try {
      await pdf.cleanup();
      await loadingTask.destroy();
    } catch {
      // ignore
    }
  }
}

export async function extractTextFromPdfPages(
  file: File,
  onProgress?: (pct: number) => void,
): Promise<{ pageCount: number; pages: { pageNumber: number; text: string }[]; fullText: string }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  const pages: { pageNumber: number; text: string }[] = [];

  try {
    const total = pdf.numPages;
    for (let p = 1; p <= total; p += 1) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const strings = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/[ \t]+/g, ' ')
        .trim();
      pages.push({ pageNumber: p, text: strings });
      page.cleanup();
      onProgress?.(Math.round((p / total) * 100));
    }
    const fullText = pages
      .map((p) => (p.text ? `--- Page ${p.pageNumber} ---\n${p.text}` : ''))
      .filter(Boolean)
      .join('\n\n');
    return { pageCount: total, pages, fullText };
  } finally {
    try {
      await pdf.cleanup();
      await loadingTask.destroy();
    } catch {
      // ignore
    }
  }
}
