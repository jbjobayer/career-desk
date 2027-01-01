import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Clock,
  Search,
  Star,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import {
  TOOL_CATEGORIES,
  TOOLS_CATALOG,
  getCategoryMeta,
  getToolById,
  getToolsByCategory,
  type ToolCategoryId,
  type ToolDefinition,
} from '../../data/toolsCatalog';
import { formatRelativeTimeBD, localizeDigits } from '../../utils/formatters';
import {
  fetchToolsUserState,
  saveToolsUserState,
  type AdmitCardRecord,
  type ExamCountdownRecord,
  type RecentToolEntry,
} from '../../services/toolsPreferencesService';
import { CATEGORY_ICONS, getToolIcon } from '../tools/toolIcons';
import { ScannerWorkbench } from '../tools/workbenches/ScannerWorkbench';
import { ImageWorkbench } from '../tools/workbenches/ImageWorkbench';
import { PdfWorkbench } from '../tools/workbenches/PdfWorkbench';
import { TextWorkbench } from '../tools/workbenches/TextWorkbench';
import { OcrWorkbench } from '../tools/workbenches/OcrWorkbench';
import { CareerToolsWorkbench } from '../tools/workbenches/CareerToolsWorkbench';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Select } from '../ui/Input';
import { SearchInput } from '../ui/SearchInput';
import { StateNotice } from '../ui/StateNotice';

interface CategoryVisualTheme {
  nameBn: string;
  nameEn: string;
  descBn: string;
  descEn: string;
  cardClass: string;
  iconColorClass: string;
  countBadgeClass: string;
  recentIconBgClass: string;
}

const CATEGORY_VISUALS: Record<ToolCategoryId, CategoryVisualTheme> = {
  scanner: {
    nameBn: 'ডকুমেন্ট স্ক্যানার',
    nameEn: 'Document Scanner',
    descBn: 'ডকুমেন্ট স্ক্যান ও PDF তৈরি করুন।',
    descEn: 'Scan documents & create PDFs.',
    cardClass:
      'bg-[#EBF3FF] border-[#C9DFFE] hover:border-[#9EC2FC] dark:bg-sky-950/35 dark:border-sky-500/30 dark:hover:border-sky-400/50',
    iconColorClass: 'text-[#1D4ED8] dark:text-sky-400',
    countBadgeClass:
      'bg-[#CFE2FF] text-[#1E3A8A] dark:bg-sky-500/20 dark:text-sky-200',
    recentIconBgClass: 'bg-[#E1ECFE] dark:bg-sky-500/15',
  },
  image: {
    nameBn: 'ছবি সম্পাদনা',
    nameEn: 'Image Editing',
    descBn: 'ছবি সম্পাদনা ও কোয়ালিটি উন্নত করুন।',
    descEn: 'Edit photos & enhance quality.',
    cardClass:
      'bg-[#E9F9F0] border-[#BCECD1] hover:border-[#8ADBB0] dark:bg-emerald-950/35 dark:border-emerald-500/30 dark:hover:border-emerald-400/50',
    iconColorClass: 'text-[#047857] dark:text-emerald-400',
    countBadgeClass:
      'bg-[#C8F0DA] text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-200',
    recentIconBgClass: 'bg-[#DCF5E7] dark:bg-emerald-500/15',
  },
  pdf: {
    nameBn: 'PDF টুলস',
    nameEn: 'PDF Tools',
    descBn: 'PDF নিয়ে প্রয়োজনীয় সব কাজ করুন।',
    descEn: 'All essential tools for PDFs.',
    cardClass:
      'bg-[#FCEEF1] border-[#F8CCD5] hover:border-[#F2A6B6] dark:bg-rose-950/35 dark:border-rose-500/30 dark:hover:border-rose-400/50',
    iconColorClass: 'text-[#DC2626] dark:text-rose-400',
    countBadgeClass:
      'bg-[#FAD5DD] text-[#9F1239] dark:bg-rose-500/20 dark:text-rose-200',
    recentIconBgClass: 'bg-[#FDE2E7] dark:bg-rose-500/15',
  },
  text: {
    nameBn: 'টেক্সট টুলস',
    nameEn: 'Text Tools',
    descBn: 'লেখা সম্পাদনা ও পরিবর্তন করুন।',
    descEn: 'Edit, convert & format text.',
    cardClass:
      'bg-[#F3EEFE] border-[#DDD2FA] hover:border-[#C2AFF5] dark:bg-violet-950/35 dark:border-violet-500/30 dark:hover:border-violet-400/50',
    iconColorClass: 'text-[#6D28D9] dark:text-violet-400',
    countBadgeClass:
      'bg-[#E3D7FC] text-[#5B21B6] dark:bg-violet-500/20 dark:text-violet-200',
    recentIconBgClass: 'bg-[#EBE2FE] dark:bg-violet-500/15',
  },
  ocr: {
    nameBn: 'OCR ও টেক্সট এক্সট্রাকশন',
    nameEn: 'OCR & Text Extraction',
    descBn: 'ছবি ও PDF থেকে লেখা বের করুন।',
    descEn: 'Extract text from images & PDFs.',
    cardClass:
      'bg-[#EDF9EB] border-[#C4EBC0] hover:border-[#97DB90] dark:bg-teal-950/35 dark:border-teal-500/30 dark:hover:border-teal-400/50',
    iconColorClass: 'text-[#0369A1] dark:text-teal-300',
    countBadgeClass:
      'bg-[#CBEFCF] text-[#0F5132] dark:bg-teal-500/20 dark:text-teal-200',
    recentIconBgClass: 'bg-[#E1F3FF] dark:bg-teal-500/15',
  },
  career: {
    nameBn: 'চাকরি ও ক্যারিয়ার',
    nameEn: 'Job & Career',
    descBn: 'আবেদন, প্রস্তুতি ও হিসাব করুন।',
    descEn: 'Applications, prep & calculators.',
    cardClass:
      'bg-[#FDF5E6] border-[#F7DFB3] hover:border-[#ECC580] dark:bg-amber-950/35 dark:border-amber-500/30 dark:hover:border-amber-400/50',
    iconColorClass: 'text-[#B45309] dark:text-amber-400',
    countBadgeClass:
      'bg-[#F8E4C0] text-[#92400E] dark:bg-amber-500/20 dark:text-amber-200',
    recentIconBgClass: 'bg-[#FBEBD0] dark:bg-amber-500/15',
  },
};

