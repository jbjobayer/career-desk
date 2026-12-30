import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useJobs } from '../../context/JobsContext';
import type { JobApplication, JobCategory, JobStage } from '../../types/career';
import {
  formatDateBD,
  formatDeadlineCountdown,
  getDaysRemaining,
  getTodayIsoDate,
} from '../../utils/formatters';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Field, Input, Select, Textarea } from '../ui/Input';
import { SegmentedControl } from '../ui/SegmentedControl';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';

const STAGES: JobStage[] = [
  'not_applied',
  'in_progress',
  'applied',
  'waiting_exam',
  'exam_attended',
  'selected',
  'rejected',
];

const CATEGORIES: JobCategory[] = [
  'bcs',
  'government',
  'bank',
  'ntrca',
  'primary',
  'operator',
  'other',
];

type SortOption = 'deadline_asc' | 'deadline_desc' | 'newest';

function stageBadgeClass(stage: JobStage): string {
  switch (stage) {
    case 'selected':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/35';
    case 'exam_attended':
      return 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-200 dark:border-orange-500/35';
    case 'waiting_exam':
      return 'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-500/20 dark:text-purple-200 dark:border-purple-500/35';
    case 'applied':
      return 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-500/20 dark:text-blue-200 dark:border-blue-500/35';
    case 'in_progress':
      return 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-500/35';
    case 'rejected':
      return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/35';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/20 dark:text-slate-200 dark:border-slate-500/35';
  }
}

function categoryBadgeClass(category: JobCategory): string {
  switch (category) {
    case 'bcs':
      return 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300';
    case 'government':
      return 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300';
    case 'bank':
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
    case 'ntrca':
      return 'bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300';
    case 'primary':
      return 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300';
    case 'operator':
      return 'bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300';
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300';
  }
}

function deadlineBadgeClass(deadline: string | undefined, todayIso: string): string {
  const days = getDaysRemaining(deadline, todayIso);
  if (days === null) return 'text-[#475569] dark:text-[#94A3B8]';
  if (days < 0) return 'bg-slate-100 text-slate-600 dark:bg-slate-500/20 dark:text-slate-300';
  if (days <= 3) return 'bg-rose-50 text-rose-700 border border-rose-200/90 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/35';
  if (days <= 10) return 'bg-orange-50 text-orange-700 border border-orange-200/90 dark:bg-orange-500/20 dark:text-orange-200 dark:border-orange-500/35';
  return 'bg-emerald-50 text-emerald-700 border border-emerald-200/90 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/35';
}

interface JobFormState {
  role: string;
  company: string;
  jobCategory: JobCategory;
  grade: string;
  location: string;
  workType: 'remote' | 'hybrid' | 'onsite';
  stage: JobStage;
  appliedDate: string;
  deadline: string;
  salaryRange: string;
  source: string;
  notes: string;
}

const emptyForm = (): JobFormState => ({
  role: '',
  company: '',
  jobCategory: 'government',
  grade: '',
  location: '',
  workType: 'onsite',
  stage: 'not_applied',
  appliedDate: '',
  deadline: '',
  salaryRange: '',
  source: '',
  notes: '',
});

