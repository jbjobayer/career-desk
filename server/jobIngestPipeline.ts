import type { SupabaseClient } from '@supabase/supabase-js';
import {
  extractAndVerifyCircularsWithAi,
  resolveVerificationDecision,
} from './jobAiExtractor';
import {
  extractOrganizationLogoUrl,
  extractPdfPagesOnServer,
  findCircularAttachmentsInHtml,
  htmlToReadableText,
} from './jobCollectorAdapters';
import type { CircularCategory, JobSector } from './jobCollectorTypes';
import {
  buildDedupFingerprint,
  detectDuplicateOrRevision,
  normalizeCompareText,
  sha256,
} from './jobDuplicateDetector';
import {
  assertSafePublicHttpUrl,
  checkRobotsTxtPermission,
  detectProtectionOrLoginWall,
  politeFetch,
} from './jobSourceCompliance';

export interface IngestPipelineInput {
  circularUrl?: string;
  uploadedFileBase64?: string;
  uploadedFileMimeType?: string;
  uploadedFileName?: string;
  sourceId?: string | null;
  sourceName: string;
  isOfficialSource: boolean;
  categoryHint?: CircularCategory;
  sectorHint?: JobSector;
  titleHint?: string;
  publishedHint?: string;
  organizationLogoUrl?: string;
  respectRobotsTxt?: boolean;
  adminUserId?: string;
}

export interface IngestPipelineResult {
  outcome: 'created' | 'duplicate' | 'revised' | 'skipped';
  circularId?: string;
  circularIds?: string[];
  createdCount?: number;
  duplicateCount?: number;
  revisedCount?: number;
  status?: string;
  confidenceScore?: number;
  message: string;
}

function detectVerifiedMagicBytes(buf: Buffer): {
  mime: 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp';
  ext: 'pdf' | 'png' | 'jpg' | 'webp';
  fileType: 'pdf' | 'image';
} | null {
  if (buf.byteLength < 4) return null;

  let offset = 0;
  if (buf.byteLength >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    offset = 3;
  }
  while (
    offset < Math.min(buf.byteLength, 16) &&
    (buf[offset] === 0x20 || buf[offset] === 0x09 || buf[offset] === 0x0a || buf[offset] === 0x0d)
  ) {
    offset += 1;
  }
  if (
    buf.byteLength >= offset + 5 &&
    buf[offset] === 0x25 &&
    buf[offset + 1] === 0x50 &&
    buf[offset + 2] === 0x44 &&
    buf[offset + 3] === 0x46 &&
    buf[offset + 4] === 0x2d
  ) {
    return { mime: 'application/pdf', ext: 'pdf', fileType: 'pdf' };
  }

  if (
    buf.byteLength >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png', fileType: 'image' };
  }

  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg', fileType: 'image' };
  }

  if (
    buf.byteLength >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp', fileType: 'image' };
  }

  return null;
}

async function archiveFileToStorage(
  supabase: SupabaseClient,
  buffer: Buffer,
  hashPrefix: string,
): Promise<{ storagePath: string; publicUrl: string }> {
  const verified = detectVerifiedMagicBytes(buffer);
  if (!verified) {
    return { storagePath: '', publicUrl: '' };
  }

  const objectPath = `official/${Date.now()}-${hashPrefix.slice(0, 12)}.${verified.ext}`;
  const { error } = await supabase.storage
    .from('job-circulars')
    .upload(objectPath, buffer, { contentType: verified.mime, upsert: false });

  if (error) {
    return { storagePath: '', publicUrl: '' };
  }

  const { data } = supabase.storage.from('job-circulars').getPublicUrl(objectPath);
  return {
    storagePath: objectPath,
    publicUrl: data?.publicUrl ?? '',
  };
}

