import React from 'react';

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
}: SegmentedControlProps<T>) {
  return (
    <div className={`w-full sm:w-auto max-w-full min-w-0 overflow-x-auto ${className}`}>
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E7EDF7] dark:bg-[#1B2740] border border-[#DDE4F0] dark:border-[#273651] min-w-max"
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => onChange(option.value)}
              className={`px-3.5 py-1.5 min-h-[38px] text-[13px] leading-[1.45] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer ${
                active
                  ? 'bg-white text-[#1D4ED8] shadow-sm ring-1 ring-blue-600/10 dark:bg-[#131C2E] dark:text-[#60A5FA] dark:ring-blue-400/25'
                  : 'text-[#334155] hover:text-[#0F172A] hover:bg-white/50 dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC] dark:hover:bg-[#131C2E]/40'
              }`}
            >
              {option.label}
              {typeof option.count === 'number' && (
                <span
                  className={`ml-1.5 tabular-nums font-mono text-xs ${
                    active ? 'text-[#2563EB] dark:text-[#93C5FD]' : 'text-[#475569] dark:text-[#94A3B8]'
                  }`}
                >
                  {option.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
