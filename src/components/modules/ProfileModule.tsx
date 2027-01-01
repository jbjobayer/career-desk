import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  GraduationCap,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { AUTH_TRANSLATIONS } from '../../i18n/authTranslations';
import type { EducationEntry } from '../../types/supabase';
import { formatDateBD } from '../../utils/formatters';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Field, Input, Textarea } from '../ui/Input';
import { Avatar } from '../ui/Avatar';
import { ProfileAvatarModal } from '../profile/ProfileAvatarModal';

function createEmptyEducation(): EducationEntry {
  return {
    id: `edu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    degree: '',
    institution: '',
    period: '',
    grade: '',
  };
}

export function ProfileModule() {
  const { t, language } = useApp();
  const {
    user,
    profile,
    isProfileLoading,
    profileError,
    profileMissingTable,
    displayName,
    avatarUrl,
    refreshProfile,
    updateProfile,
    uploadAvatar,
    signOut,
  } = useAuth();

  const authT = AUTH_TRANSLATIONS[language];
  const pt = authT.profileSync;

  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [careerTargets, setCareerTargets] = useState('');
  const [education, setEducation] = useState<EducationEntry[]>([]);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [avatarSuccess, setAvatarSuccess] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const lastSavedSnapshotRef = useRef<string | null>(null);

  const accountEmail = user?.email ?? profile?.email ?? '';

  const buildSnapshot = useCallback(
    (vals: {
      fullName: string;
      dateOfBirth: string;
      phone: string;
      address: string;
      careerTargets: string;
      education: EducationEntry[];
    }) =>
      JSON.stringify({
        fullName: vals.fullName.trim(),
        dateOfBirth: vals.dateOfBirth.trim(),
        phone: vals.phone.trim(),
        address: vals.address.trim(),
        careerTargets: vals.careerTargets.trim(),
        education: vals.education,
      }),
    [],
  );

  // Hydrate form from real Supabase user_profiles row
  useEffect(() => {
    if (profile) {
      const next = {
        fullName: profile.full_name || '',
        dateOfBirth: profile.date_of_birth ?? '',
        phone: profile.phone || '',
        address: profile.address || '',
        careerTargets: profile.career_targets || '',
        education: profile.education ?? [],
      };
      setFullName(next.fullName);
      setDateOfBirth(next.dateOfBirth);
      setPhone(next.phone);
      setAddress(next.address);
      setCareerTargets(next.careerTargets);
      setEducation(next.education);
      lastSavedSnapshotRef.current = buildSnapshot(next);
    } else if (user) {
      const metaName =
        typeof user.user_metadata?.full_name === 'string'
          ? user.user_metadata.full_name
          : '';
      const next = {
        fullName: metaName,
        dateOfBirth: '',
        phone: '',
        address: '',
        careerTargets: '',
        education: [] as EducationEntry[],
      };
      setFullName(next.fullName);
      setDateOfBirth('');
      setPhone('');
      setAddress('');
      setCareerTargets('');
      setEducation([]);
      lastSavedSnapshotRef.current = buildSnapshot(next);
    }
  }, [profile, user, buildSnapshot]);

  const handleEducationChange = (
    id: string,
    field: keyof Omit<EducationEntry, 'id'>,
    value: string,
  ) => {
    setEducation((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    );
  };

  const handleAddEducation = () => {
    setEducation((prev) => [...prev, createEmptyEducation()]);
  };

  const handleRemoveEducation = (id: string) => {
    setEducation((prev) => prev.filter((item) => item.id !== id));
  };

  const persistProfileChanges = useCallback(
    async (showSuccessBanner: boolean) => {
      if (!fullName.trim()) {
        if (showSuccessBanner) {
          setSaveError(authT.validation.fullNameRequired);
        }
        return;
      }

      setSaveError(null);
      if (showSuccessBanner) {
        setSaving(true);
      }
      const snapshot = buildSnapshot({
        fullName,
        dateOfBirth,
        phone,
        address,
        careerTargets,
        education,
      });

      const result = await updateProfile({
        full_name: fullName.trim(),
        date_of_birth: dateOfBirth.trim() ? dateOfBirth.trim() : null,
        phone: phone.trim(),
        email: accountEmail,
        address: address.trim(),
        career_targets: careerTargets.trim(),
        education,
      });
      if (showSuccessBanner) {
        setSaving(false);
      }

      if (result.error) {
        setSaveError(result.error);
      } else {
        lastSavedSnapshotRef.current = snapshot;
        if (showSuccessBanner) {
          setSaveSuccess(pt.savedSuccess);
          window.setTimeout(() => setSaveSuccess(null), 4000);
        }
      }
    },
    [
      accountEmail,
      address,
      authT.validation.fullNameRequired,
      buildSnapshot,
      careerTargets,
      dateOfBirth,
      education,
      fullName,
      phone,
      pt.savedSuccess,
      updateProfile,
    ],
  );

  // Silent debounced auto-save when user edits profile fields
  useEffect(() => {
    if (isProfileLoading || profileMissingTable || !user) return;
    if (lastSavedSnapshotRef.current === null) return;

    const currentSnapshot = buildSnapshot({
      fullName,
      dateOfBirth,
      phone,
      address,
      careerTargets,
      education,
    });
    if (currentSnapshot === lastSavedSnapshotRef.current) return;
    if (!fullName.trim()) return;

    const timer = window.setTimeout(() => {
      void persistProfileChanges(false);
    }, 850);

    return () => window.clearTimeout(timer);
  }, [
    address,
    buildSnapshot,
    careerTargets,
    dateOfBirth,
    education,
    fullName,
    isProfileLoading,
    persistProfileChanges,
    phone,
    profileMissingTable,
    user,
  ]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveSuccess(null);
    await persistProfileChanges(true);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await signOut();
    setSigningOut(false);
  };

  const updatedDateLabel = profile?.updated_at
    ? formatDateBD(profile.updated_at.slice(0, 10), language)
    : null;

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="profile"
        title={t.modules.profile.title}
        subtitle={t.modules.profile.subtitle}
      />

      {/* Profile identity summary */}
      <Card className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => {
                setAvatarError(null);
                setAvatarModalOpen(true);
              }}
              aria-label={language === 'bn' ? 'প্রোফাইল ছবি পরিবর্তন করুন' : 'Change profile photo'}
              title={language === 'bn' ? 'প্রোফাইল ছবি পরিবর্তন করুন' : 'Change profile photo'}
              className="relative rounded-full group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] shrink-0 self-start sm:self-center"
            >
              <Avatar
                src={avatarUrl}
                name={displayName}
                size="lg"
                className="ring-2 ring-transparent group-hover:ring-[#2563EB]/40 transition-all"
              />
              <span
                aria-hidden="true"
                className="absolute -bottom-0.5 -right-0.5 h-7 w-7 rounded-full bg-[#2563EB] text-white border-2 border-white dark:border-[#121B2E] shadow-sm flex items-center justify-center group-hover:scale-105 transition-transform"
              >
                <Camera className="h-3.5 w-3.5" />
              </span>
            </button>
            <div className="min-w-0 space-y-1.5">
              <h2 className="text-xl font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] break-words">
                {displayName}
              </h2>
              <p className="text-[14px] font-medium text-blue-700 dark:text-blue-300 break-all">
                {accountEmail}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#334155] dark:text-[#CBD5E1]">
                {address && <span>{address}</span>}
                {careerTargets && <span>· {careerTargets}</span>}
              </div>
            </div>
          </div>

          {updatedDateLabel && (
            <div className="flex flex-col sm:items-end gap-1 shrink-0">
              <span className="text-xs text-[#475569] dark:text-[#94A3B8]">
                {pt.lastUpdated}: {updatedDateLabel}
              </span>
            </div>
          )}
        </div>

        {avatarSuccess && (
          <div
            role="status"
            className="rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 px-3.5 py-2.5 text-[13px] font-medium text-emerald-950 dark:text-emerald-100 flex items-center gap-2"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{avatarSuccess}</span>
          </div>
        )}

        {avatarError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-2.5 text-[13px] font-medium text-rose-900 dark:text-rose-100 flex items-center gap-2"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{avatarError}</span>
          </div>
        )}
      </Card>

      {/* Loading State */}
      {isProfileLoading ? (
        <Card className="py-12 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="h-7 w-7 animate-spin text-blue-600 dark:text-blue-400" />
          <p className="text-[14px] font-medium text-[#334155] dark:text-[#CBD5E1]">
            {pt.loading}
          </p>
        </Card>
      ) : (
        <>
          {/* Fetch error or missing table notice */}
          {profileError && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/35 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-[13.5px] text-rose-900 dark:text-rose-100 leading-[1.6]"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <div className="space-y-1 min-w-0">
                  {profileMissingTable && (
                    <p className="font-bold text-rose-950 dark:text-rose-100">
                      {pt.missingTableTitle}
                    </p>
                  )}
                  <p>{profileError}</p>
                  {profileMissingTable && (
                    <p className="text-xs text-rose-800 dark:text-rose-200/90 break-words">
                      {pt.missingTableHint}
                    </p>
                  )}
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void refreshProfile()}
                className="shrink-0 self-start"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{pt.retry}</span>
              </Button>
            </div>
          )}

          {!profile && !profileError && (
            <div className="rounded-2xl border border-blue-200 dark:border-blue-500/35 bg-blue-50/80 dark:bg-blue-950/30 px-4 py-3 text-[13.5px] font-medium text-blue-950 dark:text-blue-100 leading-[1.6]">
              {pt.notCreatedYet}
            </div>
          )}

          <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Personal details form */}
            <Card className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DDE4F0] dark:border-[#273651]">
                <h3 className="text-[16px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
                  {t.profile.personalInfo}
                </h3>
              </div>

              {saveError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-3 text-[13.5px] font-medium text-rose-900 dark:text-rose-100 flex items-start gap-2 leading-[1.6]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  <span>{saveError}</span>
                </div>
              )}

              {saveSuccess && (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 px-3.5 py-3 text-[13.5px] font-medium text-emerald-950 dark:text-emerald-100 flex items-start gap-2 leading-[1.6]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{saveSuccess}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field htmlFor="prof-fullname" label={t.profile.fullName}>
                  <Input
                    id="prof-fullname"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={authT.fullNamePlaceholder}
                    disabled={saving}
                  />
                </Field>
                <Field htmlFor="prof-dob" label={pt.dateOfBirth}>
                  <Input
                    id="prof-dob"
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    disabled={saving}
                  />
                </Field>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field htmlFor="prof-phone" label={pt.phone}>
                  <Input
                    id="prof-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    disabled={saving}
                  />
                </Field>
                <Field htmlFor="prof-email" label={pt.emailReadonly}>
                  <Input
                    id="prof-email"
                    type="email"
                    value={accountEmail}
                    readOnly
                    disabled
                    className="opacity-75 cursor-not-allowed"
                  />
                  <p className="text-xs text-[#475569] dark:text-[#94A3B8] pt-0.5">
                    {pt.emailReadonlyHint}
                  </p>
                </Field>
              </div>

              <Field htmlFor="prof-address" label={pt.address}>
                <Textarea
                  id="prof-address"
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={pt.addressPlaceholder}
                  disabled={saving}
                />
              </Field>

              <Field htmlFor="prof-targets" label={pt.careerTargets}>
                <Textarea
                  id="prof-targets"
                  rows={2}
                  value={careerTargets}
                  onChange={(e) => setCareerTargets(e.target.value)}
                  placeholder={pt.careerTargetsPlaceholder}
                  disabled={saving}
                />
              </Field>
            </Card>

            {/* Editable education entries */}
            <Card className="lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DDE4F0] dark:border-[#273651]">
                <div className="flex items-center gap-2">
                  <span className="h-8 w-8 rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <GraduationCap className="h-4 w-4" />
                  </span>
                  <h3 className="text-[16px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
                    {t.profile.education}
                  </h3>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleAddEducation}
                  disabled={saving}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{pt.addEducation}</span>
                </Button>
              </div>

              {education.length === 0 ? (
                <p className="text-[13.5px] text-[#475569] dark:text-[#94A3B8] py-4 text-center leading-[1.6]">
                  {pt.noEducation}
                </p>
              ) : (
                <div className="space-y-4">
                  {education.map((edu, index) => (
                    <div
                      key={edu.id}
                      className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-[#F8FAFE] dark:bg-[#0E1626] p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                          #{index + 1}
                        </span>
                        <Button
                          type="button"
                          variant="danger"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => handleRemoveEducation(edu.id)}
                          aria-label={pt.removeEducation}
                          disabled={saving}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <Field htmlFor={`edu-degree-${edu.id}`} label={pt.degreeLabel}>
                        <Input
                          id={`edu-degree-${edu.id}`}
                          value={edu.degree}
                          onChange={(e) => handleEducationChange(edu.id, 'degree', e.target.value)}
                          disabled={saving}
                        />
                      </Field>
                      <Field htmlFor={`edu-inst-${edu.id}`} label={pt.institutionLabel}>
                        <Input
                          id={`edu-inst-${edu.id}`}
                          value={edu.institution}
                          onChange={(e) =>
                            handleEducationChange(edu.id, 'institution', e.target.value)
                          }
                          disabled={saving}
                        />
                      </Field>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Field htmlFor={`edu-period-${edu.id}`} label={pt.periodLabel}>
                          <Input
                            id={`edu-period-${edu.id}`}
                            value={edu.period}
                            onChange={(e) => handleEducationChange(edu.id, 'period', e.target.value)}
                            disabled={saving}
                          />
                        </Field>
                        <Field htmlFor={`edu-grade-${edu.id}`} label={pt.gradeLabel}>
                          <Input
                            id={`edu-grade-${edu.id}`}
                            value={edu.grade}
                            onChange={(e) => handleEducationChange(edu.id, 'grade', e.target.value)}
                            disabled={saving}
                          />
                        </Field>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </form>
        </>
      )}

      {/* Bottom Logout Action */}
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span className="text-[13.5px] font-medium text-[#475569] dark:text-[#94A3B8]">
          {pt.signOutAccount}
        </span>
        <Button
          variant="danger"
          size="md"
          onClick={handleSignOut}
          disabled={signingOut}
          className="w-full sm:w-auto shrink-0"
        >
          {signingOut ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LogOut className="h-4 w-4" />
          )}
          <span>{signingOut ? authT.loggingOut : authT.logoutBtn}</span>
        </Button>
      </Card>

      <ProfileAvatarModal
        open={avatarModalOpen}
        currentAvatarUrl={avatarUrl}
        displayName={displayName}
        onClose={() => setAvatarModalOpen(false)}
        onConfirmUpload={async (blob) => {
          setAvatarError(null);
          setAvatarSuccess(null);
          const result = await uploadAvatar(blob);
          if (result.error) {
            setAvatarError(result.error);
            return { error: result.error };
          }
          setAvatarSuccess(
            language === 'bn'
              ? 'প্রোফাইল ছবি সফলভাবে আপডেট করা হয়েছে!'
              : 'Profile photo updated successfully!',
          );
          window.setTimeout(() => setAvatarSuccess(null), 4500);
          return { error: null };
        }}
      />
    </div>
  );
}
