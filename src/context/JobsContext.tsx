import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserJob,
  deleteUserJob,
  fetchUserJobs,
  updateUserJob,
  updateUserJobStatus,
  type JobsResult,
} from '../services/jobCenterService';
import type { JobApplication, JobStage } from '../types/career';
import type { JobApplicationInput } from '../types/supabase';
import { useApp } from './AppContext';
import { useAuth } from './AuthContext';

interface JobsContextValue {
  jobs: JobApplication[];
  isLoading: boolean;
  error: string | null;
  missingTable: boolean;
  refreshJobs: () => Promise<void>;
  addJob: (input: JobApplicationInput) => Promise<JobsResult<JobApplication>>;
  editJob: (jobId: string, input: JobApplicationInput) => Promise<JobsResult<JobApplication>>;
  changeJobStatus: (jobId: string, status: JobStage) => Promise<JobsResult<JobApplication>>;
  removeJob: (jobId: string) => Promise<JobsResult<boolean>>;
}

const JobsContext = createContext<JobsContextValue | null>(null);

function sortByDeadlineAsc(list: JobApplication[]): JobApplication[] {
  return [...list].sort((a, b) => {
    const aHas = Boolean(a.deadline);
    const bHas = Boolean(b.deadline);
    if (aHas && bHas) {
      const cmp = (a.deadline ?? '').localeCompare(b.deadline ?? '');
      if (cmp !== 0) return cmp;
    } else if (aHas !== bHas) {
      return aHas ? -1 : 1;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function JobsProvider({ children }: { children: React.ReactNode }) {
  const { language } = useApp();
  const { user, isConfigured } = useAuth();

  const [jobs, setJobs] = useState<JobApplication[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [missingTable, setMissingTable] = useState<boolean>(false);

  const refreshJobs = useCallback(async () => {
    if (!user?.id || !isConfigured) {
      setJobs([]);
      setError(null);
      setMissingTable(false);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    setMissingTable(false);

    const result = await fetchUserJobs(user.id, language);
    if (result.error) {
      setJobs([]);
      setError(result.error);
      setMissingTable(Boolean(result.missingTable));
    } else {
      setJobs(sortByDeadlineAsc(result.data ?? []));
    }
    setIsLoading(false);
  }, [user?.id, isConfigured, language]);

  useEffect(() => {
    if (user?.id && isConfigured) {
      void refreshJobs();
    } else {
      setJobs([]);
      setError(null);
      setMissingTable(false);
      setIsLoading(false);
    }
  }, [user?.id, isConfigured, refreshJobs]);

  const addJob = useCallback(
    async (input: JobApplicationInput): Promise<JobsResult<JobApplication>> => {
      if (!user?.id) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'চাকরি যোগ করার আগে লগইন করুন।'
              : 'Please sign in before adding a job circular.',
        };
      }

      const result = await createUserJob(user.id, input, language);
      if (result.data) {
        setJobs((prev) => sortByDeadlineAsc([result.data!, ...prev]));
        setError(null);
        setMissingTable(false);
      } else if (result.missingTable) {
        setMissingTable(true);
        setError(result.error);
      }
      return result;
    },
    [user?.id, language],
  );

  const editJob = useCallback(
    async (jobId: string, input: JobApplicationInput): Promise<JobsResult<JobApplication>> => {
      if (!user?.id) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'চাকরি সম্পাদনার আগে লগইন করুন।'
              : 'Please sign in before editing a job circular.',
        };
      }

      const result = await updateUserJob(user.id, jobId, input, language);
      if (result.data) {
        setJobs((prev) => sortByDeadlineAsc(prev.map((j) => (j.id === jobId ? result.data! : j))));
      }
      return result;
    },
    [user?.id, language],
  );

  const changeJobStatus = useCallback(
    async (jobId: string, status: JobStage): Promise<JobsResult<JobApplication>> => {
      if (!user?.id) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'অবস্থা পরিবর্তনের আগে লগইন করুন।'
              : 'Please sign in before updating status.',
        };
      }

      const result = await updateUserJobStatus(user.id, jobId, status, language);
      if (result.data) {
        setJobs((prev) => sortByDeadlineAsc(prev.map((j) => (j.id === jobId ? result.data! : j))));
      }
      return result;
    },
    [user?.id, language],
  );

  const removeJob = useCallback(
    async (jobId: string): Promise<JobsResult<boolean>> => {
      if (!user?.id) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'চাকরি মুছে ফেলার আগে লগইন করুন।'
              : 'Please sign in before deleting a job circular.',
        };
      }

      const result = await deleteUserJob(user.id, jobId, language);
      if (result.data) {
        setJobs((prev) => prev.filter((j) => j.id !== jobId));
      }
      return result;
    },
    [user?.id, language],
  );

  const value = useMemo<JobsContextValue>(
    () => ({
      jobs,
      isLoading,
      error,
      missingTable,
      refreshJobs,
      addJob,
      editJob,
      changeJobStatus,
      removeJob,
    }),
    [jobs, isLoading, error, missingTable, refreshJobs, addJob, editJob, changeJobStatus, removeJob],
  );

  return <JobsContext.Provider value={value}>{children}</JobsContext.Provider>;
}

export function useJobs(): JobsContextValue {
  const ctx = useContext(JobsContext);
  if (!ctx) throw new Error('useJobs must be used inside JobsProvider');
  return ctx;
}
