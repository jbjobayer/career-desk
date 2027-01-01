import { requireSupabaseClient } from '../lib/supabase';
import type { Language } from '../types/career';
import type { EducationEntry, Json, UserProfileInput, UserProfileRow } from '../types/supabase';

export interface ProfileResult<T> {
  data: T | null;
  error: string | null;
  missingTable?: boolean;
}

function normalizeEducation(value: unknown): EducationEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null)
    .map((entry, index) => ({
      id: typeof entry.id === 'string' && entry.id.trim() ? entry.id : `edu-${index + 1}`,
      degree: typeof entry.degree === 'string' ? entry.degree : '',
      institution: typeof entry.institution === 'string' ? entry.institution : '',
      period: typeof entry.period === 'string' ? entry.period : '',
      grade: typeof entry.grade === 'string' ? entry.grade : '',
    }));
}

function normalizeProfileRow(row: Record<string, unknown>): UserProfileRow {
  return {
    id: String(row.id ?? ''),
    full_name: typeof row.full_name === 'string' ? row.full_name : '',
    date_of_birth:
      typeof row.date_of_birth === 'string' && row.date_of_birth.trim()
        ? row.date_of_birth
        : null,
    phone: typeof row.phone === 'string' ? row.phone : '',
    email: typeof row.email === 'string' ? row.email : '',
    education: normalizeEducation(row.education),
    address: typeof row.address === 'string' ? row.address : '',
    career_targets: typeof row.career_targets === 'string' ? row.career_targets : '',
    created_at: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : new Date().toISOString(),
  };
}

function mapProfileError(
  error: unknown,
  language: Language,
): { message: string; missingTable: boolean } {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code ?? '')
      : '';
  const raw =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: string }).message ?? '')
      : error instanceof Error
      ? error.message
      : '';
  const lower = raw.toLowerCase();

  const missingTable =
    code === '42P01' ||
    code === 'PGRST205' ||
    (lower.includes('user_profiles') &&
      (lower.includes('does not exist') || lower.includes('not found') || lower.includes('schema cache')));

  if (language === 'bn') {
    if (missingTable) {
      return {
        message:
          'ডাটাবেসে user_profiles টেবিল এখনো তৈরি করা হয়নি। প্রদত্ত SQL মাইগ্রেশনটি Supabase SQL Editor-এ রান করুন।',
        missingTable: true,
      };
    }
    if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
      return {
        message: 'এই প্রোফাইল তথ্য অ্যাক্সেস বা পরিবর্তনের অনুমতি নেই। পুনরায় লগইন করে চেষ্টা করুন।',
        missingTable: false,
      };
    }
    if (lower.includes('date_of_birth') || code === '22007') {
      return {
        message: 'জন্মতারিখের ফরম্যাট সঠিক নয়।',
        missingTable: false,
      };
    }
    if (lower.includes('failed to fetch') || lower.includes('network')) {
      return {
        message: 'ডাটাবেসের সাথে সংযোগ করা যায়নি। ইন্টারনেট সংযোগ যাচাই করে আবার চেষ্টা করুন।',
        missingTable: false,
      };
    }
    return {
      message: 'প্রোফাইল তথ্য লোড বা সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      missingTable: false,
    };
  }

  if (missingTable) {
    return {
      message:
        'The user_profiles table does not exist yet. Run the provided SQL migration in the Supabase SQL Editor.',
      missingTable: true,
    };
  }
  if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
    return {
      message: 'Permission denied by database security policy. Please sign in again and retry.',
      missingTable: false,
    };
  }
  if (lower.includes('date_of_birth') || code === '22007') {
    return {
      message: 'Please enter a valid date of birth.',
      missingTable: false,
    };
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return {
      message: 'Could not connect to the database. Please check your connection and retry.',
      missingTable: false,
    };
  }
  return {
    message: 'Could not load or save your profile. Please try again.',
    missingTable: false,
  };
}

export async function fetchUserProfile(
  userId: string,
  language: Language,
): Promise<ProfileResult<UserProfileRow | null>> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client
      .from('user_profiles')
      .select(
        'id, full_name, date_of_birth, phone, email, education, address, career_targets, created_at, updated_at',
      )
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      const mapped = mapProfileError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    if (!data) {
      return { data: null, error: null };
    }

    return { data: normalizeProfileRow(data as unknown as Record<string, unknown>), error: null };
  } catch (err) {
    const mapped = mapProfileError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}

