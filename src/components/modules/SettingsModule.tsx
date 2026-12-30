import { useState } from 'react';
import { Database, Globe, HardDrive, KeyRound, LogOut, Palette } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { AUTH_TRANSLATIONS } from '../../i18n/authTranslations';
import type { Language, ThemeMode } from '../../types/career';
import { countRecordsByOrigin } from '../../services/careerService';
import { localizeDigits } from '../../utils/formatters';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/SegmentedControl';

export function SettingsModule() {
  const {
    t,
    theme,
    setTheme,
    language,
    setLanguage,
    data,
    restoreSampleData,
    clearSampleData,
  } = useApp();

  const { isConfigured, user, sendPasswordReset, signOut } = useAuth();
  const authT = AUTH_TRANSLATIONS[language];
  const [statusMessage, setStatusMessage] = useState('');
  const [accountNotice, setAccountNotice] = useState('');
  const [accountError, setAccountError] = useState('');
  const [sendingReset, setSendingReset] = useState(false);
  const { sampleCount, userCount } = countRecordsByOrigin(data);

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    setAccountNotice('');
    setAccountError('');
    setSendingReset(true);
    const res = await sendPasswordReset(user.email);
    setSendingReset(false);
    if (res.error) setAccountError(res.error);
    else if (res.notice) setAccountNotice(res.notice);
  };

  const handleRestore = async () => {
    await restoreSampleData();
    setStatusMessage(t.settings.resetConfirm);
    window.setTimeout(() => setStatusMessage(''), 3500);
  };

  const handleClearSample = async () => {
    await clearSampleData();
    setStatusMessage(t.settings.clearConfirm);
    window.setTimeout(() => setStatusMessage(''), 3500);
  };

  return (
    <div className="space-y-5 max-w-3xl min-w-0">
      <SectionHeader
        moduleId="settings"
        title={t.modules.settings.title}
        subtitle={t.modules.settings.subtitle}
      />

      {/* Appearance */}
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-500/15 dark:text-purple-400 flex items-center justify-center shrink-0">
            <Palette className="h-[18px] w-[18px]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
              {t.settings.appearanceTitle}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#334155] dark:text-[#CBD5E1] leading-[1.55]">
              {t.settings.appearanceDesc}
            </p>
          </div>
        </div>

        <SegmentedControl<ThemeMode>
          ariaLabel={t.settings.appearanceTitle}
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'light', label: t.common.lightMode },
            { value: 'dark', label: t.common.darkMode },
            { value: 'system', label: t.common.systemMode },
          ]}
        />
      </Card>

      {/* Language */}
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Globe className="h-[18px] w-[18px]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
              {t.settings.languageTitle}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#334155] dark:text-[#CBD5E1] leading-[1.55]">
              {t.settings.languageDesc}
            </p>
          </div>
        </div>

        <SegmentedControl<Language>
          ariaLabel={t.settings.languageTitle}
          value={language}
          onChange={setLanguage}
          options={[
            { value: 'bn', label: 'বাংলা' },
            { value: 'en', label: 'English' },
          ]}
        />
      </Card>

      {/* Preview vs User Data separation */}
      <Card className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400 flex items-center justify-center shrink-0">
            <HardDrive className="h-[18px] w-[18px]" />
          </div>
          <div>
            <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
              {t.settings.dataTitle}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#334155] dark:text-[#CBD5E1] leading-[1.55]">
              {t.settings.dataDesc}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 py-3.5 border-y border-[#DDE4F0] dark:border-[#273651]">
          <div>
            <p className="text-[13px] font-medium text-[#475569] dark:text-[#94A3B8]">
              {t.settings.sampleCountLabel}
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-orange-600 dark:text-orange-300">
              {localizeDigits(sampleCount, language)}
            </p>
          </div>
          <div>
            <p className="text-[13px] font-medium text-[#475569] dark:text-[#94A3B8]">
              {t.settings.userCountLabel}
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-300">
              {localizeDigits(userCount, language)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" size="sm" onClick={handleRestore}>
            {t.settings.resetSampleBtn}
          </Button>
          <Button variant="danger" size="sm" onClick={handleClearSample}>
            {t.settings.clearAllBtn}
          </Button>
          {statusMessage && (
            <span className="text-[13px] font-semibold text-emerald-700 dark:text-emerald-300">
              {statusMessage}
            </span>
          )}
        </div>
      </Card>

      {/* Live Supabase Auth & Profile status */}
      <Card className="space-y-4 bg-gradient-to-br from-blue-50/70 via-white to-indigo-50/40 dark:from-[#152138] dark:via-[#131C2E] dark:to-[#131E33]">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Database className="h-[18px] w-[18px]" />
          </div>
          <div>
            <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
              {t.settings.backendTitle}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#334155] dark:text-[#CBD5E1] leading-[1.55]">
              {t.settings.backendDesc}
            </p>
          </div>
        </div>

        <div className="divide-y divide-[#DDE4F0] dark:divide-[#273651] text-sm">
          <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <span className="text-[13px] text-[#475569] dark:text-[#94A3B8]">
              {t.settings.supabaseStatusLabel}
            </span>
            <span
              className={`text-[13px] font-semibold ${
                isConfigured
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-amber-700 dark:text-amber-300'
              }`}
            >
              {isConfigured
                ? authT.profileSync.supabaseEnvReady
                : authT.profileSync.supabaseEnvMissing}
            </span>
          </div>
          {user?.email && (
            <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span className="text-[13px] text-[#475569] dark:text-[#94A3B8]">
                {authT.profileSync.signedInAs}
              </span>
              <span className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] break-all">
                {user.email}
              </span>
            </div>
          )}
          <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <span className="text-[13px] text-[#475569] dark:text-[#94A3B8]">
              {t.settings.storageEngineLabel}
            </span>
            <span className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {t.settings.storageEngineValue}
            </span>
          </div>
        </div>

        <p className="text-[13px] text-[#475569] dark:text-[#94A3B8] leading-[1.6]">
          {authT.profileSync.accountSecurityNote}
        </p>

        {accountError && (
          <p className="text-[13px] font-semibold text-rose-700 dark:text-rose-300">
            {accountError}
          </p>
        )}
        {accountNotice && (
          <p className="text-[13px] font-semibold text-emerald-700 dark:text-emerald-300">
            {accountNotice}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handlePasswordReset()}
            disabled={!isConfigured || sendingReset}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>{authT.profileSync.resetPasswordFromSettings}</span>
          </Button>
          <Button variant="danger" size="sm" onClick={() => void signOut()}>
            <LogOut className="h-3.5 w-3.5" />
            <span>{authT.profileSync.signOutAccount}</span>
          </Button>
        </div>
      </Card>
    </div>
  );
}
