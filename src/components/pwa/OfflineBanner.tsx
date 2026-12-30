import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export function OfflineBanner() {
  const { language } = useApp();
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-amber-50 dark:bg-amber-500/15 border-b border-amber-200 dark:border-amber-500/30 px-4 sm:px-6 py-2 flex items-center justify-center gap-2 text-[13px] font-medium text-amber-900 dark:text-amber-200"
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>
        {language === 'bn'
          ? 'আপনি অফলাইনে আছেন। ইন্টারনেট চালু হলে ডেটা আবার সিঙ্ক হবে।'
          : 'You are offline. Reconnect to sync your data with the server.'}
      </span>
    </div>
  );
}
