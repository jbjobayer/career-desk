import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import {
  createJobCollectorRouter,
  startBackgroundJobCollectorScheduler,
} from './server/jobCollectorRoutes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Use Gemini Interactions API (modern @google/genai SDK pattern)
const GEMINI_MODEL = 'gemini-helium';

const MCQ_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          options: {
            type: 'array',
            items: { type: 'string' },
          },
          correctIndex: { type: 'integer' },
          explanation: { type: 'string' },
          difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
          sourcePage: { type: 'string' },
        },
        required: ['question', 'options', 'correctIndex', 'explanation', 'difficulty'],
      },
    },
  },
  required: ['questions'],
};

interface GeneratedMcqRaw {
  question?: unknown;
  options?: unknown;
  correctIndex?: unknown;
  explanation?: unknown;
  difficulty?: unknown;
  sourcePage?: unknown;
}

interface SanitizedMcq {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
  sourcePage: string;
}

function getGeminiApiKey(): string {
  const key = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return '';
  return key;
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeMcqs(
  rawList: unknown,
  fallbackDifficulty: 'easy' | 'medium' | 'hard',
  defaultSourcePage = '',
): SanitizedMcq[] {
  if (!Array.isArray(rawList)) return [];
  const results: SanitizedMcq[] = [];

  for (const item of rawList as GeneratedMcqRaw[]) {
    if (!item || typeof item !== 'object') continue;
    const question = typeof item.question === 'string' ? item.question.trim() : '';
    const rawOptions = Array.isArray(item.options) ? item.options : [];
    const options = rawOptions.slice(0, 4).map((o) => (typeof o === 'string' ? o.trim() : ''));
    if (!question || options.length !== 4 || options.some((o) => !o)) continue;

    let correctIndex = Number(item.correctIndex);
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
      correctIndex = 0;
    }

    const explanation =
      typeof item.explanation === 'string' ? item.explanation.trim() : '';
    const difficulty: 'easy' | 'medium' | 'hard' =
      item.difficulty === 'easy' || item.difficulty === 'medium' || item.difficulty === 'hard'
        ? item.difficulty
        : fallbackDifficulty;
    const sourcePage =
      typeof item.sourcePage === 'string' && item.sourcePage.trim()
        ? item.sourcePage.trim()
        : defaultSourcePage;

    results.push({
      question,
      options: [options[0], options[1], options[2], options[3]],
      correctIndex,
      explanation,
      difficulty,
      sourcePage,
    });
  }

  return results;
}

function parseJsonResponse(outputText: string | undefined): { questions?: unknown } | null {
  if (!outputText) return null;
  const trimmed = outputText.trim();
  const candidates = [
    trimmed,
    trimmed.replace(/^```json\s*/i, '').replace(/\s*```$/i, '').trim(),
  ];

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as { questions?: unknown };
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // try next candidate
    }
  }
  return null;
}

/**
 * When Supabase environment variables are configured on the server,
 * verify the caller's Bearer JWT before invoking the Gemini API.
 */
async function verifyCallerIfSupabaseConfigured(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const supabaseAnonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    next();
    return;
  }

  const authHeader = req.headers.authorization ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({
      error: 'Authentication required. Please sign in to use AI MCQ generation.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  try {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.auth.getUser(token);
    if (error || !data?.user) {
      res.status(401).json({
        error: 'Invalid or expired session. Please sign in again.',
        code: 'INVALID_SESSION',
      });
      return;
    }
    next();
  } catch {
    res.status(401).json({
      error: 'Failed to verify authentication session.',
      code: 'AUTH_VERIFY_FAILED',
    });
  }
}

const ALLOWED_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function clampQuestionCount(val: unknown, fallback = 5): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(1, Math.min(30, Math.round(num)));
}

function normalizeDifficulty(val: unknown): 'easy' | 'medium' | 'hard' {
  return typeof val === 'string' && ALLOWED_DIFFICULTIES.has(val)
    ? (val as 'easy' | 'medium' | 'hard')
    : 'medium';
}

function buildMissingKeyPayload() {
  return {
    code: 'MISSING_GEMINI_API_KEY',
    error:
      'সার্ভারে GEMINI_API_KEY কনফিগার করা নেই। AI দিয়ে MCQ তৈরি করতে সার্ভার এনভায়রনমেন্টে (Settings > Secrets) GEMINI_API_KEY যুক্ত করুন।',
  };
}

