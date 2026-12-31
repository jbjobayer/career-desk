import { requireSupabaseClient } from '../lib/supabase';
import type { Language } from '../types/career';
import type { Json } from '../types/supabase';

export interface RecentToolEntry {
  toolId: string;
  usedAt: string;
}

export interface AdmitCardRecord {
  id: string;
  examName: string;
  organization: string;
  postName: string;
  rollNumber: string;
  regNumber: string;
  examDate: string;
  examTime: string;
  centerName: string;
  notes: string;
}

export interface ExamCountdownRecord {
  id: string;
  title: string;
  targetIso: string;
  notes: string;
}

export interface ToolsUserState {
  favorites: string[];
  recentTools: RecentToolEntry[];
  admitCards: AdmitCardRecord[];
  countdowns: ExamCountdownRecord[];
  usingLocalFallback: boolean;
}

const LOCAL_STORAGE_KEY_PREFIX = 'career-desk-tools-state-';

function getLocalStorageKey(userId: string): string {
  return `${LOCAL_STORAGE_KEY_PREFIX}${userId}`;
}

function readLocalState(userId: string): Omit<ToolsUserState, 'usingLocalFallback'> {
  try {
    const raw = window.localStorage.getItem(getLocalStorageKey(userId));
    if (!raw) {
      return { favorites: [], recentTools: [], admitCards: [], countdowns: [] };
    }
    const parsed = JSON.parse(raw) as Partial<ToolsUserState>;
    return {
      favorites: normalizeFavorites(parsed.favorites),
      recentTools: normalizeRecent(parsed.recentTools),
      admitCards: normalizeAdmitCards(parsed.admitCards),
      countdowns: normalizeCountdowns(parsed.countdowns),
    };
  } catch {
    return { favorites: [], recentTools: [], admitCards: [], countdowns: [] };
  }
}

function writeLocalState(
  userId: string,
  state: Omit<ToolsUserState, 'usingLocalFallback'>,
): void {
  try {
    window.localStorage.setItem(getLocalStorageKey(userId), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeFavorites(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.filter((v): v is string => typeof v === 'string' && v.length > 0)));
}

function normalizeRecent(raw: unknown): RecentToolEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: RecentToolEntry[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as { toolId?: unknown; usedAt?: unknown };
    if (typeof obj.toolId !== 'string' || !obj.toolId || seen.has(obj.toolId)) continue;
    seen.add(obj.toolId);
    entries.push({
      toolId: obj.toolId,
      usedAt: typeof obj.usedAt === 'string' ? obj.usedAt : new Date().toISOString(),
    });
  }
  return entries.slice(0, 12);
}

function normalizeAdmitCards(raw: unknown): AdmitCardRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: typeof item.id === 'string' ? item.id : crypto.randomUUID(),
      examName: typeof item.examName === 'string' ? item.examName : '',
      organization: typeof item.organization === 'string' ? item.organization : '',
      postName: typeof item.postName === 'string' ? item.postName : '',
      rollNumber: typeof item.rollNumber === 'string' ? item.rollNumber : '',
      regNumber: typeof item.regNumber === 'string' ? item.regNumber : '',
      examDate: typeof item.examDate === 'string' ? item.examDate : '',
      examTime: typeof item.examTime === 'string' ? item.examTime : '',
      centerName: typeof item.centerName === 'string' ? item.centerName : '',
      notes: typeof item.notes === 'string' ? item.notes : '',
    }))
    .filter((card) => Boolean(card.examName.trim() || card.rollNumber.trim()));
}

function normalizeCountdowns(raw: unknown): ExamCountdownRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: typeof item.id === 'string' ? item.id : crypto.randomUUID(),
      title: typeof item.title === 'string' ? item.title : '',
      targetIso: typeof item.targetIso === 'string' ? item.targetIso : '',
      notes: typeof item.notes === 'string' ? item.notes : '',
    }))
    .filter((c) => Boolean(c.title.trim() && c.targetIso));
}

function isMissingToolsTableError(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  if (e.code === '42P01' || e.code === 'PGRST205') return true;
  const msg = (e.message ?? '').toLowerCase();
  return msg.includes('tool_preferences') && (msg.includes('does not exist') || msg.includes('could not find'));
}

export async function fetchToolsUserState(
  userId: string,
  language: Language,
): Promise<ToolsUserState> {
  try {
    const client = requireSupabaseClient(language);
    const { data, error } = await client
      .from('tool_preferences')
      .select('favorites, recent_tools, admit_cards, countdowns')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      if (isMissingToolsTableError(error)) {
        return { ...readLocalState(userId), usingLocalFallback: true };
      }
      return { ...readLocalState(userId), usingLocalFallback: true };
    }

    if (!data) {
      const local = readLocalState(userId);
      return { ...local, usingLocalFallback: false };
    }

    const synced: Omit<ToolsUserState, 'usingLocalFallback'> = {
      favorites: normalizeFavorites(data.favorites),
      recentTools: normalizeRecent(data.recent_tools),
      admitCards: normalizeAdmitCards(data.admit_cards),
      countdowns: normalizeCountdowns(data.countdowns),
    };
    writeLocalState(userId, synced);
    return { ...synced, usingLocalFallback: false };
  } catch {
    return { ...readLocalState(userId), usingLocalFallback: true };
  }
}

export async function saveToolsUserState(
  userId: string,
  nextState: Omit<ToolsUserState, 'usingLocalFallback'>,
  language: Language,
): Promise<{ usingLocalFallback: boolean }> {
  writeLocalState(userId, nextState);
  try {
    const client = requireSupabaseClient(language);
    const { error } = await client.from('tool_preferences').upsert(
      {
        user_id: userId,
        favorites: nextState.favorites as unknown as Json,
        recent_tools: nextState.recentTools as unknown as Json,
        admit_cards: nextState.admitCards as unknown as Json,
        countdowns: nextState.countdowns as unknown as Json,
      },
      { onConflict: 'user_id' },
    );
    if (error) {
      return { usingLocalFallback: true };
    }
    return { usingLocalFallback: false };
  } catch {
    return { usingLocalFallback: true };
  }
}
