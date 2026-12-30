import { useEffect, useState } from 'react';
import {
  Download,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { NoteAttachment } from '../../types/career';
import { formatFileSize, isSafeHttpUrl } from '../../services/noteAttachmentsService';
import { formatDateBD } from '../../utils/formatters';
import { useApp } from '../../context/AppContext';
import { Button } from '../ui/Button';

interface ImageViewerModalProps {
  open: boolean;
  attachment: NoteAttachment | null;
  signedUrl: string | null;
  onClose: () => void;
  onDownload: (attachment: NoteAttachment) => void;
  isDownloading?: boolean;
}

export function ImageViewerModal({
  open,
  attachment,
  signedUrl,
  onClose,
  onDownload,
  isDownloading = false,
}: ImageViewerModalProps) {
  const { language } = useApp();
  const isBn = language === 'bn';

  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    if (!open) return;
    setZoom(1);
    setRotation(0);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose, attachment?.id]);

  if (!open || !attachment || !signedUrl || !isSafeHttpUrl(signedUrl)) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0B1120]/92 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={attachment.fileName}
    >
      {/* Top bar */}
      <div className="shrink-0 bg-[#131C2E] border-b border-[#273651] px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 text-[#F1F5F9]">
        <div className="min-w-0 flex-1">
          <div className="text-[14px] sm:text-[15px] font-semibold truncate">
            {attachment.fileName}
          </div>
          <div className="text-[11.5px] text-[#94A3B8] font-mono tabular-nums truncate">
            {formatFileSize(attachment.fileSize, language)} ·{' '}
            {formatDateBD(attachment.createdAt.slice(0, 10), language)}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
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

      {/* Zoom & rotate toolbar */}
      <div className="shrink-0 bg-[#0F172A] border-b border-[#273651] px-3 sm:px-5 py-2 flex items-center justify-center gap-1.5 text-[#E2E8F0]">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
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
          onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
          disabled={zoom >= 4}
          aria-label={isBn ? 'জুম ইন' : 'Zoom in'}
          className="h-8 w-8 rounded-lg inline-flex items-center justify-center bg-[#1B2740] border border-[#304261] disabled:opacity-40 hover:bg-[#243454] cursor-pointer disabled:cursor-not-allowed"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setRotation((r) => (r + 90) % 360)}
          aria-label={isBn ? 'ঘোরান' : 'Rotate'}
          className="h-8 w-8 rounded-lg inline-flex items-center justify-center bg-[#1B2740] border border-[#304261] hover:bg-[#243454] cursor-pointer ml-1"
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setRotation(0);
          }}
          aria-label={isBn ? 'রিসেট' : 'Reset'}
          className="h-8 w-8 rounded-lg inline-flex items-center justify-center bg-[#1B2740] border border-[#304261] hover:bg-[#243454] cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Scrollable zoom viewport */}
      <div
        className="flex-1 overflow-auto p-4 sm:p-6 flex items-center justify-center"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <img
          src={signedUrl}
          alt={attachment.fileName}
          style={{
            transform: `scale(${zoom}) rotate(${rotation}deg)`,
            transformOrigin: 'center center',
          }}
          onDoubleClick={() => setZoom((z) => (z === 1 ? 2 : 1))}
          className="max-w-full max-h-[82vh] object-contain rounded-lg shadow-2xl transition-transform duration-150 select-none"
        />
      </div>
    </div>
  );
}
