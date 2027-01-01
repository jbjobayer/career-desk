import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpenCheck,
  CalendarClock,
  CalendarDays,
  Languages,
  Menu,
  Moon,
  Sun,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useJobs } from '../../context/JobsContext';
import { useStudy } from '../../context/StudyContext';
import type { ModuleId } from '../../types/navigation';
import {
  formatDateBD,
  formatDeadlineCountdown,
  getDaysRemaining,
  getTodayIsoDate,
  localizeDigits,
} from '../../utils/formatters';
import { MODULE_THEMES } from '../../utils/moduleTheme';
import { Avatar } from '../ui/Avatar';
import { BrandLogo } from '../ui/BrandLogo';
import { PWAInstallButton } from '../pwa/PWAInstallButton';

interface NotificationItem {
  id: string;
  targetModule: ModuleId;
  kind: 'deadline' | 'study' | 'reminder';
  title: string;
  meta: string;
}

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
    data,
  } = useApp();
  const { displayName } = useAuth();
  const { jobs } = useJobs();
  const { tasks } = useStudy();

  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const isBn = language === 'bn';
  const todayIso = getTodayIsoDate();
  const activeTheme = MODULE_THEMES[activeModule];

  useEffect(() => {
    if (!notifOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [notifOpen]);

  // Real live notifications derived from existing Jobs, Study Planner, and Calendar Reminders
  const notifications = useMemo<NotificationItem[]>(() => {
    const list: NotificationItem[] = [];

    for (const job of jobs) {
      if (job.stage === 'rejected' || job.stage === 'selected') continue;
      const daysLeft = getDaysRemaining(job.deadline, todayIso);
      if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 7) {
        list.push({
          id: `job-${job.id}`,
          targetModule: 'jobs',
          kind: 'deadline',
          title: `${job.role} · ${job.company}`,
          meta: `${formatDeadlineCountdown(job.deadline, language, todayIso)} (${formatDateBD(job.deadline, language)})`,
        });
      }
    }

    const todayPendingTasks = tasks.filter(
      (task) => task.dueDate === todayIso && (task.status === 'pending' || task.status === 'in_progress'),
    );
    for (const task of todayPendingTasks.slice(0, 3)) {
      list.push({
        id: `task-${task.id}`,
        targetModule: 'planner',
        kind: 'study',
        title: task.title,
        meta: `${task.subject} · ${isBn ? 'আজকের রুটিন' : "Today's study"}`,
      });
    }

    for (const rem of data.reminders) {
      if (rem.completed) continue;
      const daysLeft = getDaysRemaining(rem.date, todayIso);
      if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 7) {
        list.push({
          id: `rem-${rem.id}`,
          targetModule: 'calendar',
          kind: 'reminder',
          title: rem.title,
          meta: `${formatDateBD(rem.date, language)} · ${t.reminderTypes[rem.type]}`,
        });
      }
    }

    return list.slice(0, 8);
  }, [jobs, tasks, data.reminders, todayIso, language, isBn, t.reminderTypes]);

  const toggleLanguage = () => setLanguage(language === 'en' ? 'bn' : 'en');
  const toggleTheme = () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#121B2E]/95 backdrop-blur-md border-b border-[#E2E8F0] dark:border-[#24324D] flex items-center justify-between gap-2 sm:gap-3 px-3.5 sm:px-6 shrink-0">
      {/* Left: mobile menu + brand logo & app name / desktop active module */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label={t.common.menu}
          className="lg:hidden h-10 w-10 -ml-1 rounded-xl flex items-center justify-center text-[#334155] dark:text-[#CBD5E1] hover:bg-[#EFF3FA] dark:hover:bg-[#1A263D] transition-colors cursor-pointer shrink-0"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Mobile Brand Header */}
        <button
          type="button"
          onClick={() => setActiveModule('dashboard')}
          className="lg:hidden flex items-center gap-2 min-w-0 cursor-pointer"
          aria-label="Career Desk"
        >
          <BrandLogo size="sm" />
          <div className="min-w-0 text-left">
            <span className="block text-[14.5px] font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] leading-tight truncate">
              Career Desk
            </span>
            <span className={`block text-[11px] font-semibold truncate leading-tight ${activeTheme.text}`}>
              {t.modules[activeModule].label}
            </span>
          </div>
        </button>

        {/* Desktop Breadcrumb */}
        <div className="hidden lg:flex items-center gap-2 min-w-0 text-[15px]">
          <span className="font-medium text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
            Career Desk
          </span>
          <span className="text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">
            /
          </span>
          <span className={`font-bold truncate whitespace-nowrap leading-[1.5] py-0.5 ${activeTheme.text}`}>
            {t.modules[activeModule].label}
          </span>
        </div>
      </div>

      {/* Right: install app, language toggle, theme toggle, notifications, profile */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <PWAInstallButton />

        <button
          type="button"
          onClick={toggleLanguage}
          aria-label={t.common.language}
          className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl inline-flex items-center gap-1.5 text-[12.5px] sm:text-[13px] font-semibold bg-[#EFF3FA] text-[#1E293B] border border-[#D8E1EE] hover:bg-[#E2E9F5] dark:bg-[#1A263D] dark:text-[#F1F5F9] dark:border-[#2C3D5C] dark:hover:bg-[#233252] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Languages className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
          <span>{language === 'en' ? 'বাংলা' : 'EN'}</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={resolvedTheme === 'dark' ? t.common.lightMode : t.common.darkMode}
          className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl inline-flex items-center justify-center bg-[#EFF3FA] text-[#1E293B] border border-[#D8E1EE] hover:bg-[#E2E9F5] dark:bg-[#1A263D] dark:text-[#FBBF24] dark:border-[#2C3D5C] dark:hover:bg-[#233252] transition-colors duration-150 shrink-0 cursor-pointer"
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="h-[18px] w-[18px]" />
          ) : (
            <Moon className="h-[18px] w-[18px] text-[#2563EB]" />
          )}
        </button>

        {/* Live Notifications Popover */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label={isBn ? 'নোটিফিকেশন' : 'Notifications'}
            aria-expanded={notifOpen}
            className="relative h-9 w-9 sm:h-10 sm:w-10 rounded-xl inline-flex items-center justify-center bg-[#EFF3FA] text-[#1E293B] border border-[#D8E1EE] hover:bg-[#E2E9F5] dark:bg-[#1A263D] dark:text-[#F1F5F9] dark:border-[#2C3D5C] dark:hover:bg-[#233252] transition-colors duration-150 shrink-0 cursor-pointer"
          >
            <Bell className="h-[18px] w-[18px]" />
            {notifications.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                {localizeDigits(notifications.length, language)}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-[310px] sm:w-[350px] max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white dark:bg-[#121B2E] border border-[#E2E8F0] dark:border-[#24324D] shadow-xl overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#24324D] flex items-center justify-between">
                <h2 className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {isBn ? 'আসন্ন রিমাইন্ডার ও সময়সীমা' : 'Upcoming Alerts'}
                </h2>
                <span className="text-[12px] font-semibold text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                  {localizeDigits(notifications.length, language)}
                </span>
              </div>

              {notifications.length === 0 ? (
                <div className="px-4 py-7 text-center text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                  {isBn
                    ? 'এই মুহূর্তে কোনো জরুরি সময়সীমা বা বাকি টাস্ক নেই।'
                    : 'No urgent deadlines or pending tasks right now.'}
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#24324D] max-h-[340px] overflow-y-auto">
                  {notifications.map((item) => {
                    const ItemIcon =
                      item.kind === 'deadline'
                        ? CalendarClock
                        : item.kind === 'study'
                          ? BookOpenCheck
                          : CalendarDays;
                    const tintClass =
                      item.kind === 'deadline'
                        ? 'bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400'
                        : item.kind === 'study'
                          ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                          : 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400';

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveModule(item.targetModule);
                          setNotifOpen(false);
                        }}
                        className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-[#F6F8FC] dark:hover:bg-[#1A263D] transition-colors cursor-pointer"
                      >
                        <span
                          className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${tintClass}`}
                        >
                          <ItemIcon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-snug truncate">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                            {item.meta}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setActiveModule('profile')}
          aria-label={t.modules.profile.label}
          className="ml-0.5 rounded-full ring-2 ring-transparent hover:ring-[#2563EB]/30 transition-all focus-visible:outline-none focus-visible:ring-[#2563EB]/50 cursor-pointer shrink-0"
        >
          <Avatar name={displayName} size="sm" />
        </button>
      </div>
    </header>
  );
}
