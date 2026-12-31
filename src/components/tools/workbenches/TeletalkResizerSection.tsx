import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Download,
  ImagePlus,
  PenTool,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { localizeDigits } from '../../../utils/formatters';
import { formatFileSize } from '../../../services/noteAttachmentsService';
import {
  canvasToBlob,
  cleanSignatureCanvas,
  compressCanvasToTargetKb,
  cropAndResizeCanvas,
  fileToCanvas,
} from '../../../utils/imageProcessing';
import { downloadBlob } from '../../../utils/toolExportUtils';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';

interface SlotConfig {
  kind: 'photo' | 'signature';
  targetWidth: number;
  targetHeight: number;
  recommendedMaxKb: number;
  defaultFilename: string;
}

const PHOTO_SLOT: SlotConfig = {
  kind: 'photo',
  targetWidth: 300,
  targetHeight: 300,
  recommendedMaxKb: 100,
  defaultFilename: 'teletalk-photo-300x300.jpg',
};

const SIGNATURE_SLOT: SlotConfig = {
  kind: 'signature',
  targetWidth: 300,
  targetHeight: 80,
  recommendedMaxKb: 60,
  defaultFilename: 'teletalk-signature-300x80.jpg',
};

interface CropRectNorm {
  x: number;
  y: number;
  w: number;
  h: number;
}

function buildCenteredCrop(
  imgW: number,
  imgH: number,
  targetRatio: number,
  zoomScale = 1,
): CropRectNorm {
  const imgRatio = imgW / Math.max(1, imgH);
  let baseW: number;
  let baseH: number;

  if (imgRatio > targetRatio) {
    // Image is wider than target aspect ratio -> fit height, constrain width
    baseH = 1;
    baseW = (targetRatio * imgH) / imgW;
  } else {
    // Image is taller than target aspect ratio -> fit width, constrain height
    baseW = 1;
    baseH = (imgW / targetRatio) / imgH;
  }

  const clampedScale = Math.max(1, Math.min(4, zoomScale));
  const w = Math.max(0.12, Math.min(1, baseW / clampedScale));
  const h = Math.max(0.08, Math.min(1, baseH / clampedScale));
  const x = Math.max(0, (1 - w) / 2);
  const y = Math.max(0, (1 - h) / 2);
  return { x, y, w, h };
}

function clampCropPosition(
  x: number,
  y: number,
  w: number,
  h: number,
): CropRectNorm {
  return {
    x: Math.max(0, Math.min(1 - w, x)),
    y: Math.max(0, Math.min(1 - h, y)),
    w,
    h,
  };
}

