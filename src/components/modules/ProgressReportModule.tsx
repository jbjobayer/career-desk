import { Briefcase, Clock, FileText, Target } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useJobs } from '../../context/JobsContext';
import { useStudy } from '../../context/StudyContext';
import { useNotes } from '../../context/NotesContext';
import type { JobStage } from '../../types/career';
import { formatDateBD, localizeDigits } from '../../utils/formatters';
import { Card } from '../ui/Card';
import { ProgressBar } from '../ui/ProgressBar';
import { SampleNotice } from '../ui/SampleNotice';
import { SectionHeader } from '../ui/SectionHeader';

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

      {/* 4 Clean Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                {t.progress.summaryTotalStudy}
              </p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#059669] dark:text-emerald-300">
                {localizeDigits(totalWeeklyHours, language)}
                <span className="text-xs sm:text-sm font-medium text-[#64748B] dark:text-[#94A3B8] ml-1 font-sans">
                  {t.common.hoursShort}
                </span>
              </p>
            </div>
            <div className="h-9 w-9 rounded-xl bg-emerald-50 text-[#059669] dark:bg-emerald-500/15 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Clock className="h-[18px] w-[18px]" />
            </div>
          </div>
        </Card>
        <Card>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                {t.progress.summaryAvgAccuracy}
              </p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-300">
                {localizeDigits(avgAccuracy, language)}%
              </p>
            </div>
            <div className="h-9 w-9 rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Target className="h-[18px] w-[18px]" />
            </div>
          </div>
        </Card>
        <Card>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                {t.progress.summaryApplications}
              </p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#2563EB] dark:text-blue-300">
                {localizeDigits(jobs.length, language)}
              </p>
            </div>
            <div className="h-9 w-9 rounded-xl bg-blue-50 text-[#2563EB] dark:bg-blue-500/15 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Briefcase className="h-[18px] w-[18px]" />
            </div>
          </div>
        </Card>
        <Card>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                {t.progress.summaryNotes}
              </p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-orange-600 dark:text-orange-300">
                {localizeDigits(supabaseNotes.length, language)}
              </p>
            </div>
            <div className="h-9 w-9 rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400 flex items-center justify-center shrink-0">
              <FileText className="h-[18px] w-[18px]" />
            </div>
          </div>
        </Card>
      </div>

      {/* Charts grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] truncate">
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
                      className="w-full max-w-[40px] rounded-t-lg bg-[#2563EB] dark:bg-blue-500 transition-all duration-300"
                      style={{ height: `${entry.hours > 0 ? Math.max(heightPct, 10) : 4}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-[#475569] dark:text-[#CBD5E1] leading-[1.4]">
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
                  ? 'bg-[#059669] dark:bg-emerald-500'
                  : stage === 'exam_attended'
                    ? 'bg-orange-500 dark:bg-orange-400'
                    : stage === 'waiting_exam'
                      ? 'bg-violet-600 dark:bg-violet-400'
                      : stage === 'in_progress'
                        ? 'bg-sky-500 dark:bg-sky-400'
                        : stage === 'rejected'
                          ? 'bg-rose-500 dark:bg-rose-400'
                          : stage === 'not_applied'
                            ? 'bg-slate-400 dark:bg-slate-500'
                            : 'bg-[#2563EB] dark:bg-blue-500';

              return (
                <div key={stage} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[13px] gap-2">
                    <span className="text-[#334155] dark:text-[#CBD5E1] font-semibold leading-[1.45] truncate">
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
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1] py-4">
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
                        className="w-full max-w-[44px] rounded-t-lg bg-[#059669] dark:bg-emerald-500 transition-all duration-300"
                        style={{ height: `${Math.max(heightPct, 10)}%` }}
                      />
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[#475569] dark:text-[#CBD5E1] whitespace-nowrap">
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
