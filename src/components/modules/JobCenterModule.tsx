import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Briefcase,
  Calendar,
  ExternalLink,
  Filter,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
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
  extractVacancyNumber,
  formatCircularCountdown,
  formatDateBD,
  formatDeadlineCountdown,
  formatNoticeValue,
  getDaysRemaining,
  getDeadlineBlockParts,
  getTodayIsoDate,
  localizeDigits,
} from '../../utils/formatters';
import { AdminJobCollectionDashboard } from '../jobs/AdminJobCollectionDashboard';
import {
  BD_DIVISIONS,
  CIRCULAR_CATEGORY_LIST,
  EDUCATION_FILTER_OPTIONS,
  getCircularCategoryLabel,
  getCircularUrgencyAccent,
  getShortApplicationMode,
  isOnlineApplicationCircular,
  isSafeHttpUrl,
  mapCircularCategoryToTrackerCategory,
} from '../jobs/circularConstants';
import { JobCircularDetailModal } from '../jobs/JobCircularDetailModal';
import { JobNotificationsPanel } from '../jobs/JobNotificationsPanel';
import { BRAND_TAGLINE } from '../ui/BrandLogo';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState } from '../ui/EmptyState';
import { Field, Input, Select, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { SearchInput } from '../ui/SearchInput';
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
type CircularCategoryTab = 'all' | 'government' | 'bank' | 'education' | 'defense';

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
  const [circCategory, setCircCategory] = useState<CircularCategoryTab>('all');
  const [filterExtraCategory, setFilterExtraCategory] = useState<'all' | CircularCategory>('all');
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
  const [detailFocusRules, setDetailFocusRules] = useState(false);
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

  const activeCirculars = useMemo(
    () =>
      circulars.filter(
        (c) =>
          c.verificationStatus === 'published' &&
          (!c.applicationDeadline || c.applicationDeadline >= todayIso),
      ),
    [circulars, todayIso],
  );

  const publishedCount = activeCirculars.length;

  const totalOpenVacancies = useMemo(
    () =>
      activeCirculars.reduce((sum, c) => sum + extractVacancyNumber(c.vacancyCount), 0),
    [activeCirculars],
  );

  const endingTomorrowCount = useMemo(
    () =>
      activeCirculars.filter(
        (c) => getDaysRemaining(c.applicationDeadline ?? undefined, todayIso) === 1,
      ).length,
    [activeCirculars, todayIso],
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

  const filteredCirculars = useMemo(() => {
    const q = circQuery.trim().toLowerCase();
    const orgQ = filterOrg.trim().toLowerCase();
    const distQ = filterDistrict.trim().toLowerCase();
    const minSalaryNum = Number(filterSalaryMin);

    const matched = circulars.filter((c) => {
      const isExpiredByDate =
        c.verificationStatus === 'expired' ||
        (Boolean(c.applicationDeadline) && (c.applicationDeadline ?? '') < todayIso);

      if (circularStatusTab === 'published' && isExpiredByDate) return false;
      if (circularStatusTab === 'expired' && !isExpiredByDate) return false;

      if (circCategory === 'government' && c.category !== 'government') return false;
      if (circCategory === 'bank' && c.category !== 'bank') return false;
      if (circCategory === 'education' && c.category !== 'teacher' && c.category !== 'university') {
        return false;
      }
      if (circCategory === 'defense' && c.category !== 'defense') return false;

      if (filterExtraCategory !== 'all' && c.category !== filterExtraCategory) return false;

      if (q) {
        const hay = [
          c.organizationName,
          c.postTitle,
          c.educationalQualification,
          c.division,
          c.district,
          c.summary,
          c.circularNumber,
          c.applicationProcess,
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

    // Always sort closest upcoming deadline first for active circulars
    return [...matched].sort((a, b) => {
      const aDate = a.applicationDeadline ?? '';
      const bDate = b.applicationDeadline ?? '';

      if (circularStatusTab === 'published') {
        if (aDate && bDate) {
          const cmp = aDate.localeCompare(bDate);
          if (cmp !== 0) return cmp;
        } else if (aDate || bDate) {
          return aDate ? -1 : 1;
        }
      } else {
        if (aDate && bDate) {
          const cmp = bDate.localeCompare(aDate);
          if (cmp !== 0) return cmp;
        } else if (aDate || bDate) {
          return aDate ? -1 : 1;
        }
      }

      return (b.publishedAt ?? b.createdAt).localeCompare(a.publishedAt ?? a.createdAt);
    });
  }, [
    circulars,
    circularStatusTab,
    todayIso,
    circCategory,
    filterExtraCategory,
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
        setDetailFocusRules(false);
        setSelectedCircular(target);
      }
    }
  };

  const resetCircularFilters = () => {
    setCircCategory('all');
    setFilterExtraCategory('all');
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

  const categoryTabs: { id: CircularCategoryTab; label: string }[] = [
    { id: 'all', label: isBn ? 'সব' : 'All' },
    { id: 'government', label: isBn ? 'সরকারি' : 'Government' },
    { id: 'bank', label: isBn ? 'ব্যাংক' : 'Bank' },
    { id: 'education', label: isBn ? 'শিক্ষা' : 'Education' },
    { id: 'defense', label: isBn ? 'প্রতিরক্ষা' : 'Defense' },
  ];

  const activeAdvancedFilterCount = [
    filterExtraCategory !== 'all' ? '1' : '',
    filterJobType,
    filterEducation,
    filterOrg,
    filterDivision,
    filterDistrict,
    filterSalaryMin,
    filterAgeMax,
    filterDeadlineWindow !== 'all' ? '1' : '',
  ].filter(Boolean).length;

  return (
    <div className="font-hind text-[#1D1733] dark:text-[#F4F1FF] space-y-4 sm:space-y-5 min-w-0">
      {/* ১. "Career Desk" হেডার, ট্যাগলাইন ও নোটিফিকেশন */}
      <header className="bg-white dark:bg-[#19142B] rounded-[20px] border border-[#E7E2F7] dark:border-[#2C2447] p-4 sm:px-5 sm:py-4 shadow-[0_2px_10px_rgba(29,23,51,0.04)] space-y-3">
        <div className="flex items-start sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[20px] sm:text-[22px] font-bold tracking-tight text-[#1D1733] dark:text-[#F4F1FF] leading-tight">
              Career Desk
            </h1>
            <p className="mt-0.5 text-[12.5px] sm:text-[13.5px] text-[#5C5470] dark:text-[#B9B2D3] leading-snug">
              {BRAND_TAGLINE[language]}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                void refreshJobs();
                void loadCircularsAndNotifications();
              }}
              disabled={isLoading || circularsLoading}
              aria-label={t.jobs.retry}
              title={t.jobs.retry}
              className="min-h-[44px] min-w-[44px] rounded-[14px] inline-flex items-center justify-center bg-[#F1EEFA] hover:bg-[#E4DDF8] dark:bg-[#251E3E] dark:hover:bg-[#312852] text-[#1D1733] dark:text-[#F4F1FF] transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`h-[18px] w-[18px] ${isLoading || circularsLoading ? 'animate-spin' : ''}`}
              />
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label={isBn ? 'চাকরি নোটিফিকেশন' : 'Job Alerts'}
              className="relative min-h-[44px] px-3 sm:px-3.5 rounded-[14px] inline-flex items-center justify-center gap-1.5 bg-[#F1EEFA] hover:bg-[#E4DDF8] dark:bg-[#251E3E] dark:hover:bg-[#312852] text-[#1D1733] dark:text-[#F4F1FF] text-[13.5px] font-semibold transition-colors cursor-pointer"
            >
              <Bell className="h-[18px] w-[18px] text-[#0B6E4F] dark:text-[#34D399]" />
              <span className="hidden sm:inline">{isBn ? 'নোটিফিকেশন' : 'Alerts'}</span>
              {unreadNotifCount > 0 && (
                <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#D9234B] text-white text-[11px] font-bold tabular-nums inline-flex items-center justify-center">
                  {localizeDigits(unreadNotifCount, language)}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Integrated Job Center Sub-Module Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#EFEBF9] dark:border-[#2A2244]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMainTab('circulars')}
              className={`min-h-[44px] px-3.5 sm:px-4 rounded-[14px] text-[13.5px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                mainTab === 'circulars'
                  ? 'bg-[#0B6E4F] text-white shadow-xs'
                  : 'bg-[#F6F4FC] dark:bg-[#221B3A] text-[#5C5470] dark:text-[#C5BEDD] hover:text-[#1D1733] dark:hover:text-white'
              }`}
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>
                {isBn ? 'সার্কুলার' : 'Circulars'} ({localizeDigits(publishedCount, language)})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMainTab('tracker')}
              className={`min-h-[44px] px-3.5 sm:px-4 rounded-[14px] text-[13.5px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                mainTab === 'tracker'
                  ? 'bg-[#0B6E4F] text-white shadow-xs'
                  : 'bg-[#F6F4FC] dark:bg-[#221B3A] text-[#5C5470] dark:text-[#C5BEDD] hover:text-[#1D1733] dark:hover:text-white'
              }`}
            >
              <Briefcase className="h-4 w-4 shrink-0" />
              <span>
                {isBn ? 'আমার আবেদন' : 'Tracker'} ({localizeDigits(jobs.length, language)})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMainTab('admin')}
              className={`min-h-[44px] px-3.5 sm:px-4 rounded-[14px] text-[13.5px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                mainTab === 'admin'
                  ? 'bg-[#0B6E4F] text-white shadow-xs'
                  : 'bg-[#F6F4FC] dark:bg-[#221B3A] text-[#5C5470] dark:text-[#C5BEDD] hover:text-[#1D1733] dark:hover:text-white'
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{isBn ? 'অটো কালেকশন' : 'Auto Collection'}</span>
            </button>
          </div>

          {mainTab === 'tracker' && (
            <Button
              variant="emerald"
              onClick={openAdd}
              disabled={missingTable}
              className="min-h-[44px] rounded-[14px]"
            >
              <Plus className="h-4 w-4" />
              <span>{t.jobs.addJob}</span>
            </Button>
          )}
        </div>
      </header>

      {/* Global action feedback alerts */}
      {actionError && !error && <StateNotice tone="error" message={actionError} />}
      {actionSuccess && <StateNotice tone="success" message={actionSuccess} />}

      {/* ===================================================================== */}
      {/* TAB 1: REDESIGNED JOB CIRCULARS LIST PAGE                             */}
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

          {/* ২. সবুজ "সরকারি চাকরি" ব্যানার (#0B6E4F) */}
          <section className="rounded-[20px] bg-[#0B6E4F] text-white p-5 sm:p-6 shadow-[0_4px_16px_rgba(11,110,79,0.22)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-[22px] sm:text-[26px] font-bold leading-tight text-white">
                  {isBn ? 'সরকারি চাকরি' : 'Government Jobs'}
                </h2>
                <p className="mt-1 text-[13px] sm:text-[14px] text-white/90 font-medium">
                  {isBn
                    ? 'শেষ তারিখের ক্যালেন্ডার · সবচেয়ে কাছেরটি সবার আগে'
                    : 'Deadline Calendar · Closest Deadline First'}
                </p>
              </div>

              <div className="inline-flex rounded-[16px] bg-white/15 p-1 gap-1 self-start sm:self-center">
                <button
                  type="button"
                  onClick={() => setCircularStatusTab('published')}
                  className={`min-h-[44px] px-4 rounded-[12px] text-[13.5px] font-bold transition-colors cursor-pointer ${
                    circularStatusTab === 'published'
                      ? 'bg-white text-[#0B6E4F] shadow-xs'
                      : 'text-white/90 hover:bg-white/10'
                  }`}
                >
                  {isBn ? 'চলমান' : 'Active'} ({localizeDigits(publishedCount, language)})
                </button>
                <button
                  type="button"
                  onClick={() => setCircularStatusTab('expired')}
                  className={`min-h-[44px] px-4 rounded-[12px] text-[13.5px] font-bold transition-colors cursor-pointer ${
                    circularStatusTab === 'expired'
                      ? 'bg-white text-[#1D1733] shadow-xs'
                      : 'text-white/90 hover:bg-white/10'
                  }`}
                >
                  {isBn ? 'মেয়াদোত্তীর্ণ' : 'Expired'} ({localizeDigits(expiredCount, language)})
                </button>
              </div>
            </div>
          </section>

          {/* ৩. সার্চ ও ফিল্টার */}
          <div className="flex items-stretch gap-2.5">
            <div className="flex-1 min-h-[48px] bg-white dark:bg-[#19142B] rounded-[20px] border border-[#E7E2F7] dark:border-[#2C2447] px-3.5 sm:px-4 flex items-center gap-2.5 shadow-[0_2px_8px_rgba(29,23,51,0.03)] focus-within:border-[#0B6E4F]">
              <Search className="h-[18px] w-[18px] text-[#6B6384] dark:text-[#A9A1C4] shrink-0" />
              <input
                type="search"
                value={circQuery}
                onChange={(e) => setCircQuery(e.target.value)}
                aria-label={isBn ? 'চাকরি খুঁজুন' : 'Search jobs'}
                placeholder={
                  isBn ? 'প্রতিষ্ঠান, পদ, জেলা বা যোগ্যতা খুঁজুন...' : 'Search organization, post, district...'
                }
                className="w-full bg-transparent text-[14.5px] text-[#1D1733] dark:text-[#F4F1FF] placeholder:text-[#787091] dark:placeholder:text-[#8E86AB] focus:outline-none py-2.5"
              />
              {circQuery && (
                <button
                  type="button"
                  onClick={() => setCircQuery('')}
                  aria-label={isBn ? 'সার্চ মুছুন' : 'Clear search'}
                  className="min-h-[44px] min-w-[44px] -mr-2 rounded-[14px] inline-flex items-center justify-center text-[#6B6384] hover:text-[#1D1733] dark:text-[#A9A1C4] dark:hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowAdvancedFilters((prev) => !prev)}
              aria-expanded={showAdvancedFilters}
              className={`min-h-[48px] px-4 sm:px-5 rounded-[20px] inline-flex items-center justify-center gap-2 text-[14px] font-bold border transition-colors cursor-pointer shrink-0 ${
                showAdvancedFilters || activeAdvancedFilterCount > 0
                  ? 'bg-[#0B6E4F] text-white border-[#0B6E4F]'
                  : 'bg-white dark:bg-[#19142B] text-[#1D1733] dark:text-[#F4F1FF] border-[#E7E2F7] dark:border-[#2C2447] hover:border-[#0B6E4F]/50'
              }`}
            >
              <Filter className="h-4 w-4 shrink-0" />
              <span>{isBn ? 'ফিল্টার' : 'Filter'}</span>
              {activeAdvancedFilterCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[11px] font-bold tabular-nums">
                  {localizeDigits(activeAdvancedFilterCount, language)}
                </span>
              )}
            </button>
          </div>

          {/* Collapsible Advanced Filters Drawer */}
          {showAdvancedFilters && (
            <div className="bg-white dark:bg-[#19142B] rounded-[20px] border border-[#E7E2F7] dark:border-[#2C2447] p-4 sm:p-5 space-y-3 shadow-[0_2px_10px_rgba(29,23,51,0.04)]">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <Field htmlFor="flt-extra-cat" label={isBn ? 'সব খাত (অতিরিক্ত)' : 'Specific Sector'}>
                  <Select
                    id="flt-extra-cat"
                    value={filterExtraCategory}
                    onChange={(e) =>
                      setFilterExtraCategory(e.target.value as 'all' | CircularCategory)
                    }
                  >
                    <option value="all">{t.common.all}</option>
                    {CIRCULAR_CATEGORY_LIST.map((cat) => (
                      <option key={cat} value={cat}>
                        {getCircularCategoryLabel(cat, language)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field htmlFor="flt-jobtype" label={isBn ? 'চাকরির ধরন' : 'Job Type'}>
                  <Input
                    id="flt-jobtype"
                    value={filterJobType}
                    onChange={(e) => setFilterJobType(e.target.value)}
                    placeholder={isBn ? 'স্থায়ী / চুক্তিভিত্তিক' : 'Permanent / Contractual'}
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
                <Field htmlFor="flt-age" label={isBn ? 'সর্বোচ্চ বয়সসীমা' : 'Max Age Limit'}>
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
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={resetCircularFilters}
                  className="min-h-[44px] px-4 rounded-[14px] bg-[#F1EEFA] hover:bg-[#E4DDF8] dark:bg-[#251E3E] dark:hover:bg-[#312852] text-[13.5px] font-bold text-[#1D1733] dark:text-[#F4F1FF] cursor-pointer transition-colors"
                >
                  {isBn ? 'সব ফিল্টার রিসেট করুন' : 'Reset Filters'}
                </button>
              </div>
            </div>
          )}

          {/* ৪. তিনটি সংখ্যার বক্স: চলমান, মোট পদ, কাল শেষ */}
          <section
            aria-label={isBn ? 'চাকরির সারসংক্ষেপ' : 'Circular statistics'}
            className="grid grid-cols-3 gap-2.5 sm:gap-4"
          >
            <div className="bg-white dark:bg-[#19142B] rounded-[20px] border border-[#E7E2F7] dark:border-[#2C2447] p-3.5 sm:p-5 text-center shadow-[0_2px_10px_rgba(29,23,51,0.04)]">
              <div className="text-[24px] sm:text-[30px] font-bold leading-none tabular-nums text-[#0B6E4F] dark:text-[#34D399]">
                {localizeDigits(publishedCount, language)}
              </div>
              <div className="mt-1.5 text-[12.5px] sm:text-[13.5px] font-semibold text-[#5C5470] dark:text-[#B9B2D3]">
                {isBn ? 'চলমান' : 'Ongoing'}
              </div>
            </div>

            <div className="bg-white dark:bg-[#19142B] rounded-[20px] border border-[#E7E2F7] dark:border-[#2C2447] p-3.5 sm:p-5 text-center shadow-[0_2px_10px_rgba(29,23,51,0.04)]">
              <div className="text-[24px] sm:text-[30px] font-bold leading-none tabular-nums text-[#1D1733] dark:text-[#F4F1FF]">
                {localizeDigits(totalOpenVacancies, language)}
              </div>
              <div className="mt-1.5 text-[12.5px] sm:text-[13.5px] font-semibold text-[#5C5470] dark:text-[#B9B2D3]">
                {isBn ? 'মোট পদ' : 'Total Posts'}
              </div>
            </div>

            <div className="bg-white dark:bg-[#19142B] rounded-[20px] border border-[#E7E2F7] dark:border-[#2C2447] p-3.5 sm:p-5 text-center shadow-[0_2px_10px_rgba(29,23,51,0.04)]">
              <div className="text-[24px] sm:text-[30px] font-bold leading-none tabular-nums text-[#D9234B] dark:text-[#FB7185]">
                {localizeDigits(endingTomorrowCount, language)}
              </div>
              <div className="mt-1.5 text-[12.5px] sm:text-[13.5px] font-semibold text-[#5C5470] dark:text-[#B9B2D3]">
                {isBn ? 'কাল শেষ' : 'Ends Tomorrow'}
              </div>
            </div>
          </section>

          {/* ৫. ক্যাটাগরি: সব, সরকারি, ব্যাংক, শিক্ষা, প্রতিরক্ষা */}
          <div
            role="tablist"
            aria-label={isBn ? 'চাকরির ক্যাটাগরি' : 'Job categories'}
            className="flex items-center gap-2 overflow-x-auto pb-1"
          >
            {categoryTabs.map((cat) => {
              const active = circCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setCircCategory(cat.id)}
                  className={`min-h-[44px] px-4 sm:px-5 rounded-[16px] text-[14px] font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0B6E4F] text-white border-[#0B6E4F] shadow-xs'
                      : 'bg-white dark:bg-[#19142B] text-[#1D1733] dark:text-[#E5E0F7] border-[#E5DFF6] dark:border-[#2D2548] hover:border-[#0B6E4F]/50'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* ৬. কার্ড: বাঁয়ে শেষ তারিখের রঙিন ব্লক, বাকি দিন, প্রতিষ্ঠান, পদসংখ্যা, আবেদন পদ্ধতি ও দুটি বাটন */}
          {circularsLoading ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
              <CardSkeleton rows={3} />
              <CardSkeleton rows={3} />
            </div>
          ) : filteredCirculars.length === 0 ? (
            <div className="bg-white dark:bg-[#19142B] rounded-[20px] border border-[#E7E2F7] dark:border-[#2C2447] p-4 shadow-[0_2px_10px_rgba(29,23,51,0.04)]">
              <EmptyState
                icon={<Sparkles className="h-5 w-5 text-[#0B6E4F]" />}
                title={
                  circularStatusTab === 'expired'
                    ? isBn
                      ? 'কোনো মেয়াদোত্তীর্ণ সার্কুলার নেই'
                      : 'No expired circulars'
                    : isBn
                      ? 'এই মুহূর্তে কোনো চলমান সার্কুলার নেই'
                      : 'No active job circulars match'
                }
                description={
                  isBn
                    ? 'ফিল্টার রিসেট করুন অথবা অটো কালেকশন ট্যাব থেকে সরকারি/বেসরকারি উৎস স্ক্যান করুন।'
                    : 'Reset your filters or scan sources from the Auto Collection tab.'
                }
                actionLabel={
                  activeAdvancedFilterCount > 0 || circCategory !== 'all' || circQuery
                    ? isBn
                      ? 'সব ফিল্টার রিসেট করুন'
                      : 'Reset Filters'
                    : isBn
                      ? 'অটো কালেকশন খুলুন'
                      : 'Open Collection Dashboard'
                }
                onAction={
                  activeAdvancedFilterCount > 0 || circCategory !== 'all' || circQuery
                    ? resetCircularFilters
                    : () => setMainTab('admin')
                }
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
              {filteredCirculars.map((circ) => {
                const daysRemaining = getDaysRemaining(circ.applicationDeadline ?? undefined, todayIso);
                const isExpired =
                  circularStatusTab === 'expired' ||
                  circ.verificationStatus === 'expired' ||
                  (daysRemaining !== null && daysRemaining < 0);
                const accent = getCircularUrgencyAccent(daysRemaining, isExpired);
                const deadlineParts = getDeadlineBlockParts(circ.applicationDeadline, language);
                const countdownText = formatCircularCountdown(
                  circ.applicationDeadline,
                  language,
                  todayIso,
                );
                const safeApplyUrl = isSafeHttpUrl(circ.officialApplicationUrl)
                  ? circ.officialApplicationUrl
                  : '';
                const onlineApply =
                  !isExpired &&
                  isOnlineApplicationCircular(circ.officialApplicationUrl, circ.applicationProcess);
                const modeLabel = getShortApplicationMode(
                  circ.officialApplicationUrl,
                  circ.applicationProcess,
                  language,
                );
                const vacancyNum = extractVacancyNumber(circ.vacancyCount);
                const vacancyDisplay =
                  vacancyNum > 0
                    ? isBn
                      ? `${localizeDigits(vacancyNum, 'bn')} পদ`
                      : `${vacancyNum} Posts`
                    : formatNoticeValue(circ.vacancyCount, language);
                const showPostSubtitle =
                  circ.postTitle &&
                  circ.postTitle !== 'উল্লেখ নেই' &&
                  circ.postTitle.trim().toLowerCase() !==
                    circ.organizationName.trim().toLowerCase();

                return (
                  <article
                    key={circ.id}
                    className="flex items-stretch gap-3 sm:gap-3.5 min-w-0"
                  >
                    {/* বাঁয়ে শেষ তারিখের রঙিন ব্লক */}
                    <div
                      className="w-[68px] sm:w-[76px] shrink-0 rounded-[20px] flex flex-col items-center justify-center text-white px-2 py-3 select-none shadow-sm"
                      style={{ backgroundColor: accent.hex }}
                      aria-label={
                        circ.applicationDeadline
                          ? formatDateBD(circ.applicationDeadline, language)
                          : isBn
                            ? 'শেষ তারিখ উল্লেখ নেই'
                            : 'Deadline in notice'
                      }
                    >
                      {deadlineParts ? (
                        <>
                          <span className="text-[25px] sm:text-[28px] font-bold leading-none tabular-nums">
                            {deadlineParts.day}
                          </span>
                          <span className="text-[13px] font-medium mt-1 leading-none opacity-95">
                            {deadlineParts.month}
                          </span>
                        </>
                      ) : (
                        <>
                          <Calendar className="h-5 w-5 opacity-95" />
                          <span className="text-[11px] font-semibold mt-1 leading-tight text-center">
                            {isBn ? 'দেখুন' : 'Notice'}
                          </span>
                        </>
                      )}
                    </div>

                    {/* ডানে সাদা কার্ড (rounded-[20px], curved colored left edge) */}
                    <div className="flex-1 min-w-0 bg-white dark:bg-[#19142B] rounded-[20px] relative overflow-hidden p-4 sm:p-5 border border-[#ECE8F8] dark:border-[#2C2447] shadow-[0_3px_14px_rgba(29,23,51,0.05)] flex flex-col justify-between gap-3">
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-0 bottom-0 w-[6px]"
                        style={{ backgroundColor: accent.hex }}
                      />

                      <div className="pl-2.5 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-[17px] sm:text-[18px] font-bold text-[#1D1733] dark:text-[#F4F1FF] leading-snug break-words">
                            {formatNoticeValue(circ.organizationName, language)}
                          </h3>
                          {circ.isRevised && (
                            <span className="shrink-0 px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#FFF4E5] text-[#D96B08] dark:bg-[#D96B08]/20 dark:text-[#FB923C]">
                              {isBn ? 'সংশোধিত' : 'Revised'}
                            </span>
                          )}
                        </div>

                        {showPostSubtitle && (
                          <p className="text-[13.5px] font-medium text-[#4A4263] dark:text-[#C5BEDD] line-clamp-1">
                            {circ.postTitle}
                          </p>
                        )}

                        <p className="text-[13.5px] font-medium text-[#5C5470] dark:text-[#B9B2D3]">
                          {vacancyDisplay} · {modeLabel}
                        </p>

                        <p className={`text-[14px] font-bold pt-0.5 ${accent.softTextClass}`}>
                          {countdownText}
                        </p>
                      </div>

                      {/* দুটি বাটন (min-h-[44px]) */}
                      <div className="pl-2.5 grid grid-cols-2 gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailFocusRules(false);
                            setSelectedCircular(circ);
                          }}
                          className="min-h-[44px] px-3 rounded-[14px] bg-[#F1EEFA] hover:bg-[#E4DDF8] dark:bg-[#251E3E] dark:hover:bg-[#312852] text-[#1D1733] dark:text-[#F4F1FF] text-[14px] font-bold inline-flex items-center justify-center transition-colors cursor-pointer"
                        >
                          {isBn ? 'বিস্তারিত' : 'Details'}
                        </button>

                        {onlineApply && safeApplyUrl ? (
                          <a
                            href={safeApplyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[44px] px-3 rounded-[14px] bg-[#0B6E4F] hover:bg-[#09593F] text-white text-[14px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <span>{isBn ? 'আবেদন করুন' : 'Apply Now'}</span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setDetailFocusRules(true);
                              setSelectedCircular(circ);
                            }}
                            className="min-h-[44px] px-3 rounded-[14px] bg-[#1D1733] hover:bg-[#2D254B] dark:bg-[#0B6E4F] dark:hover:bg-[#09593F] text-white text-[14px] font-bold inline-flex items-center justify-center transition-colors cursor-pointer"
                          >
                            {isBn ? 'আবেদনের নিয়ম' : 'Apply Rules'}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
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

      {/* Circular Detail Page View */}
      <JobCircularDetailModal
        circular={selectedCircular}
        open={Boolean(selectedCircular)}
        onClose={() => {
          setSelectedCircular(null);
          setDetailFocusRules(false);
        }}
        language={language}
        onSaveToTracker={(c) => void handleSaveCircularToTracker(c)}
        savingToTracker={savingToTrackerId === selectedCircular?.id}
        savedCircularIds={savedCircularIds}
        focusRulesOnOpen={detailFocusRules}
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