function extractSafeErrorMessage(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; message?: string };
  const status = typeof e?.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : 500;
  const raw = typeof e?.message === 'string' ? e.message : 'AI generation failed.';
  if (raw.includes('API key') || status === 401 || status === 403) {
    return {
      status: 503,
      message: 'GEMINI_API_KEY সঠিক নয় বা অনুমোদন ব্যর্থ হয়েছে। অনুগ্রহ করে সার্ভার কী যাচাই করুন।',
    };
  }
  if (status === 429) {
    return {
      status: 429,
      message: 'AI API রেট লিমিট অতিক্রম হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    };
  }
  return { status, message: raw.slice(0, 300) };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '12mb' }));

  // Health/config status endpoint (never exposes secrets)
  app.get('/api/exams/ai-status', (_req, res) => {
    res.json({
      configured: Boolean(getGeminiApiKey()),
      model: GEMINI_MODEL,
    });
  });

  // POST /api/exams/generate-text
  app.post('/api/exams/generate-text', verifyCallerIfSupabaseConfigured, async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json(buildMissingKeyPayload());
      return;
    }

    const body = req.body as {
      text?: unknown;
      count?: unknown;
      difficulty?: unknown;
      subjectName?: unknown;
      topicName?: unknown;
      language?: unknown;
    };

    const sourceText = typeof body?.text === 'string' ? body.text.trim() : '';
    if (sourceText.length < 30) {
      res.status(400).json({
        error: 'অনুগ্রহ করে কমপক্ষে ৩০ অক্ষরের পর্যাপ্ত পাঠ্য বা নোট পেস্ট করুন।',
        code: 'INVALID_TEXT',
      });
      return;
    }
    if (sourceText.length > 40000) {
      res.status(400).json({
        error: 'টেক্সট অনেক বড় (সর্বোচ্চ ৪০,০০০ অক্ষর)। অনুগ্রহ করে ছোট অংশে ভাগ করে দিন।',
        code: 'TEXT_TOO_LARGE',
      });
      return;
    }

    const count = clampQuestionCount(body?.count, 5);
    const difficulty = normalizeDifficulty(body?.difficulty);
    const subjectName = typeof body?.subjectName === 'string' ? body.subjectName.trim().slice(0, 100) : '';
    const topicName = typeof body?.topicName === 'string' ? body.topicName.trim().slice(0, 100) : '';
    const outputLang = body?.language === 'en' ? 'English' : 'Bengali (বাংলা) matching the source text language';

    const prompt = [
      `You are an expert Bangladeshi competitive exam (BCS, Bank, Government Job, NTRCA, Primary) MCQ creator.`,
      `Create EXACTLY ${count} high-quality multiple-choice questions strictly based on the source text below.`,
      subjectName ? `Subject: ${subjectName}` : '',
      topicName ? `Topic: ${topicName}` : '',
      `Target difficulty: ${difficulty}`,
      `Language for questions, options, and explanations: ${outputLang}.`,
      `Rules:`,
      `- Each question MUST have exactly 4 distinct, realistic options (array of 4 strings, no "A."/"ক." prefixes).`,
      `- correctIndex MUST be an integer from 0 to 3 matching the single unambiguously correct option.`,
      `- Provide a clear, concise explanation grounded strictly in the source text.`,
      `- Do NOT fabricate facts absent from the text.`,
      `- Return valid JSON matching the required schema.`,
      ``,
      `SOURCE TEXT:`,
      sourceText,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        store: false,
        input: [{ type: 'text', text: prompt }],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: MCQ_RESPONSE_SCHEMA,
        },
      });

      const parsed = parseJsonResponse(interaction.output_text);
      const questions = sanitizeMcqs(parsed?.questions, difficulty, '');

      if (questions.length === 0) {
        res.status(502).json({
          error: 'AI থেকে বৈধ MCQ তৈরি করা যায়নি। অনুগ্রহ করে আরও স্পষ্ট কনটেন্ট দিয়ে চেষ্টা করুন।',
          code: 'EMPTY_AI_OUTPUT',
        });
        return;
      }

      res.json({ questions });
    } catch (err) {
      const { status, message } = extractSafeErrorMessage(err);
      res.status(status).json({ error: message, code: 'AI_GENERATION_FAILED' });
    }
  });

  // POST /api/exams/generate-pdf
  app.post('/api/exams/generate-pdf', verifyCallerIfSupabaseConfigured, async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json(buildMissingKeyPayload());
      return;
    }

    const body = req.body as {
      pages?: unknown;
      count?: unknown;
      difficulty?: unknown;
      subjectName?: unknown;
      topicName?: unknown;
      pageRangeLabel?: unknown;
      language?: unknown;
    };

    const rawPages = Array.isArray(body?.pages) ? body.pages : [];
    if (rawPages.length === 0) {
      res.status(400).json({
        error: 'PDF থেকে কোনো পৃষ্ঠা বা কনটেন্ট পাওয়া যায়নি।',
        code: 'INVALID_PDF_PAGES',
      });
      return;
    }

    if (rawPages.length > 15) {
      res.status(400).json({
        error: 'একবারে সর্বোচ্চ ১৫টি PDF পৃষ্ঠা বিশ্লেষণ করা যাবে। অনুগ্রহ করে ছোট পেজ রেঞ্জ দিন।',
        code: 'TOO_MANY_PAGES',
      });
      return;
    }

    const count = clampQuestionCount(body?.count, 5);
    const difficulty = normalizeDifficulty(body?.difficulty);
    const subjectName = typeof body?.subjectName === 'string' ? body.subjectName.trim().slice(0, 100) : '';
    const topicName = typeof body?.topicName === 'string' ? body.topicName.trim().slice(0, 100) : '';
    const pageRangeLabel =
      typeof body?.pageRangeLabel === 'string' ? body.pageRangeLabel.trim().slice(0, 60) : '';
    const outputLang = body?.language === 'en' ? 'English' : 'Bengali (বাংলা) matching the PDF language';

    const inputParts: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
    > = [];

    const instruction = [
      `You are an expert Bangladeshi competitive exam MCQ creator with OCR capabilities for Bengali and English scanned PDFs.`,
      `Analyze the provided PDF page texts and/or page images carefully.`,
      `Create EXACTLY ${count} accurate MCQs grounded strictly in the provided PDF pages.`,
      subjectName ? `Subject: ${subjectName}` : '',
      topicName ? `Topic: ${topicName}` : '',
      pageRangeLabel ? `Selected Page Range: ${pageRangeLabel}` : '',
      `Target difficulty: ${difficulty}`,
      `Output language: ${outputLang}.`,
      `Rules:`,
      `- Each question MUST have exactly 4 distinct options without letter prefixes.`,
      `- correctIndex MUST be an integer from 0 to 3.`,
      `- Include a concise explanation for every question.`,
      `- ALWAYS set sourcePage to the exact page number (e.g., "পৃষ্ঠা 3" or "Page 3") where the fact came from.`,
      `- Return valid JSON matching the required schema.`,
    ]
      .filter(Boolean)
      .join('\n');

    inputParts.push({ type: 'text', text: instruction });

    let usableContentCount = 0;
    for (const rawPage of rawPages) {
      if (!rawPage || typeof rawPage !== 'object') continue;
      const p = rawPage as {
        pageNumber?: unknown;
        text?: unknown;
        imageBase64?: unknown;
        mimeType?: unknown;
      };
      const pageNumber = Number(p.pageNumber);
      if (!Number.isInteger(pageNumber) || pageNumber < 1) continue;

      const text = typeof p.text === 'string' ? p.text.trim() : '';
      const imageBase64 = typeof p.imageBase64 === 'string' ? p.imageBase64.trim() : '';
      const mimeType =
        typeof p.mimeType === 'string' && ALLOWED_IMAGE_MIMES.has(p.mimeType)
          ? p.mimeType
          : 'image/jpeg';

      if (text.length >= 20) {
        inputParts.push({
          type: 'text',
          text: `--- PAGE ${pageNumber} TEXT ---\n${text.slice(0, 6000)}`,
        });
        usableContentCount += 1;
      }

      if (imageBase64 && imageBase64.length <= 2_500_000) {
        inputParts.push({
          type: 'text',
          text: `--- PAGE ${pageNumber} IMAGE (perform OCR if scanned) ---`,
        });
        inputParts.push({
          type: 'image',
          mime_type: mimeType,
          data: imageBase64,
        });
        usableContentCount += 1;
      }
    }

    if (usableContentCount === 0) {
      res.status(400).json({
        error: 'নির্বাচিত পৃষ্ঠাগুলো থেকে পড়াযোগ্য টেক্সট বা ছবি পাওয়া যায়নি।',
        code: 'EMPTY_PDF_CONTENT',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        store: false,
        input: inputParts,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: MCQ_RESPONSE_SCHEMA,
        },
      });

      const parsed = parseJsonResponse(interaction.output_text);
      const questions = sanitizeMcqs(parsed?.questions, difficulty, pageRangeLabel);

      if (questions.length === 0) {
        res.status(502).json({
          error: 'PDF থেকে বৈধ MCQ তৈরি করা যায়নি। অনুগ্রহ করে স্পষ্ট পৃষ্ঠা নির্বাচন করুন।',
          code: 'EMPTY_AI_OUTPUT',
        });
        return;
      }

      res.json({ questions });
    } catch (err) {
      const { status, message } = extractSafeErrorMessage(err);
      res.status(status).json({ error: message, code: 'AI_PDF_GENERATION_FAILED' });
    }
  });

  // POST /api/tools/proofread (Bangla Spellcheck & English Grammar Check)
  app.post('/api/tools/proofread', verifyCallerIfSupabaseConfigured, async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json(buildMissingKeyPayload());
      return;
    }

    const body = req.body as { text?: unknown; mode?: unknown };
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    const mode = body?.mode === 'bn-spell' ? 'bn-spell' : 'en-grammar';

    if (text.length < 3) {
      res.status(400).json({ error: 'অনুগ্রহ করে যাচাই করার জন্য টেক্সট লিখুন।' });
      return;
    }
    if (text.length > 15000) {
      res.status(400).json({ error: 'একবারে সর্বোচ্চ ১৫,০০০ অক্ষর যাচাই করা যাবে।' });
      return;
    }

    const instruction =
      mode === 'bn-spell'
        ? 'You are an expert Bangla Academy standard Bengali proofreader. Check spelling, punctuation (including দাঁড়ি ।), and broken conjuncts/suffixes. Preserve meaning and return clean correctedText plus concise Bengali reasons in issues[].'
        : 'You are an expert English grammar, spelling, and punctuation editor. Check spelling, grammar, articles, tense agreement, and punctuation. Return correctedText plus concise explanations in issues[].';

    const schema = {
      type: 'object',
      properties: {
        correctedText: { type: 'string' },
        summary: { type: 'string' },
        issues: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              original: { type: 'string' },
              suggestion: { type: 'string' },
              reason: { type: 'string' },
            },
            required: ['original', 'suggestion', 'reason'],
          },
        },
      },
      required: ['correctedText', 'summary', 'issues'],
    };

    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        store: false,
        system_instruction: instruction,
        input: [{ type: 'text', text }],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });
      const raw = interaction.output_text?.trim() || '{}';
      const cleaned = raw.replace(/^```json\s*/i, '').replace(/\s*```$/i, '').trim();
      const parsed = JSON.parse(cleaned) as {
        correctedText?: unknown;
        summary?: unknown;
        issues?: unknown;
      };
      res.json({
        correctedText: typeof parsed.correctedText === 'string' ? parsed.correctedText : text,
        summary: typeof parsed.summary === 'string' ? parsed.summary : '',
        issues: Array.isArray(parsed.issues) ? parsed.issues.slice(0, 40) : [],
      });
    } catch (err) {
      const { status, message } = extractSafeErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // POST /api/tools/ocr-extract (High-accuracy multimodal OCR & table extraction)
  app.post('/api/tools/ocr-extract', verifyCallerIfSupabaseConfigured, async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json(buildMissingKeyPayload());
      return;
    }

    const body = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
      mode?: unknown;
      languageHint?: unknown;
    };

    const imageBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeType =
      typeof body?.mimeType === 'string' && ALLOWED_IMAGE_MIMES.has(body.mimeType)
        ? body.mimeType
        : 'image/jpeg';
    const mode = body?.mode === 'table' ? 'table' : 'text';
    const languageHint =
      typeof body?.languageHint === 'string' ? body.languageHint.slice(0, 60) : 'Bangla & English';

    if (!imageBase64 || imageBase64.length > 6_000_000) {
      res.status(400).json({ error: 'সঠিক এবং পরিমিত আকারের ছবি প্রদান করুন।' });
      return;
    }

    const schema = {
      type: 'object',
      properties: {
        text: { type: 'string' },
        rows: {
          type: 'array',
          items: {
            type: 'array',
            items: { type: 'string' },
          },
        },
      },
      required: ['text', 'rows'],
    };

    const prompt =
      mode === 'table'
        ? `Perform exact OCR on this image (${languageHint}). Extract every table row and column accurately into rows (2D array of strings) AND a readable text representation in text. Do not invent data.`
        : `Perform exact OCR transcription on this image (${languageHint}). Preserve paragraph breaks accurately in text, and leave rows empty unless there is a table.`;

    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        store: false,
        input: [
          { type: 'image', mime_type: mimeType, data: imageBase64 },
          { type: 'text', text: prompt },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });
      const raw = interaction.output_text?.trim() || '{}';
      const cleaned = raw.replace(/^```json\s*/i, '').replace(/\s*```$/i, '').trim();
      const parsed = JSON.parse(cleaned) as { text?: unknown; rows?: unknown };
      const rows = Array.isArray(parsed.rows)
        ? parsed.rows
            .filter((r): r is unknown[] => Array.isArray(r))
            .map((r) => r.map((c) => (typeof c === 'string' ? c : String(c ?? ''))))
        : [];
      res.json({
        text: typeof parsed.text === 'string' ? parsed.text : '',
        rows,
      });
    } catch (err) {
      const { status, message } = extractSafeErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  // Automatic Job Circular Collection Backend API Routes
  app.use('/api/jobs/collector', createJobCollectorRouter());

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Career Desk server running on http://localhost:${PORT}`);
    startBackgroundJobCollectorScheduler();
  });
}

startServer().catch((err) => {
  console.error('Failed to start Career Desk server:', err);
  process.exit(1);
});
