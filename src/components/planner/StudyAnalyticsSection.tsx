import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, BookOpen, Check, Loader2, Plus, Target, Trash2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useStudy } from '../../context/StudyContext';
import { localizeDigits } from '../../utils/formatters';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { ProgressBar } from '../ui/ProgressBar';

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

const SUBJECT_BAR_COLORS = [
  'bg-gradient-to-r from-emerald-500 to-teal-500',
  'bg-gradient-to-r from-blue-600 to-indigo-500',
  'bg-gradient-to-r from-violet-600 to-purple-500',
  'bg-gradient-to-r from-orange-500 to-amber-500',
  'bg-gradient-to-r from-sky-500 to-cyan-500',
  'bg-gradient-to-r from-rose-500 to-pink-500',
];

interface StudyAnalyticsSectionProps {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
  disabled?: boolean;
}

export function StudyAnalyticsSection({
  onSuccess,
  onError,
  disabled = false,
}: StudyAnalyticsSectionProps) {
  const { t, language } = useApp();
  const {
    tasks,
    dailyTargetMinutes,
    weeklyTargetMinutes,
    subjectTargets,
    saveWeeklyTarget,
    saveSubjectTarget,
    removeSubjectTarget,
  } = useStudy();

  const isBn = language === 'bn';

  const [editingWeekly, setEditingWeekly] = useState(false);
  const [weeklyHoursInput, setWeeklyHoursInput] = useState(
    String(Number((weeklyTargetMinutes / 60).toFixed(1))),
  );
  const [savingWeekly, setSavingWeekly] = useState(false);

  const [addingSubject, setAddingSubject] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectHours, setNewSubjectHours] = useState('4');
  const [savingSubject, setSavingSubject] = useState<string | null>(null);
  const [editingSubjectKey, setEditingSubjectKey] = useState<string | null>(null);
  const [editingSubjectHours, setEditingSubjectHours] = useState('');

  useEffect(() => {
    setWeeklyHoursInput(String(Number((weeklyTargetMinutes / 60).toFixed(1))));
  }, [weeklyTargetMinutes]);

  const last7Days = useMemo(() => getLast7Days(), []);
  const weeklySeries = useMemo(() => {
    return last7Days.map(({ iso, dayIndex }) => {
      const minutes = tasks
        .filter((task) => task.dueDate === iso && task.status === 'completed')
        .reduce((sum, task) => sum + task.durationMinutes, 0);
      return {
        iso,
        label: t.progress.weekDays[dayIndex] ?? '',
        minutes,
        hours: Number((minutes / 60).toFixed(1)),
      };
    });
  }, [last7Days, tasks, t.progress.weekDays]);

  const weeklyCompletedMinutes = weeklySeries.reduce((sum, d) => sum + d.minutes, 0);
  const weeklyCompletedHours = (weeklyCompletedMinutes / 60).toFixed(1);
  const weeklyTargetHours = (weeklyTargetMinutes / 60).toFixed(1);
  const weeklyPct =
    weeklyTargetMinutes > 0
      ? Math.min(100, Math.round((weeklyCompletedMinutes / weeklyTargetMinutes) * 100))
      : 0;

  const dailyTargetHours = dailyTargetMinutes / 60;
  const maxChartHours = Math.max(...weeklySeries.map((d) => d.hours), dailyTargetHours, 1);
  const targetLineBottomPct = Math.min(96, Math.max(8, Math.round((dailyTargetHours / maxChartHours) * 100)));

  // Subject-wise stats combining task records and configured subject targets
  const subjectRows = useMemo(() => {
    const map = new Map<
      string,
      {
        subject: string;
        completedMinutes: number;
        plannedMinutes: number;
        completedTasks: number;
        totalTasks: number;
        targetMinutes: number | null;
      }
    >();

    for (const task of tasks) {
      const subj = task.subject.trim() || 'সাধারণ';
      const entry = map.get(subj) ?? {
        subject: subj,
        completedMinutes: 0,
        plannedMinutes: 0,
        completedTasks: 0,
        totalTasks: 0,
        targetMinutes: subjectTargets[subj] ?? null,
      };
      entry.totalTasks += 1;
      entry.plannedMinutes += task.durationMinutes;
      if (task.status === 'completed') {
        entry.completedTasks += 1;
        entry.completedMinutes += task.durationMinutes;
      }
      map.set(subj, entry);
    }

    for (const [subj, mins] of Object.entries(subjectTargets)) {
      if (!map.has(subj)) {
        map.set(subj, {
          subject: subj,
          completedMinutes: 0,
          plannedMinutes: 0,
          completedTasks: 0,
          totalTasks: 0,
          targetMinutes: mins,
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => b.completedMinutes - a.completedMinutes || b.plannedMinutes - a.plannedMinutes,
    );
  }, [tasks, subjectTargets]);

  const handleSaveWeekly = async (e: React.FormEvent) => {
    e.preventDefault();
    const hours = Number(weeklyHoursInput);
    if (!Number.isFinite(hours) || hours < 0.25) {
      onError(isBn ? 'বৈধ সাপ্তাহিক ঘণ্টা লিখুন (কমপক্ষে ০.৫ ঘণ্টা)।' : 'Enter a valid weekly target in hours.');
      return;
    }
    setSavingWeekly(true);
    const res = await saveWeeklyTarget(Math.round(hours * 60));
    setSavingWeekly(false);
    if (res.error) {
      onError(res.error);
      return;
    }
    setEditingWeekly(false);
    onSuccess(isBn ? 'সাপ্তাহিক পড়ার লক্ষ্য সংরক্ষণ হয়েছে।' : 'Weekly study target saved.');
  };

  const handleAddSubjectTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newSubjectName.trim();
    const hours = Number(newSubjectHours);
    if (!name) {
      onError(isBn ? 'বিষয়ের নাম লিখুন।' : 'Enter a subject name.');
      return;
    }
    if (!Number.isFinite(hours) || hours < 0.25) {
      onError(isBn ? 'বৈধ পড়ার লক্ষ্য (ঘণ্টা) লিখুন।' : 'Enter a valid target in hours.');
      return;
    }
    setSavingSubject(name);
    const res = await saveSubjectTarget(name, Math.round(hours * 60));
    setSavingSubject(null);
    if (res.error) {
      onError(res.error);
      return;
    }
    setNewSubjectName('');
    setNewSubjectHours('4');
    setAddingSubject(false);
    onSuccess(
      isBn
        ? `"${name}" বিষয়ের লক্ষ্য সংরক্ষণ হয়েছে।`
        : `Target saved for "${name}".`,
    );
  };

  const handleUpdateSubjectTarget = async (subject: string) => {
    const hours = Number(editingSubjectHours);
    if (!Number.isFinite(hours) || hours < 0.25) {
      onError(isBn ? 'বৈধ পড়ার লক্ষ্য (ঘণ্টা) লিখুন।' : 'Enter a valid target in hours.');
      return;
    }
    setSavingSubject(subject);
    const res = await saveSubjectTarget(subject, Math.round(hours * 60));
    setSavingSubject(null);
    if (res.error) {
      onError(res.error);
      return;
    }
    setEditingSubjectKey(null);
    onSuccess(
      isBn
        ? `"${subject}" বিষয়ের লক্ষ্য আপডেট হয়েছে।`
        : `Target updated for "${subject}".`,
    );
  };

  const handleDeleteSubjectTarget = async (subject: string) => {
    setSavingSubject(subject);
    const res = await removeSubjectTarget(subject);
    setSavingSubject(null);
    if (res.error) {
      onError(res.error);
      return;
    }
    onSuccess(
      isBn ? `"${subject}" বিষয়ের লক্ষ্য সরানো হয়েছে।` : `Target removed for "${subject}".`,
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* 7-day Study Progress Chart + Weekly Target */}
      <Card className="lg:col-span-6 flex flex-col justify-between gap-4 min-w-0">
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="h-9 w-9 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400 flex items-center justify-center shrink-0">
                <BarChart3 className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0">
                <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.4]">
                  {isBn ? 'সাপ্তাহিক পড়ার অগ্রগতি' : 'Weekly Study Progress'}
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums">
                  {isBn ? 'গত ৭ দিন' : 'Last 7 days'}:{' '}
                  <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {localizeDigits(weeklyCompletedHours, language)} /{' '}
                    {localizeDigits(weeklyTargetHours, language)} {t.common.hoursShort}
                  </span>{' '}
                  ({localizeDigits(weeklyPct, language)}%)
                </p>
              </div>
            </div>

            {editingWeekly ? (
              <form
                onSubmit={(e) => void handleSaveWeekly(e)}
                className="flex items-center gap-1.5"
              >
                <Input
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={168}
                  value={weeklyHoursInput}
                  onChange={(e) => setWeeklyHoursInput(e.target.value)}
                  disabled={savingWeekly}
                  aria-label={isBn ? 'সাপ্তাহিক লক্ষ্য (ঘণ্টা)' : 'Weekly target (hours)'}
                  className="h-8 w-20 text-[12.5px] font-mono"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={savingWeekly}
                  className="h-8 px-2"
                >
                  {savingWeekly ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                </Button>
                <button
                  type="button"
                  onClick={() => setEditingWeekly(false)}
                  aria-label={t.common.cancel}
                  className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2A40] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setEditingWeekly(true)}
                disabled={disabled}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:underline cursor-pointer disabled:opacity-50"
              >
                <Target className="h-3.5 w-3.5" />
                <span>{isBn ? 'লক্ষ্য পরিবর্তন' : 'Edit Target'}</span>
              </button>
            )}
          </div>

          <ProgressBar
            value={weeklyPct}
            barClassName="bg-gradient-to-r from-blue-600 to-indigo-500"
          />
        </div>

        {/* Responsive bar chart with dashed daily target line */}
        <div className="relative h-44 flex items-end justify-between gap-1.5 sm:gap-3 pt-5">
          <div
            className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-violet-400/70 dark:border-violet-400/50"
            style={{ bottom: `calc(24px + ${targetLineBottomPct * 0.72}%)` }}
          >
            <span className="absolute -top-4 right-0 text-[10px] font-mono text-violet-700 dark:text-violet-300 bg-white/85 dark:bg-[#131C2E]/85 px-1 rounded">
              {isBn ? 'লক্ষ্য' : 'Goal'}: {localizeDigits(dailyTargetHours.toFixed(1), language)}
              {t.common.hoursShort}
            </span>
          </div>

          {weeklySeries.map((entry, idx) => {
            const heightPct = Math.round((entry.hours / maxChartHours) * 100);
            const isTodayBar = idx === weeklySeries.length - 1;
            const hitGoal = entry.minutes >= dailyTargetMinutes && entry.minutes > 0;
            return (
              <div
                key={entry.iso}
                className="flex-1 min-w-0 flex flex-col items-center gap-1.5 h-full"
              >
                <span className="text-[11px] font-semibold font-mono tabular-nums text-[#334155] dark:text-[#CBD5E1]">
                  {localizeDigits(entry.hours, language)}
                </span>
                <div className="w-full flex-1 flex items-end justify-center">
                  <div
                    className={`w-full max-w-[38px] rounded-t-lg transition-all duration-300 shadow-xs ${
                      hitGoal
                        ? 'bg-gradient-to-t from-emerald-600 to-teal-400'
                        : isTodayBar
                          ? 'bg-gradient-to-t from-violet-600 to-purple-400'
                          : 'bg-gradient-to-t from-blue-600 to-indigo-400'
                    }`}
                    style={{ height: `${entry.hours > 0 ? Math.max(heightPct, 10) : 4}%` }}
                  />
                </div>
                <span
                  className={`text-[11px] font-semibold leading-[1.3] ${
                    isTodayBar
                      ? 'text-violet-700 dark:text-violet-300'
                      : 'text-[#475569] dark:text-[#94A3B8]'
                  }`}
                >
                  {entry.label}
                </span>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Subject-wise progress & targets */}
      <Card className="lg:col-span-6 flex flex-col gap-4 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <BookOpen className="h-[18px] w-[18px]" />
            </span>
            <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.4] truncate">
              {isBn ? 'বিষয়ভিত্তিক অগ্রগতি ও লক্ষ্য' : 'Subject Progress & Targets'}
            </h2>
          </div>

          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => setAddingSubject((prev) => !prev)}
            className="h-8 px-2.5 text-xs shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isBn ? 'লক্ষ্য যোগ' : 'Add Goal'}</span>
          </Button>
        </div>

        {addingSubject && (
          <form
            onSubmit={(e) => void handleAddSubjectTarget(e)}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2.5 rounded-xl bg-[#F5F8FD] dark:bg-[#19243A] border border-[#DDE4F0] dark:border-[#273651]"
          >
            <Input
              value={newSubjectName}
              onChange={(e) => setNewSubjectName(e.target.value)}
              placeholder={isBn ? 'বিষয় (যেমন: বাংলা, গণিত)' : 'Subject (e.g. Math)'}
              className="h-9 min-h-[36px] text-[13px] flex-1"
            />
            <div className="flex items-center gap-1.5">
              <Input
                type="number"
                step="0.5"
                min={0.5}
                max={168}
                value={newSubjectHours}
                onChange={(e) => setNewSubjectHours(e.target.value)}
                aria-label={isBn ? 'লক্ষ্য ঘণ্টা' : 'Target hours'}
                className="h-9 min-h-[36px] w-20 text-[13px] font-mono"
              />
              <span className="text-xs text-[#475569] dark:text-[#94A3B8] shrink-0">
                {t.common.hoursShort}
              </span>
              <Button
                type="submit"
                variant="emerald"
                size="sm"
                disabled={Boolean(savingSubject)}
                className="h-9 px-3 shrink-0"
              >
                {savingSubject === newSubjectName.trim() && newSubjectName.trim() ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  isBn ? 'সংরক্ষণ' : 'Save'
                )}
              </Button>
            </div>
          </form>
        )}

        {subjectRows.length === 0 ? (
          <div className="flex-1 flex items-center justify-center py-8 text-center text-[13.5px] text-[#64748B] dark:text-[#94A3B8]">
            {isBn
              ? 'রুটিন যোগ করলে বা বিষয়ভিত্তিক লক্ষ্য সেট করলে এখানে অগ্রগতি দেখাবে।'
              : 'Add routines or subject targets to see subject-wise progress here.'}
          </div>
        ) : (
          <div className="space-y-3 max-h-[245px] overflow-y-auto pr-1">
            {subjectRows.map((row, idx) => {
              const targetMins = row.targetMinutes ?? (row.plannedMinutes || 60);
              const pct = Math.min(100, Math.round((row.completedMinutes / targetMins) * 100));
              const isEditingThis = editingSubjectKey === row.subject;
              const barColor = SUBJECT_BAR_COLORS[idx % SUBJECT_BAR_COLORS.length];

              return (
                <div key={row.subject} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                        {row.subject}
                      </span>
                      <span className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8] shrink-0">
                        ({localizeDigits(row.completedTasks, language)}/
                        {localizeDigits(row.totalTasks, language)})
                      </span>
                    </div>

                    {isEditingThis ? (
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          step="0.5"
                          min={0.5}
                          max={168}
                          value={editingSubjectHours}
                          onChange={(e) => setEditingSubjectHours(e.target.value)}
                          className="h-7 min-h-[28px] w-16 text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => void handleUpdateSubjectTarget(row.subject)}
                          disabled={savingSubject === row.subject}
                          className="h-7 w-7 rounded-lg bg-emerald-600 text-white inline-flex items-center justify-center cursor-pointer"
                          aria-label={t.common.save}
                        >
                          {savingSubject === row.subject ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Check className="h-3 w-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSubjectKey(null)}
                          className="h-7 w-7 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2A40] inline-flex items-center justify-center cursor-pointer"
                          aria-label={t.common.cancel}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 shrink-0 text-xs font-mono tabular-nums">
                        <span className="text-[#334155] dark:text-[#CBD5E1]">
                          {localizeDigits((row.completedMinutes / 60).toFixed(1), language)} /{' '}
                          {localizeDigits((targetMins / 60).toFixed(1), language)}
                          {t.common.hoursShort}
                        </span>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            setEditingSubjectKey(row.subject);
                            setEditingSubjectHours(String(Number((targetMins / 60).toFixed(1))));
                          }}
                          className="text-[11px] font-sans font-semibold text-blue-700 dark:text-blue-300 hover:underline cursor-pointer disabled:opacity-50"
                        >
                          {isBn ? 'লক্ষ্য' : 'Goal'}
                        </button>
                        {row.targetMinutes !== null && (
                          <button
                            type="button"
                            disabled={disabled || savingSubject === row.subject}
                            onClick={() => void handleDeleteSubjectTarget(row.subject)}
                            aria-label={t.common.delete}
                            className="text-[#94A3B8] hover:text-rose-600 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <ProgressBar value={pct} barClassName={barColor} />
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
