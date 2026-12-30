import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_DAILY_TARGET_MINUTES,
  createUserStudyTask,
  deleteUserStudyTask,
  fetchUserStudyTarget,
  fetchUserStudyTasks,
  saveUserStudyTarget,
  updateUserStudyTask,
  updateUserStudyTaskStatus,
  type StudyResult,
} from '../services/studyPlannerService';
import type { StudyTask, StudyTaskStatus } from '../types/career';
import type { StudyTaskInput } from '../types/supabase';
import { useApp } from './AppContext';
import { useAuth } from './AuthContext';

interface StudyContextValue {
  tasks: StudyTask[];
  dailyTargetMinutes: number;
  isLoading: boolean;
  error: string | null;
  missingTable: boolean;
  refreshStudy: () => Promise<void>;
  addTask: (input: StudyTaskInput) => Promise<StudyResult<StudyTask>>;
  editTask: (taskId: string, input: StudyTaskInput) => Promise<StudyResult<StudyTask>>;
  changeTaskStatus: (taskId: string, status: StudyTaskStatus) => Promise<StudyResult<StudyTask>>;
  removeTask: (taskId: string) => Promise<StudyResult<boolean>>;
  saveDailyTarget: (minutes: number) => Promise<StudyResult<number>>;
}

const StudyContext = createContext<StudyContextValue | null>(null);

function sortStudyTasks(list: StudyTask[]): StudyTask[] {
  return [...list].sort((a, b) => {
    const dateCmp = a.dueDate.localeCompare(b.dueDate);
    if (dateCmp !== 0) return dateCmp;
    const timeCmp = (a.startTime ?? '99:99').localeCompare(b.startTime ?? '99:99');
    if (timeCmp !== 0) return timeCmp;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function StudyProvider({ children }: { children: React.ReactNode }) {
  const { language } = useApp();
  const { user, isConfigured } = useAuth();

  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [dailyTargetMinutes, setDailyTargetMinutes] = useState<number>(DEFAULT_DAILY_TARGET_MINUTES);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [missingTable, setMissingTable] = useState<boolean>(false);

  const refreshStudy = useCallback(async () => {
    if (!user?.id || !isConfigured) {
      setTasks([]);
      setDailyTargetMinutes(DEFAULT_DAILY_TARGET_MINUTES);
      setError(null);
      setMissingTable(false);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    setMissingTable(false);

    const [tasksRes, targetRes] = await Promise.all([
      fetchUserStudyTasks(user.id, language),
      fetchUserStudyTarget(user.id, language),
    ]);

    if (tasksRes.error) {
      setTasks([]);
      setError(tasksRes.error);
      setMissingTable(Boolean(tasksRes.missingTable));
    } else {
      setTasks(sortStudyTasks(tasksRes.data ?? []));
    }

    if (targetRes.error) {
      if (!tasksRes.error) {
        setError(targetRes.error);
        setMissingTable(Boolean(targetRes.missingTable));
      }
    } else if (typeof targetRes.data === 'number') {
      setDailyTargetMinutes(targetRes.data);
    }

    setIsLoading(false);
  }, [user?.id, isConfigured, language]);

  useEffect(() => {
    if (user?.id && isConfigured) {
      void refreshStudy();
    } else {
      setTasks([]);
      setDailyTargetMinutes(DEFAULT_DAILY_TARGET_MINUTES);
      setError(null);
      setMissingTable(false);
      setIsLoading(false);
    }
  }, [user?.id, isConfigured, refreshStudy]);

  const addTask = useCallback(
    async (input: StudyTaskInput): Promise<StudyResult<StudyTask>> => {
      if (!user?.id) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'পড়ার কাজ যোগ করার আগে লগইন করুন।'
              : 'Please sign in before adding a study task.',
        };
      }
      const res = await createUserStudyTask(user.id, input, language);
      if (res.data) {
        setTasks((prev) => sortStudyTasks([res.data!, ...prev]));
        setError(null);
        setMissingTable(false);
      } else if (res.missingTable) {
        setMissingTable(true);
        setError(res.error);
      }
      return res;
    },
    [user?.id, language],
  );

  const editTask = useCallback(
    async (taskId: string, input: StudyTaskInput): Promise<StudyResult<StudyTask>> => {
      if (!user?.id) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'পড়ার কাজ সম্পাদনার আগে লগইন করুন।'
              : 'Please sign in before editing a study task.',
        };
      }
      const res = await updateUserStudyTask(user.id, taskId, input, language);
      if (res.data) {
        setTasks((prev) => sortStudyTasks(prev.map((task) => (task.id === taskId ? res.data! : task))));
      }
      return res;
    },
    [user?.id, language],
  );

  const changeTaskStatus = useCallback(
    async (taskId: string, status: StudyTaskStatus): Promise<StudyResult<StudyTask>> => {
      if (!user?.id) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'স্ট্যাটাস পরিবর্তনের আগে লগইন করুন।'
              : 'Please sign in before updating status.',
        };
      }
      const res = await updateUserStudyTaskStatus(user.id, taskId, status, language);
      if (res.data) {
        setTasks((prev) => sortStudyTasks(prev.map((task) => (task.id === taskId ? res.data! : task))));
      }
      return res;
    },
    [user?.id, language],
  );

  const removeTask = useCallback(
    async (taskId: string): Promise<StudyResult<boolean>> => {
      if (!user?.id) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'পড়ার কাজ মুছে ফেলার আগে লগইন করুন।'
              : 'Please sign in before deleting a study task.',
        };
      }
      const res = await deleteUserStudyTask(user.id, taskId, language);
      if (res.data) {
        setTasks((prev) => prev.filter((task) => task.id !== taskId));
      }
      return res;
    },
    [user?.id, language],
  );

  const saveDailyTarget = useCallback(
    async (minutes: number): Promise<StudyResult<number>> => {
      if (!user?.id) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'দৈনিক লক্ষ্য সংরক্ষণের আগে লগইন করুন।'
              : 'Please sign in before saving your daily target.',
        };
      }
      const res = await saveUserStudyTarget(user.id, minutes, language);
      if (res.data !== null) {
        setDailyTargetMinutes(res.data);
      }
      return res;
    },
    [user?.id, language],
  );

  const value = useMemo<StudyContextValue>(
    () => ({
      tasks,
      dailyTargetMinutes,
      isLoading,
      error,
      missingTable,
      refreshStudy,
      addTask,
      editTask,
      changeTaskStatus,
      removeTask,
      saveDailyTarget,
    }),
    [
      tasks,
      dailyTargetMinutes,
      isLoading,
      error,
      missingTable,
      refreshStudy,
      addTask,
      editTask,
      changeTaskStatus,
      removeTask,
      saveDailyTarget,
    ],
  );

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
}

export function useStudy(): StudyContextValue {
  const ctx = useContext(StudyContext);
  if (!ctx) throw new Error('useStudy must be used inside StudyProvider');
  return ctx;
}
