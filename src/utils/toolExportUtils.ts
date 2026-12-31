import { PDFDocument } from 'pdf-lib';

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadUint8Array(
  bytes: Uint8Array,
  filename: string,
  mimeType = 'application/pdf',
): void {
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  downloadBlob(new Blob([buffer], { type: mimeType }), filename);
}

export async function shareOrCopyOutput(opts: {
  title: string;
  text?: string;
  blob?: Blob;
  filename?: string;
}): Promise<'shared' | 'copied' | 'downloaded' | 'cancelled'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      if (opts.blob && opts.filename) {
        const file = new File([opts.blob], opts.filename, {
          type: opts.blob.type || 'application/octet-stream',
        });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title: opts.title, text: opts.text, files: [file] });
          return 'shared';
        }
      }
      if (opts.text) {
        await navigator.share({ title: opts.title, text: opts.text });
        return 'shared';
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  if (opts.blob && opts.filename) {
    downloadBlob(opts.blob, opts.filename);
    return 'downloaded';
  }
  if (opts.text && navigator.clipboard) {
    await navigator.clipboard.writeText(opts.text);
    return 'copied';
  }
  return 'cancelled';
}

export interface UnicodePdfOptions {
  title?: string;
  fontSize?: number;
  lineHeight?: number;
  align?: 'left' | 'center' | 'right';
  dir?: 'ltr' | 'rtl';
  footerText?: string;
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const wrapped: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      wrapped.push('');
      continue;
    }
    const words = para.split(/(\s+)/);
    let currentLine = '';

    for (const token of words) {
      const candidate = currentLine + token;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine.trim()) {
          wrapped.push(currentLine.trimEnd());
          currentLine = token.trimStart();
        } else {
          // Single very long token: break by character
          let chunk = '';
          for (const ch of token) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              wrapped.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          currentLine = chunk;
        }
      }
    }
    if (currentLine.length > 0) {
      wrapped.push(currentLine.trimEnd());
    }
  }

  return wrapped;
}

/**
 * Renders full Unicode (Bangla, Arabic, English) text cleanly across crisp A4 PDF pages
 * without font encoding failures.
 */
export async function renderUnicodeTextToPdf(
  text: string,
  options: UnicodePdfOptions = {},
): Promise<Uint8Array> {
  // Ensure web fonts are loaded if supported
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const pageWidthPx = 1240; // ~150 DPI A4
  const pageHeightPx = 1754;
  const marginX = 96;
  const marginTop = 96;
  const marginBottom = 96;
  const fontSize = options.fontSize ?? 24;
  const lineHeight = Math.round(fontSize * (options.lineHeight ?? 1.62));
  const contentWidth = pageWidthPx - marginX * 2;
  const fontFamily = '"Hind Siliguri", "Noto Sans Bengali", "Plus Jakarta Sans", system-ui, sans-serif';

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = pageWidthPx;
  measureCanvas.height = pageHeightPx;
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) throw new Error('Canvas 2D unavailable');

  mCtx.font = `${fontSize}px ${fontFamily}`;
  const lines = wrapCanvasLines(mCtx, text || ' ', contentWidth);

  const pdfDoc = await PDFDocument.create();
  let cursorY = marginTop;

  const createPageCanvas = () => {
    const canvas = document.createElement('canvas');
    canvas.width = pageWidthPx;
    canvas.height = pageHeightPx;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageWidthPx, pageHeightPx);
    return { canvas, ctx };
  };

  let current = createPageCanvas();
  let pageIndex = 1;

  if (options.title?.trim()) {
    current.ctx.fillStyle = '#0F172A';
    current.ctx.font = `700 ${Math.round(fontSize * 1.32)}px ${fontFamily}`;
    current.ctx.textAlign = options.dir === 'rtl' ? 'right' : options.align ?? 'left';
    const titleX =
      options.dir === 'rtl'
        ? pageWidthPx - marginX
        : options.align === 'center'
          ? pageWidthPx / 2
          : options.align === 'right'
            ? pageWidthPx - marginX
            : marginX;
    current.ctx.fillText(options.title.trim(), titleX, cursorY + fontSize);
    cursorY += Math.round(fontSize * 1.7);
    current.ctx.strokeStyle = '#CBD5E1';
    current.ctx.lineWidth = 2;
    current.ctx.beginPath();
    current.ctx.moveTo(marginX, cursorY);
    current.ctx.lineTo(pageWidthPx - marginX, cursorY);
    current.ctx.stroke();
    cursorY += 32;
  }

  const flushPage = async (canvas: HTMLCanvasElement, num: number) => {
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#64748B';
    ctx.font = `500 18px ${fontFamily}`;
    ctx.textAlign = 'center';
    const footer = options.footerText
      ? `${options.footerText} · Page ${num}`
      : `Career Desk · Page ${num}`;
    ctx.fillText(footer, pageWidthPx / 2, pageHeightPx - 44);

    const pngBytes = await new Promise<Uint8Array>((resolve, reject) => {
      canvas.toBlob(
        async (blob) => {
          if (!blob) {
            reject(new Error('Failed to encode PDF page'));
            return;
          }
          resolve(new Uint8Array(await blob.arrayBuffer()));
        },
        'image/png',
        1,
      );
    });
    const img = await pdfDoc.embedPng(pngBytes);
    const page = pdfDoc.addPage([595.28, 841.89]); // A4 points
    page.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
  };

  for (const line of lines) {
    if (cursorY + lineHeight > pageHeightPx - marginBottom) {
      await flushPage(current.canvas, pageIndex);
      pageIndex += 1;
      current = createPageCanvas();
      cursorY = marginTop;
    }

    current.ctx.fillStyle = '#0F172A';
    current.ctx.font = `${fontSize}px ${fontFamily}`;
    const effectiveAlign =
      options.dir === 'rtl' ? 'right' : options.align ?? 'left';
    current.ctx.textAlign = effectiveAlign;
    const xPos =
      effectiveAlign === 'center'
        ? pageWidthPx / 2
        : effectiveAlign === 'right'
          ? pageWidthPx - marginX
          : marginX;

    if (line) {
      current.ctx.fillText(line, xPos, cursorY + fontSize);
    }
    cursorY += lineHeight;
  }

  await flushPage(current.canvas, pageIndex);
  return pdfDoc.save();
}

