import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

declare global {
  interface Window {
    __cdDeferredPrompt?: BeforeInstallPromptEvent | null;
  }
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as NavigatorWithStandalone;
  if (nav.standalone === true) return true;
  if (window.matchMedia) {
    if (window.matchMedia('(display-mode: standalone)').matches) return true;
    if (window.matchMedia('(display-mode: window-controls-overlay)').matches) return true;
  }
  return false;
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isAppleMobile = /iPad|iPhone|iPod/i.test(ua);
  const isIPadOS =
    window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
  return isAppleMobile || isIPadOS;
}

function detectIOSSafari(): boolean {
  if (!detectIOS() || typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  return /Safari/i.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS/i.test(ua);
}

function detectInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    typeof window !== 'undefined' ? (window.__cdDeferredPrompt ?? null) : null,
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [isIOS] = useState<boolean>(() => detectIOS());
  const [isIOSSafari] = useState<boolean>(() => detectIOSSafari());
  const [isInIframe] = useState<boolean>(() => detectInIframe());
  const [isInstalling, setIsInstalling] = useState<boolean>(false);

  useEffect(() => {
    setIsInstalled(detectStandalone());

    // Pick up any prompt captured globally in index.html before this component mounted.
    if (window.__cdDeferredPrompt) {
      setDeferredPrompt(window.__cdDeferredPrompt);
    }

    const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
    const handleDisplayModeChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        window.__cdDeferredPrompt = null;
        setIsInstalled(true);
        setDeferredPrompt(null);
      } else {
        setIsInstalled(detectStandalone());
      }
    };

    const handlePromptReady = () => {
      setDeferredPrompt(window.__cdDeferredPrompt ?? null);
    };

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      window.__cdDeferredPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      window.__cdDeferredPrompt = null;
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('cd-pwa-prompt-ready', handlePromptReady);
    window.addEventListener('cd-pwa-installed', handleAppInstalled);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    mediaQuery?.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('cd-pwa-prompt-ready', handlePromptReady);
      window.removeEventListener('cd-pwa-installed', handleAppInstalled);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery?.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const promptNativeInstall = useCallback(async (): Promise<
    'accepted' | 'dismissed' | 'unavailable'
  > => {
    const activePrompt = deferredPrompt ?? window.__cdDeferredPrompt ?? null;
    if (!activePrompt) return 'unavailable';

    setIsInstalling(true);
    try {
      await activePrompt.prompt();
      const choice = await activePrompt.userChoice;
      // Chrome allows calling prompt() only once per beforeinstallprompt event.
      window.__cdDeferredPrompt = null;
      setDeferredPrompt(null);
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      return choice.outcome;
    } catch {
      window.__cdDeferredPrompt = null;
      setDeferredPrompt(null);
      return 'unavailable';
    } finally {
      setIsInstalling(false);
    }
  }, [deferredPrompt]);

  return {
    isInstalled,
    isIOS,
    isIOSSafari,
    isInIframe,
    isInstalling,
    hasNativePrompt: (deferredPrompt ?? (typeof window !== 'undefined' ? window.__cdDeferredPrompt : null)) !== null,
    promptNativeInstall,
  };
}
