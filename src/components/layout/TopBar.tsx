import { Menu, Moon, Sun, Languages } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { MODULE_THEMES } from '../../utils/moduleTheme';
import { Avatar } from '../ui/Avatar';
import { PWAInstallButton } from '../pwa/PWAInstallButton';

export function TopBar() {
  const {
    t,
    language,
    setLanguage,
    resolvedTheme,
    setTheme,
    activeModule,
    setActiveModule,
    setMobileMenuOpen,
  } = useApp();
  const { displayName } = useAuth();

  const toggleLanguage = () => setLanguage(language === 'en' ? 'bn' : 'en');
  const toggleTheme = () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  const activeTheme = MODULE_THEMES[activeModule];

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#131C2E]/95 backdrop-blur-md border-b border-[#DDE4F0] dark:border-[#273651] flex items-center justify-between gap-3 px-4 sm:px-6 shrink-0">
      {/* Left: mobile menu trigger + breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label={t.common.menu}
          className="lg:hidden h-10 w-10 -ml-1.5 rounded-xl flex items-center justify-center text-[#334155] dark:text-[#CBD5E1] hover:bg-[#EAF0F8] dark:hover:bg-[#1B2740] transition-colors cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 min-w-0 text-[15px]">
          <span className="hidden sm:inline font-medium text-[#475569] dark:text-[#94A3B8] whitespace-nowrap">
            {t.appName}
          </span>
          <span className="hidden sm:inline text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">
            /
          </span>
          <span className={`font-bold truncate whitespace-nowrap leading-[1.5] py-0.5 ${activeTheme.text}`}>
            {t.modules[activeModule].label}
          </span>
        </div>
      </div>

      {/* Right: install app, language toggle, theme toggle, profile */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <PWAInstallButton />

        <button
          type="button"
          onClick={toggleLanguage}
          aria-label={t.common.language}
          className="h-9 sm:h-10 px-3 rounded-xl inline-flex items-center gap-1.5 text-[13px] font-semibold bg-[#EAF0F8] text-[#1E293B] border border-[#D4DEEE] hover:bg-[#DCE6F5] dark:bg-[#1B2740] dark:text-[#F1F5F9] dark:border-[#304261] dark:hover:bg-[#243454] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Languages className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
          <span>{language === 'en' ? 'বাংলা' : 'EN'}</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={resolvedTheme === 'dark' ? t.common.lightMode : t.common.darkMode}
          className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl inline-flex items-center justify-center bg-[#EAF0F8] text-[#1E293B] border border-[#D4DEEE] hover:bg-[#DCE6F5] dark:bg-[#1B2740] dark:text-[#FBBF24] dark:border-[#304261] dark:hover:bg-[#243454] transition-colors duration-150 shrink-0 cursor-pointer"
        >
          {resolvedTheme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px] text-[#4F46E5]" />}
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('profile')}
          aria-label={t.modules.profile.label}
          className="ml-0.5 rounded-full ring-2 ring-transparent hover:ring-[#2563EB]/30 transition-all focus-visible:outline-none focus-visible:ring-[#2563EB]/50 cursor-pointer"
        >
          <Avatar name={displayName} size="sm" />
        </button>
      </div>
    </header>
  );
}
