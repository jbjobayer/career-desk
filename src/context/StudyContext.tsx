import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_DAILY_TARGET_MINUTES,
  DEFAULT_WEEKLY_TARGET_MINUTES,
  createUserStudyTask,
  deleteUserStudyTask,
  fetchUserStudySettings,
  fetchUserStudyTasks,
  saveUserStudySettings,
  updateUserStudyTask,
  updateUserStudyTaskStatus,
  type StudyResult,
} from '../services/studyPlannerService';
import type { StudySettings, StudyTask, StudyTaskStatus } from '../types/career';
import type { StudyTaskInput } from '../types/supabase';
import { useApp } from './AppContext';
import { useAuth } from './AuthContext';

interface StudyContextValue {
  tasks: StudyTask[];
  dailyTargetMinutes: number;
  weeklyTargetMinutes: number;
  subjectTargets: Record<string, number>;
  isLoading: boolean;
  error: string | null;
  missingTable: boolean;
  missingColumn: boolean;
  refreshStudy: () => Promise<void>;
  addTask: (input: StudyTaskInput) => Promise<StudyResult<StudyTask>>;
  editTask: (taskId: string, input: StudyTaskInput) => Promise<StudyResult<StudyTask>>;
  changeTaskStatus: (taskId: string, status: StudyTaskStatus) => Promise<StudyResult<StudyTask>>;
  removeTask: (taskId: string) => Promise<StudyResult<boolean>>;
  saveDailyTarget: (minutes: number) => Promise<StudyResult<number>>;
  saveWeeklyTarget: (minutes: number) => Promise<StudyResult<number>>;
  saveSubjectTarget: (subject: string, minutes: number) => Promise<StudyResult<StudySettings>>;
  removeSubjectTarget: (subject: string) => Promise<StudyResult<StudySettings>>;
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
  const [weeklyTargetMinutes, setWeeklyTargetMinutes] = useState<number>(
    DEFAULT_WEEKLY_TARGET_MINUTES,
  );
  const [subjectTargets, setSubjectTargets] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [missingTable, setMissingTable] = useState<boolean>(false);
  const [missingColumn, setMissingColumn] = useState<boolean>(false);

  const refreshStudy = useCallback(async () => {
    if (!user?.id || !isConfigured) {
      setTasks([]);
      setDailyTargetMinutes(DEFAULT_DAILY_TARGET_MINUTES);
      setWeeklyTargetMinutes(DEFAULT_WEEKLY_TARGET_MINUTES);
      setSubjectTargets({});
      setError(null);
      setMissingTable(false);
      setMissingColumn(false);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    setMissingTable(false);
    setMissingColumn(false);

    const [tasksRes, settingsRes] = await Promise.all([
      fetchUserStudyTasks(user.id, language),
      fetchUserStudySettings(user.id, language),
    ]);

    if (tasksRes.error) {
      setTasks([]);
      setError(tasksRes.error);
      setMissingTable(Boolean(tasksRes.missingTable));
      setMissingColumn(Boolean(tasksRes.missingColumn));
    } else {
      setTasks(sortStudyTasks(tasksRes.data ?? []));
    }

    if (settingsRes.error) {
      if (!tasksRes.error) {
        setError(settingsRes.error);
        setMissingTable(Boolean(settingsRes.missingTable));
        setMissingColumn(Boolean(settingsRes.missingColumn));
      }
    } else if (settingsRes.data) {
      setDailyTargetMinutes(settingsRes.data.dailyTargetMinutes);
      setWeeklyTargetMinutes(settingsRes.data.weeklyTargetMinutes);
      setSubjectTargets(settingsRes.data.subjectTargets);
      if (settingsRes.missingColumn) {
        setMissingColumn(true);
      }
    }

    setIsLoading(false);
  }, [user?.id, isConfigured, language]);

  useEffect(() => {
    if (user?.id && isConfigured) {
      void refreshStudy();
    } else {
      setTasks([]);
      setDailyTargetMinutes(DEFAULT_DAILY_TARGET_MINUTES);
      setWeeklyTargetMinutes(DEFAULT_WEEKLY_TARGET_MINUTES);
      setSubjectTargets({});
      setError(null);
      setMissingTable(false);
      setMissingColumn(false);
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
      const res = await saveUserStudySettings(
        user.id,
        {
          dailyTargetMinutes: minutes,
          weeklyTargetMinutes,
          subjectTargets,
        },
        language,
      );
      if (res.data) {
        setDailyTargetMinutes(res.data.dailyTargetMinutes);
        setWeeklyTargetMinutes(res.data.weeklyTargetMinutes);
        setSubjectTargets(res.data.subjectTargets);
        setMissingColumn(false);
        return { data: res.data.dailyTargetMinutes, error: null };
      }
      return {
        data: null,
        error: res.error,
        missingTable: res.missingTable,
        missingColumn: res.missingColumn,
      };
    },
    [user?.id, language, weeklyTargetMinutes, subjectTargets],
  );

  const saveWeeklyTarget = useCallback(
    async (minutes: number): Promise<StudyResult<number>> => {
      if (!user?.id) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'সাপ্তাহিক লক্ষ্য সংরক্ষণের আগে লগইন করুন।'
              : 'Please sign in before saving your weekly target.',
        };
      }
      const res = await saveUserStudySettings(
        user.id,
        {
          dailyTargetMinutes,
          weeklyTargetMinutes: minutes,
          subjectTargets,
        },
        language,
      );
      if (res.data) {
        setDailyTargetMinutes(res.data.dailyTargetMinutes);
        setWeeklyTargetMinutes(res.data.weeklyTargetMinutes);
        setSubjectTargets(res.data.subjectTargets);
        setMissingColumn(false);
        return { data: res.data.weeklyTargetMinutes, error: null };
      }
      return {
        data: null,
        error: res.error,
        missingTable: res.missingTable,
        missingColumn: res.missingColumn,
      };
    },
    [user?.id, language, dailyTargetMinutes, subjectTargets],
  );

