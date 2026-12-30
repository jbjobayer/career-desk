import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { Button } from './Button';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  maxWidth = 'max-w-lg',
}: ModalProps) {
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

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="absolute inset-0 bg-[#0B1120]/50 dark:bg-black/70 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className={`relative w-full ${maxWidth} bg-white dark:bg-[#131C2E] border border-[#DDE4F0] dark:border-[#273651] rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[90vh] flex flex-col`}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#DDE4F0] dark:border-[#273651]">
          <h2 className="text-[16.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5] py-0.5 truncate">
            {title}
          </h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close" className="h-9 w-9">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="px-5 py-4 overflow-y-auto flex-1">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-[#DDE4F0] dark:border-[#273651]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
