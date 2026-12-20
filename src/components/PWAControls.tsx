import React, { useEffect, useState } from 'react';
import { Download, WifiOff, Share, CheckCircle2, RefreshCw, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { canInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (compact) return null;
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="w-3.5 h-3.5" />
        App installed
      </span>
    );
  }

  if (canInstall) {
    return (
      <button
        type="button"
        onClick={() => { void promptInstall(); }}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors'
            : 'inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors'
        }
        title="Install application to your device"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{compact ? 'Install App' : 'Install as App (PWA)'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowIOSGuide((v) => !v)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
        >
          <Share className="w-3.5 h-3.5" />
          <span>Install on iOS</span>
        </button>
        {showIOSGuide && (
          <div className="absolute right-0 mt-2 w-64 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg z-50 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-semibold text-slate-900 dark:text-white">Add to Home Screen</span>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="leading-relaxed">
              Tap the Safari Share icon, then choose <strong>Add to Home Screen</strong> to enable standalone app mode and notifications.
            </p>
          </div>
        )}
      </div>
    );
  }

  return null;
};

interface OfflineIndicatorProps {
  pendingCount?: number;
  isSyncing?: boolean;
  onRetrySync?: () => void;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
  pendingCount = 0,
  isSyncing = false,
  onRetrySync
}) => {
  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [showBackOnline, setShowBackOnline] = useState(false);

  useEffect(() => {
    let hideTimer: number | undefined;
    const onOnline = () => {
      setOnline(true);
      setShowBackOnline(true);
      hideTimer = window.setTimeout(() => setShowBackOnline(false), 3200);
    };
    const onOffline = () => {
      if (hideTimer) window.clearTimeout(hideTimer);
      setShowBackOnline(false);
      setOnline(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      if (hideTimer) window.clearTimeout(hideTimer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (online && !isSyncing && pendingCount === 0 && !showBackOnline) return null;

  const isRecovered = online && !isSyncing && pendingCount === 0 && showBackOnline;
  const isBusy = online && isSyncing;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`shrink-0 px-4 py-2 text-xs font-medium flex items-center justify-between gap-3 border-b transition-colors no-print ${
        isRecovered
          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-900/70 text-emerald-800 dark:text-emerald-200'
          : isBusy
          ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-900/70 text-indigo-800 dark:text-indigo-200'
          : 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-900/70 text-amber-900 dark:text-amber-200'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {isRecovered ? (
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        ) : isBusy ? (
          <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin text-[#6C47FF] dark:text-indigo-300" />
        ) : (
          <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
        )}
        <span className="truncate">
          {!online
            ? pendingCount > 0
              ? `Offline — ${pendingCount} ${pendingCount === 1 ? 'change' : 'changes'} saved locally`
              : 'Offline mode — changes save locally and sync automatically'
            : isBusy
            ? `Syncing ${pendingCount > 0 ? pendingCount : ''} queued ${pendingCount === 1 ? 'update' : 'updates'}...`
            : pendingCount > 0
            ? `${pendingCount} pending ${pendingCount === 1 ? 'update' : 'updates'} waiting to sync`
            : 'Back online — all changes synced'}
        </span>
      </div>

      {online && !isBusy && pendingCount > 0 && onRetrySync && (
        <button
          type="button"
          onClick={onRetrySync}
          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer transition-colors"
        >
          <RefreshCw className="w-3 h-3" />
          Sync now
        </button>
      )}
    </div>
  );
};
