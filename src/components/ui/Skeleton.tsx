export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-xl bg-slate-200/75 dark:bg-slate-700/45 animate-pulse ${className}`}
    />
  );
}

export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="bg-white dark:bg-[#121B2E] border border-[#E2E8F0] dark:border-[#24324D] rounded-2xl p-5 space-y-3 surface-shadow">
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 rounded-xl shrink-0" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className={`h-3.5 ${i === rows - 1 ? 'w-3/4' : 'w-full'}`} />
      ))}
    </div>
  );
}
