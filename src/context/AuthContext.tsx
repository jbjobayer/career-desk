import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  getSupabaseConfigMessage,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase';
import {
  requestPasswordReset,
  signInWithEmailPassword,
  signOutCurrentUser,
  signUpWithEmailPassword,
  updateCurrentUserPassword,
  type AuthActionResult,
} from '../services/supabaseAuthService';
import {
  fetchUserProfile,
  resolveProfileAvatarUrl,
  saveUserProfile,
  uploadProfileAvatar,
  type ProfileResult,
} from '../services/userProfileService';
import type { UserProfileInput, UserProfileRow } from '../types/supabase';
import { useApp } from './AppContext';

interface AuthContextValue {
  isConfigured: boolean;
  configError: string | null;
  session: Session | null;
  user: User | null;
  isAuthLoading: boolean;
  isPasswordRecovery: boolean;
  clearPasswordRecovery: () => void;
  profile: UserProfileRow | null;
  isProfileLoading: boolean;
  profileError: string | null;
  profileMissingTable: boolean;
  displayName: string;
  avatarUrl: string | undefined;
  signIn: (email: string, password: string) => Promise<AuthActionResult<{ session: Session | null; user: User | null }>>;
  signUp: (
    fullName: string,
    email: string,
    password: string,
  ) => Promise<AuthActionResult<{ session: Session | null; user: User | null; needsEmailConfirmation: boolean }>>;
  signOut: () => Promise<AuthActionResult>;
  sendPasswordReset: (email: string) => Promise<AuthActionResult>;
  updatePassword: (newPassword: string) => Promise<AuthActionResult>;
  refreshProfile: () => Promise<void>;
  updateProfile: (input: UserProfileInput) => Promise<ProfileResult<UserProfileRow>>;
  uploadAvatar: (blob: Blob) => Promise<ProfileResult<string>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { language } = useApp();
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);

  const [profile, setProfile] = useState<UserProfileRow | null>(null);
  const [isProfileLoading, setIsProfileLoading] = useState<boolean>(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileMissingTable, setProfileMissingTable] = useState<boolean>(false);
  const [resolvedAvatarUrl, setResolvedAvatarUrl] = useState<string | undefined>(undefined);

  const configError = useMemo(() => getSupabaseConfigMessage(language), [language]);

  // Subscribe to persistent Supabase Auth session
  useEffect(() => {
    if (!supabase) {
      setSession(null);
      setUser(null);
      setIsAuthLoading(false);
      return;
    }

    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session ?? null);
        setUser(data.session?.user ?? null);
        setIsAuthLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setSession(null);
        setUser(null);
        setIsAuthLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }
      if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
        setProfile(null);
        setProfileError(null);
        setProfileMissingTable(false);
        setResolvedAvatarUrl(undefined);
      }
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setIsAuthLoading(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setProfile(null);
      setProfileError(null);
      setProfileMissingTable(false);
      return;
    }

    setIsProfileLoading(true);
    setProfileError(null);
    setProfileMissingTable(false);

    const result = await fetchUserProfile(user.id, language);
    if (result.error) {
      setProfileError(result.error);
      setProfileMissingTable(Boolean(result.missingTable));
      setProfile(null);
    } else {
      setProfile(result.data);
    }
    setIsProfileLoading(false);
  }, [user, language]);

  // Fetch user profile whenever authenticated user changes
  useEffect(() => {
    if (user?.id) {
      void refreshProfile();
    } else {
      setProfile(null);
      setProfileError(null);
      setProfileMissingTable(false);
      setIsProfileLoading(false);
      setResolvedAvatarUrl(undefined);
    }
  }, [user?.id, refreshProfile]);

  // Refresh signed URL when user has private avatar storage metadata
  useEffect(() => {
    let active = true;
    const metaBucket =
      typeof user?.user_metadata?.avatar_bucket === 'string'
        ? user.user_metadata.avatar_bucket
        : undefined;
    const metaPath =
      typeof user?.user_metadata?.avatar_path === 'string'
        ? user.user_metadata.avatar_path
        : undefined;
    const fallbackUrl =
      typeof user?.user_metadata?.avatar_url === 'string'
        ? user.user_metadata.avatar_url
        : typeof user?.user_metadata?.picture === 'string'
          ? user.user_metadata.picture
          : undefined;

    if (!user?.id) {
      setResolvedAvatarUrl(undefined);
      return;
    }

    if (metaBucket && metaPath) {
      setResolvedAvatarUrl((prev) => prev ?? fallbackUrl);
      void resolveProfileAvatarUrl(user.id, metaBucket, metaPath).then((freshUrl) => {
        if (active && freshUrl) {
          setResolvedAvatarUrl(freshUrl);
        }
      });
    } else {
      setResolvedAvatarUrl(fallbackUrl);
    }

    return () => {
      active = false;
    };
  }, [
    user?.id,
    user?.user_metadata?.avatar_bucket,
    user?.user_metadata?.avatar_path,
    user?.user_metadata?.avatar_url,
    user?.user_metadata?.picture,
  ]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const result = await signInWithEmailPassword(email, password, language);
      return result;
    },
    [language],
  );

  const signUp = useCallback(
    async (fullName: string, email: string, password: string) => {
      const result = await signUpWithEmailPassword(fullName, email, password, language);
      return result;
    },
    [language],
  );

  const signOut = useCallback(async () => {
    const result = await signOutCurrentUser(language);
    if (!result.error) {
      setSession(null);
      setUser(null);
      setProfile(null);
      setProfileError(null);
      setProfileMissingTable(false);
      setIsPasswordRecovery(false);
    }
    return result;
  }, [language]);

  const sendPasswordReset = useCallback(
    async (email: string) => requestPasswordReset(email, language),
    [language],
  );

  const updatePassword = useCallback(
    async (newPassword: string) => {
      const result = await updateCurrentUserPassword(newPassword, language);
      if (!result.error) {
        setIsPasswordRecovery(false);
      }
      return result;
    },
    [language],
  );

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false);
  }, []);

  const updateProfile = useCallback(
    async (input: UserProfileInput): Promise<ProfileResult<UserProfileRow>> => {
      if (!user) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'প্রোফাইল সংরক্ষণের জন্য আগে লগইন করুন।'
              : 'Please sign in before saving your profile.',
        };
      }
      const result = await saveUserProfile(user.id, input, language);
      if (result.data) {
        setProfile(result.data);
        setProfileError(null);
        setProfileMissingTable(false);
      }
      return result;
    },
    [user, language],
  );

  const uploadAvatar = useCallback(
    async (blob: Blob): Promise<ProfileResult<string>> => {
      if (!user) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'ছবি পরিবর্তনের জন্য আগে লগইন করুন।'
              : 'Please sign in before updating your profile photo.',
        };
      }
      const prevBucket =
        typeof user.user_metadata?.avatar_bucket === 'string'
          ? user.user_metadata.avatar_bucket
          : profile?.avatar_bucket;
      const prevPath =
        typeof user.user_metadata?.avatar_path === 'string'
          ? user.user_metadata.avatar_path
          : profile?.avatar_path;

      const result = await uploadProfileAvatar(
        user.id,
        blob,
        prevBucket && prevPath ? { bucket: prevBucket, storagePath: prevPath } : null,
        language,
      );

      if (result.error || !result.data) {
        return { data: null, error: result.error ?? 'Upload failed' };
      }

      setResolvedAvatarUrl(result.data.signedUrl);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              avatar_bucket: result.data!.bucket,
              avatar_path: result.data!.storagePath,
            }
          : prev,
      );
      return { data: result.data.signedUrl, error: null };
    },
    [user, profile?.avatar_bucket, profile?.avatar_path, language],
  );

  const displayName = useMemo(() => {
    if (profile?.full_name.trim()) return profile.full_name.trim();
    const metaName =
      typeof user?.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name.trim()
        : '';
    if (metaName) return metaName;
    if (user?.email) return user.email.split('@')[0];
    return language === 'bn' ? 'ব্যবহারকারী' : 'User';
  }, [profile?.full_name, user, language]);

  const value = useMemo<AuthContextValue>(
    () => ({
      isConfigured: isSupabaseConfigured,
      configError,
      session,
      user,
      isAuthLoading,
      isPasswordRecovery,
      clearPasswordRecovery,
      profile,
      isProfileLoading,
      profileError,
      profileMissingTable,
      displayName,
      avatarUrl: resolvedAvatarUrl,
      signIn,
      signUp,
      signOut,
      sendPasswordReset,
      updatePassword,
      refreshProfile,
      updateProfile,
      uploadAvatar,
    }),
    [
      configError,
      session,
      user,
      isAuthLoading,
      isPasswordRecovery,
      clearPasswordRecovery,
      profile,
      isProfileLoading,
      profileError,
      profileMissingTable,
      displayName,
      resolvedAvatarUrl,
      signIn,
      signUp,
      signOut,
      sendPasswordReset,
      updatePassword,
      refreshProfile,
      updateProfile,
      uploadAvatar,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
