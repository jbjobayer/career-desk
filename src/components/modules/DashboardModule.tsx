import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  Briefcase,
  CalendarClock,
  CalendarDays,
  Check,
  Clock,
  FileText,
  FolderLock,
  GraduationCap,
  Keyboard,
  Loader2,
  NotebookPen,
  Plus,
  Square,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useJobs } from '../../context/JobsContext';
import { useStudy } from '../../context/StudyContext';
import { useExamBank } from '../../context/ExamBankContext';
import { useNotes } from '../../context/NotesContext';
import { useVault } from '../../context/VaultContext';
import {
  fetchToolsUserState,
  type ExamCountdownRecord,
} from '../../services/toolsPreferencesService';
import { Badge } from '../ui/Badge';
import { BRAND_TAGLINE, BrandLogo } from '../ui/BrandLogo';
import { Card } from '../ui/Card';
import { ProgressBar } from '../ui/ProgressBar';
import { StateNotice } from '../ui/StateNotice';
import type { JobStage, StudyTask } from '../../types/career';
import { NAV_ITEMS, type ModuleId } from '../../types/navigation';
import { MODULE_THEMES } from '../../utils/moduleTheme';
import {
  formatDateBD,
  formatDeadlineCountdown,
  formatReadableDateBD,
  formatTimeBD,
  getDaysRemaining,
  getTodayIsoDate,
  localizeDigits,
} from '../../utils/formatters';

function getStageBadgeClass(stage: JobStage): string {
  switch (stage) {
    case 'selected':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
    case 'exam_attended':
      return 'bg-orange-50 text-orange-800 border-orange-200/80 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30';
    case 'waiting_exam':
      return 'bg-violet-50 text-violet-800 border-violet-200/80 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30';
    case 'applied':
      return 'bg-blue-50 text-blue-800 border-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30';
    case 'in_progress':
      return 'bg-sky-50 text-sky-800 border-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30';
    case 'rejected':
      return 'bg-rose-50 text-rose-800 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30';
  }
}

function getDeadlineBadgeTone(daysLeft: number | null): 'rose' | 'orange' | 'emerald' | 'slate' {
  if (daysLeft === null) return 'slate';
  if (daysLeft <= 3) return 'rose';
  if (daysLeft <= 10) return 'orange';
  return 'emerald';
}

