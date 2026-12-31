import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useApp } from './AppContext';
import { useAuth } from './AuthContext';
import type {
  VaultAttachment,
  VaultFolderItem,
  VaultItem,
  VaultTopicItem,
} from '../types/career';
import {
  createVaultAttachmentSignedUrlsBatch,
  createVaultFolder,
  createVaultItemRecord,
  createVaultTopic,
  deleteAllVaultAttachments,
  deleteVaultFolder,
  deleteVaultItemRecord,
  deleteVaultTopic,
  fetchAllVaultData,
  formatVaultError,
  syncVaultAttachmentsForItem,
  syncVaultAttachmentsForTopicRename,
  updateVaultFolder,
  updateVaultItemRecord,
  updateVaultTopic,
  type CreateVaultItemInput,
  type UpdateVaultItemInput,
} from '../services/vaultService';

interface VaultContextValue {
  folders: VaultFolderItem[];
  topics: VaultTopicItem[];
  items: VaultItem[];
  attachments: VaultAttachment[];
  attachmentCounts: Record<string, number>;
  imageThumbUrls: Record<string, string>;
  isLoading: boolean;
  error: string | null;
  refreshVault: () => Promise<void>;
  addFolder: (name: string) => Promise<VaultFolderItem>;
  renameFolder: (id: string, name: string) => Promise<VaultFolderItem>;
  removeFolder: (id: string) => Promise<void>;
  addTopic: (folderId: string, name: string) => Promise<VaultTopicItem>;
  renameTopic: (id: string, name: string) => Promise<VaultTopicItem>;
  removeTopic: (id: string) => Promise<void>;
  addItem: (input: CreateVaultItemInput) => Promise<VaultItem>;
  saveItem: (itemId: string, patch: UpdateVaultItemInput) => Promise<VaultItem>;
  removeItem: (itemId: string) => Promise<void>;
  upsertAttachmentLocal: (attachment: VaultAttachment, thumbUrl?: string) => void;
  removeAttachmentLocal: (attachmentId: string, storagePath?: string) => void;
  setAttachmentThumbUrl: (storagePath: string, signedUrl: string) => void;
  seedStarterFolders: () => Promise<void>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

const STARTER_FOLDERS_BN = [
  'জাতীয় পরিচয়পত্র (NID) ও জন্ম নিবন্ধন',
  'শিক্ষাগত সনদ ও মার্কশিট',
  'সিভি / বায়োডাটা',
  'ব্যাংক, পাসপোর্ট ও অন্যান্য',
];

const STARTER_FOLDERS_EN = [
  'NID & Identity',
  'Certificates & Transcripts',
  'CV / Resume',
  'Bank, Passport & Other',
];

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const { language } = useApp();
  const { user, isConfigured } = useAuth();
  const [folders, setFolders] = useState<VaultFolderItem[]>([]);
  const [topics, setTopics] = useState<VaultTopicItem[]>([]);
  const [items, setItems] = useState<VaultItem[]>([]);
  const [attachments, setAttachments] = useState<VaultAttachment[]>([]);
  const [imageThumbUrls, setImageThumbUrls] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadThumbUrls = useCallback(
    async (list: VaultAttachment[]) => {
      const imagePaths = list
        .filter((att) => att.fileType.startsWith('image/') && Boolean(att.storagePath))
        .map((att) => att.storagePath);
      if (imagePaths.length === 0) {
        setImageThumbUrls({});
        return;
      }
      const urls = await createVaultAttachmentSignedUrlsBatch(imagePaths, language);
      setImageThumbUrls((prev) => ({ ...prev, ...urls }));
    },
    [language],
  );

