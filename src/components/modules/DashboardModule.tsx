import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Calendar,
  Clock,
  FileText,
  FolderLock,
  GraduationCap,
  HelpCircle,
  Image as ImageIcon,
  Landmark,
  Loader2,
  Megaphone,
  NotebookPen,
  Wrench,
  Zap,
} from 'lucide-react';
import welcomeBannerImg from '../../assets/images/welcome_student_sunrise_1798771485247.jpg';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useExamBank } from '../../context/ExamBankContext';
import { useJobs } from '../../context/JobsContext';
import { useNotes } from '../../context/NotesContext';
import { useStudy } from '../../context/StudyContext';
import { useVault } from '../../context/VaultContext';
import {
  fetchToolsUserState,
  type ExamCountdownRecord,
} from '../../services/toolsPreferencesService';
import type { ModuleId } from '../../types/navigation';
import {
  formatBanglaCalendarDate,
  formatDeadlineCountdown,
  formatReadableDateBD,
  formatRelativeTimeBD,
  formatWeekdayDateBD,
  getDaysRemaining,
  getTodayIsoDate,
  localizeDigits,
} from '../../utils/formatters';
import { StateNotice } from '../ui/StateNotice';

interface CombinedDeadlineItem {
  id: string;
  kind: 'job' | 'exam';
  targetModule: ModuleId;
  title: string;
  dateIso: string;
  daysLeft: number | null;
}

interface RecentActivityItem {
  id: string;
  targetModule: ModuleId;
  kind: 'note' | 'pdf' | 'image' | 'vault' | 'exam';
  title: string;
  timestamp: string;
}

function getCountdownBadgeStyle(daysLeft: number | null): string {
  if (daysLeft === null) {
    return 'bg-[#F1F5F9] text-[#475569] dark:bg-slate-700/40 dark:text-slate-300';
  }
  if (daysLeft <= 14) {
    return 'bg-[#FCE9E9] text-[#A84442] dark:bg-rose-500/20 dark:text-rose-300';
  }
  if (daysLeft <= 30) {
    return 'bg-[#E3EEF8] text-[#2C5682] dark:bg-blue-500/20 dark:text-blue-300';
  }
  return 'bg-[#DFF2E8] text-[#256D52] dark:bg-emerald-500/20 dark:text-emerald-300';
}

