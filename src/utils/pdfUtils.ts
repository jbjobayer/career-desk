import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Reads the total page count of a local PDF File before uploading to Supabase Storage.
 * Returns null if the PDF cannot be parsed client-side (e.g. encrypted/corrupt).
 */
export async function inspectPdfPageCount(file: File): Promise<number | null> {
  let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
  let doc: pdfjsLib.PDFDocumentProxy | null = null;

  try {
    const buffer = await file.arrayBuffer();
    loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
    doc = await loadingTask.promise;
    const count = Number(doc.numPages);
    return Number.isFinite(count) && count > 0 ? count : null;
  } catch {
    return null;
  } finally {
    try {
      if (doc) await doc.cleanup();
    } catch {
      // ignore cleanup error
    }
    try {
      if (loadingTask) await loadingTask.destroy();
    } catch {
      // ignore destroy error
    }
  }
}

export { pdfjsLib };