export async function saveUserProfile(
  userId: string,
  payload: UserProfileInput,
  language: Language,
): Promise<ProfileResult<UserProfileRow>> {
  try {
    const client = requireSupabaseClient(language);

    const sanitizedEducation: EducationEntry[] = payload.education
      .map((entry) => ({
        id: entry.id.trim() || `edu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        degree: entry.degree.trim(),
        institution: entry.institution.trim(),
        period: entry.period.trim(),
        grade: entry.grade.trim(),
      }))
      .filter((entry) => entry.degree || entry.institution || entry.period || entry.grade);

    const rowToSave = {
      id: userId,
      full_name: payload.full_name.trim(),
      date_of_birth: payload.date_of_birth && payload.date_of_birth.trim() ? payload.date_of_birth.trim() : null,
      phone: payload.phone.trim(),
      email: payload.email.trim(),
      education: sanitizedEducation as unknown as Json,
      address: payload.address.trim(),
      career_targets: payload.career_targets.trim(),
    };

    const { data, error } = await client
      .from('user_profiles')
      .upsert(rowToSave, { onConflict: 'id' })
      .select(
        'id, full_name, date_of_birth, phone, email, education, address, career_targets, created_at, updated_at',
      )
      .single();

    if (error) {
      const mapped = mapProfileError(error, language);
      return { data: null, error: mapped.message, missingTable: mapped.missingTable };
    }

    return { data: normalizeProfileRow(data as unknown as Record<string, unknown>), error: null };
  } catch (err) {
    const mapped = mapProfileError(err, language);
    return { data: null, error: mapped.message, missingTable: mapped.missingTable };
  }
}

export const PRIMARY_AVATAR_BUCKET = 'profile-avatars';
const FALLBACK_AVATAR_BUCKET = 'note-attachments';
const AVATAR_SIGNED_URL_TTL = 60 * 60 * 24 * 7; // 7 days
const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB

export interface AvatarUploadOutcome {
  bucket: string;
  storagePath: string;
  signedUrl: string;
}

function isBucketMissingError(err: unknown): boolean {
  const raw =
    typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message?: string }).message ?? '')
      : err instanceof Error
        ? err.message
        : '';
  const lower = raw.toLowerCase();
  return lower.includes('bucket not found') || lower.includes('does not exist') || lower.includes('not found');
}

function isValidOwnedAvatarPath(userId: string, storagePath: string): boolean {
  return (
    Boolean(storagePath) &&
    storagePath.startsWith(`${userId}/`) &&
    (storagePath.includes('avatar') || storagePath.includes('profile-avatar'))
  );
}

/**
 * Generates a fresh signed URL for a previously uploaded private profile avatar.
 */
export async function resolveProfileAvatarUrl(
  userId: string,
  bucket: string | undefined,
  storagePath: string | undefined,
): Promise<string | undefined> {
  if (!bucket || !storagePath || !isValidOwnedAvatarPath(userId, storagePath)) {
    return undefined;
  }
  try {
    const client = requireSupabaseClient('en');
    const { data, error } = await client.storage
      .from(bucket)
      .createSignedUrl(storagePath, AVATAR_SIGNED_URL_TTL);
    if (error || !data?.signedUrl) return undefined;
    return data.signedUrl;
  } catch {
    return undefined;
  }
}

/**
 * Uploads the cropped/resized profile avatar image to private Supabase Storage,
 * links it to the user's Supabase Auth metadata + user_profiles row (if columns exist),
 * and deletes the previous avatar file so unused files do not accumulate.
 */
export async function uploadProfileAvatar(
  userId: string,
  blob: Blob,
  previous: { bucket?: string; storagePath?: string } | null,
  language: Language,
): Promise<ProfileResult<AvatarUploadOutcome>> {
  try {
    if (blob.size <= 0 || blob.size > MAX_AVATAR_BYTES) {
      return {
        data: null,
        error:
          language === 'bn'
            ? 'ছবির ফাইল সাইজ ৫ মেগাবাইটের কম হতে হবে।'
            : 'Profile image must be smaller than 5 MB.',
      };
    }

    const mime = blob.type === 'image/png' || blob.type === 'image/webp' ? blob.type : 'image/jpeg';
    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const client = requireSupabaseClient(language);

    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const primaryPath = `${userId}/avatar-${uniqueSuffix}.${ext}`;
    const fallbackPath = `${userId}/profile-avatars/avatar-${uniqueSuffix}.${ext}`;

    let usedBucket = PRIMARY_AVATAR_BUCKET;
    let uploadedPath = primaryPath;

    const primaryUpload = await client.storage
      .from(PRIMARY_AVATAR_BUCKET)
      .upload(primaryPath, blob, { contentType: mime, upsert: false });

    if (primaryUpload.error) {
      if (!isBucketMissingError(primaryUpload.error)) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'প্রোফাইল ছবি আপলোড করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Could not upload profile photo. Please try again.',
        };
      }

      // Seamless fallback to already-provisioned private user storage bucket
      const fallbackUpload = await client.storage
        .from(FALLBACK_AVATAR_BUCKET)
        .upload(fallbackPath, blob, { contentType: mime, upsert: false });

      if (fallbackUpload.error) {
        return {
          data: null,
          error:
            language === 'bn'
              ? 'Supabase Storage-এ ছবি সংরক্ষণ করা যায়নি। স্টোরেজ সেটআপ যাচাই করুন।'
              : 'Could not save photo to Supabase Storage. Please check storage setup.',
        };
      }
      usedBucket = FALLBACK_AVATAR_BUCKET;
      uploadedPath = fallbackPath;
    }

    const { data: signedData, error: signedError } = await client.storage
      .from(usedBucket)
      .createSignedUrl(uploadedPath, AVATAR_SIGNED_URL_TTL);

    if (signedError || !signedData?.signedUrl) {
      await client.storage.from(usedBucket).remove([uploadedPath]).catch(() => {});
      return {
        data: null,
        error:
          language === 'bn'
            ? 'ছবির লিংক তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'Could not generate image link. Please try again.',
      };
    }

    const signedUrl = signedData.signedUrl;

    // Link avatar reference to Supabase Auth user metadata (triggers live auth state update across the app)
    const { error: authUpdateErr } = await client.auth.updateUser({
      data: {
        avatar_bucket: usedBucket,
        avatar_path: uploadedPath,
        avatar_url: signedUrl,
      },
    });

    if (authUpdateErr) {
      await client.storage.from(usedBucket).remove([uploadedPath]).catch(() => {});
      return {
        data: null,
        error:
          language === 'bn'
            ? 'প্রোফাইলের সঙ্গে নতুন ছবি যুক্ত করা যায়নি। আবার চেষ্টা করুন।'
            : 'Failed to link new photo to your profile. Please retry.',
      };
    }

    // Best-effort sync to public.user_profiles if avatar columns exist
    try {
      await client
        .from('user_profiles')
        .update({ avatar_bucket: usedBucket, avatar_path: uploadedPath })
        .eq('id', userId);
    } catch {
      // Non-fatal if migration columns are not applied yet
    }

    // Clean up previous avatar file and any stale older avatar files in user's owned folder
    const pathsToRemoveByBucket = new Map<string, Set<string>>();
    const queueRemoval = (bucketName: string, path: string) => {
      if (!bucketName || !path || !isValidOwnedAvatarPath(userId, path)) return;
      if (bucketName === usedBucket && path === uploadedPath) return;
      if (!pathsToRemoveByBucket.has(bucketName)) {
        pathsToRemoveByBucket.set(bucketName, new Set());
      }
      pathsToRemoveByBucket.get(bucketName)!.add(path);
    };

    if (previous?.bucket && previous?.storagePath) {
      queueRemoval(previous.bucket, previous.storagePath);
    }

    const folderToScan =
      usedBucket === PRIMARY_AVATAR_BUCKET ? userId : `${userId}/profile-avatars`;
    try {
      const { data: existingFiles } = await client.storage
        .from(usedBucket)
        .list(folderToScan, { limit: 25 });
      if (Array.isArray(existingFiles)) {
        for (const item of existingFiles) {
          if (item.name && item.name.startsWith('avatar-')) {
            queueRemoval(usedBucket, `${folderToScan}/${item.name}`);
          }
        }
      }
    } catch {
      // Non-fatal if bucket listing is unavailable
    }

    for (const [bucketName, pathSet] of pathsToRemoveByBucket.entries()) {
      const list = Array.from(pathSet);
      if (list.length > 0) {
        await client.storage.from(bucketName).remove(list).catch(() => {});
      }
    }

    return {
      data: {
        bucket: usedBucket,
        storagePath: uploadedPath,
        signedUrl,
      },
      error: null,
    };
  } catch {
    return {
      data: null,
      error:
        language === 'bn'
          ? 'প্রোফাইল ছবি পরিবর্তনের সময় সমস্যা হয়েছে। আবার চেষ্টা করুন।'
          : 'An error occurred while updating your profile photo. Please try again.',
    };
  }
}

