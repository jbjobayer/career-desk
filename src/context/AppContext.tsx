import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import type { CareerWorkspaceData, Language, ThemeMode } from '../types/career';
import type { ModuleId } from '../types/navigation';
import { TRANSLATIONS, type Dictionary } from '../i18n/translations';
import { createSampleWorkspace } from '../data/sampleData';
import { careerStorageAdapter } from '../services/storageAdapter';

const THEME_KEY = 'career_desk_theme';
const LANG_KEY = 'career_desk_lang_v2';
const SIDEBAR_KEY = 'career_desk_sidebar_collapsed';

interface AppContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: Dictionary;
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  resolvedTheme: 'light' | 'dark';
  activeModule: ModuleId;
  setActiveModule: (module: ModuleId) => void;
  sidebarCollapsed: boolean;
  toggleSidebarCollapsed: () => void;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  data: CareerWorkspaceData;
  isHydrated: boolean;
  updateData: (updater: (prev: CareerWorkspaceData) => CareerWorkspaceData) => void;
  restoreSampleData: () => Promise<void>;
  clearSampleData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      return saved === 'en' ? 'en' : 'bn';
    } catch {
      return 'bn';
    }
  });

  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
      return 'system';
    } catch {
      return 'system';
    }
  });

  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(getSystemTheme);
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [data, setData] = useState<CareerWorkspaceData>(() => createSampleWorkspace());
  const [isHydrated, setIsHydrated] = useState(false);

  const resolvedTheme: 'light' | 'dark' = theme === 'system' ? systemTheme : theme;

  // Listen to OS theme preference changes when set to 'system'
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Apply .dark class to <html> element
  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [resolvedTheme]);

  // Update HTML lang attribute
  useEffect(() => {
    document.documentElement.lang = language === 'bn' ? 'bn' : 'en';
  }, [language]);

  // Load persisted workspace asynchronously via adapter (Supabase-ready)
  useEffect(() => {
    let active = true;
    careerStorageAdapter.loadWorkspace().then((loaded) => {
      if (active) {
        setData(loaded);
        setIsHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {}
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
    try {
      localStorage.setItem(THEME_KEY, mode);
    } catch {}
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_KEY, String(next));
      } catch {}
      return next;
    });
  }, []);

  const updateData = useCallback((updater: (prev: CareerWorkspaceData) => CareerWorkspaceData) => {
    setData((prev) => {
      const next = updater(prev);
      void careerStorageAdapter.saveWorkspace(next);
      return next;
    });
  }, []);

  const restoreSampleData = useCallback(async () => {
    const merged = await careerStorageAdapter.resetSampleData(data);
    setData(merged);
  }, [data]);

  const clearSampleData = useCallback(async () => {
    const cleaned = await careerStorageAdapter.clearSampleData(data);
    setData(cleaned);
  }, [data]);

  const t = useMemo(() => TRANSLATIONS[language], [language]);

  const value = useMemo<AppContextValue>(
    () => ({
      language,
      setLanguage,
      t,
      theme,
      setTheme,
      resolvedTheme,
      activeModule,
      setActiveModule,
      sidebarCollapsed,
      toggleSidebarCollapsed,
      mobileMenuOpen,
      setMobileMenuOpen,
      data,
      isHydrated,
      updateData,
      restoreSampleData,
      clearSampleData,
    }),
    [
      language,
      setLanguage,
      t,
      theme,
      setTheme,
      resolvedTheme,
      activeModule,
      sidebarCollapsed,
      toggleSidebarCollapsed,
      mobileMenuOpen,
      data,
      isHydrated,
      updateData,
      restoreSampleData,
      clearSampleData,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
