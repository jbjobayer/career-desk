import React from 'react';
import { NAV_ITEMS, type ModuleId } from '../../types/navigation';
import { MODULE_THEMES } from '../../utils/moduleTheme';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  moduleId?: ModuleId;
  className?: string;
}

export function SectionHeader({
  title,
  subtitle,
  action,
  moduleId,
  className = '',
}: SectionHeaderProps) {
  const navConfig = moduleId ? NAV_ITEMS.find((item) => item.id === moduleId) : null;
  const theme = moduleId ? MODULE_THEMES[moduleId] : null;
  const Icon = navConfig?.icon;

  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1 ${className}`}
    >
      <div className="flex items-start gap-3.5 min-w-0">
        {Icon && theme && (
          <div
            className={`h-11 w-11 rounded-2xl ${theme.iconBg} border border-black/5 dark:border-white/10 flex items-center justify-center shrink-0 mt-0.5`}
          >
            <Icon className="h-5 w-5" strokeWidth={2.1} />
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-[21px] sm:text-[25px] font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] text-balance">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-0.5 text-[13.5px] sm:text-[14.5px] text-[#475569] dark:text-[#CBD5E1] max-w-2xl leading-[1.65]">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {action && <div className="flex items-center gap-2 shrink-0 flex-wrap">{action}</div>}
    </div>
  );
}
