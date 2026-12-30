import type { AuthError, Session, User } from '@supabase/supabase-js';
import { getSupabaseConfigMessage, requireSupabaseClient } from '../lib/supabase';
import type { Language } from '../types/career';

export interface AuthActionResult<T = void> {
  data: T | null;
  error: string | null;
  notice?: string | null;
}

export function mapSupabaseAuthError(error: unknown, language: Language): string {
  const rawMessage =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as AuthError).message ?? '')
      : error instanceof Error
      ? error.message
      : '';
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code ?? '')
      : '';

  const lower = rawMessage.toLowerCase();

  if (language === 'bn') {
    if (lower.includes('invalid login credentials') || code === 'invalid_credentials') {
      return 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়। আবার যাচাই করে চেষ্টা করুন।';
    }
    if (lower.includes('email not confirmed') || code === 'email_not_confirmed') {
      return 'আপনার ইমেইল এখনো যাচাই করা হয়নি। ইনবক্সের নিশ্চিতকরণ লিংকে ক্লিক করে তারপর লগইন করুন।';
    }
    if (
      lower.includes('user already registered') ||
      lower.includes('already been registered') ||
      code === 'user_already_exists'
    ) {
      return 'এই ইমেইল দিয়ে আগেই একটি অ্যাকাউন্ট তৈরি করা হয়েছে। অনুগ্রহ করে লগইন করুন।';
    }
    if (
      lower.includes('password should be at least') ||
      lower.includes('weak password') ||
      code === 'weak_password'
    ) {
      return 'পাসওয়ার্ডটি কমপক্ষে ৮ অক্ষরের হতে হবে এবং শক্তিশালী হতে হবে।';
    }
    if (lower.includes('unable to validate email') || lower.includes('invalid email')) {
      return 'সঠিক একটি ইমেইল ঠিকানা লিখুন।';
    }
    if (
      lower.includes('rate limit') ||
      lower.includes('too many requests') ||
      code === 'over_email_send_rate_limit' ||
      code === 'over_request_rate_limit'
    ) {
      return 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।';
    }
    if (lower.includes('same password') || code === 'same_password') {
      return 'নতুন পাসওয়ার্ডটি আগের পাসওয়ার্ডের চেয়ে আলাদা হতে হবে।';
    }
    if (lower.includes('expired') || lower.includes('invalid grant') || lower.includes('otp')) {
      return 'লিংকটির মেয়াদ শেষ হয়ে গেছে বা সঠিক নয়। আবার রিসেট লিংক পাঠান।';
    }
    if (lower.includes('signup is disabled') || code === 'signup_disabled') {
      return 'বর্তমানে নতুন নিবন্ধন বন্ধ রাখা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।';
    }
    if (lower.includes('failed to fetch') || lower.includes('network')) {
      return 'সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। ইন্টারনেট সংযোগ ও Supabase URL যাচাই করুন।';
    }
    if (lower.includes('vite_supabase_') || lower.includes('service_role')) {
      return getSupabaseConfigMessage('bn') ?? 'Supabase কনফিগারেশন সঠিক নয়।';
    }
    return 'প্রক্রিয়াটি সম্পন্ন করা যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।';
  }

  if (lower.includes('invalid login credentials') || code === 'invalid_credentials') {
    return 'Invalid email or password. Please try again.';
  }
  if (lower.includes('email not confirmed') || code === 'email_not_confirmed') {
    return 'Your email address is not confirmed yet. Check your inbox before signing in.';
  }
  if (
    lower.includes('user already registered') ||
    lower.includes('already been registered') ||
    code === 'user_already_exists'
  ) {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (lower.includes('password should be at least') || code === 'weak_password') {
    return 'Password must be at least 8 characters and sufficiently strong.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (lower.includes('same password')) {
    return 'The new password must be different from the previous password.';
  }
  if (lower.includes('expired') || lower.includes('invalid grant')) {
    return 'This link has expired or is invalid. Please request a new reset email.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Could not reach the authentication server. Check your internet connection and Supabase URL.';
  }
  if (lower.includes('vite_supabase_') || lower.includes('service_role')) {
    return getSupabaseConfigMessage('en') ?? 'Supabase configuration is invalid.';
  }
  return 'The request could not be completed. Please check your details and try again.';
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
  language: Language,
): Promise<AuthActionResult<{ session: Session | null; user: User | null }>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      return { data: null, error: mapSupabaseAuthError(error, language) };
    }
    return {
      data: { session: data.session, user: data.user },
      error: null,
    };
  } catch (err) {
    return { data: null, error: mapSupabaseAuthError(err, language) };
  }
}

export async function signUpWithEmailPassword(
  fullName: string,
  email: string,
  password: string,
  language: Language,
): Promise<AuthActionResult<{ session: Session | null; user: User | null; needsEmailConfirmation: boolean }>> {
  try {
    const client = requireSupabaseClient(language);
    const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
    const { data, error } = await client.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullName.trim(),
        },
        emailRedirectTo: redirectTo,
      },
    });
    if (error) {
      return { data: null, error: mapSupabaseAuthError(error, language) };
    }

    const needsEmailConfirmation = !data.session;
    return {
      data: {
        session: data.session,
        user: data.user,
        needsEmailConfirmation,
      },
      error: null,
      notice: needsEmailConfirmation
        ? language === 'bn'
          ? 'নিবন্ধন সফল হয়েছে! অ্যাকাউন্ট সক্রিয় করতে আপনার ইমেইলে পাঠানো নিশ্চিতকরণ লিংকে ক্লিক করুন।'
          : 'Registration successful! Please check your email inbox to confirm your account before signing in.'
        : language === 'bn'
        ? 'অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে!'
        : 'Account created successfully!',
    };
  } catch (err) {
    return { data: null, error: mapSupabaseAuthError(err, language) };
  }
}

export async function signOutCurrentUser(language: Language): Promise<AuthActionResult> {
  try {
    const client = requireSupabaseClient(language);
    const { error } = await client.auth.signOut();
    if (error) {
      return { data: null, error: mapSupabaseAuthError(error, language) };
    }
    return { data: null, error: null };
  } catch (err) {
    return { data: null, error: mapSupabaseAuthError(err, language) };
  }
}

export async function requestPasswordReset(
  email: string,
  language: Language,
): Promise<AuthActionResult> {
  try {
    const client = requireSupabaseClient(language);
    const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
    const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
      redirectTo,
    });
    if (error) {
      return { data: null, error: mapSupabaseAuthError(error, language) };
    }
    return {
      data: null,
      error: null,
      notice:
        language === 'bn'
          ? 'এই ইমেইলে কোনো অ্যাকাউন্ট থাকলে পাসওয়ার্ড রিসেটের লিংক পাঠানো হয়েছে। ইনবক্স ও স্প্যাম ফোল্ডার দেখুন।'
          : 'If an account exists for this email, a password reset link has been sent. Please check your inbox.',
    };
  } catch (err) {
    return { data: null, error: mapSupabaseAuthError(err, language) };
  }
}

export async function updateCurrentUserPassword(
  newPassword: string,
  language: Language,
): Promise<AuthActionResult> {
  try {
    const client = requireSupabaseClient(language);
    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) {
      return { data: null, error: mapSupabaseAuthError(error, language) };
    }
    return {
      data: null,
      error: null,
      notice:
        language === 'bn'
          ? 'আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে!'
          : 'Your password has been updated successfully!',
    };
  } catch (err) {
    return { data: null, error: mapSupabaseAuthError(err, language) };
  }
}
