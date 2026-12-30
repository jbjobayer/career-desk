import { LayoutGrid } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { NAV_ITEMS, type ModuleId } from '../../types/navigation';
import { MODULE_THEMES } from '../../utils/moduleTheme';

const MOBILE_SHORT_LABELS: Partial<Record<ModuleId, { bn: string; en: string }>> = {
  dashboard: { bn: 'ড্যাশবোর্ড', en: 'Home' },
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
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 min-h-[68px] pb-[env(safe-area-inset-bottom)] bg-white/97 dark:bg-[#131C2E]/97 backdrop-blur-md border-t border-[#DDE4F0] dark:border-[#273651] grid grid-cols-5 items-stretch px-1 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] dark:shadow-[0_-4px_20px_rgba(0,0,0,0.35)]"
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
            className="min-w-0 px-0.5 py-2 flex flex-col items-center justify-center gap-1 transition-all duration-150 active:scale-95 cursor-pointer"
          >
            <span
              className={`h-8 w-12 rounded-xl flex items-center justify-center transition-all duration-150 ${
                active
                  ? `bg-gradient-to-br ${modTheme.iconGradient} text-white shadow-sm`
                  : 'text-[#475569] dark:text-[#94A3B8]'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" strokeWidth={active ? 2.2 : 1.9} />
            </span>
            <span
              className={`text-[11.5px] sm:text-xs leading-[1.35] text-center whitespace-nowrap ${
                active
                  ? `${modTheme.text} font-bold`
                  : 'text-[#334155] dark:text-[#CBD5E1] font-medium'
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
        className="min-w-0 px-0.5 py-2 flex flex-col items-center justify-center gap-1 transition-all duration-150 active:scale-95 cursor-pointer"
      >
        <span
          className={`h-8 w-12 rounded-xl flex items-center justify-center transition-all duration-150 ${
            isMoreActive
              ? 'bg-gradient-to-br from-purple-600 to-indigo-600 text-white shadow-sm'
              : 'text-[#475569] dark:text-[#94A3B8]'
          }`}
        >
          <LayoutGrid className="h-5 w-5 shrink-0" strokeWidth={isMoreActive ? 2.2 : 1.9} />
        </span>
        <span
          className={`text-[11.5px] sm:text-xs leading-[1.35] text-center whitespace-nowrap ${
            isMoreActive
              ? 'text-purple-700 dark:text-purple-300 font-bold'
              : 'text-[#334155] dark:text-[#CBD5E1] font-medium'
          }`}
        >
          {t.common.more}
        </span>
      </button>
    </nav>
  );
}
