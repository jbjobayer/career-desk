import { AlertCircle, CheckCircle2, Info, RefreshCw } from 'lucide-react';
import { Button } from './Button';

interface StateNoticeProps {
  tone?: 'error' | 'success' | 'info' | 'warning';
  title?: string;
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
  className?: string;
}

const TONE_STYLE = {
  error:
    'border-rose-200 dark:border-rose-500/35 bg-rose-50/75 dark:bg-rose-950/30 text-rose-900 dark:text-rose-100',
  success:
    'border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/75 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-100',
  warning:
    'border-amber-200 dark:border-amber-500/35 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-100',
  info:
    'border-blue-200 dark:border-blue-500/35 bg-blue-50/75 dark:bg-blue-950/30 text-blue-900 dark:text-blue-100',
} as const;

export function StateNotice({
  tone = 'info',
  title,
  message,
  retryLabel,
  onRetry,
  className = '',
}: StateNoticeProps) {
  const Icon =
    tone === 'error'
      ? AlertCircle
      : tone === 'success'
        ? CheckCircle2
        : Info;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-2xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${TONE_STYLE[tone]} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className="h-4 w-4 shrink-0 mt-0.5" />
        <div className="min-w-0 space-y-0.5">
          {title && <p className="text-[13.5px] font-bold leading-[1.45]">{title}</p>}
          <p className="text-[13px] leading-[1.6] break-words">{message}</p>
        </div>
      </div>
      {onRetry && retryLabel && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          className="self-start sm:self-center shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{retryLabel}</span>
        </Button>
      )}
    </div>
  );
}