export interface DocumentPdfSection {
  heading?: string;
  body: string;
}

/**
 * Renders structured sections (like Biodata or Job Application with optional portrait image) to A4 PDF.
 */
export async function renderStructuredDocumentToPdf(opts: {
  title: string;
  subtitle?: string;
  sections: DocumentPdfSection[];
  photoDataUrl?: string | null;
  footerText?: string;
}): Promise<Uint8Array> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const pageWidthPx = 1240;
  const pageHeightPx = 1754;
  const marginX = 92;
  const marginTop = 90;
  const marginBottom = 94;
  const fontFamily = '"Hind Siliguri", "Noto Sans Bengali", "Plus Jakarta Sans", system-ui, sans-serif';

  let photoImg: HTMLImageElement | null = null;
  if (opts.photoDataUrl) {
    photoImg = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = opts.photoDataUrl!;
    });
  }

  const pdfDoc = await PDFDocument.create();
  const createPage = () => {
    const canvas = document.createElement('canvas');
    canvas.width = pageWidthPx;
    canvas.height = pageHeightPx;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageWidthPx, pageHeightPx);
    return { canvas, ctx };
  };

  let current = createPage();
  let pageNum = 1;
  let cursorY = marginTop;

  // Header block
  const headerMaxTextWidth = photoImg ? pageWidthPx - marginX * 2 - 200 : pageWidthPx - marginX * 2;
  current.ctx.fillStyle = '#0F172A';
  current.ctx.font = `700 34px ${fontFamily}`;
  current.ctx.textAlign = 'left';
  const titleLines = wrapCanvasLines(current.ctx, opts.title, headerMaxTextWidth);
  for (const tl of titleLines) {
    current.ctx.fillText(tl, marginX, cursorY + 34);
    cursorY += 44;
  }

  if (opts.subtitle) {
    current.ctx.fillStyle = '#475569';
    current.ctx.font = `500 22px ${fontFamily}`;
    const subLines = wrapCanvasLines(current.ctx, opts.subtitle, headerMaxTextWidth);
    for (const sl of subLines) {
      current.ctx.fillText(sl, marginX, cursorY + 22);
      cursorY += 32;
    }
  }

  if (photoImg) {
    const boxW = 165;
    const boxH = 200;
    const boxX = pageWidthPx - marginX - boxW;
    const boxY = marginTop;
    current.ctx.strokeStyle = '#CBD5E1';
    current.ctx.lineWidth = 2;
    current.ctx.strokeRect(boxX - 2, boxY - 2, boxW + 4, boxH + 4);
    current.ctx.drawImage(photoImg, boxX, boxY, boxW, boxH);
    cursorY = Math.max(cursorY, boxY + boxH + 16);
  }

  cursorY += 12;
  current.ctx.strokeStyle = '#2563EB';
  current.ctx.lineWidth = 3;
  current.ctx.beginPath();
  current.ctx.moveTo(marginX, cursorY);
  current.ctx.lineTo(pageWidthPx - marginX, cursorY);
  current.ctx.stroke();
  cursorY += 34;

  const flush = async (canvas: HTMLCanvasElement, pNum: number) => {
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#64748B';
    ctx.font = `500 17px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      `${opts.footerText ?? 'Career Desk'} · Page ${pNum}`,
      pageWidthPx / 2,
      pageHeightPx - 40,
    );
    const pngBytes = await new Promise<Uint8Array>((resolve, reject) => {
      canvas.toBlob(
        async (b) => {
          if (!b) return reject(new Error('PNG export failed'));
          resolve(new Uint8Array(await b.arrayBuffer()));
        },
        'image/png',
        1,
      );
    });
    const img = await pdfDoc.embedPng(pngBytes);
    const page = pdfDoc.addPage([595.28, 841.89]);
    page.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
  };

  for (const sec of opts.sections) {
    if (sec.heading) {
      if (cursorY + 60 > pageHeightPx - marginBottom) {
        await flush(current.canvas, pageNum);
        pageNum += 1;
        current = createPage();
        cursorY = marginTop;
      }
      current.ctx.fillStyle = '#1E3A8A';
      current.ctx.font = `700 25px ${fontFamily}`;
      current.ctx.fillText(sec.heading, marginX, cursorY + 25);
      cursorY += 38;
    }

    current.ctx.font = `400 22px ${fontFamily}`;
    const bodyLines = wrapCanvasLines(
      current.ctx,
      sec.body,
      pageWidthPx - marginX * 2,
    );

    for (const line of bodyLines) {
      if (cursorY + 34 > pageHeightPx - marginBottom) {
        await flush(current.canvas, pageNum);
        pageNum += 1;
        current = createPage();
        cursorY = marginTop;
      }
      current.ctx.fillStyle = '#0F172A';
      current.ctx.font = `400 22px ${fontFamily}`;
      if (line) {
        current.ctx.fillText(line, marginX, cursorY + 22);
      }
      cursorY += 34;
    }
    cursorY += 18;
  }

  await flush(current.canvas, pageNum);
  return pdfDoc.save();
}
