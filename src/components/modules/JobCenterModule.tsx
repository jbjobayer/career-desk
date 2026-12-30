import React, { useMemo, useState } from 'react';
import { Briefcase, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { JobApplication, JobCategory, JobStage } from '../../types/career';
import { createRecordId } from '../../services/careerService';
import { formatDateBD, formatDeadlineCountdown, getDaysRemaining } from '../../utils/formatters';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Field, Input, Select, Textarea } from '../ui/Input';
import { SegmentedControl } from '../ui/SegmentedControl';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { SampleNotice } from '../ui/SampleNotice';

const STAGES: JobStage[] = ['saved', 'applied', 'screening', 'interview', 'offer', 'rejected'];
const CATEGORIES: JobCategory[] = [
  'bcs',
  'government',
  'bank',
  'ntrca',
  'primary',
  'operator',
  'other',
];

function stageBadgeClass(stage: JobStage): string {
  switch (stage) {
    case 'offer':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/35';
    case 'interview':
      return 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-200 dark:border-orange-500/35';
    case 'screening':
      return 'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-500/20 dark:text-purple-200 dark:border-purple-500/35';
    case 'applied':
      return 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-500/20 dark:text-blue-200 dark:border-blue-500/35';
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

function deadlineBadgeClass(deadline: string | undefined): string {
  const days = getDaysRemaining(deadline, '2026-12-30');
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
  stage: 'applied',
  appliedDate: new Date().toISOString().slice(0, 10),
  deadline: '',
  salaryRange: '',
  source: '',
  notes: '',
});

export function JobCenterModule() {
  const { t, language, data, updateData } = useApp();
  const [stageFilter, setStageFilter] = useState<'all' | JobStage>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | JobCategory>('all');
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<JobFormState>(emptyForm());

  const filteredJobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.jobs.filter((job) => {
      if (stageFilter !== 'all' && job.stage !== stageFilter) return false;
      if (categoryFilter !== 'all' && job.jobCategory !== categoryFilter) return false;
      if (!q) return true;
      return (
        job.role.toLowerCase().includes(q) ||
        job.company.toLowerCase().includes(q) ||
        job.location.toLowerCase().includes(q) ||
        (job.grade ?? '').toLowerCase().includes(q)
      );
    });
  }, [data.jobs, stageFilter, categoryFilter, query]);

  const filterOptions = [
    { value: 'all' as const, label: t.common.all, count: data.jobs.length },
    ...STAGES.map((stage) => ({
      value: stage,
      label: t.stages[stage],
      count: data.jobs.filter((j) => j.stage === stage).length,
    })),
  ];

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm());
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
      appliedDate: job.appliedDate,
      deadline: job.deadline ?? '',
      salaryRange: job.salaryRange ?? '',
      source: job.source,
      notes: job.notes ?? '',
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.role.trim() || !form.company.trim()) return;
    const now = new Date().toISOString();

    if (editingId) {
      updateData((prev) => ({
        ...prev,
        jobs: prev.jobs.map((job) =>
          job.id === editingId
            ? {
                ...job,
                role: form.role.trim(),
                company: form.company.trim(),
                jobCategory: form.jobCategory,
                grade: form.grade.trim() || undefined,
                location: form.location.trim() || '—',
                workType: form.workType,
                stage: form.stage,
                appliedDate: form.appliedDate,
                deadline: form.deadline || undefined,
                salaryRange: form.salaryRange.trim() || undefined,
                source: form.source.trim() || 'অফিসিয়াল পোর্টাল',
                notes: form.notes.trim() || undefined,
                updatedAt: now,
              }
            : job,
        ),
      }));
    } else {
      const nextJob: JobApplication = {
        id: createRecordId('job'),
        origin: 'user',
        role: form.role.trim(),
        company: form.company.trim(),
        jobCategory: form.jobCategory,
        grade: form.grade.trim() || undefined,
        location: form.location.trim() || '—',
        workType: form.workType,
        stage: form.stage,
        appliedDate: form.appliedDate,
        deadline: form.deadline || undefined,
        salaryRange: form.salaryRange.trim() || undefined,
        source: form.source.trim() || 'অফিসিয়াল পোর্টাল',
        notes: form.notes.trim() || undefined,
        createdAt: now,
        updatedAt: now,
      };
      updateData((prev) => ({ ...prev, jobs: [nextJob, ...prev.jobs] }));
    }

    setModalOpen(false);
  };

  const handleStageChange = (id: string, stage: JobStage) => {
    updateData((prev) => ({
      ...prev,
      jobs: prev.jobs.map((job) =>
        job.id === id ? { ...job, stage, updatedAt: new Date().toISOString() } : job,
      ),
    }));
  };

  const handleDelete = (id: string) => {
    updateData((prev) => ({ ...prev, jobs: prev.jobs.filter((j) => j.id !== id) }));
  };

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="jobs"
        title={t.modules.jobs.title}
        subtitle={t.modules.jobs.subtitle}
        action={
          <Button variant="primary" onClick={openAdd}>
            <Plus className="h-4 w-4" />
            <span>{t.jobs.addJob}</span>
          </Button>
        }
        className="pb-1"
      />

      <SampleNotice hasSampleItems={data.jobs.some((j) => j.origin === 'sample')} disclaimer />

      {/* Search + Sector filter */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="relative sm:col-span-5 lg:col-span-4">
          <Search className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.search}
            className="pl-10 h-11 text-[14px]"
          />
        </div>

        <div className="sm:col-span-4 lg:col-span-3">
          <Select
            aria-label={t.jobs.jobCategory}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | JobCategory)}
          >
            <option value="all">{t.common.all} — {t.jobs.jobCategory}</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {t.jobCategories[cat]}
              </option>
            ))}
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
        {filteredJobs.length === 0 ? (
          <EmptyState
            icon={<Briefcase className="h-5 w-5" />}
            title={data.jobs.length === 0 ? t.jobs.emptyTitle : t.common.noResults}
            description={data.jobs.length === 0 ? t.jobs.emptyDesc : t.common.noResultsDesc}
            actionLabel={t.jobs.addJob}
            onAction={openAdd}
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
                              <span className="text-[#94A3B8]" aria-hidden="true">·</span>
                              <span className="text-[#475569] dark:text-[#94A3B8]">{job.location}</span>
                            </>
                          )}
                        </div>
                        {job.origin === 'sample' && (
                          <div className="mt-1 text-xs font-medium text-amber-800 dark:text-amber-300">
                            {t.common.sampleUnverifiedTag}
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
                        <select
                          aria-label={`${t.jobs.stage} — ${job.role}`}
                          value={job.stage}
                          onChange={(e) => handleStageChange(job.id, e.target.value as JobStage)}
                          className={`text-[12.5px] font-semibold px-2.5 py-1.5 rounded-lg border cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/35 transition-colors ${stageBadgeClass(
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
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="font-mono tabular-nums text-[13px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                          {formatDateBD(job.deadline, language)}
                        </div>
                        {job.deadline && (
                          <span
                            className={`mt-1 inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold leading-[1.4] ${deadlineBadgeClass(
                              job.deadline,
                            )}`}
                          >
                            {formatDeadlineCountdown(job.deadline, language)}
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
                            onClick={() => handleDelete(job.id)}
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
                        )}`}
                      >
                        {formatDeadlineCountdown(job.deadline, language)}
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
                    {job.origin === 'sample' && (
                      <p className="text-xs font-medium text-amber-800 dark:text-amber-300 leading-[1.5]">
                        {t.common.sampleUnverifiedTag}
                      </p>
                    )}
                  </div>

                  {/* Deadline date & salary meta */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#475569] dark:text-[#94A3B8] pt-0.5">
                    <span>
                      {t.jobs.deadline}:{' '}
                      <span className="font-mono tabular-nums font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatDateBD(job.deadline, language)}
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
                    <select
                      aria-label={`${t.jobs.stage} — ${job.role}`}
                      value={job.stage}
                      onChange={(e) => handleStageChange(job.id, e.target.value as JobStage)}
                      className={`min-h-[40px] text-[13px] font-semibold px-3 py-1.5 rounded-xl border cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/35 ${stageBadgeClass(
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

                    <div className="flex items-center gap-2 shrink-0">
                      <Button variant="secondary" size="sm" onClick={() => openEdit(job)}>
                        <Pencil className="h-3.5 w-3.5" />
                        <span>{t.common.edit}</span>
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => handleDelete(job.id)}>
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
        onClose={() => setModalOpen(false)}
        title={editingId ? t.jobs.editJob : t.jobs.addJob}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button variant="primary" type="submit" form="job-form">
              {t.common.save}
            </Button>
          </>
        }
      >
        <form id="job-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field htmlFor="job-role" label={t.jobs.role}>
              <Input
                id="job-role"
                required
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              />
            </Field>
            <Field htmlFor="job-company" label={t.jobs.company}>
              <Input
                id="job-company"
                required
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field htmlFor="job-category" label={t.jobs.jobCategory}>
              <Select
                id="job-category"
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
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="ঢাকা / সারা বাংলাদেশ"
              />
            </Field>
            <Field htmlFor="job-stage" label={t.jobs.stage}>
              <Select
                id="job-stage"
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
                value={form.appliedDate}
                onChange={(e) => setForm({ ...form, appliedDate: e.target.value })}
              />
            </Field>
            <Field htmlFor="job-deadline" label={t.jobs.deadline}>
              <Input
                id="job-deadline"
                type="date"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field htmlFor="job-salary" label={t.jobs.salaryRange}>
              <Input
                id="job-salary"
                value={form.salaryRange}
                onChange={(e) => setForm({ ...form, salaryRange: e.target.value })}
                placeholder="১১,০০০–২৬,৫৯০ টাকা"
              />
            </Field>
            <Field htmlFor="job-source" label={t.jobs.source}>
              <Input
                id="job-source"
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
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
