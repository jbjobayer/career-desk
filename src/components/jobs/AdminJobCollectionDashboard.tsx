import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CopyCheck,
  Database,
  ExternalLink,
  FileSearch,
  FileUp,
  Globe,
  Loader2,
  Pencil,
  Play,
  Plus,
  Power,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  approveAndPublishCircular,
  checkJobAdminStatus,
  claimInitialJobAdmin,
  computeCollectionMetrics,
  createJobSource,
  fetchAdminAllCirculars,
  fetchAdminJobSources,
  fetchAdminScanAndExtractionLogs,
  ingestDirectCircular,
  markCircularAsDuplicate,
  rejectCircular,
  triggerDueSourcesScan,
  triggerExpiryCheck,
  triggerSingleSourceScan,
  updateJobSource,
  type CreateOrUpdateSourceInput,
} from '../../services/jobCollectorService';
import type {
  CircularCategory,
  CircularVerificationStatus,
  JobCircular,
  JobCircularExtractionLog,
  JobSource,
  JobSourcePriorityTier,
  JobSourceScanLog,
  JobSourceSector,
  JobSourceType,
  Language,
} from '../../types/career';
import { formatDateBD, formatRelativeTimeBD, localizeDigits } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field, Input, Select, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { StateNotice } from '../ui/StateNotice';
import {
  BD_DIVISIONS,
  CIRCULAR_CATEGORY_LIST,
  getCircularCategoryLabel,
  getVerificationStatusClass,
  getVerificationStatusLabel,
  isSafeHttpUrl,
} from './circularConstants';

interface AdminJobCollectionDashboardProps {
  language: Language;
  onDataMutated?: () => void;
}

type AdminSubTab = 'review' | 'sources' | 'logs';

const SOURCE_GROUP_OPTIONS = [
  { value: 'teletalk_alljobs', bn: 'Teletalk Alljobs', en: 'Teletalk Alljobs' },
  { value: 'bpsc', bn: 'BPSC', en: 'BPSC' },
  { value: 'national_portal', bn: 'জাতীয় পোর্টাল', en: 'National Portal' },
  { value: 'ministry_directorate', bn: 'মন্ত্রণালয় ও অধিদপ্তর', en: 'Ministries & Directorates' },
  { value: 'govt_bank', bn: 'সরকারি ব্যাংক ও আর্থিক', en: 'Govt Banks' },
  { value: 'govt_university', bn: 'সরকারি বিশ্ববিদ্যালয়', en: 'Govt Universities' },
  { value: 'govt_hospital_edu', bn: 'সরকারি হাসপাতাল ও শিক্ষা', en: 'Govt Hospitals & Edu' },
  { value: 'bdjobs', bn: 'Bdjobs / জব পোর্টাল', en: 'Bdjobs / Portal' },
  { value: 'private_bank', bn: 'বেসরকারি ব্যাংক', en: 'Private Banks' },
  { value: 'private_university', bn: 'বেসরকারি বিশ্ববিদ্যালয়', en: 'Private Universities' },
  { value: 'ngo', bn: 'এনজিও', en: 'NGOs' },
  { value: 'company_career', bn: 'কোম্পানি ক্যারিয়ার পেজ', en: 'Company Career Pages' },
];

