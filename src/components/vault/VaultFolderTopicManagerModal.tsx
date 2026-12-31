import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Edit3,
  FolderLock,
  FolderPlus,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useVault } from '../../context/VaultContext';
import type { VaultFolderItem, VaultTopicItem } from '../../types/career';
import { localizeDigits } from '../../utils/formatters';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';

interface VaultFolderTopicManagerModalProps {
  open: boolean;
  onClose: () => void;
  initialFolderId?: string;
}

export function VaultFolderTopicManagerModal({
  open,
  onClose,
  initialFolderId = '',
}: VaultFolderTopicManagerModalProps) {
  const { language } = useApp();
  const isBn = language === 'bn';
  const {
    folders,
    topics,
    items,
    attachments,
    addFolder,
    renameFolder,
    removeFolder,
    addTopic,
    renameTopic,
    removeTopic,
    seedStarterFolders,
  } = useVault();

  const [newFolderName, setNewFolderName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');

  const [selectedFolderForTopic, setSelectedFolderForTopic] = useState<string>(
    initialFolderId || folders[0]?.id || '',
  );
  const [newTopicName, setNewTopicName] = useState('');
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [editingTopicName, setEditingTopicName] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<
    | { type: 'folder'; item: VaultFolderItem; itemCount: number; fileCount: number }
    | { type: 'topic'; item: VaultTopicItem; itemCount: number; fileCount: number }
    | null
  >(null);

  const activeFolderId = useMemo(() => {
    if (selectedFolderForTopic && folders.some((f) => f.id === selectedFolderForTopic)) {
      return selectedFolderForTopic;
    }
    if (initialFolderId && folders.some((f) => f.id === initialFolderId)) {
      return initialFolderId;
    }
    return folders[0]?.id ?? '';
  }, [selectedFolderForTopic, initialFolderId, folders]);

  const filteredTopics = useMemo(
    () => topics.filter((tp) => tp.folderId === activeFolderId),
    [topics, activeFolderId],
  );

  const getFolderStats = (folderId: string) => {
    const list = items.filter((item) => item.folderId === folderId);
    const ids = new Set(list.map((item) => item.id));
    const fileCount = attachments.filter(
      (att) => att.folderId === folderId || ids.has(att.itemId),
    ).length;
    return { itemCount: list.length, fileCount };
  };

  const getTopicStats = (topicId: string) => {
    const list = items.filter((item) => item.topicId === topicId);
    const ids = new Set(list.map((item) => item.id));
    const fileCount = attachments.filter(
      (att) => att.topicId === topicId || ids.has(att.itemId),
    ).length;
    return { itemCount: list.length, fileCount };
  };

  const handleAddFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFolderName.trim();
    if (!cleaned || busy) return;
    setBusy(true);
    setError(null);
    try {
      const created = await addFolder(cleaned);
      setNewFolderName('');
      setSelectedFolderForTopic(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create category.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveFolderRename = async (id: string) => {
    const cleaned = editingFolderName.trim();
    if (!cleaned || busy) return;
    setBusy(true);
    setError(null);
    try {
      await renameFolder(id, cleaned);
      setEditingFolderId(null);
      setEditingFolderName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename category.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTopicName.trim();
    if (!cleaned || !activeFolderId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await addTopic(activeFolderId, cleaned);
      setNewTopicName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create topic.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTopicRename = async (id: string) => {
    const cleaned = editingTopicName.trim();
    if (!cleaned || busy) return;
    setBusy(true);
    setError(null);
    try {
      await renameTopic(id, cleaned);
      setEditingTopicId(null);
      setEditingTopicName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename topic.');
    } finally {
      setBusy(false);
    }
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDelete || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (confirmDelete.type === 'folder') {
        await removeFolder(confirmDelete.item.id);
      } else {
        await removeTopic(confirmDelete.item.id);
      }
      setConfirmDelete(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSeedStarters = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await seedStarterFolders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add starter categories.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isBn ? 'বিভাগ ও টপিক পরিচালনা' : 'Manage Categories & Topics'}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}

        {confirmDelete && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/35 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-[13.5px] text-amber-950 dark:text-amber-100">
                <p className="font-bold">
                  {confirmDelete.type === 'folder'
                    ? isBn
                      ? `"${confirmDelete.item.name}" বিভাগটি মুছে ফেলতে চান?`
                      : `Delete category "${confirmDelete.item.name}"?`
                    : isBn
                      ? `"${confirmDelete.item.name}" টপিকটি মুছে ফেলতে চান?`
                      : `Delete topic "${confirmDelete.item.name}"?`}
                </p>
                {confirmDelete.itemCount > 0 || confirmDelete.fileCount > 0 ? (
                  <p className="leading-[1.6]">
                    {isBn
                      ? `সতর্কতা: এখানে ${localizeDigits(confirmDelete.itemCount, language)}টি তথ্য এবং ${localizeDigits(confirmDelete.fileCount, language)}টি সংযুক্ত ফাইল রয়েছে! মুছে ফেললে সেগুলো "সাধারণ" তালিকায় থেকে যাবে।`
                      : `Warning: This contains ${confirmDelete.itemCount} record(s) and ${confirmDelete.fileCount} attachment(s). Deleting will unlink them into General.`}
                  </p>
                ) : (
                  <p className="leading-[1.6]">
                    {isBn
                      ? 'এই কাজটি সম্পন্ন করলে আর ফিরিয়ে আনা যাবে না।'
                      : 'This action cannot be undone.'}
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => setConfirmDelete(null)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button variant="danger" size="sm" disabled={busy} onClick={() => void executeConfirmedDelete()}>
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{isBn ? 'হ্যাঁ, মুছে ফেলুন' : 'Yes, Delete'}</span>
              </Button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Categories / Folders */}
          <div className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-[#F8FAFE] dark:bg-[#0F172A]/60 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FolderLock className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <h4 className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {isBn ? 'বিভাগসমূহ (Categories)' : 'Categories'}
                </h4>
                <span className="text-xs font-mono px-1.5 py-0.5 rounded-md bg-[#E2E8F0] dark:bg-[#1B2740] text-[#334155] dark:text-[#CBD5E1]">
                  {localizeDigits(folders.length, language)}
                </span>
              </div>

              {folders.length === 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSeedStarters()}
                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{isBn ? 'ডিফল্ট যোগ করুন' : 'Add defaults'}</span>
                </button>
              )}
            </div>

            <form onSubmit={handleAddFolder} className="flex items-center gap-2">
              <Input
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={isBn ? 'যেমন: NID, সনদপত্র, সিভি…' : 'e.g. NID, Certificates…'}
                className="h-9 min-h-[36px] text-[13px]"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!newFolderName.trim() || busy}
                className="h-9 shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isBn ? 'যোগ' : 'Add'}</span>
              </Button>
            </form>

            <div className="space-y-1.5 max-h-[280px] overflow-y-auto pr-1">
              {folders.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4 text-center">
                  {isBn ? 'এখনো কোনো বিভাগ তৈরি হয়নি।' : 'No categories created yet.'}
                </p>
              ) : (
                folders.map((folder) => {
                  const stats = getFolderStats(folder.id);
                  const isEditing = editingFolderId === folder.id;
                  const isSelected = activeFolderId === folder.id;

                  return (
                    <div
                      key={folder.id}
                      onClick={() => {
                        if (!isEditing) setSelectedFolderForTopic(folder.id);
                      }}
                      className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-500/15'
                          : 'border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#131C2E] hover:border-sky-300'
                      } cursor-pointer`}
                    >
                      {isEditing ? (
                        <div
                          className="flex items-center gap-1.5 flex-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Input
                            value={editingFolderName}
                            onChange={(e) => setEditingFolderName(e.target.value)}
                            className="h-8 min-h-[32px] text-[13px]"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveFolderRename(folder.id)}
                            className="h-8 w-8 rounded-lg bg-emerald-600 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                            aria-label="Save"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingFolderId(null)}
                            className="h-8 w-8 rounded-lg bg-[#E2E8F0] dark:bg-[#1B2740] inline-flex items-center justify-center shrink-0 cursor-pointer"
                            aria-label="Cancel"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="min-w-0 flex-1">
                            <div className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                              {folder.name}
                            </div>
                            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
                              {isBn
                                ? `${localizeDigits(stats.itemCount, language)} তথ্য · ${localizeDigits(stats.fileCount, language)} ফাইল`
                                : `${stats.itemCount} items · ${stats.fileCount} files`}
                            </div>
                          </div>
                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFolderId(folder.id);
                                setEditingFolderName(folder.name);
                              }}
                              aria-label={isBn ? 'সম্পাদনা' : 'Edit'}
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#475569] dark:text-[#CBD5E1] hover:bg-[#E2E8F0] dark:hover:bg-[#1B2740] cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  type: 'folder',
                                  item: folder,
                                  itemCount: stats.itemCount,
                                  fileCount: stats.fileCount,
                                })
                              }
                              aria-label={isBn ? 'মুছুন' : 'Delete'}
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Topics under selected Category */}
          <div className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-[#F8FAFE] dark:bg-[#0F172A]/60 p-3.5 space-y-3">
            <div className="flex items-center gap-2">
              <FolderPlus className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h4 className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {isBn ? 'উপ-টপিকসমূহ (Topics)' : 'Topics'}
              </h4>
              <span className="text-xs font-mono px-1.5 py-0.5 rounded-md bg-[#E2E8F0] dark:bg-[#1B2740] text-[#334155] dark:text-[#CBD5E1]">
                {localizeDigits(filteredTopics.length, language)}
              </span>
            </div>

            <Select
              value={activeFolderId}
              onChange={(e) => setSelectedFolderForTopic(e.target.value)}
              disabled={folders.length === 0}
              className="h-9 min-h-[36px] text-[13px]"
            >
              {folders.length === 0 ? (
                <option value="">
                  {isBn ? 'প্রথমে বিভাগ তৈরি করুন' : 'Create a category first'}
                </option>
              ) : (
                folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))
              )}
            </Select>

            <form onSubmit={handleAddTopic} className="flex items-center gap-2">
              <Input
                value={newTopicName}
                onChange={(e) => setNewTopicName(e.target.value)}
                disabled={!activeFolderId}
                placeholder={isBn ? 'যেমন: SSC সনদ, পাসপোর্ট কপি…' : 'e.g. SSC Certificate, Passport…'}
                className="h-9 min-h-[36px] text-[13px]"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!newTopicName.trim() || !activeFolderId || busy}
                className="h-9 shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isBn ? 'যোগ' : 'Add'}</span>
              </Button>
            </form>

            <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-1">
              {!activeFolderId ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4 text-center">
                  {isBn ? 'বাম দিক থেকে বিভাগ তৈরি বা নির্বাচন করুন।' : 'Select a category on the left.'}
                </p>
              ) : filteredTopics.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4 text-center">
                  {isBn ? 'এই বিভাগে এখনো কোনো টপিক নেই।' : 'No topics in this category yet.'}
                </p>
              ) : (
                filteredTopics.map((tp) => {
                  const stats = getTopicStats(tp.id);
                  const isEditing = editingTopicId === tp.id;

                  return (
                    <div
                      key={tp.id}
                      className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-white dark:bg-[#131C2E] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      {isEditing ? (
                        <div className="flex items-center gap-1.5 flex-1">
                          <Input
                            value={editingTopicName}
                            onChange={(e) => setEditingTopicName(e.target.value)}
                            className="h-8 min-h-[32px] text-[13px]"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveTopicRename(tp.id)}
                            className="h-8 w-8 rounded-lg bg-emerald-600 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                            aria-label="Save"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTopicId(null)}
                            className="h-8 w-8 rounded-lg bg-[#E2E8F0] dark:bg-[#1B2740] inline-flex items-center justify-center shrink-0 cursor-pointer"
                            aria-label="Cancel"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="min-w-0 flex-1">
                            <div className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                              {tp.name}
                            </div>
                            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] font-mono tabular-nums">
                              {isBn
                                ? `${localizeDigits(stats.itemCount, language)} তথ্য · ${localizeDigits(stats.fileCount, language)} ফাইল`
                                : `${stats.itemCount} items · ${stats.fileCount} files`}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTopicId(tp.id);
                                setEditingTopicName(tp.name);
                              }}
                              aria-label={isBn ? 'সম্পাদনা' : 'Edit'}
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#475569] dark:text-[#CBD5E1] hover:bg-[#E2E8F0] dark:hover:bg-[#1B2740] cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  type: 'topic',
                                  item: tp,
                                  itemCount: stats.itemCount,
                                  fileCount: stats.fileCount,
                                })
                              }
                              aria-label={isBn ? 'মুছুন' : 'Delete'}
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            {isBn ? 'সম্পন্ন' : 'Done'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
