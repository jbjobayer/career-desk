import React, { useMemo, useState } from 'react';
import { FileText, FolderLock, Plus, Search, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { VaultCategory, VaultDocument } from '../../types/career';
import { createRecordId } from '../../services/careerService';
import { formatDateBD } from '../../utils/formatters';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Field, Input, Select, Textarea } from '../ui/Input';
import { SegmentedControl } from '../ui/SegmentedControl';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { SampleNotice } from '../ui/SampleNotice';

const CATEGORIES: VaultCategory[] = [
  'resume',
  'certificate',
  'transcript',
  'identity',
  'offer_letter',
  'other',
];

function categoryIconStyle(category: VaultCategory): string {
  switch (category) {
    case 'resume':
      return 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400';
    case 'certificate':
      return 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400';
    case 'transcript':
      return 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400';
    case 'identity':
      return 'bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400';
    case 'offer_letter':
      return 'bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-400';
    default:
      return 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400';
  }
}

export function DigitalVaultModule() {
  const { t, language, data, updateData } = useApp();
  const [categoryFilter, setCategoryFilter] = useState<'all' | VaultCategory>('all');
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<VaultCategory>('resume');
  const [fileType, setFileType] = useState('PDF');
  const [fileSize, setFileSize] = useState('500 KB');
  const [issuedDate, setIssuedDate] = useState('2026-12-30');
  const [expiryDate, setExpiryDate] = useState('');
  const [notes, setNotes] = useState('');

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.vaultDocuments.filter((doc) => {
      if (categoryFilter !== 'all' && doc.category !== categoryFilter) return false;
      if (!q) return true;
      return doc.name.toLowerCase().includes(q) || (doc.notes ?? '').toLowerCase().includes(q);
    });
  }, [data.vaultDocuments, categoryFilter, query]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const now = new Date().toISOString();
    const doc: VaultDocument = {
      id: createRecordId('doc'),
      origin: 'user',
      name: name.trim(),
      category,
      fileType: fileType.trim() || 'PDF',
      fileSize: fileSize.trim() || '—',
      issuedDate,
      expiryDate: expiryDate || undefined,
      notes: notes.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    updateData((prev) => ({ ...prev, vaultDocuments: [doc, ...prev.vaultDocuments] }));
    setName('');
    setExpiryDate('');
    setNotes('');
    setModalOpen(false);
  };

  const handleDelete = (id: string) => {
    updateData((prev) => ({
      ...prev,
      vaultDocuments: prev.vaultDocuments.filter((doc) => doc.id !== id),
    }));
  };

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="vault"
        title={t.modules.vault.title}
        subtitle={t.modules.vault.subtitle}
        action={
          <Button variant="primary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            <span>{t.vault.addDocument}</span>
          </Button>
        }
      />

      <p className="text-[13px] text-[#334155] dark:text-[#CBD5E1] leading-[1.6]">
        {t.vault.previewNotice}
      </p>

      <div className="flex flex-col gap-3 min-w-0">
        <div className="relative w-full md:w-72">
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
          ariaLabel={t.common.category}
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={[
            { value: 'all' as const, label: t.common.all, count: data.vaultDocuments.length },
            ...CATEGORIES.map((cat) => ({
              value: cat,
              label: t.vaultCategories[cat],
              count: data.vaultDocuments.filter((d) => d.category === cat).length,
            })),
          ]}
        />
      </div>

      <Card padded={false} className="overflow-hidden">
        {filteredDocs.length === 0 ? (
          <EmptyState
            icon={<FolderLock className="h-5 w-5" />}
            title={data.vaultDocuments.length === 0 ? t.vault.emptyTitle : t.common.noResults}
            description={
              data.vaultDocuments.length === 0 ? t.vault.emptyDesc : t.common.noResultsDesc
            }
            actionLabel={t.vault.addDocument}
            onAction={() => setModalOpen(true)}
          />
        ) : (
          <div className="divide-y divide-[#DDE4F0] dark:divide-[#273651]">
            {filteredDocs.map((doc) => (
              <div
                key={doc.id}
                className="flex items-start justify-between gap-3 sm:gap-4 px-4 sm:px-5 py-4 hover:bg-[#F5F8FD] dark:hover:bg-[#19243A] transition-colors duration-150 min-w-0"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div
                    className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${categoryIconStyle(
                      doc.category,
                    )}`}
                  >
                    <FileText className="h-[18px] w-[18px]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.55] break-all sm:break-words">
                      {doc.name}
                    </p>
                    <p className="mt-1 text-[13px] text-[#334155] dark:text-[#CBD5E1] flex flex-wrap items-center gap-x-2 gap-y-1 leading-[1.5]">
                      <span>{t.vaultCategories[doc.category]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {doc.fileType} / {doc.fileSize}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatDateBD(doc.issuedDate, language)}
                      </span>
                      {doc.expiryDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums font-medium text-amber-700 dark:text-amber-300">
                            {t.vault.expiryDate}: {formatDateBD(doc.expiryDate, language)}
                          </span>
                        </>
                      )}
                      {doc.origin === 'sample' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#475569] dark:text-[#94A3B8]">
                            {t.common.sampleLabel}
                          </span>
                        </>
                      )}
                    </p>
                    {doc.notes && (
                      <p className="mt-1.5 text-[13px] text-[#475569] dark:text-[#94A3B8] leading-[1.6]">
                        {doc.notes}
                      </p>
                    )}
                  </div>
                </div>

                <Button
                  variant="danger"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  onClick={() => handleDelete(doc.id)}
                  aria-label={t.common.delete}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <SampleNotice hasSampleItems={data.vaultDocuments.some((d) => d.origin === 'sample')} />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={t.vault.addDocument}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button variant="primary" type="submit" form="vault-form">
              {t.common.save}
            </Button>
          </>
        }
      >
        <form id="vault-form" onSubmit={handleAdd} className="space-y-4">
          <Field htmlFor="doc-name" label={t.vault.documentName}>
            <Input
              id="doc-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Resume_2027.pdf"
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field htmlFor="doc-category" label={t.common.category}>
              <Select
                id="doc-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as VaultCategory)}
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {t.vaultCategories[cat]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field htmlFor="doc-type" label={t.vault.fileType}>
              <Input
                id="doc-type"
                value={fileType}
                onChange={(e) => setFileType(e.target.value)}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field htmlFor="doc-size" label={t.vault.fileSize}>
              <Input
                id="doc-size"
                value={fileSize}
                onChange={(e) => setFileSize(e.target.value)}
              />
            </Field>
            <Field htmlFor="doc-issued" label={t.vault.issuedDate}>
              <Input
                id="doc-issued"
                type="date"
                value={issuedDate}
                onChange={(e) => setIssuedDate(e.target.value)}
              />
            </Field>
            <Field htmlFor="doc-expiry" label={t.vault.expiryDate}>
              <Input
                id="doc-expiry"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
              />
            </Field>
          </div>
          <Field htmlFor="doc-notes" label={t.common.notes}>
            <Textarea
              id="doc-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
