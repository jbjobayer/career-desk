import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  RotateCcw,
  RotateCw,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatFileSize } from '../../services/noteAttachmentsService';
import { localizeDigits } from '../../utils/formatters';
import {
  applyTransformAndFilters,
  compressCanvasToTargetKb,
  cropAndResizeCanvas,
  fileToCanvas,
} from '../../utils/imageProcessing';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

interface ProfileAvatarModalProps {
  open: boolean;
  currentAvatarUrl?: string;
  displayName: string;
  onClose: () => void;
  onConfirmUpload: (blob: Blob) => Promise<{ error: string | null }>;
}

interface CropRectNorm {
  x: number;
  y: number;
  w: number;
  h: number;
}

type ModalStage = 'choose' | 'camera' | 'edit';
type ResizeTargetPx = 256 | 400 | 600;

function buildSquareCrop(imgW: number, imgH: number, zoomScale = 1): CropRectNorm {
  const imgRatio = imgW / Math.max(1, imgH);
  let baseW: number;
  let baseH: number;

  if (imgRatio > 1) {
    baseH = 1;
    baseW = imgH / Math.max(1, imgW);
  } else {
    baseW = 1;
    baseH = imgW / Math.max(1, imgH);
  }

  const clampedScale = Math.max(1, Math.min(3.5, zoomScale));
  const w = Math.max(0.15, Math.min(1, baseW / clampedScale));
  const h = Math.max(0.15, Math.min(1, baseH / clampedScale));
  return {
    x: Math.max(0, (1 - w) / 2),
    y: Math.max(0, (1 - h) / 2),
    w,
    h,
  };
}

function clampCrop(x: number, y: number, w: number, h: number): CropRectNorm {
  return {
    x: Math.max(0, Math.min(1 - w, x)),
    y: Math.max(0, Math.min(1 - h, y)),
    w,
    h,
  };
}

