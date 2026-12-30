interface ProgressBarProps {
  value: number;
  max?: number;
  className?: string;
  barClassName?: string;
}

export function ProgressBar({
  value,
  max = 100,
  className = '',
  barClassName = 'bg-gradient-to-r from-[#2563EB] to-[#3B82F6]',
}: ProgressBarProps) {
  const safeMax = max <= 0 ? 1 : max;
  const percent = Math.max(0, Math.min(100, Math.round((value / safeMax) * 100)));

  return (
    <div
      className={`h-2 w-full rounded-full bg-[#EDF1F8] dark:bg-[#1E2A40] overflow-hidden ${className}`}
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ease-out ${barClassName}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
