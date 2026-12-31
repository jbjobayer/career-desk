export interface AiProofreadIssue {
  original: string;
  suggestion: string;
  reason: string;
}

export interface AiProofreadResponse {
  correctedText: string;
  issues: AiProofreadIssue[];
  summary: string;
}

export interface AiOcrResponse {
  text: string;
  rows: string[][];
}

function buildAuthHeaders(accessToken?: string | null): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
}

export async function runAiProofread(params: {
  text: string;
  mode: 'bn-spell' | 'en-grammar';
  accessToken?: string | null;
}): Promise<{ data: AiProofreadResponse | null; error: string | null; missingApiKey?: boolean }> {
  try {
    const res = await fetch('/api/tools/proofread', {
      method: 'POST',
      headers: buildAuthHeaders(params.accessToken),
      body: JSON.stringify({
        text: params.text,
        mode: params.mode,
      }),
    });
    const json = (await res.json()) as {
      error?: string;
      code?: string;
      correctedText?: string;
      issues?: AiProofreadIssue[];
      summary?: string;
    };

    if (!res.ok) {
      return {
        data: null,
        error: json.error || `Request failed (${res.status})`,
        missingApiKey: json.code === 'MISSING_GEMINI_API_KEY',
      };
    }

    return {
      data: {
        correctedText: json.correctedText ?? params.text,
        issues: Array.isArray(json.issues) ? json.issues : [],
        summary: json.summary ?? '',
      },
      error: null,
    };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Network error during AI proofreading.',
    };
  }
}

export async function runAiOcrExtract(params: {
  imageBase64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  mode: 'text' | 'table';
  languageHint: string;
  accessToken?: string | null;
}): Promise<{ data: AiOcrResponse | null; error: string | null; missingApiKey?: boolean }> {
  try {
    const res = await fetch('/api/tools/ocr-extract', {
      method: 'POST',
      headers: buildAuthHeaders(params.accessToken),
      body: JSON.stringify({
        imageBase64: params.imageBase64,
        mimeType: params.mimeType,
        mode: params.mode,
        languageHint: params.languageHint,
      }),
    });
    const json = (await res.json()) as {
      error?: string;
      code?: string;
      text?: string;
      rows?: string[][];
    };

    if (!res.ok) {
      return {
        data: null,
        error: json.error || `Request failed (${res.status})`,
        missingApiKey: json.code === 'MISSING_GEMINI_API_KEY',
      };
    }

    return {
      data: {
        text: json.text ?? '',
        rows: Array.isArray(json.rows) ? json.rows : [],
      },
      error: null,
    };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Network error during AI OCR extraction.',
    };
  }
}
