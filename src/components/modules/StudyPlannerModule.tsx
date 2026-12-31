import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  ListTodo,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Square,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useStudy } from '../../context/StudyContext';
import type {
  StudyRoutineType,
  StudyTask,
  StudyTaskStatus,
  TaskPriority,
} from '../../types/career';
import {
  formatDateBD,
  formatReadableDateBD,
  formatTimeBD,
  getTodayIsoDate,
  localizeDigits,
} from '../../utils/formatters';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Field, Input, Select, Textarea } from '../ui/Input';
import { SegmentedControl } from '../ui/SegmentedControl';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { ProgressBar } from '../ui/ProgressBar';
import { StudyAnalyticsSection } from '../planner/StudyAnalyticsSection';

const STATUSES: StudyTaskStatus[] = ['pending', 'in_progress', 'completed', 'missed'];

function priorityColor(priority: TaskPriority): string {
  if (priority === 'high') return 'text-rose-600 dark:text-rose-400';
  if (priority === 'medium') return 'text-orange-600 dark:text-orange-400';
  return 'text-[#334155] dark:text-[#CBD5E1]';
}

function statusBadgeClass(status: StudyTaskStatus): string {
  switch (status) {
    case 'completed':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/35';
    case 'in_progress':
      return 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-500/20 dark:text-blue-200 dark:border-blue-500/35';
    case 'missed':
      return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/35';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/20 dark:text-slate-200 dark:border-slate-500/35';
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatDateKey(year: number, month: number, day: number): string {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

interface TaskFormState {
  title: string;
  subject: string;
  topic: string;
  routineType: StudyRoutineType;
  dueDate: string;
  startTime: string;
  endTime: string;
  durationMinutes: string;
  priority: TaskPriority;
  status: StudyTaskStatus;
  notes: string;
}

const emptyForm = (defaultDate: string): TaskFormState => ({
  title: '',
  subject: '',
  topic: '',
  routineType: 'daily',
  dueDate: defaultDate,
  startTime: '',
  endTime: '',
  durationMinutes: '45',
  priority: 'medium',
  status: 'pending',
  notes: '',
});

function computeDurationMinutes(startTime: string, endTime: string): number | null {
  if (!startTime || !endTime) return null;
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if (
    !Number.isFinite(sh) ||
    !Number.isFinite(sm) ||
    !Number.isFinite(eh) ||
    !Number.isFinite(em)
  ) {
    return null;
  }
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (diff <= 0) return -1;
  diff = Math.min(720, Math.max(5, diff));
  return diff;
}

export function StudyPlannerModule() {
  const { t, language } = useApp();
  const {
    tasks,
    dailyTargetMinutes,
    isLoading,
    error,
    missingTable,
    missingColumn,
    refreshStudy,
    addTask,
    editTask,
    changeTaskStatus,
    removeTask,
    saveDailyTarget,
  } = useStudy();

  const todayIso = getTodayIsoDate();
  const todayObj = useMemo(() => new Date(`${todayIso}T00:00:00`), [todayIso]);

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [statusFilter, setStatusFilter] = useState<'all' | StudyTaskStatus>('all');
  const [routineFilter, setRoutineFilter] = useState<'all' | StudyRoutineType>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');

  const [viewYear, setViewYear] = useState<number>(todayObj.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(todayObj.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);

  const [targetInput, setTargetInput] = useState<string>(String(dailyTargetMinutes));
  const [editingTarget, setEditingTarget] = useState<boolean>(false);
  const [savingTarget, setSavingTarget] = useState<boolean>(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<TaskFormState>(() => emptyForm(todayIso));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudyTask | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  useEffect(() => {
    setTargetInput(String(dailyTargetMinutes));
  }, [dailyTargetMinutes]);

  const showSuccess = (message: string) => {
    setActionError(null);
    setActionSuccess(message);
    window.setTimeout(() => {
      setActionSuccess((current) => (current === message ? null : current));
    }, 3500);
  };

  const subjectOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const task of tasks) {
      if (task.subject.trim()) unique.add(task.subject.trim());
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [tasks]);

  // Summary metrics from real Supabase tasks
  const totalCount = tasks.length;
  const completedCount = tasks.filter((s) => s.status === 'completed').length;
  const remainingCount = tasks.filter(
    (s) => s.status === 'pending' || s.status === 'in_progress',
  ).length;
  const completionPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const totalPlannedMinutes = tasks.reduce((sum, s) => sum + s.durationMinutes, 0);
  const totalCompletedMinutes = tasks
    .filter((s) => s.status === 'completed')
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  const todayCompletedMinutes = tasks
    .filter((s) => s.dueDate === todayIso && s.status === 'completed')
    .reduce((sum, s) => sum + s.durationMinutes, 0);
  const dailyTargetPct =
    dailyTargetMinutes > 0
      ? Math.min(100, Math.round((todayCompletedMinutes / dailyTargetMinutes) * 100))
      : 0;

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (statusFilter !== 'all' && task.status !== statusFilter) return false;
      if (routineFilter !== 'all' && task.routineType !== routineFilter) return false;
      if (subjectFilter !== 'all' && task.subject !== subjectFilter) return false;
      if (dateFilter && task.dueDate !== dateFilter) return false;
      return true;
    });
  }, [tasks, statusFilter, routineFilter, subjectFilter, dateFilter]);

  // Calendar view helpers
  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDay; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, StudyTask[]>();
    for (const task of tasks) {
      if (routineFilter !== 'all' && task.routineType !== routineFilter) continue;
      if (subjectFilter !== 'all' && task.subject !== subjectFilter) continue;
      const list = map.get(task.dueDate) ?? [];
      list.push(task);
      map.set(task.dueDate, list);
    }
    return map;
  }, [tasks, routineFilter, subjectFilter]);

  const selectedDayTasks = useMemo(() => {
    return tasksByDate.get(selectedDate) ?? [];
  }, [tasksByDate, selectedDate]);

  const todayTasksList = useMemo(() => {
    return tasks.filter((task) => task.dueDate === todayIso);
  }, [tasks, todayIso]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const hasActiveFilters =
    statusFilter !== 'all' ||
    routineFilter !== 'all' ||
    subjectFilter !== 'all' ||
    dateFilter !== '';

  const resetFilters = () => {
    setStatusFilter('all');
    setRoutineFilter('all');
    setSubjectFilter('all');
    setDateFilter('');
  };

  const openAdd = (presetDate?: string) => {
    setEditingId(null);
    setForm(emptyForm(presetDate ?? (viewMode === 'calendar' ? selectedDate : todayIso)));
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (task: StudyTask) => {
    setEditingId(task.id);
    setForm({
      title: task.title,
      subject: task.subject,
      topic: task.topic ?? '',
      routineType: task.routineType,
      dueDate: task.dueDate,
      startTime: task.startTime ?? '',
      endTime: task.endTime ?? '',
      durationMinutes: String(task.durationMinutes),
      priority: task.priority,
      status: task.status,
      notes: task.notes ?? '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.title.trim()) {
      setFormError(t.planner.titleRequired);
      return;
    }
    if (!form.dueDate.trim()) {
      setFormError(t.planner.dateRequired);
      return;
    }

    if (form.startTime && form.endTime) {
      const calc = computeDurationMinutes(form.startTime, form.endTime);
      if (calc === -1) {
        setFormError(
          language === 'bn'
            ? 'শেষের সময় শুরুর সময়ের চেয়ে পরে হতে হবে।'
            : 'End time must be after start time.',
        );
        return;
      }
    }

    setSaving(true);
    const payload = {
      title: form.title.trim(),
      subject: form.subject.trim() || 'সাধারণ',
      topic: form.topic.trim(),
      routineType: form.routineType,
      dueDate: form.dueDate.trim(),
      startTime: form.startTime.trim(),
      endTime: form.endTime.trim(),
      durationMinutes: Math.min(720, Math.max(5, Number(form.durationMinutes) || 45)),
      priority: form.priority,
      status: form.status,
      notes: form.notes.trim(),
    };

    const result = editingId ? await editTask(editingId, payload) : await addTask(payload);
    setSaving(false);

    if (result.error) {
      setFormError(result.error);
      return;
    }

    setSelectedDate(payload.dueDate);
    setModalOpen(false);
    showSuccess(editingId ? t.planner.updatedSuccess : t.planner.createdSuccess);
  };

  const handleStatusChange = async (id: string, nextStatus: StudyTaskStatus) => {
    setActionError(null);
    setUpdatingStatusId(id);
    const result = await changeTaskStatus(id, nextStatus);
    setUpdatingStatusId(null);

    if (result.error) {
      setActionError(result.error);
      return;
    }
    showSuccess(t.planner.statusUpdatedSuccess);
  };

  const handleToggleQuickComplete = (task: StudyTask) => {
    const nextStatus: StudyTaskStatus = task.status === 'completed' ? 'pending' : 'completed';
    void handleStatusChange(task.id, nextStatus);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    const result = await removeTask(deleteTarget.id);
    setDeleting(false);

    if (result.error) {
      setDeleteError(result.error);
      return;
    }

    setDeleteTarget(null);
    showSuccess(t.planner.deletedSuccess);
  };

  const handleSaveTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const parsed = Math.min(1440, Math.max(15, Number(targetInput) || 180));
    setSavingTarget(true);
    const result = await saveDailyTarget(parsed);
    setSavingTarget(false);

    if (result.error) {
      setActionError(result.error);
      return;
    }
    setEditingTarget(false);
    showSuccess(t.planner.targetSaved);
  };

  const renderTaskRow = (task: StudyTask) => (
    <div
      key={task.id}
      className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 px-4 sm:px-5 py-4 hover:bg-[#F5F8FD] dark:hover:bg-[#19243A] transition-colors duration-150"
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => handleToggleQuickComplete(task)}
          disabled={updatingStatusId === task.id}
          className="mt-0.5 shrink-0 text-[#475569] dark:text-[#94A3B8] cursor-pointer disabled:opacity-60"
          aria-label={task.title}
        >
          {task.status === 'completed' ? (
            <span className="h-5 w-5 rounded-md bg-emerald-600 text-white flex items-center justify-center">
              <Check className="h-3.5 w-3.5" strokeWidth={2.75} />
            </span>
          ) : (
            <Square className="h-5 w-5 hover:text-emerald-600 transition-colors" strokeWidth={1.75} />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p
              className={`text-[15px] font-semibold leading-[1.55] break-words ${
                task.status === 'completed'
                  ? 'line-through text-[#64748B] dark:text-[#7E90A8]'
                  : 'text-[#0F172A] dark:text-[#F8FAFC]'
              }`}
            >
              {task.title}
            </p>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold leading-[1.35] ${
                task.routineType === 'weekly'
                  ? 'bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300'
                  : 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300'
              }`}
            >
              {task.routineType === 'weekly' ? t.planner.weeklyRoutine : t.planner.dailyRoutine}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#334155] dark:text-[#CBD5E1] leading-[1.5]">
            <span className="font-semibold text-blue-700 dark:text-blue-300">{task.subject}</span>
            {task.topic && (
              <>
                <span aria-hidden="true">·</span>
                <span>{task.topic}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{formatDateBD(task.dueDate, language)}</span>
            {task.startTime && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {formatTimeBD(task.startTime, language)}
                  {task.endTime ? ` – ${formatTimeBD(task.endTime, language)}` : ''}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {localizeDigits(task.durationMinutes, language)}
              {t.common.minutesShort}
            </span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${priorityColor(task.priority)}`}>
              {t.priorities[task.priority]}
            </span>
          </div>

          {task.notes && (
            <p className="mt-1.5 text-[13px] text-[#475569] dark:text-[#94A3B8] leading-[1.6] break-words">
              {task.notes}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 pl-8 sm:pl-0 shrink-0">
        <div className="inline-flex items-center gap-1.5">
          <select
            aria-label={`${t.planner.status} — ${task.title}`}
            value={task.status}
            disabled={updatingStatusId === task.id}
            onChange={(e) => void handleStatusChange(task.id, e.target.value as StudyTaskStatus)}
            className={`min-h-[36px] text-[12.5px] font-semibold px-2.5 py-1 rounded-lg border cursor-pointer disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-emerald-500/35 transition-colors ${statusBadgeClass(
              task.status,
            )}`}
          >
            {STATUSES.map((status) => (
              <option
                key={status}
                value={status}
                className="bg-white text-[#0F172A] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
              >
                {t.planner.statuses[status]}
              </option>
            ))}
          </select>
          {updatingStatusId === task.id && (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600 dark:text-emerald-400" />
          )}
        </div>

        <div className="inline-flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="icon"
            className="h-9 w-9"
            onClick={() => openEdit(task)}
            aria-label={t.common.edit}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="danger"
            size="icon"
            className="h-9 w-9"
            onClick={() => {
              setDeleteError(null);
              setDeleteTarget(task);
            }}
            aria-label={t.common.delete}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="planner"
        title={t.modules.planner.title}
        subtitle={t.modules.planner.subtitle}
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="icon"
              onClick={() => void refreshStudy()}
              disabled={isLoading}
              aria-label={t.planner.retry}
              title={t.planner.retry}
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            </Button>
            <Button variant="emerald" onClick={() => openAdd()} disabled={missingTable}>
              <Plus className="h-4 w-4" />
              <span>{t.planner.addTask}</span>
            </Button>
          </div>
        }
      />

      {/* Error / Missing table banner */}
      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/35 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-[13.5px] text-rose-900 dark:text-rose-100 leading-[1.6]"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <div className="space-y-1 min-w-0">
              {missingTable && (
                <p className="font-bold text-rose-950 dark:text-rose-100">
                  {t.planner.missingTableTitle}
                </p>
              )}
              <p className="break-words">{error}</p>
              {missingTable && (
                <p className="text-xs text-rose-800 dark:text-rose-200/90 break-words">
                  {t.planner.missingTableHint}
                </p>
              )}
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void refreshStudy()}
            className="shrink-0 self-start"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{t.planner.retry}</span>
          </Button>
        </div>
      )}

      {missingColumn && !error && (
        <div
          role="status"
          className="rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-3.5 flex items-start gap-2.5 text-[13px] text-amber-950 dark:text-amber-100 leading-[1.6]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span className="break-words">
            {language === 'bn'
              ? 'শেষের সময়, সাপ্তাহিক লক্ষ্য ও বিষয়ভিত্তিক লক্ষ্য সংরক্ষণ করতে supabase/migrations/20261231180000_enhance_study_planner.sql ফাইলটি Supabase SQL Editor-এ রান করুন।'
              : 'Run supabase/migrations/20261231180000_enhance_study_planner.sql in the Supabase SQL Editor to enable end time, weekly targets, and subject targets.'}
          </span>
        </div>
      )}

      {actionError && !error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/35 px-4 py-3 text-[13.5px] font-medium text-rose-900 dark:text-rose-100 flex items-start gap-2 leading-[1.6]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          <span>{actionError}</span>
        </div>
      )}

      {actionSuccess && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 px-4 py-3 text-[13.5px] font-medium text-emerald-950 dark:text-emerald-100 flex items-start gap-2 leading-[1.6]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Colorful summary row + Daily Study Target card */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card
          hoverable
          className="bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/40 dark:from-emerald-500/12 dark:via-[#131C2E] dark:to-teal-500/5 border-emerald-200/80 dark:border-emerald-500/25"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                <span>{t.planner.completionRate}</span>
                <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300">
                  {localizeDigits(completionPct, language)}%
                </span>
              </div>
              <ProgressBar
                value={completionPct}
                barClassName="bg-gradient-to-r from-emerald-500 to-teal-500"
                className="mt-3"
              />
              <p className="mt-2 text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums">
                {localizeDigits(completedCount, language)} / {localizeDigits(totalCount, language)}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm flex items-center justify-center shrink-0">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
        </Card>

        <Card
          hoverable
          className="bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/40 dark:from-blue-500/12 dark:via-[#131C2E] dark:to-indigo-500/5 border-blue-200/80 dark:border-blue-500/25"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                {t.planner.completedTime}
              </p>
              <p className="mt-1.5 text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-blue-700 dark:text-blue-300">
                {localizeDigits((totalCompletedMinutes / 60).toFixed(1), language)}
                <span className="text-sm font-medium text-[#475569] dark:text-[#94A3B8] ml-1 font-sans">
                  {t.common.hoursShort}
                </span>
              </p>
              <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums">
                {t.planner.totalPlanned}: {localizeDigits((totalPlannedMinutes / 60).toFixed(1), language)}
                {t.common.hoursShort}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm flex items-center justify-center shrink-0">
              <Clock className="h-5 w-5" />
            </div>
          </div>
        </Card>

        <Card
          hoverable
          className="bg-gradient-to-br from-orange-50/90 via-white to-amber-50/40 dark:from-orange-500/12 dark:via-[#131C2E] dark:to-amber-500/5 border-orange-200/80 dark:border-orange-500/25"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                {t.planner.remainingTasks}
              </p>
              <p className="mt-1.5 text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-orange-700 dark:text-orange-300">
                {localizeDigits(remainingCount, language)}
              </p>
              <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums">
                {t.planner.statuses.missed}:{' '}
                {localizeDigits(tasks.filter((s) => s.status === 'missed').length, language)}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm flex items-center justify-center shrink-0">
              <ListTodo className="h-5 w-5" />
            </div>
          </div>
        </Card>

        {/* Daily Study Target card */}
        <Card
          hoverable
          className="bg-gradient-to-br from-purple-50/90 via-white to-violet-50/40 dark:from-purple-500/12 dark:via-[#131C2E] dark:to-violet-500/5 border-purple-200/80 dark:border-purple-500/25"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1] truncate">
                  {t.planner.dailyTargetTitle}
                </p>
                {!editingTarget && (
                  <button
                    type="button"
                    onClick={() => setEditingTarget(true)}
                    disabled={missingTable}
                    className="text-xs font-semibold text-purple-700 dark:text-purple-300 hover:underline cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {t.common.edit}
                  </button>
                )}
              </div>

              {editingTarget ? (
                <form onSubmit={(e) => void handleSaveTarget(e)} className="flex items-center gap-1.5 pt-1">
                  <Input
                    type="number"
                    min={15}
                    max={1440}
                    value={targetInput}
                    onChange={(e) => setTargetInput(e.target.value)}
                    disabled={savingTarget}
                    className="h-9 text-[13px] font-mono"
                    aria-label={t.planner.dailyTargetLabel}
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    type="submit"
                    disabled={savingTarget}
                    className="h-9 px-2.5 shrink-0"
                  >
                    {savingTarget ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </form>
              ) : (
                <>
                  <p className="text-[13px] font-mono tabular-nums font-bold text-purple-700 dark:text-purple-300">
                    {localizeDigits(todayCompletedMinutes, language)} /{' '}
                    {localizeDigits(dailyTargetMinutes, language)}
                    {t.common.minutesShort}
                  </p>
                  <ProgressBar
                    value={dailyTargetPct}
                    barClassName="bg-gradient-to-r from-violet-500 to-purple-500"
                  />
                  <p className="text-xs text-[#475569] dark:text-[#94A3B8] tabular-nums">
                    {t.planner.todayProgressLabel}: {localizeDigits(dailyTargetPct, language)}%
                  </p>
                </>
              )}
            </div>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-violet-600 to-purple-600 text-white shadow-sm flex items-center justify-center shrink-0">
              <Target className="h-5 w-5" />
            </div>
          </div>
        </Card>
      </div>

      {/* Progress Chart, Weekly Target & Subject-wise Targets */}
      {!isLoading && !error && (
        <StudyAnalyticsSection
          disabled={missingTable}
          onSuccess={(msg) => showSuccess(msg)}
          onError={(msg) => setActionError(msg)}
        />
      )}

      {/* View toggle + Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
        <div className="sm:col-span-3 lg:col-span-3 flex items-center gap-1.5 rounded-xl bg-white dark:bg-[#131C2E] border border-[#DDE4F0] dark:border-[#273651] p-1">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`flex-1 min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
              viewMode === 'list'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-[#334155] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2A40]'
            }`}
          >
            <List className="h-4 w-4" />
            <span>{t.planner.listView}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`flex-1 min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
              viewMode === 'calendar'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-[#334155] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2A40]'
            }`}
          >
            <CalendarDays className="h-4 w-4" />
            <span>{t.planner.calendarView}</span>
          </button>
        </div>

        <div className="sm:col-span-3 lg:col-span-3">
          <Select
            aria-label={t.planner.routineType}
            value={routineFilter}
            onChange={(e) => setRoutineFilter(e.target.value as 'all' | StudyRoutineType)}
          >
            <option value="all">{t.planner.allRoutines}</option>
            <option value="daily">{t.planner.dailyRoutine}</option>
            <option value="weekly">{t.planner.weeklyRoutine}</option>
          </Select>
        </div>

        <div className="sm:col-span-3 lg:col-span-3">
          <Select
            aria-label={t.planner.subject}
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
          >
            <option value="all">{t.planner.allSubjects}</option>
            {subjectOptions.map((subj) => (
              <option key={subj} value={subj}>
                {subj}
              </option>
            ))}
          </Select>
        </div>

        <div className="sm:col-span-3 lg:col-span-3 flex items-center gap-2">
          <Input
            type="date"
            aria-label={t.planner.filterDate}
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="h-11 text-[13.5px]"
          />
          {hasActiveFilters && (
            <Button variant="secondary" size="sm" onClick={resetFilters} className="shrink-0 h-11">
              {t.common.clear}
            </Button>
          )}
        </div>
      </div>

      {/* Status filter bar (List View) */}
      {viewMode === 'list' && (
        <SegmentedControl
          ariaLabel={t.planner.status}
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: t.common.all, count: totalCount },
            ...STATUSES.map((status) => ({
              value: status,
              label: t.planner.statuses[status],
              count: tasks.filter((s) => s.status === status).length,
            })),
          ]}
        />
      )}

      {/* Main content area: Loading / List View / Calendar View */}
      {isLoading ? (
        <Card className="py-14 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="h-7 w-7 animate-spin text-emerald-600 dark:text-emerald-400" />
          <p className="text-[14px] font-medium text-[#334155] dark:text-[#CBD5E1]">
            {t.planner.loadingTasks}
          </p>
        </Card>
      ) : viewMode === 'list' ? (
        <Card padded={false} className="overflow-hidden">
          {filteredTasks.length === 0 ? (
            <EmptyState
              icon={<BookOpenCheck className="h-5 w-5" />}
              title={totalCount === 0 ? t.planner.emptyTitle : t.common.noResults}
              description={totalCount === 0 ? t.planner.emptyDesc : t.common.noResultsDesc}
              actionLabel={
                totalCount === 0
                  ? t.planner.addTask
                  : hasActiveFilters
                  ? t.planner.resetFilters
                  : t.planner.addTask
              }
              onAction={
                totalCount === 0
                  ? missingTable
                    ? undefined
                    : () => openAdd()
                  : hasActiveFilters
                  ? resetFilters
                  : () => openAdd()
              }
            />
          ) : (
            <div className="divide-y divide-[#DDE4F0] dark:divide-[#273651]">
              {filteredTasks.map((task) => renderTaskRow(task))}
            </div>
          )}
        </Card>
      ) : (
        /* Calendar View */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <Card className="lg:col-span-6 space-y-4 min-w-0">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {t.calendar.monthNames[viewMonth]} {localizeDigits(viewYear, language)}
              </h2>
              <div className="flex items-center gap-1">
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-8 px-2.5 text-xs mr-1"
                  onClick={() => {
                    setViewYear(todayObj.getFullYear());
                    setViewMonth(todayObj.getMonth());
                    setSelectedDate(todayIso);
                  }}
                >
                  {language === 'bn' ? 'আজ' : 'Today'}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => shiftMonth(-1)}
                  aria-label={t.common.previous}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => shiftMonth(1)}
                  aria-label={t.common.next}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {t.calendar.dayNamesShort.map((d) => (
                <div
                  key={d}
                  className="py-1.5 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] leading-[1.45]"
                >
                  {d}
                </div>
              ))}
              {calendarCells.map((day, idx) => {
                if (day === null) return <div key={`empty-${idx}`} />;
                const key = formatDateKey(viewYear, viewMonth, day);
                const dayTasks = tasksByDate.get(key) ?? [];
                const isSelected = key === selectedDate;
                const isToday = key === todayIso;
                const allDone =
                  dayTasks.length > 0 && dayTasks.every((item) => item.status === 'completed');
                const hasMissed = dayTasks.some((item) => item.status === 'missed');

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedDate(key)}
                    className={`relative h-10 sm:h-11 rounded-xl text-[13px] font-semibold font-mono tabular-nums transition-colors cursor-pointer flex flex-col items-center justify-center ${
                      isSelected
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : isToday
                        ? 'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-500/20 dark:text-blue-200 dark:border-blue-500/35'
                        : 'text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2A40]'
                    }`}
                  >
                    <span>{localizeDigits(day, language)}</span>
                    {dayTasks.length > 0 && (
                      <span
                        className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                          isSelected
                            ? 'bg-white'
                            : hasMissed
                            ? 'bg-rose-500'
                            : allDone
                            ? 'bg-emerald-500'
                            : 'bg-blue-500'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </Card>

          <Card padded={false} className="lg:col-span-6 overflow-hidden min-w-0">
            <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-[#DDE4F0] dark:border-[#273651]">
              <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] truncate">
                {formatReadableDateBD(selectedDate, language, true)}
              </h2>
              <Button
                variant="emerald"
                size="sm"
                onClick={() => openAdd(selectedDate)}
                disabled={missingTable}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t.common.add}</span>
              </Button>
            </div>

            {selectedDayTasks.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-[#334155] dark:text-[#CBD5E1]">
                {t.planner.noTasksOnDay}
              </div>
            ) : (
              <div className="divide-y divide-[#DDE4F0] dark:divide-[#273651]">
                {selectedDayTasks.map((task) => renderTaskRow(task))}
              </div>
            )}
          </Card>

          {/* Dedicated Today's Routine section when viewing a different date */}
          {selectedDate !== todayIso && (
            <Card padded={false} className="lg:col-span-12 overflow-hidden min-w-0">
              <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 bg-blue-50/70 dark:bg-blue-500/10 border-b border-[#DDE4F0] dark:border-[#273651]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-600 shrink-0" />
                  <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                    {t.dashboard.todayRoutineTitle} ({formatDateBD(todayIso, language)})
                  </h3>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => openAdd(todayIso)}
                  disabled={missingTable}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t.common.add}</span>
                </Button>
              </div>
              {todayTasksList.length === 0 ? (
                <div className="px-5 py-6 text-center text-sm text-[#334155] dark:text-[#CBD5E1]">
                  {t.dashboard.noTasksToday}
                </div>
              ) : (
                <div className="divide-y divide-[#DDE4F0] dark:divide-[#273651]">
                  {todayTasksList.map((task) => renderTaskRow(task))}
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* Add / Edit Study Task Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          if (!saving) setModalOpen(false);
        }}
        title={editingId ? t.planner.editTask : t.planner.addTask}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              {t.common.cancel}
            </Button>
            <Button variant="primary" type="submit" form="study-task-form" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{saving ? t.planner.savingTask : t.common.save}</span>
            </Button>
          </>
        }
      >
        <form id="study-task-form" onSubmit={(e) => void handleSave(e)} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-2.5 text-[13px] font-medium text-rose-900 dark:text-rose-100 flex items-start gap-2 leading-[1.55]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span>{formError}</span>
            </div>
          )}

          <Field htmlFor="task-title" label={t.common.title}>
            <Input
              id="task-title"
              required
              disabled={saving}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field htmlFor="task-subject" label={t.planner.subject}>
              <Input
                id="task-subject"
                disabled={saving}
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                placeholder="বাংলা / ইংরেজি / গণিত"
              />
            </Field>
            <Field htmlFor="task-topic" label={t.planner.topic}>
              <Input
                id="task-topic"
                disabled={saving}
                value={form.topic}
                onChange={(e) => setForm({ ...form, topic: e.target.value })}
                placeholder="সমাস / শতকরা / সংবিধান"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field htmlFor="task-routine" label={t.planner.routineType}>
              <Select
                id="task-routine"
                disabled={saving}
                value={form.routineType}
                onChange={(e) =>
                  setForm({ ...form, routineType: e.target.value as StudyRoutineType })
                }
              >
                <option value="daily">{t.planner.dailyRoutine}</option>
                <option value="weekly">{t.planner.weeklyRoutine}</option>
              </Select>
            </Field>
            <Field htmlFor="task-status" label={t.planner.status}>
              <Select
                id="task-status"
                disabled={saving}
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as StudyTaskStatus })
                }
              >
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {t.planner.statuses[status]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field htmlFor="task-due" label={t.planner.dueDate}>
              <Input
                id="task-due"
                type="date"
                required
                disabled={saving}
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              />
            </Field>
            <Field htmlFor="task-time" label={t.planner.startTime}>
              <Input
                id="task-time"
                type="time"
                disabled={saving}
                value={form.startTime}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  const calc = computeDurationMinutes(nextStart, form.endTime);
                  setForm({
                    ...form,
                    startTime: nextStart,
                    durationMinutes:
                      calc && calc > 0 ? String(calc) : form.durationMinutes,
                  });
                }}
              />
            </Field>
            <Field
              htmlFor="task-end-time"
              label={language === 'bn' ? 'শেষের সময়' : 'End Time'}
            >
              <Input
                id="task-end-time"
                type="time"
                disabled={saving}
                value={form.endTime}
                onChange={(e) => {
                  const nextEnd = e.target.value;
                  const calc = computeDurationMinutes(form.startTime, nextEnd);
                  setForm({
                    ...form,
                    endTime: nextEnd,
                    durationMinutes:
                      calc && calc > 0 ? String(calc) : form.durationMinutes,
                  });
                }}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field htmlFor="task-duration" label={t.planner.duration}>
              <Input
                id="task-duration"
                type="number"
                min={5}
                max={720}
                disabled={saving}
                value={form.durationMinutes}
                onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
              />
            </Field>
            <Field htmlFor="task-priority" label={t.planner.priority}>
              <Select
                id="task-priority"
                disabled={saving}
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })}
              >
                <option value="high">{t.priorities.high}</option>
                <option value="medium">{t.priorities.medium}</option>
                <option value="low">{t.priorities.low}</option>
              </Select>
            </Field>
          </div>

          <Field htmlFor="task-notes" label={t.common.notes}>
            <Textarea
              id="task-notes"
              rows={2}
              disabled={saving}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title={t.planner.deleteConfirmTitle}
        maxWidth="max-w-md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              {t.common.cancel}
            </Button>
            <Button variant="danger" onClick={() => void confirmDelete()} disabled={deleting}>
              {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{deleting ? t.planner.deletingTask : t.common.delete}</span>
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-[14px] text-[#334155] dark:text-[#CBD5E1] leading-[1.6]">
          <p>{t.planner.deleteConfirmDesc}</p>
          {deleteTarget && (
            <div className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-[#F8FAFE] dark:bg-[#0E1626] p-3">
              <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{deleteTarget.title}</p>
              <p className="text-[13px] text-[#475569] dark:text-[#94A3B8]">
                {deleteTarget.subject} · {formatDateBD(deleteTarget.dueDate, language)}
              </p>
            </div>
          )}
          {deleteError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-2.5 text-[13px] font-medium text-rose-900 dark:text-rose-100 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span>{deleteError}</span>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
