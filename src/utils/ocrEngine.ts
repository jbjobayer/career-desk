import { createWorker, type ImageLike } from 'tesseract.js';
import { pdfjsLib } from './pdfUtils';

export type OcrLanguageCode = 'ben' | 'eng' | 'ara' | 'ben+eng';

export interface OcrProgressUpdate {
  status: string;
  progress: number; // 0..100
  page?: number;
  totalPages?: number;
}

export interface OcrRunResult {
  text: string;
  confidence: number;
  tableRows: string[][];
}

function parseTsvIntoTableRows(tsv: string | null): string[][] {
  if (!tsv) return [];
  const lines = tsv.split(/\r?\n/).slice(1);
  interface WordBox {
    left: number;
    top: number;
    width: number;
    height: number;
    text: string;
  }
  const words: WordBox[] = [];

  for (const line of lines) {
    const cols = line.split('\t');
    if (cols.length < 12) continue;
    const level = Number(cols[0]);
    const text = (cols[11] ?? '').trim();
    if (level !== 5 || !text) continue;
    const left = Number(cols[6]) || 0;
    const top = Number(cols[7]) || 0;
    const width = Number(cols[8]) || 0;
    const height = Number(cols[9]) || 0;
    words.push({ left, top, width, height, text });
  }

  if (words.length === 0) return [];

  // Sort by vertical position, cluster into visual rows
  words.sort((a, b) => a.top - b.top || a.left - b.left);
  const avgHeight =
    words.reduce((sum, w) => sum + Math.max(10, w.height), 0) / words.length;
  const rowTolerance = Math.max(10, avgHeight * 0.65);

  const rowClusters: WordBox[][] = [];
  for (const word of words) {
    const lastRow = rowClusters[rowClusters.length - 1];
    if (!lastRow) {
      rowClusters.push([word]);
      continue;
    }
    const rowTopAvg =
      lastRow.reduce((s, item) => s + item.top, 0) / lastRow.length;
    if (Math.abs(word.top - rowTopAvg) <= rowTolerance) {
      lastRow.push(word);
    } else {
      rowClusters.push([word]);
    }
  }

  // Split words inside each row into columns when horizontal gap exceeds space threshold
  const gapThreshold = Math.max(22, avgHeight * 1.35);
  const table: string[][] = [];

  for (const row of rowClusters) {
    row.sort((a, b) => a.left - b.left);
    const cells: string[] = [];
    let currentCell = row[0].text;
    let prevRight = row[0].left + row[0].width;

    for (let i = 1; i < row.length; i += 1) {
      const word = row[i];
      const gap = word.left - prevRight;
      if (gap > gapThreshold) {
        cells.push(currentCell.trim());
        currentCell = word.text;
      } else {
        currentCell += ` ${word.text}`;
      }
      prevRight = Math.max(prevRight, word.left + word.width);
    }
    cells.push(currentCell.trim());
    if (cells.some(Boolean)) {
      table.push(cells);
    }
  }

  return table;
}

export async function runImageOcr(
  image: ImageLike,
  lang: OcrLanguageCode,
  options?: {
    extractTable?: boolean;
    onProgress?: (update: OcrProgressUpdate) => void;
    cancelSignal?: { cancelled: boolean };
  },
): Promise<OcrRunResult> {
  const langs = lang === 'ben+eng' ? ['ben', 'eng'] : lang;
  const worker = await createWorker(langs, 1, {
    logger: (m) => {
      if (options?.cancelSignal?.cancelled) return;
      const pct = Math.round((m.progress ?? 0) * 100);
      options?.onProgress?.({
        status: m.status || 'Recognizing…',
        progress: Math.max(0, Math.min(100, pct)),
      });
    },
  });

  try {
    if (options?.cancelSignal?.cancelled) {
      throw new Error('CANCELLED');
    }
    const res = await worker.recognize(
      image,
      {},
      { text: true, tsv: Boolean(options?.extractTable) },
    );
    if (options?.cancelSignal?.cancelled) {
      throw new Error('CANCELLED');
    }
    const tableRows = options?.extractTable ? parseTsvIntoTableRows(res.data.tsv) : [];
    return {
      text: (res.data.text ?? '').trim(),
      confidence: Math.round(res.data.confidence ?? 0),
      tableRows,
    };
  } finally {
    await worker.terminate();
  }
}

export async function runScannedPdfOcr(
  file: File,
  lang: OcrLanguageCode,
  options?: {
    maxPages?: number;
    extractTable?: boolean;
    onProgress?: (update: OcrProgressUpdate) => void;
    cancelSignal?: { cancelled: boolean };
  },
): Promise<{
  text: string;
  pageCount: number;
  processedPages: number;
  confidence: number;
  tableRows: string[][];
}> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;
  const limit = Math.min(totalPages, options?.maxPages ?? 12);

  const langs = lang === 'ben+eng' ? ['ben', 'eng'] : lang;
  let currentPageIdx = 0;

  const worker = await createWorker(langs, 1, {
    logger: (m) => {
      if (options?.cancelSignal?.cancelled) return;
      const pageBase = (Math.max(0, currentPageIdx - 1) / limit) * 100;
      const pageStep = ((m.progress ?? 0) / limit) * 100;
      options?.onProgress?.({
        status: m.status || 'Processing…',
        progress: Math.min(99, Math.round(pageBase + pageStep)),
        page: currentPageIdx || 1,
        totalPages: limit,
      });
    },
  });

  const texts: string[] = [];
  const allRows: string[][] = [];
  let confSum = 0;

  try {
    for (let p = 1; p <= limit; p += 1) {
      if (options?.cancelSignal?.cancelled) {
        throw new Error('CANCELLED');
      }
      currentPageIdx = p;
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, canvas, viewport }).promise;

      const res = await worker.recognize(
        canvas,
        {},
        { text: true, tsv: Boolean(options?.extractTable) },
      );
      page.cleanup();

      const cleaned = (res.data.text ?? '').trim();
      texts.push(`--- Page ${p} ---\n${cleaned}`);
      confSum += res.data.confidence ?? 0;

      if (options?.extractTable) {
        allRows.push(...parseTsvIntoTableRows(res.data.tsv));
      }
    }

    options?.onProgress?.({
      status: 'Completed',
      progress: 100,
      page: limit,
      totalPages: limit,
    });

    return {
      text: texts.join('\n\n'),
      pageCount: totalPages,
      processedPages: limit,
      confidence: limit > 0 ? Math.round(confSum / limit) : 0,
      tableRows: allRows,
    };
  } finally {
    await worker.terminate();
    try {
      await pdf.cleanup();
      await loadingTask.destroy();
    } catch {
      // ignore
    }
  }
}

export function tableRowsToCsv(rows: string[][]): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const safe = cell.replace(/"/g, '""');
          return /[",\n]/.test(safe) ? `"${safe}"` : safe;
        })
        .join(','),
    )
    .join('\n');
}
