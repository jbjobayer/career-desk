// Supabase Edge Function: job-circular-processor
// Extracts structured 18-field circular data from HTML, PDF, or Image via Gemini AI,
// verifies consistency, archives official PDF/Image to Supabase Storage, checks duplicates,
// and writes to job_circulars / job_circular_sources / job_circular_update_history / job_notifications.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i += 1) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

const GEMINI_MODEL = 'gemini-helium';

const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    is_valid_job_circular: { type: 'boolean' },
    organization_name: { type: 'string' },
    post_title: { type: 'string' },
    vacancy_count: { type: 'string' },
    job_type: { type: 'string' },
    educational_qualification: { type: 'string' },
    experience_requirement: { type: 'string' },
    age_limit: { type: 'string' },
    gender_requirement: { type: 'string' },
    salary_grade: { type: 'string' },
    application_start_date: { type: 'string' },
    application_start_text: { type: 'string' },
    application_deadline: { type: 'string' },
    application_deadline_text: { type: 'string' },
    application_fee: { type: 'string' },
    application_process: { type: 'string' },
    organization_address: { type: 'string' },
    official_application_url: { type: 'string' },
    published_date: { type: 'string' },
    published_date_text: { type: 'string' },
    circular_number: { type: 'string' },
    category: {
      type: 'string',
      enum: ['government', 'bank', 'private', 'teacher', 'university', 'ngo', 'defense', 'other'],
    },
    sector: { type: 'string', enum: ['government', 'private'] },
    division: { type: 'string' },
    district: { type: 'string' },
    education_level: { type: 'string' },
    salary_min: { type: 'integer' },
    salary_max: { type: 'integer' },
    exam_date: { type: 'string' },
    exam_date_text: { type: 'string' },
    is_revision: { type: 'boolean' },
    summary: { type: 'string' },
    confidence_score: { type: 'integer' },
    verification_notes: {
      type: 'object',
      properties: {
        organization_verified: { type: 'boolean' },
        post_vacancy_consistent: { type: 'boolean' },
        deadline_valid: { type: 'boolean' },
        issues: { type: 'array', items: { type: 'string' } },
      },
      required: ['organization_verified', 'post_vacancy_consistent', 'deadline_valid', 'issues'],
    },
  },
  required: [
    'is_valid_job_circular',
    'organization_name',
    'post_title',
    'vacancy_count',
    'job_type',
    'educational_qualification',
    'experience_requirement',
    'age_limit',
    'gender_requirement',
    'salary_grade',
    'application_start_text',
    'application_deadline_text',
    'application_fee',
    'application_process',
    'organization_address',
    'published_date_text',
    'category',
    'sector',
    'confidence_score',
    'verification_notes',
  ],
};

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '::1' ||
      h === '0.0.0.0' ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      h.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function normalizeIsoDate(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return null;
}

function nonEmptyOrMissing(val: unknown): string {
  if (typeof val !== 'string') return 'উল্লেখ নেই';
  const s = val.trim();
  return s ? s : 'উল্লেখ নেই';
}

