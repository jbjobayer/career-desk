import React, { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Plus, Square, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { CalendarReminder } from '../../types/career';
import { createRecordId } from '../../services/careerService';
import {
  formatDateBD,
  formatReadableDateBD,
  formatTimeBD,
  getTodayIsoDate,
  localizeDigits,
} from '../../utils/formatters';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field, Input, Select, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { SampleNotice } from '../ui/SampleNotice';
import { SectionHeader } from '../ui/SectionHeader';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatDateKey(year: number, month: number, day: number): string {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

function reminderTypeColor(type: CalendarReminder['type']): string {
  switch (type) {
    case 'interview':
      return 'text-orange-600 dark:text-orange-400';
    case 'deadline':
      return 'text-rose-600 dark:text-rose-400';
    case 'exam':
      return 'text-violet-600 dark:text-violet-400';
    case 'study':
      return 'text-emerald-600 dark:text-emerald-400';
    default:
      return 'text-[#334155] dark:text-[#CBD5E1]';
  }
}

export function CalendarModule() {
  const { t, language, data, updateData } = useApp();
  const todayIso = getTodayIsoDate();
  const initialDate = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(selectedDate);
  const [time, setTime] = useState('10:00');
  const [type, setType] = useState<CalendarReminder['type']>('exam');
  const [details, setDetails] = useState('');

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDay; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const reminderDates = useMemo(() => {
    return new Set(data.reminders.map((r) => r.date));
  }, [data.reminders]);

  const selectedDayReminders = useMemo(() => {
    return data.reminders
      .filter((r) => r.date === selectedDate)
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [data.reminders, selectedDate]);

  const upcomingReminders = useMemo(() => {
    return [...data.reminders].sort((a, b) =>
      `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`),
    );
  }, [data.reminders]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const openAddModal = () => {
    setDate(selectedDate);
    setModalOpen(true);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = new Date().toISOString();
    const rem: CalendarReminder = {
      id: createRecordId('rem'),
      origin: 'user',
      title: title.trim(),
      date,
      time,
      type,
      completed: false,
      details: details.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    updateData((prev) => ({ ...prev, reminders: [...prev.reminders, rem] }));
    setSelectedDate(date);
    setTitle('');
    setDetails('');
    setModalOpen(false);
  };

  const toggleReminder = (id: string) => {
    updateData((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) =>
        r.id === id ? { ...r, completed: !r.completed } : r,
      ),
    }));
  };

  const deleteReminder = (id: string) => {
    updateData((prev) => ({
      ...prev,
      reminders: prev.reminders.filter((r) => r.id !== id),
    }));
  };

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="calendar"
        title={t.modules.calendar.title}
        subtitle={t.modules.calendar.subtitle}
        action={
          <Button variant="primary" onClick={openAddModal}>
            <Plus className="h-4 w-4" />
            <span>{t.calendar.addReminder}</span>
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Monthly calendar grid */}
        <Card className="lg:col-span-7 space-y-4 min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F9]">
              {t.calendar.monthNames[viewMonth]} {localizeDigits(viewYear, language)}
            </h2>
            <div className="flex items-center gap-1">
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
                className="py-1.5 text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] leading-[1.45]"
              >
                {d}
              </div>
            ))}

            {calendarCells.map((day, idx) => {
              if (!day) return <div key={`empty-${idx}`} className="h-10 sm:h-11" />;
              const dateKey = formatDateKey(viewYear, viewMonth, day);
              const isSelected = dateKey === selectedDate;
              const isToday = dateKey === todayIso;
              const hasEvent = reminderDates.has(dateKey);

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => setSelectedDate(dateKey)}
                  className={`h-10 sm:h-11 rounded-xl flex flex-col items-center justify-center text-xs sm:text-sm font-mono tabular-nums transition-all duration-150 cursor-pointer ${
                    isSelected
                      ? 'bg-[#2563EB] dark:bg-blue-500 text-white font-semibold shadow-xs'
                      : isToday
                        ? 'bg-blue-50 dark:bg-blue-500/15 text-[#2563EB] dark:text-blue-300 font-bold border border-blue-200 dark:border-blue-500/35'
                        : 'text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5FB] dark:hover:bg-[#19243A]'
                  }`}
                >
                  <span>{localizeDigits(day, language)}</span>
                  {hasEvent && (
                    <span
                      className={`mt-0.5 h-1 w-4 rounded-full ${
                        isSelected ? 'bg-white/90' : 'bg-orange-500 dark:bg-orange-400'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </Card>

        {/* Selected day panel */}
        <Card padded={false} className="lg:col-span-5 overflow-hidden min-w-0">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#DCE4F0] dark:border-[#24324B] flex items-center justify-between gap-2">
            <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] truncate">
              {t.calendar.selectedDay}
            </h2>
            <span className="text-xs font-semibold font-mono tabular-nums text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap shrink-0">
              {formatReadableDateBD(selectedDate, language)}
            </span>
          </div>

          {selectedDayReminders.length === 0 ? (
            <div className="px-5 py-10 text-center space-y-3">
              <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1] leading-[1.6]">
                {t.calendar.noRemindersOnDay}
              </p>
              <Button variant="secondary" size="sm" onClick={openAddModal}>
                {t.calendar.addReminder}
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-[#DCE4F0] dark:divide-[#24324B]">
              {selectedDayReminders.map((rem) => (
                <div key={rem.id} className="px-4 sm:px-5 py-4 flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => toggleReminder(rem.id)}
                    className="mt-0.5 shrink-0 text-[#475569] dark:text-[#94A3B8] cursor-pointer"
                    aria-label={rem.title}
                  >
                    {rem.completed ? (
                      <Check className="h-[18px] w-[18px] text-emerald-600 dark:text-emerald-400" strokeWidth={2.5} />
                    ) : (
                      <Square className="h-[18px] w-[18px]" strokeWidth={1.75} />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[15px] font-semibold leading-[1.5] break-words ${
                        rem.completed
                          ? 'line-through text-[#64748B] dark:text-[#7E90A8]'
                          : 'text-[#0F172A] dark:text-[#F8FAFC]'
                      }`}
                    >
                      {rem.title}
                    </p>
                    <p className="mt-1 text-[13px] text-[#475569] dark:text-[#CBD5E1] leading-[1.5]">
                      <span>{formatTimeBD(rem.time, language)}</span> ·{' '}
                      <span className={`font-semibold ${reminderTypeColor(rem.type)}`}>
                        {t.reminderTypes[rem.type]}
                      </span>
                    </p>
                    {rem.details && (
                      <p className="mt-1 text-[13px] text-[#64748B] dark:text-[#94A3B8] leading-[1.55]">
                        {rem.details}
                      </p>
                    )}
                  </div>
                  <Button
                    variant="danger"
                    size="icon"
                    className="h-9 w-9 shrink-0"
                    onClick={() => deleteReminder(rem.id)}
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Full upcoming reminders list */}
      <Card padded={false} className="overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#DCE4F0] dark:border-[#24324B]">
          <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
            {t.calendar.upcomingList}
          </h2>
        </div>

        <div className="divide-y divide-[#DCE4F0] dark:divide-[#24324B]">
          {upcomingReminders.map((rem) => (
            <div
              key={rem.id}
              className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4 hover:bg-[#F6F8FC] dark:hover:bg-[#19243A] transition-colors duration-150"
            >
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => toggleReminder(rem.id)}
                  className="mt-0.5 sm:mt-0 shrink-0 text-[#475569] dark:text-[#94A3B8] cursor-pointer"
                >
                  {rem.completed ? (
                    <Check className="h-[18px] w-[18px] text-emerald-600 dark:text-emerald-400" strokeWidth={2.5} />
                  ) : (
                    <Square className="h-[18px] w-[18px]" strokeWidth={1.75} />
                  )}
                </button>
                <div className="min-w-0">
                  <p
                    className={`text-[15px] font-semibold leading-[1.5] break-words ${
                      rem.completed
                        ? 'line-through text-[#64748B] dark:text-[#7E90A8]'
                        : 'text-[#0F172A] dark:text-[#F8FAFC]'
                    }`}
                  >
                    {rem.title}
                  </p>
                  <p className={`text-[13px] font-medium leading-[1.5] ${reminderTypeColor(rem.type)}`}>
                    {t.reminderTypes[rem.type]}
                    {rem.origin === 'sample' ? (
                      <span className="text-[#64748B] dark:text-[#94A3B8] font-normal">
                        {' '}
                        · {t.common.sampleLabel}
                      </span>
                    ) : null}
                  </p>
                </div>
              </div>
              <div className="pl-7 sm:pl-0 sm:text-right font-mono tabular-nums text-[13px] text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap shrink-0">
                {formatDateBD(rem.date, language)} ·{' '}
                <span className="font-sans">{formatTimeBD(rem.time, language)}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <SampleNotice hasSampleItems={data.reminders.some((r) => r.origin === 'sample')} />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={t.calendar.addReminder}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button variant="primary" type="submit" form="reminder-form">
              {t.common.save}
            </Button>
          </>
        }
      >
        <form id="reminder-form" onSubmit={handleAdd} className="space-y-4">
          <Field htmlFor="rem-title" label={t.calendar.reminderTitle}>
            <Input
              id="rem-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field htmlFor="rem-date" label={t.common.date}>
              <Input
                id="rem-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
            <Field htmlFor="rem-time" label={t.calendar.time}>
              <Input
                id="rem-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </Field>
            <Field htmlFor="rem-type" label={t.calendar.type}>
              <Select
                id="rem-type"
                value={type}
                onChange={(e) => setType(e.target.value as CalendarReminder['type'])}
              >
                <option value="interview">{t.reminderTypes.interview}</option>
                <option value="exam">{t.reminderTypes.exam}</option>
                <option value="deadline">{t.reminderTypes.deadline}</option>
                <option value="study">{t.reminderTypes.study}</option>
                <option value="personal">{t.reminderTypes.personal}</option>
              </Select>
            </Field>
          </div>
          <Field htmlFor="rem-details" label={t.common.notes}>
            <Textarea
              id="rem-details"
              rows={2}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
