/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppProvider, useApp } from './context/AppContext';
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
    case 'profile':
      return <ProfileModule />;
    case 'settings':
      return <SettingsModule />;
    default:
      return <DashboardModule />;
  }
}

export default function App() {
  return (
    <AppProvider>
      <AppShell>
        <ActiveModuleView />
      </AppShell>
    </AppProvider>
  );
}
