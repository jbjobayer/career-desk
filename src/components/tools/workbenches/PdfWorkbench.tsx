import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  FilePlus2,
  Loader2,
  Lock,
  PenTool,
  RotateCcw,
  Share2,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { localizeDigits } from '../../../utils/formatters';
import { inspectPdfPageCount } from '../../../utils/pdfUtils';
import { formatFileSize } from '../../../services/noteAttachmentsService';
import {
  addPageNumbersToPdf,
  addWatermarkToPdf,
  applyHighlightsToPdf,
  compressPdfDocument,
  createPrintLayoutPdf,
  cropPdfMargins,
  embedSignatureInPdf,
  exportPdfSelectedPages,
  extractTextFromPdfPages,
  mergePdfFiles,
  parsePageRangeExpression,
  renderPdfPagesToImages,
  rotatePdfDocument,
  splitPdfIntoChunks,
  unlockAuthorizedPdf,
  type PdfHighlightRect,
  type RenderedPdfPageInfo,
} from '../../../utils/pdfToolsEngine';
import {
  downloadBlob,
  downloadUint8Array,
  shareOrCopyOutput,
} from '../../../utils/toolExportUtils';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { Input, Select } from '../../ui/Input';
import { ProgressBar } from '../../ui/ProgressBar';

interface PdfEntry {
  id: string;
  file: File;
  pageCount: number | null;
}

