import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpenCheck,
  Briefcase,
  CalendarClock,
  CalendarDays,
  Check,
  FileText,
  FolderLock,
  GraduationCap,
  Keyboard,
  Loader2,
  NotebookPen,
  Plus,
  RefreshCw,
  Square,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useJobs } from '../../context/JobsContext';
import { useStudy } from '../../context/StudyContext';
import { useExamBank } from '../../context/ExamBankContext';
import { useNotes } from '../../context/NotesContext';
import { useVault } from '../../context/VaultContext';
import { Card } from '../ui/Card';
import { ProgressBar } from '../ui/ProgressBar';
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
      return 'bg-purple-50 text-purple-800 border-purple-200/80 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30';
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

function getDeadlineBadgeClass(daysLeft: number | null): string {
  if (daysLeft === null) {
    return 'bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300';
  }
  if (daysLeft <= 3) {
    return 'bg-rose-50 text-rose-700 border border-rose-200/90 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/35';
  }
  if (daysLeft <= 10) {
    return 'bg-orange-50 text-orange-700 border border-orange-200/90 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/35';
  }
  return 'bg-emerald-50 text-emerald-700 border border-emerald-200/90 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/35';
}

export function DashboardModule() {
  const { t, language, data, setActiveModule } = useApp();
  const { displayName } = useAuth();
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
  const referenceToday = getTodayIsoDate();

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
    'typing',
    'exams',
    'tools',
    'notes',
    'vault',
    'knowledge',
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

  return (
    <div className="space-y-5 min-w-0">
      {/* Tasteful Royal Blue welcome banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1D4ED8] via-[#2563EB] to-[#4F46E5] dark:from-[#1E3A8A] dark:via-[#1D4ED8] dark:to-[#4338CA] text-white p-5 sm:p-6 lg:p-7 surface-shadow">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -left-8 -bottom-16 h-40 w-40 rounded-full bg-emerald-400/15" />

        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <p className="text-[13px] font-medium text-blue-100 leading-[1.5]">
              {formatReadableDateBD(referenceToday, language, true)}
            </p>
            <h1 className="text-[24px] sm:text-[30px] font-bold tracking-tight leading-[1.4] text-balance">
              {t.dashboard.welcome}, {firstName}
            </h1>
            <p className="text-[14px] sm:text-[15px] text-blue-50/95 max-w-xl leading-[1.65]">
              {t.dashboard.overviewHint}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveModule('jobs')}
              className="min-h-[42px] px-4 rounded-xl inline-flex items-center gap-2 bg-white text-[#1D4ED8] text-[14px] font-bold shadow-sm hover:bg-blue-50 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} />
              <span>{t.dashboard.addFirstJob}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('planner')}
              className="min-h-[42px] px-4 rounded-xl inline-flex items-center gap-2 bg-white/18 hover:bg-white/28 text-white border border-white/25 text-[14px] font-semibold transition-all cursor-pointer whitespace-nowrap"
            >
              <BookOpenCheck className="h-4 w-4" />
              <span>{t.modules.planner.label}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Top 4 colorful statistics cards with subtle tinted backgrounds & crisp hierarchy */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setActiveModule('jobs')}
          className="text-left rounded-2xl p-4 sm:p-5 border border-blue-200/80 dark:border-blue-500/25 bg-gradient-to-br from-blue-50/95 via-white to-white dark:from-blue-500/15 dark:via-[#131C2E] dark:to-[#131C2E] surface-shadow surface-shadow-hover hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-3.5 cursor-pointer min-w-0"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <p className="text-[13px] sm:text-sm font-semibold text-[#1E293B] dark:text-[#E2E8F0] leading-[1.45]">
              {t.dashboard.metrics.pendingApplications}
            </p>
            <span className="h-10 w-10 sm:h-11 sm:w-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25 flex items-center justify-center shrink-0">
              <Briefcase className="h-5 w-5" strokeWidth={2} />
            </span>
          </div>
          <p className="text-3xl sm:text-[34px] font-bold tracking-tight tabular-nums font-mono text-blue-700 dark:text-blue-300 leading-none">
            {jobsLoading || jobsError ? '—' : localizeDigits(pendingJobs.length, language)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('jobs')}
          className="text-left rounded-2xl p-4 sm:p-5 border border-orange-200/80 dark:border-orange-500/25 bg-gradient-to-br from-orange-50/95 via-white to-white dark:from-orange-500/15 dark:via-[#131C2E] dark:to-[#131C2E] surface-shadow surface-shadow-hover hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-3.5 cursor-pointer min-w-0"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <p className="text-[13px] sm:text-sm font-semibold text-[#1E293B] dark:text-[#E2E8F0] leading-[1.45]">
              {t.dashboard.metrics.upcomingDeadlines}
            </p>
            <span className="h-10 w-10 sm:h-11 sm:w-11 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm shadow-orange-500/25 flex items-center justify-center shrink-0">
              <CalendarClock className="h-5 w-5" strokeWidth={2} />
            </span>
          </div>
          <p className="text-3xl sm:text-[34px] font-bold tracking-tight tabular-nums font-mono text-orange-700 dark:text-orange-300 leading-none">
            {jobsLoading || jobsError ? '—' : localizeDigits(allUpcomingDeadlines.length, language)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('calendar')}
          className="text-left rounded-2xl p-4 sm:p-5 border border-purple-200/80 dark:border-purple-500/25 bg-gradient-to-br from-purple-50/95 via-white to-white dark:from-purple-500/15 dark:via-[#131C2E] dark:to-[#131C2E] surface-shadow surface-shadow-hover hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-3.5 cursor-pointer min-w-0"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <p className="text-[13px] sm:text-sm font-semibold text-[#1E293B] dark:text-[#E2E8F0] leading-[1.45]">
              {t.dashboard.metrics.upcomingExams}
            </p>
            <span className="h-10 w-10 sm:h-11 sm:w-11 rounded-2xl bg-gradient-to-br from-violet-600 to-purple-600 text-white shadow-sm shadow-purple-600/25 flex items-center justify-center shrink-0">
              <CalendarDays className="h-5 w-5" strokeWidth={2} />
            </span>
          </div>
          <p className="text-3xl sm:text-[34px] font-bold tracking-tight tabular-nums font-mono text-purple-700 dark:text-purple-300 leading-none">
            {localizeDigits(upcomingExams.length, language)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('typing')}
          className="text-left rounded-2xl p-4 sm:p-5 border border-emerald-200/80 dark:border-emerald-500/25 bg-gradient-to-br from-emerald-50/95 via-white to-white dark:from-emerald-500/15 dark:via-[#131C2E] dark:to-[#131C2E] surface-shadow surface-shadow-hover hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-3.5 cursor-pointer min-w-0"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <p className="text-[13px] sm:text-sm font-semibold text-[#1E293B] dark:text-[#E2E8F0] leading-[1.45]">
              {t.dashboard.metrics.bestTypingSpeed}
            </p>
            <span className="h-10 w-10 sm:h-11 sm:w-11 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm shadow-emerald-600/25 flex items-center justify-center shrink-0">
              <Keyboard className="h-5 w-5" strokeWidth={2} />
            </span>
          </div>
          <p className="text-3xl sm:text-[34px] font-bold tracking-tight tabular-nums font-mono text-emerald-700 dark:text-emerald-300 leading-none">
            {localizeDigits(bestWpm, language)}
            <span className="text-xs sm:text-sm font-semibold text-[#475569] dark:text-[#94A3B8] ml-1.5 font-sans">
              WPM
            </span>
          </p>
        </button>
      </div>

      {/* Priority Grid: Deadlines + Pending Applications | Today's Study Routine + Upcoming Exams */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left column */}
        <div className="lg:col-span-7 space-y-5 min-w-0">
          {/* 1. Upcoming application deadlines */}
          <Card padded={false} className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-[#DDE4F0] dark:border-[#273651]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-9 w-9 rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400 flex items-center justify-center shrink-0">
                  <CalendarClock className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5] py-0.5 truncate">
                  {t.dashboard.upcomingDeadlinesTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('jobs')}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-orange-700 dark:text-orange-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t.common.viewAll}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {jobsLoading ? (
              <div className="px-5 py-8 flex items-center justify-center gap-2.5 text-sm text-[#334155] dark:text-[#CBD5E1]">
                <Loader2 className="h-4 w-4 animate-spin text-orange-600 dark:text-orange-400" />
                <span>{t.jobs.loadingJobs}</span>
              </div>
            ) : jobsError ? (
              <div className="px-5 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13.5px] text-rose-800 dark:text-rose-200">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  <span className="break-words">{jobsError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshJobs()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-500/40 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0 self-start sm:self-center cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{t.jobs.retry}</span>
                </button>
              </div>
            ) : upcomingDeadlines.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-[#334155] dark:text-[#CBD5E1]">
                {t.dashboard.noDeadlines}
              </div>
            ) : (
              <div className="divide-y divide-[#E4E9F2] dark:divide-[#233047]">
                {upcomingDeadlines.map((job) => {
                  const daysLeft = getDaysRemaining(job.deadline, referenceToday);
                  return (
                    <button
                      key={job.id}
                      type="button"
                      onClick={() => setActiveModule('jobs')}
                      className="w-full text-left px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[#F5F8FE] dark:hover:bg-[#19243A] transition-colors duration-150 cursor-pointer min-w-0"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.55] break-words">
                          {job.role}
                        </div>
                        <div className="text-[13px] text-[#334155] dark:text-[#CBD5E1] leading-[1.5] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-semibold text-blue-700 dark:text-blue-300">
                            {t.jobCategories[job.jobCategory]}
                          </span>
                          <span className="text-[#94A3B8]" aria-hidden="true">·</span>
                          <span>{job.company}</span>
                        </div>
                      </div>
                      <div className="sm:text-right shrink-0 flex sm:flex-col items-center sm:items-end justify-between gap-1.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold leading-[1.35] whitespace-nowrap ${getDeadlineBadgeClass(
                            daysLeft,
                          )}`}
                        >
                          {formatDeadlineCountdown(job.deadline, language, referenceToday)}
                        </span>
                        <span className="text-[12.5px] font-mono tabular-nums text-[#475569] dark:text-[#94A3B8] whitespace-nowrap">
                          {formatDateBD(job.deadline, language)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          {/* 4. Pending job applications */}
          <Card padded={false} className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-[#DDE4F0] dark:border-[#273651]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Briefcase className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5] py-0.5 truncate">
                  {t.dashboard.pendingApplicationsTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('jobs')}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-indigo-700 dark:text-indigo-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t.common.viewAll}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {jobsLoading ? (
              <div className="px-5 py-8 flex items-center justify-center gap-2.5 text-sm text-[#334155] dark:text-[#CBD5E1]">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400" />
                <span>{t.jobs.loadingJobs}</span>
              </div>
            ) : jobsError ? (
              <div className="px-5 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13.5px] text-rose-800 dark:text-rose-200">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  <span className="break-words">{jobsError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshJobs()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-500/40 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0 self-start sm:self-center cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{t.jobs.retry}</span>
                </button>
              </div>
            ) : pendingJobs.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-[#334155] dark:text-[#CBD5E1]">
                {t.dashboard.noPendingJobs}
              </div>
            ) : (
              <div className="divide-y divide-[#E4E9F2] dark:divide-[#233047]">
                {pendingJobs.slice(0, 5).map((job) => (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => setActiveModule('jobs')}
                    className="w-full text-left px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 hover:bg-[#F5F8FE] dark:hover:bg-[#19243A] transition-colors duration-150 cursor-pointer min-w-0"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.55] break-words">
                        {job.role}
                      </div>
                      <div className="text-[13px] text-[#334155] dark:text-[#CBD5E1] leading-[1.5] flex flex-wrap items-center gap-x-2 gap-y-0.5">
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
                            <span className="text-[#475569] dark:text-[#94A3B8]">{job.location}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center self-start sm:self-center px-2.5 py-1 rounded-lg border text-xs font-semibold leading-[1.35] whitespace-nowrap shrink-0 ${getStageBadgeClass(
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

        {/* Right column */}
        <div className="lg:col-span-5 space-y-5 min-w-0">
          {/* 2. Today's study routine */}
          <Card padded={false} className="overflow-hidden">
            <div className="px-4 sm:px-5 py-4 border-b border-[#DDE4F0] dark:border-[#273651] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <BookOpenCheck className="h-[18px] w-[18px]" strokeWidth={2} />
                  </span>
                  <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5] py-0.5 truncate">
                    {t.dashboard.todayRoutineTitle}
                  </h2>
                </div>
                <span className="text-[13px] font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                  {studyLoading || studyError ? '—' : `${localizeDigits(routinePercent, language)}%`}
                </span>
              </div>
              <ProgressBar
                value={studyLoading || studyError ? 0 : routinePercent}
                barClassName="bg-gradient-to-r from-emerald-500 to-teal-500"
              />
              {!studyLoading && !studyError && (
                <div className="space-y-1 text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      {t.planner.todayProgressLabel}:{' '}
                      <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {localizeDigits(todayCompletedMinutes, language)} /{' '}
                        {localizeDigits(dailyTargetMinutes, language)}
                        {t.common.minutesShort}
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
                  <p>
                    {language === 'bn' ? 'সাপ্তাহিক অগ্রগতি' : 'Weekly progress'}:{' '}
                    <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      {localizeDigits((weeklyCompletedMinutes / 60).toFixed(1), language)} /{' '}
                      {localizeDigits((weeklyTargetMinutes / 60).toFixed(1), language)}{' '}
                      {t.common.hoursShort}
                    </span>
                  </p>
                </div>
              )}
            </div>

            {studyLoading ? (
              <div className="px-5 py-8 flex items-center justify-center gap-2.5 text-sm text-[#334155] dark:text-[#CBD5E1]">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600 dark:text-emerald-400" />
                <span>{t.planner.loadingTasks}</span>
              </div>
            ) : studyError ? (
              <div className="px-5 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13.5px] text-rose-800 dark:text-rose-200">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  <span className="break-words">{studyError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshStudy()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-500/40 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0 self-start sm:self-center cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{t.planner.retry}</span>
                </button>
              </div>
            ) : todayRoutine.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-[#334155] dark:text-[#CBD5E1]">
                {t.dashboard.noTasksToday}
              </div>
            ) : (
              <div className="divide-y divide-[#E4E9F2] dark:divide-[#233047]">
                {todayRoutine.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => toggleTask(task)}
                    className="w-full text-left px-4 sm:px-5 py-3.5 flex items-start gap-3 hover:bg-[#F5F8FE] dark:hover:bg-[#19243A] transition-colors duration-150 cursor-pointer min-w-0"
                  >
                    <span className="mt-1 shrink-0 text-[#64748B] dark:text-[#94A3B8]">
                      {task.status === 'completed' ? (
                        <span className="h-[18px] w-[18px] rounded-md bg-emerald-600 dark:bg-emerald-500 text-white flex items-center justify-center">
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        </span>
                      ) : (
                        <Square className="h-[18px] w-[18px]" strokeWidth={1.8} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p
                        className={`text-[14.5px] font-semibold leading-[1.55] break-words ${
                          task.status === 'completed'
                            ? 'line-through text-[#64748B] dark:text-[#64748B]'
                            : 'text-[#0F172A] dark:text-[#F8FAFC]'
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="text-[12.5px] text-[#475569] dark:text-[#94A3B8] leading-[1.5] tabular-nums">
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

          {/* 3. Upcoming exams */}
          <Card padded={false} className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-[#DDE4F0] dark:border-[#273651]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-9 w-9 rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-500/15 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <CalendarDays className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5] py-0.5 truncate">
                  {t.dashboard.upcomingExamsTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('calendar')}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-purple-700 dark:text-purple-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t.common.viewAll}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {upcomingExams.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-[#334155] dark:text-[#CBD5E1]">
                {t.dashboard.noExams}
              </div>
            ) : (
              <div className="divide-y divide-[#E4E9F2] dark:divide-[#233047]">
                {upcomingExams.map((rem) => (
                  <button
                    key={rem.id}
                    type="button"
                    onClick={() => setActiveModule('calendar')}
                    className="w-full text-left px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 hover:bg-[#F5F8FE] dark:hover:bg-[#19243A] transition-colors duration-150 cursor-pointer min-w-0"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[14.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.55] break-words">
                        {rem.title}
                      </p>
                      <p className="text-[12.5px] font-medium text-purple-700 dark:text-purple-300 leading-[1.5]">
                        {t.reminderTypes[rem.type]}
                        {rem.origin === 'sample' ? (
                          <span className="text-[#475569] dark:text-[#94A3B8] font-normal">
                            {' '}
                            · {t.common.sampleLabel}
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <div className="sm:text-right shrink-0 font-mono tabular-nums text-[12.5px] text-[#334155] dark:text-[#CBD5E1] flex sm:flex-col gap-2 sm:gap-0.5 whitespace-nowrap">
                      <span className="font-semibold">{formatReadableDateBD(rem.date, language)}</span>
                      <span className="text-[#475569] dark:text-[#94A3B8] font-sans">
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
                <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5] py-0.5 truncate">
                  {t.dashboard.typingProgressTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('typing')}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-teal-700 dark:text-teal-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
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
                  barClassName="bg-gradient-to-r from-teal-500 to-cyan-500"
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
                  barClassName="bg-gradient-to-r from-emerald-500 to-green-500"
                />
              </div>
            </div>
          </div>

          <div className="pt-3.5 border-t border-[#DDE4F0] dark:border-[#273651] flex items-center justify-between text-[13px] text-[#334155] dark:text-[#CBD5E1]">
            <span>
              {t.dashboard.avgAccuracy}:{' '}
              <span className="font-mono tabular-nums font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {localizeDigits(avgAccuracy, language)}%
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
              <div className="flex items-center justify-between pb-2.5 border-b border-[#DDE4F0] dark:border-[#273651]">
                <div className="flex items-center gap-2">
                  <NotebookPen className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <span className="text-[13px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    {t.dashboard.recentNotesSub}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModule('notes')}
                  className="text-[13px] font-semibold text-amber-700 dark:text-amber-300 hover:underline whitespace-nowrap cursor-pointer"
                >
                  {t.common.viewAll}
                </button>
              </div>
              {recentNotes.length === 0 ? (
                <p className="text-[13px] text-[#475569] dark:text-[#94A3B8] py-2">
                  {t.dashboard.noNotesDocs}
                </p>
              ) : (
                <div className="divide-y divide-[#E4E9F2] dark:divide-[#233047]">
                  {recentNotes.map((note) => (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => setActiveModule('notes')}
                      className="w-full text-left py-3 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer min-w-0"
                    >
                      <p className="text-[14.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.55] py-0.5 truncate">
                        {note.title}
                      </p>
                      <p className="mt-0.5 text-[12.5px] text-[#475569] dark:text-[#94A3B8] leading-[1.5]">
                        {note.category} · {formatDateBD(note.updatedAt.slice(0, 10), language)}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Documents */}
            <div className="space-y-2 min-w-0">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#DDE4F0] dark:border-[#273651]">
                <div className="flex items-center gap-2">
                  <FolderLock className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <span className="text-[13px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    {t.dashboard.recentDocsSub}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModule('vault')}
                  className="text-[13px] font-semibold text-sky-700 dark:text-sky-300 hover:underline whitespace-nowrap cursor-pointer"
                >
                  {t.common.viewAll}
                </button>
              </div>
              {recentDocs.length === 0 ? (
                <p className="text-[13px] text-[#475569] dark:text-[#94A3B8] py-2">
                  {t.dashboard.noNotesDocs}
                </p>
              ) : (
                <div className="divide-y divide-[#E4E9F2] dark:divide-[#233047]">
                  {recentDocs.map((doc) => {
                    const folderLabel = doc.folderId ? vaultFolderMap.get(doc.folderId) : '';
                    const topicLabel = doc.topicId ? vaultTopicMap.get(doc.topicId) : '';
                    const categoryLabel =
                      [folderLabel || doc.category || (language === 'bn' ? 'সাধারণ' : 'General'), topicLabel]
                        .filter(Boolean)
                        .join(' · ');
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => setActiveModule('vault')}
                        className="w-full text-left py-3 flex items-start gap-2.5 hover:text-sky-700 dark:hover:text-sky-300 transition-colors cursor-pointer min-w-0"
                      >
                        <FileText className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-1" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[14.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.55] py-0.5 truncate">
                            {doc.title || (language === 'bn' ? 'শিরোনামহীন তথ্য' : 'Untitled Info')}
                          </p>
                          <p className="mt-0.5 text-[12.5px] text-[#475569] dark:text-[#94A3B8] leading-[1.5]">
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
            <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5] py-0.5 truncate">
              {language === 'bn' ? 'প্রশ্নব্যাংক ও পরীক্ষার সারাংশ' : 'Exam & Question Bank Overview'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('exams')}
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-violet-700 dark:text-violet-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{t.common.viewAll}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {examsLoading ? (
          <div className="py-6 flex items-center justify-center gap-2.5 text-sm text-[#334155] dark:text-[#CBD5E1]">
            <Loader2 className="h-4 w-4 animate-spin text-violet-600 dark:text-violet-400" />
            <span>
              {language === 'bn' ? 'পরীক্ষার তথ্য লোড হচ্ছে…' : 'Loading exam overview…'}
            </span>
          </div>
        ) : examsError ? (
          <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13.5px] text-rose-800 dark:text-rose-200">
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span className="break-words">{examsError}</span>
            </div>
            <button
              type="button"
              onClick={() => void refreshExamBank()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-500/40 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0 self-start sm:self-center cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{language === 'bn' ? 'আবার চেষ্টা' : 'Retry'}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-violet-200/80 dark:border-violet-500/25 bg-violet-50/60 dark:bg-violet-500/10 p-3.5">
                <p className="text-xs font-semibold text-violet-800 dark:text-violet-300">
                  {language === 'bn' ? 'মোট MCQ প্রশ্ন' : 'Total MCQs'}
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums text-violet-900 dark:text-violet-100 mt-1">
                  {localizeDigits(examStats.totalQuestions, language)}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-500/10 p-3.5">
                <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                  <Award className="h-3.5 w-3.5" />
                  <span>{language === 'bn' ? 'সেরা স্কোর' : 'Best Score'}</span>
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums text-emerald-900 dark:text-emerald-100 mt-1">
                  {localizeDigits(examStats.bestScorePercent.toFixed(1), language)}%
                </p>
              </div>
              <div className="rounded-xl border border-blue-200/80 dark:border-blue-500/25 bg-blue-50/60 dark:bg-blue-500/10 p-3.5">
                <p className="text-xs font-semibold text-blue-800 dark:text-blue-300">
                  {language === 'bn' ? 'সর্বশেষ পরীক্ষা' : 'Latest Exam'}
                </p>
                <p className="text-sm font-bold text-blue-900 dark:text-blue-100 mt-1 truncate">
                  {examStats.latestAttempt
                    ? `${localizeDigits(examStats.latestAttempt.percentage.toFixed(0), language)}%`
                    : '—'}
                </p>
                {examStats.latestAttempt && (
                  <p className="text-[11px] text-blue-700/90 dark:text-blue-300/90 truncate">
                    {examStats.latestAttempt.title}
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-600/40 bg-slate-50 dark:bg-slate-800/40 p-3.5">
                <p className="text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]">
                  {language === 'bn' ? 'মোট সম্পন্ন পরীক্ষা' : 'Exams Taken'}
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC] mt-1">
                  {localizeDigits(examStats.totalAttempts, language)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-1">
              {/* Per-subject MCQ counts */}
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
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[#E4E9F2] dark:border-[#233047] bg-[#F8FAFC] dark:bg-[#0E1626] text-[13px]"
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

              {/* Recent exam attempts */}
              <div className="space-y-2 min-w-0">
                <p className="text-[13px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  {language === 'bn' ? 'সাম্প্রতিক পরীক্ষার ফলাফল' : 'Recent Exam Results'}
                </p>
                {examAttempts.length === 0 ? (
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {language === 'bn'
                      ? 'এখনো কোনো পরীক্ষা দেননি। পরীক্ষা দিন ট্যাব থেকে শুরু করুন।'
                      : 'No exams taken yet. Start one in Exam Bank.'}
                  </p>
                ) : (
                  <div className="divide-y divide-[#E4E9F2] dark:divide-[#233047] rounded-xl border border-[#E4E9F2] dark:border-[#233047] overflow-hidden">
                    {examAttempts.slice(0, 4).map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => setActiveModule('exams')}
                        className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white dark:bg-[#0E1626] hover:bg-[#F5F8FE] dark:hover:bg-[#19243A] transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                            {att.title}
                          </p>
                          <p className="text-[11.5px] text-[#475569] dark:text-[#94A3B8]">
                            {att.subjectName} · {formatDateBD(att.submittedAt.slice(0, 10), language)}
                          </p>
                        </div>
                        <span
                          className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                            att.percentage >= 80
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : att.percentage >= 50
                              ? 'text-blue-700 dark:text-blue-300'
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

      {/* Colorful coordinated Module Explorer Cards */}
      <div className="space-y-3.5 pt-1">
        <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
          {t.dashboard.quickModules}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-3.5">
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
                className={`group flex flex-col items-start gap-3 p-4 rounded-2xl bg-white dark:bg-[#131C2E] border border-[#DDE4F0] dark:border-[#273651] surface-shadow surface-shadow-hover hover:-translate-y-0.5 ${modTheme.hoverBorder} text-left transition-all duration-200 cursor-pointer min-w-0`}
              >
                <span
                  className={`h-11 w-11 rounded-2xl bg-gradient-to-br ${modTheme.iconGradient} text-white shadow-sm flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105`}
                >
                  <Icon className="h-5 w-5" strokeWidth={2} />
                </span>
                <span className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5] w-full break-words">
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