export function DashboardModule() {
  const { language, data, setActiveModule } = useApp();
  const { user, displayName } = useAuth();
  const {
    jobs,
    isLoading: jobsLoading,
    error: jobsError,
    refreshJobs,
  } = useJobs();
  const {
    tasks: studyTasks,
    dailyTargetMinutes,
    isLoading: studyLoading,
    error: studyError,
    refreshStudy,
  } = useStudy();
  const { attempts: examAttempts } = useExamBank();
  const { notes: supabaseNotes } = useNotes();
  const { items: vaultItems } = useVault();

  const [examCountdowns, setExamCountdowns] = useState<ExamCountdownRecord[]>([]);
  const [bannerImgFailed, setBannerImgFailed] = useState(false);

  const isBn = language === 'bn';
  const referenceToday = getTodayIsoDate();

  useEffect(() => {
    let cancelled = false;
    if (!user?.id) {
      setExamCountdowns([]);
      return;
    }
    void fetchToolsUserState(user.id, language).then((state) => {
      if (!cancelled) {
        setExamCountdowns(state.countdowns);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id, language]);

  // Real user first name / display name
  const greetingName = useMemo(() => {
    const trimmed = displayName.trim();
    if (!trimmed) return isBn ? 'ব্যবহারকারী' : 'User';
    return trimmed.split(/\s+/)[0] || trimmed;
  }, [displayName, isBn]);

  // Active jobs & upcoming job deadlines
  const pendingJobs = useMemo(
    () => jobs.filter((j) => j.stage !== 'rejected' && j.stage !== 'selected'),
    [jobs],
  );

  const upcomingExams = useMemo(
    () =>
      [...data.reminders]
        .filter((r) => !r.completed && (r.type === 'exam' || r.type === 'interview'))
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
    [data.reminders],
  );

  const activeCountdowns = useMemo(() => {
    const nowMs = Date.now();
    return [...examCountdowns]
      .filter((c) => {
        const ms = new Date(c.targetIso).getTime();
        return Number.isFinite(ms) && ms >= nowMs - 86_400_000;
      })
      .sort((a, b) => a.targetIso.localeCompare(b.targetIso));
  }, [examCountdowns]);

  const totalUpcomingExams = upcomingExams.length + activeCountdowns.length;

  // Combined important deadlines (Jobs + Exams + Countdowns), sorted nearest first
  const importantDeadlines = useMemo<CombinedDeadlineItem[]>(() => {
    const list: CombinedDeadlineItem[] = [];

    for (const job of pendingJobs) {
      const days = getDaysRemaining(job.deadline, referenceToday);
      if (job.deadline && days !== null && days >= 0) {
        list.push({
          id: `job-${job.id}`,
          kind: 'job',
          targetModule: 'jobs',
          title: job.role || job.company,
          dateIso: job.deadline,
          daysLeft: days,
        });
      }
    }

    for (const rem of upcomingExams) {
      const days = getDaysRemaining(rem.date, referenceToday);
      if (days !== null && days >= 0) {
        list.push({
          id: `rem-${rem.id}`,
          kind: 'exam',
          targetModule: 'calendar',
          title: rem.title,
          dateIso: rem.date,
          daysLeft: days,
        });
      }
    }

    for (const cd of activeCountdowns) {
      const dateStr = cd.targetIso.slice(0, 10);
      const days = getDaysRemaining(dateStr, referenceToday);
      if (days !== null && days >= 0) {
        list.push({
          id: `cd-${cd.id}`,
          kind: 'exam',
          targetModule: 'tools',
          title: cd.title,
          dateIso: dateStr,
          daysLeft: days,
        });
      }
    }

    return list.sort((a, b) => a.dateIso.localeCompare(b.dateIso)).slice(0, 4);
  }, [pendingJobs, upcomingExams, activeCountdowns, referenceToday]);

  // Real Today's Study data
  const allTodayTasks = useMemo(
    () => studyTasks.filter((task) => task.dueDate === referenceToday),
    [studyTasks, referenceToday],
  );
  const completedRoutineCount = useMemo(
    () => allTodayTasks.filter((task) => task.status === 'completed').length,
    [allTodayTasks],
  );
  const todayCompletedMinutes = useMemo(
    () =>
      allTodayTasks
        .filter((task) => task.status === 'completed')
        .reduce((sum, task) => sum + task.durationMinutes, 0),
    [allTodayTasks],
  );

  const studyProgressPercent = useMemo(() => {
    if (allTodayTasks.length > 0) {
      return Math.round((completedRoutineCount / allTodayTasks.length) * 100);
    }
    if (dailyTargetMinutes > 0) {
      return Math.min(100, Math.round((todayCompletedMinutes / dailyTargetMinutes) * 100));
    }
    return 0;
  }, [allTodayTasks.length, completedRoutineCount, dailyTargetMinutes, todayCompletedMinutes]);

  const focusStudyTask = useMemo(() => {
    if (allTodayTasks.length === 0) return null;
    return (
      allTodayTasks.find((t) => t.status === 'in_progress') ??
      allTodayTasks.find((t) => t.status === 'pending') ??
      allTodayTasks[0]
    );
  }, [allTodayTasks]);

  // Real Recent Activity (latest 2 items across Notes, Vault, Exam Attempts)
  const recentActivities = useMemo<RecentActivityItem[]>(() => {
    const items: RecentActivityItem[] = [];

    for (const note of supabaseNotes) {
      const kind: RecentActivityItem['kind'] =
        note.noteType === 'pdf'
          ? 'pdf'
          : note.noteType === 'image'
            ? 'image'
            : 'note';
      items.push({
        id: `note-${note.id}`,
        targetModule: 'notes',
        kind,
        title: note.title.trim() || (isBn ? 'শিরোনামহীন নোট' : 'Untitled Note'),
        timestamp: note.updatedAt || note.createdAt,
      });
    }

    for (const doc of vaultItems) {
      const kind: RecentActivityItem['kind'] =
        doc.itemType === 'pdf'
          ? 'pdf'
          : doc.itemType === 'image'
            ? 'image'
            : 'vault';
      items.push({
        id: `vault-${doc.id}`,
        targetModule: 'vault',
        kind,
        title: doc.title.trim() || (isBn ? 'শিরোনামহীন তথ্য' : 'Untitled Info'),
        timestamp: doc.updatedAt || doc.createdAt,
      });
    }

    for (const attempt of examAttempts) {
      items.push({
        id: `exam-${attempt.id}`,
        targetModule: 'exams',
        kind: 'exam',
        title: attempt.title || attempt.subjectName,
        timestamp: attempt.submittedAt,
      });
    }

    return items
      .filter((item) => Boolean(item.timestamp))
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 2);
  }, [supabaseNotes, vaultItems, examAttempts, isBn]);

  // Circular ring math for Overview Card #4
  const ringRadius = 22;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (Math.min(100, Math.max(0, studyProgressPercent)) / 100) * ringCircumference;

  // 6 Quick Access shortcuts (3×2 grid) matching Section 7 & Reference Image
  const quickShortcuts: Array<{
    id: ModuleId;
    labelBn: string;
    labelEn: string;
    bgClass: string;
    iconClass: string;
    Icon: typeof Briefcase;
  }> = [
    {
      id: 'jobs',
      labelBn: 'চাকরি কেন্দ্র',
      labelEn: 'Job Center',
      bgClass: 'bg-[#E3EDF7] dark:bg-[#172844]',
      iconClass: 'text-[#5F84AB] dark:text-blue-400',
      Icon: Briefcase,
    },
    {
      id: 'planner',
      labelBn: 'পড়ার রুটিন',
      labelEn: 'Study Routine',
      bgClass: 'bg-[#DFF0E9] dark:bg-[#132C26]',
      iconClass: 'text-[#4B8472] dark:text-emerald-400',
      Icon: Calendar,
    },
    {
      id: 'exams',
      labelBn: 'পরীক্ষা ও প্রশ্নব্যাংক',
      labelEn: 'Exam & Question Bank',
      bgClass: 'bg-[#ECE2F5] dark:bg-[#251C3D]',
      iconClass: 'text-[#8E5EA2] dark:text-purple-400',
      Icon: HelpCircle,
    },
    {
      id: 'notes',
      labelBn: 'আমার নোট',
      labelEn: 'My Notes',
      bgClass: 'bg-[#FAECDC] dark:bg-[#2C2014]',
      iconClass: 'text-[#C98552] dark:text-amber-400',
      Icon: NotebookPen,
    },
    {
      id: 'vault',
      labelBn: 'আমার প্রয়োজনীয় তথ্য',
      labelEn: 'Important Info',
      bgClass: 'bg-[#DFF1F3] dark:bg-[#132B31]',
      iconClass: 'text-[#3D858E] dark:text-cyan-400',
      Icon: FolderLock,
    },
    {
      id: 'tools',
      labelBn: 'টুলস হাব',
      labelEn: 'Tools Hub',
      bgClass: 'bg-[#ECE9F6] dark:bg-[#1F213B]',
      iconClass: 'text-[#7C6FA6] dark:text-indigo-400',
      Icon: Wrench,
    },
  ];

  const todayGregorianLabel = formatWeekdayDateBD(referenceToday, language);
  const todayBanglaLabel = formatBanglaCalendarDate(referenceToday, language);

  return (
    <div className="space-y-4 sm:space-y-5 min-w-0">
      {/* 2. Greeting & Date Section */}
      <section className="flex items-center justify-between gap-3 sm:gap-5 px-0.5 py-1">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] sm:text-[16px] text-[#334155] dark:text-[#CBD5E1] font-normal leading-snug">
            {isBn ? 'আসসালামু আলাইকুম,' : 'Assalamu Alaikum,'}
          </p>
          <h1 className="text-[21px] sm:text-[24px] font-bold text-[#0F2849] dark:text-[#F8FAFC] leading-tight truncate">
            {greetingName}!
          </h1>
        </div>

        <span
          aria-hidden="true"
          className="h-10 w-px bg-[#D7DFEC] dark:bg-[#263653] shrink-0"
        />

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 max-w-[54%] sm:max-w-none">
          <Calendar
            className="h-[19px] w-[19px] text-[#64748B] dark:text-[#94A3B8] shrink-0"
            strokeWidth={1.75}
          />
          <div className="min-w-0 text-[12px] sm:text-[13.5px] leading-[1.4]">
            <p className="font-medium text-[#1E293B] dark:text-[#E2E8F0] truncate">
              {todayGregorianLabel}
            </p>
            {todayBanglaLabel && (
              <p className="font-normal text-[#475569] dark:text-[#94A3B8] truncate">
                {todayBanglaLabel}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 3. Horizontal Welcome Banner */}
      <section className="relative rounded-xl bg-[#DCE8F4] dark:bg-[#14233C] border border-[#CEDCEB] dark:border-[#24395C] overflow-hidden min-h-[152px] sm:min-h-[184px] flex items-center shadow-xs">
        {/* Right-aligned realistic illustration with soft seamless left edge fade */}
        {!bannerImgFailed ? (
          <div
            aria-hidden="true"
            className="absolute inset-y-0 right-0 w-[62%] sm:w-[56%] md:w-[52%] pointer-events-none select-none overflow-hidden"
          >
            <img
              src={welcomeBannerImg}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setBannerImgFailed(true)}
              className="w-full h-full object-cover object-[76%_24%] dark:opacity-80 [mask-image:linear-gradient(to_right,transparent_0%,black_26%,black_100%)] [-webkit-mask-image:linear-gradient(to_right,transparent_0%,black_26%,black_100%)]"
            />
          </div>
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-y-0 right-0 w-[45%] bg-[#CFE2F3] dark:bg-[#1A2D4D] opacity-60 pointer-events-none"
          />
        )}

        {/* Dark mode readability scrim on left text side */}
        <div
          aria-hidden="true"
          className="hidden dark:block absolute inset-y-0 left-0 w-[64%] bg-gradient-to-r from-[#14233C] via-[#14233C]/90 to-transparent pointer-events-none"
        />

        <div className="relative z-10 p-4 sm:p-6 md:p-7 max-w-[66%] sm:max-w-[58%] space-y-3 sm:space-y-4">
          <h2 className="text-[19px] sm:text-[24px] md:text-[26px] font-bold text-[#0F2849] dark:text-[#F8FAFC] leading-[1.28] text-balance">
            {isBn
              ? '“সঠিক প্রস্তুতিই সফলতার চাবিকাঠি”'
              : '“Right preparation is the key to success”'}
          </h2>
          <div>
            <button
              type="button"
              onClick={() => setActiveModule('planner')}
              className="min-h-[38px] px-4 py-2 rounded-full bg-[#0F2849] hover:bg-[#173966] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-xs active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
            >
              <span>{isBn ? 'এগিয়ে চলুন' : 'Continue'}</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.2} />
            </button>
          </div>
        </div>
      </section>

      {/* 4. Four Equal Overview Cards */}
      <section className="grid grid-cols-2 min-[375px]:grid-cols-4 gap-2 sm:gap-3.5">
        {/* Card 1: Light Blue — চলমান চাকরির আবেদন */}
        <button
          type="button"
          onClick={() => setActiveModule('jobs')}
          className="min-h-[116px] sm:min-h-[128px] rounded-xl p-2.5 sm:p-4 bg-[#DCE8F6] dark:bg-[#172844] border border-black/[0.06] dark:border-[#273C63] flex flex-col items-center justify-between text-center hover:-translate-y-0.5 active:scale-[0.98] transition-transform cursor-pointer min-w-0"
        >
          <Briefcase
            className="h-6 w-6 sm:h-7 sm:w-7 text-[#5F82A8] dark:text-blue-400 shrink-0"
            strokeWidth={1.85}
          />
          <span className="text-[20px] sm:text-[24px] font-bold tabular-nums text-[#2A5380] dark:text-blue-200 leading-none">
            {jobsLoading || jobsError
              ? '—'
              : `${localizeDigits(pendingJobs.length, language)}${isBn ? 'টি' : ''}`}
          </span>
          <span className="text-[11px] sm:text-[12.5px] font-medium text-[#1E3A5F] dark:text-[#CBD5E1] leading-[1.25]">
            {isBn ? 'চলমান চাকরির আবেদন' : 'Active Applications'}
          </span>
        </button>

        {/* Card 2: Light Green/Sage — আসন্ন পরীক্ষা */}
        <button
          type="button"
          onClick={() => setActiveModule('calendar')}
          className="min-h-[116px] sm:min-h-[128px] rounded-xl p-2.5 sm:p-4 bg-[#DCEEEB] dark:bg-[#132C2B] border border-black/[0.06] dark:border-[#1E4240] flex flex-col items-center justify-between text-center hover:-translate-y-0.5 active:scale-[0.98] transition-transform cursor-pointer min-w-0"
        >
          <GraduationCap
            className="h-6 w-6 sm:h-7 sm:w-7 text-[#4E7A7C] dark:text-teal-300 shrink-0"
            strokeWidth={1.85}
          />
          <span className="text-[20px] sm:text-[24px] font-bold tabular-nums text-[#2F6366] dark:text-teal-200 leading-none">
            {`${localizeDigits(totalUpcomingExams, language)}${isBn ? 'টি' : ''}`}
          </span>
          <span className="text-[11px] sm:text-[12.5px] font-medium text-[#1E4345] dark:text-[#CBD5E1] leading-[1.25]">
            {isBn ? 'আসন্ন পরীক্ষা' : 'Upcoming Exams'}
          </span>
        </button>

        {/* Card 3: Light Purple — আজকের পড়ার লক্ষ্য */}
        <button
          type="button"
          onClick={() => setActiveModule('planner')}
          className="min-h-[116px] sm:min-h-[128px] rounded-xl p-2.5 sm:p-4 bg-[#ECE2F5] dark:bg-[#251C3D] border border-black/[0.06] dark:border-[#392B5D] flex flex-col items-center justify-between text-center hover:-translate-y-0.5 active:scale-[0.98] transition-transform cursor-pointer min-w-0"
        >
          <BookOpen
            className="h-6 w-6 sm:h-7 sm:w-7 text-[#8C5B9E] dark:text-purple-300 shrink-0"
            strokeWidth={1.85}
          />
          <span className="text-[20px] sm:text-[24px] font-bold tabular-nums text-[#6E3E82] dark:text-purple-200 leading-none">
            {studyLoading || studyError
              ? '—'
              : `${localizeDigits(allTodayTasks.length, language)}${isBn ? 'টি' : ''}`}
          </span>
          <span className="text-[11px] sm:text-[12.5px] font-medium text-[#4A2959] dark:text-[#CBD5E1] leading-[1.25]">
            {isBn ? 'আজকের পড়ার লক্ষ্য' : "Today's Study Goal"}
          </span>
        </button>

        {/* Card 4: Light Mint — পড়ার অগ্রগতি (Circular Progress Ring) */}
        <button
          type="button"
          onClick={() => setActiveModule('planner')}
          className="min-h-[116px] sm:min-h-[128px] rounded-xl p-2.5 sm:p-4 bg-[#DAF1E6] dark:bg-[#122D23] border border-black/[0.06] dark:border-[#1E4738] flex flex-col items-center justify-between text-center hover:-translate-y-0.5 active:scale-[0.98] transition-transform cursor-pointer min-w-0"
        >
          <div className="relative h-14 w-14 sm:h-16 sm:w-16 flex items-center justify-center shrink-0">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
              <circle
                cx="28"
                cy="28"
                r={ringRadius}
                fill="none"
                strokeWidth="4.5"
                className="stroke-[#C3DED1] dark:stroke-[#1E4738]"
              />
              <circle
                cx="28"
                cy="28"
                r={ringRadius}
                fill="none"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={studyLoading || studyError ? ringCircumference : ringOffset}
                className="stroke-[#4BA585] dark:stroke-emerald-400 transition-all duration-300"
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-[13px] sm:text-[14px] font-bold tabular-nums text-[#2A6F57] dark:text-emerald-200">
              {studyLoading || studyError
                ? '—'
                : `${localizeDigits(studyProgressPercent, language)}%`}
            </span>
          </div>
          <span className="text-[11px] sm:text-[12.5px] font-medium text-[#1F5441] dark:text-[#CBD5E1] leading-[1.25]">
            {isBn ? 'পড়ার অগ্রগতি' : 'Study Progress'}
          </span>
        </button>
      </section>

      {/* Main Content Layout: Mobile vertical stack in exact Reference order; Desktop 2-column responsive balance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* Left/Top Column on Desktop: গুরুত্বপূর্ণ সময়সীমা + সাম্প্রতিক কার্যক্রম */}
        <div className="lg:col-span-7 space-y-4 sm:space-y-5 min-w-0">
          {/* 5. গুরুত্বপূর্ণ সময়সীমা */}
          <section className="bg-white dark:bg-[#121B2E] rounded-xl border border-[#E2E8F0] dark:border-[#24324D] surface-shadow overflow-hidden">
            <div className="px-4 py-3 border-b border-[#EDF1F7] dark:border-[#24324D] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Megaphone
                  className="h-[18px] w-[18px] text-[#0F2849] dark:text-[#60A5FA] shrink-0"
                  strokeWidth={2}
                />
                <h2 className="text-[15.5px] font-bold text-[#0F2849] dark:text-[#F8FAFC] leading-snug truncate">
                  {isBn ? 'গুরুত্বপূর্ণ সময়সীমা' : 'Important Deadlines'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('jobs')}
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#334155] dark:text-[#93C5FD] hover:text-[#0F2849] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{isBn ? 'সব দেখুন' : 'View All'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {jobsLoading ? (
              <div className="px-4 py-7 flex items-center justify-center gap-2 text-sm text-[#475569] dark:text-[#CBD5E1]">
                <Loader2 className="h-4 w-4 animate-spin text-[#0F2849] dark:text-[#60A5FA]" />
                <span>{isBn ? 'সময়সীমা লোড হচ্ছে…' : 'Loading deadlines…'}</span>
              </div>
            ) : jobsError ? (
              <div className="p-4">
                <StateNotice
                  tone="error"
                  message={jobsError}
                  retryLabel={isBn ? 'আবার চেষ্টা' : 'Retry'}
                  onRetry={() => void refreshJobs()}
                />
              </div>
            ) : importantDeadlines.length === 0 ? (
              <div className="px-4 py-7 text-center space-y-2">
                <p className="text-[13.5px] text-[#64748B] dark:text-[#94A3B8]">
                  {isBn
                    ? 'এই মুহূর্তে কোনো আসন্ন চাকরি বা পরীক্ষার সময়সীমা নেই।'
                    : 'No upcoming job or exam deadlines right now.'}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveModule('jobs')}
                  className="text-[12.5px] font-semibold text-[#0F2849] dark:text-[#60A5FA] hover:underline cursor-pointer"
                >
                  {isBn ? '+ নতুন আবেদন বা সময়সীমা যুক্ত করুন' : '+ Add application or deadline'}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#EDF1F7] dark:divide-[#24324D]">
                {importantDeadlines.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveModule(item.targetModule)}
                    className="w-full text-left px-4 py-3.5 flex items-center justify-between gap-2.5 sm:gap-3 hover:bg-[#F8FAFC] dark:hover:bg-[#19243A] transition-colors cursor-pointer min-w-0"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 ${
                          item.kind === 'job'
                            ? 'bg-[#EEF6F2] text-[#2B6B4F] border border-[#CDE3D8] dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                            : 'bg-[#EEF2F8] text-[#0F2849] border border-[#D7E0EE] dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30'
                        }`}
                      >
                        {item.kind === 'job' ? (
                          <Landmark className="h-[18px] w-[18px]" strokeWidth={1.9} />
                        ) : (
                          <GraduationCap className="h-[19px] w-[19px]" strokeWidth={1.9} />
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-bold text-[#0F2849] dark:text-[#F8FAFC] leading-snug truncate">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[#475569] dark:text-[#94A3B8] truncate">
                          {item.kind === 'job'
                            ? isBn
                              ? `শেষ তারিখ: ${formatReadableDateBD(item.dateIso, language, true)}`
                              : `Deadline: ${formatReadableDateBD(item.dateIso, language)}`
                            : isBn
                              ? `তারিখ: ${formatReadableDateBD(item.dateIso, language, true)}`
                              : `Date: ${formatReadableDateBD(item.dateIso, language)}`}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 sm:px-3 py-1.5 text-[11.5px] sm:text-[12px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${getCountdownBadgeStyle(
                        item.daysLeft,
                      )}`}
                    >
                      <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                      <span>
                        {formatDeadlineCountdown(item.dateIso, language, referenceToday)}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 8. সাম্প্রতিক কার্যক্রম (Desktop positions neatly under Deadlines; Mobile flows after Quick Access? Wait: let's match Mobile EXACT visual order!) */}
          <div className="hidden lg:block">
            <RecentActivityCard
              isBn={isBn}
              language={language}
              items={recentActivities}
              onNavigate={setActiveModule}
            />
          </div>
        </div>

        {/* Right Column on Desktop / Next Cards on Mobile: আজকের পড়াশোনা + দ্রুত প্রবেশ */}
        <div className="lg:col-span-5 space-y-4 sm:space-y-5 min-w-0">
          {/* 6. আজকের পড়াশোনা */}
          <section className="bg-white dark:bg-[#121B2E] rounded-xl border border-[#E2E8F0] dark:border-[#24324D] surface-shadow overflow-hidden">
            <div className="px-4 py-3 border-b border-[#EDF1F7] dark:border-[#24324D] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BookOpen
                  className="h-[18px] w-[18px] text-[#0F2849] dark:text-[#60A5FA] shrink-0"
                  strokeWidth={2}
                />
                <h2 className="text-[15.5px] font-bold text-[#0F2849] dark:text-[#F8FAFC] leading-snug truncate">
                  {isBn ? 'আজকের পড়াশোনা' : "Today's Study"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('planner')}
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#334155] dark:text-[#93C5FD] hover:text-[#0F2849] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{isBn ? 'রুটিন দেখুন' : 'View Routine'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {studyLoading ? (
              <div className="px-4 py-6 flex items-center justify-center gap-2 text-sm text-[#475569] dark:text-[#CBD5E1]">
                <Loader2 className="h-4 w-4 animate-spin text-[#4CA58B]" />
                <span>{isBn ? 'পড়ার রুটিন লোড হচ্ছে…' : 'Loading study routine…'}</span>
              </div>
            ) : studyError ? (
              <div className="p-4">
                <StateNotice
                  tone="error"
                  message={studyError}
                  retryLabel={isBn ? 'আবার চেষ্টা' : 'Retry'}
                  onRetry={() => void refreshStudy()}
                />
              </div>
            ) : (
              <div
                onClick={() => setActiveModule('planner')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveModule('planner');
                  }
                }}
                className="px-4 py-3.5 space-y-3 hover:bg-[#FAFBFD] dark:hover:bg-[#172236] transition-colors cursor-pointer"
              >
                {focusStudyTask ? (
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13.5px] text-[#334155] dark:text-[#CBD5E1]">
                    <span>
                      <span className="font-semibold text-[#0F2849] dark:text-[#F8FAFC]">
                        {isBn ? 'বিষয়:' : 'Subject:'}
                      </span>{' '}
                      {focusStudyTask.subject}
                    </span>
                    <span className="text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">
                      |
                    </span>
                    <span className="min-w-0 truncate">
                      <span className="font-semibold text-[#0F2849] dark:text-[#F8FAFC]">
                        {isBn ? 'টপিক:' : 'Topic:'}
                      </span>{' '}
                      {focusStudyTask.topic || focusStudyTask.title}
                    </span>
                  </div>
                ) : (
                  <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                    {isBn
                      ? 'আজকের জন্য কোনো পড়ার টাস্ক যুক্ত নেই — রুটিন যুক্ত করতে ক্লিক করুন।'
                      : 'No study task scheduled today — click to plan your routine.'}
                  </p>
                )}

                <div className="flex items-center gap-3">
                  <div className="flex-1 h-2.5 rounded-full bg-[#E5EAEF] dark:bg-[#1E2B45] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#52A890] dark:bg-emerald-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, studyProgressPercent))}%` }}
                    />
                  </div>
                  <span className="text-[12.5px] font-bold tabular-nums text-[#2F7D63] dark:text-emerald-400 whitespace-nowrap shrink-0">
                    {localizeDigits(studyProgressPercent, language)}%{' '}
                    {isBn ? 'সম্পন্ন' : 'Done'}
                  </span>
                </div>
              </div>
            )}
          </section>

          {/* 7. দ্রুত প্রবেশ (3 columns × 2 rows = 6 Shortcut Cards) */}
          <section className="bg-white dark:bg-[#121B2E] rounded-xl border border-[#E2E8F0] dark:border-[#24324D] surface-shadow overflow-hidden">
            <div className="px-4 py-3 border-b border-[#EDF1F7] dark:border-[#24324D] flex items-center gap-2">
              <Zap
                className="h-[18px] w-[18px] text-[#0F2849] dark:text-[#60A5FA] shrink-0"
                strokeWidth={2}
              />
              <h2 className="text-[15.5px] font-bold text-[#0F2849] dark:text-[#F8FAFC] leading-snug">
                {isBn ? 'দ্রুত প্রবেশ' : 'Quick Access'}
              </h2>
            </div>

            <div className="p-3 sm:p-3.5 grid grid-cols-2 min-[375px]:grid-cols-3 gap-2 sm:gap-2.5">
              {quickShortcuts.map((shortcut) => {
                const Icon = shortcut.Icon;
                return (
                  <button
                    key={shortcut.id}
                    type="button"
                    onClick={() => setActiveModule(shortcut.id)}
                    className={`min-h-[76px] sm:min-h-[84px] rounded-xl p-2 sm:p-2.5 border border-black/[0.05] dark:border-white/[0.08] flex flex-col items-center justify-center gap-1.5 text-center hover:-translate-y-0.5 active:scale-[0.98] transition-transform cursor-pointer min-w-0 ${shortcut.bgClass}`}
                  >
                    <Icon
                      className={`h-[20px] w-[20px] shrink-0 ${shortcut.iconClass}`}
                      strokeWidth={1.9}
                    />
                    <span className="text-[11px] sm:text-[12px] font-semibold text-[#0F2849] dark:text-[#F8FAFC] leading-[1.25] break-words">
                      {isBn ? shortcut.labelBn : shortcut.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 8. সাম্প্রতিক কার্যক্রম (Mobile placement right below Quick Access) */}
          <div className="lg:hidden">
            <RecentActivityCard
              isBn={isBn}
              language={language}
              items={recentActivities}
              onNavigate={setActiveModule}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function RecentActivityCard({
  isBn,
  language,
  items,
  onNavigate,
}: {
  isBn: boolean;
  language: 'bn' | 'en';
  items: RecentActivityItem[];
  onNavigate: (module: ModuleId) => void;
}) {
  return (
    <section className="bg-white dark:bg-[#121B2E] rounded-xl border border-[#E2E8F0] dark:border-[#24324D] surface-shadow overflow-hidden">
      <div className="px-4 py-3 border-b border-[#EDF1F7] dark:border-[#24324D] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Clock
            className="h-[18px] w-[18px] text-[#0F2849] dark:text-[#60A5FA] shrink-0"
            strokeWidth={2}
          />
          <h2 className="text-[15.5px] font-bold text-[#0F2849] dark:text-[#F8FAFC] leading-snug truncate">
            {isBn ? 'সাম্প্রতিক কার্যক্রম' : 'Recent Activity'}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('notes')}
          className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#334155] dark:text-[#93C5FD] hover:text-[#0F2849] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{isBn ? 'সব দেখুন' : 'View All'}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {items.length === 0 ? (
        <div className="px-4 py-6 text-center space-y-1.5">
          <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
            {isBn
              ? 'এখনো কোনো সাম্প্রতিক নোট, ফাইল বা পরীক্ষার কার্যক্রম নেই।'
              : 'No recent notes, files, or exam activity yet.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('notes')}
            className="text-[12.5px] font-semibold text-[#0F2849] dark:text-[#60A5FA] hover:underline cursor-pointer"
          >
            {isBn ? 'নোট বা ফাইল যুক্ত করুন' : 'Add a note or file'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 divide-y min-[360px]:divide-y-0 min-[360px]:divide-x divide-[#EDF1F7] dark:divide-[#24324D]">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.targetModule)}
              className="w-full text-left px-3.5 sm:px-4 py-3.5 flex items-center gap-2.5 hover:bg-[#F8FAFC] dark:hover:bg-[#19243A] transition-colors cursor-pointer min-w-0"
            >
              {item.kind === 'pdf' ? (
                <span className="h-8 w-7 rounded-md bg-[#E05347] text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                  PDF
                </span>
              ) : item.kind === 'image' ? (
                <span className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <ImageIcon className="h-[18px] w-[18px]" strokeWidth={1.9} />
                </span>
              ) : item.kind === 'vault' ? (
                <span className="h-8 w-8 rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <FolderLock className="h-[18px] w-[18px]" strokeWidth={1.9} />
                </span>
              ) : item.kind === 'exam' ? (
                <span className="h-8 w-8 rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300 flex items-center justify-center shrink-0">
                  <GraduationCap className="h-[18px] w-[18px]" strokeWidth={1.9} />
                </span>
              ) : (
                <span className="h-8 w-8 rounded-lg bg-[#F1E8F9] text-[#845EC2] dark:bg-purple-500/15 dark:text-purple-300 flex items-center justify-center shrink-0">
                  <FileText className="h-[18px] w-[18px]" strokeWidth={1.9} />
                </span>
              )}

              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] sm:text-[13px] font-bold text-[#0F2849] dark:text-[#F8FAFC] leading-snug truncate">
                  {item.title}
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                  {formatRelativeTimeBD(item.timestamp, language)}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