function TeletalkSlotCard({ config }: { config: SlotConfig }) {
  const { language } = useApp();
  const isBn = language === 'bn';
  const isPhoto = config.kind === 'photo';
  const targetRatio = config.targetWidth / config.targetHeight;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    startClientX: number;
    startClientY: number;
    startCrop: CropRectNorm;
  } | null>(null);

  const [sourceCanvas, setSourceCanvas] = useState<HTMLCanvasElement | null>(null);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(null);
  const [originalInfo, setOriginalInfo] = useState<{
    name: string;
    width: number;
    height: number;
    sizeBytes: number;
  } | null>(null);

  const [zoom, setZoom] = useState(1);
  const [crop, setCrop] = useState<CropRectNorm>({ x: 0, y: 0, w: 1, h: 1 });
  const [qualityPct, setQualityPct] = useState(88);
  const [cleanInkMode, setCleanInkMode] = useState(false);

  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [outputPreviewUrl, setOutputPreviewUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Clean up object URLs
  useEffect(() => {
    return () => {
      if (sourcePreviewUrl) URL.revokeObjectURL(sourcePreviewUrl);
    };
  }, [sourcePreviewUrl]);

  useEffect(() => {
    return () => {
      if (outputPreviewUrl) URL.revokeObjectURL(outputPreviewUrl);
    };
  }, [outputPreviewUrl]);

  const handleUploadFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setErrorMsg(null);

    try {
      const canvas = await fileToCanvas(file);
      const nextPreview = URL.createObjectURL(file);
      const initialCrop = buildCenteredCrop(canvas.width, canvas.height, targetRatio, 1);

      setSourceCanvas(canvas);
      setSourcePreviewUrl(nextPreview);
      setOriginalInfo({
        name: file.name,
        width: canvas.width,
        height: canvas.height,
        sizeBytes: file.size,
      });
      setZoom(1);
      setCrop(initialCrop);
      setQualityPct(88);
      setCleanInkMode(false);
    } catch {
      setErrorMsg(
        isBn
          ? 'ছবিটি পড়া যায়নি। অনুগ্রহ করে JPG, JPEG, PNG বা WEBP ছবি নির্বাচন করুন।'
          : 'Could not read image. Please upload a valid JPG, PNG, or WEBP file.',
      );
    }
  };

  // Re-generate resized JPEG preview whenever crop, quality, or cleanInkMode changes
  useEffect(() => {
    if (!sourceCanvas) {
      setOutputBlob(null);
      setOutputPreviewUrl(null);
      return;
    }

    let cancelled = false;
    setIsProcessing(true);

    const timer = window.setTimeout(async () => {
      try {
        let resized = cropAndResizeCanvas(
          sourceCanvas,
          crop,
          config.targetWidth,
          config.targetHeight,
        );

        // Fill pure white backdrop before JPEG encoding so transparent PNGs never turn black
        const opaqueCanvas = document.createElement('canvas');
        opaqueCanvas.width = config.targetWidth;
        opaqueCanvas.height = config.targetHeight;
        const oCtx = opaqueCanvas.getContext('2d')!;
        oCtx.fillStyle = '#FFFFFF';
        oCtx.fillRect(0, 0, opaqueCanvas.width, opaqueCanvas.height);
        oCtx.drawImage(resized, 0, 0);

        const finalCanvas =
          !isPhoto && cleanInkMode
            ? cleanSignatureCanvas(opaqueCanvas, {
                sensitivity: 55,
                transparent: false,
              })
            : opaqueCanvas;

        const blob = await canvasToBlob(finalCanvas, 'image/jpeg', qualityPct / 100);
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        setOutputBlob(blob);
        setOutputPreviewUrl(url);
      } catch {
        if (!cancelled) {
          setErrorMsg(
            isBn ? 'রিসাইজ করতে সমস্যা হয়েছে।' : 'Failed to resize image.',
          );
        }
      } finally {
        if (!cancelled) setIsProcessing(false);
      }
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sourceCanvas, crop, qualityPct, cleanInkMode, config.targetWidth, config.targetHeight, isPhoto, isBn]);

  const handleZoomChange = (nextZoom: number) => {
    if (!sourceCanvas) return;
    const clampedZoom = Math.max(1, Math.min(4, nextZoom));
    setZoom(clampedZoom);

    const nextBase = buildCenteredCrop(
      sourceCanvas.width,
      sourceCanvas.height,
      targetRatio,
      clampedZoom,
    );
    const centerX = crop.x + crop.w / 2;
    const centerY = crop.y + crop.h / 2;
    setCrop(
      clampCropPosition(
        centerX - nextBase.w / 2,
        centerY - nextBase.h / 2,
        nextBase.w,
        nextBase.h,
      ),
    );
  };

  const handleAutoCompressToLimit = async () => {
    if (!sourceCanvas) return;
    setIsProcessing(true);
    try {
      const resized = cropAndResizeCanvas(
        sourceCanvas,
        crop,
        config.targetWidth,
        config.targetHeight,
      );
      const opaque = document.createElement('canvas');
      opaque.width = config.targetWidth;
      opaque.height = config.targetHeight;
      const ctx = opaque.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, opaque.width, opaque.height);
      ctx.drawImage(resized, 0, 0);

      const finalCanvas =
        !isPhoto && cleanInkMode
          ? cleanSignatureCanvas(opaque, { sensitivity: 55, transparent: false })
          : opaque;

      const { quality } = await compressCanvasToTargetKb(
        finalCanvas,
        'image/jpeg',
        config.recommendedMaxKb,
        0.94,
      );
      setQualityPct(Math.max(15, Math.round(quality * 100)));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleResetCrop = () => {
    if (!sourceCanvas) return;
    setZoom(1);
    setCrop(buildCenteredCrop(sourceCanvas.width, sourceCanvas.height, targetRatio, 1));
    setQualityPct(88);
    setCleanInkMode(false);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!sourceCanvas) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCrop: crop,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current || !cropStageRef.current) return;
    const rect = cropStageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dxNorm = (e.clientX - dragStateRef.current.startClientX) / rect.width;
    const dyNorm = (e.clientY - dragStateRef.current.startClientY) / rect.height;

    const { startCrop } = dragStateRef.current;
    setCrop(
      clampCropPosition(
        startCrop.x + dxNorm,
        startCrop.y + dyNorm,
        startCrop.w,
        startCrop.h,
      ),
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current) {
      dragStateRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    }
  };

  // Detect suspicious file mix-up based on source aspect ratio
  const aspectMismatchWarning = useMemo(() => {
    if (!originalInfo) return null;
    const ratio = originalInfo.width / Math.max(1, originalInfo.height);
    if (isPhoto && ratio > 2.15) {
      return isBn
        ? 'সতর্কতা: এই ছবিটি অনেক চওড়া (স্বাক্ষরের মতো মনে হচ্ছে)। নিশ্চিত করুন আপনি ছবির অংশে নিজের মুখের ছবি আপলোড করেছেন।'
        : 'Notice: This image looks very wide (like a signature strip). Make sure you uploaded a face photo here.';
    }
    if (!isPhoto && ratio < 1.25) {
      return isBn
        ? 'সতর্কতা: এই ছবিটি বর্গাকার বা লম্বাটে। স্বাক্ষর অংশে চওড়া/আড়াআড়ি স্বাক্ষরের ছবি ব্যবহার বা ভালোভাবে ক্রপ করুন।'
        : 'Notice: This image is square or tall. Make sure you uploaded a horizontal signature and cropped it tightly.';
    }
    return null;
  }, [originalInfo, isPhoto, isBn]);

  const sizeKb = outputBlob ? outputBlob.size / 1024 : 0;
  const withinLimit = sizeKb > 0 && sizeKb <= config.recommendedMaxKb;

  return (
    <Card
      className={`space-y-4 border-2 ${
        isPhoto
          ? 'border-blue-200/80 dark:border-blue-500/30'
          : 'border-emerald-200/80 dark:border-emerald-500/30'
      }`}
    >
      {/* Dedicated Header locking slot identity & exact pixel dimensions */}
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-700/70">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`h-11 w-11 rounded-2xl text-white flex items-center justify-center shrink-0 ${
              isPhoto
                ? 'bg-gradient-to-br from-blue-600 to-indigo-600'
                : 'bg-gradient-to-br from-emerald-600 to-teal-600'
            }`}
          >
            {isPhoto ? <BadgeCheck className="h-5 w-5" /> : <PenTool className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <h3 className="text-[16px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
              {isPhoto
                ? isBn
                  ? '১. আবেদনকারীর ছবি (Photo)'
                  : '1. Applicant Photo'
                : isBn
                  ? '২. আবেদনকারীর স্বাক্ষর (Signature)'
                  : '2. Applicant Signature'}
            </h3>
            <p className="mt-0.5 text-[12.5px] font-semibold tabular-nums text-[#334155] dark:text-[#CBD5E1]">
              {isBn ? 'নির্ধারিত মাপ:' : 'Locked Size:'}{' '}
              <span className={isPhoto ? 'text-blue-600 dark:text-blue-400' : 'text-emerald-600 dark:text-emerald-400'}>
                {localizeDigits(config.targetWidth, language)} × {localizeDigits(config.targetHeight, language)} px
              </span>{' '}
              · {isBn ? 'সর্বোচ্চ' : 'Max'} ≤ {localizeDigits(config.recommendedMaxKb, language)} KB · JPG
            </p>
            <p className="mt-0.5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
              {isPhoto
                ? isBn
                  ? 'এখানে শুধুমাত্র আপনার পাসপোর্ট/চেহারার ছবি আপলোড করুন (মাপ ১:১)।'
                  : 'Upload only your portrait photo here (locked 1:1 square).'
                : isBn
                  ? 'এখানে শুধুমাত্র আপনার স্বাক্ষরের ছবি আপলোড করুন (মাপ ১৫:৪)।'
                  : 'Upload only your handwritten signature here (locked 300×80).' }
            </p>
          </div>
        </div>
      </div>

      {/* Dedicated Upload Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          void handleUploadFile(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={isPhoto ? 'primary' : 'emerald'}
          size="sm"
          icon={<ImagePlus className="h-4 w-4" />}
          onClick={() => fileInputRef.current?.click()}
        >
          {sourceCanvas
            ? isPhoto
              ? isBn
                ? 'অন্য ছবি নির্বাচন করুন'
                : 'Change Photo'
              : isBn
                ? 'অন্য স্বাক্ষর নির্বাচন করুন'
                : 'Change Signature'
            : isPhoto
              ? isBn
                ? 'ছবি আপলোড করুন'
                : 'Upload Photo'
              : isBn
                ? 'স্বাক্ষর আপলোড করুন'
                : 'Upload Signature'}
        </Button>

        {sourceCanvas && (
          <Button
            variant="secondary"
            size="sm"
            icon={<RotateCcw className="h-4 w-4" />}
            onClick={handleResetCrop}
          >
            {isBn ? 'রিসেট ক্রপ' : 'Reset Crop'}
          </Button>
        )}
      </div>

      {errorMsg && (
        <p className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-3 text-[12.5px] text-rose-700 dark:text-rose-300">
          {errorMsg}
        </p>
      )}

      {aspectMismatchWarning && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-3 text-[12px] text-amber-800 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{aspectMismatchWarning}</span>
        </div>
      )}

      {!sourceCanvas || !sourcePreviewUrl ? (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500/50 bg-slate-50/70 dark:bg-slate-900/40 p-8 text-center transition-colors cursor-pointer"
        >
          <div className="mx-auto h-11 w-11 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 mb-3">
            {isPhoto ? <BadgeCheck className="h-5 w-5" /> : <PenTool className="h-5 w-5" />}
          </div>
          <p className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {isPhoto
              ? isBn
                ? 'ছবি নির্বাচন করতে এখানে ক্লিক করুন'
                : 'Click to upload Applicant Photo'
              : isBn
                ? 'স্বাক্ষর নির্বাচন করতে এখানে ক্লিক করুন'
                : 'Click to upload Signature image'}
          </p>
          <p className="mt-1 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
            {isBn
              ? 'JPG, JPEG, PNG বা WEBP সমর্থিত · মূল ফাইল অপরিবর্তিত থাকবে'
              : 'Supports JPG, PNG, WEBP · Original file remains untouched'}
          </p>
        </button>
      ) : (
        <div className="space-y-4">
          {/* Interactive Crop Stage */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[12px] text-[#475569] dark:text-[#CBD5E1]">
              <span className="font-semibold">
                {isBn
                  ? 'ক্রপ বক্স টেনে প্রয়োজনীয় অংশ নির্বাচন করুন'
                  : 'Drag crop frame to select region'}
              </span>
              {originalInfo && (
                <span className="tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                  {isBn ? 'মূল ফাইল:' : 'Original:'}{' '}
                  {localizeDigits(originalInfo.width, language)}×
                  {localizeDigits(originalInfo.height, language)} px ·{' '}
                  {formatFileSize(originalInfo.sizeBytes, language)}
                </span>
              )}
            </div>

            <div className="flex justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-950/90 p-3 overflow-hidden">
              <div
                ref={cropStageRef}
                className="relative inline-block max-h-[290px] select-none touch-none"
                style={{
                  aspectRatio: `${originalInfo?.width ?? 1} / ${originalInfo?.height ?? 1}`,
                  maxWidth: '100%',
                }}
              >
                <img
                  src={sourcePreviewUrl}
                  alt={isPhoto ? 'Original Photo' : 'Original Signature'}
                  draggable={false}
                  className="block w-full h-full max-h-[290px] object-contain pointer-events-none"
                />

                {/* Dimmed outside area + draggable locked-aspect crop box */}
                <div
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className={`absolute cursor-move border-2 ${
                    isPhoto ? 'border-sky-400' : 'border-emerald-400'
                  }`}
                  style={{
                    left: `${crop.x * 100}%`,
                    top: `${crop.y * 100}%`,
                    width: `${crop.w * 100}%`,
                    height: `${crop.h * 100}%`,
                    boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.58)',
                  }}
                >
                  {/* Subtle rule-of-thirds / crosshair lines inside crop selection */}
                  <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3 opacity-35">
                    {Array.from({ length: 9 }).map((_, idx) => (
                      <div key={idx} className="border border-white/60" />
                    ))}
                  </div>
                  <span
                    className={`absolute bottom-1 right-1 px-1.5 py-0.5 rounded text-[10px] font-bold text-white tabular-nums ${
                      isPhoto ? 'bg-blue-600/90' : 'bg-emerald-600/90'
                    }`}
                  >
                    {config.targetWidth}×{config.targetHeight}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Crop Zoom & Fine Position + Compression Sliders */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between text-[12px] font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                  <span>{isBn ? 'ক্রপ জুম (Zoom)' : 'Crop Zoom'}</span>
                  <span className="tabular-nums">{localizeDigits(zoom.toFixed(2), language)}×</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => handleZoomChange(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[12px] font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                  <span className="inline-flex items-center gap-1">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    {isBn ? 'JPG কোয়ালিটি ও কম্প্রেশন' : 'JPG Quality & Compression'}
                  </span>
                  <span className="tabular-nums">{localizeDigits(qualityPct, language)}%</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  step={1}
                  value={qualityPct}
                  onChange={(e) => setQualityPct(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleAutoCompressToLimit()}
                >
                  {isBn
                    ? `স্বয়ংক্রিয় ≤ ${localizeDigits(config.recommendedMaxKb, language)} KB`
                    : `Auto ≤ ${config.recommendedMaxKb} KB`}
                </Button>

                {!isPhoto && (
                  <label className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#334155] dark:text-[#CBD5E1] cursor-pointer px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <input
                      type="checkbox"
                      checked={cleanInkMode}
                      onChange={(e) => setCleanInkMode(e.target.checked)}
                    />
                    <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    {isBn ? 'সাদা কাগজ পরিষ্কার করুন' : 'Clean Paper Backdrop'}
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Final Resized Preview + Final Dimensions & File Size */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {isBn ? 'চূড়ান্ত রিসাইজড প্রিভিউ (JPG)' : 'Final Resized Preview (JPG)'}
              </p>
              {outputBlob && (
                <span
                  className={`inline-flex items-center gap-1 text-[12px] font-semibold tabular-nums ${
                    withinLimit
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {withinLimit
                    ? isBn
                      ? `টেলিটক সীমার মধ্যে (≤ ${localizeDigits(config.recommendedMaxKb, language)} KB)`
                      : `Within ≤ ${config.recommendedMaxKb} KB limit`
                    : isBn
                      ? `${localizeDigits(config.recommendedMaxKb, language)} KB-এর বেশি — কোয়ালিটি কমান`
                      : `Above ${config.recommendedMaxKb} KB — reduce quality`}
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-3 shrink-0">
                {outputPreviewUrl ? (
                  <img
                    src={outputPreviewUrl}
                    alt={`${config.targetWidth}x${config.targetHeight} preview`}
                    className="border border-slate-300 dark:border-slate-600 bg-white"
                    style={{
                      width: isPhoto ? 132 : 240,
                      height: isPhoto ? 132 : 64,
                      objectFit: 'contain',
                    }}
                  />
                ) : (
                  <div
                    className="flex items-center justify-center text-[12px] text-slate-400"
                    style={{ width: isPhoto ? 132 : 240, height: isPhoto ? 132 : 64 }}
                  >
                    ...
                  </div>
                )}
              </div>

              <div className="flex-1 w-full space-y-2">
                <div className="grid grid-cols-3 gap-2 text-center rounded-xl border border-slate-100 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-900/40 p-2.5">
                  <div>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {isBn ? 'পিক্সেল মাপ' : 'Dimensions'}
                    </p>
                    <p className="text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                      {localizeDigits(config.targetWidth, language)}×{localizeDigits(config.targetHeight, language)} px
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {isBn ? 'ফাইল সাইজ' : 'File Size'}
                    </p>
                    <p className="text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                      {outputBlob ? formatFileSize(outputBlob.size, language) : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {isBn ? 'ফরম্যাট' : 'Format'}
                    </p>
                    <p className="text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      JPG / JPEG
                    </p>
                  </div>
                </div>

                <Button
                  variant={isPhoto ? 'primary' : 'emerald'}
                  className="w-full justify-center"
                  disabled={!outputBlob || isProcessing}
                  icon={<Download className="h-4 w-4" />}
                  onClick={() => {
                    if (outputBlob) {
                      downloadBlob(outputBlob, config.defaultFilename);
                    }
                  }}
                >
                  {isPhoto
                    ? isBn
                      ? 'ছবি ডাউনলোড করুন (300×300.jpg)'
                      : 'Download Photo (300×300.jpg)'
                    : isBn
                      ? 'স্বাক্ষর ডাউনলোড করুন (300×80.jpg)'
                      : 'Download Signature (300×80.jpg)'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

export function TeletalkResizerSection() {
  const { language } = useApp();
  const isBn = language === 'bn';

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/90 p-3.5 text-[13px] text-[#334155] dark:text-[#CBD5E1] flex flex-wrap items-center justify-between gap-2">
        <span>
          {isBn
            ? 'সরকারি ও টেলিটক চাকরির আবেদনে ছবি ও স্বাক্ষরের মাপ আলাদা — বাম পাশে শুধু ছবি (৩০০×৩০০) এবং ডান পাশে শুধু স্বাক্ষর (৩০০×৮০) রিসাইজ করুন।'
            : 'Photo and Signature slots are permanently separated — resize Photo (300×300 px) on the left and Signature (300×80 px) on the right.'}
        </span>
        <span className="text-[12px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
          {isBn ? 'মূল ফাইল সম্পূর্ণ অপরিবর্তিত থাকে' : 'Original files remain untouched'}
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        <TeletalkSlotCard config={PHOTO_SLOT} />
        <TeletalkSlotCard config={SIGNATURE_SLOT} />
      </div>
    </div>
  );
}
