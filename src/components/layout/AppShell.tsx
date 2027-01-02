import React, { useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { MobileNav } from './MobileNav';
import { OfflineBanner } from '../pwa/OfflineBanner';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { mobileMenuOpen, setMobileMenuOpen, activeModule } = useApp();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeModule]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen, setMobileMenuOpen]);

  const isJobsCanvas = activeModule === 'jobs';

  return (
    <div
      className={`min-h-[100dvh] flex w-full max-w-full overflow-x-clip transition-colors ${
        isJobsCanvas
          ? 'bg-[#F1EEFA] dark:bg-[#0F0C1D] text-[#1D1733] dark:text-[#F4F1FF]'
          : 'bg-[#F6F8FC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC]'
      }`}
    >
      {/* Desktop persistent collapsible sidebar */}
      <div className="hidden lg:block sticky top-0 h-[100dvh] shrink-0 z-20">
        <Sidebar />
      </div>

      {/* Mobile slide-over navigation drawer (More menu) */}
      <div
        className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-200 ${
          mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!mobileMenuOpen}
      >
        <div
          className="absolute inset-0 bg-[#0B1120]/50 dark:bg-black/70 backdrop-blur-[2px]"
          onClick={() => setMobileMenuOpen(false)}
        />
        <div
          className={`relative h-full w-[290px] max-w-[86vw] transition-transform duration-200 ease-out ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <Sidebar mobile onNavigate={() => setMobileMenuOpen(false)} />
        </div>
      </div>

      {/* Main workspace column */}
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar />
        <OfflineBanner />
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-24 lg:pb-10 w-full max-w-[1280px] mx-auto min-w-0">
          {children}
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <MobileNav />
    </div>
  );
}