const emptySourceForm = (): CreateOrUpdateSourceInput => ({
  name: '',
  nameBn: '',
  sector: 'government',
  sourceGroup: 'ministry_directorate',
  categoryHint: 'government',
  baseUrl: '',
  feedUrl: '',
  sourceType: 'public_html',
  priorityTier: 'govt',
  scanIntervalMinutes: 60,
  respectRobotsTxt: true,
  isOfficialSource: true,
  isActive: true,
});

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function AdminJobCollectionDashboard({
  language,
  onDataMutated,
}: AdminJobCollectionDashboardProps) {
  const isBn = language === 'bn';
  const { user } = useAuth();

  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [canClaimInitial, setCanClaimInitial] = useState(false);
  const [missingSchema, setMissingSchema] = useState(false);
  const [claimingAdmin, setClaimingAdmin] = useState(false);

  const [loading, setLoading] = useState(false);
  const [sources, setSources] = useState<JobSource[]>([]);
  const [circulars, setCirculars] = useState<JobCircular[]>([]);
  const [scanLogs, setScanLogs] = useState<JobSourceScanLog[]>([]);
  const [extractionLogs, setExtractionLogs] = useState<JobCircularExtractionLog[]>([]);

  const [subTab, setSubTab] = useState<AdminSubTab>('review');
  const [reviewFilter, setReviewFilter] = useState<'needs_review' | CircularVerificationStatus | 'all'>(
    'needs_review',
  );
  const [sourceSectorFilter, setSourceSectorFilter] = useState<'all' | JobSourceSector>('all');
  const [logsView, setLogsView] = useState<'scan' | 'extraction'>('scan');

  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Action busy states
  const [scanningAll, setScanningAll] = useState(false);
  const [scanningSourceId, setScanningSourceId] = useState<string | null>(null);
  const [runningExpiry, setRunningExpiry] = useState(false);
  const [actionCircularId, setActionCircularId] = useState<string | null>(null);

  // Direct URL / File ingest form
  const [ingestUrl, setIngestUrl] = useState('');
  const [ingestFile, setIngestFile] = useState<File | null>(null);
  const [ingestCategory, setIngestCategory] = useState<CircularCategory>('government');
  const [ingestSector, setIngestSector] = useState<JobSourceSector>('government');
  const [ingestOfficial, setIngestOfficial] = useState(true);
  const [ingesting, setIngesting] = useState(false);

  // Source Add/Edit Modal
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [editingSourceId, setEditingSourceId] = useState<string | null>(null);
  const [sourceForm, setSourceForm] = useState<CreateOrUpdateSourceInput>(emptySourceForm());
  const [savingSource, setSavingSource] = useState(false);

  // Circular Edit & Approve Modal
  const [editCircular, setEditCircular] = useState<JobCircular | null>(null);
  const [editForm, setEditForm] = useState<Partial<JobCircular>>({});
  const [savingCircularEdit, setSavingCircularEdit] = useState(false);

  // Duplicate link selector
  const [duplicateSourceTarget, setDuplicateSourceTarget] = useState<JobCircular | null>(null);
  const [duplicateTargetId, setDuplicateTargetId] = useState<string>('');

  const notifySuccess = (msg: string) => {
    setBannerError(null);
    setBannerSuccess(msg);
    window.setTimeout(() => {
      setBannerSuccess((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setBannerError(null);

    const [srcRes, circRes, logsRes] = await Promise.all([
      fetchAdminJobSources(language),
      fetchAdminAllCirculars(language),
      fetchAdminScanAndExtractionLogs(language),
    ]);

    if (srcRes.missingSchema || circRes.missingSchema) {
      setMissingSchema(true);
      setLoading(false);
      return;
    }

    if (srcRes.error) setBannerError(srcRes.error);
    else if (circRes.error) setBannerError(circRes.error);

    setSources(srcRes.data ?? []);
    setCirculars(circRes.data ?? []);
    setScanLogs(logsRes.scanLogs);
    setExtractionLogs(logsRes.extractionLogs);
    setLoading(false);
  }, [language]);

  const verifyAdminAccess = useCallback(async () => {
    setCheckingAdmin(true);
    const status = await checkJobAdminStatus();
    setMissingSchema(status.missingSchema);
    setIsAdmin(status.isAdmin);
    setCanClaimInitial(status.canClaimInitial);
    setCheckingAdmin(false);
    if (status.isAdmin && !status.missingSchema) {
      await loadAdminData();
    }
  }, [loadAdminData]);

  useEffect(() => {
    void verifyAdminAccess();
  }, [verifyAdminAccess]);

  const handleClaimInitialAdmin = async () => {
    setClaimingAdmin(true);
    setBannerError(null);
    const res = await claimInitialJobAdmin(language);
    setClaimingAdmin(false);
    if (res.error) {
      setBannerError(res.error);
      return;
    }
    if (res.data) {
      notifySuccess(
        isBn
          ? 'অ্যাডমিন অ্যাক্সেস সফলভাবে সক্রিয় হয়েছে!'
          : 'Initial job collector admin access activated!',
      );
      await verifyAdminAccess();
    } else {
      setCanClaimInitial(false);
      setBannerError(
        isBn
          ? 'ইতিমধ্যেই অ্যাডমিন নির্ধারিত রয়েছে। বর্তমান অ্যাডমিনের মাধ্যমে অনুমোদন নিন।'
          : 'An admin already exists. Ask an existing admin to grant access.',
      );
    }
  };

  const metrics = useMemo(
    () => computeCollectionMetrics(sources, circulars, scanLogs),
    [sources, circulars, scanLogs],
  );

  const sourceNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of sources) {
      map.set(s.id, isBn ? s.nameBn || s.name : s.name);
    }
    return map;
  }, [sources, isBn]);

  const filteredCirculars = useMemo(() => {
    return circulars.filter((c) => {
      if (reviewFilter === 'all') return true;
      return c.verificationStatus === reviewFilter;
    });
  }, [circulars, reviewFilter]);

  const filteredSources = useMemo(() => {
    return sources.filter((s) =>
      sourceSectorFilter === 'all' ? true : s.sector === sourceSectorFilter,
    );
  }, [sources, sourceSectorFilter]);

  const handleScanSingleSource = async (sourceId: string) => {
    setScanningSourceId(sourceId);
    setBannerError(null);
    const res = await triggerSingleSourceScan(sourceId, language);
    setScanningSourceId(null);
    if (res.error) {
      setBannerError(res.error);
      return;
    }
    notifySuccess(
      isBn
        ? `স্ক্যান সম্পন্ন: ${localizeDigits(res.data?.itemsFound ?? 0, language)}টি লিংক, নতুন ${localizeDigits(
            res.data?.newCirculars ?? 0,
            language,
          )}টি`
        : `Scan complete: ${res.data?.itemsFound ?? 0} found, ${res.data?.newCirculars ?? 0} new`,
    );
    await loadAdminData();
    onDataMutated?.();
  };

  const handleScanDue = async (forceAll: boolean) => {
    setScanningAll(true);
    setBannerError(null);
    const res = await triggerDueSourcesScan(forceAll, language);
    setScanningAll(false);
    if (res.error) {
      setBannerError(res.error);
      return;
    }
    notifySuccess(
      isBn
        ? `${localizeDigits(res.data?.scanned ?? 0, language)}টি উৎস স্ক্যান সম্পন্ন হয়েছে।`
        : `Scanned ${res.data?.scanned ?? 0} sources.`,
    );
    await loadAdminData();
    onDataMutated?.();
  };

  const handleRunExpiry = async () => {
    setRunningExpiry(true);
    const res = await triggerExpiryCheck(language);
    setRunningExpiry(false);
    if (res.error) {
      setBannerError(res.error);
      return;
    }
    notifySuccess(
      isBn
        ? `${localizeDigits(res.data?.expiredCount ?? 0, language)}টি মেয়াদোত্তীর্ণ সার্কুলার আপডেট করা হয়েছে।`
        : `Updated ${res.data?.expiredCount ?? 0} expired circulars.`,
    );
    await loadAdminData();
    onDataMutated?.();
  };

  const handleDirectIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ingestUrl.trim() && !ingestFile) {
      setBannerError(
        isBn
          ? 'সার্কুলার URL দিন অথবা PDF/ছবি ফাইল আপলোড করুন।'
          : 'Provide a circular URL or upload a PDF/image file.',
      );
      return;
    }
    if (ingestUrl.trim() && !isSafeHttpUrl(ingestUrl.trim())) {
      setBannerError(
        isBn ? 'শুধু বৈধ http:// বা https:// লিংক দিন।' : 'Enter a valid http:// or https:// URL.',
      );
      return;
    }

    setIngesting(true);
    setBannerError(null);
    try {
      let fileBase64: string | undefined;
      let fileMimeType: string | undefined;
      let fileName: string | undefined;
      if (ingestFile) {
        if (ingestFile.size > 15 * 1024 * 1024) {
          setIngesting(false);
          setBannerError(
            isBn ? 'সর্বোচ্চ ১৫ মেগাবাইট ফাইল আপলোড করা যাবে।' : 'Maximum file size is 15MB.',
          );
          return;
        }
        fileBase64 = await readFileAsBase64(ingestFile);
        fileMimeType = ingestFile.type || 'application/pdf';
        fileName = ingestFile.name;
      }

      const res = await ingestDirectCircular(
        {
          circularUrl: ingestUrl.trim() || undefined,
          fileBase64,
          fileMimeType,
          fileName,
          categoryHint: ingestCategory,
          sectorHint: ingestSector,
          isOfficialSource: ingestOfficial,
        },
        language,
      );

      setIngesting(false);
      if (res.error) {
        setBannerError(res.error);
        return;
      }

      notifySuccess(
        `${res.data?.message ?? ''} (${isBn ? 'স্কোর' : 'Score'}: ${localizeDigits(
          res.data?.confidenceScore ?? 0,
          language,
        )}%)`,
      );
      setIngestUrl('');
      setIngestFile(null);
      await loadAdminData();
      onDataMutated?.();
    } catch (err) {
      setIngesting(false);
      setBannerError(err instanceof Error ? err.message : 'Failed to process circular.');
    }
  };

  const handleToggleSourceActive = async (source: JobSource) => {
    const res = await updateJobSource(source.id, { isActive: !source.isActive }, language);
    if (res.error) {
      setBannerError(res.error);
      return;
    }
    setSources((prev) => prev.map((s) => (s.id === source.id && res.data ? res.data : s)));
  };

  const handleChangeSourceInterval = async (source: JobSource, minutes: number) => {
    const res = await updateJobSource(source.id, { scanIntervalMinutes: minutes }, language);
    if (res.error) {
      setBannerError(res.error);
      return;
    }
    setSources((prev) => prev.map((s) => (s.id === source.id && res.data ? res.data : s)));
  };

  const openAddSource = () => {
    setEditingSourceId(null);
    setSourceForm(emptySourceForm());
    setSourceModalOpen(true);
  };

  const openEditSource = (src: JobSource) => {
    setEditingSourceId(src.id);
    setSourceForm({
      name: src.name,
      nameBn: src.nameBn,
      sector: src.sector,
      sourceGroup: src.sourceGroup,
      categoryHint: src.categoryHint,
      baseUrl: src.baseUrl,
      feedUrl: src.feedUrl,
      sourceType: src.sourceType,
      priorityTier: src.priorityTier,
      scanIntervalMinutes: src.scanIntervalMinutes,
      respectRobotsTxt: src.respectRobotsTxt,
      isOfficialSource: src.isOfficialSource,
      isActive: src.isActive,
    });
    setSourceModalOpen(true);
  };

  const handleSaveSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceForm.name.trim() || !isSafeHttpUrl(sourceForm.baseUrl)) {
      setBannerError(
        isBn
          ? 'উৎসের নাম ও বৈধ http/https ওয়েবসাইট URL দিন।'
          : 'Provide source name and valid http/https URL.',
      );
      return;
    }
    setSavingSource(true);
    const res = editingSourceId
      ? await updateJobSource(editingSourceId, sourceForm, language)
      : await createJobSource(sourceForm, language);
    setSavingSource(false);

    if (res.error) {
      setBannerError(res.error);
      return;
    }
    setSourceModalOpen(false);
    notifySuccess(isBn ? 'চাকরির উৎস সংরক্ষিত হয়েছে।' : 'Job source saved.');
    await loadAdminData();
  };

  const handleApprovePublish = async (circular: JobCircular, customEdits?: Partial<JobCircular>) => {
    if (!user?.id) return;
    setActionCircularId(circular.id);
    const res = await approveAndPublishCircular(circular.id, user.id, customEdits ?? null, language);
    setActionCircularId(null);
    if (res.error) {
      setBannerError(res.error);
      return;
    }
    notifySuccess(isBn ? 'সার্কুলারটি অনুমোদন ও প্রকাশ করা হয়েছে।' : 'Circular approved and published.');
    setEditCircular(null);
    await loadAdminData();
    onDataMutated?.();
  };

  const handleReject = async (circularId: string) => {
    if (!user?.id) return;
    setActionCircularId(circularId);
    const res = await rejectCircular(circularId, user.id, language);
    setActionCircularId(null);
    if (res.error) {
      setBannerError(res.error);
      return;
    }
    notifySuccess(isBn ? 'সার্কুলারটি বাতিল চিহ্নিত করা হয়েছে।' : 'Circular rejected.');
    await loadAdminData();
    onDataMutated?.();
  };

  const openEditCircularModal = (c: JobCircular) => {
    setEditCircular(c);
    setEditForm({
      organizationName: c.organizationName,
      postTitle: c.postTitle,
      vacancyCount: c.vacancyCount,
      jobType: c.jobType,
      educationalQualification: c.educationalQualification,
      experienceRequirement: c.experienceRequirement,
      ageLimit: c.ageLimit,
      genderRequirement: c.genderRequirement,
      salaryGrade: c.salaryGrade,
      applicationStartDate: c.applicationStartDate ?? '',
      applicationDeadline: c.applicationDeadline ?? '',
      applicationDeadlineText: c.applicationDeadlineText,
      applicationFee: c.applicationFee,
      applicationProcess: c.applicationProcess,
      organizationAddress: c.organizationAddress,
      officialCircularUrl: c.officialCircularUrl,
      officialApplicationUrl: c.officialApplicationUrl,
      category: c.category,
      division: c.division,
      district: c.district,
    });
  };

  const handleConfirmDuplicate = async () => {
    if (!user?.id || !duplicateSourceTarget || !duplicateTargetId) return;
    setActionCircularId(duplicateSourceTarget.id);
    const res = await markCircularAsDuplicate(
      duplicateSourceTarget.id,
      duplicateTargetId,
      user.id,
      language,
    );
    setActionCircularId(null);
    if (res.error) {
      setBannerError(res.error);
      return;
    }
    setDuplicateSourceTarget(null);
    setDuplicateTargetId('');
    notifySuccess(isBn ? 'ডুপ্লিকেট হিসেবে লিংক করা হয়েছে।' : 'Marked as duplicate.');
    await loadAdminData();
    onDataMutated?.();
  };

  if (checkingAdmin) {
    return (
      <Card className="flex items-center justify-center py-12 gap-3 text-[#475569] dark:text-[#94A3B8]">
        <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
        <span className="text-[14px] font-medium">
          {isBn ? 'অ্যাডমিন অনুমোদন যাচাই হচ্ছে...' : 'Checking admin permissions...'}
        </span>
      </Card>
    );
  }

  if (missingSchema) {
    return (
      <StateNotice
        tone="error"
        title={isBn ? 'ডাটাবেস মাইগ্রেশন প্রয়োজন' : 'Database Migration Required'}
        message={
          isBn
            ? 'Automatic Job Collection চালু করতে supabase/migrations/20270102120000_create_automatic_job_collection.sql ফাইলটি Supabase SQL Editor-এ রান করুন।'
            : 'Run supabase/migrations/20270102120000_create_automatic_job_collection.sql in your Supabase SQL Editor.'
        }
        retryLabel={isBn ? 'পুনরায় যাচাই করুন' : 'Retry'}
        onRetry={() => void verifyAdminAccess()}
      />
    );
  }

  if (!isAdmin) {
    return (
      <Card className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-2xl bg-blue-50 dark:bg-blue-950/35 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-[16px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {isBn
                ? 'Automatic Job Collection অ্যাডমিন প্যানেল'
                : 'Automatic Job Collection Admin Dashboard'}
            </h3>
            <p className="text-[13.5px] text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
              {canClaimInitial
                ? isBn
                  ? 'উৎস ব্যবস্থাপনা, AI স্ক্যান ও রিভিউ অনুমোদন নিয়ন্ত্রণ করতে আপনি প্রথম অ্যাডমিন হিসেবে নিজের অ্যাকাউন্ট সক্রিয় করতে পারেন।'
                  : 'Claim initial admin access to manage job sources, run scans, and approve circulars.'
                : isBn
                  ? 'এই প্যানেলটি শুধু অনুমোদিত অ্যাডমিনের জন্য সংরক্ষিত। সাধারণ ব্যবহারকারীরা প্রকাশিত সব সার্কুলার দেখতে ও আবেদন করতে পারবেন।'
                  : 'This dashboard is restricted to authorized admins. Published circulars remain visible to all users.'}
            </p>
          </div>
        </div>

        {bannerError && <StateNotice tone="error" message={bannerError} />}

        {canClaimInitial && (
          <div>
            <Button
              variant="primary"
              onClick={() => void handleClaimInitialAdmin()}
              disabled={claimingAdmin}
            >
              {claimingAdmin ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              <span>
                {isBn
                  ? 'অ্যাডমিন প্যানেল সক্রিয় করুন'
                  : 'Activate Admin Dashboard'}
              </span>
            </Button>
          </div>
        )}
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {bannerError && <StateNotice tone="error" message={bannerError} />}
      {bannerSuccess && <StateNotice tone="success" message={bannerSuccess} />}

      {/* 9 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { labelBn: 'মোট উৎস', labelEn: 'Total Sources', value: metrics.totalSources, tone: 'text-[#0F172A] dark:text-white' },
          { labelBn: 'সক্রিয় উৎস', labelEn: 'Active Sources', value: metrics.activeSources, tone: 'text-emerald-700 dark:text-emerald-400' },
          { labelBn: 'আজকের স্ক্যান', labelEn: "Today's Scans", value: metrics.todayScans, tone: 'text-blue-700 dark:text-blue-400' },
          { labelBn: 'আজ নতুন সার্কুলার', labelEn: 'New Today', value: metrics.todayNewCirculars, tone: 'text-indigo-700 dark:text-indigo-400' },
          { labelBn: 'স্বয়ংক্রিয় প্রকাশিত', labelEn: 'Auto Published', value: metrics.autoPublishedCount, tone: 'text-emerald-700 dark:text-emerald-400' },
          { labelBn: 'রিভিউ অপেক্ষমাণ', labelEn: 'Needs Review', value: metrics.needsReviewCount, tone: 'text-amber-700 dark:text-amber-400' },
          { labelBn: 'ডুপ্লিকেট শনাক্ত', labelEn: 'Duplicates', value: metrics.duplicateCount, tone: 'text-violet-700 dark:text-violet-400' },
          { labelBn: 'মেয়াদোত্তীর্ণ', labelEn: 'Expired', value: metrics.expiredCount, tone: 'text-slate-600 dark:text-slate-300' },
          { labelBn: 'ব্যর্থ স্ক্যান', labelEn: 'Failed Scans', value: metrics.failedScansCount, tone: 'text-rose-700 dark:text-rose-400' },
        ].map((kpi) => (
          <Card key={kpi.labelEn} padded={false} className="px-4 py-3.5">
            <div className="text-[12px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              {isBn ? kpi.labelBn : kpi.labelEn}
            </div>
            <div className={`mt-1 text-[22px] font-bold tabular-nums ${kpi.tone}`}>
              {localizeDigits(kpi.value, language)}
            </div>
          </Card>
        ))}
      </div>

      {/* Control Actions + Direct AI Circular Extractor */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h3 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#2563EB]" />
              <span>
                {isBn
                  ? 'স্বয়ংক্রিয় সংগ্রহ ও সরাসরি AI সার্কুলার বিশ্লেষণ'
                  : 'Automated Scan & Direct AI Circular Analyzer'}
              </span>
            </h3>
            <p className="text-[12.5px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
              {isBn
                ? 'সরকারি/বেসরকারি সার্কুলার লিংক বা PDF/ছবি আপলোড করে ১৮টি ফিল্ড স্বয়ংক্রিয়ভাবে সংগ্রহ ও যাচাই করুন।'
                : 'Scan configured official sources or submit any public URL, PDF, or circular image for OCR + 18-field AI extraction.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              disabled={scanningAll}
              onClick={() => void handleScanDue(false)}
            >
              {scanningAll ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              <span>{isBn ? 'নির্ধারিত উৎস স্ক্যান' : 'Scan Due Sources'}</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={scanningAll}
              onClick={() => void handleScanDue(true)}
            >
              <Globe className="h-4 w-4" />
              <span>{isBn ? 'সব সক্রিয় উৎস স্ক্যান' : 'Scan All Active'}</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={runningExpiry}
              onClick={() => void handleRunExpiry()}
            >
              {runningExpiry ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Clock className="h-4 w-4" />
              )}
              <span>{isBn ? 'মেয়াদোত্তীর্ণ পরীক্ষা' : 'Check Expiry'}</span>
            </Button>
            <Button
              variant="secondary"
              size="icon"
              disabled={loading}
              onClick={() => void loadAdminData()}
              aria-label={isBn ? 'রিফ্রেশ' : 'Refresh'}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleDirectIngest(e)}
          className="rounded-xl border border-[#DCE4F0] dark:border-[#24324D] bg-[#F8FAFE] dark:bg-[#0E1626] p-3.5 space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <Input
                type="url"
                value={ingestUrl}
                onChange={(e) => setIngestUrl(e.target.value)}
                placeholder={
                  isBn
                    ? 'সার্কুলার পেজ বা PDF লিংক দিন (https://...)'
                    : 'Circular page or PDF URL (https://...)'
                }
              />
            </div>

            <div className="md:col-span-3">
              <label className="flex items-center justify-center gap-2 h-[42px] px-3 rounded-xl border border-dashed border-[#94A3B8] dark:border-[#36496C] bg-white dark:bg-[#121B2E] text-[13px] font-medium text-[#334155] dark:text-[#CBD5E1] cursor-pointer hover:border-[#2563EB] truncate">
                <FileUp className="h-4 w-4 text-[#2563EB] shrink-0" />
                <span className="truncate">
                  {ingestFile
                    ? ingestFile.name
                    : isBn
                      ? 'PDF / ছবি আপলোড'
                      : 'Upload PDF / Image'}
                </span>
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => setIngestFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <div className="md:col-span-2">
              <Select
                aria-label="Sector"
                value={ingestSector}
                onChange={(e) => setIngestSector(e.target.value as JobSourceSector)}
              >
                <option value="government">{isBn ? 'সরকারি' : 'Government'}</option>
                <option value="private">{isBn ? 'বেসরকারি' : 'Private'}</option>
              </Select>
            </div>

            <div className="md:col-span-2">
              <Select
                aria-label="Category"
                value={ingestCategory}
                onChange={(e) => setIngestCategory(e.target.value as CircularCategory)}
              >
                {CIRCULAR_CATEGORY_LIST.map((c) => (
                  <option key={c} value={c}>
                    {getCircularCategoryLabel(c, language)}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={ingestOfficial}
                onChange={(e) => setIngestOfficial(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>
                {isBn
                  ? 'অফিসিয়াল যাচাইকৃত উৎস (উচ্চ-নিশ্চয়তায় স্বয়ংক্রিয় প্রকাশের যোগ্য)'
                  : 'Official verified source (eligible for auto-publish at >=85% confidence)'}
              </span>
            </label>

            <Button type="submit" variant="emerald" size="sm" disabled={ingesting}>
              {ingesting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSearch className="h-4 w-4" />
              )}
              <span>
                {ingesting
                  ? isBn
                    ? 'AI বিশ্লেষণ চলছে...'
                    : 'Analyzing...'
                  : isBn
                    ? 'সংগ্রহ ও যাচাই করুন'
                    : 'Extract & Verify'}
              </span>
            </Button>
          </div>
        </form>
      </Card>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#DCE4F0] dark:border-[#24324D] bg-white dark:bg-[#121B2E] p-1 gap-1">
          {[
            {
              id: 'review' as const,
              labelBn: `রিভিউ কিউ (${localizeDigits(metrics.needsReviewCount, language)})`,
              labelEn: `Review Queue (${metrics.needsReviewCount})`,
            },
            {
              id: 'sources' as const,
              labelBn: `উৎস ব্যবস্থাপনা (${localizeDigits(sources.length, language)})`,
              labelEn: `Sources (${sources.length})`,
            },
            {
              id: 'logs' as const,
              labelBn: 'স্ক্যান ও AI লগ',
              labelEn: 'Scan & Extraction Logs',
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                subTab === tab.id
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#1A263D]'
              }`}
            >
              {isBn ? tab.labelBn : tab.labelEn}
            </button>
          ))}
        </div>

        {subTab === 'sources' && (
          <Button variant="primary" size="sm" onClick={openAddSource}>
            <Plus className="h-4 w-4" />
            <span>{isBn ? 'নতুন উৎস যুক্ত করুন' : 'Add Job Source'}</span>
          </Button>
        )}
      </div>

      {/* Sub-tab 1: Review Queue */}
      {subTab === 'review' && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  'needs_review',
                  'published',
                  'expired',
                  'rejected',
                  'all',
                ] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setReviewFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-[12.5px] font-semibold border transition-colors cursor-pointer ${
                    reviewFilter === st
                      ? 'bg-[#0F2849] text-white border-[#0F2849] dark:bg-blue-600 dark:border-blue-600'
                      : 'bg-white dark:bg-[#121B2E] text-[#475569] dark:text-[#CBD5E1] border-[#DCE4F0] dark:border-[#24324D]'
                  }`}
                >
                  {st === 'all'
                    ? isBn
                      ? 'সবগুলো'
                      : 'All'
                    : getVerificationStatusLabel(st, language)}
                </button>
              ))}
            </div>
          </div>

          {filteredCirculars.length === 0 ? (
            <div className="py-10 text-center text-[13.5px] text-[#64748B] dark:text-[#94A3B8]">
              {isBn ? 'এই বিভাগে কোনো সার্কুলার নেই।' : 'No circulars in this status.'}
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0] dark:divide-[#24324D]">
              {filteredCirculars.map((c) => {
                const busy = actionCircularId === c.id;
                return (
                  <div key={c.id} className="py-4 first:pt-1 last:pb-1 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${getVerificationStatusClass(
                              c.verificationStatus,
                            )}`}
                          >
                            {getVerificationStatusLabel(c.verificationStatus, language)}
                          </span>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-700/40 dark:text-slate-200">
                            {getCircularCategoryLabel(c.category, language)}
                          </span>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 tabular-nums">
                            {isBn ? 'নিশ্চয়তা:' : 'Confidence:'}{' '}
                            {localizeDigits(c.confidenceScore, language)}%
                          </span>
                          {c.isRevised && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                              {isBn ? 'সংশোধিত' : 'Revised'}
                            </span>
                          )}
                        </div>
                        <h4 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {c.postTitle}
                        </h4>
                        <p className="text-[13px] text-[#334155] dark:text-[#CBD5E1]">
                          {c.organizationName} · {isBn ? 'শূন্যপদ:' : 'Vacancy:'} {c.vacancyCount} ·{' '}
                          {isBn ? 'শেষ তারিখ:' : 'Deadline:'}{' '}
                          {c.applicationDeadline
                            ? formatDateBD(c.applicationDeadline, language)
                            : c.applicationDeadlineText}
                        </p>
                        {Array.isArray(c.verificationNotes?.issues) &&
                          c.verificationNotes.issues.length > 0 && (
                            <p className="text-[12px] text-amber-700 dark:text-amber-300 flex items-center gap-1">
                              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                              <span>{c.verificationNotes.issues.join(' · ')}</span>
                            </p>
                          )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isSafeHttpUrl(c.officialCircularUrl) && (
                          <a
                            href={c.officialCircularUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-xl border border-[#CBD5E1] dark:border-[#36496C] text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5FD] dark:hover:bg-[#1A263D]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>{isBn ? 'মূল পেজ' : 'Source'}</span>
                          </a>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => openEditCircularModal(c)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>{isBn ? 'তথ্য সম্পাদনা' : 'Edit Fields'}</span>
                        </Button>
                        {c.verificationStatus !== 'published' && (
                          <Button
                            variant="emerald"
                            size="sm"
                            disabled={busy}
                            onClick={() => void handleApprovePublish(c)}
                          >
                            {busy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            <span>{isBn ? 'অনুমোদন ও প্রকাশ' : 'Approve & Publish'}</span>
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            setDuplicateSourceTarget(c);
                            setDuplicateTargetId('');
                          }}
                        >
                          <CopyCheck className="h-3.5 w-3.5" />
                          <span>{isBn ? 'ডুপ্লিকেট' : 'Duplicate'}</span>
                        </Button>
                        {c.verificationStatus !== 'rejected' && (
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={busy}
                            onClick={() => void handleReject(c.id)}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>{isBn ? 'বাতিল' : 'Reject'}</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Sub-tab 2: Sources */}
      {subTab === 'sources' && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'government', 'private'] as const).map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setSourceSectorFilter(sec)}
                className={`px-3 py-1.5 rounded-lg text-[12.5px] font-semibold border cursor-pointer ${
                  sourceSectorFilter === sec
                    ? 'bg-[#0F2849] text-white border-[#0F2849] dark:bg-blue-600 dark:border-blue-600'
                    : 'bg-white dark:bg-[#121B2E] text-[#475569] dark:text-[#CBD5E1] border-[#DCE4F0] dark:border-[#24324D]'
                }`}
              >
                {sec === 'all'
                  ? isBn
                    ? 'সব খাত'
                    : 'All Sectors'
                  : sec === 'government'
                    ? isBn
                      ? 'সরকারি উৎস'
                      : 'Government'
                    : isBn
                      ? 'বেসরকারি উৎস'
                      : 'Private'}
              </button>
            ))}
          </div>

          <div className="divide-y divide-[#E2E8F0] dark:divide-[#24324D]">
            {filteredSources.map((src) => {
              const scanning = scanningSourceId === src.id;
              return (
                <div
                  key={src.id}
                  className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          src.isActive ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                      <h4 className="text-[14.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {isBn ? src.nameBn || src.name : src.name}
                      </h4>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 dark:bg-slate-700/50 text-slate-700 dark:text-slate-200 uppercase">
                        {src.sourceType}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300">
                        {src.sector === 'government'
                          ? isBn
                            ? 'সরকারি'
                            : 'Govt'
                          : isBn
                            ? 'বেসরকারি'
                            : 'Private'}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] truncate">
                      {src.feedUrl || src.baseUrl}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#475569] dark:text-[#CBD5E1]">
                      <span>
                        {isBn ? 'শেষ স্ক্যান:' : 'Last Scan:'}{' '}
                        {src.lastScanAt
                          ? formatRelativeTimeBD(src.lastScanAt, language)
                          : isBn
                            ? 'কখনো নয়'
                            : 'Never'}
                      </span>
                      <span>
                        {isBn ? 'অবস্থা:' : 'Status:'}{' '}
                        <strong
                          className={
                            src.lastStatus === 'success'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : src.lastStatus === 'failed' || src.lastStatus === 'blocked'
                                ? 'text-rose-600 dark:text-rose-400'
                                : ''
                          }
                        >
                          {src.lastStatus}
                        </strong>
                      </span>
                      {src.lastError && (
                        <span className="text-rose-600 dark:text-rose-400 truncate max-w-md">
                          {src.lastError}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Scan interval for ${src.name}`}
                      value={src.scanIntervalMinutes}
                      onChange={(e) =>
                        void handleChangeSourceInterval(src, Number(e.target.value))
                      }
                      className="min-h-[36px] px-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#36496C] bg-white dark:bg-[#1A263D] text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
                    >
                      <option value={15}>{isBn ? 'প্রতি ১৫ মি.' : '15 min'}</option>
                      <option value={30}>{isBn ? 'প্রতি ৩০ মি.' : '30 min'}</option>
                      <option value={60}>{isBn ? 'প্রতি ১ ঘণ্টা' : '60 min'}</option>
                      <option value={120}>{isBn ? 'প্রতি ২ ঘণ্টা' : '120 min'}</option>
                      <option value={360}>{isBn ? 'প্রতি ৬ ঘণ্টা' : '6 hours'}</option>
                      <option value={720}>{isBn ? 'প্রতি ১২ ঘণ্টা' : '12 hours'}</option>
                    </select>

                    <Button
                      variant={src.isActive ? 'secondary' : 'emerald'}
                      size="sm"
                      onClick={() => void handleToggleSourceActive(src)}
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>
                        {src.isActive
                          ? isBn
                            ? 'বন্ধ করুন'
                            : 'Disable'
                          : isBn
                            ? 'চালু করুন'
                            : 'Enable'}
                      </span>
                    </Button>

                    <Button variant="secondary" size="sm" onClick={() => openEditSource(src)}>
                      <Pencil className="h-3.5 w-3.5" />
                      <span>{isBn ? 'সম্পাদনা' : 'Edit'}</span>
                    </Button>

                    <Button
                      variant="primary"
                      size="sm"
                      disabled={scanning}
                      onClick={() => void handleScanSingleSource(src.id)}
                    >
                      {scanning ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      <span>{isBn ? 'এখনই স্ক্যান' : 'Scan Now'}</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Sub-tab 3: Logs */}
      {subTab === 'logs' && (
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLogsView('scan')}
              className={`px-3 py-1.5 rounded-lg text-[12.5px] font-semibold border cursor-pointer ${
                logsView === 'scan'
                  ? 'bg-[#0F2849] text-white border-[#0F2849] dark:bg-blue-600 dark:border-blue-600'
                  : 'bg-white dark:bg-[#121B2E] text-[#475569] dark:text-[#CBD5E1] border-[#DCE4F0] dark:border-[#24324D]'
              }`}
            >
              {isBn ? 'সোর্স স্ক্যান লগ' : 'Source Scan Logs'}
            </button>
            <button
              type="button"
              onClick={() => setLogsView('extraction')}
              className={`px-3 py-1.5 rounded-lg text-[12.5px] font-semibold border cursor-pointer ${
                logsView === 'extraction'
                  ? 'bg-[#0F2849] text-white border-[#0F2849] dark:bg-blue-600 dark:border-blue-600'
                  : 'bg-white dark:bg-[#121B2E] text-[#475569] dark:text-[#CBD5E1] border-[#DCE4F0] dark:border-[#24324D]'
              }`}
            >
              {isBn ? 'AI এক্সট্র্যাকশন ও OCR লগ' : 'AI Extraction & OCR Logs'}
            </button>
          </div>

          {logsView === 'scan' ? (
            scanLogs.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-[#64748B]">
                {isBn ? 'এখনো কোনো স্ক্যান লগ নেই।' : 'No scan logs recorded yet.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12.5px] border-collapse">
                  <thead>
                    <tr className="border-b border-[#DCE4F0] dark:border-[#24324D] text-[#64748B] dark:text-[#94A3B8]">
                      <th className="py-2.5 px-3">{isBn ? 'উৎস' : 'Source'}</th>
                      <th className="py-2.5 px-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                      <th className="py-2.5 px-3">{isBn ? 'পাওয়া' : 'Found'}</th>
                      <th className="py-2.5 px-3">{isBn ? 'নতুন' : 'New'}</th>
                      <th className="py-2.5 px-3">{isBn ? 'ডুপ্লিকেট' : 'Dup'}</th>
                      <th className="py-2.5 px-3">{isBn ? 'সময়' : 'Time'}</th>
                      <th className="py-2.5 px-3">{isBn ? 'ত্রুটি / নোট' : 'Error / Note'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4EAF3] dark:divide-[#24324D]">
                    {scanLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 px-3 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          {sourceNameById.get(log.sourceId) ?? log.sourceId}
                        </td>
                        <td className="py-2.5 px-3">{log.status}</td>
                        <td className="py-2.5 px-3 tabular-nums">
                          {localizeDigits(log.itemsFound, language)}
                        </td>
                        <td className="py-2.5 px-3 tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                          {localizeDigits(log.newCirculars, language)}
                        </td>
                        <td className="py-2.5 px-3 tabular-nums">
                          {localizeDigits(log.duplicatesFound, language)}
                        </td>
                        <td className="py-2.5 px-3 text-[#64748B]">
                          {formatRelativeTimeBD(log.startedAt, language)}
                        </td>
                        <td className="py-2.5 px-3 text-rose-600 dark:text-rose-400 max-w-xs truncate">
                          {log.errorMessage || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : extractionLogs.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-[#64748B]">
              {isBn ? 'এখনো কোনো এক্সট্র্যাকশন লগ নেই।' : 'No AI extraction logs yet.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12.5px] border-collapse">
                <thead>
                  <tr className="border-b border-[#DCE4F0] dark:border-[#24324D] text-[#64748B] dark:text-[#94A3B8]">
                    <th className="py-2.5 px-3">{isBn ? 'পদ্ধতি' : 'Method'}</th>
                    <th className="py-2.5 px-3">{isBn ? 'পৃষ্ঠা' : 'Pages'}</th>
                    <th className="py-2.5 px-3">{isBn ? 'স্কোর' : 'Score'}</th>
                    <th className="py-2.5 px-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                    <th className="py-2.5 px-3">{isBn ? 'উৎস লিংক' : 'Source URL'}</th>
                    <th className="py-2.5 px-3">{isBn ? 'ত্রুটি' : 'Error'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4EAF3] dark:divide-[#24324D]">
                  {extractionLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-3 font-semibold">{log.extractionMethod}</td>
                      <td className="py-2.5 px-3 tabular-nums">
                        {localizeDigits(log.pagesProcessed, language)}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums">
                        {localizeDigits(log.confidenceScore, language)}%
                      </td>
                      <td className="py-2.5 px-3">{log.verificationStatus}</td>
                      <td className="py-2.5 px-3 max-w-xs truncate text-[#2563EB] dark:text-blue-400">
                        {log.sourceUrl}
                      </td>
                      <td className="py-2.5 px-3 text-rose-600 dark:text-rose-400 max-w-xs truncate">
                        {log.errorMessage || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Add / Edit Job Source Modal */}
      <Modal
        open={sourceModalOpen}
        onClose={() => {
          if (!savingSource) setSourceModalOpen(false);
        }}
        title={
          editingSourceId
            ? isBn
              ? 'চাকরির উৎস সম্পাদনা'
              : 'Edit Job Source'
            : isBn
              ? 'নতুন চাকরির উৎস যুক্ত করুন'
              : 'Add New Job Source'
        }
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={savingSource}
              onClick={() => setSourceModalOpen(false)}
            >
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button variant="primary" type="submit" form="job-source-form" disabled={savingSource}>
              {savingSource && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{isBn ? 'সংরক্ষণ করুন' : 'Save Source'}</span>
            </Button>
          </>
        }
      >
        <form id="job-source-form" onSubmit={(e) => void handleSaveSource(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field htmlFor="src-name" label={isBn ? 'উৎসের নাম (ইংরেজি)' : 'Source Name'}>
              <Input
                id="src-name"
                required
                value={sourceForm.name}
                onChange={(e) => setSourceForm({ ...sourceForm, name: e.target.value })}
                placeholder="BPSC Official"
              />
            </Field>
            <Field htmlFor="src-name-bn" label={isBn ? 'উৎসের নাম (বাংলা)' : 'Source Name (Bangla)'}>
              <Input
                id="src-name-bn"
                value={sourceForm.nameBn}
                onChange={(e) => setSourceForm({ ...sourceForm, nameBn: e.target.value })}
                placeholder="বাংলাদেশ সরকারি কর্ম কমিশন"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <Field htmlFor="src-sector" label={isBn ? 'খাত' : 'Sector'}>
              <Select
                id="src-sector"
                value={sourceForm.sector}
                onChange={(e) =>
                  setSourceForm({ ...sourceForm, sector: e.target.value as JobSourceSector })
                }
              >
                <option value="government">{isBn ? 'সরকারি' : 'Government'}</option>
                <option value="private">{isBn ? 'বেসরকারি' : 'Private'}</option>
              </Select>
            </Field>

            <Field htmlFor="src-group" label={isBn ? 'উৎস গ্রুপ' : 'Source Group'}>
              <Select
                id="src-group"
                value={sourceForm.sourceGroup}
                onChange={(e) => setSourceForm({ ...sourceForm, sourceGroup: e.target.value })}
              >
                {SOURCE_GROUP_OPTIONS.map((g) => (
                  <option key={g.value} value={g.value}>
                    {isBn ? g.bn : g.en}
                  </option>
                ))}
              </Select>
            </Field>

            <Field htmlFor="src-category" label={isBn ? 'ক্যাটাগরি' : 'Default Category'}>
              <Select
                id="src-category"
                value={sourceForm.categoryHint}
                onChange={(e) =>
                  setSourceForm({ ...sourceForm, categoryHint: e.target.value as CircularCategory })
                }
              >
                {CIRCULAR_CATEGORY_LIST.map((c) => (
                  <option key={c} value={c}>
                    {getCircularCategoryLabel(c, language)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field htmlFor="src-base-url" label={isBn ? 'মূল ওয়েবসাইট URL' : 'Base URL'}>
              <Input
                id="src-base-url"
                type="url"
                required
                value={sourceForm.baseUrl}
                onChange={(e) => setSourceForm({ ...sourceForm, baseUrl: e.target.value })}
                placeholder="https://example.gov.bd"
              />
            </Field>
            <Field htmlFor="src-feed-url" label={isBn ? 'নিয়োগ পেজ / API / RSS URL' : 'Feed / Notice URL'}>
              <Input
                id="src-feed-url"
                type="url"
                value={sourceForm.feedUrl}
                onChange={(e) => setSourceForm({ ...sourceForm, feedUrl: e.target.value })}
                placeholder="https://example.gov.bd/notices"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <Field htmlFor="src-type" label={isBn ? 'সংগ্রহ পদ্ধতি' : 'Method'}>
              <Select
                id="src-type"
                value={sourceForm.sourceType}
                onChange={(e) =>
                  setSourceForm({ ...sourceForm, sourceType: e.target.value as JobSourceType })
                }
              >
                <option value="api">API (JSON)</option>
                <option value="rss">RSS / Atom</option>
                <option value="sitemap">Sitemap XML</option>
                <option value="public_html">Public HTML</option>
              </Select>
            </Field>
            <Field htmlFor="src-tier" label={isBn ? 'অগ্রাধিকার স্তর' : 'Priority Tier'}>
              <Select
                id="src-tier"
                value={sourceForm.priorityTier}
                onChange={(e) =>
                  setSourceForm({
                    ...sourceForm,
                    priorityTier: e.target.value as JobSourcePriorityTier,
                  })
                }
              >
                <option value="priority_govt">{isBn ? 'অগ্রাধিকার সরকারি (৩০ মি.)' : 'Priority Govt'}</option>
                <option value="govt">{isBn ? 'অন্যান্য সরকারি (৬০ মি.)' : 'Other Govt'}</option>
                <option value="private">{isBn ? 'বেসরকারি (১২০ মি.)' : 'Private'}</option>
              </Select>
            </Field>
            <Field htmlFor="src-interval" label={isBn ? 'স্ক্যান বিরতি (মিনিট)' : 'Interval (Minutes)'}>
              <Input
                id="src-interval"
                type="number"
                min={10}
                max={1440}
                value={sourceForm.scanIntervalMinutes}
                onChange={(e) =>
                  setSourceForm({
                    ...sourceForm,
                    scanIntervalMinutes: Number(e.target.value) || 60,
                  })
                }
              />
            </Field>
          </div>

          <div className="flex flex-wrap gap-5 pt-1 text-[13px] text-[#334155] dark:text-[#CBD5E1]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sourceForm.respectRobotsTxt}
                onChange={(e) =>
                  setSourceForm({ ...sourceForm, respectRobotsTxt: e.target.checked })
                }
              />
              <span>{isBn ? 'robots.txt নীতিমালা অনুসরণ' : 'Respect robots.txt'}</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sourceForm.isOfficialSource}
                onChange={(e) =>
                  setSourceForm({ ...sourceForm, isOfficialSource: e.target.checked })
                }
              />
              <span>{isBn ? 'অফিসিয়াল উৎস' : 'Official source'}</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sourceForm.isActive}
                onChange={(e) => setSourceForm({ ...sourceForm, isActive: e.target.checked })}
              />
              <span>{isBn ? 'সক্রিয় রাখুন' : 'Active'}</span>
            </label>
          </div>
        </form>
      </Modal>

      {/* Edit Circular & Approve Modal (18 fields) */}
      <Modal
        open={Boolean(editCircular)}
        onClose={() => {
          if (!savingCircularEdit) setEditCircular(null);
        }}
        title={isBn ? 'সার্কুলারের তথ্য সম্পাদনা ও অনুমোদন' : 'Edit & Approve Circular'}
        maxWidth="max-w-3xl"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={savingCircularEdit}
              onClick={() => setEditCircular(null)}
            >
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              variant="emerald"
              disabled={savingCircularEdit}
              onClick={async () => {
                if (!editCircular) return;
                setSavingCircularEdit(true);
                await handleApprovePublish(editCircular, editForm);
                setSavingCircularEdit(false);
              }}
            >
              {savingCircularEdit && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{isBn ? 'সংরক্ষণ, অনুমোদন ও প্রকাশ' : 'Save, Approve & Publish'}</span>
            </Button>
          </>
        }
      >
        {editCircular && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field htmlFor="ec-org" label={isBn ? 'প্রতিষ্ঠানের নাম' : 'Organization'}>
                <Input
                  id="ec-org"
                  value={editForm.organizationName ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, organizationName: e.target.value })}
                />
              </Field>
              <Field htmlFor="ec-post" label={isBn ? 'পদের নাম' : 'Post Title'}>
                <Input
                  id="ec-post"
                  value={editForm.postTitle ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, postTitle: e.target.value })}
                />
              </Field>
              <Field htmlFor="ec-vac" label={isBn ? 'পদসংখ্যা' : 'Vacancy Count'}>
                <Input
                  id="ec-vac"
                  value={editForm.vacancyCount ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, vacancyCount: e.target.value })}
                />
              </Field>
              <Field htmlFor="ec-type" label={isBn ? 'চাকরির ধরন' : 'Job Type'}>
                <Input
                  id="ec-type"
                  value={editForm.jobType ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, jobType: e.target.value })}
                />
              </Field>
              <Field htmlFor="ec-cat" label={isBn ? 'ক্যাটাগরি' : 'Category'}>
                <Select
                  id="ec-cat"
                  value={editForm.category ?? 'other'}
                  onChange={(e) =>
                    setEditForm({ ...editForm, category: e.target.value as CircularCategory })
                  }
                >
                  {CIRCULAR_CATEGORY_LIST.map((cat) => (
                    <option key={cat} value={cat}>
                      {getCircularCategoryLabel(cat, language)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field htmlFor="ec-sal" label={isBn ? 'বেতন ও গ্রেড' : 'Salary & Grade'}>
                <Input
                  id="ec-sal"
                  value={editForm.salaryGrade ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, salaryGrade: e.target.value })}
                />
              </Field>
              <Field htmlFor="ec-start" label={isBn ? 'আবেদন শুরু (YYYY-MM-DD)' : 'Start Date'}>
                <Input
                  id="ec-start"
                  type="date"
                  value={editForm.applicationStartDate ?? ''}
                  onChange={(e) =>
                    setEditForm({ ...editForm, applicationStartDate: e.target.value })
                  }
                />
              </Field>
              <Field htmlFor="ec-dl" label={isBn ? 'আবেদনের শেষ তারিখ' : 'Deadline'}>
                <Input
                  id="ec-dl"
                  type="date"
                  value={editForm.applicationDeadline ?? ''}
                  onChange={(e) =>
                    setEditForm({ ...editForm, applicationDeadline: e.target.value })
                  }
                />
              </Field>
              <Field htmlFor="ec-dl-text" label={isBn ? 'শেষ তারিখের টেক্সট' : 'Deadline Text'}>
                <Input
                  id="ec-dl-text"
                  value={editForm.applicationDeadlineText ?? ''}
                  onChange={(e) =>
                    setEditForm({ ...editForm, applicationDeadlineText: e.target.value })
                  }
                />
              </Field>
              <Field htmlFor="ec-fee" label={isBn ? 'আবেদন ফি' : 'Application Fee'}>
                <Input
                  id="ec-fee"
                  value={editForm.applicationFee ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, applicationFee: e.target.value })}
                />
              </Field>
              <Field htmlFor="ec-age" label={isBn ? 'বয়সসীমা' : 'Age Limit'}>
                <Input
                  id="ec-age"
                  value={editForm.ageLimit ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, ageLimit: e.target.value })}
                />
              </Field>
              <Field htmlFor="ec-gender" label={isBn ? 'লিঙ্গ' : 'Gender'}>
                <Input
                  id="ec-gender"
                  value={editForm.genderRequirement ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, genderRequirement: e.target.value })}
                />
              </Field>
              <Field htmlFor="ec-div" label={isBn ? 'বিভাগ' : 'Division'}>
                <Select
                  id="ec-div"
                  value={editForm.division ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, division: e.target.value })}
                >
                  <option value="">{isBn ? 'নির্বাচন করুন' : 'Select'}</option>
                  {BD_DIVISIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field htmlFor="ec-dist" label={isBn ? 'জেলা' : 'District'}>
                <Input
                  id="ec-dist"
                  value={editForm.district ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, district: e.target.value })}
                />
              </Field>
              <Field htmlFor="ec-circ-url" label={isBn ? 'অফিসিয়াল সার্কুলার লিংক' : 'Official Circular URL'}>
                <Input
                  id="ec-circ-url"
                  type="url"
                  value={editForm.officialCircularUrl ?? ''}
                  onChange={(e) =>
                    setEditForm({ ...editForm, officialCircularUrl: e.target.value })
                  }
                />
              </Field>
              <Field htmlFor="ec-app-url" label={isBn ? 'অফিসিয়াল আবেদন লিংক' : 'Official Apply URL'}>
                <Input
                  id="ec-app-url"
                  type="url"
                  value={editForm.officialApplicationUrl ?? ''}
                  onChange={(e) =>
                    setEditForm({ ...editForm, officialApplicationUrl: e.target.value })
                  }
                />
              </Field>
            </div>

            <Field htmlFor="ec-edu" label={isBn ? 'শিক্ষাগত যোগ্যতা' : 'Educational Qualification'}>
              <Textarea
                id="ec-edu"
                rows={2}
                value={editForm.educationalQualification ?? ''}
                onChange={(e) =>
                  setEditForm({ ...editForm, educationalQualification: e.target.value })
                }
              />
            </Field>
            <Field htmlFor="ec-exp" label={isBn ? 'অভিজ্ঞতা' : 'Experience'}>
              <Textarea
                id="ec-exp"
                rows={2}
                value={editForm.experienceRequirement ?? ''}
                onChange={(e) =>
                  setEditForm({ ...editForm, experienceRequirement: e.target.value })
                }
              />
            </Field>
            <Field htmlFor="ec-proc" label={isBn ? 'আবেদন প্রক্রিয়া' : 'Application Process'}>
              <Textarea
                id="ec-proc"
                rows={2}
                value={editForm.applicationProcess ?? ''}
                onChange={(e) =>
                  setEditForm({ ...editForm, applicationProcess: e.target.value })
                }
              />
            </Field>
            <Field htmlFor="ec-addr" label={isBn ? 'প্রতিষ্ঠানের ঠিকানা' : 'Organization Address'}>
              <Input
                id="ec-addr"
                value={editForm.organizationAddress ?? ''}
                onChange={(e) =>
                  setEditForm({ ...editForm, organizationAddress: e.target.value })
                }
              />
            </Field>
          </div>
        )}
      </Modal>

      {/* Mark Duplicate Modal */}
      <Modal
        open={Boolean(duplicateSourceTarget)}
        onClose={() => setDuplicateSourceTarget(null)}
        title={isBn ? 'ডুপ্লিকেট সার্কুলার লিংক করুন' : 'Mark Circular as Duplicate'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDuplicateSourceTarget(null)}>
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              variant="primary"
              disabled={!duplicateTargetId || actionCircularId !== null}
              onClick={() => void handleConfirmDuplicate()}
            >
              <Database className="h-4 w-4" />
              <span>{isBn ? 'ডুপ্লিকেট নিশ্চিত করুন' : 'Link Duplicate'}</span>
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-[13px] text-[#475569] dark:text-[#CBD5E1]">
            {isBn
              ? 'কোন মূল সার্কুলারের সঙ্গে এটি ডুপ্লিকেট হয়েছে তা নির্বাচন করুন:'
              : 'Select the primary circular that this entry duplicates:'}
          </p>
          <Select
            aria-label="Primary circular"
            value={duplicateTargetId}
            onChange={(e) => setDuplicateTargetId(e.target.value)}
          >
            <option value="">{isBn ? 'মূল সার্কুলার নির্বাচন করুন...' : 'Choose primary circular...'}</option>
            {circulars
              .filter((c) => c.id !== duplicateSourceTarget?.id && !c.duplicateOfId)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.organizationName} — {c.postTitle}
                </option>
              ))}
          </Select>
        </div>
      </Modal>
    </div>
  );
}
