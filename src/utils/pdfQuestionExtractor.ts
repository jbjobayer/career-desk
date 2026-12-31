import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PdfPagePayload } from '../services/examBankService';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Parses a human-friendly page range like "1-3, 5" into sorted 1-based unique page numbers.
 */
export function parsePageRange(raw: string, totalPages: number): number[] {
  const cleaned = raw.trim();
  if (!cleaned) {
    return Array.from({ length: Math.min(totalPages, 15) }, (_, i) => i + 1);
  }
  const set = new Set<number>();
  const parts = cleaned.split(',');
  for (const part of parts) {
    const token = part.trim();
    if (!token) continue;
    const rangeMatch = token.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (rangeMatch) {
      const start = Math.max(1, Math.min(totalPages, Number(rangeMatch[1])));
      const end = Math.max(1, Math.min(totalPages, Number(rangeMatch[2])));
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      for (let p = lo; p <= hi; p += 1) {
        set.add(p);
      }
      continue;
    }
    const single = Number(token);
    if (Number.isInteger(single) && single >= 1 && single <= totalPages) {
      set.add(single);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

export async function getPdfPageCount(file: File): Promise<number> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  try {
    const doc = await loadingTask.promise;
    const count = doc.numPages;
    await doc.cleanup();
    return count;
  } finally {
    await loadingTask.destroy();
  }
}

export interface ExtractedPdfResult {
  pages: PdfPagePayload[];
  ocrPageCount: number;
  textPageCount: number;
  totalSelected: number;
}

/**
 * Extracts text from selected PDF pages. Any page with minimal embedded text (e.g., scanned PDFs)
 * or when forceOcr=true is rendered to a JPEG base64 image so server-side Gemini multimodal performs OCR.
 */
export async function extractPdfPagesForAi(
  file: File,
  pageNumbers: number[],
  options: { forceOcr?: boolean; onProgress?: (current: number, total: number) => void } = {},
): Promise<ExtractedPdfResult> {
  const selected = pageNumbers.slice(0, 15);
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });

  try {
    const doc = await loadingTask.promise;
    const pages: PdfPagePayload[] = [];
    let ocrPageCount = 0;
    let textPageCount = 0;

    for (let i = 0; i < selected.length; i += 1) {
      const pageNum = selected[i];
      if (pageNum < 1 || pageNum > doc.numPages) continue;
      options.onProgress?.(i + 1, selected.length);

      const page = await doc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const extractedText = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      const needsOcr = Boolean(options.forceOcr) || extractedText.length < 80;
      let imageBase64: string | undefined;

      if (needsOcr) {
        const viewport = page.getViewport({ scale: 1.35 });
        const canvas = document.createElement('canvas');
        const maxWidth = 1280;
        const scaleFactor = viewport.width > maxWidth ? maxWidth / viewport.width : 1;
        canvas.width = Math.max(1, Math.round(viewport.width * scaleFactor));
        canvas.height = Math.max(1, Math.round(viewport.height * scaleFactor));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          const renderViewport =
            scaleFactor < 1 ? page.getViewport({ scale: 1.35 * scaleFactor }) : viewport;
          await page.render({ canvasContext: ctx, viewport: renderViewport, canvas }).promise;
          const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
          imageBase64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
          ocrPageCount += 1;
        }
        canvas.width = 0;
        canvas.height = 0;
      } else {
        textPageCount += 1;
      }

      pages.push({
        pageNumber: pageNum,
        text: extractedText,
        imageBase64,
        mimeType: imageBase64 ? 'image/jpeg' : undefined,
      });

      page.cleanup();
    }

    await doc.cleanup();
    return {
      pages,
      ocrPageCount,
      textPageCount,
      totalSelected: selected.length,
    };
  } finally {
    await loadingTask.destroy();
  }
}