function normalizeFingerPart(val: string): string {
  return val
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY') ?? '';

    if (!supabaseUrl || !serviceRoleKey || !geminiApiKey) {
      return new Response(
        JSON.stringify({ error: 'Missing required server secrets (SUPABASE_URL / SERVICE_ROLE / GEMINI_API_KEY).' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    if (!bearer || !constantTimeEqual(bearer, serviceRoleKey)) {
      const { data: userRes, error: authErr } = await supabase.auth.getUser(bearer);
      if (authErr || !userRes?.user) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { data: adminRow } = await supabase
        .from('job_admins')
        .select('user_id')
        .eq('user_id', userRes.user.id)
        .maybeSingle();
      if (!adminRow) {
        return new Response(JSON.stringify({ error: 'Admin role required' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    const body = await req.json() as {
      circularUrl?: string;
      sourceId?: string | null;
      sourceName?: string;
      isOfficialSource?: boolean;
      categoryHint?: string;
      sectorHint?: string;
      titleHint?: string;
      htmlExcerpt?: string;
    };

    const circularUrl = (body.circularUrl ?? '').trim();
    if (!circularUrl || !isSafeHttpUrl(circularUrl)) {
      return new Response(JSON.stringify({ error: 'Invalid or unsafe circularUrl' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const res = await fetch(circularUrl, {
      headers: { 'User-Agent': 'CareerDeskBot/1.0 (+https://careerdesk.app; public-circular-indexer)' },
      redirect: 'follow',
    });

    if (!res.ok) {
      return new Response(JSON.stringify({ error: `HTTP ${res.status} fetching circular` }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    const isPdf = contentType.includes('pdf') || /\.pdf(\?|$)/i.test(circularUrl);
    const isImage =
      contentType.startsWith('image/') || /\.(png|jpe?g|webp)(\?|$)/i.test(circularUrl);

    const inputBlocks: Array<Record<string, unknown>> = [];
    let extractionMethod: 'html_ai' | 'pdf_ocr_ai' | 'image_ocr_ai' = 'html_ai';
    let fileType: 'pdf' | 'image' | 'html' = 'html';
    let storagePath = '';
    let contentHash = '';

    const systemPrompt = [
      'You are a strict Bangladeshi Job Circular Extractor & Verifier.',
      'Extract ONLY information explicitly stated in the provided HTML, PDF, or Image.',
      'NEVER fabricate or guess missing values. Use "উল্লেখ নেই" for missing text fields and "" for missing YYYY-MM-DD dates.',
      'Support both Bengali (বাংলা) and English job circulars.',
      'Verify organization name, post title, vacancy count, and deadline validity.',
    ].join('\n');

    if (isPdf || isImage) {
      const buf = await res.arrayBuffer();
      if (buf.byteLength > 12_000_000) {
        return new Response(JSON.stringify({ error: 'Circular file exceeds 12MB limit' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const b64 = arrayBufferToBase64(buf);
      contentHash = await sha256Hex(b64.slice(0, 8000));
      const mime = isPdf
        ? 'application/pdf'
        : contentType.startsWith('image/')
          ? contentType.split(';')[0]
          : 'image/jpeg';
      fileType = isPdf ? 'pdf' : 'image';
      extractionMethod = isPdf ? 'pdf_ocr_ai' : 'image_ocr_ai';

      const ext = isPdf ? 'pdf' : mime.split('/')[1] || 'jpg';
      const objectPath = `official/${Date.now()}-${contentHash.slice(0, 10)}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('job-circulars')
        .upload(objectPath, new Uint8Array(buf), { contentType: mime, upsert: false });
      if (!uploadErr) storagePath = objectPath;

      inputBlocks.push({
        type: isPdf ? 'document' : 'image',
        mime_type: mime,
        data: b64,
      });
      inputBlocks.push({
        type: 'text',
        text: `Source URL: ${circularUrl}\nTitle hint: ${body.titleHint ?? ''}\nExtract all 18 structured job circular fields accurately.`,
      });
    } else {
      const html = await res.text();
      const lower = html.toLowerCase();
      if (
        lower.includes('g-recaptcha') ||
        lower.includes('cf-turnstile') ||
        lower.includes('attention required! | cloudflare')
      ) {
        return new Response(
          JSON.stringify({ error: 'Protected by CAPTCHA or anti-bot challenge; skipped.' }),
          { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
      const plainText = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 28000);
      contentHash = await sha256Hex(plainText);
      inputBlocks.push({
        type: 'text',
        text: `Source URL: ${circularUrl}\nTitle hint: ${body.titleHint ?? ''}\n\nPAGE CONTENT:\n${plainText}`,
      });
    }

    const aiRes = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': geminiApiKey,
        'User-Agent': 'aistudio-build',
      },
      body: JSON.stringify({
        model: GEMINI_MODEL,
        store: false,
        system_instruction: systemPrompt,
        input: inputBlocks,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: EXTRACTION_SCHEMA,
        },
      }),
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text();
      return new Response(JSON.stringify({ error: `Gemini error: ${errText.slice(0, 200)}` }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const aiJson = await aiRes.json() as { output_text?: string };
    const extracted = JSON.parse(aiJson.output_text || '{}');

    if (!extracted.is_valid_job_circular) {
      return new Response(JSON.stringify({ skipped: true, reason: 'Not a valid job circular' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const org = nonEmptyOrMissing(extracted.organization_name);
    const post = nonEmptyOrMissing(extracted.post_title);
    const deadlineIso = normalizeIsoDate(extracted.application_deadline);
    const publishedIso = normalizeIsoDate(extracted.published_date);
    const canonicalHash = await sha256Hex(circularUrl);
    const fingerprint = await sha256Hex(
      `${normalizeFingerPart(org)}|${normalizeFingerPart(post)}|${normalizeFingerPart(extracted.circular_number ?? '')}|${deadlineIso ?? ''}`,
    );

    const { data: existingByUrl } = await supabase
      .from('job_circulars')
      .select('id, content_hash, application_deadline, verification_status')
      .or(`canonical_url_hash.eq.${canonicalHash},dedup_fingerprint.eq.${fingerprint}`)
      .limit(1)
      .maybeSingle();

    if (existingByUrl) {
      await supabase.from('job_circular_sources').upsert(
        {
          circular_id: existingByUrl.id,
          source_id: body.sourceId ?? null,
          source_name: body.sourceName ?? 'Official Source',
          reference_url: circularUrl,
          file_url: fileType !== 'html' ? circularUrl : '',
          content_hash: contentHash,
          is_primary: false,
        },
        { onConflict: 'circular_id,reference_url' },
      );

      return new Response(
        JSON.stringify({ duplicate: true, circularId: existingByUrl.id }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const todayDhaka = new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);
    const isExpired = Boolean(deadlineIso && deadlineIso < todayDhaka);
    const conf = Math.max(0, Math.min(100, Number(extracted.confidence_score) || 0));
    const isOfficial = Boolean(body.isOfficialSource);

    let status: 'published' | 'needs_review' | 'expired' = 'needs_review';
    if (isExpired) {
      status = 'expired';
    } else if (isOfficial && conf >= 85 && org !== 'উল্লেখ নেই' && post !== 'উল্লেখ নেই') {
      status = 'published';
    }

    const { data: inserted, error: insertErr } = await supabase
      .from('job_circulars')
      .insert({
        primary_source_id: body.sourceId ?? null,
        source_type: 'automatic',
        sector: extracted.sector === 'private' ? 'private' : 'government',
        category: extracted.category || body.categoryHint || 'other',
        organization_name: org,
        post_title: post,
        vacancy_count: nonEmptyOrMissing(extracted.vacancy_count),
        job_type: nonEmptyOrMissing(extracted.job_type),
        educational_qualification: nonEmptyOrMissing(extracted.educational_qualification),
        experience_requirement: nonEmptyOrMissing(extracted.experience_requirement),
        age_limit: nonEmptyOrMissing(extracted.age_limit),
        gender_requirement: nonEmptyOrMissing(extracted.gender_requirement),
        salary_grade: nonEmptyOrMissing(extracted.salary_grade),
        application_start_date: normalizeIsoDate(extracted.application_start_date),
        application_start_text: nonEmptyOrMissing(extracted.application_start_text),
        application_deadline: deadlineIso,
        application_deadline_text: nonEmptyOrMissing(extracted.application_deadline_text),
        application_fee: nonEmptyOrMissing(extracted.application_fee),
        application_process: nonEmptyOrMissing(extracted.application_process),
        organization_address: nonEmptyOrMissing(extracted.organization_address),
        circular_file_url: fileType !== 'html' ? circularUrl : '',
        circular_file_storage_path: storagePath,
        circular_file_type: fileType,
        official_circular_url: circularUrl,
        official_application_url: isSafeHttpUrl(extracted.official_application_url ?? '')
          ? extracted.official_application_url
          : circularUrl,
        published_date: publishedIso,
        published_date_text: nonEmptyOrMissing(extracted.published_date_text),
        circular_number: String(extracted.circular_number ?? ''),
        division: String(extracted.division ?? ''),
        district: String(extracted.district ?? ''),
        education_level: String(extracted.education_level ?? ''),
        salary_min: Number.isInteger(extracted.salary_min) ? extracted.salary_min : null,
        salary_max: Number.isInteger(extracted.salary_max) ? extracted.salary_max : null,
        exam_date: normalizeIsoDate(extracted.exam_date),
        exam_date_text: String(extracted.exam_date_text ?? ''),
        summary: String(extracted.summary ?? ''),
        dedup_fingerprint: fingerprint,
        canonical_url_hash: canonicalHash,
        content_hash: contentHash,
        confidence_score: conf,
        verification_status: status,
        verification_notes: extracted.verification_notes ?? {},
        is_official_verified: isOfficial,
        published_at: status === 'published' ? new Date().toISOString() : null,
      })
      .select('id, verification_status')
      .single();

    if (insertErr) {
      return new Response(JSON.stringify({ error: insertErr.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    await supabase.from('job_circular_sources').insert({
      circular_id: inserted.id,
      source_id: body.sourceId ?? null,
      source_name: body.sourceName ?? 'Official Source',
      reference_url: circularUrl,
      file_url: fileType !== 'html' ? circularUrl : '',
      content_hash: contentHash,
      is_primary: true,
    });

    await supabase.from('job_circular_extraction_logs').insert({
      circular_id: inserted.id,
      source_id: body.sourceId ?? null,
      source_url: circularUrl,
      extraction_method: extractionMethod,
      ai_model: GEMINI_MODEL,
      confidence_score: conf,
      verification_status: status,
      verification_checks: extracted.verification_notes ?? {},
    });

    if (status === 'published') {
      const notifType =
        extracted.category === 'bank'
          ? 'new_bank'
          : extracted.sector === 'private'
            ? 'new_private'
            : 'new_government';
      await supabase.from('job_notifications').insert({
        circular_id: inserted.id,
        notification_type: notifType,
        title: `${org} — ${post}`,
        message: `পদসংখ্যা: ${nonEmptyOrMissing(extracted.vacancy_count)} · শেষ তারিখ: ${nonEmptyOrMissing(extracted.application_deadline_text)}`,
        target_url: circularUrl,
      });
    }

    return new Response(JSON.stringify({ circularId: inserted.id, status }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected edge error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