/** Crisp Category Emblem matching the Tools Hub reference visual style */
function CategoryCardEmblem({ categoryId }: { categoryId: ToolCategoryId }) {
  switch (categoryId) {
    case 'scanner':
      return (
        <svg viewBox="0 0 28 28" className="h-7 w-7" fill="none" aria-hidden="true">
          <path
            d="M5 9V7.5C5 6.12 6.12 5 7.5 5H20.5C21.88 5 23 6.12 23 7.5V9"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M5 19V20.5C5 21.88 6.12 23 7.5 23H20.5C21.88 23 23 21.88 23 20.5V19"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <rect x="4" y="12.5" width="20" height="3" rx="1.5" fill="currentColor" />
        </svg>
      );
    case 'image':
      return (
        <svg viewBox="0 0 28 28" className="h-7 w-7" fill="none" aria-hidden="true">
          <rect
            x="4"
            y="5"
            width="20"
            height="18"
            rx="3.5"
            stroke="currentColor"
            strokeWidth="2.2"
          />
          <circle cx="10.2" cy="10.8" r="2" fill="currentColor" />
          <path
            d="M5.5 21L11.2 14.8C11.8 14.15 12.8 14.15 13.4 14.8L16.2 17.8L18.4 15.6C19 15 19.95 15.05 20.5 15.7L23 19V21.5H5.5V21Z"
            fill="currentColor"
          />
        </svg>
      );
    case 'pdf':
      return (
        <svg viewBox="0 0 28 28" className="h-7 w-7" fill="none" aria-hidden="true">
          <path
            d="M6 4.5C6 3.67 6.67 3 7.5 3H17.2L22 7.8V23.5C22 24.33 21.33 25 20.5 25H7.5C6.67 25 6 24.33 6 23.5V4.5Z"
            fill="currentColor"
          />
          <path d="M17 3V8H22L17 3Z" fill="white" fillOpacity="0.45" />
          <text
            x="14"
            y="18.2"
            textAnchor="middle"
            fill="white"
            fontSize="6.6"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            PDF
          </text>
        </svg>
      );
    case 'text':
      return (
        <svg viewBox="0 0 28 28" className="h-7 w-7" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="20" height="20" rx="4.5" fill="currentColor" />
          <path
            d="M9.5 10H18.5M14 10V19.5"
            stroke="white"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'ocr':
      return (
        <svg viewBox="0 0 28 28" className="h-7 w-7" fill="none" aria-hidden="true">
          <path
            d="M4.5 9.5V6.5C4.5 5.4 5.4 4.5 6.5 4.5H9.5M18.5 4.5H21.5C22.6 4.5 23.5 5.4 23.5 6.5V9.5M23.5 18.5V21.5C23.5 22.6 22.6 23.5 21.5 23.5H18.5M9.5 23.5H6.5C5.4 23.5 4.5 22.6 4.5 21.5V18.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <text
            x="14"
            y="16.3"
            textAnchor="middle"
            fill="currentColor"
            fontSize="7.4"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            OCR
          </text>
        </svg>
      );
    case 'career': {
      const BriefIcon = CATEGORY_ICONS.career;
      return <BriefIcon className="h-[26px] w-[26px]" strokeWidth={2.2} />;
    }
  }
}

export function ToolsHubModule() {
  const { t, language } = useApp();
  const { user } = useAuth();
  const isBn = language === 'bn';

  const [selectedCategory, setSelectedCategory] = useState<ToolCategoryId | null>(null);
  const [activeToolId, setActiveToolId] = useState<string | null>(null);
  const [activityView, setActivityView] = useState<'recent' | 'favorites' | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [favorites, setFavorites] = useState<string[]>([]);
  const [recentTools, setRecentTools] = useState<RecentToolEntry[]>([]);
  const [admitCards, setAdmitCards] = useState<AdmitCardRecord[]>([]);
  const [countdowns, setCountdowns] = useState<ExamCountdownRecord[]>([]);
  const [usingLocalFallback, setUsingLocalFallback] = useState(false);

  useEffect(() => {
    let active = true;
    const uid = user?.id;
    if (!uid) return;

    void fetchToolsUserState(uid, language).then((state) => {
      if (!active) return;
      setFavorites(state.favorites);
      setRecentTools(state.recentTools);
      setAdmitCards(state.admitCards);
      setCountdowns(state.countdowns);
      setUsingLocalFallback(state.usingLocalFallback);
    });

    return () => {
      active = false;
    };
  }, [user?.id, language]);

  const persistState = (next: {
    favorites?: string[];
    recentTools?: RecentToolEntry[];
    admitCards?: AdmitCardRecord[];
    countdowns?: ExamCountdownRecord[];
  }) => {
    const merged = {
      favorites: next.favorites ?? favorites,
      recentTools: next.recentTools ?? recentTools,
      admitCards: next.admitCards ?? admitCards,
      countdowns: next.countdowns ?? countdowns,
    };
    if (next.favorites !== undefined) setFavorites(next.favorites);
    if (next.recentTools !== undefined) setRecentTools(next.recentTools);
    if (next.admitCards !== undefined) setAdmitCards(next.admitCards);
    if (next.countdowns !== undefined) setCountdowns(next.countdowns);

    if (!user?.id) return;
    void saveToolsUserState(user.id, merged, language).then((res) => {
      setUsingLocalFallback(res.usingLocalFallback);
    });
  };

  const openTool = (tool: ToolDefinition) => {
    setSelectedCategory(tool.categoryId);
    setActiveToolId(tool.id);

    const updatedRecent: RecentToolEntry[] = [
      { toolId: tool.id, usedAt: new Date().toISOString() },
      ...recentTools.filter((r) => r.toolId !== tool.id),
    ].slice(0, 10);
    persistState({ recentTools: updatedRecent });
  };

  const toggleFavorite = (toolId: string) => {
    const exists = favorites.includes(toolId);
    const nextFavs = exists
      ? favorites.filter((id) => id !== toolId)
      : [toolId, ...favorites];
    persistState({ favorites: nextFavs });
  };

  const activeTool = useMemo(
    () => (activeToolId ? getToolById(activeToolId) ?? null : null),
    [activeToolId],
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingTools = useMemo(() => {
    const base = selectedCategory ? getToolsByCategory(selectedCategory) : TOOLS_CATALOG;
    if (!normalizedQuery) return selectedCategory ? base : [];
    return base.filter((tool) => {
      const haystack = [
        tool.nameBn,
        tool.nameEn,
        tool.descBn,
        tool.descEn,
        ...tool.keywords,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [selectedCategory, normalizedQuery]);

  const favoriteToolDefs = useMemo(
    () =>
      favorites
        .map((id) => getToolById(id))
        .filter((tool): tool is ToolDefinition => Boolean(tool)),
    [favorites],
  );

  const recentEntries = useMemo(
    () =>
      recentTools
        .map((entry) => {
          const tool = getToolById(entry.toolId);
          return tool ? { tool, usedAt: entry.usedAt } : null;
        })
        .filter((item): item is { tool: ToolDefinition; usedAt: string } => Boolean(item)),
    [recentTools],
  );

  const renderSupportNoteLabel = (tool: ToolDefinition) => {
    if (tool.supportLevel === 'full') return null;
    if (tool.supportLevel === 'partial') {
      return isBn ? 'সীমিত / সাধারণ মোড' : 'Partial / Client Mode';
    }
    return isBn ? 'সার্ভার API সহায়ক' : 'API Assisted';
  };

  const renderToolCard = (tool: ToolDefinition) => {
    const Icon = getToolIcon(tool.id, tool.categoryId);
    const catMeta = getCategoryMeta(tool.categoryId);
    const isFav = favorites.includes(tool.id);
    const supportText = renderSupportNoteLabel(tool);

    return (
      <div
        key={tool.id}
        className={`group relative rounded-2xl border border-[#DCE4F0] dark:border-[#24324B] bg-white dark:bg-[#121B2E] p-4 surface-shadow transition-all hover:border-blue-300 dark:hover:border-blue-500/40 ${catMeta.accentBorder} flex flex-col justify-between gap-3`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <button
            type="button"
            onClick={() => openTool(tool)}
            className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer"
          >
            <span
              className={`h-10 w-10 rounded-xl ${catMeta.accentBg} ${catMeta.accentText} flex items-center justify-center shrink-0 mt-0.5`}
            >
              <Icon className="h-5 w-5" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <h3 className="text-[14.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug group-hover:text-[#2563EB] dark:group-hover:text-[#60A5FA] transition-colors">
                {isBn ? tool.nameBn : tool.nameEn}
              </h3>
              <p className="mt-1 text-[12.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed line-clamp-2">
                {isBn ? tool.descBn : tool.descEn}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => toggleFavorite(tool.id)}
            aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
            className={`p-1.5 rounded-lg shrink-0 transition-colors cursor-pointer ${
              isFav
                ? 'text-amber-500 bg-amber-50 dark:bg-amber-500/15'
                : 'text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-[#1B2740]'
            }`}
          >
            <Star className="h-4 w-4" fill={isFav ? 'currentColor' : 'none'} />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#E4EAF3] dark:border-[#24324B] text-[12px]">
          <span className="text-[#64748B] dark:text-[#94A3B8] truncate">
            {isBn ? catMeta.nameBn : catMeta.nameEn}
            {supportText ? ` · ${supportText}` : ''}
          </span>
          <button
            type="button"
            onClick={() => openTool(tool)}
            className={`font-semibold ${catMeta.accentText} hover:underline shrink-0 cursor-pointer`}
          >
            {isBn ? 'খুলুন →' : 'Open →'}
          </button>
        </div>
      </div>
    );
  };

  // =========================================================================
  // Active Tool Workbench View
  // =========================================================================
  if (activeTool) {
    const catMeta = getCategoryMeta(activeTool.categoryId);
    const siblingTools = getToolsByCategory(activeTool.categoryId);
    const ActiveIcon = getToolIcon(activeTool.id, activeTool.categoryId);
    const isFav = favorites.includes(activeTool.id);

    return (
      <div className="space-y-4 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#DCE4F0] dark:border-[#24324B] bg-white dark:bg-[#121B2E] p-4 surface-shadow">
          <div className="flex items-start gap-3 min-w-0">
            <Button
              variant="secondary"
              size="sm"
              icon={<ArrowLeft className="h-4 w-4" />}
              onClick={() => setActiveToolId(null)}
            >
              {isBn ? 'ক্যাটাগরি' : 'Back'}
            </Button>
            <div
              className={`h-10 w-10 rounded-xl ${catMeta.accentBg} ${catMeta.accentText} flex items-center justify-center shrink-0`}
            >
              <ActiveIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                <button
                  type="button"
                  onClick={() => {
                    setActiveToolId(null);
                    setSelectedCategory(null);
                  }}
                  className="hover:underline cursor-pointer"
                >
                  {isBn ? 'টুলস হাব' : 'Tools Hub'}
                </button>{' '}
                /{' '}
                <button
                  type="button"
                  onClick={() => setActiveToolId(null)}
                  className="hover:underline cursor-pointer"
                >
                  {isBn ? catMeta.nameBn : catMeta.nameEn}
                </button>
              </p>
              <h1 className="text-[18px] sm:text-[20px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
                {isBn ? activeTool.nameBn : activeTool.nameEn}
              </h1>
              <p className="text-[13px] text-[#475569] dark:text-[#CBD5E1]">
                {isBn ? activeTool.descBn : activeTool.descEn}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <Select
              aria-label={isBn ? 'টুল পরিবর্তন করুন' : 'Switch tool'}
              value={activeTool.id}
              onChange={(e) => {
                const next = getToolById(e.target.value);
                if (next) openTool(next);
              }}
              className="w-56"
            >
              {siblingTools.map((sib) => (
                <option key={sib.id} value={sib.id}>
                  {isBn ? sib.nameBn : sib.nameEn}
                </option>
              ))}
            </Select>
            <Button
              variant="secondary"
              size="sm"
              icon={<Star className="h-4 w-4" fill={isFav ? 'currentColor' : 'none'} />}
              onClick={() => toggleFavorite(activeTool.id)}
              className={isFav ? 'text-amber-600 dark:text-amber-400' : ''}
            >
              {isFav ? (isBn ? 'প্রিয়' : 'Saved') : isBn ? 'পছন্দ' : 'Favorite'}
            </Button>
          </div>
        </div>

        {activeTool.supportLevel !== 'full' && (activeTool.supportNoteBn || activeTool.supportNoteEn) && (
          <StateNotice
            tone="warning"
            message={(isBn ? activeTool.supportNoteBn : activeTool.supportNoteEn) ?? ''}
          />
        )}

        {activeTool.categoryId === 'scanner' && <ScannerWorkbench toolId={activeTool.id} />}
        {activeTool.categoryId === 'image' && <ImageWorkbench toolId={activeTool.id} />}
        {activeTool.categoryId === 'pdf' && <PdfWorkbench toolId={activeTool.id} />}
        {activeTool.categoryId === 'text' && <TextWorkbench toolId={activeTool.id} />}
        {activeTool.categoryId === 'ocr' && <OcrWorkbench toolId={activeTool.id} />}
        {activeTool.categoryId === 'career' && (
          <CareerToolsWorkbench
            toolId={activeTool.id}
            admitCards={admitCards}
            onSaveAdmitCards={(next) => persistState({ admitCards: next })}
            countdowns={countdowns}
            onSaveCountdowns={(next) => persistState({ countdowns: next })}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // Selected Category View
  // =========================================================================
  if (selectedCategory) {
    const catMeta = getCategoryMeta(selectedCategory);
    const CatIcon = CATEGORY_ICONS[selectedCategory];
    const allInCat = getToolsByCategory(selectedCategory);

    return (
      <div className="space-y-5 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Button
              variant="secondary"
              size="sm"
              icon={<ArrowLeft className="h-4 w-4" />}
              onClick={() => {
                setSelectedCategory(null);
                setSearchQuery('');
              }}
            >
              {isBn ? 'সব ক্যাটাগরি' : 'All Categories'}
            </Button>
            <div
              className={`h-11 w-11 rounded-2xl ${catMeta.accentBg} ${catMeta.accentText} flex items-center justify-center shrink-0`}
            >
              <CatIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-[20px] sm:text-[24px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
                {isBn ? catMeta.nameBn : catMeta.nameEn}
              </h1>
              <p className="text-[13.5px] text-[#475569] dark:text-[#CBD5E1]">
                {isBn ? catMeta.descBn : catMeta.descEn} ·{' '}
                <span className="font-semibold tabular-nums">
                  {localizeDigits(allInCat.length, language)} {isBn ? 'টি টুলস' : 'tools'}
                </span>
              </p>
            </div>
          </div>

          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder={isBn ? 'এই ক্যাটাগরিতে খুঁজুন...' : 'Search in category...'}
            className="w-full sm:w-72"
          />
        </div>

        {matchingTools.length === 0 ? (
          <EmptyState
            icon={<Search className="h-6 w-6" />}
            title={isBn ? 'কোনো টুল পাওয়া যায়নি' : 'No matching tools found'}
            description={
              isBn
                ? 'অন্য কোনো শব্দ লিখে খুঁজুন অথবা সব টুলস দেখুন।'
                : 'Try a different keyword or clear the search.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {matchingTools.map((tool) => renderToolCard(tool))}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // Recent & Favorites Full Activity View ("সব দেখুন" Sub-view)
  // =========================================================================
  if (activityView) {
    const showingFavorites = activityView === 'favorites';
    const itemsToShow = showingFavorites
      ? favoriteToolDefs
      : recentEntries.map((item) => item.tool);

    return (
      <div className="space-y-5 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              icon={<ArrowLeft className="h-4 w-4" />}
              onClick={() => setActivityView(null)}
            >
              {isBn ? 'টুলস হাব' : 'Tools Hub'}
            </Button>
            <div>
              <h1 className="text-[20px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
                {showingFavorites
                  ? isBn
                    ? 'পছন্দের টুলস'
                    : 'Favorite Tools'
                  : isBn
                    ? 'সাম্প্রতিক টুলস'
                    : 'Recent Tools'}
              </h1>
            </div>
          </div>

          <div className="inline-flex items-center rounded-xl bg-[#E9EFF8] dark:bg-[#19243B] p-1 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setActivityView('recent')}
              className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                activityView === 'recent'
                  ? 'bg-white dark:bg-[#121B2E] text-[#0F172A] dark:text-[#F8FAFC] shadow-xs'
                  : 'text-[#475569] dark:text-[#94A3B8]'
              }`}
            >
              {isBn ? 'সাম্প্রতিক' : 'Recent'} ({localizeDigits(recentEntries.length, language)})
            </button>
            <button
              type="button"
              onClick={() => setActivityView('favorites')}
              className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                activityView === 'favorites'
                  ? 'bg-white dark:bg-[#121B2E] text-[#0F172A] dark:text-[#F8FAFC] shadow-xs'
                  : 'text-[#475569] dark:text-[#94A3B8]'
              }`}
            >
              <Star className="h-3.5 w-3.5 text-amber-500" fill="currentColor" />
              <span>
                {isBn ? 'পছন্দের' : 'Favorites'} ({localizeDigits(favoriteToolDefs.length, language)})
              </span>
            </button>
          </div>
        </div>

        {itemsToShow.length === 0 ? (
          <EmptyState
            icon={showingFavorites ? <Star className="h-6 w-6" /> : <Clock className="h-6 w-6" />}
            title={
              showingFavorites
                ? isBn
                  ? 'কোনো পছন্দের টুলস সংরক্ষিত নেই'
                  : 'No favorite tools saved yet'
                : isBn
                  ? 'কোনো সাম্প্রতিক টুলস নেই'
                  : 'No recent tools yet'
            }
            description={
              showingFavorites
                ? isBn
                  ? 'যেকোনো টুলের কার্ডে তারকা (Star) আইকনে ক্লিক করে পছন্দের তালিকায় যুক্ত করুন।'
                  : 'Tap the star icon on any tool to save it to your favorites.'
                : isBn
                  ? 'টুলস হাব থেকে যেকোনো টুল ব্যবহার করলে এখানে দেখাবে।'
                  : 'Tools you open will appear here automatically.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {itemsToShow.map((tool) => renderToolCard(tool))}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // Tools Hub Main Landing View (Reference Image Layout)
  // =========================================================================
  const visibleRecent = recentEntries.slice(0, 4);

  return (
    <div className="space-y-4 sm:space-y-5 min-w-0">
      {/* ১. টুলস হাবের পরিচিতি */}
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="h-[52px] w-[52px] sm:h-14 sm:w-14 rounded-2xl bg-[#E1ECFE] dark:bg-blue-500/20 border border-[#C7DCFD] dark:border-blue-500/30 flex items-center justify-center shrink-0 text-[#2563EB] dark:text-[#60A5FA]">
          <Wrench className="h-6 w-6 sm:h-[26px] sm:w-[26px]" strokeWidth={2.2} />
        </div>
        <div className="min-w-0">
          <h1 className="text-[21px] sm:text-[24px] font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] leading-[1.25] truncate">
            {isBn ? 'টুলস হাব' : t.modules.tools.title}
          </h1>
          <p className="mt-0.5 text-[13px] sm:text-[14px] text-[#475569] dark:text-[#94A3B8] leading-[1.45]">
            {isBn
              ? 'উপযোগী টুলস ব্যবহার করে আপনার কাজকে করুন আরও সহজ।'
              : t.modules.tools.subtitle}
          </p>
        </div>
      </div>

      {/* ২. Search Bar */}
      <div className="relative">
        <div className="flex items-center gap-2.5 h-12 px-4 rounded-full bg-white dark:bg-[#121B2E] border border-[#DDE4F0] dark:border-[#24324D] shadow-[0_2px_8px_rgba(15,23,42,0.04)] focus-within:border-[#2563EB] dark:focus-within:border-[#60A5FA] focus-within:ring-2 focus-within:ring-[#2563EB]/15 transition-all">
          <Search className="h-[18px] w-[18px] text-[#475569] dark:text-[#94A3B8] shrink-0" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={isBn ? 'টুলস খুঁজুন' : 'Search tools'}
            placeholder={isBn ? 'টুলস খুঁজুন...' : 'Search tools...'}
            className="w-full bg-transparent text-[14.5px] text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={isBn ? 'সার্চ মুছুন' : 'Clear search'}
              className="h-7 w-7 rounded-full flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] dark:hover:bg-[#1D2A44] dark:hover:text-[#F8FAFC] cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {usingLocalFallback && (
        <StateNotice
          tone="warning"
          message={
            isBn
              ? 'পছন্দের তালিকা ও প্রবেশপত্র তথ্য বর্তমানে ব্রাউজারে সংরক্ষিত হচ্ছে। Supabase-এ সিঙ্ক করতে 20270101000000_create_tools_hub.sql মাইগ্রেশনটি চালান।'
              : 'Favorites and Admit Card data are currently saved locally. Run 20270101000000_create_tools_hub.sql in Supabase to enable cloud sync.'
          }
        />
      )}

      {normalizedQuery ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {isBn ? 'অনুসন্ধানের ফলাফল' : 'Search Results'} (
              {localizeDigits(matchingTools.length, language)})
            </h2>
            <Button variant="ghost" size="sm" onClick={() => setSearchQuery('')}>
              {isBn ? 'ফিল্টার সরান' : 'Clear'}
            </Button>
          </div>
          {matchingTools.length === 0 ? (
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title={isBn ? 'কোনো টুল মেলেনি' : 'No matching tools found'}
              description={
                isBn
                  ? 'অন্য কীওয়ার্ড দিয়ে চেষ্টা করুন, যেমন: "পাসপোর্ট", "PDF", "বিজয়", "OCR", "টেলিটক"।'
                  : 'Try another keyword like "PDF", "Passport", "OCR", "Teletalk", or "Age".'
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {matchingTools.map((tool) => renderToolCard(tool))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* ৩. ছয়টি ক্যাটাগরির ২-কলাম Grid Layout */}
          <section aria-label={isBn ? 'টুলস ক্যাটাগরি' : 'Tool categories'}>
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {TOOL_CATEGORIES.map((category) => {
                const visual = CATEGORY_VISUALS[category.id];
                const categoryTools = getToolsByCategory(category.id);
                const count = categoryTools.length;
                const favCount = categoryTools.filter((tool) => favorites.includes(tool.id)).length;

                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setSelectedCategory(category.id)}
                    className={`group rounded-[18px] border p-3 sm:p-4 lg:p-5 shadow-[0_2px_8px_rgba(15,23,42,0.03)] hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)] transition-all text-left flex flex-col justify-between gap-3.5 sm:gap-4 min-h-[146px] sm:min-h-[160px] cursor-pointer ${visual.cardClass}`}
                  >
                    <div className="flex items-start gap-2.5 sm:gap-3.5 min-w-0">
                      <div
                        className={`h-11 w-11 sm:h-[52px] sm:w-[52px] rounded-[13px] sm:rounded-2xl bg-white/95 dark:bg-[#121B2E]/90 border border-black/[0.04] dark:border-white/10 shadow-[0_1px_4px_rgba(15,23,42,0.05)] flex items-center justify-center shrink-0 ${visual.iconColorClass}`}
                      >
                        <CategoryCardEmblem categoryId={category.id} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h2 className="text-[13.5px] sm:text-[16px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.3]">
                          {isBn ? visual.nameBn : visual.nameEn}
                        </h2>
                        <p className="mt-1 text-[11.5px] sm:text-[13px] text-[#334155] dark:text-[#CBD5E1] leading-[1.42] line-clamp-2">
                          {isBn ? visual.descBn : visual.descEn}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] sm:text-[12px] font-semibold tabular-nums whitespace-nowrap ${visual.countBadgeClass}`}
                      >
                        <span>
                          {localizeDigits(count, language)}
                          {isBn ? 'টি টুলস' : ' tools'}
                        </span>
                        {favCount > 0 && (
                          <Star
                            className="h-3 w-3 text-amber-500 shrink-0"
                            fill="currentColor"
                            aria-label={isBn ? 'পছন্দের টুল আছে' : 'Has favorite tools'}
                          />
                        )}
                      </span>

                      <span
                        aria-hidden="true"
                        className="h-7 w-7 sm:h-8 sm:w-8 rounded-full bg-white dark:bg-[#121B2E] border border-black/[0.06] dark:border-white/10 shadow-[0_1px_3px_rgba(15,23,42,0.06)] flex items-center justify-center text-[#0F172A] dark:text-[#F8FAFC] shrink-0 group-hover:translate-x-0.5 transition-transform"
                      >
                        <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* ৪. সাম্প্রতিক টুলস Card */}
          <section className="rounded-[18px] bg-white dark:bg-[#121B2E] border border-[#E2E8F0] dark:border-[#24324D] shadow-[0_2px_8px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[#EEF2F7] dark:border-[#24324D] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Clock
                  className="h-[19px] w-[19px] text-[#0F2849] dark:text-[#60A5FA] shrink-0"
                  strokeWidth={2}
                />
                <h2 className="text-[15.5px] sm:text-[16.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {isBn ? 'সাম্প্রতিক টুলস' : 'Recent Tools'}
                </h2>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {favoriteToolDefs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActivityView('favorites')}
                    aria-label={isBn ? 'পছন্দের টুলস দেখুন' : 'View favorite tools'}
                    className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    <Star className="h-3.5 w-3.5" fill="currentColor" />
                    <span className="tabular-nums">
                      {localizeDigits(favoriteToolDefs.length, language)}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActivityView('recent')}
                  className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap"
                >
                  <span>{isBn ? 'সব দেখুন' : 'See all'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {visibleRecent.length === 0 ? (
              <div className="px-4 py-7 text-center">
                <div className="mx-auto h-10 w-10 rounded-full bg-[#EFF4FC] dark:bg-[#19263F] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center">
                  <Clock className="h-5 w-5" />
                </div>
                <p className="mt-2.5 text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {isBn ? 'এখনো কোনো সাম্প্রতিক টুলস নেই' : 'No recent tools yet'}
                </p>
                <p className="mt-1 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                  {isBn
                    ? 'উপরের যেকোনো ক্যাটাগরি থেকে একটি টুল ব্যবহার করলে এখানে দেখাবে।'
                    : 'Open any tool from the categories above to see your recent history.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EEF2F7] dark:divide-[#24324D]">
                {visibleRecent.map(({ tool, usedAt }) => {
                  const Icon = getToolIcon(tool.id, tool.categoryId);
                  const visual = CATEGORY_VISUALS[tool.categoryId];
                  const isFav = favorites.includes(tool.id);

                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => openTool(tool)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] dark:hover:bg-[#18233A] transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          className={`h-10 w-10 rounded-xl ${visual.recentIconBgClass} ${visual.iconColorClass} flex items-center justify-center shrink-0`}
                        >
                          <Icon className="h-5 w-5" strokeWidth={2} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="text-[14px] sm:text-[14.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug truncate">
                              {isBn ? tool.nameBn : tool.nameEn}
                            </p>
                            {isFav && (
                              <Star
                                className="h-3.5 w-3.5 text-amber-500 shrink-0"
                                fill="currentColor"
                              />
                            )}
                          </div>
                          <p className="mt-0.5 text-[12px] text-[#64748B] dark:text-[#94A3B8] truncate">
                            {formatRelativeTimeBD(usedAt, language)}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
