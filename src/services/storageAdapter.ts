import type { CareerWorkspaceData } from '../types/career';
import { createSampleWorkspace } from '../data/sampleData';

/**
 * Storage adapter contract designed for seamless future migration to Supabase.
 *
 * Current implementation: LocalStorageAdapter (frontend preview only).
 * Future implementation: SupabaseAdapter implementing the same async interface
 * using @supabase/supabase-js tables and Supabase Storage.
 */
export interface CareerStorageAdapter {
  readonly mode: 'localStorage' | 'supabase';
  loadWorkspace(): Promise<CareerWorkspaceData>;
  saveWorkspace(data: CareerWorkspaceData): Promise<void>;
  resetSampleData(current: CareerWorkspaceData): Promise<CareerWorkspaceData>;
  clearSampleData(current: CareerWorkspaceData): Promise<CareerWorkspaceData>;
}

const STORAGE_KEY = 'career_desk_workspace_v2';

export class LocalStorageAdapter implements CareerStorageAdapter {
  readonly mode = 'localStorage' as const;

  async loadWorkspace(): Promise<CareerWorkspaceData> {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = createSampleWorkspace();
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
      }
      const parsed = JSON.parse(raw) as Partial<CareerWorkspaceData>;
      const fallback = createSampleWorkspace();
      return {
        jobs: Array.isArray(parsed.jobs) ? parsed.jobs : fallback.jobs,
        studyTasks: Array.isArray(parsed.studyTasks) ? parsed.studyTasks : fallback.studyTasks,
        typingSessions: Array.isArray(parsed.typingSessions)
          ? parsed.typingSessions
          : fallback.typingSessions,
        examQuestions: Array.isArray(parsed.examQuestions)
          ? parsed.examQuestions
          : fallback.examQuestions,
        notes: Array.isArray(parsed.notes) ? parsed.notes : fallback.notes,
        vaultDocuments: Array.isArray(parsed.vaultDocuments)
          ? parsed.vaultDocuments
          : fallback.vaultDocuments,
        knowledgeArticles: Array.isArray(parsed.knowledgeArticles)
          ? parsed.knowledgeArticles
          : fallback.knowledgeArticles,
        reminders: Array.isArray(parsed.reminders) ? parsed.reminders : fallback.reminders,
        chatMessages: Array.isArray(parsed.chatMessages)
          ? parsed.chatMessages
          : fallback.chatMessages,
        profile: parsed.profile ? parsed.profile : fallback.profile,
      };
    } catch {
      return createSampleWorkspace();
    }
  }

  async saveWorkspace(data: CareerWorkspaceData): Promise<void> {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors in preview mode
    }
  }

  async resetSampleData(current: CareerWorkspaceData): Promise<CareerWorkspaceData> {
    const sample = createSampleWorkspace();
    const keepUser = <T extends { origin: 'sample' | 'user' }>(items: T[], sampleItems: T[]) => [
      ...items.filter((i) => i.origin === 'user'),
      ...sampleItems,
    ];

    const merged: CareerWorkspaceData = {
      jobs: keepUser(current.jobs, sample.jobs),
      studyTasks: keepUser(current.studyTasks, sample.studyTasks),
      typingSessions: keepUser(current.typingSessions, sample.typingSessions),
      examQuestions: keepUser(current.examQuestions, sample.examQuestions),
      notes: keepUser(current.notes, sample.notes),
      vaultDocuments: keepUser(current.vaultDocuments, sample.vaultDocuments),
      knowledgeArticles: keepUser(current.knowledgeArticles, sample.knowledgeArticles),
      reminders: keepUser(current.reminders, sample.reminders),
      chatMessages: keepUser(current.chatMessages, sample.chatMessages),
      profile: current.profile.origin === 'user' ? current.profile : sample.profile,
    };

    await this.saveWorkspace(merged);
    return merged;
  }

  async clearSampleData(current: CareerWorkspaceData): Promise<CareerWorkspaceData> {
    const onlyUser = <T extends { origin: 'sample' | 'user' }>(items: T[]) =>
      items.filter((i) => i.origin === 'user');

    const cleaned: CareerWorkspaceData = {
      jobs: onlyUser(current.jobs),
      studyTasks: onlyUser(current.studyTasks),
      typingSessions: onlyUser(current.typingSessions),
      examQuestions: onlyUser(current.examQuestions),
      notes: onlyUser(current.notes),
      vaultDocuments: onlyUser(current.vaultDocuments),
      knowledgeArticles: onlyUser(current.knowledgeArticles),
      reminders: onlyUser(current.reminders),
      chatMessages: onlyUser(current.chatMessages),
      profile: current.profile,
    };

    await this.saveWorkspace(cleaned);
    return cleaned;
  }
}

export const careerStorageAdapter: CareerStorageAdapter = new LocalStorageAdapter();
