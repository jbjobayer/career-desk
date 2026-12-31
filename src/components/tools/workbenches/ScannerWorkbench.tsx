import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  Crop,
  Download,
  FileDown,
  Focus,
  ImagePlus,
  Loader2,
  RotateCcw,
  RotateCw,
  Share2,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { localizeDigits } from '../../../utils/formatters';
import {
  applyTransformAndFilters,
  canvasToBlob,
  detectDocumentCorners,
  fileToCanvas,
  warpPerspective,
  type Point2D,
  type QuadCorners,
  type ScannerFilterOptions,
} from '../../../utils/imageProcessing';
import { imagesToPdfDocument } from '../../../utils/pdfToolsEngine';
import { downloadBlob, downloadUint8Array, shareOrCopyOutput } from '../../../utils/toolExportUtils';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { ProgressBar } from '../../ui/ProgressBar';

interface ScanPage {
  id: string;
  name: string;
  sourceCanvas: HTMLCanvasElement;
  warpedCanvas: HTMLCanvasElement | null;
  corners: QuadCorners;
  filters: ScannerFilterOptions;
  previewUrl: string;
}

function getDefaultFiltersForTool(toolId: string): ScannerFilterOptions {
  switch (toolId) {
    case 'scan-brightness-contrast':
      return { brightness: 10, contrast: 28, shadowRemoval: 0, denoise: false, bwMode: false, sharpen: 15 };
    case 'scan-shadow-remove':
      return { brightness: 8, contrast: 18, shadowRemoval: 80, denoise: false, bwMode: false, sharpen: 15 };
    case 'scan-denoise':
      return { brightness: 5, contrast: 12, shadowRemoval: 25, denoise: true, bwMode: false, sharpen: 10 };
    case 'scan-bw-doc':
      return { brightness: 8, contrast: 32, shadowRemoval: 75, denoise: true, bwMode: true, bwThresholdOffset: 0, sharpen: 20 };
    default:
      return { brightness: 4, contrast: 14, shadowRemoval: 30, denoise: false, bwMode: false, sharpen: 15 };
  }
}