export async function extractCircularWithAiPayloadFromInput(
  supabase: SupabaseClient,
  input: IngestPipelineInput,
): Promise<IngestPipelineResult> {
  let effectiveUrl = (input.circularUrl ?? '').trim();
  let webpageExcerpt = '';
  let orgLogoUrl = input.organizationLogoUrl ?? '';
  let fileBuffer: Buffer | null = null;
  let fileMimeType = '';
  let fileUrl = '';
  let fileType: 'pdf' | 'image' | 'html' = 'html';
  let extractionMethod: 'html_ai' | 'pdf_text_ai' | 'pdf_ocr_ai' | 'image_ocr_ai' = 'html_ai';
  let pagesProcessed = 1;
  let pdfPageTexts: Array<{ pageNumber: number; text: string }> = [];
  let pdfChunksBase64: Array<{ pageRange: string; base64: string }> = [];
  let imageBase64 = '';
  let contentHash = '';

  if (input.uploadedFileBase64) {
    const cleanB64 = input.uploadedFileBase64.replace(/^data:[^;]+;base64,/, '');
    fileBuffer = Buffer.from(cleanB64, 'base64');
    if (fileBuffer.byteLength === 0 || fileBuffer.byteLength > 15 * 1024 * 1024) {
      throw new Error('আপলোডকৃত ফাইলটি খালি বা ১৫ মেগাবাইটের বেশি।');
    }
    const verified = detectVerifiedMagicBytes(fileBuffer);
    if (!verified) {
      throw new Error('ফাইলের প্রকৃত সিগনেচার (Magic Bytes) PDF, PNG, JPEG বা WEBP হিসেবে যাচাই করা যায়নি।');
    }
    fileMimeType = verified.mime;
    fileType = verified.fileType;

    contentHash = sha256(fileBuffer.toString('base64').slice(0, 12000));
    if (!effectiveUrl) {
      effectiveUrl = `uploaded://${input.uploadedFileName || 'circular'}-${contentHash.slice(0, 10)}`;
    }
  } else if (effectiveUrl) {
    await assertSafePublicHttpUrl(effectiveUrl);
    const robots = await checkRobotsTxtPermission(effectiveUrl, input.respectRobotsTxt !== false);
    if (!robots.allowed) {
      throw new Error(robots.reason);
    }

    const res = await politeFetch(effectiveUrl, { timeoutMs: 16000, retries: 1 });
    effectiveUrl = res.finalUrl;

    const isPdf = res.contentType.includes('pdf') || /\.pdf(\?|$)/i.test(effectiveUrl);
    const isImage =
      res.contentType.startsWith('image/') || /\.(png|jpe?g|webp)(\?|$)/i.test(effectiveUrl);

    if (!isPdf && !isImage) {
      const html = res.buffer.toString('utf8');
      const protection = detectProtectionOrLoginWall(
        res.status,
        effectiveUrl,
        html.toLowerCase(),
      );
      if (protection.blocked) {
        throw new Error(protection.reason);
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ত্রুটি পাওয়া গেছে।`);
      }

      webpageExcerpt = htmlToReadableText(html);
      if (!orgLogoUrl) {
        orgLogoUrl = extractOrganizationLogoUrl(html, effectiveUrl);
      }
      contentHash = sha256(webpageExcerpt);

      // Check if webpage embeds or links to a primary PDF/image circular for cross-verification
      const attachments = findCircularAttachmentsInHtml(html, effectiveUrl);
      for (const att of attachments.slice(0, 2)) {
        try {
          await assertSafePublicHttpUrl(att.url);
          const attRobots = await checkRobotsTxtPermission(att.url, true);
          if (!attRobots.allowed) continue;
          const attRes = await politeFetch(att.url, { timeoutMs: 14000, retries: 0 });
          if (!attRes.ok) continue;
          const verifiedAtt = detectVerifiedMagicBytes(attRes.buffer);
          if (!verifiedAtt) continue;
          if (att.fileType === verifiedAtt.fileType && attRes.buffer.byteLength > 200) {
            fileBuffer = attRes.buffer;
            fileMimeType = verifiedAtt.mime;
            fileType = verifiedAtt.fileType;
            fileUrl = att.url;
            break;
          }
        } catch {
          // Non-fatal: continue with HTML extraction
        }
      }
    } else {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ফাইল ডাউনলোডে ত্রুটি।`);
      }
      const verifiedDirect = detectVerifiedMagicBytes(res.buffer);
      if (!verifiedDirect) {
        throw new Error('ফাইলের প্রকৃত সিগনেচার (Magic Bytes) PDF, PNG, JPEG বা WEBP হিসেবে যাচাই করা যায়নি।');
      }
      fileBuffer = res.buffer;
      fileType = verifiedDirect.fileType;
      fileMimeType = verifiedDirect.mime;
      fileUrl = effectiveUrl;
      contentHash = sha256(fileBuffer.toString('base64').slice(0, 12000));
    }
  } else {
    throw new Error('সার্কুলার URL বা ফাইল আবশ্যক।');
  }

  // Process PDF or Image binary if present
  let storagePath = '';
  if (fileBuffer && fileType === 'pdf') {
    const pdfData = await extractPdfPagesOnServer(fileBuffer);
    pagesProcessed = pdfData.pageCount;
    pdfPageTexts = pdfData.pageTexts;
    pdfChunksBase64 = pdfData.pdfChunksBase64;
    extractionMethod = pdfData.isLikelyScanned ? 'pdf_ocr_ai' : 'pdf_text_ai';

    const archived = await archiveFileToStorage(supabase, fileBuffer, contentHash);
    storagePath = archived.storagePath;
    if (!fileUrl && archived.publicUrl) {
      fileUrl = archived.publicUrl;
    }
  } else if (fileBuffer && fileType === 'image') {
    imageBase64 = fileBuffer.toString('base64');
    extractionMethod = 'image_ocr_ai';
    const archived = await archiveFileToStorage(supabase, fileBuffer, contentHash);
    storagePath = archived.storagePath;
    if (!fileUrl && archived.publicUrl) {
      fileUrl = archived.publicUrl;
    }
  }

  // AI Extraction & Cross-Verification (supports multi-notice pages like DU/universities)
  const extractedList = await extractAndVerifyCircularsWithAi({
    sourceUrl: effectiveUrl.startsWith('http') ? effectiveUrl : fileUrl || 'https://careerdesk.app',
    sourceName: input.sourceName,
    titleHint: input.titleHint,
    publishedHint: input.publishedHint,
    categoryHint: input.categoryHint,
    sectorHint: input.sectorHint,
    webpageExcerpt,
    pdfPageTexts,
    pdfChunksBase64,
    imageBase64,
    imageMimeType: fileMimeType,
  });

  const validList = extractedList.filter((item) => item.is_valid_job_circular);
  if (validList.length === 0) {
    const first = extractedList[0];
    await supabase.from('job_circular_extraction_logs').insert({
      source_id: input.sourceId ?? null,
      source_url: effectiveUrl,
      extraction_method: extractionMethod,
      ai_model: 'gemini-helium',
      pages_processed: pagesProcessed,
      confidence_score: first?.confidence_score ?? 0,
      verification_status: 'rejected',
      raw_excerpt: webpageExcerpt.slice(0, 600),
      verification_checks: first?.verification_notes ?? {},
      error_message: 'বৈধ চাকরির বিজ্ঞপ্তি হিসেবে শনাক্ত হয়নি।',
    });
    return {
      outcome: 'skipped',
      status: 'rejected',
      confidenceScore: first?.confidence_score ?? 0,
      message: 'লিংক/ফাইলটি বৈধ চাকরির সার্কুলার হিসেবে শনাক্ত হয়নি।',
    };
  }

  const canonicalUrl = effectiveUrl.startsWith('http') ? effectiveUrl : fileUrl || effectiveUrl;
  const isSplitMultiNotice = validList.length > 1;
  const baseCanonicalHash = sha256(canonicalUrl);

  const { data: existingBaseRows } = await supabase
    .from('job_circulars')
    .select('id')
    .eq('canonical_url_hash', baseCanonicalHash)
    .is('duplicate_of_id', null)
    .limit(1);
  let baseCanonicalHashInUse = Boolean(existingBaseRows && existingBaseRows.length > 0);

  const circularIds: string[] = [];
  let createdCount = 0;
  let duplicateCount = 0;
  let revisedCount = 0;
  let lastStatus = 'needs_review';
  let lastConfidence = validList[0].confidence_score;
  let lastResultMessage = '';

  for (let noticeIdx = 0; noticeIdx < validList.length; noticeIdx += 1) {
    const extracted = validList[noticeIdx];
    const dupCheck = await detectDuplicateOrRevision(
      supabase,
      extracted,
      canonicalUrl,
      contentHash,
      { isSplitMultiNotice },
    );

    if (dupCheck.kind === 'exact_duplicate' && dupCheck.existingCircular) {
      const existingId = String(dupCheck.existingCircular.id);
      await supabase.from('job_circular_sources').upsert(
        {
          circular_id: existingId,
          source_id: input.sourceId ?? null,
          source_name: input.sourceName,
          reference_url: canonicalUrl,
          file_url: fileUrl,
          content_hash: contentHash,
          is_primary: false,
        },
        { onConflict: 'circular_id,reference_url' },
      );

      duplicateCount += 1;
      circularIds.push(existingId);
      lastStatus = String(dupCheck.existingCircular.verification_status ?? 'published');
      lastConfidence = extracted.confidence_score;
      lastResultMessage =
        'ডুপ্লিকেট বিজ্ঞপ্তি শনাক্ত হয়েছে; মূল রেকর্ডের Source Reference হিসেবে যুক্ত করা হয়েছে।';
      continue;
    }

    const { status, officialDomainVerified } = resolveVerificationDecision(
      extracted,
      input.isOfficialSource,
      canonicalUrl,
    );

    if (dupCheck.kind === 'revision' && dupCheck.existingCircular) {
      const existing = dupCheck.existingCircular;
      const existingId = String(existing.id);

      const nextDeadline = (extracted.application_deadline ?? existing.application_deadline) as string | null;
      const nextDeadlineText =
        extracted.application_deadline_text !== 'উল্লেখ নেই'
          ? extracted.application_deadline_text
          : existing.application_deadline_text;
      const nextVacancy =
        extracted.vacancy_count !== 'উল্লেখ নেই'
          ? extracted.vacancy_count
          : existing.vacancy_count;
      const nextExam = extracted.exam_date ?? existing.exam_date;
      const todayDhaka = new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);
      const nextDeadlineExpired = Boolean(nextDeadline && nextDeadline < todayDhaka);

      const reactivatedStatus = nextDeadlineExpired
        ? 'expired'
        : status === 'published'
          ? 'published'
          : 'needs_review';

      await supabase.from('job_circular_update_history').insert({
        circular_id: existingId,
        change_type: dupCheck.changeType ?? 'revised_circular',
        change_summary: dupCheck.changeSummary ?? 'সংশোধিত বিজ্ঞপ্তি পাওয়া গেছে।',
        previous_snapshot: {
          application_deadline: existing.application_deadline,
          application_deadline_text: existing.application_deadline_text,
          exam_date: existing.exam_date,
          vacancy_count: existing.vacancy_count,
          verification_status: existing.verification_status,
        },
        new_snapshot: {
          application_deadline: nextDeadline,
          application_deadline_text: nextDeadlineText,
          exam_date: nextExam,
          vacancy_count: nextVacancy,
          verification_status: reactivatedStatus,
        },
        source_url: canonicalUrl,
      });

      await supabase
        .from('job_circulars')
        .update({
          application_deadline: nextDeadline,
          application_deadline_text: nextDeadlineText,
          exam_date: nextExam,
          exam_date_text: extracted.exam_date_text || existing.exam_date_text,
          vacancy_count: nextVacancy,
          circular_file_url: fileUrl || existing.circular_file_url,
          circular_file_storage_path: storagePath || existing.circular_file_storage_path,
          is_revised: true,
          content_hash: contentHash || existing.content_hash,
          verification_status: reactivatedStatus,
          confidence_score: extracted.confidence_score,
          verification_notes: extracted.verification_notes,
          expiry_checked_at: new Date().toISOString(),
          ...(reactivatedStatus === 'published' && !existing.published_at
            ? { published_at: new Date().toISOString() }
            : {}),
        })
        .eq('id', existingId);

      if (reactivatedStatus === 'published') {
        await supabase.from('job_notifications').insert({
          circular_id: existingId,
          notification_type: dupCheck.changeType === 'exam_date_updated' ? 'exam_date' : 'revised_circular',
          title: `${extracted.organization_name} — ${extracted.post_title}`,
          message: dupCheck.changeSummary ?? 'সংশোধিত সার্কুলার প্রকাশিত হয়েছে।',
          target_url: canonicalUrl,
        });
      }

      revisedCount += 1;
      circularIds.push(existingId);
      lastStatus = String(reactivatedStatus);
      lastConfidence = extracted.confidence_score;
      lastResultMessage =
        dupCheck.changeSummary ?? 'সংশোধিত বিজ্ঞপ্তি Update History সহ হালনাগাদ হয়েছে।';
      continue;
    }

    // Insert Brand-New Circular (each DU / multi-notice post gets a unique canonicalUrlHash if needed)
    const canonicalUrlHash =
      isSplitMultiNotice || baseCanonicalHashInUse
        ? sha256(
            `${canonicalUrl}#notice:${normalizeCompareText(extracted.organization_name)}|${normalizeCompareText(extracted.post_title)}|${normalizeCompareText(extracted.circular_number)}|${extracted.application_deadline ?? noticeIdx}`,
          )
        : baseCanonicalHash;
    baseCanonicalHashInUse = true;
    const fingerprint = buildDedupFingerprint(extracted);

    const { data: inserted, error: insertErr } = await supabase
      .from('job_circulars')
      .insert({
        primary_source_id: input.sourceId ?? null,
        source_type: 'automatic',
        sector: extracted.sector,
        category: extracted.category,
        organization_name: extracted.organization_name,
        post_title: extracted.post_title,
        vacancy_count: extracted.vacancy_count,
        job_type: extracted.job_type,
        educational_qualification: extracted.educational_qualification,
        experience_requirement: extracted.experience_requirement,
        age_limit: extracted.age_limit,
        gender_requirement: extracted.gender_requirement,
        salary_grade: extracted.salary_grade,
        application_start_date: extracted.application_start_date,
        application_start_text: extracted.application_start_text,
        application_deadline: extracted.application_deadline,
        application_deadline_text: extracted.application_deadline_text,
        application_fee: extracted.application_fee,
        application_process: extracted.application_process,
        organization_address: extracted.organization_address,
        circular_file_url: fileUrl,
        circular_file_storage_path: storagePath,
        circular_file_type: fileType,
        official_circular_url: canonicalUrl.startsWith('http') ? canonicalUrl : fileUrl,
        official_application_url: extracted.official_application_url,
        published_date: extracted.published_date,
        published_date_text: extracted.published_date_text,
        circular_number: extracted.circular_number,
        organization_logo_url: orgLogoUrl,
        division: extracted.division,
        district: extracted.district,
        education_level: extracted.education_level,
        salary_min: extracted.salary_min,
        salary_max: extracted.salary_max,
        exam_date: extracted.exam_date,
        exam_date_text: extracted.exam_date_text,
        summary: extracted.summary,
        dedup_fingerprint: fingerprint,
        canonical_url_hash: canonicalUrlHash,
        content_hash: contentHash,
        confidence_score: extracted.confidence_score,
        verification_status: status,
        verification_notes: extracted.verification_notes,
        is_official_verified: officialDomainVerified,
        published_at: status === 'published' ? new Date().toISOString() : null,
        created_by: input.adminUserId ?? null,
      })
      .select('id, verification_status')
      .single();

    if (insertErr || !inserted) {
      throw new Error(insertErr?.message || 'ডাটাবেসে সার্কুলার সংরক্ষণ ব্যর্থ হয়েছে।');
    }

    const newId = String(inserted.id);

    await supabase.from('job_circular_sources').upsert(
      {
        circular_id: newId,
        source_id: input.sourceId ?? null,
        source_name: input.sourceName,
        reference_url: canonicalUrl,
        file_url: fileUrl,
        content_hash: contentHash,
        is_primary: true,
      },
      { onConflict: 'circular_id,reference_url' },
    );

    await supabase.from('job_circular_extraction_logs').insert({
      circular_id: newId,
      source_id: input.sourceId ?? null,
      source_url: canonicalUrl,
      extraction_method: extractionMethod,
      ai_model: 'gemini-helium',
      pages_processed: pagesProcessed,
      confidence_score: extracted.confidence_score,
      verification_status: status,
      raw_excerpt: (webpageExcerpt || pdfPageTexts[0]?.text || '').slice(0, 600),
      verification_checks: extracted.verification_notes,
    });

    if (status === 'published') {
      const notifType =
        extracted.category === 'bank'
          ? 'new_bank'
          : extracted.sector === 'private'
            ? 'new_private'
            : 'new_government';

      await supabase.from('job_notifications').insert({
        circular_id: newId,
        notification_type: notifType,
        title: `${extracted.organization_name} — ${extracted.post_title}`,
        message: `পদসংখ্যা: ${extracted.vacancy_count} · শেষ তারিখ: ${extracted.application_deadline_text}`,
        target_url: canonicalUrl.startsWith('http') ? canonicalUrl : fileUrl,
      });
    }

    createdCount += 1;
    circularIds.push(newId);
    lastStatus = status;
    lastConfidence = extracted.confidence_score;
    lastResultMessage =
      status === 'published'
        ? 'যাচাইকৃত অফিশিয়াল সার্কুলার স্বয়ংক্রিয়ভাবে Job Center-এ প্রকাশিত হয়েছে।'
        : status === 'expired'
          ? 'সার্কুলারটির মেয়াদ শেষ হওয়ায় Expired তালিকায় সংরক্ষিত হয়েছে।'
          : 'সার্কুলারটি সংগৃহীত হয়েছে এবং Admin Review Queue-তে রাখা হয়েছে।';
  }

  const primaryOutcome: IngestPipelineResult['outcome'] =
    createdCount > 0 ? 'created' : revisedCount > 0 ? 'revised' : duplicateCount > 0 ? 'duplicate' : 'skipped';

  return {
    outcome: primaryOutcome,
    circularId: circularIds[0],
    circularIds,
    createdCount,
    duplicateCount,
    revisedCount,
    status: lastStatus,
    confidenceScore: lastConfidence,
    message:
      createdCount > 1
        ? `একই লিংক থেকে ${createdCount}টি পৃথক বিজ্ঞপ্তি আলাদা রেকর্ড হিসেবে সংরক্ষিত হয়েছে।`
        : lastResultMessage,
  };
}
