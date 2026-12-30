import { useMemo, useState } from 'react';
import { Bookmark, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { localizeDigits } from '../../utils/formatters';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SegmentedControl } from '../ui/SegmentedControl';
import { EmptyState } from '../ui/EmptyState';
import { SampleNotice } from '../ui/SampleNotice';

export function KnowledgeBaseModule() {
  const { t, language, data, updateData } = useApp();
  const [filterMode, setFilterMode] = useState<'all' | 'bookmarked'>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(data.knowledgeArticles[0]?.id ?? '');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.knowledgeArticles.filter((art) => {
      if (filterMode === 'bookmarked' && !art.bookmarked) return false;
      if (!q) return true;
      return (
        art.title.toLowerCase().includes(q) ||
        art.topic.toLowerCase().includes(q) ||
        art.summary.toLowerCase().includes(q)
      );
    });
  }, [data.knowledgeArticles, filterMode, query]);

  const activeArticle =
    filtered.find((a) => a.id === selectedId) ?? filtered[0] ?? null;

  const toggleBookmark = (id: string) => {
    updateData((prev) => ({
      ...prev,
      knowledgeArticles: prev.knowledgeArticles.map((art) =>
        art.id === id ? { ...art, bookmarked: !art.bookmarked } : art,
      ),
    }));
  };

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="knowledge"
        title={t.modules.knowledge.title}
        subtitle={t.modules.knowledge.subtitle}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.search}
            className="pl-9"
          />
        </div>

        <SegmentedControl
          ariaLabel={t.common.filter}
          value={filterMode}
          onChange={setFilterMode}
          options={[
            { value: 'all', label: t.knowledge.allTopics, count: data.knowledgeArticles.length },
            {
              value: 'bookmarked',
              label: t.knowledge.bookmarkedOnly,
              count: data.knowledgeArticles.filter((a) => a.bookmarked).length,
            },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState title={t.knowledge.emptyTitle} description={t.common.noResultsDesc} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <Card padded={false} className="lg:col-span-5 divide-y divide-[#DDE4F0] dark:divide-[#273651] overflow-hidden min-w-0">
            {filtered.map((art) => {
              const selected = activeArticle?.id === art.id;
              return (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => setSelectedId(art.id)}
                  className={`w-full text-left px-4 sm:px-5 py-4 transition-colors duration-150 cursor-pointer ${
                    selected
                      ? 'bg-indigo-50 dark:bg-indigo-500/15'
                      : 'hover:bg-[#F5F8FD] dark:hover:bg-[#19243A]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3
                      className={`text-[15px] font-bold leading-[1.55] break-words ${
                        selected
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-[#0F172A] dark:text-[#F8FAFC]'
                      }`}
                    >
                      {art.title}
                    </h3>
                    {art.bookmarked && (
                      <Bookmark
                        className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5"
                        fill="currentColor"
                      />
                    )}
                  </div>
                  <p className="mt-1.5 text-[13.5px] text-[#334155] dark:text-[#CBD5E1] leading-[1.6]">
                    {art.summary}
                  </p>
                  <p className="mt-2 text-xs text-[#475569] dark:text-[#94A3B8]">
                    {art.topic} · {localizeDigits(art.readMinutes, language)} {t.knowledge.readTime}
                    {art.origin === 'sample' ? ` · ${t.common.sampleLabel}` : ''}
                  </p>
                </button>
              );
            })}
          </Card>

          {activeArticle && (
            <Card className="lg:col-span-7 space-y-4 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 pb-4 border-b border-[#DDE4F0] dark:border-[#273651]">
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[#475569] dark:text-[#94A3B8]">
                    {activeArticle.topic} · {localizeDigits(activeArticle.readMinutes, language)}{' '}
                    {t.knowledge.readTime}
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] text-balance">
                    {activeArticle.title}
                  </h2>
                </div>
                <Button
                  variant={activeArticle.bookmarked ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => toggleBookmark(activeArticle.id)}
                >
                  <Bookmark
                    className="h-3.5 w-3.5"
                    fill={activeArticle.bookmarked ? 'currentColor' : 'none'}
                  />
                  <span>
                    {activeArticle.bookmarked ? t.knowledge.bookmarked : t.knowledge.bookmark}
                  </span>
                </Button>
              </div>

              <div className="text-[14.5px] text-[#1E293B] dark:text-[#E2E8F0] leading-[1.8] whitespace-pre-line">
                {activeArticle.content}
              </div>
            </Card>
          )}
        </div>
      )}

      <SampleNotice hasSampleItems={data.knowledgeArticles.some((a) => a.origin === 'sample')} />
    </div>
  );
}