export function ScannerWorkbench({ toolId }: { toolId: string }) {
  const { language } = useApp();
  const isBn = language === 'bn';

  const [pages, setPages] = useState<ScanPage[]>([]);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [cornerEditMode, setCornerEditMode] = useState(
    toolId === 'scan-auto-edge' || toolId === 'scan-manual-crop' || toolId === 'scan-perspective',
  );
  const [draggingCornerIdx, setDraggingCornerIdx] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Live WebRTC Camera state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraFileInputRef = useRef<HTMLInputElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCornerEditMode(
      toolId === 'scan-auto-edge' || toolId === 'scan-manual-crop' || toolId === 'scan-perspective',
    );
  }, [toolId]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const renderPagePreview = useCallback((page: ScanPage): string => {
    const base = page.warpedCanvas ?? page.sourceCanvas;
    const processed = applyTransformAndFilters(base, page.filters);
    return processed.toDataURL('image/jpeg', 0.88);
  }, []);

  const addCanvasesToSession = useCallback(
    async (items: { name: string; canvas: HTMLCanvasElement }[]) => {
      const defaults = getDefaultFiltersForTool(toolId);
      const created: ScanPage[] = [];
      for (const item of items) {
        const corners = detectDocumentCorners(item.canvas);
        const page: ScanPage = {
          id: crypto.randomUUID(),
          name: item.name,
          sourceCanvas: item.canvas,
          warpedCanvas: null,
          corners,
          filters: { ...defaults },
          previewUrl: '',
        };
        page.previewUrl = renderPagePreview(page);
        created.push(page);
      }
      setPages((prev) => {
        const next = [...prev, ...created];
        if (!activePageId && created[0]) setActivePageId(created[0].id);
        return next;
      });
      if (created[0]) setActivePageId(created[0].id);
    },
    [toolId, renderPagePreview, activePageId],
  );

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const loaded: { name: string; canvas: HTMLCanvasElement }[] = [];
      for (let i = 0; i < fileList.length; i += 1) {
        const f = fileList[i];
        if (!f.type.startsWith('image/')) continue;
        const canvas = await fileToCanvas(f, 2000);
        loaded.push({ name: f.name, canvas });
        setProgress(Math.round(((i + 1) / fileList.length) * 100));
      }
      if (loaded.length === 0) {
        setErrorMessage(isBn ? 'বৈধ ছবি (JPG/PNG/WEBP) নির্বাচন করুন।' : 'Please choose valid image files.');
      } else {
        await addCanvasesToSession(loaded);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load image.');
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const openLiveCamera = async () => {
    setCameraError(null);
    setErrorMessage(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraFileInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);
    } catch {
      setCameraError(
        isBn
          ? 'লাইভ ক্যামেরা অনুমতি পাওয়া যায়নি। নিচের ফাইল ক্যামেরা দিয়ে ছবি তুলুন বা গ্যালারি ব্যবহার করুন।'
          : 'Live camera access unavailable. Use device camera capture or gallery upload.',
      );
      cameraFileInputRef.current?.click();
    }
  };

  const captureFromVideo = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')!.drawImage(video, 0, 0);
    await addCanvasesToSession([
      { name: `scan-${pages.length + 1}.jpg`, canvas },
    ]);
    stopCamera();
  };

  const activePage = useMemo(
    () => pages.find((p) => p.id === activePageId) ?? pages[0] ?? null,
    [pages, activePageId],
  );

  const updateActiveFilters = (patch: Partial<ScannerFilterOptions>) => {
    if (!activePage) return;
    setPages((prev) =>
      prev.map((p) => {
        if (p.id !== activePage.id) return p;
        const updated: ScanPage = { ...p, filters: { ...p.filters, ...patch } };
        updated.previewUrl = renderPagePreview(updated);
        return updated;
      }),
    );
  };

  const handleAutoDetectEdges = () => {
    if (!activePage) return;
    const corners = detectDocumentCorners(activePage.sourceCanvas);
    setPages((prev) =>
      prev.map((p) => (p.id === activePage.id ? { ...p, corners, warpedCanvas: null } : p)),
    );
    setCornerEditMode(true);
    setStatusMessage(
      isBn
        ? 'ডকুমেন্টের চার কোণা স্বয়ংক্রিয়ভাবে শনাক্ত করা হয়েছে।'
        : 'Document corners detected automatically.',
    );
  };

  const handleApplyPerspectiveCrop = () => {
    if (!activePage) return;
    const warped = warpPerspective(activePage.sourceCanvas, activePage.corners);
    setPages((prev) =>
      prev.map((p) => {
        if (p.id !== activePage.id) return p;
        const updated: ScanPage = { ...p, warpedCanvas: warped };
        updated.previewUrl = renderPagePreview(updated);
        return updated;
      }),
    );
    setCornerEditMode(false);
    setStatusMessage(
      isBn ? 'ক্রপ ও পার্সপেক্টিভ সংশোধন সম্পন্ন হয়েছে।' : 'Perspective crop applied.',
    );
  };

  const handleResetCrop = () => {
    if (!activePage) return;
    setPages((prev) =>
      prev.map((p) => {
        if (p.id !== activePage.id) return p;
        const updated: ScanPage = { ...p, warpedCanvas: null };
        updated.previewUrl = renderPagePreview(updated);
        return updated;
      }),
    );
  };

  const handlePointerMoveOverlay = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingCornerIdx === null || !activePage || !overlayRef.current) return;
    const rect = overlayRef.current.getBoundingClientRect();
    const nx = Math.max(0.01, Math.min(0.99, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0.01, Math.min(0.99, (e.clientY - rect.top) / Math.max(1, rect.height)));
    setPages((prev) =>
      prev.map((p) => {
        if (p.id !== activePage.id) return p;
        const nextCorners = [...p.corners] as [Point2D, Point2D, Point2D, Point2D];
        nextCorners[draggingCornerIdx] = { x: nx, y: ny };
        return { ...p, corners: nextCorners as QuadCorners };
      }),
    );
  };

  const movePage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const deletePage = (id: string) => {
    setPages((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (activePageId === id) {
        setActivePageId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const exportSingleImage = async (format: 'image/png' | 'image/jpeg') => {
    if (!activePage) return;
    setBusy(true);
    try {
      const base = activePage.warpedCanvas ?? activePage.sourceCanvas;
      const processed = applyTransformAndFilters(base, activePage.filters);
      const blob = await canvasToBlob(processed, format, 0.92);
      const ext = format === 'image/png' ? 'png' : 'jpg';
      downloadBlob(blob, `scanned-document.${ext}`);
      setStatusMessage(isBn ? 'স্ক্যান করা ছবি ডাউনলোড হয়েছে।' : 'Scanned image downloaded.');
    } finally {
      setBusy(false);
    }
  };

  const exportAllAsPdf = async (action: 'download' | 'share') => {
    if (pages.length === 0) return;
    setBusy(true);
    setProgress(10);
    setErrorMessage(null);
    try {
      const blobs: Blob[] = [];
      for (let i = 0; i < pages.length; i += 1) {
        const p = pages[i];
        const base = p.warpedCanvas ?? p.sourceCanvas;
        const processed = applyTransformAndFilters(base, p.filters);
        blobs.push(await canvasToBlob(processed, 'image/jpeg', 0.9));
        setProgress(Math.round(((i + 1) / pages.length) * 60));
      }
      const pdfBytes = await imagesToPdfDocument(blobs, {
        pageSize: 'a4',
        marginPt: 18,
        onProgress: (pct) => setProgress(60 + Math.round(pct * 0.4)),
      });
      if (action === 'share') {
        const buf = pdfBytes.buffer.slice(
          pdfBytes.byteOffset,
          pdfBytes.byteOffset + pdfBytes.byteLength,
        ) as ArrayBuffer;
        const outcome = await shareOrCopyOutput({
          title: 'Career Desk Scanned Document',
          blob: new Blob([buf], { type: 'application/pdf' }),
          filename: 'career-desk-scan.pdf',
        });
        if (outcome !== 'cancelled') {
          setStatusMessage(isBn ? 'PDF শেয়ার বা ডাউনলোড প্রস্তুত।' : 'PDF ready.');
        }
      } else {
        downloadUint8Array(pdfBytes, 'career-desk-scan.pdf');
        setStatusMessage(isBn ? 'মাল্টিপেজ স্ক্যান PDF ডাউনলোড হয়েছে।' : 'Scanned PDF downloaded.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const rotateActive90 = (delta: 90 | -90) => {
    if (!activePage) return;
    const cur = activePage.filters.rotate90 ?? 0;
    const next = (((cur + delta) % 360 + 360) % 360) as 0 | 90 | 180 | 270;
    updateActiveFilters({ rotate90: next });
  };

  const sourceOverlayUrl = useMemo(() => {
    if (!activePage) return '';
    return activePage.sourceCanvas.toDataURL('image/jpeg', 0.82);
  }, [activePage]);

  return (
    <div className="space-y-4">
      {/* Hidden inputs */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraFileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Top Action Bar */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" onClick={() => void openLiveCamera()}>
            <Camera className="h-4 w-4" />
            <span>{isBn ? 'ক্যামেরা দিয়ে স্ক্যান' : 'Scan with Camera'}</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => galleryInputRef.current?.click()}
          >
            <ImagePlus className="h-4 w-4" />
            <span>{isBn ? 'গ্যালারি থেকে যোগ করুন' : 'Add from Gallery'}</span>
          </Button>
          {pages.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setPages([]);
                setActivePageId(null);
                setStatusMessage(null);
                setErrorMessage(null);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{isBn ? 'নতুন স্ক্যান' : 'Reset'}</span>
            </Button>
          )}
        </div>

        {pages.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void exportSingleImage('image/jpeg')}
            >
              <Download className="h-3.5 w-3.5" />
              <span>JPG</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={() => void exportAllAsPdf('download')}
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
              <span>
                {isBn
                  ? `PDF তৈরি (${localizeDigits(pages.length, language)} পৃষ্ঠা)`
                  : `Export PDF (${pages.length}p)`}
              </span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => void exportAllAsPdf('share')}
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{isBn ? 'শেয়ার' : 'Share'}</span>
            </Button>
          </div>
        )}
      </Card>

      {/* Live Camera Viewfinder */}
      {cameraOpen && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] flex items-center gap-2">
              <Video className="h-4 w-4 text-sky-600" />
              <span>{isBn ? 'ডকুমেন্ট ক্যামেরা ভিউফাইন্ডার' : 'Document Camera'}</span>
            </span>
            <Button variant="ghost" size="sm" onClick={stopCamera}>
              <X className="h-4 w-4" />
              <span>{isBn ? 'বন্ধ করুন' : 'Close'}</span>
            </Button>
          </div>
          <div className="relative rounded-xl overflow-hidden bg-black max-h-[420px] flex items-center justify-center">
            <video ref={videoRef} playsInline muted className="w-full max-h-[420px] object-contain" />
          </div>
          <div className="flex justify-center">
            <Button variant="primary" onClick={() => void captureFromVideo()}>
              <Camera className="h-4 w-4" />
              <span>{isBn ? 'ছবি তুলুন ও স্ক্যানে নিন' : 'Capture Page'}</span>
            </Button>
          </div>
        </Card>
      )}

      {(cameraError || errorMessage) && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-950/30 px-4 py-3 text-[13px] text-rose-800 dark:text-rose-200">
          {cameraError || errorMessage}
        </div>
      )}

      {statusMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-950/30 px-4 py-2.5 text-[13px] text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <Check className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {busy && progress > 0 && <ProgressBar value={progress} max={100} />}

      {!activePage ? (
        <Card className="py-12 text-center space-y-3">
          <p className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {isBn
              ? 'স্ক্যান শুরু করতে ক্যামেরা খুলুন অথবা গ্যালারি থেকে ছবি নির্বাচন করুন'
              : 'Open Camera or choose photos from Gallery to start scanning'}
          </p>
          <p className="text-[13px] text-[#475569] dark:text-[#94A3B8] max-w-lg mx-auto">
            {isBn
              ? 'সব ছবি আপনার ডিভাইসেই প্রসেস হবে: অটো এজ ডিটেকশন, পার্সপেক্টিভ সংশোধন, ছায়া ও নয়েজ দূর করে ঝকঝকে সাদা-কালো মাল্টিপেজ PDF তৈরি করুন।'
              : 'Processed directly in your browser with edge detection, perspective warp, shadow removal, and multi-page PDF export.'}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Interactive Preview / 4-Corner Crop Canvas */}
          <div className="lg:col-span-7 space-y-3">
            <Card className="p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCornerEditMode((v) => !v)}
                    className={`h-8 px-3 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                      cornerEditMode
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'bg-white dark:bg-[#131C2E] text-[#334155] dark:text-[#CBD5E1] border-[#DDE4F0] dark:border-[#273651]'
                    }`}
                  >
                    <Crop className="h-3.5 w-3.5 inline mr-1" />
                    {isBn ? 'কোণা ক্রপ / পার্সপেক্টিভ' : '4-Corner Crop'}
                  </button>
                  <Button variant="secondary" size="sm" onClick={handleAutoDetectEdges}>
                    <Focus className="h-3.5 w-3.5" />
                    <span>{isBn ? 'অটো এজ' : 'Auto Edge'}</span>
                  </Button>
                </div>

                {cornerEditMode && (
                  <div className="flex items-center gap-1.5">
                    {activePage.warpedCanvas && (
                      <Button variant="ghost" size="sm" onClick={handleResetCrop}>
                        {isBn ? 'মূল ছবি' : 'Original'}
                      </Button>
                    )}
                    <Button variant="primary" size="sm" onClick={handleApplyPerspectiveCrop}>
                      <Check className="h-3.5 w-3.5" />
                      <span>{isBn ? 'প্রয়োগ করুন' : 'Apply Warp'}</span>
                    </Button>
                  </div>
                )}
              </div>

              {cornerEditMode ? (
                <div
                  ref={overlayRef}
                  onPointerMove={handlePointerMoveOverlay}
                  onPointerUp={() => setDraggingCornerIdx(null)}
                  onPointerLeave={() => setDraggingCornerIdx(null)}
                  className="relative select-none touch-none rounded-xl overflow-hidden bg-[#0F172A] flex items-center justify-center"
                >
                  <img
                    src={sourceOverlayUrl}
                    alt={activePage.name}
                    draggable={false}
                    className="w-full max-h-[500px] object-contain block pointer-events-none"
                  />
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  >
                    <polygon
                      points={activePage.corners
                        .map((pt) => `${pt.x * 100},${pt.y * 100}`)
                        .join(' ')}
                      fill="rgba(37, 99, 235, 0.16)"
                      stroke="#38BDF8"
                      strokeWidth="0.7"
                    />
                  </svg>
                  {activePage.corners.map((pt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Corner ${idx + 1}`}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        setDraggingCornerIdx(idx);
                      }}
                      style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-[#2563EB] border-2 border-white shadow-md cursor-grab active:cursor-grabbing"
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-xl overflow-hidden bg-[#F1F5F9] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#273651] flex items-center justify-center min-h-[280px]">
                  <img
                    src={activePage.previewUrl}
                    alt={activePage.name}
                    className="max-h-[500px] w-full object-contain"
                  />
                </div>
              )}

              {/* Multi-page Strip */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs text-[#475569] dark:text-[#94A3B8]">
                  <span>
                    {isBn
                      ? `মাল্টিপেজ সেশন (${localizeDigits(pages.length, language)} পৃষ্ঠা)`
                      : `Pages (${pages.length})`}
                  </span>
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {pages.map((p, idx) => (
                    <div
                      key={p.id}
                      className={`shrink-0 w-28 rounded-xl border p-1.5 space-y-1.5 transition-colors ${
                        p.id === activePage.id
                          ? 'border-[#2563EB] bg-blue-50/50 dark:bg-blue-500/10'
                          : 'border-[#DDE4F0] dark:border-[#273651]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActivePageId(p.id)}
                        className="w-full h-20 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-900 cursor-pointer block"
                      >
                        <img src={p.previewUrl} alt={p.name} className="w-full h-full object-cover" />
                      </button>
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                        <span className="font-semibold">
                          #{localizeDigits(idx + 1, language)}
                        </span>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => movePage(idx, -1)}
                            title={isBn ? 'আগে নিন' : 'Move up'}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === pages.length - 1}
                            onClick={() => movePage(idx, 1)}
                            title={isBn ? 'পরে নিন' : 'Move down'}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deletePage(p.id)}
                            title={isBn ? 'মুছুন' : 'Delete'}
                            className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>

          {/* Right: Document Enhancement & Rotation Controls */}
          <div className="lg:col-span-5">
            <Card className="p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-sky-600" />
                  <span>{isBn ? 'স্ক্যান মান উন্নয়ন ও ফিল্টার' : 'Scanner Enhancements'}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => updateActiveFilters(getDefaultFiltersForTool(toolId))}
                  className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  {isBn ? 'ডিফল্ট' : 'Reset'}
                </button>
              </div>

              {/* Presets */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateActiveFilters({
                      bwMode: false,
                      shadowRemoval: 20,
                      brightness: 4,
                      contrast: 15,
                      denoise: false,
                    })
                  }
                  className={`h-9 rounded-lg border text-xs font-semibold cursor-pointer ${
                    !activePage.filters.bwMode
                      ? 'border-[#2563EB] bg-blue-50 text-[#1D4ED8] dark:bg-blue-500/20 dark:text-blue-200'
                      : 'border-[#DDE4F0] dark:border-[#273651]'
                  }`}
                >
                  {isBn ? 'রঙিন ডকুমেন্ট' : 'Color Scan'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateActiveFilters({
                      bwMode: true,
                      shadowRemoval: 80,
                      brightness: 6,
                      contrast: 30,
                      denoise: true,
                    })
                  }
                  className={`h-9 rounded-lg border text-xs font-semibold cursor-pointer ${
                    activePage.filters.bwMode
                      ? 'border-[#2563EB] bg-blue-50 text-[#1D4ED8] dark:bg-blue-500/20 dark:text-blue-200'
                      : 'border-[#DDE4F0] dark:border-[#273651]'
                  }`}
                >
                  {isBn ? 'সাদা-কালো ডকুমেন্ট' : 'B&W Document'}
                </button>
              </div>

              {/* Rotate & Straighten */}
              <div className="space-y-2 pt-1 border-t border-[#DDE4F0] dark:border-[#273651]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    {isBn ? 'ঘোরানো ও সোজা করা' : 'Rotate & Straighten'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button variant="secondary" size="sm" onClick={() => rotateActive90(-90)}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>90°</span>
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => rotateActive90(90)}>
                      <RotateCw className="h-3.5 w-3.5" />
                      <span>90°</span>
                    </Button>
                  </div>
                </div>
                <label className="block space-y-1 text-xs">
                  <div className="flex justify-between text-[#475569] dark:text-[#94A3B8]">
                    <span>{isBn ? 'সূক্ষ্ম কোণ (Straighten)' : 'Straighten Angle'}</span>
                    <span className="font-mono tabular-nums">
                      {activePage.filters.straightenDeg ?? 0}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-25}
                    max={25}
                    step={0.5}
                    value={activePage.filters.straightenDeg ?? 0}
                    onChange={(e) =>
                      updateActiveFilters({ straightenDeg: Number(e.target.value) })
                    }
                    className="w-full accent-[#2563EB]"
                  />
                </label>
              </div>

              {/* Brightness, Contrast, Shadow, Sharpen */}
              <div className="space-y-3 pt-1 border-t border-[#DDE4F0] dark:border-[#273651]">
                <label className="block space-y-1 text-xs">
                  <div className="flex justify-between text-[#475569] dark:text-[#94A3B8]">
                    <span>{isBn ? 'ব্রাইটনেস (Brightness)' : 'Brightness'}</span>
                    <span className="font-mono tabular-nums">{activePage.filters.brightness ?? 0}</span>
                  </div>
                  <input
                    type="range"
                    min={-60}
                    max={60}
                    value={activePage.filters.brightness ?? 0}
                    onChange={(e) => updateActiveFilters({ brightness: Number(e.target.value) })}
                    className="w-full accent-[#2563EB]"
                  />
                </label>

                <label className="block space-y-1 text-xs">
                  <div className="flex justify-between text-[#475569] dark:text-[#94A3B8]">
                    <span>{isBn ? 'কনট্রাস্ট (Contrast)' : 'Contrast'}</span>
                    <span className="font-mono tabular-nums">{activePage.filters.contrast ?? 0}</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={80}
                    value={activePage.filters.contrast ?? 0}
                    onChange={(e) => updateActiveFilters({ contrast: Number(e.target.value) })}
                    className="w-full accent-[#2563EB]"
                  />
                </label>

                <label className="block space-y-1 text-xs">
                  <div className="flex justify-between text-[#475569] dark:text-[#94A3B8]">
                    <span>{isBn ? 'ছায়া দূর করা (Shadow Removal)' : 'Shadow Removal'}</span>
                    <span className="font-mono tabular-nums">{activePage.filters.shadowRemoval ?? 0}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={activePage.filters.shadowRemoval ?? 0}
                    onChange={(e) => updateActiveFilters({ shadowRemoval: Number(e.target.value) })}
                    className="w-full accent-[#2563EB]"
                  />
                </label>

                <label className="block space-y-1 text-xs">
                  <div className="flex justify-between text-[#475569] dark:text-[#94A3B8]">
                    <span>{isBn ? 'স্পষ্টতা (Sharpen)' : 'Sharpen'}</span>
                    <span className="font-mono tabular-nums">{activePage.filters.sharpen ?? 0}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    value={activePage.filters.sharpen ?? 0}
                    onChange={(e) => updateActiveFilters({ sharpen: Number(e.target.value) })}
                    className="w-full accent-[#2563EB]"
                  />
                </label>

                <label className="flex items-center justify-between pt-1 cursor-pointer">
                  <span className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    {isBn ? 'দাগ ও নয়েজ কমানো (Denoise)' : 'Noise & Stain Reduction'}
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(activePage.filters.denoise)}
                    onChange={(e) => updateActiveFilters({ denoise: e.target.checked })}
                    className="h-4 w-4 accent-[#2563EB]"
                  />
                </label>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
