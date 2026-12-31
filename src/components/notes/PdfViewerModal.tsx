import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  Loader2,
  Maximize2,
  RefreshCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type * as PdfJsTypes from 'pdfjs-dist';
import { pdfjsLib } from '../../utils/pdfUtils';
import type { NoteAttachment } from '../../types/career';
import { formatFileSize, isSafeHttpUrl } from '../../services/noteAttachmentsService';
import { formatDateBD, localizeDigits } from '../../utils/formatters';
import { useApp } from '../../context/AppContext';
import { Button } from '../ui/Button';

interface PdfViewerModalProps {
  open: boolean;
  attachment: NoteAttachment | null;
  signedUrl: string | null;
  onClose: () => void;
  onDownload: (attachment: NoteAttachment) => void;
  isDownloading?: boolean;
}

interface PageMeta {
  pageNumber: number;
  width: number;
  height: number;
}

interface PdfPageCanvasProps {
  pageMeta: PageMeta;
  displayWidth: number;
  displayHeight: number;
  scale: number;
  renderVersion: number;
  isNearViewport: boolean;
  pdfDoc: PdfJsTypes.PDFDocumentProxy | null;
  pageLabel: string;
  loadingLabel: string;
  setPageRef: (pageNumber: number, el: HTMLDivElement | null) => void;
}

