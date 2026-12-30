import React, { useMemo, useState } from 'react';
import { BookOpenCheck, Check, Clock, ListTodo, Plus, Square, Trash2, TrendingUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { StudyTask, TaskPriority } from '../../types/career';
import { createRecordId } from '../../services/careerService';
import { formatDateBD, localizeDigits } from '../../utils/formatters';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Field, Input, Select, Textarea } from '../ui/Input';
import { SegmentedControl } from '../ui/SegmentedControl';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { ProgressBar } from '../ui/ProgressBar';
import { SampleNotice } from '../ui/SampleNotice';

function priorityColor(priority: TaskPriority): string {
  if (priority === 'high') return 'text-rose-600 dark:text-rose-400';
  if (priority === 'medium') return 'text-orange-600 dark:text-orange-400';
  return 'text-[#334155] dark:text-[#CBD5E1]';
}

export function StudyPlannerModule() {
  const { t, language, data, updateData } = useApp();
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [dueDate, setDueDate] = useState('2026-12-30');
  const [durationMinutes, setDurationMinutes] = useState('45');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [notes, setNotes] = useState('');

  const completedCount = data.studyTasks.filter((s) => s.completed).length;
  const totalCount = data.studyTasks.length;
  const completionPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const totalMinutes = data.studyTasks.reduce((sum, s) => sum + s.durationMinutes, 0);

  const filteredTasks = useMemo(() => {
    return data.studyTasks.filter((task) => {
      if (filter === 'pending') return !task.completed;
      if (filter === 'completed') return task.completed;
      return true;
    });
  }, [data.studyTasks, filter]);

  const toggleTask = (id: string) => {
    updateData((prev) => ({
      ...prev,
      studyTasks: prev.studyTasks.map((task) =>
        task.id === id
          ? { ...task, completed: !task.completed, updatedAt: new Date().toISOString() }
          : task,
      ),
    }));
  };

  const deleteTask = (id: string) => {
    updateData((prev) => ({
      ...prev,
      studyTasks: prev.studyTasks.filter((task) => task.id !== id),
    }));
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = new Date().toISOString();
    const newTask: StudyTask = {
      id: createRecordId('task'),
      origin: 'user',
      title: title.trim(),
      subject: subject.trim() || 'সাধারণ',
      dueDate,
      durationMinutes: Math.max(5, Number(durationMinutes) || 30),
      priority,
      completed: false,
      notes: notes.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    updateData((prev) => ({ ...prev, studyTasks: [newTask, ...prev.studyTasks] }));
    setTitle('');
    setSubject('');
    setNotes('');
    setModalOpen(false);
  };

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="planner"
        title={t.modules.planner.title}
        subtitle={t.modules.planner.subtitle}
        action={
          <Button variant="emerald" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            <span>{t.planner.addTask}</span>
          </Button>
        }
      />

      {/* Colorful summary row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                {t.planner.totalPlanned}
              </p>
              <p className="mt-1.5 text-2xl sm:text-[28px] font-bold font-mono tabular-nums text-blue-700 dark:text-blue-300">
                {localizeDigits((totalMinutes / 60).toFixed(1), language)}
                <span className="text-sm font-medium text-[#475569] dark:text-[#94A3B8] ml-1.5 font-sans">
                  {t.common.hoursShort}
                </span>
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
              <p className="mt-1.5 text-2xl sm:text-[28px] font-bold font-mono tabular-nums text-orange-700 dark:text-orange-300">
                {localizeDigits(totalCount - completedCount, language)}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm flex items-center justify-center shrink-0">
              <ListTodo className="h-5 w-5" />
            </div>
          </div>
        </Card>
      </div>

      <SegmentedControl
        ariaLabel={t.common.filter}
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: t.common.all, count: totalCount },
          { value: 'pending', label: t.common.pending, count: totalCount - completedCount },
          { value: 'completed', label: t.common.completed, count: completedCount },
        ]}
      />

      <Card padded={false} className="overflow-hidden">
        {filteredTasks.length === 0 ? (
          <EmptyState
            icon={<BookOpenCheck className="h-5 w-5" />}
            title={totalCount === 0 ? t.planner.emptyTitle : t.common.noResults}
            description={totalCount === 0 ? t.planner.emptyDesc : t.common.noResultsDesc}
            actionLabel={t.planner.addTask}
            onAction={() => setModalOpen(true)}
          />
        ) : (
          <div className="divide-y divide-[#DDE4F0] dark:divide-[#273651]">
            {filteredTasks.map((task) => (
              <div
                key={task.id}
                className="flex items-start justify-between gap-3 sm:gap-4 px-4 sm:px-5 py-4 hover:bg-[#F5F8FD] dark:hover:bg-[#19243A] transition-colors duration-150"
              >
                <button
                  type="button"
                  onClick={() => toggleTask(task.id)}
                  className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer"
                >
                  <span className="mt-0.5 shrink-0 text-[#475569] dark:text-[#94A3B8]">
                    {task.completed ? (
                      <span className="h-5 w-5 rounded-md bg-emerald-600 text-white flex items-center justify-center">
                        <Check className="h-3.5 w-3.5" strokeWidth={2.75} />
                      </span>
                    ) : (
                      <Square className="h-5 w-5 hover:text-emerald-600 transition-colors" strokeWidth={1.75} />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[15px] font-semibold leading-[1.55] break-words ${
                        task.completed
                          ? 'line-through text-[#64748B] dark:text-[#7E90A8]'
                          : 'text-[#0F172A] dark:text-[#F8FAFC]'
                      }`}
                    >
                      {task.title}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#334155] dark:text-[#CBD5E1] leading-[1.5]">
                      <span>{task.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatDateBD(task.dueDate, language)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {localizeDigits(task.durationMinutes, language)}
                        {t.common.minutesShort}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${priorityColor(task.priority)}`}>
                        {t.priorities[task.priority]}
                      </span>
                      {task.origin === 'sample' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#475569] dark:text-[#94A3B8]">
                            {t.common.sampleLabel}
                          </span>
                        </>
                      )}
                    </div>
                    {task.notes && (
                      <p className="mt-1.5 text-[13px] text-[#475569] dark:text-[#94A3B8] leading-[1.6]">
                        {task.notes}
                      </p>
                    )}
                  </div>
                </button>

                <Button
                  variant="danger"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  onClick={() => deleteTask(task.id)}
                  aria-label={t.common.delete}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <SampleNotice hasSampleItems={data.studyTasks.some((s) => s.origin === 'sample')} />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={t.planner.addTask}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button variant="primary" type="submit" form="study-task-form">
              {t.common.save}
            </Button>
          </>
        }
      >
        <form id="study-task-form" onSubmit={handleAdd} className="space-y-4">
          <Field htmlFor="task-title" label={t.common.title}>
            <Input
              id="task-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field htmlFor="task-subject" label={t.planner.subject}>
              <Input
                id="task-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="React / SQL / Aptitude"
              />
            </Field>
            <Field htmlFor="task-due" label={t.planner.dueDate}>
              <Input
                id="task-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field htmlFor="task-duration" label={t.planner.duration}>
              <Input
                id="task-duration"
                type="number"
                min={5}
                max={480}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
              />
            </Field>
            <Field htmlFor="task-priority" label={t.planner.priority}>
              <Select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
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
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
