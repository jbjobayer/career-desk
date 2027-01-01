import { LayoutGrid } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { NAV_ITEMS, type ModuleId } from '../../types/navigation';
import { MODULE_THEMES } from '../../utils/moduleTheme';

const MOBILE_SHORT_LABELS: Partial<Record<ModuleId, { bn: string; en: string }>> = {
  dashboard: { bn: 'হোম', en: 'Home' },
  jobs: { bn: 'চাকরি', en: 'Jobs' },
  planner: { bn: 'প্ল্যানার', en: 'Planner' },
  calendar: { bn: 'ক্যালেন্ডার', en: 'Calendar' },
};

export function MobileNav() {
  const { t, language, activeModule, setActiveModule, setMobileMenuOpen } = useApp();
  const primaryItems = NAV_ITEMS.filter((item) => item.mobilePrimary);
  const isMoreActive = !primaryItems.some((item) => item.id === activeModule);

  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 min-h-[66px] pb-[env(safe-area-inset-bottom)] bg-white/98 dark:bg-[#121B2E]/98 backdrop-blur-md border-t border-[#E2E8F0] dark:border-[#24324D] grid grid-cols-5 items-stretch px-1 shadow-[0_-4px_16px_rgba(15,23,42,0.05)] dark:shadow-[0_-4px_18px_rgba(0,0,0,0.3)]"
    >
      {primaryItems.map((item) => {
        const Icon = item.icon;
        const active = activeModule === item.id;
        const modTheme = MODULE_THEMES[item.id];
        const shortLabel = MOBILE_SHORT_LABELS[item.id]?.[language] ?? t.modules[item.id].label;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveModule(item.id)}
            aria-current={active ? 'page' : undefined}
            className="min-w-0 px-0.5 py-2 flex flex-col items-center justify-center gap-1 transition-colors duration-150 cursor-pointer"
          >
            <span
              className={`h-8 w-12 rounded-xl flex items-center justify-center transition-colors duration-150 ${
                active
                  ? 'bg-[#2563EB] text-white dark:bg-[#3B82F6]'
                  : 'text-[#475569] dark:text-[#94A3B8]'
              }`}
            >
              <Icon className="h-[19px] w-[19px] shrink-0" strokeWidth={active ? 2.2 : 1.9} />
            </span>
            <span
              className={`text-[11px] sm:text-xs leading-[1.35] text-center whitespace-nowrap truncate max-w-full px-0.5 ${
                active
                  ? `${modTheme.text} font-bold`
                  : 'text-[#475569] dark:text-[#CBD5E1] font-medium'
              }`}
            >
              {shortLabel}
            </span>
          </button>
        );
      })}

      <button
        type="button"
        onClick={() => setMobileMenuOpen(true)}
        className="min-w-0 px-0.5 py-2 flex flex-col items-center justify-center gap-1 transition-colors duration-150 cursor-pointer"
      >
        <span
          className={`h-8 w-12 rounded-xl flex items-center justify-center transition-colors duration-150 ${
            isMoreActive
              ? 'bg-[#2563EB] text-white dark:bg-[#3B82F6]'
              : 'text-[#475569] dark:text-[#94A3B8]'
          }`}
        >
          <LayoutGrid className="h-[19px] w-[19px] shrink-0" strokeWidth={isMoreActive ? 2.2 : 1.9} />
        </span>
        <span
          className={`text-[11px] sm:text-xs leading-[1.35] text-center whitespace-nowrap ${
            isMoreActive
              ? 'text-[#2563EB] dark:text-[#60A5FA] font-bold'
              : 'text-[#475569] dark:text-[#CBD5E1] font-medium'
          }`}
        >
          {t.common.more}
        </span>
      </button>
    </nav>
  );
}
