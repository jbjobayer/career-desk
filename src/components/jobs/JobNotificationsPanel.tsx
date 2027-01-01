import React, { useState } from 'react';
import { Bell, Check, ExternalLink, Settings2 } from 'lucide-react';
import type {
  JobNotification,
  JobNotificationPreferences,
  JobNotificationType,
  Language,
} from '../../types/career';
import { formatRelativeTimeBD } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { isSafeHttpUrl } from './circularConstants';

interface JobNotificationsPanelProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  notifications: JobNotification[];
  preferences: JobNotificationPreferences;
  onUpdatePreferences: (next: JobNotificationPreferences) => Promise<void>;
  onNotificationClick: (notification: JobNotification) => void;
}

const PREF_TOGGLES: {
  key: keyof JobNotificationPreferences;
  labelBn: string;
  labelEn: string;
}[] = [
  { key: 'newGovernment', labelBn: 'নতুন সরকারি চাকরি', labelEn: 'New Government Jobs' },
  { key: 'newBank', labelBn: 'নতুন ব্যাংক চাকরি', labelEn: 'New Bank Jobs' },
  { key: 'newPrivate', labelBn: 'নতুন বেসরকারি চাকরি', labelEn: 'New Private Jobs' },
  { key: 'deadlineSoon', labelBn: 'আবেদনের শেষ তারিখ কাছাকাছি', labelEn: 'Deadline Approaching' },
  { key: 'revisedCircular', labelBn: 'সংশোধিত বিজ্ঞপ্তি', labelEn: 'Revised Circular' },
  { key: 'examDate', labelBn: 'পরীক্ষার তারিখ প্রকাশ', labelEn: 'Exam Date Published' },
];

function notificationTypeBadge(type: JobNotificationType, language: Language): string {
  const map: Record<JobNotificationType, { bn: string; en: string }> = {
    new_government: { bn: 'সরকারি', en: 'Govt' },
    new_bank: { bn: 'ব্যাংক', en: 'Bank' },
    new_private: { bn: 'বেসরকারি', en: 'Private' },
    deadline_soon: { bn: 'শেষ তারিখ', en: 'Deadline' },
    revised_circular: { bn: 'সংশোধিত', en: 'Revised' },
    exam_date: { bn: 'পরীক্ষার তারিখ', en: 'Exam Date' },
  };
  return map[type]?.[language] ?? type;
}

export function JobNotificationsPanel({
  open,
  onClose,
  language,
  notifications,
  preferences,
  onUpdatePreferences,
  onNotificationClick,
}: JobNotificationsPanelProps) {
  const isBn = language === 'bn';
  const [showSettings, setShowSettings] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const handleToggle = async (key: keyof JobNotificationPreferences) => {
    setSavingKey(key);
    await onUpdatePreferences({
      ...preferences,
      [key]: !preferences[key],
    });
    setSavingKey(null);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isBn ? 'চাকরি নোটিফিকেশন ও সতর্কতা' : 'Job Circular Notifications'}
      maxWidth="max-w-xl"
      footer={
        <div className="flex items-center justify-between w-full">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowSettings((prev) => !prev)}
          >
            <Settings2 className="h-4 w-4" />
            <span>
              {showSettings
                ? isBn
                  ? 'নোটিফিকেশন তালিকা দেখুন'
                  : 'View Notifications'
                : isBn
                  ? 'নোটিফিকেশন সেটিংস'
                  : 'Notification Preferences'}
            </span>
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {isBn ? 'বন্ধ করুন' : 'Close'}
          </Button>
        </div>
      }
    >
      {showSettings ? (
        <div className="space-y-3">
          <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
            {isBn
              ? 'কোন ধরনের চাকরির আপডেট পেতে চান তা নিচ থেকে নির্বাচন করুন:'
              : 'Choose which automatic job updates you want to receive:'}
          </p>
          <div className="divide-y divide-[#E2E8F0] dark:divide-[#24324D] rounded-2xl border border-[#E2E8F0] dark:border-[#24324D] overflow-hidden">
            {PREF_TOGGLES.map((item) => {
              const active = preferences[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={savingKey === item.key}
                  onClick={() => void handleToggle(item.key)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 bg-white dark:bg-[#121B2E] hover:bg-[#F8FAFE] dark:hover:bg-[#19243A] transition-colors cursor-pointer text-left"
                >
                  <span className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {isBn ? item.labelBn : item.labelEn}
                  </span>
                  <span
                    className={`h-6 w-11 rounded-full p-0.5 transition-colors flex items-center ${
                      active
                        ? 'bg-[#059669] justify-end'
                        : 'bg-slate-300 dark:bg-slate-600 justify-start'
                    }`}
                  >
                    <span className="h-5 w-5 rounded-full bg-white shadow-xs flex items-center justify-center">
                      {active && <Check className="h-3 w-3 text-[#059669]" />}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : notifications.length === 0 ? (
        <div className="py-10 text-center space-y-2">
          <div className="h-11 w-11 rounded-2xl bg-[#EFF3FA] dark:bg-[#1A263D] mx-auto flex items-center justify-center text-[#2563EB] dark:text-blue-400">
            <Bell className="h-5 w-5" />
          </div>
          <p className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {isBn ? 'এখনো কোনো নতুন চাকরির নোটিফিকেশন নেই' : 'No job circular alerts yet'}
          </p>
          <p className="text-[12.5px] text-[#64748B] dark:text-[#94A3B8]">
            {isBn
              ? 'নতুন সরকারি, ব্যাংক বা বেসরকারি সার্কুলার প্রকাশিত হলে এখানে জানানো হবে।'
              : 'New govt, bank, private, revised, and deadline alerts will appear here.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E2E8F0] dark:divide-[#24324D] -mx-1">
          {notifications.map((notif) => (
            <div
              key={notif.id}
              onClick={() => onNotificationClick(notif)}
              className={`px-3.5 py-3 rounded-xl transition-colors cursor-pointer ${
                notif.isRead
                  ? 'opacity-75 hover:bg-[#F8FAFE] dark:hover:bg-[#19243A]'
                  : 'bg-blue-50/50 dark:bg-blue-950/25 hover:bg-blue-50 dark:hover:bg-blue-950/40'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#EFF3FA] text-[#1E3A8A] dark:bg-[#1E2E4A] dark:text-blue-300">
                  {notificationTypeBadge(notif.notificationType, language)}
                </span>
                <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {formatRelativeTimeBD(notif.createdAt, language)}
                </span>
              </div>
              <h4 className="mt-1.5 text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
                {notif.title}
              </h4>
              <p className="mt-0.5 text-[12.5px] text-[#475569] dark:text-[#CBD5E1]">
                {notif.message}
              </p>
              {isSafeHttpUrl(notif.targetUrl) && (
                <a
                  href={notif.targetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
                >
                  <span>{isBn ? 'মূল সার্কুলার দেখুন' : 'Open Circular'}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
