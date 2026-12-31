import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  FileDown,
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  Loader2,
  RotateCcw,
  RotateCw,
  Share2,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { localizeDigits } from '../../../utils/formatters';
import { formatFileSize } from '../../../services/noteAttachmentsService';
import {
  addWatermarkToCanvas,
  applyTransformAndFilters,
  canvasToBlob,
  cleanSignatureCanvas,
  compressCanvasToTargetKb,
  cropAndResizeCanvas,
  fileToCanvas,
  removeUniformBackground,
  renderPassportSheet,
  renderPhotoCollage,
} from '../../../utils/imageProcessing';
import {
  imagesToPdfDocument,
  renderPdfPagesToImages,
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

interface LoadedImageEntry {
  id: string;
  name: string;
  originalSize: number;
  canvas: HTMLCanvasElement;
}

export function ImageWorkbench({ toolId }: { toolId: string }) {
  const { language } = useApp();
  const isBn = language === 'bn';

  const [images, setImages] = useState<LoadedImageEntry[]>([]);
  const [pdfPages, setPdfPages] = useState<RenderedPdfPageInfo[]>([]);
  const [pdfScale, setPdfScale] = useState<number>(2);
  const [pdfImgFormat, setPdfImgFormat] = useState<'image/png' | 'image/jpeg'>('image/png');

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  // Common Image Controls
  const [quality, setQuality] = useState(85);
  const [targetKb, setTargetKb] = useState(100);
  const [useTargetKb, setUseTargetKb] = useState(toolId === 'img-job-photo');
  const [targetWidth, setTargetWidth] = useState(toolId === 'img-job-photo' ? 300 : 800);
  const [targetHeight, setTargetHeight] = useState(toolId === 'img-job-photo' ? 300 : 800);
  const [keepAspect, setKeepAspect] = useState(toolId === 'img-resolution');
  const [cropAspect, setCropAspect] = useState<'free' | '1:1' | '4:3' | '16:9' | '300x300' | '300x80'>(
    toolId === 'img-passport' ? '1:1' : 'free',
  );
  const [rotateDeg, setRotateDeg] = useState<0 | 90 | 180 | 270>(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [enhanceLevel, setEnhanceLevel] = useState(toolId === 'img-enhance' ? 40 : 0);

  // BG Remove / Signature / Passport
  const [bgTolerance, setBgTolerance] = useState(48);
  const [bgReplaceColor, setBgReplaceColor] = useState<string>('transparent');
  const [passportPreset, setPassportPreset] = useState<'413x531' | '472x590' | '600x600'>('413x531');
  const [passportSheetCount, setPassportSheetCount] = useState<4 | 6 | 8>(6);
  const [jobPreset, setJobPreset] = useState<'photo-300x300' | 'sig-300x80'>('photo-300x300');
  const [sigSensitivity, setSigSensitivity] = useState(55);
  const [sigTransparent, setSigTransparent] = useState(true);

  // Watermark & Collage
  const [wmText, setWmText] = useState('Career Desk');
  const [wmOpacity, setWmOpacity] = useState(35);
  const [wmSize, setWmSize] = useState(36);
  const [wmColor, setWmColor] = useState('#1E3A8A');
  const [wmMode, setWmMode] = useState<'center' | 'bottom-right' | 'tiled'>('center');
  const [collageLayout, setCollageLayout] = useState<'2-col' | '3-col' | '2x2'>('2-col');
  const [collageBg, setCollageBg] = useState('#FFFFFF');

  // Preview output state
  const [resultPreviewUrl, setResultPreviewUrl] = useState<string | null>(null);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultExt, setResultExt] = useState<'png' | 'jpg' | 'pdf'>('jpg');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setError(null);
    setStatus(null);
    setResultPreviewUrl(null);
    setResultBlob(null);
    if (toolId === 'img-job-photo') {
      setJobPreset('photo-300x300');
      setTargetWidth(300);
      setTargetHeight(300);
      setTargetKb(100);
      setUseTargetKb(true);
    } else if (toolId === 'img-passport') {
      setTargetWidth(413);
      setTargetHeight(531);
    }
  }, [toolId]);

  const primary = images[0] ?? null;

  const handleLoadImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const loaded: LoadedImageEntry[] = [];
      for (let i = 0; i < files.length; i += 1) {
        const f = files[i];
        if (!f.type.startsWith('image/')) continue;
        const canvas = await fileToCanvas(f, 2400);
        loaded.push({
          id: crypto.randomUUID(),
          name: f.name,
          originalSize: f.size,
          canvas,
        });
      }
      if (loaded.length === 0) {
        setError(isBn ? 'অনুগ্রহ করে বৈধ ছবি (JPG/PNG/WEBP) নির্বাচন করুন।' : 'Choose valid image files.');
        return;
      }
      const multiAllowed =
        toolId === 'img-multi-to-pdf' || toolId === 'img-collage';
      setImages((prev) => (multiAllowed ? [...prev, ...loaded] : [loaded[0]]));
      if (loaded[0] && toolId === 'img-resolution') {
        setTargetWidth(loaded[0].canvas.width);
        setTargetHeight(loaded[0].canvas.height);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to read image.');
    } finally {
      setBusy(false);
    }
  };

  const handlePdfToImages = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    setPdfPages([]);
    setProgress(5);
    try {
      const rendered = await renderPdfPagesToImages(file, {
        scale: pdfScale,
        format: pdfImgFormat,
        onProgress: setProgress,
      });
      setPdfPages(rendered);
      setStatus(
        isBn
          ? `মোট ${localizeDigits(rendered.length, language)}টি পৃষ্ঠা ছবি হিসেবে তৈরি হয়েছে।`
          : `Converted ${rendered.length} pages to images.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to convert PDF.');
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const computeCenterCropNorm = (
    srcW: number,
    srcH: number,
    aspect: typeof cropAspect,
  ): { x: number; y: number; w: number; h: number } => {
    if (aspect === 'free') return { x: 0, y: 0, w: 1, h: 1 };
    const ratio =
      aspect === '1:1' || aspect === '300x300'
        ? 1
        : aspect === '4:3'
          ? 4 / 3
          : aspect === '16:9'
            ? 16 / 9
            : 300 / 80;
    const srcRatio = srcW / Math.max(1, srcH);
    if (srcRatio > ratio) {
      const wNorm = ratio / srcRatio;
      return { x: (1 - wNorm) / 2, y: 0, w: wNorm, h: 1 };
    }
    const hNorm = srcRatio / ratio;
    return { x: 0, y: (1 - hNorm) / 2, w: 1, h: hNorm };
  };

  const handleProcessSingleOrMulti = async () => {
    setBusy(true);
    setError(null);
    setStatus(null);
    setProgress(15);

    try {
      if (toolId === 'img-to-pdf' || toolId === 'img-multi-to-pdf') {
        if (images.length === 0) throw new Error(isBn ? 'কমপক্ষে একটি ছবি দিন।' : 'Select at least one image.');
        const blobs: Blob[] = [];
        for (const item of images) {
          blobs.push(await canvasToBlob(item.canvas, 'image/jpeg', 0.92));
        }
        const pdfBytes = await imagesToPdfDocument(blobs, {
          pageSize: 'a4',
          marginPt: 20,
          onProgress: setProgress,
        });
        const buf = pdfBytes.buffer.slice(
          pdfBytes.byteOffset,
          pdfBytes.byteOffset + pdfBytes.byteLength,
        ) as ArrayBuffer;
        setResultBlob(new Blob([buf], { type: 'application/pdf' }));
        setResultExt('pdf');
        setResultPreviewUrl(null);
        downloadUint8Array(pdfBytes, 'images-converted.pdf');
        setStatus(isBn ? 'PDF তৈরি ও ডাউনলোড হয়েছে!' : 'PDF created and downloaded.');
        return;
      }

      if (toolId === 'img-collage') {
        if (images.length < 2) {
          throw new Error(isBn ? 'কোলাজ তৈরির জন্য অন্তত ২টি ছবি যোগ করুন।' : 'Add at least 2 images for a collage.');
        }
        const collage = renderPhotoCollage(
          images.map((i) => i.canvas),
          { layout: collageLayout, gap: 18, bgColor: collageBg },
        );
        const blob = await canvasToBlob(collage, 'image/png', 0.95);
        setResultBlob(blob);
        setResultExt('png');
        setResultPreviewUrl(collage.toDataURL('image/png'));
        setStatus(isBn ? 'কোলাজ ছবি তৈরি হয়েছে!' : 'Collage created.');
        return;
      }

      if (!primary) throw new Error(isBn ? 'অনুগ্রহ করে একটি ছবি নির্বাচন করুন।' : 'Select an image first.');

      let outCanvas: HTMLCanvasElement = primary.canvas;
      let targetMime: 'image/png' | 'image/jpeg' = 'image/jpeg';

      if (toolId === 'img-jpg-to-png') {
        targetMime = 'image/png';
      } else if (toolId === 'img-png-to-jpg') {
        const white = document.createElement('canvas');
        white.width = outCanvas.width;
        white.height = outCanvas.height;
        const wCtx = white.getContext('2d')!;
        wCtx.fillStyle = '#FFFFFF';
        wCtx.fillRect(0, 0, white.width, white.height);
        wCtx.drawImage(outCanvas, 0, 0);
        outCanvas = white;
        targetMime = 'image/jpeg';
      } else if (toolId === 'img-bg-remove') {
        outCanvas = removeUniformBackground(outCanvas, {
          tolerance: bgTolerance,
          feather: 14,
          replacementColor: bgReplaceColor === 'transparent' ? null : bgReplaceColor,
        });
        targetMime = bgReplaceColor === 'transparent' ? 'image/png' : 'image/jpeg';
      } else if (toolId === 'img-sig-clean') {
        outCanvas = cleanSignatureCanvas(outCanvas, {
          sensitivity: sigSensitivity,
          transparent: sigTransparent,
          targetSize: { w: 300, h: 80 },
        });
        targetMime = sigTransparent ? 'image/png' : 'image/jpeg';
      } else if (toolId === 'img-passport') {
        const [pw, ph] = passportPreset.split('x').map(Number);
        const crop = computeCenterCropNorm(outCanvas.width, outCanvas.height, 'free');
        const ratio = pw / ph;
        const srcRatio = outCanvas.width / outCanvas.height;
        if (srcRatio > ratio) {
          crop.w = ratio / srcRatio;
          crop.x = (1 - crop.w) / 2;
        } else {
          crop.h = srcRatio / ratio;
          crop.y = (1 - crop.h) / 2;
        }
        const singlePassport = cropAndResizeCanvas(outCanvas, crop, pw, ph);
        outCanvas = singlePassport;
        targetMime = 'image/jpeg';
      } else if (toolId === 'img-job-photo') {
        const [jw, jh, maxKb] =
          jobPreset === 'sig-300x80' ? [300, 80, 60] : [300, 300, 100];
        const crop = computeCenterCropNorm(
          outCanvas.width,
          outCanvas.height,
          jobPreset === 'sig-300x80' ? '300x80' : '300x300',
        );
        outCanvas = cropAndResizeCanvas(outCanvas, crop, jw, jh);
        const { blob } = await compressCanvasToTargetKb(outCanvas, 'image/jpeg', maxKb, 0.92);
        setResultBlob(blob);
        setResultExt('jpg');
        setResultPreviewUrl(URL.createObjectURL(blob));
        setStatus(
          isBn
            ? `চাকরির আবেদনের উপযোগী (${jw}×${jh} px, ${formatFileSize(blob.size, language)}) তৈরি হয়েছে!`
            : `Job photo ready (${jw}×${jh} px, ${formatFileSize(blob.size, language)}).`,
        );
        return;
      } else if (toolId === 'img-watermark') {
        outCanvas = addWatermarkToCanvas(outCanvas, {
          text: wmText,
          opacity: wmOpacity / 100,
          fontSize: wmSize,
          color: wmColor,
          mode: wmMode,
        });
        targetMime = 'image/jpeg';
      } else if (toolId === 'img-rotate') {
        outCanvas = applyTransformAndFilters(outCanvas, {
          rotate90: rotateDeg,
          flipH,
          flipV,
        });
        targetMime = 'image/jpeg';
      } else if (toolId === 'img-enhance') {
        outCanvas = applyTransformAndFilters(outCanvas, {
          brightness: Math.round(enhanceLevel * 0.25),
          contrast: Math.round(enhanceLevel * 0.65),
          sharpen: enhanceLevel,
          shadowRemoval: Math.round(enhanceLevel * 0.4),
        });
        targetMime = 'image/jpeg';
      } else if (toolId === 'img-resolution' || toolId === 'img-crop-resize') {
        const crop =
          toolId === 'img-crop-resize'
            ? computeCenterCropNorm(outCanvas.width, outCanvas.height, cropAspect)
            : { x: 0, y: 0, w: 1, h: 1 };
        outCanvas = cropAndResizeCanvas(outCanvas, crop, targetWidth, targetHeight);
        targetMime = 'image/jpeg';
      }

      if (toolId === 'img-compress' && useTargetKb) {
        const { blob } = await compressCanvasToTargetKb(
          outCanvas,
          'image/jpeg',
          Math.max(10, targetKb),
          quality / 100,
        );
        setResultBlob(blob);
        setResultExt('jpg');
        setResultPreviewUrl(URL.createObjectURL(blob));
        setStatus(
          isBn
            ? `কমপ্রেস সম্পন্ন: ${formatFileSize(primary.originalSize, language)} → ${formatFileSize(blob.size, language)}`
            : `Compressed: ${formatFileSize(primary.originalSize, language)} → ${formatFileSize(blob.size, language)}`,
        );
        return;
      }

      const blob = await canvasToBlob(
        outCanvas,
        targetMime,
        targetMime === 'image/png' ? 1 : quality / 100,
      );
      setResultBlob(blob);
      setResultExt(targetMime === 'image/png' ? 'png' : 'jpg');
      setResultPreviewUrl(URL.createObjectURL(blob));
      setStatus(
        isBn
          ? `প্রসেসিং সম্পন্ন (${formatFileSize(blob.size, language)})`
          : `Processed (${formatFileSize(blob.size, language)})`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Processing failed.');
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const handleExportPassportSheet = async () => {
    if (!primary) return;
    setBusy(true);
    try {
      const [pw, ph] = passportPreset.split('x').map(Number);
      const crop = computeCenterCropNorm(primary.canvas.width, primary.canvas.height, 'free');
      const ratio = pw / ph;
      const srcRatio = primary.canvas.width / primary.canvas.height;
      if (srcRatio > ratio) {
        crop.w = ratio / srcRatio;
        crop.x = (1 - crop.w) / 2;
      } else {
        crop.h = srcRatio / ratio;
        crop.y = (1 - crop.h) / 2;
      }
      const single = cropAndResizeCanvas(primary.canvas, crop, pw, ph);
      const sheet = renderPassportSheet(single, passportSheetCount);
      const blob = await canvasToBlob(sheet, 'image/jpeg', 0.94);
      setResultBlob(blob);
      setResultExt('jpg');
      setResultPreviewUrl(URL.createObjectURL(blob));
      setStatus(
        isBn
          ? `A4 প্রিন্ট শিট (${localizeDigits(passportSheetCount, language)} কপি) তৈরি হয়েছে!`
          : `A4 print sheet (${passportSheetCount} photos) generated.`,
      );
    } finally {
      setBusy(false);
    }
  };

  // Dedicated UI for PDF-to-Images
  if (toolId === 'img-pdf-to-img') {
    return (
      <div className="space-y-4">
        <input
          ref={pdfInputRef}
          type="file"
          accept="application/pdf"
          className="hidden"
          onChange={(e) => {
            void handlePdfToImages(e.target.files);
            e.target.value = '';
          }}
        />

        <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" size="sm" onClick={() => pdfInputRef.current?.click()}>
              <FileDown className="h-4 w-4" />
              <span>{isBn ? 'PDF ফাইল নির্বাচন করুন' : 'Choose PDF File'}</span>
            </Button>

            <Select
              value={String(pdfScale)}
              onChange={(e) => setPdfScale(Number(e.target.value))}
              className="h-9 min-h-[36px] text-xs w-36"
            >
              <option value="1.5">{isBn ? 'স্ট্যান্ডার্ড (1.5x)' : 'Standard (1.5x)'}</option>
              <option value="2">{isBn ? 'হাই (2x)' : 'High (2x)'}</option>
              <option value="3">{isBn ? 'আল্ট্রা (3x)' : 'Ultra (3x)'}</option>
            </Select>

            <Select
              value={pdfImgFormat}
              onChange={(e) => setPdfImgFormat(e.target.value as 'image/png' | 'image/jpeg')}
              className="h-9 min-h-[36px] text-xs w-28"
            >
              <option value="image/png">PNG</option>
              <option value="image/jpeg">JPG</option>
            </Select>
          </div>

          {pdfPages.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setPdfPages([])}>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{isBn ? 'রিসেট' : 'Reset'}</span>
            </Button>
          )}
        </Card>

        {busy && <ProgressBar value={progress} max={100} />}
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-950/30 px-4 py-3 text-[13px] text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}
        {status && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-950/30 px-4 py-2.5 text-[13px] text-emerald-800 dark:text-emerald-200">
            {status}
          </div>
        )}

        {pdfPages.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {pdfPages.map((pg) => (
              <Card key={pg.pageNumber} className="p-3 space-y-2.5">
                <div className="h-56 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-900 flex items-center justify-center">
                  <img
                    src={pg.dataUrl}
                    alt={`Page ${pg.pageNumber}`}
                    className="max-h-full object-contain"
                  />
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold">
                    {isBn ? `পৃষ্ঠা ${localizeDigits(pg.pageNumber, language)}` : `Page ${pg.pageNumber}`}
                    {' · '}
                    {pg.width}×{pg.height}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      const res = await fetch(pg.dataUrl);
                      const blob = await res.blob();
                      const ext = pdfImgFormat === 'image/png' ? 'png' : 'jpg';
                      downloadBlob(blob, `page-${pg.pageNumber}.${ext}`);
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isBn ? 'ডাউনলোড' : 'Save'}</span>
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  }

  const isMulti = toolId === 'img-multi-to-pdf' || toolId === 'img-collage';

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple={isMulti}
        className="hidden"
        onChange={(e) => {
          void handleLoadImages(e.target.files);
          e.target.value = '';
        }}
      />

      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" onClick={() => fileInputRef.current?.click()}>
            <ImagePlus className="h-4 w-4" />
            <span>
              {isMulti
                ? isBn
                  ? 'একাধিক ছবি যোগ করুন'
                  : 'Add Images'
                : isBn
                  ? 'ছবি নির্বাচন করুন'
                  : 'Choose Image'}
            </span>
          </Button>
          {images.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setImages([]);
                setResultBlob(null);
                setResultPreviewUrl(null);
                setStatus(null);
                setError(null);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{isBn ? 'রিসেট' : 'Reset'}</span>
            </Button>
          )}
        </div>

        {resultBlob && (
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => downloadBlob(resultBlob, `career-desk-${toolId}.${resultExt}`)}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isBn ? 'ডাউনলোড' : 'Download'}</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                void shareOrCopyOutput({
                  title: 'Career Desk Image Output',
                  blob: resultBlob,
                  filename: `career-desk-${toolId}.${resultExt}`,
                })
              }
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{isBn ? 'শেয়ার' : 'Share'}</span>
            </Button>
          </div>
        )}
      </Card>

      {busy && progress > 0 && <ProgressBar value={progress} max={100} />}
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

      {images.length === 0 ? (
        <Card className="py-12 text-center space-y-2">
          <p className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {isBn ? 'শুরু করতে ডিভাইস থেকে ছবি নির্বাচন করুন' : 'Select an image from your device to begin'}
          </p>
          <p className="text-[13px] text-[#475569] dark:text-[#94A3B8]">
            {isBn ? 'JPG, PNG ও WEBP সমর্থিত। সব প্রসেসিং ব্রাউজারেই হবে।' : 'Supports JPG, PNG, and WEBP locally.'}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Preview / Image List */}
          <div className="lg:col-span-7 space-y-3">
            {isMulti ? (
              <Card className="p-4 space-y-3">
                <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                  {isBn
                    ? `নির্বাচিত ছবি (${localizeDigits(images.length, language)}টি)`
                    : `Selected Images (${images.length})`}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {images.map((item, idx) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] p-2 space-y-1.5"
                    >
                      <img
                        src={item.canvas.toDataURL('image/jpeg', 0.75)}
                        alt={item.name}
                        className="h-28 w-full object-cover rounded-lg"
                      />
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="truncate font-medium max-w-[75px]">{item.name}</span>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              setImages((prev) => {
                                const next = [...prev];
                                [next[idx], next[idx - 1]] = [next[idx - 1], next[idx]];
                                return next;
                              })
                            }
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === images.length - 1}
                            onClick={() =>
                              setImages((prev) => {
                                const next = [...prev];
                                [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                return next;
                              })
                            }
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setImages((prev) => prev.filter((x) => x.id !== item.id))}
                            className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}

            <Card className="p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#475569] dark:text-[#94A3B8]">
                <span>{resultPreviewUrl ? (isBn ? 'ফলাফল প্রিভিউ' : 'Output Preview') : isBn ? 'মূল ছবি' : 'Source Image'}</span>
                {primary && (
                  <span className="font-mono tabular-nums">
                    {primary.canvas.width}×{primary.canvas.height} · {formatFileSize(primary.originalSize, language)}
                  </span>
                )}
              </div>
              <div className="rounded-xl overflow-hidden bg-[#F1F5F9] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#273651] flex items-center justify-center min-h-[260px]">
                {resultPreviewUrl ? (
                  <img src={resultPreviewUrl} alt="Result" className="max-h-[440px] object-contain" />
                ) : primary ? (
                  <img
                    src={primary.canvas.toDataURL('image/jpeg', 0.85)}
                    alt={primary.name}
                    className="max-h-[440px] object-contain"
                  />
                ) : null}
              </div>
            </Card>
          </div>

          {/* Controls Panel */}
          <div className="lg:col-span-5">
            <Card className="p-4 space-y-4">
              {toolId === 'img-compress' && (
                <div className="space-y-3">
                  <label className="block space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>{isBn ? 'কোয়ালিটি (Quality)' : 'Quality'}</span>
                      <span className="font-mono tabular-nums">{quality}%</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={98}
                      value={quality}
                      onChange={(e) => setQuality(Number(e.target.value))}
                      className="w-full accent-[#2563EB]"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs cursor-pointer">
                    <span>{isBn ? 'নির্দিষ্ট ফাইল সাইজ সীমা (Target KB)' : 'Enforce Max KB'}</span>
                    <input
                      type="checkbox"
                      checked={useTargetKb}
                      onChange={(e) => setUseTargetKb(e.target.checked)}
                      className="h-4 w-4 accent-[#2563EB]"
                    />
                  </label>
                  {useTargetKb && (
                    <Input
                      type="number"
                      min={15}
                      max={5000}
                      value={targetKb}
                      onChange={(e) => setTargetKb(Number(e.target.value) || 100)}
                      placeholder="100 KB"
                    />
                  )}
                </div>
              )}

              {(toolId === 'img-resolution' || toolId === 'img-crop-resize') && (
                <div className="space-y-3">
                  {toolId === 'img-crop-resize' && (
                    <Select
                      value={cropAspect}
                      onChange={(e) => setCropAspect(e.target.value as typeof cropAspect)}
                    >
                      <option value="free">{isBn ? 'ফ্রি / মূল অনুপাত' : 'Original Aspect'}</option>
                      <option value="1:1">1:1 (Square)</option>
                      <option value="4:3">4:3</option>
                      <option value="16:9">16:9</option>
                      <option value="300x300">300×300 (Job Photo)</option>
                      <option value="300x80">300×80 (Job Signature)</option>
                    </Select>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-xs space-y-1">
                      <span>{isBn ? 'প্রস্থ (px)' : 'Width (px)'}</span>
                      <Input
                        type="number"
                        min={20}
                        max={5000}
                        value={targetWidth}
                        onChange={(e) => {
                          const w = Number(e.target.value) || 100;
                          setTargetWidth(w);
                          if (keepAspect && primary) {
                            setTargetHeight(
                              Math.round((w * primary.canvas.height) / Math.max(1, primary.canvas.width)),
                            );
                          }
                        }}
                      />
                    </label>
                    <label className="text-xs space-y-1">
                      <span>{isBn ? 'উচ্চতা (px)' : 'Height (px)'}</span>
                      <Input
                        type="number"
                        min={20}
                        max={5000}
                        value={targetHeight}
                        onChange={(e) => {
                          const h = Number(e.target.value) || 100;
                          setTargetHeight(h);
                          if (keepAspect && primary) {
                            setTargetWidth(
                              Math.round((h * primary.canvas.width) / Math.max(1, primary.canvas.height)),
                            );
                          }
                        }}
                      />
                    </label>
                  </div>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={keepAspect}
                      onChange={(e) => setKeepAspect(e.target.checked)}
                      className="h-4 w-4 accent-[#2563EB]"
                    />
                    <span>{isBn ? 'অনুপাত বজায় রাখুন' : 'Lock Aspect Ratio'}</span>
                  </label>
                </div>
              )}

              {toolId === 'img-rotate' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setRotateDeg((d) => (((d + 270) % 360) as 0 | 90 | 180 | 270))}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>-90°</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setRotateDeg((d) => (((d + 90) % 360) as 0 | 90 | 180 | 270))}
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                      <span>+90°</span>
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setFlipH((v) => !v)}>
                      <FlipHorizontal2 className="h-3.5 w-3.5" />
                      <span>Flip H</span>
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setFlipV((v) => !v)}>
                      <FlipVertical2 className="h-3.5 w-3.5" />
                      <span>Flip V</span>
                    </Button>
                  </div>
                  <p className="text-xs text-[#475569] dark:text-[#94A3B8] font-mono">
                    Rotation: {rotateDeg}° · FlipH: {flipH ? 'Yes' : 'No'} · FlipV: {flipV ? 'Yes' : 'No'}
                  </p>
                </div>
              )}

              {toolId === 'img-enhance' && (
                <label className="block space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>{isBn ? 'মান উন্নয়নের মাত্রা' : 'Enhancement Level'}</span>
                    <span className="font-mono">{enhanceLevel}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={enhanceLevel}
                    onChange={(e) => setEnhanceLevel(Number(e.target.value))}
                    className="w-full accent-[#2563EB]"
                  />
                </label>
              )}

              {toolId === 'img-bg-remove' && (
                <div className="space-y-3">
                  <label className="block space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>{isBn ? 'ব্যাকগ্রাউন্ড সেন্সিটিভিটি' : 'Color Tolerance'}</span>
                      <span className="font-mono">{bgTolerance}</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={140}
                      value={bgTolerance}
                      onChange={(e) => setBgTolerance(Number(e.target.value))}
                      className="w-full accent-[#2563EB]"
                    />
                  </label>
                  <Select
                    value={bgReplaceColor}
                    onChange={(e) => setBgReplaceColor(e.target.value)}
                  >
                    <option value="transparent">{isBn ? 'স্বচ্ছ ব্যাকগ্রাউন্ড (PNG)' : 'Transparent (PNG)'}</option>
                    <option value="#FFFFFF">{isBn ? 'সাদা ব্যাকগ্রাউন্ড' : 'Solid White'}</option>
                    <option value="#DBEAFE">{isBn ? 'হালকা নীল (পাসপোর্ট)' : 'Passport Light Blue'}</option>
                    <option value="#0284C7">{isBn ? 'নীল ব্যাকগ্রাউন্ড' : 'Studio Blue'}</option>
                  </Select>
                </div>
              )}

              {toolId === 'img-passport' && (
                <div className="space-y-3">
                  <Select
                    value={passportPreset}
                    onChange={(e) => setPassportPreset(e.target.value as typeof passportPreset)}
                  >
                    <option value="413x531">{isBn ? 'বাংলাদেশ স্ট্যান্ডার্ড (35×45 mm)' : 'BD Standard (35×45 mm)'}</option>
                    <option value="472x590">{isBn ? '৪০×৫০ মি.মি.' : '40×50 mm'}</option>
                    <option value="600x600">{isBn ? '২×২ ইঞ্চি (US/Visa)' : '2×2 inch (600×600 px)'}</option>
                  </Select>
                  <div className="flex items-center gap-2">
                    <Select
                      value={String(passportSheetCount)}
                      onChange={(e) => setPassportSheetCount(Number(e.target.value) as 4 | 6 | 8)}
                    >
                      <option value="4">{isBn ? 'A4 শিটে ৪ কপি' : '4 Photos on A4'}</option>
                      <option value="6">{isBn ? 'A4 শিটে ৬ কপি' : '6 Photos on A4'}</option>
                      <option value="8">{isBn ? 'A4 শিটে ৮ কপি' : '8 Photos on A4'}</option>
                    </Select>
                    <Button variant="secondary" size="sm" onClick={() => void handleExportPassportSheet()}>
                      {isBn ? 'A4 শিট বানান' : 'Make Sheet'}
                    </Button>
                  </div>
                </div>
              )}

              {toolId === 'img-job-photo' && (
                <div className="space-y-3">
                  <Select
                    value={jobPreset}
                    onChange={(e) => setJobPreset(e.target.value as typeof jobPreset)}
                  >
                    <option value="photo-300x300">
                      {isBn ? 'আবেদনকারীর ছবি (300×300 px, ≤100 KB)' : 'Applicant Photo (300×300 px, ≤100 KB)'}
                    </option>
                    <option value="sig-300x80">
                      {isBn ? 'স্বাক্ষর (300×80 px, ≤60 KB)' : 'Signature (300×80 px, ≤60 KB)'}
                    </option>
                  </Select>
                </div>
              )}

              {toolId === 'img-sig-clean' && (
                <div className="space-y-3">
                  <label className="block space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>{isBn ? 'কালি শনাক্তকরণ' : 'Ink Sensitivity'}</span>
                      <span className="font-mono">{sigSensitivity}</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={100}
                      value={sigSensitivity}
                      onChange={(e) => setSigSensitivity(Number(e.target.value))}
                      className="w-full accent-[#2563EB]"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sigTransparent}
                      onChange={(e) => setSigTransparent(e.target.checked)}
                      className="h-4 w-4 accent-[#2563EB]"
                    />
                    <span>{isBn ? 'স্বচ্ছ PNG হিসেবে রাখুন (৩০০×৮০ px)' : 'Transparent PNG (300×80 px)'}</span>
                  </label>
                </div>
              )}

              {toolId === 'img-watermark' && (
                <div className="space-y-3">
                  <Input
                    value={wmText}
                    onChange={(e) => setWmText(e.target.value)}
                    placeholder={isBn ? 'জলছাপের লেখা…' : 'Watermark text…'}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Select
                      value={wmMode}
                      onChange={(e) => setWmMode(e.target.value as typeof wmMode)}
                    >
                      <option value="center">{isBn ? 'মাঝখানে' : 'Center'}</option>
                      <option value="bottom-right">{isBn ? 'নিচে ডানে' : 'Bottom Right'}</option>
                      <option value="tiled">{isBn ? 'পুরো ছবিতে' : 'Tiled'}</option>
                    </Select>
                    <Input
                      type="color"
                      value={wmColor}
                      onChange={(e) => setWmColor(e.target.value)}
                      className="p-1"
                    />
                  </div>
                  <label className="block space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>{isBn ? 'স্বচ্ছতা (Opacity)' : 'Opacity'}</span>
                      <span className="font-mono">{wmOpacity}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={95}
                      value={wmOpacity}
                      onChange={(e) => setWmOpacity(Number(e.target.value))}
                      className="w-full accent-[#2563EB]"
                    />
                  </label>
                </div>
              )}

              {toolId === 'img-collage' && (
                <div className="space-y-3">
                  <Select
                    value={collageLayout}
                    onChange={(e) => setCollageLayout(e.target.value as typeof collageLayout)}
                  >
                    <option value="2-col">{isBn ? '২ কলাম গ্রিড' : '2-Column Grid'}</option>
                    <option value="3-col">{isBn ? '৩ কলাম গ্রিড' : '3-Column Grid'}</option>
                    <option value="2x2">2×2 Grid</option>
                  </Select>
                  <label className="flex items-center justify-between text-xs">
                    <span>{isBn ? 'বর্ডার রঙ' : 'Background Color'}</span>
                    <input
                      type="color"
                      value={collageBg}
                      onChange={(e) => setCollageBg(e.target.value)}
                    />
                  </label>
                </div>
              )}

              <Button
                variant="primary"
                className="w-full"
                disabled={busy}
                onClick={() => void handleProcessSingleOrMulti()}
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{isBn ? 'প্রসেস ও প্রিভিউ করুন' : 'Process & Preview'}</span>
              </Button>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
