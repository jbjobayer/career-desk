import { Briefcase, Clock, FileText, Target } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useJobs } from '../../context/JobsContext';
import { useStudy } from '../../context/StudyContext';
import { useNotes } from '../../context/NotesContext';
import type { JobStage } from '../../types/career';
import { formatDateBD, localizeDigits } from '../../utils/formatters';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { ProgressBar } from '../ui/ProgressBar';
import { SampleNotice } from '../ui/SampleNotice';

const FUNNEL_STAGES: JobStage[] = [
  'not_applied',
  'in_progress',
  'applied',
  'waiting_exam',
  'exam_attended',
  'selected',
  'rejected',
];

function getLast7Days(): { iso: string; dayIndex: number }[] {
  const days: { iso: string; dayIndex: number }[] = [];
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(base);
    d.setDate(base.getDate() - offset);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`;
    // Map JS getDay() (0=Sun..6=Sat) to weekDays starting Sat (0=Sat,1=Sun..6=Fri)
    const dayIndex = (d.getDay() + 1) % 7;
    days.push({ iso, dayIndex });
  }
  return days;
}

export function ProgressReportModule() {
  const { t, language, data } = useApp();
  const { jobs } = useJobs();
  const { tasks: studyTasks } = useStudy();
  const { notes: supabaseNotes } = useNotes();

  const last7Days = getLast7Days();
  const weeklySeries = last7Days.map(({ iso, dayIndex }) => {
    const minutes = studyTasks
      .filter((task) => task.dueDate === iso && task.status === 'completed')
      .reduce((sum, task) => sum + task.durationMinutes, 0);
    return {
      iso,
      label: t.progress.weekDays[dayIndex] ?? '',
      hours: Number((minutes / 60).toFixed(1)),
    };
  });

  const totalWeeklyHours = weeklySeries.reduce((sum, d) => sum + d.hours, 0).toFixed(1);
  const maxStudyBar = Math.max(...weeklySeries.map((d) => d.hours), 1);

  const avgAccuracy =
    data.typingSessions.length > 0
      ? Math.round(
          data.typingSessions.reduce((sum, s) => sum + s.accuracy, 0) /
            data.typingSessions.length,
        )
      : 0;

  const typingHistory = [...data.typingSessions].slice(0, 8).reverse();
  const maxWpm = Math.max(...typingHistory.map((s) => s.wpm), 45);

  const maxStageCount = Math.max(
    ...FUNNEL_STAGES.map((stage) => jobs.filter((j) => j.stage === stage).length),
    1,
  );

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="progress"
        title={t.modules.progress.title}
        subtitle={t.modules.progress.subtitle}
      />

      {/* 4 colorful summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card
          hoverable
          className="bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/40 dark:from-emerald-500/12 dark:via-[#131C2E] dark:to-teal-500/5 border-emerald-200/80 dark:border-emerald-500/25"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                {t.progress.summaryTotalStudy}
              </p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                {localizeDigits(totalWeeklyHours, language)}
                <span className="text-xs sm:text-sm font-medium text-[#475569] dark:text-[#94A3B8] ml-1 font-sans">
                  {t.common.hoursShort}
                </span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm flex items-center justify-center shrink-0">
              <Clock className="h-[18px] w-[18px]" />
            </div>
          </div>
        </Card>
        <Card
          hoverable
          className="bg-gradient-to-br from-teal-50/90 via-white to-emerald-50/40 dark:from-teal-500/12 dark:via-[#131C2E] dark:to-emerald-500/5 border-teal-200/80 dark:border-teal-500/25"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                {t.progress.summaryAvgAccuracy}
              </p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-300">
                {localizeDigits(avgAccuracy, language)}%
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-sm flex items-center justify-center shrink-0">
              <Target className="h-[18px] w-[18px]" />
            </div>
          </div>
        </Card>
        <Card
          hoverable
          className="bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/40 dark:from-blue-500/12 dark:via-[#131C2E] dark:to-indigo-500/5 border-blue-200/80 dark:border-blue-500/25"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                {t.progress.summaryApplications}
              </p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-blue-700 dark:text-blue-300">
                {localizeDigits(jobs.length, language)}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm flex items-center justify-center shrink-0">
              <Briefcase className="h-[18px] w-[18px]" />
            </div>
          </div>
        </Card>
        <Card
          hoverable
          className="bg-gradient-to-br from-orange-50/90 via-white to-amber-50/40 dark:from-orange-500/12 dark:via-[#131C2E] dark:to-amber-500/5 border-orange-200/80 dark:border-orange-500/25"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                {t.progress.summaryNotes}
              </p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-orange-700 dark:text-orange-300">
                {localizeDigits(supabaseNotes.length, language)}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm flex items-center justify-center shrink-0">
              <FileText className="h-[18px] w-[18px]" />
            </div>
          </div>
        </Card>
      </div>

      {/* Charts grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] py-0.5 truncate">
              {t.progress.weeklyStudyTitle}
            </h2>
            <span className="text-xs font-semibold font-mono tabular-nums text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
              {localizeDigits(totalWeeklyHours, language)}
              {t.common.hoursShort}
            </span>
          </div>

          <div className="h-52 flex items-end justify-between gap-1.5 sm:gap-3 pt-4">
            {weeklySeries.map((entry) => {
              const heightPct = Math.round((entry.hours / maxStudyBar) * 100);
              return (
                <div key={entry.iso} className="flex-1 min-w-0 flex flex-col items-center gap-2 h-full">
                  <span className="text-xs font-semibold font-mono tabular-nums text-[#334155] dark:text-[#CBD5E1]">
                    {localizeDigits(entry.hours, language)}
                  </span>
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      className="w-full max-w-[40px] rounded-t-lg bg-gradient-to-t from-blue-600 to-indigo-500 dark:from-blue-500 dark:to-indigo-400 transition-all duration-300 shadow-xs"
                      style={{ height: `${entry.hours > 0 ? Math.max(heightPct, 10) : 4}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] leading-[1.4]">
                    {entry.label}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="space-y-4 min-w-0">
          <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
            {t.progress.applicationFunnelTitle}
          </h2>

          <div className="space-y-3.5 pt-1">
            {FUNNEL_STAGES.map((stage) => {
              const count = jobs.filter((j) => j.stage === stage).length;
              const barColor =
                stage === 'selected'
                  ? 'bg-gradient-to-r from-emerald-500 to-green-500'
                  : stage === 'exam_attended'
                  ? 'bg-gradient-to-r from-orange-500 to-amber-500'
                  : stage === 'waiting_exam'
                  ? 'bg-gradient-to-r from-purple-500 to-violet-500'
                  : stage === 'in_progress'
                  ? 'bg-gradient-to-r from-sky-500 to-blue-500'
                  : stage === 'rejected'
                  ? 'bg-gradient-to-r from-rose-500 to-red-500'
                  : stage === 'not_applied'
                  ? 'bg-slate-400 dark:bg-slate-500'
                  : 'bg-gradient-to-r from-blue-600 to-indigo-500';

              return (
                <div key={stage} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[13px] gap-2">
                    <span className="text-[#334155] dark:text-[#CBD5E1] font-semibold leading-[1.45] py-0.5 truncate">
                      {t.stages[stage]}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#0F172A] dark:text-[#F8FAFC] shrink-0">
                      {localizeDigits(count, language)}
                    </span>
                  </div>
                  <ProgressBar value={count} max={maxStageCount} barClassName={barColor} />
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Typing WPM history */}
      <Card className="space-y-4 min-w-0">
        <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
          {t.progress.typingTrendTitle}
        </h2>

        {typingHistory.length === 0 ? (
          <p className="text-[14px] text-[#334155] dark:text-[#CBD5E1] py-4">
            {t.common.noResults}
          </p>
        ) : (
          <div className="w-full overflow-x-auto">
            <div className="h-44 flex items-end gap-3 pt-4 min-w-[280px]">
              {typingHistory.map((session) => {
                const heightPct = Math.round((session.wpm / maxWpm) * 100);
                return (
                  <div
                    key={session.id}
                    className="flex-1 min-w-[54px] flex flex-col items-center gap-2 h-full"
                  >
                    <span className="text-xs font-mono tabular-nums font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      {localizeDigits(session.wpm, language)}
                    </span>
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        className="w-full max-w-[44px] rounded-t-lg bg-gradient-to-t from-teal-600 to-emerald-400 dark:from-teal-500 dark:to-emerald-400 transition-all duration-300 shadow-xs"
                        style={{ height: `${Math.max(heightPct, 10)}%` }}
                      />
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                      {formatDateBD(session.date, language).slice(0, 5)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      <SampleNotice
        hasSampleItems={data.typingSessions.some((s) => s.origin === 'sample')}
      />
    </div>
  );
}