export function JobCenterModule() {
  const { t, language } = useApp();
  const {
    jobs,
    isLoading,
    error,
    missingTable,
    refreshJobs,
    addJob,
    editJob,
    changeJobStatus,
    removeJob,
  } = useJobs();

  const todayIso = getTodayIsoDate();

  const [stageFilter, setStageFilter] = useState<'all' | JobStage>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | JobCategory>('all');
  const [sortBy, setSortBy] = useState<SortOption>('deadline_asc');
  const [query, setQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<JobFormState>(emptyForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<JobApplication | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const showSuccess = (message: string) => {
    setActionError(null);
    setActionSuccess(message);
    window.setTimeout(() => {
      setActionSuccess((current) => (current === message ? null : current));
    }, 3500);
  };

  const filteredJobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = jobs.filter((job) => {
      if (stageFilter !== 'all' && job.stage !== stageFilter) return false;
      if (categoryFilter !== 'all' && job.jobCategory !== categoryFilter) return false;
      if (!q) return true;
      return (
        job.role.toLowerCase().includes(q) ||
        job.company.toLowerCase().includes(q) ||
        job.location.toLowerCase().includes(q) ||
        (job.grade ?? '').toLowerCase().includes(q) ||
        (job.source ?? '').toLowerCase().includes(q) ||
        (job.notes ?? '').toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'newest') {
        return b.createdAt.localeCompare(a.createdAt);
      }
      const aHas = Boolean(a.deadline);
      const bHas = Boolean(b.deadline);
      if (aHas && bHas) {
        const cmp = (a.deadline ?? '').localeCompare(b.deadline ?? '');
        if (cmp !== 0) return sortBy === 'deadline_asc' ? cmp : -cmp;
      } else if (aHas !== bHas) {
        return aHas ? -1 : 1;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [jobs, stageFilter, categoryFilter, query, sortBy]);

  const filterOptions = [
    { value: 'all' as const, label: t.common.all, count: jobs.length },
    ...STAGES.map((stage) => ({
      value: stage,
      label: t.stages[stage],
      count: jobs.filter((j) => j.stage === stage).length,
    })),
  ];

  const hasActiveFilters =
    stageFilter !== 'all' || categoryFilter !== 'all' || query.trim().length > 0;

  const resetFilters = () => {
    setStageFilter('all');
    setCategoryFilter('all');
    setQuery('');
    setSortBy('deadline_asc');
  };

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm());
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (job: JobApplication) => {
    setEditingId(job.id);
    setForm({
      role: job.role,
      company: job.company,
      jobCategory: job.jobCategory,
      grade: job.grade ?? '',
      location: job.location,
      workType: job.workType,
      stage: job.stage,
      appliedDate: job.appliedDate ?? '',
      deadline: job.deadline ?? '',
      salaryRange: job.salaryRange ?? '',
      source: job.source,
      notes: job.notes ?? '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.role.trim()) {
      setFormError(t.jobs.roleRequired);
      return;
    }
    if (!form.company.trim()) {
      setFormError(t.jobs.companyRequired);
      return;
    }

    setSaving(true);
    const payload = {
      role: form.role.trim(),
      company: form.company.trim(),
      jobCategory: form.jobCategory,
      grade: form.grade.trim(),
      location: form.location.trim(),
      workType: form.workType,
      stage: form.stage,
      appliedDate: form.appliedDate.trim() || undefined,
      deadline: form.deadline.trim() || undefined,
      salaryRange: form.salaryRange.trim(),
      source: form.source.trim(),
      notes: form.notes.trim(),
    };

    const result = editingId ? await editJob(editingId, payload) : await addJob(payload);
    setSaving(false);

    if (result.error) {
      setFormError(result.error);
      return;
    }

    setModalOpen(false);
    showSuccess(editingId ? t.jobs.updatedSuccess : t.jobs.createdSuccess);
  };

  const handleStageChange = async (id: string, stage: JobStage) => {
    setActionError(null);
    setUpdatingStatusId(id);
    const result = await changeJobStatus(id, stage);
    setUpdatingStatusId(null);

    if (result.error) {
      setActionError(result.error);
      return;
    }
    showSuccess(t.jobs.statusUpdatedSuccess);
  };

  const openDeleteConfirm = (job: JobApplication) => {
    setDeleteError(null);
    setDeleteTarget(job);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    const result = await removeJob(deleteTarget.id);
    setDeleting(false);

    if (result.error) {
      setDeleteError(result.error);
      return;
    }

    setDeleteTarget(null);
    showSuccess(t.jobs.deletedSuccess);
  };

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="jobs"
        title={t.modules.jobs.title}
        subtitle={t.modules.jobs.subtitle}
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="icon"
              onClick={() => void refreshJobs()}
              disabled={isLoading}
              aria-label={t.jobs.retry}
              title={t.jobs.retry}
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            </Button>
            <Button variant="primary" onClick={openAdd} disabled={missingTable}>
              <Plus className="h-4 w-4" />
              <span>{t.jobs.addJob}</span>
            </Button>
          </div>
        }
        className="pb-1"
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
                  {t.jobs.missingTableTitle}
                </p>
              )}
              <p className="break-words">{error}</p>
              {missingTable && (
                <p className="text-xs text-rose-800 dark:text-rose-200/90 break-words">
                  {t.jobs.missingTableHint}
                </p>
              )}
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void refreshJobs()}
            className="shrink-0 self-start"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{t.jobs.retry}</span>
          </Button>
        </div>
      )}

      {/* Action feedback alerts */}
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

      {/* Search + Sector filter + Deadline sort */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="relative sm:col-span-5 lg:col-span-5">
          <Search className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.search}
            className="pl-10 h-11 text-[14px]"
          />
        </div>

        <div className="sm:col-span-4 lg:col-span-4">
          <Select
            aria-label={t.jobs.jobCategory}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | JobCategory)}
          >
            <option value="all">
              {t.common.all} — {t.jobs.jobCategory}
            </option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {t.jobCategories[cat]}
              </option>
            ))}
          </Select>
        </div>

        <div className="sm:col-span-3 lg:col-span-3">
          <Select
            aria-label={t.jobs.sortBy}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
          >
            <option value="deadline_asc">{t.jobs.sortDeadlineAsc}</option>
            <option value="deadline_desc">{t.jobs.sortDeadlineDesc}</option>
            <option value="newest">{t.jobs.sortNewest}</option>
          </Select>
        </div>
      </div>

      {/* Stage filter bar (scrollable internally so mobile page never overflows) */}
      <SegmentedControl
        ariaLabel={t.jobs.stage}
        options={filterOptions}
        value={stageFilter}
        onChange={setStageFilter}
      />

      {/* Applications table / mobile stacked list */}
      <Card padded={false} className="overflow-hidden">
        {isLoading ? (
          <div className="py-14 px-5 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-blue-600 dark:text-blue-400" />
            <p className="text-[14px] font-medium text-[#334155] dark:text-[#CBD5E1]">
              {t.jobs.loadingJobs}
            </p>
          </div>
        ) : filteredJobs.length === 0 ? (
          <EmptyState
            icon={<Briefcase className="h-5 w-5" />}
            title={jobs.length === 0 ? t.jobs.emptyTitle : t.common.noResults}
            description={jobs.length === 0 ? t.jobs.emptyDesc : t.common.noResultsDesc}
            actionLabel={jobs.length === 0 ? t.jobs.addJob : hasActiveFilters ? t.jobs.resetFilters : t.jobs.addJob}
            onAction={jobs.length === 0 ? (missingTable ? undefined : openAdd) : hasActiveFilters ? resetFilters : openAdd}
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#DDE4F0] dark:border-[#273651] bg-[#F5F8FD] dark:bg-[#0E1626]/80 text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    <th className="py-3.5 px-5">{t.jobs.role}</th>
                    <th className="py-3.5 px-4">{t.jobs.jobCategory}</th>
                    <th className="py-3.5 px-4">{t.jobs.stage}</th>
                    <th className="py-3.5 px-4">{t.jobs.deadline}</th>
                    <th className="py-3.5 px-4 text-right">{t.jobs.salaryRange}</th>
                    <th className="py-3.5 px-5 text-right">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E9F2] dark:divide-[#273651]">
                  {filteredJobs.map((job) => (
                    <tr
                      key={job.id}
                      className="hover:bg-[#F5F8FE] dark:hover:bg-[#19243A] transition-colors duration-150"
                    >
                      <td className="py-4 px-5 max-w-[320px]">
                        <div className="text-[15px] font-semibold leading-[1.55] text-[#0F172A] dark:text-[#F8FAFC]">
                          {job.role}
                        </div>
                        <div className="mt-1 text-[13px] leading-[1.5] text-[#334155] dark:text-[#CBD5E1] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>{job.company}</span>
                          {job.location && (
                            <>
                              <span className="text-[#94A3B8]" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-[#475569] dark:text-[#94A3B8]">
                                {job.location}
                              </span>
                            </>
                          )}
                        </div>
                        {job.source && (
                          <div className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
                            {job.source}
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-4 text-[13px] whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg font-semibold leading-[1.35] ${categoryBadgeClass(
                            job.jobCategory,
                          )}`}
                        >
                          {t.jobCategories[job.jobCategory]}
                        </span>
                        {job.grade && (
                          <div className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8]">
                            {job.grade}
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <select
                            aria-label={`${t.jobs.stage} — ${job.role}`}
                            value={job.stage}
                            disabled={updatingStatusId === job.id}
                            onChange={(e) =>
                              void handleStageChange(job.id, e.target.value as JobStage)
                            }
                            className={`text-[12.5px] font-semibold px-2.5 py-1.5 rounded-lg border cursor-pointer disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-500/35 transition-colors ${stageBadgeClass(
                              job.stage,
                            )}`}
                          >
                            {STAGES.map((stage) => (
                              <option
                                key={stage}
                                value={stage}
                                className="bg-white text-[#0F172A] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
                              >
                                {t.stages[stage]}
                              </option>
                            ))}
                          </select>
                          {updatingStatusId === job.id && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 dark:text-blue-400" />
                          )}
                        </div>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="font-mono tabular-nums text-[13px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                          {job.deadline ? formatDateBD(job.deadline, language) : t.jobs.noDeadline}
                        </div>
                        {job.deadline && (
                          <span
                            className={`mt-1 inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold leading-[1.4] ${deadlineBadgeClass(
                              job.deadline,
                              todayIso,
                            )}`}
                          >
                            {formatDeadlineCountdown(job.deadline, language, todayIso)}
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-4 text-[13px] font-medium tabular-nums text-[#334155] dark:text-[#CBD5E1] text-right whitespace-nowrap">
                        {job.salaryRange || '—'}
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="icon"
                            className="h-9 w-9"
                            onClick={() => openEdit(job)}
                            aria-label={t.common.edit}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="danger"
                            size="icon"
                            className="h-9 w-9"
                            onClick={() => openDeleteConfirm(job)}
                            aria-label={t.common.delete}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked circular cards */}
            <div className="md:hidden divide-y divide-[#DDE4F0] dark:divide-[#273651]">
              {filteredJobs.map((job) => (
                <div key={job.id} className="p-4 sm:p-5 space-y-3 min-w-0">
                  {/* Sector & deadline countdown row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold leading-[1.4] ${categoryBadgeClass(
                        job.jobCategory,
                      )}`}
                    >
                      {t.jobCategories[job.jobCategory]}
                      {job.grade ? ` · ${job.grade}` : ''}
                    </span>

                    {job.deadline && (
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold leading-[1.4] whitespace-nowrap ${deadlineBadgeClass(
                          job.deadline,
                          todayIso,
                        )}`}
                      >
                        {formatDeadlineCountdown(job.deadline, language, todayIso)}
                      </span>
                    )}
                  </div>

                  {/* Role & organization hierarchy */}
                  <div className="space-y-1">
                    <h3 className="text-[16px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.55] break-words">
                      {job.role}
                    </h3>
                    <p className="text-[13.5px] text-[#334155] dark:text-[#CBD5E1] leading-[1.55] break-words">
                      {job.company}
                      {job.location ? ` · ${job.location}` : ''}
                    </p>
                    {job.source && (
                      <p className="text-xs text-[#475569] dark:text-[#94A3B8] leading-[1.5]">
                        {job.source}
                      </p>
                    )}
                  </div>

                  {/* Deadline date & salary meta */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#475569] dark:text-[#94A3B8] pt-0.5">
                    <span>
                      {t.jobs.deadline}:{' '}
                      <span className="font-mono tabular-nums font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {job.deadline ? formatDateBD(job.deadline, language) : t.jobs.noDeadline}
                      </span>
                    </span>
                    {job.salaryRange && (
                      <span className="font-medium text-[#334155] dark:text-[#CBD5E1]">
                        {job.salaryRange}
                      </span>
                    )}
                  </div>

                  {/* Interactive status + Edit/Delete buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#EDF1F8] dark:border-[#1E2A40]">
                    <div className="inline-flex items-center gap-1.5">
                      <select
                        aria-label={`${t.jobs.stage} — ${job.role}`}
                        value={job.stage}
                        disabled={updatingStatusId === job.id}
                        onChange={(e) =>
                          void handleStageChange(job.id, e.target.value as JobStage)
                        }
                        className={`min-h-[40px] text-[13px] font-semibold px-3 py-1.5 rounded-xl border cursor-pointer disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-500/35 ${stageBadgeClass(
                          job.stage,
                        )}`}
                      >
                        {STAGES.map((stage) => (
                          <option
                            key={stage}
                            value={stage}
                            className="bg-white text-[#0F172A] dark:bg-[#131C2E] dark:text-[#F8FAFC]"
                          >
                            {t.stages[stage]}
                          </option>
                        ))}
                      </select>
                      {updatingStatusId === job.id && (
                        <Loader2 className="h-4 w-4 animate-spin text-blue-600 dark:text-blue-400" />
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button variant="secondary" size="sm" onClick={() => openEdit(job)}>
                        <Pencil className="h-3.5 w-3.5" />
                        <span>{t.common.edit}</span>
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => openDeleteConfirm(job)}>
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.common.delete}</span>
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          if (!saving) setModalOpen(false);
        }}
        title={editingId ? t.jobs.editJob : t.jobs.addJob}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              {t.common.cancel}
            </Button>
            <Button variant="primary" type="submit" form="job-form" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{saving ? t.jobs.savingJob : t.common.save}</span>
            </Button>
          </>
        }
      >
        <form id="job-form" onSubmit={(e) => void handleSave(e)} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-2.5 text-[13px] font-medium text-rose-900 dark:text-rose-100 flex items-start gap-2 leading-[1.55]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field htmlFor="job-role" label={t.jobs.role}>
              <Input
                id="job-role"
                required
                disabled={saving}
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              />
            </Field>
            <Field htmlFor="job-company" label={t.jobs.company}>
              <Input
                id="job-company"
                required
                disabled={saving}
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field htmlFor="job-category" label={t.jobs.jobCategory}>
              <Select
                id="job-category"
                disabled={saving}
                value={form.jobCategory}
                onChange={(e) =>
                  setForm({ ...form, jobCategory: e.target.value as JobCategory })
                }
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {t.jobCategories[cat]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field htmlFor="job-grade" label={t.jobs.grade}>
              <Input
                id="job-grade"
                disabled={saving}
                value={form.grade}
                onChange={(e) => setForm({ ...form, grade: e.target.value })}
                placeholder="গ্রেড-৯ / গ্রেড-১৩"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field htmlFor="job-location" label={t.jobs.location}>
              <Input
                id="job-location"
                disabled={saving}
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="ঢাকা / সারা বাংলাদেশ"
              />
            </Field>
            <Field htmlFor="job-stage" label={t.jobs.stage}>
              <Select
                id="job-stage"
                disabled={saving}
                value={form.stage}
                onChange={(e) => setForm({ ...form, stage: e.target.value as JobStage })}
              >
                {STAGES.map((stage) => (
                  <option key={stage} value={stage}>
                    {t.stages[stage]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field htmlFor="job-applied" label={t.jobs.appliedDate}>
              <Input
                id="job-applied"
                type="date"
                disabled={saving}
                value={form.appliedDate}
                onChange={(e) => setForm({ ...form, appliedDate: e.target.value })}
              />
            </Field>
            <Field htmlFor="job-deadline" label={t.jobs.deadline}>
              <Input
                id="job-deadline"
                type="date"
                disabled={saving}
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field htmlFor="job-salary" label={t.jobs.salaryRange}>
              <Input
                id="job-salary"
                disabled={saving}
                value={form.salaryRange}
                onChange={(e) => setForm({ ...form, salaryRange: e.target.value })}
                placeholder="১১,০০০–২৬,৫৯০ টাকা"
              />
            </Field>
            <Field htmlFor="job-source" label={t.jobs.source}>
              <Input
                id="job-source"
                disabled={saving}
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
                placeholder="অফিসিয়াল পোর্টাল / পত্রিকা"
              />
            </Field>
          </div>

          <Field htmlFor="job-notes" label={t.common.notes}>
            <Textarea
              id="job-notes"
              rows={3}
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
        title={t.jobs.deleteConfirmTitle}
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
            <Button
              variant="danger"
              onClick={() => void confirmDelete()}
              disabled={deleting}
            >
              {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{deleting ? t.jobs.deletingJob : t.common.delete}</span>
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-[14px] text-[#334155] dark:text-[#CBD5E1] leading-[1.6]">
          <p>{t.jobs.deleteConfirmDesc}</p>
          {deleteTarget && (
            <div className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-[#F8FAFE] dark:bg-[#0E1626] p-3">
              <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{deleteTarget.role}</p>
              <p className="text-[13px] text-[#475569] dark:text-[#94A3B8]">
                {deleteTarget.company}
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