function PdfPageCanvas({
  pageMeta,
  displayWidth,
  displayHeight,
  scale,
  renderVersion,
  isNearViewport,
  pdfDoc,
  pageLabel,
  loadingLabel,
  setPageRef,
}: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<PdfJsTypes.RenderTask | null>(null);
  const [renderedKey, setRenderedKey] = useState<string>('');
  const [rendering, setRendering] = useState(false);

  const targetKey = `${renderVersion}-${pageMeta.pageNumber}-${scale.toFixed(3)}`;

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!isNearViewport || !pdfDoc || !canvas) {
      // Cancel pending task and free off-screen canvas memory cleanly
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
      if (!isNearViewport && canvas && (canvas.width > 0 || canvas.height > 0)) {
        canvas.width = 0;
        canvas.height = 0;
        setRenderedKey('');
      }
      return;
    }

    if (renderedKey === targetKey) {
      return;
    }

    let cancelled = false;
    setRendering(true);

    if (renderTaskRef.current) {
      renderTaskRef.current.cancel();
      renderTaskRef.current = null;
    }

    pdfDoc
      .getPage(pageMeta.pageNumber)
      .then((page) => {
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${Math.max(1, Math.floor(viewport.width))}px`;
        canvas.style.height = `${Math.max(1, Math.floor(viewport.height))}px`;

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) {
          setRendering(false);
          return;
        }

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, viewport.width, viewport.height);

        const task = page.render({ canvas, canvasContext: ctx, viewport });
        renderTaskRef.current = task;

        return task.promise.then(() => {
          if (!cancelled) {
            renderTaskRef.current = null;
            setRenderedKey(targetKey);
            setRendering(false);
          }
        });
      })
      .catch((err: unknown) => {
        const name =
          typeof err === 'object' && err !== null && 'name' in err ? String(err.name) : '';
        if (name === 'RenderingCancelledException' || cancelled) return;
        setRendering(false);
      });

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
    };
  }, [isNearViewport, pdfDoc, pageMeta.pageNumber, scale, targetKey, renderedKey]);

  const isRendered = renderedKey === targetKey;

  return (
    <div
      ref={(el) => setPageRef(pageMeta.pageNumber, el)}
      data-page-number={pageMeta.pageNumber}
      className="relative mx-auto bg-white rounded-lg shadow-[0_12px_36px_rgba(2,6,23,0.45)] border border-[#1E293B]/60 overflow-hidden shrink-0"
      style={{
        width: `${Math.max(200, Math.floor(displayWidth))}px`,
        height: `${Math.max(200, Math.floor(displayHeight))}px`,
      }}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {!isRendered && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#F8FAFC] text-[#475569] pointer-events-none">
          {rendering ? (
            <>
              <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
              <span className="text-xs font-medium">{loadingLabel}</span>
            </>
          ) : (
            <span className="text-xs font-mono text-[#64748B]">{pageLabel}</span>
          )}
        </div>
      )}

      {/* Subtle corner page pill */}
      <div className="pointer-events-none absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-[#0F172A]/75 text-[#F8FAFC] text-[11px] font-mono tabular-nums backdrop-blur-xs">
        {pageLabel}
      </div>
    </div>
  );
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

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pageElementsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const pdfDocRef = useRef<PdfJsTypes.PDFDocumentProxy | null>(null);

  const [pdfDoc, setPdfDoc] = useState<PdfJsTypes.PDFDocumentProxy | null>(null);
  const [pagesMeta, setPagesMeta] = useState<PageMeta[]>([]);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(1);
  const [fitWidthMode, setFitWidthMode] = useState(true);
  const [containerWidth, setContainerWidth] = useState(860);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [renderVersion, setRenderVersion] = useState(1);
  const [activeWindowCenter, setActiveWindowCenter] = useState(1);

  const setPageRef = useCallback((pageNumber: number, el: HTMLDivElement | null) => {
    if (el) {
      pageElementsRef.current.set(pageNumber, el);
    } else {
      pageElementsRef.current.delete(pageNumber);
    }
  }, []);

  // Measure scrollable viewport width dynamically (handles desktop, mobile & orientation change)
  useEffect(() => {
    if (!open) return;
    const container = scrollContainerRef.current;
    if (!container) return;

    const measure = () => {
      const padding = window.innerWidth < 640 ? 24 : 48;
      setContainerWidth(Math.max(260, container.clientWidth - padding));
    };
    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(container);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open]);

  // Keyboard shortcuts + lock background scroll while open
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  // Load full PDF document and collect natural dimensions of ALL pages for continuous scroll
  useEffect(() => {
    if (!open || !signedUrl || !isSafeHttpUrl(signedUrl)) {
      return;
    }

    let cancelled = false;
    setLoadingDoc(true);
    setError(null);
    setPdfDoc(null);
    setPagesMeta([]);
    setNumPages(0);
    setCurrentPage(1);
    setActiveWindowCenter(1);
    setPageInput('1');
    setZoom(1);
    setFitWidthMode(true);

    const loadingTask = pdfjsLib.getDocument({ url: signedUrl });

    loadingTask.promise
      .then(async (doc) => {
        if (cancelled) {
          void doc.cleanup();
          return;
        }
        pdfDocRef.current = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);

        // Extract Page 1 dimensions immediately, then measure remaining pages in lightweight chunks
        // so all page slots match exact Portrait / Landscape aspect ratios without layout jump.
        const firstPage = await doc.getPage(1);
        const firstVp = firstPage.getViewport({ scale: 1 });
        const fallbackWidth = firstVp.width || 595;
        const fallbackHeight = firstVp.height || 842;

        const initialList: PageMeta[] = Array.from({ length: doc.numPages }, (_, idx) => ({
          pageNumber: idx + 1,
          width: fallbackWidth,
          height: fallbackHeight,
        }));

        if (cancelled) return;
        setPagesMeta(initialList);
        setLoadingDoc(false);
        setRenderVersion((v) => v + 1);

        if (doc.numPages > 1) {
          const updatedList = [...initialList];
          const batchSize = 8;
          for (let start = 2; start <= doc.numPages; start += batchSize) {
            if (cancelled) return;
            const end = Math.min(doc.numPages, start + batchSize - 1);
            await Promise.all(
              Array.from({ length: end - start + 1 }, async (_, offset) => {
                const pNum = start + offset;
                try {
                  const p = await doc.getPage(pNum);
                  const vp = p.getViewport({ scale: 1 });
                  updatedList[pNum - 1] = {
                    pageNumber: pNum,
                    width: vp.width || fallbackWidth,
                    height: vp.height || fallbackHeight,
                  };
                } catch {
                  // Keep fallback dimensions if metadata read fails
                }
              }),
            );
          }
          if (!cancelled) {
            setPagesMeta(updatedList);
          }
        }
      })
      .catch(() => {
        if (cancelled) return;
        setLoadingDoc(false);
        setError(
          isBn
            ? 'PDF ফাইলটি লোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন বা ডাউনলোড করুন।'
            : 'Could not load this PDF document. Please retry or download it.',
        );
      });

    return () => {
      cancelled = true;
      setPdfDoc(null);
      if (pdfDocRef.current) {
        void pdfDocRef.current.cleanup();
        pdfDocRef.current = null;
      }
      void loadingTask.destroy();
    };
  }, [open, signedUrl, isBn, reloadNonce]);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  // Track visible/current page live while user scrolls top-to-bottom
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!open || !container || pagesMeta.length === 0) return;

    let rafId = 0;
    const updateActivePageFromScroll = () => {
      const containerRect = container.getBoundingClientRect();
      const targetLine = containerRect.top + containerRect.height * 0.35;

      let bestPage = 1;
      let bestDist = Infinity;

      for (const meta of pagesMeta) {
        const el = pageElementsRef.current.get(meta.pageNumber);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= targetLine && rect.bottom >= targetLine) {
          bestPage = meta.pageNumber;
          bestDist = 0;
          break;
        }
        const center = (rect.top + rect.bottom) / 2;
        const dist = Math.abs(center - targetLine);
        if (dist < bestDist) {
          bestDist = dist;
          bestPage = meta.pageNumber;
        }
      }

      setCurrentPage((prev) => (prev === bestPage ? prev : bestPage));
      setActiveWindowCenter((prev) => (prev === bestPage ? prev : bestPage));
    };

    const onScroll = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateActivePageFromScroll);
    };

    container.addEventListener('scroll', onScroll, { passive: true });
    updateActivePageFromScroll();

    return () => {
      container.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [open, pagesMeta]);

  const scrollToPage = useCallback(
    (targetPage: number) => {
      if (numPages <= 0) return;
      const clamped = Math.min(numPages, Math.max(1, targetPage));
      const el = pageElementsRef.current.get(clamped);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setCurrentPage(clamped);
        setActiveWindowCenter(clamped);
      }
    },
    [numPages],
  );

  const commitPageInput = () => {
    const parsed = parseInt(pageInput, 10);
    if (Number.isFinite(parsed) && numPages > 0) {
      scrollToPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  };

  // Compute comfortable reading width for Fit-to-Width & Zoom
  const readingBaseWidth = useMemo(() => Math.min(containerWidth, 920), [containerWidth]);

  // Lazy window radius: render all pages immediately when <= 18 pages, otherwise keep +-8 around viewport
  const shouldRenderPage = useCallback(
    (pageNumber: number) => {
      if (numPages <= 18) return true;
      return Math.abs(pageNumber - activeWindowCenter) <= 8;
    },
    [numPages, activeWindowCenter],
  );

  if (!open || !attachment) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0B1120]/95 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={attachment.fileName}
    >
      {/* Top header & Reading Toolbar */}
      <div className="shrink-0 bg-[#131C2E] border-b border-[#273651] px-3 sm:px-5 py-2.5 flex flex-col gap-2 text-[#F1F5F9]">
        {/* Row 1: PDF Title + Actions */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-[14px] sm:text-[15.5px] font-semibold truncate">
              {attachment.fileName}
            </div>
            <div className="text-[11.5px] text-[#94A3B8] font-mono tabular-nums truncate">
              PDF · {formatFileSize(attachment.fileSize, language)}
              {numPages > 0
                ? isBn
                  ? ` · মোট ${localizeDigits(numPages, language)} পৃষ্ঠা`
                  : ` · ${numPages} pages`
                : attachment.pageCount
                  ? isBn
                    ? ` · মোট ${localizeDigits(attachment.pageCount, language)} পৃষ্ঠা`
                    : ` · ${attachment.pageCount} pages`
                  : ''}
              {' · '}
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

        {/* Row 2: Page indicator + Zoom Out / Zoom In / Fit to Width */}
        <div className="flex flex-wrap items-center justify-between sm:justify-center gap-2 sm:gap-4 pt-1 border-t border-[#1E293B] text-[#E2E8F0]">
          {/* Current Page / Total Pages */}
          <div className="flex items-center gap-1.5 text-[12.5px] sm:text-[13px]">
            <span className="text-[#94A3B8] hidden xs:inline">
              {isBn ? 'পৃষ্ঠা' : 'Page'}
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={commitPageInput}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitPageInput();
              }}
              aria-label={isBn ? 'বর্তমান পৃষ্ঠা নম্বর' : 'Current page number'}
              className="w-11 h-8 rounded-lg bg-[#1B2740] border border-[#304261] text-center font-mono tabular-nums text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/60"
            />
            <span className="text-[#94A3B8] font-mono tabular-nums">
              / {numPages > 0 ? localizeDigits(numPages, language) : '—'}
            </span>
          </div>

          <div className="h-5 w-px bg-[#273651] hidden sm:block" />

          {/* Zoom Controls + Fit to Width */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setFitWidthMode(false);
                setZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))));
              }}
              disabled={zoom <= 0.5}
              aria-label={isBn ? 'জুম আউট' : 'Zoom out'}
              title={isBn ? 'জুম আউট' : 'Zoom out'}
              className="h-8 w-8 rounded-lg inline-flex items-center justify-center bg-[#1B2740] border border-[#304261] disabled:opacity-40 hover:bg-[#243454] cursor-pointer disabled:cursor-not-allowed"
            >
              <ZoomOut className="h-4 w-4" />
            </button>

            <span className="min-w-[48px] text-center text-[12px] font-mono tabular-nums">
              {Math.round(zoom * 100)}%
            </span>

            <button
              type="button"
              onClick={() => {
                setFitWidthMode(false);
                setZoom((z) => Math.min(2.6, Number((z + 0.2).toFixed(2))));
              }}
              disabled={zoom >= 2.6}
              aria-label={isBn ? 'জুম ইন' : 'Zoom in'}
              title={isBn ? 'জুম ইন' : 'Zoom in'}
              className="h-8 w-8 rounded-lg inline-flex items-center justify-center bg-[#1B2740] border border-[#304261] disabled:opacity-40 hover:bg-[#243454] cursor-pointer disabled:cursor-not-allowed"
            >
              <ZoomIn className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setFitWidthMode(true);
                setZoom(1);
              }}
              aria-label={isBn ? 'স্ক্রিন প্রস্থ অনুযায়ী ফিট করুন' : 'Fit to Width'}
              className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[12px] font-semibold border transition-colors cursor-pointer ${
                fitWidthMode && Math.abs(zoom - 1) < 0.01
                  ? 'bg-[#2563EB] border-[#3B82F6] text-white'
                  : 'bg-[#1B2740] border-[#304261] text-[#CBD5E1] hover:bg-[#243454]'
              }`}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>{isBn ? 'Fit Width' : 'Fit Width'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Continuous vertical scroll container rendering ALL pages 1..N */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-auto px-3 sm:px-6 py-4 sm:py-6"
      >
        {loadingDoc ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-[#CBD5E1]">
            <Loader2 className="h-8 w-8 animate-spin text-[#60A5FA]" />
            <span className="text-[14px]">
              {isBn ? 'সম্পূর্ণ PDF লোড হচ্ছে...' : 'Loading all PDF pages...'}
            </span>
          </div>
        ) : error ? (
          <div className="h-full flex items-center justify-center">
            <div className="max-w-md rounded-2xl bg-[#131C2E] border border-[#273651] p-6 text-center space-y-4 text-[#E2E8F0]">
              <AlertCircle className="h-8 w-8 text-rose-400 mx-auto" />
              <p className="text-[14px] leading-[1.65]">{error}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setReloadNonce((n) => n + 1)}
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>{isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</span>
                </Button>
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
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 sm:gap-5 pb-8">
            {pagesMeta.map((meta) => {
              const targetWidth = fitWidthMode
                ? readingBaseWidth * zoom
                : readingBaseWidth * zoom;
              const scale = targetWidth / (meta.width || 595);
              const displayWidth = meta.width * scale;
              const displayHeight = meta.height * scale;

              return (
                <PdfPageCanvas
                  key={meta.pageNumber}
                  pageMeta={meta}
                  displayWidth={displayWidth}
                  displayHeight={displayHeight}
                  scale={scale}
                  renderVersion={renderVersion}
                  isNearViewport={shouldRenderPage(meta.pageNumber)}
                  pdfDoc={pdfDoc}
                  pageLabel={
                    isBn
                      ? `পৃষ্ঠা ${localizeDigits(meta.pageNumber, language)} / ${localizeDigits(numPages, language)}`
                      : `Page ${meta.pageNumber} / ${numPages}`
                  }
                  loadingLabel={isBn ? 'পৃষ্ঠা রেন্ডার হচ্ছে...' : 'Rendering page...'}
                  setPageRef={setPageRef}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
