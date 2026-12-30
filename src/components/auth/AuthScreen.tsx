import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BriefcaseBusiness,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  Loader2,
  Lock,
  Mail,
  Moon,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { AUTH_TRANSLATIONS } from '../../i18n/authTranslations';
import { Button } from '../ui/Button';
import { Field, Input } from '../ui/Input';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthScreen() {
  const { t, language, setLanguage, resolvedTheme, setTheme } = useApp();
  const {
    isConfigured,
    configError,
    isPasswordRecovery,
    clearPasswordRecovery,
    signIn,
    signUp,
    sendPasswordReset,
    updatePassword,
  } = useAuth();

  const authT = AUTH_TRANSLATIONS[language];

  const [mode, setMode] = useState<AuthMode>(isPasswordRecovery ? 'reset' : 'login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isPasswordRecovery) {
      setMode('reset');
      setErrorMessage(null);
      setSuccessMessage(null);
    }
  }, [isPasswordRecovery]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMessage(null);
    setSuccessMessage(null);
    setPassword('');
    setConfirmPassword('');
    if (next !== 'reset' && isPasswordRecovery) {
      clearPasswordRecovery();
    }
  };

  const toggleLanguage = () => {
    setLanguage(language === 'bn' ? 'en' : 'bn');
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const toggleTheme = () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!isConfigured) {
      setErrorMessage(configError);
      return;
    }

    if (mode === 'login') {
      if (!email.trim()) {
        setErrorMessage(authT.validation.emailRequired);
        return;
      }
      if (!EMAIL_PATTERN.test(email.trim())) {
        setErrorMessage(authT.validation.emailInvalid);
        return;
      }
      if (!password) {
        setErrorMessage(authT.validation.passwordRequired);
        return;
      }

      setSubmitting(true);
      const res = await signIn(email, password);
      setSubmitting(false);
      if (res.error) {
        setErrorMessage(res.error);
      }
      return;
    }

    if (mode === 'register') {
      if (!fullName.trim()) {
        setErrorMessage(authT.validation.fullNameRequired);
        return;
      }
      if (!email.trim()) {
        setErrorMessage(authT.validation.emailRequired);
        return;
      }
      if (!EMAIL_PATTERN.test(email.trim())) {
        setErrorMessage(authT.validation.emailInvalid);
        return;
      }
      if (!password) {
        setErrorMessage(authT.validation.passwordRequired);
        return;
      }
      if (password.length < 8) {
        setErrorMessage(authT.validation.passwordMinLength);
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage(authT.validation.passwordMismatch);
        return;
      }

      setSubmitting(true);
      const res = await signUp(fullName, email, password);
      setSubmitting(false);
      if (res.error) {
        setErrorMessage(res.error);
      } else if (res.notice) {
        setSuccessMessage(res.notice);
        if (res.data?.needsEmailConfirmation) {
          setPassword('');
          setConfirmPassword('');
        }
      }
      return;
    }

    if (mode === 'forgot') {
      if (!email.trim()) {
        setErrorMessage(authT.validation.emailRequired);
        return;
      }
      if (!EMAIL_PATTERN.test(email.trim())) {
        setErrorMessage(authT.validation.emailInvalid);
        return;
      }

      setSubmitting(true);
      const res = await sendPasswordReset(email);
      setSubmitting(false);
      if (res.error) {
        setErrorMessage(res.error);
      } else if (res.notice) {
        setSuccessMessage(res.notice);
      }
      return;
    }

    if (mode === 'reset') {
      if (!password) {
        setErrorMessage(authT.validation.passwordRequired);
        return;
      }
      if (password.length < 8) {
        setErrorMessage(authT.validation.passwordMinLength);
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage(authT.validation.passwordMismatch);
        return;
      }

      setSubmitting(true);
      const res = await updatePassword(password);
      setSubmitting(false);
      if (res.error) {
        setErrorMessage(res.error);
      } else if (res.notice) {
        setSuccessMessage(res.notice);
        setPassword('');
        setConfirmPassword('');
      }
    }
  };

  const titleMap: Record<AuthMode, string> = {
    login: authT.loginTitle,
    register: authT.registerTitle,
    forgot: authT.forgotTitle,
    reset: authT.resetTitle,
  };

  const subtitleMap: Record<AuthMode, string> = {
    login: authT.loginSubtitle,
    register: authT.registerSubtitle,
    forgot: authT.forgotSubtitle,
    reset: authT.resetSubtitle,
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F2F5FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC] relative overflow-x-clip">
      {/* Subtle royal-blue / emerald atmospheric top wash matching Career Desk identity */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[360px] bg-gradient-to-b from-blue-600/10 via-indigo-500/5 to-transparent dark:from-blue-600/15 dark:via-indigo-500/8 dark:to-transparent"
      />

      {/* Minimal top header with language & theme toggles */}
      <header className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#4F46E5] text-white shadow-sm shadow-blue-600/25 flex items-center justify-center shrink-0">
            <BriefcaseBusiness className="h-[18px] w-[18px]" strokeWidth={2.1} />
          </span>
          <span className="text-[16.5px] font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] truncate py-0.5 leading-[1.5]">
            {t.appName}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={t.common.language}
            className="h-9 sm:h-10 px-3 rounded-xl inline-flex items-center gap-1.5 text-[13px] font-semibold bg-white text-[#1E293B] border border-[#D4DEEE] hover:bg-[#EAF0F8] dark:bg-[#131C2E] dark:text-[#F1F5F9] dark:border-[#273651] dark:hover:bg-[#1D2940] transition-colors cursor-pointer"
          >
            <Languages className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
            <span>{language === 'bn' ? 'EN' : 'বাংলা'}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === 'dark' ? t.common.lightMode : t.common.darkMode}
            className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl inline-flex items-center justify-center bg-white text-[#1E293B] border border-[#D4DEEE] hover:bg-[#EAF0F8] dark:bg-[#131C2E] dark:text-[#FBBF24] dark:border-[#273651] dark:hover:bg-[#1D2940] transition-colors cursor-pointer"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="h-[18px] w-[18px]" />
            ) : (
              <Moon className="h-[18px] w-[18px] text-[#4F46E5]" />
            )}
          </button>
        </div>
      </header>

      {/* Main centered authentication card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
        <div className="w-full max-w-[440px] space-y-5">
          <div className="text-center space-y-2">
            <h1 className="text-[24px] sm:text-[28px] font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
              {titleMap[mode]}
            </h1>
            <p className="text-[14px] sm:text-[14.5px] text-[#334155] dark:text-[#CBD5E1] leading-[1.65]">
              {subtitleMap[mode]}
            </p>
          </div>

          {/* Unconfigured environment warning (honest — never fakes login) */}
          {!isConfigured && (
            <div
              role="alert"
              className="rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/35 px-4 py-3.5 text-[13px] text-amber-950 dark:text-amber-100 space-y-1.5 leading-[1.65]"
            >
              <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>{authT.configMissingTitle}</span>
              </div>
              <p>{configError}</p>
              <p className="text-xs text-amber-900/85 dark:text-amber-200/90">
                {authT.configEnvHint}
              </p>
            </div>
          )}

          <div className="rounded-2xl bg-white dark:bg-[#131C2E] border border-[#DDE4F0] dark:border-[#273651] shadow-lg shadow-slate-900/5 dark:shadow-black/30 p-5 sm:p-7 space-y-5">
            {/* Login / Register Tabs */}
            {(mode === 'login' || mode === 'register') && (
              <div
                role="tablist"
                aria-label={t.appName}
                className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EEF2FA] dark:bg-[#0D1524] border border-[#DDE4F0] dark:border-[#233047]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`min-h-[40px] rounded-lg text-[14px] font-semibold transition-all cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white dark:bg-[#1B2740] text-[#1D4ED8] dark:text-[#60A5FA] shadow-xs'
                      : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {authT.loginTab}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  onClick={() => switchMode('register')}
                  className={`min-h-[40px] rounded-lg text-[14px] font-semibold transition-all cursor-pointer ${
                    mode === 'register'
                      ? 'bg-white dark:bg-[#1B2740] text-[#047857] dark:text-[#34D399] shadow-xs'
                      : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {authT.registerTab}
                </button>
              </div>
            )}

            {/* Back link for forgot / reset */}
            {(mode === 'forgot' || mode === 'reset') && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{authT.backToLogin}</span>
              </button>
            )}

            {/* Error & Success banners */}
            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-3 text-[13.5px] font-medium text-rose-900 dark:text-rose-100 flex items-start gap-2.5 leading-[1.6]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <span>{errorMessage}</span>
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                className="rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 px-3.5 py-3 text-[13.5px] font-medium text-emerald-950 dark:text-emerald-100 flex items-start gap-2.5 leading-[1.6]"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <span>{successMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {mode === 'register' && (
                <Field htmlFor="auth-fullname" label={authT.fullNameLabel}>
                  <div className="relative">
                    <UserIcon className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      id="auth-fullname"
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={authT.fullNamePlaceholder}
                      disabled={submitting || !isConfigured}
                      className="pl-10"
                    />
                  </div>
                </Field>
              )}

              {mode !== 'reset' && (
                <Field htmlFor="auth-email" label={authT.emailLabel}>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={authT.emailPlaceholder}
                      disabled={submitting || !isConfigured}
                      className="pl-10"
                    />
                  </div>
                </Field>
              )}

              {mode !== 'forgot' && (
                <Field
                  htmlFor="auth-password"
                  label={mode === 'reset' ? authT.newPasswordLabel : authT.passwordLabel}
                >
                  <div className="relative">
                    <Lock className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === 'reset' ? authT.newPasswordPlaceholder : authT.passwordPlaceholder
                      }
                      disabled={submitting || !isConfigured}
                      className="pl-10 pr-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? authT.hidePassword : authT.showPassword}
                      className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg flex items-center justify-center text-[#475569] dark:text-[#94A3B8] hover:bg-[#EFF4FC] dark:hover:bg-[#1B2740] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </Field>
              )}

              {(mode === 'register' || mode === 'reset') && (
                <Field htmlFor="auth-confirm-password" label={authT.confirmPasswordLabel}>
                  <div className="relative">
                    <KeyRound className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      id="auth-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={authT.confirmPasswordPlaceholder}
                      disabled={submitting || !isConfigured}
                      className="pl-10"
                    />
                  </div>
                </Field>
              )}

              {mode === 'login' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-[13px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                  >
                    {authT.forgotLink}
                  </button>
                </div>
              )}

              <Button
                type="submit"
                variant={mode === 'register' ? 'emerald' : 'primary'}
                size="md"
                disabled={submitting || !isConfigured}
                className="w-full min-h-[46px] text-[15px]"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {mode === 'login'
                    ? submitting
                      ? authT.loggingIn
                      : authT.loginBtn
                    : mode === 'register'
                    ? submitting
                      ? authT.registering
                      : authT.registerBtn
                    : mode === 'forgot'
                    ? submitting
                      ? authT.sendingReset
                      : authT.sendResetBtn
                    : submitting
                    ? authT.updatingPassword
                    : authT.updatePasswordBtn}
                </span>
              </Button>
            </form>

            {(mode === 'login' || mode === 'register') && (
              <div className="pt-2 border-t border-[#DDE4F0] dark:border-[#273651] text-center text-[13.5px] text-[#334155] dark:text-[#CBD5E1]">
                {mode === 'login' ? (
                  <>
                    <span>{authT.noAccountPrompt} </span>
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="font-bold text-[#047857] dark:text-[#34D399] hover:underline cursor-pointer"
                    >
                      {authT.registerTab}
                    </button>
                  </>
                ) : (
                  <>
                    <span>{authT.haveAccountPrompt} </span>
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="font-bold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
                    >
                      {authT.loginTab}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <p className="text-center text-[12.5px] text-[#475569] dark:text-[#94A3B8] leading-[1.6] px-2">
            {authT.tagline}
          </p>
        </div>
      </main>
    </div>
  );
}
