import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Info,
  Search,
  Star,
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
import { localizeDigits } from '../../utils/formatters';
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
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Select } from '../ui/Input';
import { EmptyState } from '../ui/EmptyState';

export function ToolsHubModule() {
  const { t, language } = useApp();
  const { user } = useAuth();
  const isBn = language === 'bn';

  const [selectedCategory, setSelectedCategory] = useState<ToolCategoryId | null>(null);
  const [activeToolId, setActiveToolId] = useState<string | null>(null);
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

  const recentToolDefs = useMemo(
    () =>
      recentTools
        .map((r) => getToolById(r.toolId))
        .filter((tool): tool is ToolDefinition => Boolean(tool)),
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
        className={`group relative rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/95 p-4 transition-all hover:shadow-sm ${catMeta.accentBorder} flex flex-col justify-between gap-3`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <button
            type="button"
            onClick={() => openTool(tool)}
            className="flex items-start gap-3 text-left min-w-0 flex-1"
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
            className={`p-1.5 rounded-lg shrink-0 transition-colors ${
              isFav
                ? 'text-amber-500 bg-amber-50 dark:bg-amber-500/15'
                : 'text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <Star className="h-4 w-4" fill={isFav ? 'currentColor' : 'none'} />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/60 text-[12px]">
          <span className="text-[#64748B] dark:text-[#94A3B8] truncate">
            {isBn ? catMeta.nameBn : catMeta.nameEn}
            {supportText ? ` · ${supportText}` : ''}
          </span>
          <button
            type="button"
            onClick={() => openTool(tool)}
            className={`font-semibold ${catMeta.accentText} hover:underline shrink-0`}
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/95 p-4">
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
              className={`h-10 w-10 rounded-xl bg-gradient-to-br ${catMeta.gradient} text-white flex items-center justify-center shrink-0`}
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
                  className="hover:underline"
                >
                  {isBn ? 'টুলস হাব' : 'Tools Hub'}
                </button>{' '}
                /{' '}
                <button
                  type="button"
                  onClick={() => setActiveToolId(null)}
                  className="hover:underline"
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
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 p-3.5 text-[13px] text-amber-800 dark:text-amber-200">
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{isBn ? activeTool.supportNoteBn : activeTool.supportNoteEn}</span>
          </div>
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
              className={`h-11 w-11 rounded-2xl bg-gradient-to-br ${catMeta.gradient} text-white flex items-center justify-center shrink-0`}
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

          <div className="relative w-full sm:w-72">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isBn ? 'এই ক্যাটাগরিতে খুঁজুন...' : 'Search in category...'}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-8 py-2 text-[13.5px] text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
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
  // Tools Hub Main Landing View (Search + Favorites + Recent + 6 Categories)
  // =========================================================================
  return (
    <div className="space-y-6 min-w-0">
      <SectionHeader
        moduleId="tools"
        title={t.modules.tools.title}
        subtitle={t.modules.tools.subtitle}
        action={
          <div className="relative w-full sm:w-80">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isBn
                  ? '৯১টি টুলস খুঁজুন (PDF, OCR, পাসপোর্ট, টেলিটক, বয়স...)'
                  : 'Search 91 tools (PDF, OCR, Teletalk, Passport, Age...)'
              }
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-10 pr-8 py-2.5 text-[13.5px] text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        }
      />

      {usingLocalFallback && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 p-3 text-[12.5px] text-amber-800 dark:text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            {isBn
              ? 'পছন্দের তালিকা ও প্রবেশপত্র তথ্য বর্তমানে ব্রাউজারে সংরক্ষিত হচ্ছে। Supabase-এ সিঙ্ক করতে 20270101000000_create_tools_hub.sql মাইগ্রেশনটি চালান।'
              : 'Favorites and Admit Card data are currently saved locally. Run 20270101000000_create_tools_hub.sql in Supabase to enable cloud sync.'}
          </span>
        </div>
      )}

      {normalizedQuery ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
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
                  ? 'অন্য কীওয়ার্ড দিয়ে চেষ্টা করুন, যেমন: "পাসপোর্ট", "PDF", "বিজয়", "OCR", "বেতন"।'
                  : 'Try another keyword like "PDF", "Passport", "OCR", "Bijoy", or "Salary".'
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
          {/* Favorites */}
          {favoriteToolDefs.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 text-amber-500" fill="currentColor" />
                <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {isBn ? 'পছন্দের টুলস (Favorites)' : 'Favorite Tools'}
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {favoriteToolDefs.map((tool) => renderToolCard(tool))}
              </div>
            </section>
          )}

          {/* Recent Tools */}
          {recentToolDefs.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {isBn ? 'সম্প্রতি ব্যবহৃত (Recent)' : 'Recent Tools'}
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {recentToolDefs.map((tool) => {
                  const Icon = getToolIcon(tool.id, tool.categoryId);
                  const catMeta = getCategoryMeta(tool.categoryId);
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => openTool(tool)}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-[13px] font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:border-blue-300 dark:hover:border-blue-500/50 transition-colors"
                    >
                      <Icon className={`h-4 w-4 ${catMeta.accentText}`} />
                      <span>{isBn ? tool.nameBn : tool.nameEn}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 6 Category Cards */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {isBn ? 'সকল ক্যাটাগরি (৬টি)' : 'All Categories (6)'}
              </h2>
              <span className="text-[12.5px] font-medium text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                {isBn
                  ? `মোট ${localizeDigits(TOOLS_CATALOG.length, language)}টি কার্যকর টুলস`
                  : `${TOOLS_CATALOG.length} tools available`}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {TOOL_CATEGORIES.map((category) => {
                const CatIcon = CATEGORY_ICONS[category.id];
                const count = getToolsByCategory(category.id).length;

                return (
                  <Card
                    key={category.id}
                    hoverable
                    padded={false}
                    className={category.accentBorder}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedCategory(category.id)}
                      className="w-full h-full text-left p-4 sm:p-5 flex flex-col justify-between gap-4 cursor-pointer"
                    >
                      <div className="flex items-start gap-3.5">
                        <div
                          className={`h-12 w-12 rounded-2xl bg-gradient-to-br ${category.gradient} text-white shadow-sm flex items-center justify-center shrink-0`}
                        >
                          <CatIcon className="h-6 w-6" strokeWidth={2} />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-[16.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
                            {isBn ? category.nameBn : category.nameEn}
                          </h3>
                          <p className="mt-1 text-[13px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                            {isBn ? category.descBn : category.descEn}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-700/70 text-[13px]">
                        <span className="font-semibold text-[#334155] dark:text-[#CBD5E1] tabular-nums">
                          {localizeDigits(count, language)} {isBn ? 'টি টুলস' : 'tools'}
                        </span>
                        <span className={`font-semibold ${category.accentText}`}>
                          {isBn ? 'টুলস দেখুন →' : 'Browse tools →'}
                        </span>
                      </div>
                    </button>
                  </Card>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
