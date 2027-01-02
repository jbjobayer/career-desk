import {
  BookOpen,
  Briefcase,
  Home,
  LayoutGrid,
  MoreHorizontal,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ModuleId } from '../../types/navigation';

interface BottomTabConfig {
  id: 'dashboard' | 'jobs' | 'planner' | 'tools';
  icon: LucideIcon;
  label: { bn: string; en: string };
}

const BOTTOM_TABS: BottomTabConfig[] = [
  { id: 'dashboard', icon: Home, label: { bn: 'হোম', en: 'Home' } },
  { id: 'jobs', icon: Briefcase, label: { bn: 'চাকরি', en: 'Jobs' } },
  { id: 'planner', icon: BookOpen, label: { bn: 'পড়াশোনা', en: 'Study' } },
  { id: 'tools', icon: LayoutGrid, label: { bn: 'টুলস', en: 'Tools' } },
];

export function MobileNav() {
  const { language, activeModule, setActiveModule, setMobileMenuOpen } = useApp();
  const isMoreActive = !BOTTOM_TABS.some((tab) => tab.id === (activeModule as ModuleId));

  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 min-h-[64px] pb-[env(safe-area-inset-bottom)] bg-white dark:bg-[#121B2E] border-t border-[#E2E8F0] dark:border-[#24324D] grid grid-cols-5 items-stretch px-1 shadow-[0_-2px_10px_rgba(15,23,42,0.04)] dark:shadow-[0_-4px_18px_rgba(0,0,0,0.3)]"
    >
      {BOTTOM_TABS.map((tab) => {
        const Icon = tab.icon;
        const active = activeModule === tab.id;

        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveModule(tab.id)}
            aria-current={active ? 'page' : undefined}
            className="relative min-w-0 min-h-[54px] px-1 pt-2 pb-2.5 flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 cursor-pointer"
          >
            <Icon
              className={`h-[21px] w-[21px] shrink-0 transition-colors ${
                active
                  ? activeModule === 'jobs'
                    ? 'text-[#0B6E4F] dark:text-[#34D399]'
                    : 'text-[#059669] dark:text-[#34D399]'
                  : 'text-[#64748B] dark:text-[#94A3B8]'
              }`}
              strokeWidth={active ? 2.2 : 1.7}
            />
            <span
              className={`text-[11px] sm:text-xs leading-[1.3] text-center whitespace-nowrap truncate max-w-full ${
                active
                  ? activeModule === 'jobs'
                    ? 'text-[#0B6E4F] dark:text-[#34D399] font-bold'
                    : 'text-[#059669] dark:text-[#34D399] font-bold'
                  : 'text-[#64748B] dark:text-[#CBD5E1] font-medium'
              }`}
            >
              {tab.label[language]}
            </span>
            {active && (
              <span
                aria-hidden="true"
                className={`absolute bottom-1 left-1/2 -translate-x-1/2 h-[3px] w-11 rounded-full ${
                  activeModule === 'jobs'
                    ? 'bg-[#0B6E4F] dark:bg-[#34D399]'
                    : 'bg-[#059669] dark:bg-[#34D399]'
                }`}
              />
            )}
          </button>
        );
      })}

      <button
        type="button"
        onClick={() => setMobileMenuOpen(true)}
        className="relative min-w-0 min-h-[54px] px-1 pt-2 pb-2.5 flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 cursor-pointer"
      >
        <MoreHorizontal
          className={`h-[21px] w-[21px] shrink-0 transition-colors ${
            isMoreActive
              ? 'text-[#059669] dark:text-[#34D399]'
              : 'text-[#64748B] dark:text-[#94A3B8]'
          }`}
          strokeWidth={isMoreActive ? 2.2 : 1.7}
        />
        <span
          className={`text-[11px] sm:text-xs leading-[1.3] text-center whitespace-nowrap ${
            isMoreActive
              ? 'text-[#059669] dark:text-[#34D399] font-bold'
              : 'text-[#64748B] dark:text-[#CBD5E1] font-medium'
          }`}
        >
          {language === 'bn' ? 'আরও' : 'More'}
        </span>
        {isMoreActive && (
          <span
            aria-hidden="true"
            className="absolute bottom-1 left-1/2 -translate-x-1/2 h-[3px] w-11 rounded-full bg-[#059669] dark:bg-[#34D399]"
          />
        )}
      </button>
    </nav>
  );
}