  const refreshVault = useCallback(async () => {
    if (!user?.id || !isConfigured) {
      setFolders([]);
      setTopics([]);
      setItems([]);
      setAttachments([]);
      setImageThumbUrls({});
      setError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchAllVaultData(user.id, language);
      setFolders(data.folders);
      setTopics(data.topics);
      setItems(data.items);
      setAttachments(data.attachments);
      void loadThumbUrls(data.attachments);
    } catch (err) {
      setError(formatVaultError(err, language));
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, isConfigured, language, loadThumbUrls]);

  useEffect(() => {
    void refreshVault();
  }, [refreshVault]);

  const attachmentCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const att of attachments) {
      counts[att.itemId] = (counts[att.itemId] ?? 0) + 1;
    }
    return counts;
  }, [attachments]);

  const addFolder = useCallback(
    async (name: string) => {
      if (!user?.id) throw new Error('Not signed in');
      const created = await createVaultFolder(user.id, name, language);
      setFolders((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      return created;
    },
    [user?.id, language],
  );

  const renameFolder = useCallback(
    async (id: string, name: string) => {
      if (!user?.id) throw new Error('Not signed in');
      const updated = await updateVaultFolder(user.id, id, name, language);
      setFolders((prev) =>
        prev.map((f) => (f.id === id ? updated : f)).sort((a, b) => a.name.localeCompare(b.name)),
      );
      return updated;
    },
    [user?.id, language],
  );

  const removeFolder = useCallback(
    async (id: string) => {
      if (!user?.id) throw new Error('Not signed in');
      await deleteVaultFolder(user.id, id, language);
      const removedTopicIds = new Set(topics.filter((t) => t.folderId === id).map((t) => t.id));
      setFolders((prev) => prev.filter((f) => f.id !== id));
      setTopics((prev) => prev.filter((t) => t.folderId !== id));
      setItems((prev) =>
        prev.map((item) =>
          item.folderId === id ? { ...item, folderId: null, topicId: null } : item,
        ),
      );
      setAttachments((prev) =>
        prev.map((att) =>
          att.folderId === id || removedTopicIds.has(att.topicId)
            ? { ...att, folderId: null, topicId: 'general', topicLabel: 'সাধারণ' }
            : att,
        ),
      );
    },
    [user?.id, language, topics],
  );

  const addTopic = useCallback(
    async (folderId: string, name: string) => {
      if (!user?.id) throw new Error('Not signed in');
      const created = await createVaultTopic(user.id, folderId, name, language);
      setTopics((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      return created;
    },
    [user?.id, language],
  );

  const renameTopic = useCallback(
    async (id: string, name: string) => {
      if (!user?.id) throw new Error('Not signed in');
      const updated = await updateVaultTopic(user.id, id, name, language);
      setTopics((prev) =>
        prev.map((t) => (t.id === id ? updated : t)).sort((a, b) => a.name.localeCompare(b.name)),
      );
      setAttachments((prev) =>
        prev.map((att) => (att.topicId === id ? { ...att, topicLabel: updated.name } : att)),
      );
      void syncVaultAttachmentsForTopicRename(user.id, id, updated.name, language);
      return updated;
    },
    [user?.id, language],
  );

  const removeTopic = useCallback(
    async (id: string) => {
      if (!user?.id) throw new Error('Not signed in');
      await deleteVaultTopic(user.id, id, language);
      setTopics((prev) => prev.filter((t) => t.id !== id));
      setItems((prev) => prev.map((item) => (item.topicId === id ? { ...item, topicId: null } : item)));
      setAttachments((prev) =>
        prev.map((att) =>
          att.topicId === id ? { ...att, topicId: 'general', topicLabel: 'সাধারণ' } : att,
        ),
      );
    },
    [user?.id, language],
  );

  const addItem = useCallback(
    async (input: CreateVaultItemInput) => {
      if (!user?.id) throw new Error('Not signed in');
      const created = await createVaultItemRecord(user.id, input, language);
      setItems((prev) => [created, ...prev]);
      return created;
    },
    [user?.id, language],
  );

  const saveItem = useCallback(
    async (itemId: string, patch: UpdateVaultItemInput) => {
      if (!user?.id) throw new Error('Not signed in');
      const updated = await updateVaultItemRecord(user.id, itemId, patch, language);
      setItems((prev) => prev.map((item) => (item.id === itemId ? updated : item)));

      if (patch.folderId !== undefined || patch.topicId !== undefined) {
        const nextFolderId =
          patch.folderId !== undefined ? patch.folderId : updated.folderId ?? null;
        const nextTopicId =
          patch.topicId !== undefined ? patch.topicId : updated.topicId ?? null;
        const matchedTopic = nextTopicId ? topics.find((tp) => tp.id === nextTopicId) : undefined;
        const resolvedTopicId = nextTopicId || 'general';
        const resolvedTopicLabel = matchedTopic?.name ?? (language === 'bn' ? 'সাধারণ' : 'General');

        setAttachments((prev) =>
          prev.map((att) =>
            att.itemId === itemId
              ? {
                  ...att,
                  folderId: nextFolderId,
                  topicId: resolvedTopicId,
                  topicLabel: resolvedTopicLabel,
                }
              : att,
          ),
        );
        void syncVaultAttachmentsForItem(
          user.id,
          itemId,
          {
            folderId: nextFolderId,
            topicId: resolvedTopicId,
            topicLabel: resolvedTopicLabel,
          },
          language,
        );
      }

      return updated;
    },
    [user?.id, language, topics],
  );

  const removeItem = useCallback(
    async (itemId: string) => {
      if (!user?.id) throw new Error('Not signed in');
      const hadAttachments = attachments.some((att) => att.itemId === itemId);
      await deleteVaultItemRecord(user.id, itemId, language);
      setItems((prev) => prev.filter((item) => item.id !== itemId));
      setAttachments((prev) => prev.filter((att) => att.itemId !== itemId));
      if (hadAttachments) {
        void deleteAllVaultAttachments(user.id, itemId, language);
      }
    },
    [user?.id, language, attachments],
  );

  const upsertAttachmentLocal = useCallback((attachment: VaultAttachment, thumbUrl?: string) => {
    setAttachments((prev) => {
      const exists = prev.some((item) => item.id === attachment.id);
      if (exists) {
        return prev.map((item) => (item.id === attachment.id ? attachment : item));
      }
      return [attachment, ...prev];
    });
    if (thumbUrl) {
      setImageThumbUrls((prev) => ({ ...prev, [attachment.storagePath]: thumbUrl }));
    }
  }, []);

  const removeAttachmentLocal = useCallback((attachmentId: string, storagePath?: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== attachmentId));
    if (storagePath) {
      setImageThumbUrls((prev) => {
        const next = { ...prev };
        delete next[storagePath];
        return next;
      });
    }
  }, []);

  const setAttachmentThumbUrl = useCallback((storagePath: string, signedUrl: string) => {
    setImageThumbUrls((prev) =>
      prev[storagePath] === signedUrl ? prev : { ...prev, [storagePath]: signedUrl },
    );
  }, []);

  const seedStarterFolders = useCallback(async () => {
    if (!user?.id) return;
    const names = language === 'bn' ? STARTER_FOLDERS_BN : STARTER_FOLDERS_EN;
    for (const name of names) {
      if (folders.some((f) => f.name.toLowerCase() === name.toLowerCase())) continue;
      try {
        const created = await createVaultFolder(user.id, name, language);
        setFolders((prev) =>
          [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
        );
      } catch {
        // Skip duplicate or transient errors
      }
    }
  }, [user?.id, language, folders]);

  const value = useMemo<VaultContextValue>(
    () => ({
      folders,
      topics,
      items,
      attachments,
      attachmentCounts,
      imageThumbUrls,
      isLoading,
      error,
      refreshVault,
      addFolder,
      renameFolder,
      removeFolder,
      addTopic,
      renameTopic,
      removeTopic,
      addItem,
      saveItem,
      removeItem,
      upsertAttachmentLocal,
      removeAttachmentLocal,
      setAttachmentThumbUrl,
      seedStarterFolders,
    }),
    [
      folders,
      topics,
      items,
      attachments,
      attachmentCounts,
      imageThumbUrls,
      isLoading,
      error,
      refreshVault,
      addFolder,
      renameFolder,
      removeFolder,
      addTopic,
      renameTopic,
      removeTopic,
      addItem,
      saveItem,
      removeItem,
      upsertAttachmentLocal,
      removeAttachmentLocal,
      setAttachmentThumbUrl,
      seedStarterFolders,
    ],
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used inside VaultProvider');
  return ctx;
}
