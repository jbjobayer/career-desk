import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { NoteAttachment } from '../../types/career';
import { formatFileSize, isSafeHttpUrl } from '../../services/noteAttachmentsService';
import { formatDateBD } from '../../utils/formatters';
import { useApp } from '../../context/AppContext';
import { Button } from '../ui/Button';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewerModalProps {
  open: boolean;
  attachment: NoteAttachment | null;
  signedUrl: string | null;
  onClose: () => void;
  onDownload: (attachment: NoteAttachment) => void;
  isDownloading?: boolean;
}

export function PdfViewerModal({
  open,
  attachment,
  signedUrl,
  onClose,
  onDownload,
  isDownloading = false,
}: PdfViewerModalProps) {
  const { language } = useApp();
  const isBn = language === 'bn';

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);

  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(1);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [renderingPage, setRenderingPage] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && numPages > 0) {
        setPageNumber((p) => Math.min(numPages, p + 1));
      }
      if (e.key === 'ArrowLeft' && numPages > 0) {
        setPageNumber((p) => Math.max(1, p - 1));
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose, numPages]);

  // Load PDF document when modal opens with a valid signed URL.
  useEffect(() => {
    if (!open || !signedUrl || !isSafeHttpUrl(signedUrl)) {
      return;
    }

    let cancelled = false;
    setLoadingDoc(true);
    setError(null);
    setNumPages(0);
    setPageNumber(1);
    setPageInput('1');
    setZoom(1);

    const loadingTask = pdfjsLib.getDocument({ url: signedUrl });

    loadingTask.promise
      .then((doc) => {
        if (cancelled) {
          void doc.cleanup();
          return;
        }
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        setLoadingDoc(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadingDoc(false);
        setError(
          isBn
            ? 'PDF ফাইলটি অ্যাপের ভেতরে লোড করা যায়নি। নিচে থেকে ডাউনলোড করে দেখুন।'
            : 'Could not render this PDF in-app. You can download or open it directly.',
        );
      });

    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;
      if (pdfDocRef.current) {
        void pdfDocRef.current.cleanup();
        pdfDocRef.current = null;
      }
      void loadingTask.destroy();
    };
  }, [open, signedUrl, isBn]);

  useEffect(() => {
    setPageInput(String(pageNumber));
  }, [pageNumber]);

  // Render active page to HiDPI canvas whenever page or zoom changes.
  useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!open || !doc || !canvas || pageNumber < 1 || pageNumber > doc.numPages) {
      return;
    }

    let cancelled = false;
    setRenderingPage(true);

    if (renderTaskRef.current) {
      renderTaskRef.current.cancel();
      renderTaskRef.current = null;
    }

    doc
      .getPage(pageNumber)
      .then((page) => {
        if (cancelled) return;
        const containerWidth = Math.max(280, Math.min(window.innerWidth - 48, 860));
        const baseViewport = page.getViewport({ scale: 1 });
        const fitScale = containerWidth / baseViewport.width;
        const effectiveScale = fitScale * zoom;
        const viewport = page.getViewport({ scale: effectiveScale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const context = canvas.getContext('2d');
        if (!context) {
          setRenderingPage(false);
          return;
        }

        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        const task = page.render({ canvas, canvasContext: context, viewport });
        renderTaskRef.current = task;

        return task.promise.then(() => {
          if (!cancelled) {
            setRenderingPage(false);
          }
        });
      })
      .catch((err: unknown) => {
        const name = typeof err === 'object' && err !== null && 'name' in err ? String(err.name) : '';
        if (name === 'RenderingCancelledException' || cancelled) return;
        setRenderingPage(false);
        setError(
          isBn
            ? 'এই পৃষ্ঠাটি দেখাতে সমস্যা হয়েছে।'
            : 'Failed to render this page.',
        );
      });

    return () => {
      cancelled = true;
    };
  }, [open, numPages, pageNumber, zoom, isBn]);

  if (!open || !attachment) return null;

  const commitPageInput = () => {
    const parsed = parseInt(pageInput, 10);
    if (Number.isFinite(parsed) && numPages > 0) {
      setPageNumber(Math.min(numPages, Math.max(1, parsed)));
    } else {
      setPageInput(String(pageNumber));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0B1120]/90 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={attachment.fileName}
    >
      {/* Top toolbar */}
      <div className="shrink-0 bg-[#131C2E] border-b border-[#273651] px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 text-[#F1F5F9]">
        <div className="min-w-0 flex-1">
          <div className="text-[14px] sm:text-[15px] font-semibold truncate">
            {attachment.fileName}
          </div>
          <div className="text-[11.5px] text-[#94A3B8] font-mono tabular-nums truncate">
            PDF · {formatFileSize(attachment.fileSize, language)} ·{' '}
            {formatDateBD(attachment.createdAt.slice(0, 10), language)}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {signedUrl && isSafeHttpUrl(signedUrl) && (
            <a
              href={signedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex h-9 px-3 rounded-xl items-center gap-1.5 text-[12.5px] font-semibold bg-[#1B2740] text-[#E2E8F0] hover:bg-[#243454] border border-[#304261] transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{isBn ? 'নতুন ট্যাব' : 'Open'}</span>
            </a>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={() => onDownload(attachment)}
            disabled={isDownloading}
            className="h-9"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{isBn ? 'ডাউনলোড' : 'Download'}</span>
          </Button>
          <button
            type="button"
            onClick={onClose}
            aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
            className="h-9 w-9 rounded-xl inline-flex items-center justify-center bg-[#1B2740] text-[#CBD5E1] hover:bg-[#243454] hover:text-white border border-[#304261] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Controls bar: pagination + zoom */}
      <div className="shrink-0 bg-[#0F172A] border-b border-[#273651] px-3 sm:px-5 py-2 flex flex-wrap items-center justify-center gap-2 sm:gap-4 text-[#E2E8F0]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            disabled={pageNumber <= 1 || numPages === 0}
            aria-label={isBn ? 'আগের পৃষ্ঠা' : 'Previous page'}
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center bg-[#1B2740] border border-[#304261] disabled:opacity-40 hover:bg-[#243454] cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-1.5 text-[13px] font-mono tabular-nums">
            <input
              type="text"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={commitPageInput}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitPageInput();
              }}
              aria-label={isBn ? 'পৃষ্ঠা নম্বর' : 'Page number'}
              className="w-11 h-8 rounded-lg bg-[#1B2740] border border-[#304261] text-center text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/60"
            />
            <span className="text-[#94A3B8]">/ {numPages || '—'}</span>
          </div>

          <button
            type="button"
            onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
            disabled={numPages === 0 || pageNumber >= numPages}
            aria-label={isBn ? 'পরের পৃষ্ঠা' : 'Next page'}
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center bg-[#1B2740] border border-[#304261] disabled:opacity-40 hover:bg-[#243454] cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="h-5 w-px bg-[#273651] hidden sm:block" />

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))))}
            disabled={zoom <= 0.5}
            aria-label={isBn ? 'জুম আউট' : 'Zoom out'}
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center bg-[#1B2740] border border-[#304261] disabled:opacity-40 hover:bg-[#243454] cursor-pointer disabled:cursor-not-allowed"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[50px] text-center text-[12.5px] font-mono tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.2).toFixed(2))))}
            disabled={zoom >= 2.6}
            aria-label={isBn ? 'জুম ইন' : 'Zoom in'}
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center bg-[#1B2740] border border-[#304261] disabled:opacity-40 hover:bg-[#243454] cursor-pointer disabled:cursor-not-allowed"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label={isBn ? 'জুম রিসেট' : 'Reset zoom'}
            title={isBn ? 'জুম রিসেট (100%)' : 'Reset zoom (100%)'}
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center bg-[#1B2740] border border-[#304261] hover:bg-[#243454] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable canvas viewport */}
      <div className="flex-1 overflow-auto p-3 sm:p-6 flex items-start justify-center">
        {loadingDoc ? (
          <div className="my-auto flex flex-col items-center gap-3 text-[#CBD5E1]">
            <Loader2 className="h-8 w-8 animate-spin text-[#60A5FA]" />
            <span className="text-[14px]">
              {isBn ? 'PDF লোড হচ্ছে...' : 'Loading PDF...'}
            </span>
          </div>
        ) : error ? (
          <div className="my-auto max-w-md rounded-2xl bg-[#131C2E] border border-[#273651] p-6 text-center space-y-4 text-[#E2E8F0]">
            <p className="text-[14px] leading-[1.6]">{error}</p>
            <div className="flex items-center justify-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => onDownload(attachment)}
                disabled={isDownloading}
              >
                <Download className="h-4 w-4" />
                <span>{isBn ? 'ডাউনলোড করুন' : 'Download'}</span>
              </Button>
              {signedUrl && isSafeHttpUrl(signedUrl) && (
                <a
                  href={signedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 px-3 rounded-xl items-center gap-1.5 text-[13px] font-semibold bg-[#1B2740] text-[#E2E8F0] hover:bg-[#243454] border border-[#304261]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{isBn ? 'নতুন ট্যাবে খুলুন' : 'Open in tab'}</span>
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="relative shadow-2xl rounded-lg overflow-hidden bg-white">
            {renderingPage && (
              <div className="absolute top-2 right-2 z-10 h-7 w-7 rounded-full bg-[#0B1120]/70 text-white flex items-center justify-center">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
            )}
            <canvas ref={canvasRef} className="block" />
          </div>
        )}
      </div>
    </div>
  );
}