export function DashboardModule() {
  const { t, language, data, setActiveModule } = useApp();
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
    weeklyTargetMinutes,
    isLoading: studyLoading,
    error: studyError,
    refreshStudy,
    changeTaskStatus,
  } = useStudy();
  const {
    attempts: examAttempts,
    stats: examStats,
    isLoading: examsLoading,
    error: examsError,
    refreshExamBank,
  } = useExamBank();
  const { notes: supabaseNotes } = useNotes();
  const { items: vaultItems, folders: vaultFolders, topics: vaultTopics } = useVault();
  const [examCountdowns, setExamCountdowns] = useState<ExamCountdownRecord[]>([]);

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

  const pendingJobs = jobs.filter(
    (j) => j.stage !== 'rejected' && j.stage !== 'selected',
  );

  const allUpcomingDeadlines = [...pendingJobs]
    .filter((j) => {
      const days = getDaysRemaining(j.deadline, referenceToday);
      return days !== null && days >= 0;
    })
    .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''));

  const upcomingDeadlines = allUpcomingDeadlines.slice(0, 5);

  const todayRoutine = studyTasks
    .filter((task) => task.dueDate === referenceToday)
    .slice(0, 5);
  const allTodayTasks = studyTasks.filter((task) => task.dueDate === referenceToday);
  const completedRoutineCount = allTodayTasks.filter((task) => task.status === 'completed').length;
  const todayCompletedMinutes = allTodayTasks
    .filter((task) => task.status === 'completed')
    .reduce((sum, task) => sum + task.durationMinutes, 0);

  const sevenDaysAgo = new Date(`${referenceToday}T00:00:00`);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  const sevenDaysAgoIso = `${sevenDaysAgo.getFullYear()}-${String(
    sevenDaysAgo.getMonth() + 1,
  ).padStart(2, '0')}-${String(sevenDaysAgo.getDate()).padStart(2, '0')}`;
  const weeklyCompletedMinutes = studyTasks
    .filter(
      (task) =>
        task.status === 'completed' &&
        task.dueDate >= sevenDaysAgoIso &&
        task.dueDate <= referenceToday,
    )
    .reduce((sum, task) => sum + task.durationMinutes, 0);

  const upcomingExams = [...data.reminders]
    .filter((r) => !r.completed && (r.type === 'exam' || r.type === 'interview'))
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .slice(0, 4);

  const activeCountdowns = useMemo(() => {
    const nowMs = Date.now();
    return [...examCountdowns]
      .filter((c) => {
        const ms = new Date(c.targetIso).getTime();
        return Number.isFinite(ms) && ms >= nowMs - 86_400_000;
      })
      .sort((a, b) => a.targetIso.localeCompare(b.targetIso))
      .slice(0, 3);
  }, [examCountdowns]);

  const bnSessions = data.typingSessions.filter((s) => s.language === 'bn');
  const enSessions = data.typingSessions.filter((s) => s.language === 'en');
  const bestBnWpm = bnSessions.length > 0 ? Math.max(...bnSessions.map((s) => s.wpm)) : 0;
  const bestEnWpm = enSessions.length > 0 ? Math.max(...enSessions.map((s) => s.wpm)) : 0;
  const bestWpm =
    data.typingSessions.length > 0
      ? Math.max(...data.typingSessions.map((s) => s.wpm))
      : 0;
  const avgAccuracy =
    data.typingSessions.length > 0
      ? Math.round(
          data.typingSessions.reduce((sum, s) => sum + s.accuracy, 0) /
            data.typingSessions.length,
        )
      : 0;

  const recentNotes = [...supabaseNotes]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 3);
  const vaultFolderMap = new Map(vaultFolders.map((f) => [f.id, f.name]));
  const vaultTopicMap = new Map(vaultTopics.map((tp) => [tp.id, tp.name]));
  const recentDocs = [...vaultItems]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 3);

  const toggleTask = (task: StudyTask) => {
    void changeTaskStatus(task.id, task.status === 'completed' ? 'pending' : 'completed');
  };

  const quickModules: ModuleId[] = [
    'jobs',
    'planner',
    'exams',
    'tools',
    'notes',
    'vault',
    'knowledge',
    'typing',
    'assistant',
    'progress',
    'calendar',
  ];

  const firstName = displayName.trim().split(' ')[0] || displayName;

  const routinePercent =
    allTodayTasks.length > 0
      ? Math.round((completedRoutineCount / allTodayTasks.length) * 100)
      : dailyTargetMinutes > 0
        ? Math.min(100, Math.round((todayCompletedMinutes / dailyTargetMinutes) * 100))
        : 0;

  const totalExamAlerts = upcomingExams.length + activeCountdowns.length;

  return (
    <div className="space-y-5 min-w-0">
      {/* Clean Solid Royal Blue Welcome Banner */}
      <section className="rounded-2xl bg-[#2563EB] dark:bg-[#1E3A8A] text-white p-5 sm:p-6 border border-[#1D4ED8]/40 dark:border-[#3B82F6]/30 surface-shadow">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-2.5 text-[12.5px] font-medium text-blue-100">
              <BrandLogo size="sm" className="bg-white/15 dark:bg-white/15 border border-white/25" />
              <span>{formatReadableDateBD(referenceToday, language, true)}</span>
            </div>
            <h1 className="text-[22px] sm:text-[27px] font-bold tracking-tight leading-[1.35] text-balance">
              {t.dashboard.welcome}, {firstName}
            </h1>
            <p className="text-[13.5px] sm:text-[14.5px] text-blue-50/90 max-w-2xl leading-[1.6]">
              {BRAND_TAGLINE[language]}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveModule('jobs')}
              className="min-h-[40px] px-4 rounded-xl inline-flex items-center gap-2 bg-white text-[#1D4ED8] text-[13.5px] font-bold shadow-xs hover:bg-blue-50 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} />
              <span>{t.dashboard.addFirstJob}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('planner')}
              className="min-h-[40px] px-4 rounded-xl inline-flex items-center gap-2 bg-[#1D4ED8] dark:bg-[#1E40AF] hover:bg-[#1E40AF] text-white border border-white/25 text-[13.5px] font-semibold transition-all cursor-pointer whitespace-nowrap"
            >
              <BookOpenCheck className="h-4 w-4" />
              <span>{t.modules.planner.label}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Top 4 Clean Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setActiveModule('planner')}
          className="text-left rounded-2xl p-4 sm:p-5 border border-[#DCE4F0] dark:border-[#24324B] bg-white dark:bg-[#121B2E] surface-shadow hover:border-emerald-300 dark:hover:border-emerald-500/40 transition-all duration-150 flex flex-col justify-between gap-3 cursor-pointer min-w-0"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <p className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1] leading-[1.45]">
              {language === 'bn' ? 'আজকের পড়ার অগ্রগতি' : "Today's Study"}
            </p>
            <span className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <BookOpenCheck className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
          </div>
          <div className="space-y-1.5">
            <p className="text-2xl sm:text-[30px] font-bold tracking-tight tabular-nums font-mono text-emerald-700 dark:text-emerald-300 leading-none">
              {studyLoading || studyError ? '—' : `${localizeDigits(routinePercent, language)}%`}
            </p>
            <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] truncate tabular-nums">
              {localizeDigits(todayCompletedMinutes, language)} /{' '}
              {localizeDigits(dailyTargetMinutes, language)}
              {t.common.minutesShort}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('jobs')}
          className="text-left rounded-2xl p-4 sm:p-5 border border-[#DCE4F0] dark:border-[#24324B] bg-white dark:bg-[#121B2E] surface-shadow hover:border-orange-300 dark:hover:border-orange-500/40 transition-all duration-150 flex flex-col justify-between gap-3 cursor-pointer min-w-0"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <p className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1] leading-[1.45]">
              {t.dashboard.metrics.upcomingDeadlines}
            </p>
            <span className="h-9 w-9 rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400 flex items-center justify-center shrink-0">
              <CalendarClock className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
          </div>
          <div className="space-y-1.5">
            <p className="text-2xl sm:text-[30px] font-bold tracking-tight tabular-nums font-mono text-orange-600 dark:text-orange-300 leading-none">
              {jobsLoading || jobsError ? '—' : localizeDigits(allUpcomingDeadlines.length, language)}
            </p>
            <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
              {t.dashboard.metrics.pendingApplications}:{' '}
              {jobsLoading || jobsError ? '—' : localizeDigits(pendingJobs.length, language)}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('calendar')}
          className="text-left rounded-2xl p-4 sm:p-5 border border-[#DCE4F0] dark:border-[#24324B] bg-white dark:bg-[#121B2E] surface-shadow hover:border-violet-300 dark:hover:border-violet-500/40 transition-all duration-150 flex flex-col justify-between gap-3 cursor-pointer min-w-0"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <p className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1] leading-[1.45]">
              {t.dashboard.metrics.upcomingExams}
            </p>
            <span className="h-9 w-9 rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400 flex items-center justify-center shrink-0">
              <CalendarDays className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
          </div>
          <div className="space-y-1.5">
            <p className="text-2xl sm:text-[30px] font-bold tracking-tight tabular-nums font-mono text-violet-700 dark:text-violet-300 leading-none">
              {localizeDigits(totalExamAlerts, language)}
            </p>
            <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
              {language === 'bn'
                ? `${localizeDigits(activeCountdowns.length, language)}টি কাউন্টডাউন`
                : `${activeCountdowns.length} countdowns`}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('exams')}
          className="text-left rounded-2xl p-4 sm:p-5 border border-[#DCE4F0] dark:border-[#24324B] bg-white dark:bg-[#121B2E] surface-shadow hover:border-blue-300 dark:hover:border-blue-500/40 transition-all duration-150 flex flex-col justify-between gap-3 cursor-pointer min-w-0"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <p className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1] leading-[1.45]">
              {language === 'bn' ? 'প্রশ্নব্যাংক ও স্কোর' : 'Question Bank'}
            </p>
            <span className="h-9 w-9 rounded-xl bg-blue-50 text-[#2563EB] dark:bg-blue-500/15 dark:text-blue-400 flex items-center justify-center shrink-0">
              <GraduationCap className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
          </div>
          <div className="space-y-1.5">
            <p className="text-2xl sm:text-[30px] font-bold tracking-tight tabular-nums font-mono text-[#2563EB] dark:text-blue-300 leading-none">
              {examsLoading || examsError ? '—' : localizeDigits(examStats.totalQuestions, language)}
            </p>
            <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
              {language === 'bn' ? 'সেরা স্কোর' : 'Best'}:{' '}
              {examsLoading || examsError
                ? '—'
                : `${localizeDigits(examStats.bestScorePercent.toFixed(0), language)}%`}
            </p>
          </div>
        </button>
      </div>

      {/* Priority Grid: Today's Study Routine & Upcoming Deadlines / Pending Applications / Exams */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left column: Deadlines + Pending Jobs */}
        <div className="lg:col-span-7 space-y-5 min-w-0">
          {/* 1. Upcoming application deadlines */}
          <Card padded={false} className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-[#DCE4F0] dark:border-[#24324B]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-9 w-9 rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400 flex items-center justify-center shrink-0">
                  <CalendarClock className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] truncate">
                  {t.dashboard.upcomingDeadlinesTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('jobs')}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t.common.viewAll}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {jobsLoading ? (
              <div className="px-5 py-8 flex items-center justify-center gap-2.5 text-sm text-[#475569] dark:text-[#CBD5E1]">
                <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
                <span>{t.jobs.loadingJobs}</span>
              </div>
            ) : jobsError ? (
              <div className="p-4">
                <StateNotice
                  tone="error"
                  message={jobsError}
                  retryLabel={t.jobs.retry}
                  onRetry={() => void refreshJobs()}
                />
              </div>
            ) : upcomingDeadlines.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-[#475569] dark:text-[#94A3B8]">
                {t.dashboard.noDeadlines}
              </div>
            ) : (
              <div className="divide-y divide-[#E4EAF3] dark:divide-[#24324B]">
                {upcomingDeadlines.map((job) => {
                  const daysLeft = getDaysRemaining(job.deadline, referenceToday);
                  return (
                    <button
                      key={job.id}
                      type="button"
                      onClick={() => setActiveModule('jobs')}
                      className="w-full text-left px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[#F6F8FC] dark:hover:bg-[#19243A] transition-colors duration-150 cursor-pointer min-w-0"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-[14.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5] break-words">
                          {job.role}
                        </div>
                        <div className="text-[12.5px] text-[#475569] dark:text-[#CBD5E1] leading-[1.5] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                            {t.jobCategories[job.jobCategory]}
                          </span>
                          <span className="text-[#94A3B8]" aria-hidden="true">·</span>
                          <span>{job.company}</span>
                        </div>
                      </div>
                      <div className="sm:text-right shrink-0 flex sm:flex-col items-center sm:items-end justify-between gap-1.5">
                        <Badge tone={getDeadlineBadgeTone(daysLeft)}>
                          {formatDeadlineCountdown(job.deadline, language, referenceToday)}
                        </Badge>
                        <span className="text-[12px] font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                          {formatDateBD(job.deadline, language)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          {/* 2. Pending job applications */}
          <Card padded={false} className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-[#DCE4F0] dark:border-[#24324B]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-9 w-9 rounded-xl bg-blue-50 text-[#2563EB] dark:bg-blue-500/15 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Briefcase className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] truncate">
                  {t.dashboard.pendingApplicationsTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('jobs')}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t.common.viewAll}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {jobsLoading ? (
              <div className="px-5 py-8 flex items-center justify-center gap-2.5 text-sm text-[#475569] dark:text-[#CBD5E1]">
                <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
                <span>{t.jobs.loadingJobs}</span>
              </div>
            ) : jobsError ? (
              <div className="p-4">
                <StateNotice
                  tone="error"
                  message={jobsError}
                  retryLabel={t.jobs.retry}
                  onRetry={() => void refreshJobs()}
                />
              </div>
            ) : pendingJobs.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-[#475569] dark:text-[#94A3B8]">
                {t.dashboard.noPendingJobs}
              </div>
            ) : (
              <div className="divide-y divide-[#E4EAF3] dark:divide-[#24324B]">
                {pendingJobs.slice(0, 5).map((job) => (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => setActiveModule('jobs')}
                    className="w-full text-left px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 hover:bg-[#F6F8FC] dark:hover:bg-[#19243A] transition-colors duration-150 cursor-pointer min-w-0"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-[14.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5] break-words">
                        {job.role}
                      </div>
                      <div className="text-[12.5px] text-[#475569] dark:text-[#CBD5E1] leading-[1.5] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-medium">{t.jobCategories[job.jobCategory]}</span>
                        {job.grade && (
                          <>
                            <span className="text-[#94A3B8]" aria-hidden="true">·</span>
                            <span>{job.grade}</span>
                          </>
                        )}
                        {job.location && (
                          <>
                            <span className="text-[#94A3B8]" aria-hidden="true">·</span>
                            <span className="text-[#64748B] dark:text-[#94A3B8]">{job.location}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center self-start sm:self-center px-2.5 py-0.5 rounded-lg border text-xs font-semibold leading-[1.4] whitespace-nowrap shrink-0 ${getStageBadgeClass(
                        job.stage,
                      )}`}
                    >
                      {t.stages[job.stage]}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right column: Today's Study Routine + Upcoming Exams & Countdowns */}
        <div className="lg:col-span-5 space-y-5 min-w-0">
          {/* 3. Today's study routine */}
          <Card padded={false} className="overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#DCE4F0] dark:border-[#24324B] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <BookOpenCheck className="h-[18px] w-[18px]" strokeWidth={2} />
                  </span>
                  <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] truncate">
                    {t.dashboard.todayRoutineTitle}
                  </h2>
                </div>
                <span className="text-[13px] font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                  {studyLoading || studyError ? '—' : `${localizeDigits(routinePercent, language)}%`}
                </span>
              </div>
              <ProgressBar
                value={studyLoading || studyError ? 0 : routinePercent}
                barClassName="bg-[#059669] dark:bg-emerald-500"
              />
              {!studyLoading && !studyError && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums">
                  <span>
                    {t.planner.todayProgressLabel}:{' '}
                    <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      {localizeDigits(todayCompletedMinutes, language)} /{' '}
                      {localizeDigits(dailyTargetMinutes, language)}
                      {t.common.minutesShort}
                    </span>{' '}
                    · {language === 'bn' ? 'সাপ্তাহিক' : 'Weekly'}{' '}
                    <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      {localizeDigits((weeklyCompletedMinutes / 60).toFixed(1), language)}/
                      {localizeDigits((weeklyTargetMinutes / 60).toFixed(1), language)}
                      {t.common.hoursShort}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveModule('planner')}
                    className="font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                  >
                    {t.common.viewAll}
                  </button>
                </div>
              )}
            </div>

            {studyLoading ? (
              <div className="px-5 py-8 flex items-center justify-center gap-2.5 text-sm text-[#475569] dark:text-[#CBD5E1]">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600 dark:text-emerald-400" />
                <span>{t.planner.loadingTasks}</span>
              </div>
            ) : studyError ? (
              <div className="p-4">
                <StateNotice
                  tone="error"
                  message={studyError}
                  retryLabel={t.planner.retry}
                  onRetry={() => void refreshStudy()}
                />
              </div>
            ) : todayRoutine.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-[#475569] dark:text-[#94A3B8]">
                {t.dashboard.noTasksToday}
              </div>
            ) : (
              <div className="divide-y divide-[#E4EAF3] dark:divide-[#24324B]">
                {todayRoutine.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => toggleTask(task)}
                    className="w-full text-left px-4 sm:px-5 py-3.5 flex items-start gap-3 hover:bg-[#F6F8FC] dark:hover:bg-[#19243A] transition-colors duration-150 cursor-pointer min-w-0"
                  >
                    <span className="mt-1 shrink-0 text-[#64748B] dark:text-[#94A3B8]">
                      {task.status === 'completed' ? (
                        <span className="h-[18px] w-[18px] rounded-md bg-[#059669] dark:bg-emerald-500 text-white flex items-center justify-center">
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        </span>
                      ) : (
                        <Square className="h-[18px] w-[18px]" strokeWidth={1.8} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p
                        className={`text-[14px] font-semibold leading-[1.5] break-words ${
                          task.status === 'completed'
                            ? 'line-through text-[#64748B] dark:text-[#64748B]'
                            : 'text-[#0F172A] dark:text-[#F8FAFC]'
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="text-[12px] text-[#475569] dark:text-[#94A3B8] leading-[1.5] tabular-nums">
                        {task.subject}
                        {task.startTime
                          ? ` · ${formatTimeBD(task.startTime, language)}${
                              task.endTime ? `–${formatTimeBD(task.endTime, language)}` : ''
                            }`
                          : ''}{' '}
                        · {localizeDigits(task.durationMinutes, language)}
                        {t.common.minutesShort} · {t.planner.statuses[task.status]}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Card>

          {/* 4. Upcoming exams & live exam countdowns */}
          <Card padded={false} className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-[#DCE4F0] dark:border-[#24324B]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-9 w-9 rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400 flex items-center justify-center shrink-0">
                  <CalendarDays className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] truncate">
                  {language === 'bn' ? 'আসন্ন পরীক্ষা ও কাউন্টডাউন' : t.dashboard.upcomingExamsTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule(activeCountdowns.length > 0 && upcomingExams.length === 0 ? 'tools' : 'calendar')}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t.common.viewAll}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {activeCountdowns.length > 0 && (
              <div className="px-4 sm:px-5 py-3 bg-[#F8FAFC] dark:bg-[#0D1424] border-b border-[#DCE4F0] dark:border-[#24324B] space-y-2">
                {activeCountdowns.map((c) => {
                  const targetDateStr = c.targetIso.slice(0, 10);
                  const days = getDaysRemaining(targetDateStr, referenceToday);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setActiveModule('tools')}
                      className="w-full text-left flex items-center justify-between gap-2.5 py-1.5 hover:opacity-90 cursor-pointer"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <Clock className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
                        <span className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                          {c.title}
                        </span>
                      </div>
                      <Badge tone={getDeadlineBadgeTone(days)}>
                        {days !== null
                          ? days <= 0
                            ? language === 'bn'
                              ? 'আজ'
                              : 'Today'
                            : language === 'bn'
                              ? `${localizeDigits(days, language)} দিন বাকি`
                              : `${days}d left`
                          : formatDateBD(targetDateStr, language)}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            )}

            {upcomingExams.length === 0 ? (
              activeCountdowns.length === 0 ? (
                <div className="px-5 py-8 text-center text-sm text-[#475569] dark:text-[#94A3B8]">
                  {t.dashboard.noExams}
                </div>
              ) : null
            ) : (
              <div className="divide-y divide-[#E4EAF3] dark:divide-[#24324B]">
                {upcomingExams.map((rem) => (
                  <button
                    key={rem.id}
                    type="button"
                    onClick={() => setActiveModule('calendar')}
                    className="w-full text-left px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 hover:bg-[#F6F8FC] dark:hover:bg-[#19243A] transition-colors duration-150 cursor-pointer min-w-0"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5] break-words">
                        {rem.title}
                      </p>
                      <p className="text-[12px] font-medium text-violet-700 dark:text-violet-300 leading-[1.45]">
                        {t.reminderTypes[rem.type]}
                      </p>
                    </div>
                    <div className="sm:text-right shrink-0 font-mono tabular-nums text-[12px] text-[#334155] dark:text-[#CBD5E1] flex sm:flex-col gap-2 sm:gap-0.5 whitespace-nowrap">
                      <span className="font-semibold">{formatReadableDateBD(rem.date, language)}</span>
                      <span className="text-[#64748B] dark:text-[#94A3B8] font-sans">
                        {formatTimeBD(rem.time, language)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Typing Progress | Recent Notes & Documents */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* 5. Typing progress */}
        <Card className="lg:col-span-5 flex flex-col justify-between gap-4 min-w-0">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-9 w-9 rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <Keyboard className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] truncate">
                  {t.dashboard.typingProgressTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('typing')}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t.dashboard.practiceTypingCta}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-[#1E293B] dark:text-[#E2E8F0] font-semibold">
                    {t.dashboard.bestBanglaWpm}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-teal-700 dark:text-teal-300">
                    {localizeDigits(bestBnWpm, language)} / {localizeDigits(25, language)} WPM
                  </span>
                </div>
                <ProgressBar
                  value={bestBnWpm}
                  max={25}
                  barClassName="bg-teal-600 dark:bg-teal-400"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-[#1E293B] dark:text-[#E2E8F0] font-semibold">
                    {t.dashboard.bestEnglishWpm}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300">
                    {localizeDigits(bestEnWpm, language)} / {localizeDigits(30, language)} WPM
                  </span>
                </div>
                <ProgressBar
                  value={bestEnWpm}
                  max={30}
                  barClassName="bg-[#059669] dark:bg-emerald-400"
                />
              </div>
            </div>
          </div>

          <div className="pt-3.5 border-t border-[#DCE4F0] dark:border-[#24324B] flex items-center justify-between text-[13px] text-[#334155] dark:text-[#CBD5E1]">
            <span>
              {t.dashboard.avgAccuracy}:{' '}
              <span className="font-mono tabular-nums font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {localizeDigits(avgAccuracy, language)}%
              </span>
            </span>
            <span>
              {language === 'bn' ? 'সর্বোচ্চ' : 'Peak'}:{' '}
              <span className="font-mono tabular-nums font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {localizeDigits(bestWpm, language)} WPM
              </span>
            </span>
            <span>
              {t.dashboard.sessionsLabel}:{' '}
              <span className="font-mono tabular-nums font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {localizeDigits(data.typingSessions.length, language)}
              </span>
            </span>
          </div>
        </Card>

        {/* 6. Recent notes and documents */}
        <Card className="lg:col-span-7 space-y-4 min-w-0">
          <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
            {t.dashboard.recentNotesDocsTitle}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6">
            {/* Recent Notes */}
            <div className="space-y-2 min-w-0">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#DCE4F0] dark:border-[#24324B]">
                <div className="flex items-center gap-2">
                  <NotebookPen className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <span className="text-[13px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    {t.dashboard.recentNotesSub}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModule('notes')}
                  className="text-[13px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline whitespace-nowrap cursor-pointer"
                >
                  {t.common.viewAll}
                </button>
              </div>
              {recentNotes.length === 0 ? (
                <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8] py-2">
                  {t.dashboard.noNotesDocs}
                </p>
              ) : (
                <div className="divide-y divide-[#E4EAF3] dark:divide-[#24324B]">
                  {recentNotes.map((note) => (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => setActiveModule('notes')}
                      className="w-full text-left py-3 hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-colors cursor-pointer min-w-0"
                    >
                      <p className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5] truncate">
                        {note.title}
                      </p>
                      <p className="mt-0.5 text-[12px] text-[#64748B] dark:text-[#94A3B8] leading-[1.45]">
                        {note.category} · {formatDateBD(note.updatedAt.slice(0, 10), language)}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Documents */}
            <div className="space-y-2 min-w-0">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#DCE4F0] dark:border-[#24324B]">
                <div className="flex items-center gap-2">
                  <FolderLock className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <span className="text-[13px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    {t.dashboard.recentDocsSub}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModule('vault')}
                  className="text-[13px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline whitespace-nowrap cursor-pointer"
                >
                  {t.common.viewAll}
                </button>
              </div>
              {recentDocs.length === 0 ? (
                <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8] py-2">
                  {t.dashboard.noNotesDocs}
                </p>
              ) : (
                <div className="divide-y divide-[#E4EAF3] dark:divide-[#24324B]">
                  {recentDocs.map((doc) => {
                    const folderLabel = doc.folderId ? vaultFolderMap.get(doc.folderId) : '';
                    const topicLabel = doc.topicId ? vaultTopicMap.get(doc.topicId) : '';
                    const categoryLabel = [
                      folderLabel || doc.category || (language === 'bn' ? 'সাধারণ' : 'General'),
                      topicLabel,
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => setActiveModule('vault')}
                        className="w-full text-left py-3 flex items-start gap-2.5 hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-colors cursor-pointer min-w-0"
                      >
                        <FileText className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-1" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5] truncate">
                            {doc.title || (language === 'bn' ? 'শিরোনামহীন তথ্য' : 'Untitled Info')}
                          </p>
                          <p className="mt-0.5 text-[12px] text-[#64748B] dark:text-[#94A3B8] leading-[1.45]">
                            {categoryLabel} · {formatDateBD(doc.updatedAt.slice(0, 10), language)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Exam & Question Bank Live Summary */}
      <Card className="space-y-4 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-9 w-9 rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400 flex items-center justify-center shrink-0">
              <GraduationCap className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
            <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] truncate">
              {language === 'bn' ? 'প্রশ্নব্যাংক ও পরীক্ষার সারাংশ' : 'Exam & Question Bank Overview'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('exams')}
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{t.common.viewAll}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {examsLoading ? (
          <div className="py-6 flex items-center justify-center gap-2.5 text-sm text-[#475569] dark:text-[#CBD5E1]">
            <Loader2 className="h-4 w-4 animate-spin text-violet-600 dark:text-violet-400" />
            <span>{language === 'bn' ? 'পরীক্ষার তথ্য লোড হচ্ছে…' : 'Loading exam overview…'}</span>
          </div>
        ) : examsError ? (
          <StateNotice
            tone="error"
            message={examsError}
            retryLabel={language === 'bn' ? 'আবার চেষ্টা' : 'Retry'}
            onRetry={() => void refreshExamBank()}
          />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-[#DCE4F0] dark:border-[#24324B] bg-[#F8FAFC] dark:bg-[#0D1424] p-3.5">
                <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                  {language === 'bn' ? 'মোট MCQ প্রশ্ন' : 'Total MCQs'}
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC] mt-1">
                  {localizeDigits(examStats.totalQuestions, language)}
                </p>
              </div>
              <div className="rounded-xl border border-[#DCE4F0] dark:border-[#24324B] bg-[#F8FAFC] dark:bg-[#0D1424] p-3.5">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                  <Award className="h-3.5 w-3.5" />
                  <span>{language === 'bn' ? 'সেরা স্কোর' : 'Best Score'}</span>
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC] mt-1">
                  {localizeDigits(examStats.bestScorePercent.toFixed(1), language)}%
                </p>
              </div>
              <div className="rounded-xl border border-[#DCE4F0] dark:border-[#24324B] bg-[#F8FAFC] dark:bg-[#0D1424] p-3.5">
                <p className="text-xs font-semibold text-[#2563EB] dark:text-blue-300">
                  {language === 'bn' ? 'সর্বশেষ পরীক্ষা' : 'Latest Exam'}
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC] mt-1">
                  {examStats.latestAttempt
                    ? `${localizeDigits(examStats.latestAttempt.percentage.toFixed(0), language)}%`
                    : '—'}
                </p>
                {examStats.latestAttempt && (
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                    {examStats.latestAttempt.title}
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-[#DCE4F0] dark:border-[#24324B] bg-[#F8FAFC] dark:bg-[#0D1424] p-3.5">
                <p className="text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]">
                  {language === 'bn' ? 'মোট সম্পন্ন পরীক্ষা' : 'Exams Taken'}
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC] mt-1">
                  {localizeDigits(examStats.totalAttempts, language)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-1">
              <div className="space-y-2 min-w-0">
                <p className="text-[13px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  {language === 'bn' ? 'বিষয়ভিত্তিক প্রশ্ন সংখ্যা' : 'Questions by Subject'}
                </p>
                {examStats.subjectCounts.length === 0 ? (
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {language === 'bn' ? 'কোনো বিষয় যুক্ত নেই।' : 'No subjects yet.'}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {examStats.subjectCounts.slice(0, 8).map((sc) => (
                      <div
                        key={sc.subjectId}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[#E4EAF3] dark:border-[#24324B] bg-[#F8FAFC] dark:bg-[#0D1424] text-[13px]"
                      >
                        <span className="truncate font-medium text-[#1E293B] dark:text-[#E2E8F0]">
                          {sc.subjectName}
                        </span>
                        <span className="font-mono font-bold text-violet-700 dark:text-violet-300 shrink-0">
                          {localizeDigits(sc.count, language)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 min-w-0">
                <p className="text-[13px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  {language === 'bn' ? 'সাম্প্রতিক পরীক্ষার ফলাফল' : 'Recent Exam Results'}
                </p>
                {examAttempts.length === 0 ? (
                  <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
                    {language === 'bn'
                      ? 'এখনো কোনো পরীক্ষা দেননি। পরীক্ষা দিন ট্যাব থেকে শুরু করুন।'
                      : 'No exams taken yet. Start one in Exam Bank.'}
                  </p>
                ) : (
                  <div className="divide-y divide-[#E4EAF3] dark:divide-[#24324B] rounded-xl border border-[#E4EAF3] dark:border-[#24324B] overflow-hidden">
                    {examAttempts.slice(0, 4).map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => setActiveModule('exams')}
                        className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white dark:bg-[#0D1424] hover:bg-[#F6F8FC] dark:hover:bg-[#19243A] transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                            {att.title}
                          </p>
                          <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                            {att.subjectName} · {formatDateBD(att.submittedAt.slice(0, 10), language)}
                          </p>
                        </div>
                        <span
                          className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                            att.percentage >= 80
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : att.percentage >= 50
                                ? 'text-[#2563EB] dark:text-blue-300'
                                : 'text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {localizeDigits(att.percentage.toFixed(0), language)}%
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Clean Quick Module Shortcuts */}
      <div className="space-y-3.5 pt-1">
        <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
          {t.dashboard.quickModules}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
          {quickModules.map((modId) => {
            const config = NAV_ITEMS.find((n) => n.id === modId);
            if (!config) return null;
            const Icon = config.icon;
            const modTheme = MODULE_THEMES[modId];
            return (
              <button
                key={modId}
                type="button"
                onClick={() => setActiveModule(modId)}
                className={`group flex flex-col items-start gap-2.5 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#121B2E] border border-[#DCE4F0] dark:border-[#24324B] surface-shadow hover:-translate-y-0.5 ${modTheme.hoverBorder} text-left transition-all duration-150 cursor-pointer min-w-0`}
              >
                <span
                  className={`h-10 w-10 rounded-xl ${modTheme.iconBg} flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105`}
                >
                  <Icon className="h-[19px] w-[19px]" strokeWidth={2} />
                </span>
                <span className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] w-full break-words">
                  {t.modules[modId].label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
