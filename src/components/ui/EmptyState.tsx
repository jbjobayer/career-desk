import React from 'react';
import { Button } from './Button';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      {icon && (
        <div className="mb-3.5 h-12 w-12 rounded-2xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-xs">
          {icon}
        </div>
      )}
      <h3 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5]">
        {title}
      </h3>
      <p className="mt-1.5 text-[14px] text-[#334155] dark:text-[#CBD5E1] max-w-sm leading-[1.65]">
        {description}
      </p>
      {actionLabel && onAction && (
        <div className="mt-4">
          <Button variant="primary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
