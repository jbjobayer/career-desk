import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/supabase';
import type { Language } from '../types/career';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawAnonKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  ''
).trim();

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Safety guard preventing accidental exposure of a privileged Supabase service_role JWT
 * in browser-side environment variables.
 */
function looksLikeServiceRoleKey(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const payloadJson = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(payloadJson) as { role?: string };
    return payload.role === 'service_role';
  } catch {
    return false;
  }
}

export type SupabaseConfigIssue =
  | null
  | 'missing_env'
  | 'invalid_url'
  | 'forbidden_service_role_key';

function evaluateConfig(): SupabaseConfigIssue {
  if (!rawUrl || !rawAnonKey) return 'missing_env';
  if (!isValidHttpUrl(rawUrl)) return 'invalid_url';
  if (looksLikeServiceRoleKey(rawAnonKey)) return 'forbidden_service_role_key';
  return null;
}

export const supabaseConfigIssue: SupabaseConfigIssue = evaluateConfig();
export const isSupabaseConfigured: boolean = supabaseConfigIssue === null;

export const supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? createClient<Database>(rawUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null;

export function getSupabaseConfigMessage(language: Language): string | null {
  if (supabaseConfigIssue === null) return null;

  if (language === 'bn') {
    if (supabaseConfigIssue === 'forbidden_service_role_key') {
      return 'নিরাপত্তার কারণে ব্রাউজারে service_role কী ব্যবহার করা নিষিদ্ধ। অনুগ্রহ করে শুধু পাবলিক VITE_SUPABASE_ANON_KEY ব্যবহার করুন।';
    }
    if (supabaseConfigIssue === 'invalid_url') {
      return 'VITE_SUPABASE_URL সঠিক নয়। https:// দিয়ে শুরু হওয়া আপনার Supabase Project URL দিন।';
    }
    return 'Supabase সংযোগ এখনো কনফিগার করা হয়নি। লগইন ও প্রোফাইল ব্যবহারের জন্য এনভায়রনমেন্টে VITE_SUPABASE_URL এবং VITE_SUPABASE_ANON_KEY সেট করুন।';
  }

  if (supabaseConfigIssue === 'forbidden_service_role_key') {
    return 'For security, service_role keys are blocked in the browser. Use only the public VITE_SUPABASE_ANON_KEY.';
  }
  if (supabaseConfigIssue === 'invalid_url') {
    return 'VITE_SUPABASE_URL is invalid. Provide a valid https:// Supabase project URL.';
  }
  return 'Supabase is not configured yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment to enable sign-in and profiles.';
}

export function requireSupabaseClient(language: Language): SupabaseClient<Database> {
  if (!supabase) {
    throw new Error(getSupabaseConfigMessage(language) ?? 'Supabase client is unavailable.');
  }
  return supabase;
}
