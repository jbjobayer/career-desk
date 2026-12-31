import { useState } from 'react';
import { Download, MoreVertical, PlusSquare, Share, Smartphone } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

export function PWAInstallButton() {
  const { language } = useApp();
  const {
    isInstalled,
    isIOS,
    isIOSSafari,
    isInIframe,
    isInstalling,
    hasNativePrompt,
    promptNativeInstall,
  } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  // Never display the Install button once the app is already running in standalone mode.
  if (isInstalled) {
    return null;
  }

  const isBn = language === 'bn';

  const handleInstallClick = async () => {
    if (hasNativePrompt) {
      const outcome = await promptNativeInstall();
      if (outcome !== 'unavailable') {
        return;
      }
    }
    setGuideOpen(true);
  };

  const buttonLabel = isBn ? 'ইনস্টল' : 'Install';
  const fullLabel = isBn ? 'Install App' : 'Install App';
  const modalTitle = isIOS
    ? isBn
      ? 'iPhone-এ Career Desk ইনস্টল করুন'
      : 'Install Career Desk on iPhone'
    : isBn
      ? 'মোবাইলে Career Desk ইনস্টল করুন'
      : 'Install Career Desk App';

  return (
    <>
      <button
        type="button"
        onClick={() => {
          void handleInstallClick();
        }}
        disabled={isInstalling}
        aria-label={isBn ? 'অ্যাপ ইনস্টল করুন' : 'Install Career Desk app'}
        title={isBn ? 'অ্যাপ ইনস্টল করুন (Home Screen-এ যুক্ত করুন)' : 'Install Career Desk'}
        className="h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-xl inline-flex items-center gap-1.5 text-[13px] font-semibold bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white shadow-sm shadow-blue-600/20 hover:from-[#1D4ED8] hover:to-[#4338CA] active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
      >
        <Download className="h-4 w-4 shrink-0" strokeWidth={2.2} />
        <span className="hidden sm:inline">{fullLabel}</span>
        <span className="sm:hidden">{buttonLabel}</span>
      </button>

      <Modal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title={modalTitle}
        maxWidth="max-w-md"
        footer={
          <Button variant="primary" size="md" onClick={() => setGuideOpen(false)}>
            {isBn ? 'বুঝেছি' : 'Got it'}
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-[#EFF6FF] dark:bg-[#1B2740] border border-[#BFDBFE] dark:border-[#304261]">
            <img
              src="/pwa-192x192.png"
              alt="Career Desk"
              className="h-12 w-12 rounded-xl shrink-0 shadow-sm"
            />
            <div className="min-w-0">
              <div className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Career Desk
              </div>
              <div className="text-xs text-[#475569] dark:text-[#94A3B8] leading-[1.5]">
                {isBn
                  ? 'হোম স্ক্রিন থেকে দ্রুত খুলুন—ব্রাউজারের Address Bar ছাড়াই।'
                  : 'Launch directly from your home screen in standalone mode.'}
              </div>
            </div>
          </div>

          {isIOS ? (
            <div className="space-y-3">
              {!isIOSSafari && (
                <p className="text-[13px] rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 px-3 py-2.5 text-amber-800 dark:text-amber-200 leading-[1.55]">
                  {isBn
                    ? 'iPhone বা iPad-এ ইনস্টল করতে অনুগ্রহ করে Safari ব্রাউজারে এই লিংকটি খুলুন।'
                    : 'Please open this page in Safari on your iPhone or iPad to install.'}
                </p>
              )}

              <ol className="space-y-3 text-[13.5px] text-[#334155] dark:text-[#CBD5E1]">
                <li className="flex items-start gap-3">
                  <span className="h-7 w-7 rounded-lg bg-[#EAF0F8] dark:bg-[#1B2740] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0 font-bold text-xs">
                    1
                  </span>
                  <div className="leading-[1.6]">
                    {isBn ? (
                      <>
                        Safari-এর নিচের বা উপরে থাকা{' '}
                        <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          <Share className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                          Share
                        </span>{' '}
                        বাটনে ট্যাপ করুন।
                      </>
                    ) : (
                      <>
                        Tap the{' '}
                        <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          <Share className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                          Share
                        </span>{' '}
                        button in Safari.
                      </>
                    )}
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="h-7 w-7 rounded-lg bg-[#EAF0F8] dark:bg-[#1B2740] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0 font-bold text-xs">
                    2
                  </span>
                  <div className="leading-[1.6]">
                    {isBn ? (
                      <>
                        নিচে স্ক্রল করে{' '}
                        <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          <PlusSquare className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                          Add to Home Screen
                        </span>{' '}
                        নির্বাচন করুন।
                      </>
                    ) : (
                      <>
                        Scroll down and select{' '}
                        <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          <PlusSquare className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                          Add to Home Screen
                        </span>
                        .
                      </>
                    )}
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="h-7 w-7 rounded-lg bg-[#EAF0F8] dark:bg-[#1B2740] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0 font-bold text-xs">
                    3
                  </span>
                  <div className="leading-[1.6]">
                    {isBn ? (
                      <>
                        উপরে ডানদিকের <strong className="text-[#0F172A] dark:text-[#F8FAFC]">Add</strong> বাটনে ট্যাপ করুন—Career Desk অ্যাপ হিসেবে যুক্ত হয়ে যাবে।
                      </>
                    ) : (
                      <>
                        Tap <strong className="text-[#0F172A] dark:text-[#F8FAFC]">Add</strong> in the top-right corner to place Career Desk on your Home Screen.
                      </>
                    )}
                  </div>
                </li>
              </ol>
            </div>
          ) : (
            <div className="space-y-3">
              {isInIframe && (
                <p className="text-[13px] rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 px-3 py-2.5 text-amber-800 dark:text-amber-200 leading-[1.55]">
                  {isBn
                    ? 'প্রিভিউ ফ্রেমের ভেতর থেকে ব্রাউজার অ্যাপ ইনস্টল করতে দেয় না। সরাসরি আপনার লাইভ Vercel HTTPS লিংকটি Android Chrome ব্রাউজারে খুলে ইনস্টল করুন।'
                    : 'Browsers block app installation inside an embedded preview frame. Open your live HTTPS site directly in Chrome to install.'}
                </p>
              )}

              <p className="text-[13px] text-[#475569] dark:text-[#94A3B8] leading-[1.6]">
                {isBn
                  ? 'এটি একটি Web App (PWA)—তাই আলাদা APK ডাউনলোড হয় না। সরাসরি Chrome থেকেই নিচের ধাপে ফোনের Home Screen-এ ইনস্টল করুন:'
                  : 'This is a Progressive Web App (PWA), so no APK file downloads. Install it directly to your Home Screen from Chrome:'}
              </p>

              <ol className="space-y-3 text-[13.5px] text-[#334155] dark:text-[#CBD5E1]">
                <li className="flex items-start gap-3">
                  <span className="h-7 w-7 rounded-lg bg-[#EAF0F8] dark:bg-[#1B2740] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0 font-bold text-xs">
                    1
                  </span>
                  <div className="leading-[1.6]">
                    {isBn ? (
                      <>
                        Android Chrome-এ উপরে ডানদিকের{' '}
                        <span className="inline-flex items-center gap-0.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          <MoreVertical className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                          Menu
                        </span>{' '}
                        বাটনে ট্যাপ করুন।
                      </>
                    ) : (
                      <>
                        Tap the{' '}
                        <span className="inline-flex items-center gap-0.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          <MoreVertical className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                          Menu
                        </span>{' '}
                        icon in Chrome (top-right).
                      </>
                    )}
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="h-7 w-7 rounded-lg bg-[#EAF0F8] dark:bg-[#1B2740] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0 font-bold text-xs">
                    2
                  </span>
                  <div className="leading-[1.6]">
                    {isBn ? (
                      <>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          <Smartphone className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                          Install app / Add to Home screen
                        </span>{' '}
                        নির্বাচন করুন এবং নিশ্চিত করুন।
                      </>
                    ) : (
                      <>
                        Choose{' '}
                        <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          <Smartphone className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                          Install app / Add to Home screen
                        </span>{' '}
                        and confirm.
                      </>
                    )}
                  </div>
                </li>
              </ol>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
