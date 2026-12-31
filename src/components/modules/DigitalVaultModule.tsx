import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CalendarClock,
  Download,
  Edit3,
  Eye,
  FileText,
  FolderCog,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useVault } from '../../context/VaultContext';
import type { NoteType, VaultAttachment, VaultItem } from '../../types/career';
import { formatDateBD, getDaysRemaining, localizeDigits } from '../../utils/formatters';
import { htmlToPlainText } from '../../utils/richText';
import { formatFileSize } from '../../services/noteAttachmentsService';
import {
  createVaultAttachmentSignedUrl,
  downloadVaultAttachment,
  toViewerAttachment,
} from '../../services/vaultService';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { EmptyState } from '../ui/EmptyState';
import { AddVaultItemModal } from '../vault/AddVaultItemModal';
import { VaultItemDetailModal } from '../vault/VaultItemDetailModal';
import { VaultFolderTopicManagerModal } from '../vault/VaultFolderTopicManagerModal';
import { PdfViewerModal } from '../notes/PdfViewerModal';
import { ImageViewerModal } from '../notes/ImageViewerModal';

export function DigitalVaultModule() {
  const { t, language } = useApp();
  const isBn = language === 'bn';
  const {
    folders,
    topics,
    items,
    attachments,
    attachmentCounts,
    imageThumbUrls,
    isLoading,
    error,
    refreshVault,
    saveItem,
    removeItem,
    setAttachmentThumbUrl,
  } = useVault();

  // Filters & sorting
  const [query, setQuery] = useState('');
  const [filterFolderId, setFilterFolderId] = useState<string>('all');
  const [filterTopicId, setFilterTopicId] = useState<string>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');

  // Modals state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [managerModalOpen, setManagerModalOpen] = useState(false);
  const [detailState, setDetailState] = useState<{
    itemId: string;
    mode: 'read' | 'edit';
  } | null>(null);

  // Fullscreen File Viewers
  const [viewerAttachment, setViewerAttachment] = useState<VaultAttachment | null>(null);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const [openingItemId, setOpeningItemId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<VaultItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const folderNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of folders) map.set(f.id, f.name);
    return map;
  }, [folders]);

  const topicNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const tp of topics) map.set(tp.id, tp.name);
    return map;
  }, [topics]);

  const attachmentsByItemId = useMemo(() => {
    const map = new Map<string, VaultAttachment[]>();
    for (const att of attachments) {
      const list = map.get(att.itemId);
      if (list) {
        list.push(att);
      } else {
        map.set(att.itemId, [att]);
      }
    }
    return map;
  }, [attachments]);

  const filterTopics = useMemo(() => {
    if (filterFolderId === 'all') return topics;
    return topics.filter((tp) => tp.folderId === filterFolderId);
  }, [topics, filterFolderId]);

  const resolveItemType = (item: VaultItem, itemAtts: VaultAttachment[]): NoteType => {
    if (item.itemType === 'pdf' || item.itemType === 'image') return item.itemType;
    const primary = itemAtts[0];
    if (primary?.fileType === 'application/pdf') return 'pdf';
    if (primary?.fileType.startsWith('image/')) return 'image';
    return 'text';
  };

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((item) => {
      if (filterFolderId !== 'all' && item.folderId !== filterFolderId) return false;
      if (filterTopicId !== 'all' && item.topicId !== filterTopicId) return false;
      if (onlyFavorites && !item.isFavorite) return false;
      if (!q) return true;

      const folderName = item.folderId ? folderNameMap.get(item.folderId) ?? '' : '';
      const topicName = item.topicId ? topicNameMap.get(item.topicId) ?? '' : '';
      const itemAtts = attachmentsByItemId.get(item.id) ?? [];
      const fileNames = itemAtts.map((a) => a.fileName).join(' ');
      const hay =
        `${item.title} ${item.content} ${item.category} ${folderName} ${topicName} ${fileNames}`.toLowerCase();
      return hay.includes(q);
    });

    return [...list].sort((a, b) => {
      const aFav = Boolean(a.isFavorite);
      const bFav = Boolean(b.isFavorite);
      if (aFav !== bFav) return aFav ? -1 : 1;
      return sortOrder === 'newest'
        ? b.createdAt.localeCompare(a.createdAt)
        : a.createdAt.localeCompare(b.createdAt);
    });
  }, [
    items,
    query,
    filterFolderId,
    filterTopicId,
    onlyFavorites,
    sortOrder,
    folderNameMap,
    topicNameMap,
    attachmentsByItemId,
  ]);

  const activeDetailItem = useMemo(
    () => (detailState ? items.find((i) => i.id === detailState.itemId) ?? null : null),
    [detailState, items],
  );

  const activeDetailAttachments = useMemo(() => {
    if (!activeDetailItem) return [];
    return attachmentsByItemId.get(activeDetailItem.id) ?? [];
  }, [activeDetailItem, attachmentsByItemId]);

  const viewerNoteAttachment = useMemo(
    () => (viewerAttachment ? toViewerAttachment(viewerAttachment) : null),
    [viewerAttachment],
  );

  const handleOpenAttachmentViewer = async (attachment: VaultAttachment, sourceItemId?: string) => {
    setActionError(null);
    setOpeningItemId(sourceItemId ?? attachment.itemId);
    const res = await createVaultAttachmentSignedUrl(attachment.storagePath, language);
    setOpeningItemId(null);

    if (res.error || !res.data) {
      setActionError(
        res.error ?? (isBn ? 'ফাইলটি খোলা যায়নি।' : 'Could not open this file.'),
      );
      return;
    }

    if (attachment.fileType.startsWith('image/')) {
      setAttachmentThumbUrl(attachment.storagePath, res.data);
    }
    setViewerAttachment(attachment);
    setViewerUrl(res.data);
  };

  const handleOpenCard = (
    item: VaultItem,
    primaryAtt: VaultAttachment | null,
    resolvedType: NoteType,
  ) => {
    if ((resolvedType === 'pdf' || resolvedType === 'image') && primaryAtt) {
      void handleOpenAttachmentViewer(primaryAtt, item.id);
      return;
    }
    setDetailState({ itemId: item.id, mode: 'read' });
  };

  const handleDownloadAttachment = async (
    attachment: Pick<VaultAttachment, 'id' | 'storagePath' | 'fileName'>,
  ) => {
    setActionError(null);
    setDownloadingId(attachment.id);
    const res = await downloadVaultAttachment(attachment, language);
    setDownloadingId(null);
    if (res.error) {
      setActionError(res.error);
    }
  };

  const handleToggleFavorite = async (item: VaultItem) => {
    setActionError(null);
    try {
      await saveItem(item.id, { isFavorite: !item.isFavorite });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update favourite.');
    }
  };

  const handleConfirmDeleteItem = async () => {
    if (!deleteTarget || deleteBusy) return;
    setDeleteBusy(true);
    setActionError(null);
    try {
      const targetId = deleteTarget.id;
      await removeItem(targetId);
      if (detailState?.itemId === targetId) {
        setDetailState(null);
      }
      if (viewerAttachment?.itemId === targetId) {
        setViewerAttachment(null);
        setViewerUrl(null);
      }
      setDeleteTarget(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete item.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="vault"
        title={t.modules.vault.title}
        subtitle={t.modules.vault.subtitle}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setManagerModalOpen(true)}
              disabled={isLoading || Boolean(error)}
            >
              <FolderCog className="h-4 w-4" />
              <span>{isBn ? 'বিভাগ ও টপিক' : 'Categories & Topics'}</span>
            </Button>
            <Button
              variant="primary"
              onClick={() => setAddModalOpen(true)}
              disabled={isLoading || Boolean(error)}
            >
              <Plus className="h-4 w-4" />
              <span>{isBn ? '+ তথ্য যুক্ত করুন' : '+ Add Info'}</span>
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <Card className="py-14 flex flex-col items-center justify-center gap-3 text-sm text-[#334155] dark:text-[#CBD5E1]">
          <Loader2 className="h-6 w-6 animate-spin text-sky-600 dark:text-sky-400" />
          <span>
            {isBn
              ? 'Supabase থেকে আপনার প্রয়োজনীয় তথ্য ও ফাইল লোড হচ্ছে…'
              : 'Loading your important info and files from Supabase…'}
          </span>
        </Card>
      ) : error ? (
        <Card className="space-y-3 border-rose-200 dark:border-rose-500/35 bg-rose-50/60 dark:bg-rose-950/20">
          <div className="flex items-start gap-2.5 text-sm text-rose-800 dark:text-rose-200">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <div className="space-y-1 min-w-0">
              <p className="font-bold">
                {isBn ? 'আমার প্রয়োজনীয় তথ্য লোড করা যায়নি' : 'Unable to load My Important Info'}
              </p>
              <p className="break-words text-[13.5px] leading-relaxed">{error}</p>
            </div>
          </div>
          <div>
            <Button variant="secondary" size="sm" onClick={() => void refreshVault()}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</span>
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {/* Top Filter Bar: Category Dropdown, Topic Dropdown, Search, Favourites, Date Sort */}
          <Card className="p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
              <div className="lg:col-span-3">
                <Select
                  value={filterFolderId}
                  onChange={(e) => {
                    setFilterFolderId(e.target.value);
                    setFilterTopicId('all');
                  }}
                  aria-label={isBn ? 'বিভাগ নির্বাচন' : 'Select Category'}
                  className="h-10 min-h-[40px] text-[13.5px]"
                >
                  <option value="all">{isBn ? 'সব বিভাগ (All Categories)' : 'All Categories'}</option>
                  {folders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="lg:col-span-3">
                <Select
                  value={filterTopicId}
                  onChange={(e) => setFilterTopicId(e.target.value)}
                  aria-label={isBn ? 'টপিক নির্বাচন' : 'Select Topic'}
                  className="h-10 min-h-[40px] text-[13.5px]"
                >
                  <option value="all">{isBn ? 'সব টপিক (All Topics)' : 'All Topics'}</option>
                  {filterTopics.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="lg:col-span-4 relative">
                <Search className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    isBn
                      ? 'তথ্য, শিরোনাম বা ফাইলের নাম দিয়ে খুঁজুন…'
                      : 'Search title, details, or file names…'
                  }
                  className="pl-9 h-10 min-h-[40px] text-[13.5px]"
                />
              </div>

              <div className="lg:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOnlyFavorites((v) => !v)}
                  title={isBn ? 'শুধু প্রিয় তথ্য' : 'Only Favourites'}
                  className={`h-10 px-3 rounded-xl border inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
                    onlyFavorites
                      ? 'border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                      : 'border-[#CBD5E1] dark:border-[#334666] text-[#334155] dark:text-[#CBD5E1]'
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${onlyFavorites ? 'fill-amber-500 text-amber-500' : ''}`} />
                  <span className="hidden xl:inline">{isBn ? 'প্রিয়' : 'Starred'}</span>
                </button>

                <Select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
                  aria-label={isBn ? 'তারিখ অনুযায়ী সাজান' : 'Sort by date'}
                  className="h-10 min-h-[40px] text-xs px-2.5"
                >
                  <option value="newest">{isBn ? 'নতুন আগে' : 'Newest'}</option>
                  <option value="oldest">{isBn ? 'পুরনো আগে' : 'Oldest'}</option>
                </Select>
              </div>
            </div>

            {/* Active filter status summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569] dark:text-[#94A3B8]">
              <span>
                {isBn
                  ? `মোট ${localizeDigits(filteredItems.length, language)}টি তথ্য প্রদর্শিত হচ্ছে`
                  : `Showing ${filteredItems.length} item${filteredItems.length === 1 ? '' : 's'}`}
              </span>

              {(filterFolderId !== 'all' || filterTopicId !== 'all' || onlyFavorites || query.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterFolderId('all');
                    setFilterTopicId('all');
                    setOnlyFavorites(false);
                    setQuery('');
                  }}
                  className="inline-flex items-center gap-1 text-[#2563EB] dark:text-[#60A5FA] font-semibold hover:underline cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{isBn ? 'ফিল্টার রিসেট করুন' : 'Reset Filters'}</span>
                </button>
              )}
            </div>
          </Card>

          {actionError && (
            <div className="flex items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-950/35 px-4 py-3 text-[13px] text-rose-800 dark:text-rose-200">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{actionError}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionError(null)}
                aria-label={isBn ? 'বন্ধ করুন' : 'Dismiss'}
                className="p-0.5 hover:opacity-75 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Items Card Grid */}
          {filteredItems.length === 0 ? (
            <Card className="py-6">
              <EmptyState
                title={
                  items.length === 0
                    ? t.vault.emptyTitle
                    : isBn
                      ? 'এই ফিল্টার অনুযায়ী কোনো তথ্য পাওয়া যায়নি'
                      : 'No items match your filters'
                }
                description={
                  items.length === 0
                    ? t.vault.emptyDesc
                    : isBn
                      ? 'বিভাগ, টপিক বা সার্চ শব্দ পরিবর্তন করে দেখুন।'
                      : 'Try changing the category, topic, or search query.'
                }
                actionLabel={isBn ? '+ তথ্য যুক্ত করুন' : '+ Add Info'}
                onAction={() => setAddModalOpen(true)}
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredItems.map((item) => {
                const itemAtts = attachmentsByItemId.get(item.id) ?? [];
                const primaryAtt = itemAtts[0] ?? null;
                const resolvedType = resolveItemType(item, itemAtts);
                const folderName = item.folderId ? folderNameMap.get(item.folderId) : '';
                const topicName = item.topicId ? topicNameMap.get(item.topicId) : '';
                const isFav = Boolean(item.isFavorite);
                const totalFiles = attachmentCounts[item.id] ?? itemAtts.length;
                const snippet = item.content || htmlToPlainText(item.contentHtml ?? '') || '';
                const thumbUrl =
                  resolvedType === 'image' && primaryAtt
                    ? imageThumbUrls[primaryAtt.storagePath]
                    : undefined;
                const isOpening = openingItemId === item.id;

                const expiryDays = item.expiryDate ? getDaysRemaining(item.expiryDate) : null;
                const isExpiredOrSoon = expiryDays !== null && expiryDays <= 30;

                const typeBadgeClass =
                  resolvedType === 'pdf'
                    ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                    : resolvedType === 'image'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                      : 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30';

                const typeLabel =
                  resolvedType === 'pdf'
                    ? 'PDF'
                    : resolvedType === 'image'
                      ? 'Image'
                      : 'Text';

                const cardTitle =
                  item.title.trim() ||
                  primaryAtt?.fileName ||
                  (isBn ? 'শিরোনামহীন তথ্য' : 'Untitled Info');

                return (
                  <Card
                    key={item.id}
                    padded={false}
                    className="flex flex-col overflow-hidden hover:border-[#93C5FD] dark:hover:border-[#3B527A] transition-all"
                  >
                    {/* Top strip: Type Badge + Extra files count + Favourite Star */}
                    <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-[11px] font-bold tracking-wide ${typeBadgeClass}`}
                        >
                          {resolvedType === 'pdf' ? (
                            <FileText className="h-3 w-3" />
                          ) : resolvedType === 'image' ? (
                            <ImageIcon className="h-3 w-3" />
                          ) : (
                            <BookOpen className="h-3 w-3" />
                          )}
                          <span>{typeLabel}</span>
                        </span>

                        {totalFiles > 1 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#475569] dark:text-[#94A3B8]">
                            <Paperclip className="h-3 w-3" />
                            {localizeDigits(totalFiles, language)}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleToggleFavorite(item)}
                        aria-label={isFav ? 'Unfavourite' : 'Favourite'}
                        className="h-8 w-8 rounded-lg inline-flex items-center justify-center hover:bg-[#F1F5F9] dark:hover:bg-[#1B2740] transition-colors cursor-pointer"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            isFav
                              ? 'fill-amber-500 text-amber-500'
                              : 'text-[#64748B] dark:text-[#94A3B8]'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Visual Preview Area */}
                    <div
                      onClick={() => handleOpenCard(item, primaryAtt, resolvedType)}
                      className="px-4 pb-3 flex-1 space-y-2.5 cursor-pointer group"
                    >
                      {resolvedType === 'image' && primaryAtt ? (
                        <div className="h-36 rounded-xl overflow-hidden bg-[#F1F5F9] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#273651] flex items-center justify-center">
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={cardTitle}
                              loading="lazy"
                              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                            />
                          ) : (
                            <ImageIcon className="h-8 w-8 text-emerald-500 opacity-70" />
                          )}
                        </div>
                      ) : resolvedType === 'pdf' && primaryAtt ? (
                        <div className="rounded-xl bg-[#FFF5F5] dark:bg-rose-950/20 border border-rose-200/80 dark:border-rose-500/25 p-3 flex items-center gap-3">
                          <span className="h-11 w-11 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex flex-col items-center justify-center shrink-0">
                            <FileText className="h-5 w-5" />
                            <span className="text-[8.5px] font-bold leading-none mt-0.5">PDF</span>
                          </span>
                          <div className="min-w-0 flex-1 text-xs">
                            <div className="font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                              {primaryAtt.fileName}
                            </div>
                            <div className="mt-0.5 text-[#475569] dark:text-[#94A3B8] font-mono tabular-nums">
                              {formatFileSize(primaryAtt.fileSize, language)}
                              {primaryAtt.pageCount
                                ? isBn
                                  ? ` · ${localizeDigits(primaryAtt.pageCount, language)} পৃষ্ঠা`
                                  : ` · ${primaryAtt.pageCount} pages`
                                : ''}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-xl bg-[#F8FAFE] dark:bg-[#0F172A]/60 border border-[#E2E8F0] dark:border-[#273651] p-3 min-h-[76px]">
                          <p className="text-[13px] text-[#334155] dark:text-[#CBD5E1] line-clamp-3 leading-[1.65]">
                            {snippet ||
                              (isBn
                                ? 'বিস্তারিত পড়তে পড়ুন বাটনে ক্লিক করুন।'
                                : 'Click Open / Read to view full info.')}
                          </p>
                        </div>
                      )}

                      <h3 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45] line-clamp-2 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                        {cardTitle}
                      </h3>

                      {/* Category & Topic badges */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                        <span className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium truncate max-w-[160px]">
                          {folderName || item.category || (isBn ? 'সাধারণ' : 'General')}
                        </span>
                        {topicName && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 font-medium truncate max-w-[160px]">
                            {topicName}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 shrink-0" />
                          <span>{formatDateBD(item.createdAt.slice(0, 10), language)}</span>
                        </span>

                        {item.expiryDate && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${
                              isExpiredOrSoon
                                ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                                : 'bg-slate-50 text-[#475569] border-[#E2E8F0] dark:bg-[#131C2E] dark:text-[#94A3B8] dark:border-[#273651]'
                            }`}
                          >
                            <CalendarClock className="h-3 w-3 shrink-0" />
                            <span>
                              {isBn ? 'মেয়াদ:' : 'Exp:'} {formatDateBD(item.expiryDate, language)}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card Footer Action Buttons */}
                    <div className="px-4 py-3 bg-[#F8FAFC] dark:bg-[#0F172A]/80 border-t border-[#DDE4F0] dark:border-[#273651] flex items-center justify-between gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={isOpening}
                        onClick={() => handleOpenCard(item, primaryAtt, resolvedType)}
                        className="h-8.5 px-3 text-[12.5px]"
                      >
                        {isOpening ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                        <span>{isBn ? 'পড়ুন' : 'Open / Read'}</span>
                      </Button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailState({ itemId: item.id, mode: 'edit' })}
                          title={isBn ? 'সম্পাদনা (Edit)' : 'Edit'}
                          aria-label={isBn ? 'সম্পাদনা' : 'Edit'}
                          className="h-8.5 w-8.5 rounded-lg border border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#131C2E] text-[#334155] dark:text-[#CBD5E1] hover:border-[#3B82F6] hover:text-[#2563EB] inline-flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>

                        {primaryAtt && (
                          <button
                            type="button"
                            disabled={downloadingId === primaryAtt.id}
                            onClick={() => void handleDownloadAttachment(primaryAtt)}
                            title={isBn ? 'ডাউনলোড' : 'Download'}
                            aria-label={isBn ? 'ডাউনলোড' : 'Download'}
                            className="h-8.5 w-8.5 rounded-lg border border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#131C2E] text-[#334155] dark:text-[#CBD5E1] hover:border-emerald-500 hover:text-emerald-600 inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {downloadingId === primaryAtt.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Download className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          title={isBn ? 'মুছুন' : 'Delete'}
                          aria-label={isBn ? 'মুছুন' : 'Delete'}
                          className="h-8.5 w-8.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/25 inline-flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* + Add Important Info Modal */}
      <AddVaultItemModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        defaultFolderId={filterFolderId}
        defaultTopicId={filterTopicId}
      />

      {/* Category & Topic Manager Modal */}
      <VaultFolderTopicManagerModal
        open={managerModalOpen}
        onClose={() => setManagerModalOpen(false)}
        initialFolderId={filterFolderId !== 'all' ? filterFolderId : ''}
      />

      {/* Open / Read / Edit Item Modal */}
      <VaultItemDetailModal
        open={Boolean(activeDetailItem)}
        item={activeDetailItem}
        initialMode={detailState?.mode ?? 'read'}
        itemAttachments={activeDetailAttachments}
        onClose={() => setDetailState(null)}
        onOpenAttachment={(att) => void handleOpenAttachmentViewer(att)}
        onDownloadAttachment={(att) => void handleDownloadAttachment(att)}
        onRequestDeleteItem={(itemToDelete) => setDeleteTarget(itemToDelete)}
      />

      {/* Continuous Scroll Full-Screen PDF Reader */}
      <PdfViewerModal
        open={viewerNoteAttachment?.fileType === 'application/pdf'}
        attachment={viewerNoteAttachment}
        signedUrl={viewerUrl}
        onClose={() => {
          setViewerAttachment(null);
          setViewerUrl(null);
        }}
        onDownload={(att) =>
          void handleDownloadAttachment({
            id: att.id,
            storagePath: att.storagePath,
            fileName: att.fileName,
          })
        }
        isDownloading={Boolean(viewerAttachment && downloadingId === viewerAttachment.id)}
      />

      {/* Full-Screen Zoomable Image Viewer */}
      <ImageViewerModal
        open={Boolean(viewerNoteAttachment && viewerNoteAttachment.fileType.startsWith('image/'))}
        attachment={viewerNoteAttachment}
        signedUrl={viewerUrl}
        onClose={() => {
          setViewerAttachment(null);
          setViewerUrl(null);
        }}
        onDownload={(att) =>
          void handleDownloadAttachment({
            id: att.id,
            storagePath: att.storagePath,
            fileName: att.fileName,
          })
        }
        isDownloading={Boolean(viewerAttachment && downloadingId === viewerAttachment.id)}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleteBusy) setDeleteTarget(null);
        }}
        title={isBn ? 'তথ্য মুছে ফেলার নিশ্চিতকরণ' : 'Confirm Delete Item'}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-[14px] text-[#334155] dark:text-[#CBD5E1] leading-[1.65]">
            {isBn
              ? `আপনি কি নিশ্চিতভাবে "${deleteTarget?.title || 'এই তথ্যটি'}" এবং এর সাথে যুক্ত ফাইলগুলো স্থায়ীভাবে মুছে ফেলতে চান? এই কাজটি আর ফিরিয়ে আনা যাবে না।`
              : `Are you sure you want to permanently delete "${deleteTarget?.title || 'this item'}" and any attached files? This action cannot be undone.`}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              disabled={deleteBusy}
              onClick={() => setDeleteTarget(null)}
            >
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              variant="danger"
              disabled={deleteBusy}
              onClick={() => void handleConfirmDeleteItem()}
            >
              {deleteBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{isBn ? 'হ্যাঁ, মুছে ফেলুন' : 'Delete'}</span>
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
