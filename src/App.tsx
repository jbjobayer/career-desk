/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Loader2, BriefcaseBusiness } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { JobsProvider } from './context/JobsContext';
import { StudyProvider } from './context/StudyContext';
import { ExamBankProvider } from './context/ExamBankContext';
import { NotesProvider } from './context/NotesContext';
import { VaultProvider } from './context/VaultContext';
import { AUTH_TRANSLATIONS } from './i18n/authTranslations';
import { AuthScreen } from './components/auth/AuthScreen';
import { AppShell } from './components/layout/AppShell';
import { DashboardModule } from './components/modules/DashboardModule';
import { JobCenterModule } from './components/modules/JobCenterModule';
import { StudyPlannerModule } from './components/modules/StudyPlannerModule';
import { TypingLabModule } from './components/modules/TypingLabModule';
import { ExamBankModule } from './components/modules/ExamBankModule';
import { NotesModule } from './components/modules/NotesModule';
import { DigitalVaultModule } from './components/modules/DigitalVaultModule';
import { KnowledgeBaseModule } from './components/modules/KnowledgeBaseModule';
import { AIAssistantModule } from './components/modules/AIAssistantModule';
import { ProgressReportModule } from './components/modules/ProgressReportModule';
import { CalendarModule } from './components/modules/CalendarModule';
import { ToolsHubModule } from './components/modules/ToolsHubModule';
import { ProfileModule } from './components/modules/ProfileModule';
import { SettingsModule } from './components/modules/SettingsModule';

function ActiveModuleView() {
  const { activeModule } = useApp();

  switch (activeModule) {
    case 'dashboard':
      return <DashboardModule />;
    case 'jobs':
      return <JobCenterModule />;
    case 'planner':
      return <StudyPlannerModule />;
    case 'typing':
      return <TypingLabModule />;
    case 'exams':
      return <ExamBankModule />;
    case 'notes':
      return <NotesModule />;
    case 'vault':
      return <DigitalVaultModule />;
    case 'knowledge':
      return <KnowledgeBaseModule />;
    case 'assistant':
      return <AIAssistantModule />;
    case 'progress':
      return <ProgressReportModule />;
    case 'calendar':
      return <CalendarModule />;
    case 'tools':
      return <ToolsHubModule />;
    case 'profile':
      return <ProfileModule />;
    case 'settings':
      return <SettingsModule />;
    default:
      return <DashboardModule />;
  }
}

function AuthGate() {
  const { t, language } = useApp();
  const { session, user, isAuthLoading, isPasswordRecovery } = useAuth();
  const authT = AUTH_TRANSLATIONS[language];

  if (isAuthLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#F2F5FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC] px-4">
        <span className="h-12 w-12 rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#4F46E5] text-white shadow-md shadow-blue-600/25 flex items-center justify-center">
          <BriefcaseBusiness className="h-6 w-6" strokeWidth={2.1} />
        </span>
        <div className="flex items-center gap-2.5 text-[15px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
          <Loader2 className="h-4 w-4 animate-spin text-[#2563EB] dark:text-[#60A5FA]" />
          <span>{authT.loadingSession}</span>
        </div>
        <span className="text-xs text-[#475569] dark:text-[#94A3B8]">{t.appName}</span>
      </div>
    );
  }

  if (!session || !user || isPasswordRecovery) {
    return <AuthScreen />;
  }

  return (
    <JobsProvider>
      <StudyProvider>
        <ExamBankProvider>
          <NotesProvider>
            <VaultProvider>
              <AppShell>
                <ActiveModuleView />
              </AppShell>
            </VaultProvider>
          </NotesProvider>
        </ExamBankProvider>
      </StudyProvider>
    </JobsProvider>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </AppProvider>
  );
}
