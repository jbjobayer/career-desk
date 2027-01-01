import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BookmarkPlus,
  Briefcase,
  Building2,
  Calendar,
  ExternalLink,
  Eye,
  Filter,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useJobs } from '../../context/JobsContext';
import {
  DEFAULT_JOB_NOTIFICATION_PREFS,
  fetchJobNotificationPrefs,
  fetchPublicJobCirculars,
  fetchUserJobNotifications,
  markJobNotificationRead,
  saveJobNotificationPrefs,
} from '../../services/jobCollectorService';
import type {
  CircularCategory,
  JobApplication,
  JobCategory,
  JobCircular,
  JobNotification,
  JobNotificationPreferences,
  JobStage,
} from '../../types/career';
import {
  formatDateBD,
  formatDeadlineCountdown,
  getDaysRemaining,
  getTodayIsoDate,
  localizeDigits,
} from '../../utils/formatters';
import { AdminJobCollectionDashboard } from '../jobs/AdminJobCollectionDashboard';
import {
  BD_DIVISIONS,
  CIRCULAR_CATEGORY_LIST,
  EDUCATION_FILTER_OPTIONS,
  getCircularCategoryBadgeClass,
  getCircularCategoryLabel,
  getOrgMonogram,
  getVerificationStatusClass,
  getVerificationStatusLabel,
  isCircularNew,
  isSafeHttpUrl,
  mapCircularCategoryToTrackerCategory,
} from '../jobs/circularConstants';
import { JobCircularDetailModal } from '../jobs/JobCircularDetailModal';
import { JobNotificationsPanel } from '../jobs/JobNotificationsPanel';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState } from '../ui/EmptyState';
import { Field, Input, Select, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { SearchInput } from '../ui/SearchInput';
import { SectionHeader } from '../ui/SectionHeader';
import { SegmentedControl } from '../ui/SegmentedControl';
import { CardSkeleton } from '../ui/Skeleton';
import { StateNotice } from '../ui/StateNotice';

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
type JobCenterMainTab = 'circulars' | 'tracker' | 'admin';

function stageBadgeClass(stage: JobStage): string {
  switch (stage) {
    case 'selected':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/35';
    case 'exam_attended':
      return 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-200 dark:border-orange-500/35';
    case 'waiting_exam':
      return 'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-500/20 dark:text-violet-200 dark:border-violet-500/35';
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
      return 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300';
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
  if (days <= 3)
    return 'bg-rose-50 text-rose-700 border border-rose-200/90 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/35';
  if (days <= 10)
    return 'bg-orange-50 text-orange-700 border border-orange-200/90 dark:bg-orange-500/20 dark:text-orange-200 dark:border-orange-500/35';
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
  const isBn = language === 'bn';
  const { user, isConfigured } = useAuth();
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

  // Main Sub-Module Tab
  const [mainTab, setMainTab] = useState<JobCenterMainTab>('circulars');

  // --- AUTOMATIC JOB CIRCULARS STATE ---
  const [circulars, setCirculars] = useState<JobCircular[]>([]);
  const [circularsLoading, setCircularsLoading] = useState(false);
  const [circularsError, setCircularsError] = useState<string | null>(null);
  const [circularsMissingSchema, setCircularsMissingSchema] = useState(false);

  const [circularStatusTab, setCircularStatusTab] = useState<'published' | 'expired'>('published');
  const [circCategory, setCircCategory] = useState<'all' | CircularCategory>('all');
  const [circQuery, setCircQuery] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [filterJobType, setFilterJobType] = useState('');
  const [filterEducation, setFilterEducation] = useState('');
  const [filterOrg, setFilterOrg] = useState('');
  const [filterDivision, setFilterDivision] = useState('');
  const [filterDistrict, setFilterDistrict] = useState('');
  const [filterSalaryMin, setFilterSalaryMin] = useState('');
  const [filterAgeMax, setFilterAgeMax] = useState('');
  const [filterDeadlineWindow, setFilterDeadlineWindow] = useState<'all' | '3' | '7' | '15' | '30'>(
    'all',
  );

  const [selectedCircular, setSelectedCircular] = useState<JobCircular | null>(null);
  const [savingToTrackerId, setSavingToTrackerId] = useState<string | null>(null);
  const [savedCircularIds, setSavedCircularIds] = useState<Set<string>>(new Set());

  // Notifications
  const [notifOpen, setNotifOpen] = useState(false);
  const [jobNotifications, setJobNotifications] = useState<JobNotification[]>([]);
  const [notifPrefs, setNotifPrefs] = useState<JobNotificationPreferences>(
    DEFAULT_JOB_NOTIFICATION_PREFS,
  );

  // --- MANUAL JOB TRACKER STATE (preserved intact) ---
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

  const loadCircularsAndNotifications = useCallback(async () => {
    if (!isConfigured) return;
    setCircularsLoading(true);
    setCircularsError(null);
    const res = await fetchPublicJobCirculars(language);
    if (res.error) {
      setCirculars([]);
      setCircularsError(res.error);
      setCircularsMissingSchema(Boolean(res.missingSchema));
    } else {
      setCirculars(res.data ?? []);
      setCircularsMissingSchema(false);
    }
    setCircularsLoading(false);

    if (user?.id && !res.missingSchema) {
      const prefs = await fetchJobNotificationPrefs(user.id, language);
      setNotifPrefs(prefs);
      const alerts = await fetchUserJobNotifications(user.id, prefs);
      setJobNotifications(alerts);
    }
  }, [isConfigured, language, user?.id]);

  useEffect(() => {
    void loadCircularsAndNotifications();
  }, [loadCircularsAndNotifications]);

  // Pre-mark circulars already saved in user's manual job tracker
  useEffect(() => {
    const matched = new Set<string>();
    for (const circ of circulars) {
      const exists = jobs.some(
        (j) =>
          j.company.trim().toLowerCase() === circ.organizationName.trim().toLowerCase() &&
          j.role.trim().toLowerCase() === circ.postTitle.trim().toLowerCase(),
      );
      if (exists) matched.add(circ.id);
    }
    setSavedCircularIds(matched);
  }, [circulars, jobs]);

  const unreadNotifCount = useMemo(
    () => jobNotifications.filter((n) => !n.isRead).length,
    [jobNotifications],
  );

  const filteredCirculars = useMemo(() => {
    const q = circQuery.trim().toLowerCase();
    const orgQ = filterOrg.trim().toLowerCase();
    const distQ = filterDistrict.trim().toLowerCase();
    const minSalaryNum = Number(filterSalaryMin);

    return circulars.filter((c) => {
      const isExpiredByDate =
        c.verificationStatus === 'expired' ||
        (Boolean(c.applicationDeadline) && (c.applicationDeadline ?? '') < todayIso);

      if (circularStatusTab === 'published' && isExpiredByDate) return false;
      if (circularStatusTab === 'expired' && !isExpiredByDate) return false;

      if (circCategory !== 'all' && c.category !== circCategory) return false;

      if (q) {
        const hay = [
          c.organizationName,
          c.postTitle,
          c.educationalQualification,
          c.division,
          c.district,
          c.summary,
          c.circularNumber,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (filterJobType && !c.jobType.toLowerCase().includes(filterJobType.toLowerCase())) {
        return false;
      }

      if (filterEducation) {
        const eduHay = `${c.educationLevel} ${c.educationalQualification}`.toLowerCase();
        if (!eduHay.includes(filterEducation.toLowerCase())) return false;
      }

      if (orgQ && !c.organizationName.toLowerCase().includes(orgQ)) return false;
      if (filterDivision && !c.division.toLowerCase().includes(filterDivision.toLowerCase())) {
        return false;
      }
      if (
        distQ &&
        !`${c.district} ${c.organizationAddress}`.toLowerCase().includes(distQ)
      ) {
        return false;
      }

      if (Number.isFinite(minSalaryNum) && minSalaryNum > 0) {
        const circMax = c.salaryMax ?? c.salaryMin;
        if (circMax !== null && circMax < minSalaryNum) return false;
      }

      if (filterAgeMax.trim()) {
        const ageDigits = filterAgeMax.replace(/[^\d]/g, '');
        if (ageDigits && !c.ageLimit.includes(ageDigits)) {
          // Only exclude if explicit age digits appear and don't match
          const numbersInCircular = c.ageLimit.match(/\d{2}/g);
          if (numbersInCircular && !numbersInCircular.some((n) => Number(n) >= Number(ageDigits))) {
            return false;
          }
        }
      }

      if (filterDeadlineWindow !== 'all') {
        const days = getDaysRemaining(c.applicationDeadline ?? undefined, todayIso);
        if (days === null || days < 0 || days > Number(filterDeadlineWindow)) return false;
      }

      return true;
    });
  }, [
    circulars,
    circularStatusTab,
    todayIso,
    circCategory,
    circQuery,
    filterJobType,
    filterEducation,
    filterOrg,
    filterDivision,
    filterDistrict,
    filterSalaryMin,
    filterAgeMax,
    filterDeadlineWindow,
  ]);

  const publishedCount = useMemo(
    () =>
      circulars.filter(
        (c) =>
          c.verificationStatus === 'published' &&
          (!c.applicationDeadline || c.applicationDeadline >= todayIso),
      ).length,
    [circulars, todayIso],
  );

  const expiredCount = useMemo(
    () =>
      circulars.filter(
        (c) =>
          c.verificationStatus === 'expired' ||
          (Boolean(c.applicationDeadline) && (c.applicationDeadline ?? '') < todayIso),
      ).length,
    [circulars, todayIso],
  );

  const handleSaveCircularToTracker = async (circ: JobCircular) => {
    setSavingToTrackerId(circ.id);
    const result = await addJob({
      role: circ.postTitle !== 'উল্লেখ নেই' ? circ.postTitle : circ.organizationName,
      company: circ.organizationName,
      jobCategory: mapCircularCategoryToTrackerCategory(circ.category),
      grade: circ.jobType !== 'উল্লেখ নেই' ? circ.jobType : '',
      location: [circ.division, circ.district].filter(Boolean).join(', ') || circ.organizationAddress,
      workType: 'onsite',
      stage: 'not_applied',
      deadline: circ.applicationDeadline ?? undefined,
      salaryRange: circ.salaryGrade !== 'উল্লেখ নেই' ? circ.salaryGrade : '',
      source: circ.officialCircularUrl || 'Career Desk Automatic Collector',
      notes: [
        circ.vacancyCount !== 'উল্লেখ নেই' ? `শূন্যপদ: ${circ.vacancyCount}` : '',
        circ.applicationFee !== 'উল্লেখ নেই' ? `ফি: ${circ.applicationFee}` : '',
        circ.officialApplicationUrl ? `আবেদন লিংক: ${circ.officialApplicationUrl}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    });
    setSavingToTrackerId(null);

    if (result.error) {
      setActionError(result.error);
      return;
    }

    setSavedCircularIds((prev) => new Set(prev).add(circ.id));
    showSuccess(
      isBn
        ? 'সার্কুলারটি আপনার ব্যক্তিগত আবেদন ট্র্যাকারে সংরক্ষিত হয়েছে!'
        : 'Circular saved to your personal application tracker!',
    );
  };

  const handleUpdateNotifPrefs = async (next: JobNotificationPreferences) => {
    if (!user?.id) return;
    setNotifPrefs(next);
    await saveJobNotificationPrefs(user.id, next, language);
    const refreshed = await fetchUserJobNotifications(user.id, next);
    setJobNotifications(refreshed);
  };

  const handleNotificationClick = (notif: JobNotification) => {
    if (user?.id && !notif.isRead) {
      void markJobNotificationRead(user.id, notif.id);
      setJobNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n)),
      );
    }
    if (notif.circularId) {
      const target = circulars.find((c) => c.id === notif.circularId);
      if (target) {
        setNotifOpen(false);
        setMainTab('circulars');
        setSelectedCircular(target);
      }
    }
  };

  const resetCircularFilters = () => {
    setCircCategory('all');
    setCircQuery('');
    setFilterJobType('');
    setFilterEducation('');
    setFilterOrg('');
    setFilterDivision('');
    setFilterDistrict('');
    setFilterSalaryMin('');
    setFilterAgeMax('');
    setFilterDeadlineWindow('all');
  };

  // --- EXISTING MANUAL TRACKER LOGIC ---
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
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setNotifOpen(true)}
              aria-label={isBn ? 'চাকরি নোটিফিকেশন' : 'Job Alerts'}
              className="relative"
            >
              <Bell className="h-4 w-4 text-[#2563EB] dark:text-blue-400" />
              <span className="hidden sm:inline">{isBn ? 'সতর্কতা' : 'Alerts'}</span>
              {unreadNotifCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#2563EB] text-white text-[10.5px] font-bold tabular-nums">
                  {localizeDigits(unreadNotifCount, language)}
                </span>
              )}
            </Button>

            <Button
              variant="secondary"
              size="icon"
              onClick={() => {
                void refreshJobs();
                void loadCircularsAndNotifications();
              }}
              disabled={isLoading || circularsLoading}
              aria-label={t.jobs.retry}
              title={t.jobs.retry}
            >
              <RefreshCw
                className={`h-4 w-4 ${isLoading || circularsLoading ? 'animate-spin' : ''}`}
              />
            </Button>

            <Button variant="primary" onClick={openAdd} disabled={missingTable}>
              <Plus className="h-4 w-4" />
              <span>{t.jobs.addJob}</span>
            </Button>
          </div>
        }
        className="pb-1"
      />

      {/* Primary Job Center Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] dark:border-[#24324D] pb-3">
        <div className="inline-flex flex-wrap rounded-2xl border border-[#DCE4F0] dark:border-[#24324D] bg-white dark:bg-[#121B2E] p-1 gap-1">
          <button
            type="button"
            onClick={() => setMainTab('circulars')}
            className={`px-4 py-2 rounded-xl text-[13.5px] font-bold transition-colors cursor-pointer flex items-center gap-2 ${
              mainTab === 'circulars'
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#1A263D]'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {isBn ? 'চাকরির সার্কুলার' : 'Job Circulars'} (
              {localizeDigits(publishedCount, language)})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMainTab('tracker')}
            className={`px-4 py-2 rounded-xl text-[13.5px] font-bold transition-colors cursor-pointer flex items-center gap-2 ${
              mainTab === 'tracker'
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#1A263D]'
            }`}
          >
            <Briefcase className="h-4 w-4" />
            <span>
              {isBn ? 'আমার আবেদন ট্র্যাকার' : 'My Applications'} (
              {localizeDigits(jobs.length, language)})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMainTab('admin')}
            className={`px-4 py-2 rounded-xl text-[13.5px] font-bold transition-colors cursor-pointer flex items-center gap-2 ${
              mainTab === 'admin'
                ? 'bg-[#059669] text-white shadow-xs'
                : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#1A263D]'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Automatic Job Collection</span>
          </button>
        </div>
      </div>

      {/* Global action feedback alerts */}
      {actionError && !error && <StateNotice tone="error" message={actionError} />}
      {actionSuccess && <StateNotice tone="success" message={actionSuccess} />}

      {/* ===================================================================== */}
      {/* TAB 1: AUTOMATIC + PUBLISHED JOB CIRCULARS                            */}
      {/* ===================================================================== */}
      {mainTab === 'circulars' && (
        <div className="space-y-4">
          {circularsError && (
            <StateNotice
              tone="error"
              title={circularsMissingSchema ? (isBn ? 'ডাটাবেস টেবিল অনুপস্থিত' : 'Setup Required') : undefined}
              message={circularsError}
              retryLabel={t.jobs.retry}
              onRetry={() => void loadCircularsAndNotifications()}
            />
          )}

          {/* Active Published vs Expired Separate Tabs + Search + Filter Toggle */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-[#DCE4F0] dark:border-[#24324D] bg-white dark:bg-[#121B2E] p-1 gap-1 self-start">
              <button
                type="button"
                onClick={() => setCircularStatusTab('published')}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold cursor-pointer transition-colors ${
                  circularStatusTab === 'published'
                    ? 'bg-emerald-600 text-white'
                    : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#1A263D]'
                }`}
              >
                {isBn ? 'চলমান সার্কুলার' : 'Published'} ({localizeDigits(publishedCount, language)})
              </button>
              <button
                type="button"
                onClick={() => setCircularStatusTab('expired')}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold cursor-pointer transition-colors ${
                  circularStatusTab === 'expired'
                    ? 'bg-slate-700 text-white'
                    : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#1A263D]'
                }`}
              >
                {isBn ? 'মেয়াদোত্তীর্ণ সার্কুলার' : 'Expired'} ({localizeDigits(expiredCount, language)})
              </button>
            </div>

            <div className="flex flex-1 md:max-w-lg items-center gap-2">
              <SearchInput
                value={circQuery}
                onChange={setCircQuery}
                placeholder={
                  isBn ? 'পদ, প্রতিষ্ঠান, জেলা বা যোগ্যতা খুঁজুন...' : 'Search post, organization, district...'
                }
                className="flex-1"
              />
              <Button
                variant={showAdvancedFilters ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setShowAdvancedFilters((prev) => !prev)}
              >
                <Filter className="h-4 w-4" />
                <span>{isBn ? 'ফিল্টার' : 'Filters'}</span>
              </Button>
            </div>
          </div>

          {/* 8 Circular Categories */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCircCategory('all')}
              className={`px-3 py-1.5 rounded-xl text-[12.5px] font-semibold border cursor-pointer transition-colors ${
                circCategory === 'all'
                  ? 'bg-[#0F2849] text-white border-[#0F2849] dark:bg-blue-600 dark:border-blue-600'
                  : 'bg-white dark:bg-[#121B2E] text-[#475569] dark:text-[#CBD5E1] border-[#DCE4F0] dark:border-[#24324D]'
              }`}
            >
              {t.common.all}
            </button>
            {CIRCULAR_CATEGORY_LIST.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCircCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-[12.5px] font-semibold border cursor-pointer transition-colors ${
                  circCategory === cat
                    ? 'bg-[#0F2849] text-white border-[#0F2849] dark:bg-blue-600 dark:border-blue-600'
                    : 'bg-white dark:bg-[#121B2E] text-[#475569] dark:text-[#CBD5E1] border-[#DCE4F0] dark:border-[#24324D]'
                }`}
              >
                {getCircularCategoryLabel(cat, language)}
              </button>
            ))}
          </div>

          {/* 8 Advanced Filters Panel */}
          {showAdvancedFilters && (
            <Card className="space-y-3 bg-[#F8FAFE] dark:bg-[#0E1626]">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Field htmlFor="flt-jobtype" label={isBn ? 'চাকরির ধরন' : 'Job Type'}>
                  <Input
                    id="flt-jobtype"
                    value={filterJobType}
                    onChange={(e) => setFilterJobType(e.target.value)}
                    placeholder={isBn ? 'স্থায়ী / চুক্তিভিত্তিক' : 'Permanent / Contractual'}
                  />
                </Field>
                <Field htmlFor="flt-edu" label={isBn ? 'শিক্ষাগত যোগ্যতা' : 'Education'}>
                  <Select
                    id="flt-edu"
                    value={filterEducation}
                    onChange={(e) => setFilterEducation(e.target.value)}
                  >
                    <option value="">{t.common.all}</option>
                    {EDUCATION_FILTER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {isBn ? opt.bn : opt.en}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field htmlFor="flt-org" label={isBn ? 'প্রতিষ্ঠান' : 'Organization'}>
                  <Input
                    id="flt-org"
                    value={filterOrg}
                    onChange={(e) => setFilterOrg(e.target.value)}
                    placeholder={isBn ? 'প্রতিষ্ঠানের নাম' : 'Organization name'}
                  />
                </Field>
                <Field htmlFor="flt-div" label={isBn ? 'বিভাগ' : 'Division'}>
                  <Select
                    id="flt-div"
                    value={filterDivision}
                    onChange={(e) => setFilterDivision(e.target.value)}
                  >
                    <option value="">{t.common.all}</option>
                    {BD_DIVISIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field htmlFor="flt-dist" label={isBn ? 'জেলা' : 'District'}>
                  <Input
                    id="flt-dist"
                    value={filterDistrict}
                    onChange={(e) => setFilterDistrict(e.target.value)}
                    placeholder={isBn ? 'জেলার নাম' : 'District name'}
                  />
                </Field>
                <Field htmlFor="flt-sal" label={isBn ? 'ন্যূনতম বেতন (টাকা)' : 'Min Salary'}>
                  <Input
                    id="flt-sal"
                    type="number"
                    min={0}
                    value={filterSalaryMin}
                    onChange={(e) => setFilterSalaryMin(e.target.value)}
                    placeholder="16000"
                  />
                </Field>
                <Field htmlFor="flt-age" label={isBn ? 'সর্বোচ্চ বয়সসীমা' : 'Max Age Limit'}>
                  <Input
                    id="flt-age"
                    type="number"
                    min={18}
                    max={65}
                    value={filterAgeMax}
                    onChange={(e) => setFilterAgeMax(e.target.value)}
                    placeholder="30 / 32"
                  />
                </Field>
                <Field htmlFor="flt-dl" label={isBn ? 'আবেদনের শেষ তারিখ' : 'Deadline'}>
                  <Select
                    id="flt-dl"
                    value={filterDeadlineWindow}
                    onChange={(e) =>
                      setFilterDeadlineWindow(e.target.value as typeof filterDeadlineWindow)
                    }
                  >
                    <option value="all">{t.common.all}</option>
                    <option value="3">{isBn ? '৩ দিনের মধ্যে' : 'Within 3 days'}</option>
                    <option value="7">{isBn ? '৭ দিনের মধ্যে' : 'Within 7 days'}</option>
                    <option value="15">{isBn ? '১৫ দিনের মধ্যে' : 'Within 15 days'}</option>
                    <option value="30">{isBn ? '৩০ দিনের মধ্যে' : 'Within 30 days'}</option>
                  </Select>
                </Field>
              </div>
              <div className="flex justify-end">
                <Button variant="ghost" size="sm" onClick={resetCircularFilters}>
                  {isBn ? 'সব ফিল্টার রিসেট করুন' : 'Reset Filters'}
                </Button>
              </div>
            </Card>
          )}

          {/* Circulars List */}
          {circularsLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <CardSkeleton rows={3} />
              <CardSkeleton rows={3} />
            </div>
          ) : filteredCirculars.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Sparkles className="h-5 w-5" />}
                title={
                  circularStatusTab === 'expired'
                    ? isBn
                      ? 'কোনো মেয়াদোত্তীর্ণ সার্কুলার নেই'
                      : 'No expired circulars'
                    : isBn
                      ? 'এই মুহূর্তে কোনো প্রকাশিত সার্কুলার নেই'
                      : 'No published job circulars yet'
                }
                description={
                  isBn
                    ? 'Automatic Job Collection ট্যাব থেকে সরকারি/বেসরকারি উৎস স্ক্যান করুন অথবা সরাসরি সার্কুলার লিংক/PDF আপলোড করে যুক্ত করুন।'
                    : 'Scan configured govt/private sources or submit a circular URL/PDF in the Automatic Job Collection tab.'
                }
                actionLabel={isBn ? 'Automatic Job Collection খুলুন' : 'Open Collection Dashboard'}
                onAction={() => setMainTab('admin')}
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredCirculars.map((circ) => {
                const isNew = isCircularNew(circ.collectedAt);
                const isSaved = savedCircularIds.has(circ.id);
                const safeApplyUrl = isSafeHttpUrl(circ.officialApplicationUrl)
                  ? circ.officialApplicationUrl
                  : '';

                return (
                  <Card key={circ.id} hoverable className="flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      {/* Badges Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${getCircularCategoryBadgeClass(
                              circ.category,
                            )}`}
                          >
                            {getCircularCategoryLabel(circ.category, language)}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${getVerificationStatusClass(
                              circularStatusTab === 'expired' ? 'expired' : circ.verificationStatus,
                            )}`}
                          >
                            {getVerificationStatusLabel(
                              circularStatusTab === 'expired' ? 'expired' : circ.verificationStatus,
                              language,
                            )}
                          </span>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-700/40 dark:text-slate-200">
                            {circ.sourceType === 'automatic'
                              ? isBn
                                ? 'স্বয়ংক্রিয়'
                                : 'Auto'
                              : isBn
                                ? 'ম্যানুয়াল'
                                : 'Manual'}
                          </span>
                          {isNew && circularStatusTab === 'published' && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-600 text-white">
                              {isBn ? 'নতুন' : 'New'}
                            </span>
                          )}
                          {circ.isRevised && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                              {isBn ? 'সংশোধিত' : 'Revised'}
                            </span>
                          )}
                        </div>

                        {circ.applicationDeadline && (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11.5px] font-semibold ${deadlineBadgeClass(
                              circ.applicationDeadline,
                              todayIso,
                            )}`}
                          >
                            {formatDeadlineCountdown(circ.applicationDeadline, language, todayIso)}
                          </span>
                        )}
                      </div>

                      {/* Organization Monogram + Post */}
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="h-11 w-11 rounded-xl bg-[#0F2849] text-white font-bold text-sm flex items-center justify-center shrink-0">
                          {getOrgMonogram(circ.organizationName)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-[16px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug line-clamp-2">
                            {circ.postTitle}
                          </h3>
                          <p className="mt-0.5 text-[13.5px] font-medium text-[#334155] dark:text-[#CBD5E1] flex items-center gap-1.5 truncate">
                            <Building2 className="h-3.5 w-3.5 text-[#2563EB] dark:text-blue-400 shrink-0" />
                            <span className="truncate">{circ.organizationName}</span>
                          </p>
                        </div>
                      </div>

                      {/* Key Highlights */}
                      <div className="grid grid-cols-2 gap-2 text-[12.5px] text-[#475569] dark:text-[#CBD5E1]">
                        <div className="flex items-center gap-1.5 truncate">
                          <Users className="h-3.5 w-3.5 text-[#2563EB] shrink-0" />
                          <span className="truncate">
                            {isBn ? 'পদ:' : 'Vacancy:'} {circ.vacancyCount}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 truncate">
                          <Calendar className="h-3.5 w-3.5 text-orange-600 shrink-0" />
                          <span className="truncate">
                            {circ.applicationDeadline
                              ? formatDateBD(circ.applicationDeadline, language)
                              : circ.applicationDeadlineText}
                          </span>
                        </div>
                        {(circ.division || circ.district) && (
                          <div className="flex items-center gap-1.5 truncate col-span-2">
                            <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            <span className="truncate">
                              {[circ.division, circ.district].filter(Boolean).join(', ')}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Actions Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E2E8F0] dark:border-[#24324D]">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setSelectedCircular(circ)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{isBn ? 'বিজ্ঞপ্তি দেখুন' : 'View Circular'}</span>
                        </Button>

                        {safeApplyUrl && circularStatusTab === 'published' && (
                          <a
                            href={safeApplyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl text-[13px] font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors"
                          >
                            <span>{isBn ? 'আবেদন করুন' : 'Apply'}</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>

                      <Button
                        variant={isSaved ? 'secondary' : 'emerald'}
                        size="sm"
                        disabled={savingToTrackerId === circ.id || isSaved}
                        onClick={() => void handleSaveCircularToTracker(circ)}
                      >
                        {savingToTrackerId === circ.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <BookmarkPlus className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {isSaved
                            ? isBn
                              ? 'সংরক্ষিত'
                              : 'Saved'
                            : isBn
                              ? 'ট্র্যাকারে রাখুন'
                              : 'Save'}
                        </span>
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: EXISTING MANUAL JOB TRACKER (PRESERVED INTACT)                 */}
      {/* ===================================================================== */}
      {mainTab === 'tracker' && (
        <div className="space-y-5">
          {/* Error / Missing table banner */}
          {error && (
            <StateNotice
              tone="error"
              title={missingTable ? t.jobs.missingTableTitle : undefined}
              message={missingTable ? `${error} — ${t.jobs.missingTableHint}` : error}
              retryLabel={t.jobs.retry}
              onRetry={() => void refreshJobs()}
            />
          )}

          {/* Search + Sector filter + Deadline sort */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder={t.common.search}
              className="sm:col-span-5 lg:col-span-5"
            />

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

          {/* Stage filter bar */}
          <SegmentedControl
            ariaLabel={t.jobs.stage}
            options={filterOptions}
            value={stageFilter}
            onChange={setStageFilter}
          />

          {/* Applications table / mobile stacked list */}
          <Card padded={false} className="overflow-hidden">
            {isLoading ? (
              <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
                <CardSkeleton rows={3} />
                <CardSkeleton rows={3} />
              </div>
            ) : filteredJobs.length === 0 ? (
              <EmptyState
                icon={<Briefcase className="h-5 w-5" />}
                title={jobs.length === 0 ? t.jobs.emptyTitle : t.common.noResults}
                description={jobs.length === 0 ? t.jobs.emptyDesc : t.common.noResultsDesc}
                actionLabel={
                  jobs.length === 0
                    ? t.jobs.addJob
                    : hasActiveFilters
                      ? t.jobs.resetFilters
                      : t.jobs.addJob
                }
                onAction={
                  jobs.length === 0
                    ? missingTable
                      ? undefined
                      : openAdd
                    : hasActiveFilters
                      ? resetFilters
                      : openAdd
                }
              />
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#DCE4F0] dark:border-[#24324B] bg-[#F8FAFE] dark:bg-[#0E1626] text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                        <th className="py-3.5 px-5">{t.jobs.role}</th>
                        <th className="py-3.5 px-4">{t.jobs.jobCategory}</th>
                        <th className="py-3.5 px-4">{t.jobs.stage}</th>
                        <th className="py-3.5 px-4">{t.jobs.deadline}</th>
                        <th className="py-3.5 px-4 text-right">{t.jobs.salaryRange}</th>
                        <th className="py-3.5 px-5 text-right">{t.common.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4EAF3] dark:divide-[#24324B]">
                      {filteredJobs.map((job) => (
                        <tr
                          key={job.id}
                          className="hover:bg-[#F6F8FC] dark:hover:bg-[#19243A] transition-colors duration-150"
                        >
                          <td className="py-4 px-5 max-w-[320px]">
                            <div className="text-[15px] font-semibold leading-[1.5] text-[#0F172A] dark:text-[#F8FAFC]">
                              {job.role}
                            </div>
                            <div className="mt-1 text-[13px] leading-[1.5] text-[#334155] dark:text-[#CBD5E1] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span>{job.company}</span>
                              {job.location && (
                                <>
                                  <span className="text-[#94A3B8]" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-[#64748B] dark:text-[#94A3B8]">
                                    {job.location}
                                  </span>
                                </>
                              )}
                            </div>
                            {job.source && (
                              <div className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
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
                              <div className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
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
                                    className="bg-white text-[#0F172A] dark:bg-[#121B2E] dark:text-[#F8FAFC]"
                                  >
                                    {t.stages[stage]}
                                  </option>
                                ))}
                              </select>
                              {updatingStatusId === job.id && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB] dark:text-blue-400" />
                              )}
                            </div>
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            <div className="font-mono tabular-nums text-[13px] font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                              {job.deadline
                                ? formatDateBD(job.deadline, language)
                                : t.jobs.noDeadline}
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

                {/* Mobile stacked cards */}
                <div className="md:hidden divide-y divide-[#DCE4F0] dark:divide-[#24324B]">
                  {filteredJobs.map((job) => (
                    <div key={job.id} className="p-4 sm:p-5 space-y-3 min-w-0">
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

                      <div className="space-y-1">
                        <h3 className="text-[16px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5] break-words">
                          {job.role}
                        </h3>
                        <p className="text-[13.5px] text-[#334155] dark:text-[#CBD5E1] leading-[1.5] break-words">
                          {job.company}
                          {job.location ? ` · ${job.location}` : ''}
                        </p>
                        {job.source && (
                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-[1.5] truncate">
                            {job.source}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#64748B] dark:text-[#94A3B8] pt-0.5">
                        <span>
                          {t.jobs.deadline}:{' '}
                          <span className="font-mono tabular-nums font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                            {job.deadline
                              ? formatDateBD(job.deadline, language)
                              : t.jobs.noDeadline}
                          </span>
                        </span>
                        {job.salaryRange && (
                          <span className="font-medium text-[#334155] dark:text-[#CBD5E1]">
                            {job.salaryRange}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#E4EAF3] dark:border-[#1E2A40]">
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
                                className="bg-white text-[#0F172A] dark:bg-[#121B2E] dark:text-[#F8FAFC]"
                              >
                                {t.stages[stage]}
                              </option>
                            ))}
                          </select>
                          {updatingStatusId === job.id && (
                            <Loader2 className="h-4 w-4 animate-spin text-[#2563EB] dark:text-blue-400" />
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <Button variant="secondary" size="sm" onClick={() => openEdit(job)}>
                            <Pencil className="h-3.5 w-3.5" />
                            <span>{t.common.edit}</span>
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => openDeleteConfirm(job)}
                          >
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
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: AUTOMATIC JOB COLLECTION ADMIN DASHBOARD                       */}
      {/* ===================================================================== */}
      {mainTab === 'admin' && (
        <AdminJobCollectionDashboard
          language={language}
          onDataMutated={() => void loadCircularsAndNotifications()}
        />
      )}

      {/* Circular Detail Modal */}
      <JobCircularDetailModal
        circular={selectedCircular}
        open={Boolean(selectedCircular)}
        onClose={() => setSelectedCircular(null)}
        language={language}
        onSaveToTracker={(c) => void handleSaveCircularToTracker(c)}
        savingToTracker={savingToTrackerId === selectedCircular?.id}
        savedCircularIds={savedCircularIds}
      />

      {/* Job Notifications Modal */}
      <JobNotificationsPanel
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        language={language}
        notifications={jobNotifications}
        preferences={notifPrefs}
        onUpdatePreferences={handleUpdateNotifPrefs}
        onNotificationClick={handleNotificationClick}
      />

      {/* Add/Edit Manual Job Application Modal */}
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

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={() => void confirmDelete()}
        title={t.jobs.deleteConfirmTitle}
        description={
          deleteTarget
            ? `${t.jobs.deleteConfirmDesc} (${deleteTarget.role} — ${deleteTarget.company})${
                deleteError ? ` — ${deleteError}` : ''
              }`
            : t.jobs.deleteConfirmDesc
        }
        confirmLabel={deleting ? t.jobs.deletingJob : t.common.delete}
        cancelLabel={t.common.cancel}
        busy={deleting}
      />
    </div>
  );
}
