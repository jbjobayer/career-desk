import { AlertCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface SampleNoticeProps {
  hasSampleItems: boolean;
  disclaimer?: boolean;
}

/**
 * Quiet unboxed text indicator separating preview sample data from real user records.
 * When disclaimer=true, highlights that sample job circulars are NOT verified/real announcements.
 */
export function SampleNotice({ hasSampleItems, disclaimer = false }: SampleNoticeProps) {
  const { t } = useApp();
  if (!hasSampleItems) return null;

  if (disclaimer) {
    return (
      <div className="rounded-xl border border-amber-300/90 dark:border-amber-600/50 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-[13px] text-amber-950 dark:text-amber-100 leading-[1.65] flex items-start gap-2.5">
        <AlertCircle className="h-[18px] w-[18px] text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <span>{t.common.sampleCircularDisclaimer}</span>
      </div>
    );
  }

  return (
    <p className="text-[13px] text-[#475569] dark:text-[#94A3B8] leading-[1.65]">
      {t.common.sampleDataNote}
    </p>
  );
}