  const saveSubjectTarget = useCallback(
    async (subject: string, minutes: number): Promise<StudyResult<StudySettings>> => {
      if (!user?.id) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'বিষয়ভিত্তিক লক্ষ্য সংরক্ষণের আগে লগইন করুন।'
              : 'Please sign in before saving subject targets.',
        };
      }
      const key = subject.trim();
      if (!key) {
        return {
          data: null,
          error: language === 'bn' ? 'বিষয়ের নাম লিখুন।' : 'Please enter a subject name.',
        };
      }
      const clamped = Math.min(10080, Math.max(15, Math.round(Number(minutes) || 60)));
      const nextMap = { ...subjectTargets, [key]: clamped };
      const res = await saveUserStudySettings(
        user.id,
        {
          dailyTargetMinutes,
          weeklyTargetMinutes,
          subjectTargets: nextMap,
        },
        language,
      );
      if (res.data) {
        setSubjectTargets(res.data.subjectTargets);
        setDailyTargetMinutes(res.data.dailyTargetMinutes);
        setWeeklyTargetMinutes(res.data.weeklyTargetMinutes);
        setMissingColumn(false);
      }
      return res;
    },
    [user?.id, language, dailyTargetMinutes, weeklyTargetMinutes, subjectTargets],
  );

  const removeSubjectTarget = useCallback(
    async (subject: string): Promise<StudyResult<StudySettings>> => {
      if (!user?.id) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'লক্ষ্য মুছে ফেলার আগে লগইন করুন।'
              : 'Please sign in before deleting a target.',
        };
      }
      const nextMap = { ...subjectTargets };
      delete nextMap[subject];
      const res = await saveUserStudySettings(
        user.id,
        {
          dailyTargetMinutes,
          weeklyTargetMinutes,
          subjectTargets: nextMap,
        },
        language,
      );
      if (res.data) {
        setSubjectTargets(res.data.subjectTargets);
        setDailyTargetMinutes(res.data.dailyTargetMinutes);
        setWeeklyTargetMinutes(res.data.weeklyTargetMinutes);
        setMissingColumn(false);
      }
      return res;
    },
    [user?.id, language, dailyTargetMinutes, weeklyTargetMinutes, subjectTargets],
  );

  const value = useMemo<StudyContextValue>(
    () => ({
      tasks,
      dailyTargetMinutes,
      weeklyTargetMinutes,
      subjectTargets,
      isLoading,
      error,
      missingTable,
      missingColumn,
      refreshStudy,
      addTask,
      editTask,
      changeTaskStatus,
      removeTask,
      saveDailyTarget,
      saveWeeklyTarget,
      saveSubjectTarget,
      removeSubjectTarget,
    }),
    [
      tasks,
      dailyTargetMinutes,
      weeklyTargetMinutes,
      subjectTargets,
      isLoading,
      error,
      missingTable,
      missingColumn,
      refreshStudy,
      addTask,
      editTask,
      changeTaskStatus,
      removeTask,
      saveDailyTarget,
      saveWeeklyTarget,
      saveSubjectTarget,
      removeSubjectTarget,
    ],
  );

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
}

export function useStudy(): StudyContextValue {
  const ctx = useContext(StudyContext);
  if (!ctx) throw new Error('useStudy must be used inside StudyProvider');
  return ctx;
}