export function ProfileAvatarModal({
  open,
  currentAvatarUrl,
  displayName,
  onClose,
  onConfirmUpload,
}: ProfileAvatarModalProps) {
  const { language } = useApp();
  const isBn = language === 'bn';

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraFileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    startClientX: number;
    startClientY: number;
    startCrop: CropRectNorm;
  } | null>(null);

  const [stage, setStage] = useState<ModalStage>('choose');
  const [rawCanvas, setRawCanvas] = useState<HTMLCanvasElement | null>(null);
  const [workingCanvas, setWorkingCanvas] = useState<HTMLCanvasElement | null>(null);
  const [workingPreviewUrl, setWorkingPreviewUrl] = useState<string | null>(null);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [zoom, setZoom] = useState(1);
  const [crop, setCrop] = useState<CropRectNorm>({ x: 0, y: 0, w: 1, h: 1 });
  const [resizePx, setResizePx] = useState<ResizeTargetPx>(400);

  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [outputPreviewUrl, setOutputPreviewUrl] = useState<string | null>(null);
  const [startingCamera, setStartingCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const resetModalState = useCallback(() => {
    stopCameraStream();
    setStage('choose');
    setRawCanvas(null);
    setWorkingCanvas(null);
    setWorkingPreviewUrl(null);
    setRotation(0);
    setZoom(1);
    setCrop({ x: 0, y: 0, w: 1, h: 1 });
    setResizePx(400);
    setOutputBlob(null);
    setOutputPreviewUrl(null);
    setStartingCamera(false);
    setCameraError(null);
    setUploading(false);
    setErrorMsg(null);
  }, [stopCameraStream]);

  useEffect(() => {
    if (!open) {
      resetModalState();
    }
  }, [open, resetModalState]);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  // Clean up object URLs
  useEffect(() => {
    return () => {
      if (workingPreviewUrl) URL.revokeObjectURL(workingPreviewUrl);
    };
  }, [workingPreviewUrl]);

  useEffect(() => {
    return () => {
      if (outputPreviewUrl) URL.revokeObjectURL(outputPreviewUrl);
    };
  }, [outputPreviewUrl]);

  // Rebuild working canvas when rotation changes
  useEffect(() => {
    if (!rawCanvas) {
      setWorkingCanvas(null);
      setWorkingPreviewUrl(null);
      return;
    }

    const rotated =
      rotation === 0
        ? rawCanvas
        : applyTransformAndFilters(rawCanvas, { rotate90: rotation });
    setWorkingCanvas(rotated);
    setWorkingPreviewUrl(rotated.toDataURL('image/jpeg', 0.9));
    setZoom(1);
    setCrop(buildSquareCrop(rotated.width, rotated.height, 1));
  }, [rawCanvas, rotation]);

  // Generate live cropped & resized circular preview + compressed JPEG blob
  useEffect(() => {
    if (!workingCanvas) {
      setOutputBlob(null);
      setOutputPreviewUrl(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const cropped = cropAndResizeCanvas(workingCanvas, crop, resizePx, resizePx);
        const opaque = document.createElement('canvas');
        opaque.width = resizePx;
        opaque.height = resizePx;
        const ctx = opaque.getContext('2d')!;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, resizePx, resizePx);
        ctx.drawImage(cropped, 0, 0);

        const { blob } = await compressCanvasToTargetKb(opaque, 'image/jpeg', 280, 0.92);
        if (cancelled) return;
        setOutputBlob(blob);
        setOutputPreviewUrl(URL.createObjectURL(blob));
      } catch {
        if (!cancelled) {
          setErrorMsg(
            isBn ? 'ছবি প্রসেস করতে সমস্যা হয়েছে।' : 'Could not process image.',
          );
        }
      }
    }, 50);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [workingCanvas, crop, resizePx, isBn]);

  // Attach MediaStream once camera video element renders
  useEffect(() => {
    if (stage === 'camera' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [stage]);

  const handleLoadImageFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setCameraError(null);

    if (!file.type.startsWith('image/')) {
      setErrorMsg(
        isBn
          ? 'অনুগ্রহ করে একটি বৈধ ছবি ফাইল (JPG, PNG, WEBP) নির্বাচন করুন।'
          : 'Please choose a valid image file (JPG, PNG, WEBP).',
      );
      return;
    }

    try {
      const canvas = await fileToCanvas(file, 1800);
      stopCameraStream();
      setRotation(0);
      setRawCanvas(canvas);
      setStage('edit');
    } catch {
      setErrorMsg(
        isBn
          ? 'ছবিটি পড়া যায়নি। অনুগ্রহ করে অন্য একটি ছবি চেষ্টা করুন।'
          : 'Could not read image file. Please try another photo.',
      );
    }
  };

  const handleOpenCamera = async () => {
    setErrorMsg(null);
    setCameraError(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      // Fallback directly to device camera input
      cameraFileInputRef.current?.click();
      return;
    }

    setStartingCamera(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 960 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setStage('camera');
    } catch {
      setCameraError(
        isBn
          ? 'সরাসরি ক্যামেরা অ্যাক্সেস পাওয়া যায়নি। নিচের বাটন থেকে ডিভাইস ক্যামেরা দিয়ে ছবি তুলুন।'
          : 'Could not access live webcam. Use your device camera option below.',
      );
      cameraFileInputRef.current?.click();
    } finally {
      setStartingCamera(false);
    }
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d')!;
    // Un-mirror capture so text/side orientation matches real-world photo
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    stopCameraStream();
    setRotation(0);
    setRawCanvas(canvas);
    setStage('edit');
  };

  const handleZoomChange = (nextZoom: number) => {
    if (!workingCanvas) return;
    const clamped = Math.max(1, Math.min(3.5, nextZoom));
    setZoom(clamped);
    const nextBase = buildSquareCrop(workingCanvas.width, workingCanvas.height, clamped);
    const cx = crop.x + crop.w / 2;
    const cy = crop.y + crop.h / 2;
    setCrop(clampCrop(cx - nextBase.w / 2, cy - nextBase.h / 2, nextBase.w, nextBase.h));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!workingCanvas || uploading) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCrop: crop,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || !cropStageRef.current) return;
    const rect = cropStageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dxNorm = (e.clientX - dragRef.current.startClientX) / rect.width;
    const dyNorm = (e.clientY - dragRef.current.startClientY) / rect.height;
    const { startCrop } = dragRef.current;

    setCrop(clampCrop(startCrop.x + dxNorm, startCrop.y + dyNorm, startCrop.w, startCrop.h));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    }
  };

  const handleConfirm = async () => {
    if (!outputBlob || uploading) return;
    setErrorMsg(null);
    setUploading(true);
    const res = await onConfirmUpload(outputBlob);
    setUploading(false);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    onClose();
  };

  const modalTitle =
    stage === 'camera'
      ? isBn
        ? 'ক্যামেরা দিয়ে ছবি তুলুন'
        : 'Take Profile Photo'
      : stage === 'edit'
        ? isBn
          ? 'প্রোফাইল ছবি প্রিভিউ ও ক্রপ'
          : 'Preview, Crop & Resize'
        : isBn
          ? 'প্রোফাইল ছবি পরিবর্তন'
          : 'Update Profile Photo';

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!uploading) onClose();
      }}
      title={modalTitle}
      maxWidth={stage === 'edit' ? 'max-w-xl' : 'max-w-md'}
      footer={
        stage === 'edit' ? (
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={uploading}
              onClick={() => setStage('choose')}
            >
              {isBn ? 'অন্য ছবি বেছে নিন' : 'Choose Another'}
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={uploading || !outputBlob}
              onClick={() => void handleConfirm()}
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              <span>
                {uploading
                  ? isBn
                    ? 'সংরক্ষণ হচ্ছে…'
                    : 'Saving…'
                  : isBn
                    ? 'নিশ্চিত করুন'
                    : 'Confirm & Save'}
              </span>
            </Button>
          </>
        ) : stage === 'camera' ? (
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                stopCameraStream();
                setStage('choose');
              }}
            >
              {isBn ? 'পিছনে যান' : 'Back'}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleCapturePhoto}
            >
              <Camera className="h-4 w-4" />
              <span>{isBn ? 'ছবি তুলুন' : 'Capture Photo'}</span>
            </Button>
          </>
        ) : (
          <Button variant="secondary" size="sm" onClick={onClose}>
            {isBn ? 'বাতিল' : 'Cancel'}
          </Button>
        )
      }
    >
      {/* Hidden inputs for Gallery and native mobile Camera capture */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          void handleLoadImageFile(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraFileInputRef}
        type="file"
        accept="image/*"
        capture="user"
        className="hidden"
        onChange={(e) => {
          void handleLoadImageFile(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="space-y-4">
        {(errorMsg || cameraError) && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-2.5 text-[13px] text-rose-800 dark:text-rose-200 flex items-start gap-2"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <span>{errorMsg ?? cameraError}</span>
          </div>
        )}

        {/* Stage 1: Choose Gallery or Camera */}
        {stage === 'choose' && (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-2 py-2">
              <Avatar src={currentAvatarUrl} name={displayName} size="lg" />
              <p className="text-[13px] text-[#475569] dark:text-[#94A3B8] text-center">
                {isBn
                  ? 'নতুন প্রোফাইল ছবি যুক্ত করতে নিচের যেকোনো একটি মাধ্যম নির্বাচন করুন।'
                  : 'Choose how you want to set your new profile photo.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-2.5 p-5 rounded-xl border border-[#DCE4F0] dark:border-[#273651] bg-[#F8FAFE] dark:bg-[#0E1626] hover:border-[#2563EB] dark:hover:border-[#60A5FA] hover:bg-blue-50/40 dark:hover:bg-blue-500/10 transition-all cursor-pointer text-center"
              >
                <span className="h-11 w-11 rounded-full bg-blue-100 dark:bg-blue-500/20 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center">
                  <ImagePlus className="h-5 w-5" />
                </span>
                <span className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {isBn ? 'গ্যালারি থেকে ছবি নির্বাচন' : 'Select from Gallery'}
                </span>
                <span className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                  JPG, PNG, WEBP
                </span>
              </button>

              <button
                type="button"
                disabled={startingCamera}
                onClick={() => void handleOpenCamera()}
                className="flex flex-col items-center justify-center gap-2.5 p-5 rounded-xl border border-[#DCE4F0] dark:border-[#273651] bg-[#F8FAFE] dark:bg-[#0E1626] hover:border-emerald-500 dark:hover:border-emerald-400 hover:bg-emerald-50/40 dark:hover:bg-emerald-500/10 transition-all cursor-pointer text-center disabled:opacity-60"
              >
                <span className="h-11 w-11 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                  {startingCamera ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Camera className="h-5 w-5" />
                  )}
                </span>
                <span className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {isBn ? 'ক্যামেরা দিয়ে নতুন ছবি তোলা' : 'Take Photo with Camera'}
                </span>
                <span className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                  {isBn ? 'সরাসরি ছবি তুলুন' : 'Capture live photo'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Stage 2: Live Camera Capture */}
        {stage === 'camera' && (
          <div className="space-y-3">
            <div className="relative mx-auto w-full max-w-[340px] aspect-square rounded-2xl overflow-hidden bg-slate-900 border border-[#CBD5E1] dark:border-[#334666]">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover -scale-x-100"
              />
              {/* Subtle circular face alignment guide */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-6 rounded-full border-2 border-dashed border-white/75 shadow-[0_0_0_999px_rgba(15,23,42,0.38)]"
              />
            </div>
            <p className="text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              {isBn
                ? 'মুখ বৃত্তের ভেতরে রেখে “ছবি তুলুন” বাটনে ক্লিক করুন।'
                : 'Align your face inside the circle and tap Capture Photo.'}
            </p>
          </div>
        )}

        {/* Stage 3: Crop, Resize & Live Preview */}
        {stage === 'edit' && workingPreviewUrl && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              {/* Interactive 1:1 Drag Crop Frame */}
              <div className="sm:col-span-8 flex flex-col items-center">
                <div
                  ref={cropStageRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="relative inline-block max-w-full max-h-[260px] rounded-xl overflow-hidden border border-[#CBD5E1] dark:border-[#334666] bg-slate-950 touch-none select-none cursor-grab active:cursor-grabbing"
                >
                  <img
                    src={workingPreviewUrl}
                    alt={isBn ? 'ক্রপ প্রিভিউ' : 'Crop preview'}
                    draggable={false}
                    className="block max-w-full max-h-[260px] w-auto h-auto pointer-events-none"
                  />

                  {/* Crop window with circular avatar guide */}
                  <div
                    style={{
                      left: `${crop.x * 100}%`,
                      top: `${crop.y * 100}%`,
                      width: `${crop.w * 100}%`,
                      height: `${crop.h * 100}%`,
                    }}
                    className="absolute border-2 border-white shadow-[0_0_0_9999px_rgba(15,23,42,0.55)] pointer-events-none"
                  >
                    <div className="w-full h-full rounded-full border border-dashed border-white/80" />
                  </div>
                </div>
                <p className="mt-1.5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                  {isBn
                    ? 'ছবির অংশ ঠিক করতে বক্সটি টেনে সরান'
                    : 'Drag the frame to position your crop'}
                </p>
              </div>

              {/* Final Circular Profile Preview */}
              <div className="sm:col-span-4 flex flex-col items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] dark:border-[#24324D] bg-[#F8FAFC] dark:bg-[#0E1626] p-4">
                <span className="text-[11.5px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                  {isBn ? 'চূড়ান্ত প্রিভিউ' : 'Final Preview'}
                </span>
                <div className="relative h-24 w-24 rounded-full overflow-hidden border-2 border-[#2563EB]/30 bg-white dark:bg-[#121B2E] flex items-center justify-center shadow-xs">
                  {outputPreviewUrl ? (
                    <img
                      src={outputPreviewUrl}
                      alt={displayName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
                  )}
                  {uploading && (
                    <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center">
                      <Loader2 className="h-6 w-6 animate-spin text-white" />
                    </div>
                  )}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8] text-center">
                  {localizeDigits(resizePx, language)}×{localizeDigits(resizePx, language)} px
                  {outputBlob ? ` · ${formatFileSize(outputBlob.size, language)}` : ''}
                </div>
              </div>
            </div>

            {/* Crop Zoom, Rotate & Resize Controls */}
            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#24324D] bg-[#F8FAFC] dark:bg-[#0E1626] p-3.5 space-y-3">
              <div className="flex items-center gap-3">
                <label
                  htmlFor="avatar-zoom-slider"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap"
                >
                  <ZoomIn className="h-3.5 w-3.5 text-[#2563EB]" />
                  <span>{isBn ? 'জুম:' : 'Zoom:'}</span>
                </label>
                <input
                  id="avatar-zoom-slider"
                  type="range"
                  min={1}
                  max={3.5}
                  step={0.05}
                  value={zoom}
                  disabled={uploading}
                  onChange={(e) => handleZoomChange(Number(e.target.value))}
                  className="flex-1 accent-[#2563EB] cursor-pointer"
                />
                <span className="text-xs font-mono tabular-nums text-[#475569] dark:text-[#94A3B8] w-10 text-right">
                  {localizeDigits(zoom.toFixed(1), language)}×
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mr-1">
                    {isBn ? 'রিসাইজ:' : 'Size:'}
                  </span>
                  {([256, 400, 600] as ResizeTargetPx[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      disabled={uploading}
                      onClick={() => setResizePx(sz)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold tabular-nums border transition-colors cursor-pointer ${
                        resizePx === sz
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'bg-white dark:bg-[#121B2E] text-[#334155] dark:text-[#CBD5E1] border-[#CBD5E1] dark:border-[#334666] hover:border-[#2563EB]'
                      }`}
                    >
                      {localizeDigits(sz, language)}px
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={uploading}
                    onClick={() =>
                      setRotation((r) => (((r + 90) % 360) as 0 | 90 | 180 | 270))
                    }
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>{isBn ? 'ঘোরান' : 'Rotate'}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={uploading}
                    onClick={() => {
                      if (!workingCanvas) return;
                      setZoom(1);
                      setCrop(buildSquareCrop(workingCanvas.width, workingCanvas.height, 1));
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{isBn ? 'রিসেট' : 'Reset'}</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