export function PdfWorkbench({ toolId }: { toolId: string }) {
  const { language } = useApp();
  const isBn = language === 'bn';

  const [pdfs, setPdfs] = useState<PdfEntry[]>([]);
  const [thumbnails, setThumbnails] = useState<RenderedPdfPageInfo[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  // Result artifacts
  const [resultPdfBytes, setResultPdfBytes] = useState<Uint8Array | null>(null);
  const [resultFilename, setResultFilename] = useState('career-desk-output.pdf');
  const [splitResults, setSplitResults] = useState<{ label: string; bytes: Uint8Array }[]>([]);
  const [extractedText, setExtractedText] = useState('');

  // Tool-specific options
  const [rangeText, setRangeText] = useState('1-2');
  const [selectedPagesOrder, setSelectedPagesOrder] = useState<number[]>([]);
  const [deletedSet, setDeletedSet] = useState<Set<number>>(new Set());
  const [compressMode, setCompressMode] = useState<'structure' | 'raster'>('raster');
  const [compressQuality, setCompressQuality] = useState(68);
  const [rotateDeg, setRotateDeg] = useState<90 | 180 | 270>(90);
  const [pageNumPos, setPageNumPos] = useState<'bottom-center' | 'bottom-right' | 'top-right'>(
    'bottom-center',
  );
  const [pageNumFormat, setPageNumFormat] = useState<'number' | 'page-of' | 'dash'>('page-of');
  const [wmText, setWmText] = useState('CAREER DESK');
  const [wmOpacity, setWmOpacity] = useState(25);
  const [wmSize, setWmSize] = useState(44);
  const [cropMargins, setCropMargins] = useState({ top: 5, right: 5, bottom: 5, left: 5 });
  const [nUpCount, setNUpCount] = useState<2 | 4>(2);
  const [nUpOrient, setNUpOrient] = useState<'portrait' | 'landscape'>('landscape');
  const [pdfPassword, setPdfPassword] = useState('');
  const [viewerZoom, setViewerZoom] = useState(1);

  // Highlight tool state
  const [activePageNum, setActivePageNum] = useState(1);
  const [hlColor, setHlColor] = useState<'yellow' | 'green' | 'pink'>('yellow');
  const [highlights, setHighlights] = useState<PdfHighlightRect[]>([]);
  const [hlDragStart, setHlDragStart] = useState<{ x: number; y: number } | null>(null);
  const hlSurfaceRef = useRef<HTMLDivElement | null>(null);

  // Sign PDF state
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sigDrawingRef = useRef(false);
  const [sigDataUrl, setSigDataUrl] = useState<string>('');
  const [sigPos, setSigPos] = useState({ xNorm: 0.62, yNorm: 0.78, widthNorm: 0.24 });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sigUploadRef = useRef<HTMLInputElement | null>(null);

  const primaryPdf = pdfs[0] ?? null;

  useEffect(() => {
    setError(null);
    setStatus(null);
    setResultPdfBytes(null);
    setSplitResults([]);
    setExtractedText('');
  }, [toolId]);

  const resetAll = () => {
    setPdfs([]);
    setThumbnails([]);
    setSelectedPagesOrder([]);
    setDeletedSet(new Set());
    setHighlights([]);
    setResultPdfBytes(null);
    setSplitResults([]);
    setExtractedText('');
    setError(null);
    setStatus(null);
    setProgress(0);
  };

  const handleLoadPdfs = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    setResultPdfBytes(null);
    setSplitResults([]);
    setExtractedText('');

    try {
      const added: PdfEntry[] = [];
      for (let i = 0; i < fileList.length; i += 1) {
        const f = fileList[i];
        if (!f.type.includes('pdf') && !f.name.toLowerCase().endsWith('.pdf')) continue;
        const count = toolId === 'pdf-unlock' ? null : await inspectPdfPageCount(f);
        added.push({ id: crypto.randomUUID(), file: f, pageCount: count });
      }
      if (added.length === 0) {
        setError(isBn ? 'অনুগ্রহ করে বৈধ PDF ফাইল নির্বাচন করুন।' : 'Please select valid PDF files.');
        return;
      }

      const isMerge = toolId === 'pdf-merge';
      const nextList = isMerge ? [...pdfs, ...added] : [added[0]];
      setPdfs(nextList);

      const first = nextList[0];
      const needsPageThumbs = [
        'pdf-reorder',
        'pdf-extract-pages',
        'pdf-delete-pages',
        'pdf-highlight',
        'pdf-sign',
        'pdf-viewer',
      ].includes(toolId);

      if (first && needsPageThumbs) {
        const scale = toolId === 'pdf-viewer' || toolId === 'pdf-highlight' || toolId === 'pdf-sign' ? 1.5 : 0.65;
        const rendered = await renderPdfPagesToImages(first.file, {
          scale,
          format: 'image/jpeg',
          maxPages: toolId === 'pdf-viewer' ? 30 : 25,
          onProgress: setProgress,
        });
        setThumbnails(rendered);
        setSelectedPagesOrder(rendered.map((r) => r.pageNumber));
        setDeletedSet(new Set());
        setActivePageNum(1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load PDF.');
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  // Signature drawing handlers
  const startSigStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d')!;
    sigDrawingRef.current = true;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(
      ((e.clientX - rect.left) / rect.width) * canvas.width,
      ((e.clientY - rect.top) / rect.height) * canvas.height,
    );
  };

  const moveSigStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!sigDrawingRef.current) return;
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d')!;
    ctx.lineTo(
      ((e.clientX - rect.left) / rect.width) * canvas.width,
      ((e.clientY - rect.top) / rect.height) * canvas.height,
    );
    ctx.stroke();
  };

  const endSigStroke = () => {
    if (!sigDrawingRef.current) return;
    sigDrawingRef.current = false;
    if (sigCanvasRef.current) {
      setSigDataUrl(sigCanvasRef.current.toDataURL('image/png'));
    }
  };

  const clearSignaturePad = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height);
    setSigDataUrl('');
  };

  const activeHighlightThumb = useMemo(
    () => thumbnails.find((t) => t.pageNumber === activePageNum) ?? thumbnails[0] ?? null,
    [thumbnails, activePageNum],
  );

  const handleRunPdfAction = async () => {
    setBusy(true);
    setError(null);
    setStatus(null);
    setProgress(10);

    try {
      if (toolId === 'pdf-merge') {
        if (pdfs.length < 2) throw new Error(isBn ? 'মার্জ করতে অন্তত ২টি PDF যোগ করুন।' : 'Add at least 2 PDFs.');
        const bytes = await mergePdfFiles(pdfs.map((p) => p.file));
        setResultPdfBytes(bytes);
        setResultFilename('merged-document.pdf');
        setStatus(isBn ? 'সব PDF একত্রিত করা হয়েছে!' : 'PDFs merged successfully.');
        return;
      }

      if (!primaryPdf) throw new Error(isBn ? 'অনুগ্রহ করে একটি PDF ফাইল নির্বাচন করুন।' : 'Select a PDF first.');

      if (toolId === 'pdf-split') {
        const groups = rangeText
          .split(';')
          .map((g) => g.trim())
          .filter(Boolean);
        const total = primaryPdf.pageCount ?? 1;
        const effectiveGroups =
          groups.length > 0
            ? groups
            : Array.from({ length: total }, (_, idx) => String(idx + 1));
        const chunks = await splitPdfIntoChunks(primaryPdf.file, effectiveGroups);
        if (chunks.length === 0) throw new Error(isBn ? 'বৈধ পেজ রেঞ্জ দিন (যেমন 1-2; 3-4)।' : 'Enter valid ranges.');
        setSplitResults(chunks);
        setStatus(
          isBn
            ? `${localizeDigits(chunks.length, language)}টি অংশে বিভক্ত হয়েছে।`
            : `Split into ${chunks.length} PDF files.`,
        );
      } else if (toolId === 'pdf-compress') {
        const out = await compressPdfDocument(primaryPdf.file, compressMode, {
          quality: compressQuality / 100,
          scale: compressQuality < 60 ? 1.15 : 1.5,
          onProgress: setProgress,
        });
        setResultPdfBytes(out);
        setResultFilename(`compressed-${primaryPdf.file.name}`);
        setStatus(
          isBn
            ? `কমপ্রেস সম্পন্ন: ${formatFileSize(primaryPdf.file.size, language)} → ${formatFileSize(out.byteLength, language)}`
            : `Compressed: ${formatFileSize(primaryPdf.file.size, language)} → ${formatFileSize(out.byteLength, language)}`,
        );
      } else if (toolId === 'pdf-reorder') {
        const out = await exportPdfSelectedPages(primaryPdf.file, selectedPagesOrder);
        setResultPdfBytes(out);
        setResultFilename(`reordered-${primaryPdf.file.name}`);
        setStatus(isBn ? 'পৃষ্ঠার ক্রম সংরক্ষণ হয়েছে!' : 'Pages reordered.');
      } else if (toolId === 'pdf-extract-pages') {
        const total = primaryPdf.pageCount ?? thumbnails.length;
        const chosen = parsePageRangeExpression(rangeText, total);
        const out = await exportPdfSelectedPages(primaryPdf.file, chosen);
        setResultPdfBytes(out);
        setResultFilename(`extracted-${primaryPdf.file.name}`);
        setStatus(
          isBn
            ? `${localizeDigits(chosen.length, language)}টি পৃষ্ঠা আলাদা করা হয়েছে।`
            : `Extracted ${chosen.length} pages.`,
        );
      } else if (toolId === 'pdf-delete-pages') {
        const total = primaryPdf.pageCount ?? thumbnails.length;
        const keep = Array.from({ length: total }, (_, idx) => idx + 1).filter(
          (p) => !deletedSet.has(p),
        );
        if (keep.length === 0) throw new Error(isBn ? 'সব পৃষ্ঠা বাদ দেওয়া যাবে না।' : 'Cannot delete all pages.');
        const out = await exportPdfSelectedPages(primaryPdf.file, keep);
        setResultPdfBytes(out);
        setResultFilename(`cleaned-${primaryPdf.file.name}`);
        setStatus(isBn ? 'নির্বাচিত পৃষ্ঠাগুলো বাদ দেওয়া হয়েছে।' : 'Deleted selected pages.');
      } else if (toolId === 'pdf-rotate') {
        const total = primaryPdf.pageCount ?? 1;
        const targets = rangeText.trim()
          ? parsePageRangeExpression(rangeText, total)
          : undefined;
        const out = await rotatePdfDocument(primaryPdf.file, rotateDeg, targets);
        setResultPdfBytes(out);
        setResultFilename(`rotated-${primaryPdf.file.name}`);
        setStatus(isBn ? 'PDF পৃষ্ঠা ঘোরানো হয়েছে!' : 'Pages rotated.');
      } else if (toolId === 'pdf-page-numbers') {
        const out = await addPageNumbersToPdf(primaryPdf.file, {
          position: pageNumPos,
          format: pageNumFormat,
          startFrom: 1,
        });
        setResultPdfBytes(out);
        setResultFilename(`numbered-${primaryPdf.file.name}`);
        setStatus(isBn ? 'পৃষ্ঠা নম্বর যুক্ত হয়েছে!' : 'Page numbers added.');
      } else if (toolId === 'pdf-watermark') {
        const out = await addWatermarkToPdf(primaryPdf.file, {
          text: wmText,
          opacity: wmOpacity / 100,
          fontSize: wmSize,
          angleDeg: 35,
        });
        setResultPdfBytes(out);
        setResultFilename(`watermarked-${primaryPdf.file.name}`);
        setStatus(isBn ? 'ওয়াটারমার্ক যুক্ত হয়েছে!' : 'Watermark applied.');
      } else if (toolId === 'pdf-to-images') {
        const imgs = await renderPdfPagesToImages(primaryPdf.file, {
          scale: 2,
          format: 'image/png',
          onProgress: setProgress,
        });
        setThumbnails(imgs);
        setStatus(
          isBn
            ? `${localizeDigits(imgs.length, language)}টি পৃষ্ঠার ছবি তৈরি হয়েছে।`
            : `Rendered ${imgs.length} page images.`,
        );
      } else if (toolId === 'pdf-to-text') {
        const res = await extractTextFromPdfPages(primaryPdf.file, setProgress);
        setExtractedText(res.fullText);
        setStatus(
          res.fullText
            ? isBn
              ? 'PDF থেকে টেক্সট বের করা হয়েছে।'
              : 'Text extracted.'
            : isBn
              ? 'এই PDF-টি স্ক্যান করা ছবি হতে পারে; টেক্সট পেতে "OCR ও টেক্সট এক্সট্রাকশন" ব্যবহার করুন।'
              : 'No selectable text found. Try OCR for scanned PDFs.',
        );
      } else if (toolId === 'pdf-highlight') {
        if (highlights.length === 0) throw new Error(isBn ? 'পৃষ্ঠার ওপর অন্তত একটি হাইলাইট আঁকুন।' : 'Draw a highlight box on the page first.');
        const out = await applyHighlightsToPdf(primaryPdf.file, highlights);
        setResultPdfBytes(out);
        setResultFilename(`highlighted-${primaryPdf.file.name}`);
        setStatus(isBn ? 'হাইলাইট সংরক্ষণ হয়েছে!' : 'Highlights embedded in PDF.');
      } else if (toolId === 'pdf-sign') {
        if (!sigDataUrl) throw new Error(isBn ? 'স্বাক্ষর আঁকুন অথবা আপলোড করুন।' : 'Draw or upload a signature first.');
        const out = await embedSignatureInPdf(primaryPdf.file, sigDataUrl, {
          pageNumber: activePageNum,
          ...sigPos,
        });
        setResultPdfBytes(out);
        setResultFilename(`signed-${primaryPdf.file.name}`);
        setStatus(isBn ? 'PDF-তে স্বাক্ষর যুক্ত হয়েছে!' : 'Signature placed in PDF.');
      } else if (toolId === 'pdf-unlock') {
        if (!pdfPassword.trim()) throw new Error(isBn ? 'অনুমোদিত বর্তমান পাসওয়ার্ড লিখুন।' : 'Enter current password.');
        const out = await unlockAuthorizedPdf(primaryPdf.file, pdfPassword, setProgress);
        setResultPdfBytes(out);
        setResultFilename(`unlocked-${primaryPdf.file.name}`);
        setStatus(isBn ? 'পাসওয়ার্ড-মুক্ত PDF তৈরি হয়েছে!' : 'Unlocked PDF ready.');
      } else if (toolId === 'pdf-crop') {
        const out = await cropPdfMargins(primaryPdf.file, cropMargins);
        setResultPdfBytes(out);
        setResultFilename(`cropped-${primaryPdf.file.name}`);
        setStatus(isBn ? 'PDF মার্জিন ক্রপ সম্পন্ন হয়েছে!' : 'PDF cropped.');
      } else if (toolId === 'pdf-print-layout') {
        const out = await createPrintLayoutPdf(primaryPdf.file, nUpCount, nUpOrient);
        setResultPdfBytes(out);
        setResultFilename(`print-${nUpCount}up-${primaryPdf.file.name}`);
        setStatus(isBn ? 'প্রিন্ট লেআউট PDF তৈরি হয়েছে!' : 'Print layout PDF created.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF operation failed.');
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  // Dedicated disclosure for Password Protect PDF
  if (toolId === 'pdf-protect') {
    return (
      <Card className="p-6 space-y-3">
        <div className="flex items-start gap-3">
          <span className="h-10 w-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Lock className="h-5 w-5" />
          </span>
          <div className="space-y-1.5">
            <h3 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {isBn
                ? 'সার্ভার এনক্রিপশন সার্ভিস প্রয়োজন (AES-256 PDF Lock)'
                : 'Requires Server-Side PDF Encryption Service'}
            </h3>
            <p className="text-[13.5px] text-[#334155] dark:text-[#CBD5E1] leading-[1.68]">
              {isBn
                ? 'স্ট্যান্ডার্ড ব্রাউজার লাইব্রেরি (pdf-lib) দ্বারা নিরাপদ AES-256 PDF পাসওয়ার্ড এনক্রিপশন সমর্থিত নয়। অনুমোদিত ব্যবহারকারীর জানা পাসওয়ার্ড সরানোর জন্য "অনুমোদিত ক্ষেত্রে পাসওয়ার্ড সরানো" টুলটি সম্পূর্ণ কার্যকরভাবে ব্রাউজারে চলে, আর নতুন পাসওয়ার্ড লক করার জন্য সার্ভার-সাইড QPDF বা Cloud PDF Security API প্রয়োজন।'
                : 'Standard browser pdf-lib does not support writing AES-256 encrypted PDFs. To avoid weak/fake protection, strong PDF password locking requires a server-side QPDF binary or Cloud PDF Security API. Note that "Unlock Authorized PDF" works completely in-browser.'}
            </p>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf"
        multiple={toolId === 'pdf-merge'}
        className="hidden"
        onChange={(e) => {
          void handleLoadPdfs(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Top Upload & Output Bar */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" onClick={() => fileInputRef.current?.click()}>
            <FilePlus2 className="h-4 w-4" />
            <span>
              {toolId === 'pdf-merge'
                ? isBn
                  ? 'PDF ফাইলসমূহ যোগ করুন'
                  : 'Add PDFs'
                : isBn
                  ? 'PDF ফাইল নির্বাচন করুন'
                  : 'Choose PDF'}
            </span>
          </Button>
          {pdfs.length > 0 && (
            <Button variant="ghost" size="sm" onClick={resetAll}>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{isBn ? 'নতুন ফাইল' : 'Reset'}</span>
            </Button>
          )}
        </div>

        {resultPdfBytes && (
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => downloadUint8Array(resultPdfBytes, resultFilename)}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isBn ? 'ডাউনলোড PDF' : 'Download PDF'}</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                const buf = resultPdfBytes.buffer.slice(
                  resultPdfBytes.byteOffset,
                  resultPdfBytes.byteOffset + resultPdfBytes.byteLength,
                ) as ArrayBuffer;
                void shareOrCopyOutput({
                  title: resultFilename,
                  blob: new Blob([buf], { type: 'application/pdf' }),
                  filename: resultFilename,
                });
              }}
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{isBn ? 'শেয়ার' : 'Share'}</span>
            </Button>
          </div>
        )}
      </Card>

      {busy && <ProgressBar value={progress} max={100} />}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-950/30 px-4 py-3 text-[13px] text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {status && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-950/30 px-4 py-2.5 text-[13px] text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <Check className="h-4 w-4 shrink-0" />
          <span>{status}</span>
        </div>
      )}

      {pdfs.length === 0 ? (
        <Card className="py-12 text-center space-y-2">
          <p className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {isBn ? 'কাজ শুরু করতে একটি PDF ফাইল নির্বাচন করুন' : 'Select a PDF file to get started'}
          </p>
          <p className="text-[13px] text-[#475569] dark:text-[#94A3B8]">
            {isBn
              ? 'ফাইল আপনার ব্রাউজারেই প্রসেস হবে—কোনো সার্ভারে আপলোড হয় না।'
              : 'All PDF processing runs privately in your browser.'}
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Loaded File List */}
          <Card className="p-4 space-y-2">
            {pdfs.map((entry, idx) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-b last:border-b-0 border-[#E2E8F0] dark:border-[#273651] text-xs"
              >
                <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate max-w-md">
                  {idx + 1}. {entry.file.name}
                </span>
                <div className="flex items-center gap-3 font-mono tabular-nums text-[#475569] dark:text-[#94A3B8]">
                  <span>{formatFileSize(entry.file.size, language)}</span>
                  {entry.pageCount && (
                    <span>
                      {isBn
                        ? `${localizeDigits(entry.pageCount, language)} পৃষ্ঠা`
                        : `${entry.pageCount} pages`}
                    </span>
                  )}
                  {toolId === 'pdf-merge' && (
                    <button
                      type="button"
                      onClick={() => setPdfs((prev) => prev.filter((p) => p.id !== entry.id))}
                      className="text-rose-600 hover:underline cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </Card>

          {/* Tool-specific Workspaces */}
          {toolId === 'pdf-viewer' && thumbnails.length > 0 && (
            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                  {isBn
                    ? `পৃষ্ঠা সংখ্যা: ${localizeDigits(thumbnails.length, language)}`
                    : `Total Pages: ${thumbnails.length}`}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setViewerZoom((z) => Math.max(0.6, z - 0.15))}
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </Button>
                  <span className="text-xs font-mono tabular-nums px-1.5">
                    {Math.round(viewerZoom * 100)}%
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setViewerZoom((z) => Math.min(2, z + 0.15))}
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <div className="max-h-[65vh] overflow-y-auto space-y-4 bg-[#E2E8F0] dark:bg-[#0B1120] p-4 rounded-xl">
                {thumbnails.map((pg) => (
                  <div key={pg.pageNumber} className="flex flex-col items-center gap-1">
                    <img
                      src={pg.dataUrl}
                      alt={`Page ${pg.pageNumber}`}
                      style={{ width: `${Math.round(620 * viewerZoom)}px`, maxWidth: '100%' }}
                      className="rounded shadow-md bg-white"
                    />
                    <span className="text-[11px] font-mono text-[#475569] dark:text-[#94A3B8]">
                      Page {pg.pageNumber}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {toolId === 'pdf-reorder' && thumbnails.length > 0 && (
            <Card className="p-4 space-y-3">
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                {isBn
                  ? 'বামে/ডানে বাটনে ক্লিক করে পৃষ্ঠার ক্রম সাজান, তারপর নিচে সেভ করুন।'
                  : 'Move pages left/right to reorder, then save.'}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                {selectedPagesOrder.map((pgNum, idx) => {
                  const thumb = thumbnails.find((t) => t.pageNumber === pgNum);
                  return (
                    <div
                      key={`${pgNum}-${idx}`}
                      className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] p-2 space-y-2"
                    >
                      {thumb && (
                        <img
                          src={thumb.dataUrl}
                          alt={`Page ${pgNum}`}
                          className="h-32 w-full object-contain bg-slate-50 rounded"
                        />
                      )}
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span>P.{pgNum}</span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              setSelectedPagesOrder((prev) => {
                                const next = [...prev];
                                [next[idx], next[idx - 1]] = [next[idx - 1], next[idx]];
                                return next;
                              })
                            }
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowLeft className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === selectedPagesOrder.length - 1}
                            onClick={() =>
                              setSelectedPagesOrder((prev) => {
                                const next = [...prev];
                                [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                return next;
                              })
                            }
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {toolId === 'pdf-delete-pages' && thumbnails.length > 0 && (
            <Card className="p-4 space-y-3">
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                {isBn ? 'যেসব পৃষ্ঠা মুছতে চান সেগুলোতে ক্লিক করুন:' : 'Click pages to mark for removal:'}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                {thumbnails.map((thumb) => {
                  const marked = deletedSet.has(thumb.pageNumber);
                  return (
                    <button
                      key={thumb.pageNumber}
                      type="button"
                      onClick={() =>
                        setDeletedSet((prev) => {
                          const next = new Set(prev);
                          if (next.has(thumb.pageNumber)) next.delete(thumb.pageNumber);
                          else next.add(thumb.pageNumber);
                          return next;
                        })
                      }
                      className={`rounded-xl border p-2 text-center cursor-pointer transition-colors ${
                        marked
                          ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/35 opacity-70'
                          : 'border-[#DDE4F0] dark:border-[#273651]'
                      }`}
                    >
                      <img
                        src={thumb.dataUrl}
                        alt={`Page ${thumb.pageNumber}`}
                        className="h-24 w-full object-contain rounded"
                      />
                      <span className="block mt-1 text-xs font-mono font-semibold">
                        {marked ? `✕ Page ${thumb.pageNumber}` : `Page ${thumb.pageNumber}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}

          {(toolId === 'pdf-split' || toolId === 'pdf-extract-pages') && (
            <Card className="p-4 space-y-3">
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold">
                  {toolId === 'pdf-split'
                    ? isBn
                      ? 'পেজ রেঞ্জ গ্রুপ (যেমন 1-2; 3-5 — খালি রাখলে প্রতি পৃষ্ঠা আলাদা হবে)'
                      : 'Split ranges separated by semicolon (e.g. 1-2; 3-5; leave blank to split all pages)'
                    : isBn
                      ? 'যে পৃষ্ঠাগুলো বের করবেন (যেমন 1, 3, 5-7)'
                      : 'Pages to extract (e.g. 1, 3, 5-7)'}
                </span>
                <Input
                  value={rangeText}
                  onChange={(e) => setRangeText(e.target.value)}
                  placeholder={toolId === 'pdf-split' ? '1-2; 3-4' : '1, 3, 5-6'}
                />
              </label>

              {splitResults.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {splitResults.map((chunk, i) => (
                    <Button
                      key={i}
                      variant="secondary"
                      size="sm"
                      onClick={() => downloadUint8Array(chunk.bytes, `split-${chunk.label}.pdf`)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Pages {chunk.label}</span>
                    </Button>
                  ))}
                </div>
              )}
            </Card>
          )}

          {toolId === 'pdf-compress' && (
            <Card className="p-4 space-y-3">
              <Select
                value={compressMode}
                onChange={(e) => setCompressMode(e.target.value as 'structure' | 'raster')}
              >
                <option value="raster">
                  {isBn ? 'স্মার্ট সাইজ কমানো (ছবি অপ্টিমাইজ)' : 'Strong Size Reduction (Optimize Pages)'}
                </option>
                <option value="structure">
                  {isBn ? 'লসলেস স্ট্রাকচার অপ্টিমাইজ' : 'Lossless Structure Cleanup'}
                </option>
              </Select>
              {compressMode === 'raster' && (
                <label className="block space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>{isBn ? 'কোয়ালিটি' : 'Compression Quality'}</span>
                    <span className="font-mono">{compressQuality}%</span>
                  </div>
                  <input
                    type="range"
                    min={30}
                    max={92}
                    value={compressQuality}
                    onChange={(e) => setCompressQuality(Number(e.target.value))}
                    className="w-full accent-[#2563EB]"
                  />
                </label>
              )}
            </Card>
          )}

          {toolId === 'pdf-rotate' && (
            <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                value={String(rotateDeg)}
                onChange={(e) => setRotateDeg(Number(e.target.value) as 90 | 180 | 270)}
              >
                <option value="90">90° (Clockwise)</option>
                <option value="180">180°</option>
                <option value="270">270° (Counter-Clockwise)</option>
              </Select>
              <Input
                value={rangeText}
                onChange={(e) => setRangeText(e.target.value)}
                placeholder={isBn ? 'সব পৃষ্ঠার জন্য খালি রাখুন বা লিখুন: 1,3' : 'All pages or e.g. 1,3'}
              />
            </Card>
          )}

          {toolId === 'pdf-page-numbers' && (
            <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                value={pageNumPos}
                onChange={(e) => setPageNumPos(e.target.value as typeof pageNumPos)}
              >
                <option value="bottom-center">{isBn ? 'নিচে মাঝখানে' : 'Bottom Center'}</option>
                <option value="bottom-right">{isBn ? 'নিচে ডানে' : 'Bottom Right'}</option>
                <option value="top-right">{isBn ? 'উপরে ডানে' : 'Top Right'}</option>
              </Select>
              <Select
                value={pageNumFormat}
                onChange={(e) => setPageNumFormat(e.target.value as typeof pageNumFormat)}
              >
                <option value="page-of">Page 1 of N</option>
                <option value="number">1, 2, 3</option>
                <option value="dash">- 1 -</option>
              </Select>
            </Card>
          )}

          {toolId === 'pdf-watermark' && (
            <Card className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                value={wmText}
                onChange={(e) => setWmText(e.target.value)}
                placeholder={isBn ? 'জলছাপের লেখা…' : 'Watermark text…'}
              />
              <Input
                type="number"
                min={12}
                max={96}
                value={wmSize}
                onChange={(e) => setWmSize(Number(e.target.value) || 40)}
                placeholder="Font size"
              />
              <Input
                type="number"
                min={5}
                max={85}
                value={wmOpacity}
                onChange={(e) => setWmOpacity(Number(e.target.value) || 25)}
                placeholder="Opacity %"
              />
            </Card>
          )}

          {toolId === 'pdf-crop' && (
            <Card className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
                <label key={side} className="space-y-1">
                  <span className="capitalize font-semibold">{side} (%)</span>
                  <Input
                    type="number"
                    min={0}
                    max={40}
                    value={cropMargins[side]}
                    onChange={(e) =>
                      setCropMargins((prev) => ({
                        ...prev,
                        [side]: Math.max(0, Math.min(40, Number(e.target.value) || 0)),
                      }))
                    }
                  />
                </label>
              ))}
            </Card>
          )}

          {toolId === 'pdf-print-layout' && (
            <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                value={String(nUpCount)}
                onChange={(e) => setNUpCount(Number(e.target.value) as 2 | 4)}
              >
                <option value="2">{isBn ? '১ শিটে ২ পৃষ্ঠা (2-up)' : '2 Pages per Sheet'}</option>
                <option value="4">{isBn ? '১ শিটে ৪ পৃষ্ঠা (4-up)' : '4 Pages per Sheet'}</option>
              </Select>
              <Select
                value={nUpOrient}
                onChange={(e) => setNUpOrient(e.target.value as 'portrait' | 'landscape')}
              >
                <option value="landscape">{isBn ? 'আড়াআড়ি (Landscape)' : 'Landscape'}</option>
                <option value="portrait">{isBn ? 'লম্বালম্বি (Portrait)' : 'Portrait'}</option>
              </Select>
            </Card>
          )}

          {toolId === 'pdf-unlock' && (
            <Card className="p-4 space-y-2">
              <label className="block space-y-1 text-xs">
                <span className="font-semibold">
                  {isBn ? 'PDF-টির অনুমোদিত পাসওয়ার্ড দিন' : 'Authorized PDF Password'}
                </span>
                <Input
                  type="password"
                  value={pdfPassword}
                  onChange={(e) => setPdfPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </label>
            </Card>
          )}

          {toolId === 'pdf-highlight' && activeHighlightThumb && (
            <Card className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Select
                    value={String(activePageNum)}
                    onChange={(e) => setActivePageNum(Number(e.target.value))}
                    className="h-9 min-h-[36px] text-xs w-32"
                  >
                    {thumbnails.map((pg) => (
                      <option key={pg.pageNumber} value={pg.pageNumber}>
                        Page {pg.pageNumber}
                      </option>
                    ))}
                  </Select>
                  <Select
                    value={hlColor}
                    onChange={(e) => setHlColor(e.target.value as typeof hlColor)}
                    className="h-9 min-h-[36px] text-xs w-28"
                  >
                    <option value="yellow">Yellow</option>
                    <option value="green">Green</option>
                    <option value="pink">Pink</option>
                  </Select>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setHighlights([])}>
                  {isBn ? 'হাইলাইট মুছুন' : 'Clear Highlights'}
                </Button>
              </div>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                {isBn ? 'পৃষ্ঠার যে অংশ হাইলাইট করতে চান সেখানে মাউস বা আঙুল টেনে বক্স আঁকুন।' : 'Click and drag across the page to place highlight rectangles.'}
              </p>
              <div
                ref={hlSurfaceRef}
                onPointerDown={(e) => {
                  const rect = hlSurfaceRef.current?.getBoundingClientRect();
                  if (!rect) return;
                  setHlDragStart({
                    x: (e.clientX - rect.left) / rect.width,
                    y: (e.clientY - rect.top) / rect.height,
                  });
                }}
                onPointerUp={(e) => {
                  if (!hlDragStart || !hlSurfaceRef.current) return;
                  const rect = hlSurfaceRef.current.getBoundingClientRect();
                  const x2 = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  const y2 = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                  const xNorm = Math.min(hlDragStart.x, x2);
                  const yNorm = Math.min(hlDragStart.y, y2);
                  const wNorm = Math.abs(x2 - hlDragStart.x);
                  const hNorm = Math.abs(y2 - hlDragStart.y);
                  if (wNorm > 0.02 && hNorm > 0.01) {
                    setHighlights((prev) => [
                      ...prev,
                      { pageNumber: activePageNum, xNorm, yNorm, wNorm, hNorm, color: hlColor },
                    ]);
                  }
                  setHlDragStart(null);
                }}
                className="relative max-w-xl mx-auto border rounded-lg overflow-hidden select-none touch-none cursor-crosshair"
              >
                <img
                  src={activeHighlightThumb.dataUrl}
                  alt={`Page ${activePageNum}`}
                  draggable={false}
                  className="w-full block pointer-events-none"
                />
                {highlights
                  .filter((h) => h.pageNumber === activePageNum)
                  .map((h, i) => (
                    <div
                      key={i}
                      style={{
                        left: `${h.xNorm * 100}%`,
                        top: `${h.yNorm * 100}%`,
                        width: `${h.wNorm * 100}%`,
                        height: `${h.hNorm * 100}%`,
                      }}
                      className={`absolute pointer-events-none opacity-45 ${
                        h.color === 'green'
                          ? 'bg-emerald-300'
                          : h.color === 'pink'
                            ? 'bg-pink-300'
                            : 'bg-yellow-300'
                      }`}
                    />
                  ))}
              </div>
            </Card>
          )}

          {toolId === 'pdf-sign' && (
            <Card className="p-4 space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <PenTool className="h-3.5 w-3.5 text-rose-600" />
                      <span>{isBn ? 'এখানে স্বাক্ষর আঁকুন অথবা ছবি আপলোড করুন' : 'Draw or Upload Signature'}</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        ref={sigUploadRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') setSigDataUrl(reader.result);
                          };
                          reader.readAsDataURL(file);
                          e.target.value = '';
                        }}
                      />
                      <Button variant="secondary" size="sm" onClick={() => sigUploadRef.current?.click()}>
                        {isBn ? 'ছবি নিন' : 'Upload'}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={clearSignaturePad}>
                        {isBn ? 'মুছুন' : 'Clear'}
                      </Button>
                    </div>
                  </div>
                  <canvas
                    ref={sigCanvasRef}
                    width={460}
                    height={150}
                    onPointerDown={startSigStroke}
                    onPointerMove={moveSigStroke}
                    onPointerUp={endSigStroke}
                    onPointerLeave={endSigStroke}
                    className="w-full h-36 rounded-xl border border-[#CBD5E1] bg-white touch-none cursor-crosshair"
                  />
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <label className="space-y-1">
                      <span>{isBn ? 'পৃষ্ঠা' : 'Page'}</span>
                      <Select
                        value={String(activePageNum)}
                        onChange={(e) => setActivePageNum(Number(e.target.value))}
                      >
                        {thumbnails.map((t) => (
                          <option key={t.pageNumber} value={t.pageNumber}>
                            {t.pageNumber}
                          </option>
                        ))}
                      </Select>
                    </label>
                    <label className="space-y-1">
                      <span>X ({Math.round(sigPos.xNorm * 100)}%)</span>
                      <input
                        type="range"
                        min={5}
                        max={75}
                        value={Math.round(sigPos.xNorm * 100)}
                        onChange={(e) => setSigPos((p) => ({ ...p, xNorm: Number(e.target.value) / 100 }))}
                        className="w-full accent-[#2563EB]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>Y ({Math.round(sigPos.yNorm * 100)}%)</span>
                      <input
                        type="range"
                        min={5}
                        max={88}
                        value={Math.round(sigPos.yNorm * 100)}
                        onChange={(e) => setSigPos((p) => ({ ...p, yNorm: Number(e.target.value) / 100 }))}
                        className="w-full accent-[#2563EB]"
                      />
                    </label>
                  </div>
                </div>

                {activeHighlightThumb && (
                  <div className="relative max-w-sm mx-auto border rounded-lg overflow-hidden bg-white">
                    <img src={activeHighlightThumb.dataUrl} alt="Page" className="w-full block" />
                    {sigDataUrl && (
                      <img
                        src={sigDataUrl}
                        alt="Signature preview"
                        style={{
                          left: `${sigPos.xNorm * 100}%`,
                          top: `${sigPos.yNorm * 100}%`,
                          width: `${sigPos.widthNorm * 100}%`,
                        }}
                        className="absolute pointer-events-none"
                      />
                    )}
                  </div>
                )}
              </div>
            </Card>
          )}

          {/* Execute Button (for action tools) */}
          {toolId !== 'pdf-viewer' && (
            <div className="flex justify-end">
              <Button variant="primary" disabled={busy} onClick={() => void handleRunPdfAction()}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{isBn ? 'সম্পন্ন ও প্রস্তুত করুন' : 'Run PDF Tool'}</span>
              </Button>
            </div>
          )}

          {/* PDF to Images Output Grid */}
          {toolId === 'pdf-to-images' && thumbnails.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {thumbnails.map((pg) => (
                <Card key={pg.pageNumber} className="p-3 space-y-2">
                  <img src={pg.dataUrl} alt={`Page ${pg.pageNumber}`} className="h-44 w-full object-contain bg-slate-50 rounded" />
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono">Page {pg.pageNumber}</span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        const r = await fetch(pg.dataUrl);
                        downloadBlob(await r.blob(), `page-${pg.pageNumber}.png`);
                      }}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>PNG</span>
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {/* PDF to Text Output */}
          {toolId === 'pdf-to-text' && extractedText && (
            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">{isBn ? 'বের করা টেক্সট' : 'Extracted Text'}</span>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void navigator.clipboard?.writeText(extractedText)}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{isBn ? 'কপি' : 'Copy'}</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      downloadBlob(
                        new Blob([extractedText], { type: 'text/plain;charset=utf-8' }),
                        'extracted-text.txt',
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>TXT</span>
                  </Button>
                </div>
              </div>
              <textarea
                value={extractedText}
                onChange={(e) => setExtractedText(e.target.value)}
                rows={10}
                className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#334666] bg-white dark:bg-[#0F172A] p-3 text-[13.5px] leading-relaxed"
              />
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
