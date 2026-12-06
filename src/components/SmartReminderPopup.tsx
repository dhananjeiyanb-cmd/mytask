import React from 'react';
import {
  Droplets,
  BellRing,
  CheckCircle2,
  Clock,
  SkipForward,
  X
} from 'lucide-react';
import { ActiveSmartPopup } from '../types';

interface SmartReminderPopupProps {
  popup: ActiveSmartPopup | null;
  onLogWaterAndClose: (amountMl: number) => void;
  onComplete: () => void;
  onSnooze: (minutes: number) => void;
  onSkipToday: () => void;
  onDismiss: () => void;
}

export const SmartReminderPopup: React.FC<SmartReminderPopupProps> = ({
  popup,
  onLogWaterAndClose,
  onComplete,
  onSnooze,
  onSkipToday,
  onDismiss
}) => {
  if (!popup) return null;

  const isWater = popup.category === 'WATER';
  const progressPct =
    isWater && popup.waterTargetMl
      ? Math.min(100, Math.round(((popup.waterConsumedMl || 0) / popup.waterTargetMl) * 100))
      : null;

  return (
    <div
      role="dialog"
      aria-live="assertive"
      aria-label={popup.title}
      className="fixed top-4 right-4 left-4 sm:left-auto sm:w-[400px] z-[60] animate-in fade-in slide-in-from-top-3 duration-200"
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Top Accent Strip */}
        <div className={`h-1 w-full ${isWater ? 'bg-sky-500' : 'bg-emerald-500'}`} />

        <div className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  isWater
                    ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400'
                    : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {isWater ? <Droplets className="w-5 h-5" /> : <BellRing className="w-5 h-5" />}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 tabular-nums">
                  {isWater ? 'Water Reminder' : 'Smart Reminder'} · {popup.scheduledTime}
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {popup.title}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {popup.message}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded shrink-0"
              aria-label="Dismiss reminder"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isWater && popup.waterTargetMl !== undefined && (
            <div className="mt-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
                <span className="text-slate-600 dark:text-slate-400">Daily Progress</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {(popup.waterConsumedMl || 0).toLocaleString()} /{' '}
                  {popup.waterTargetMl.toLocaleString()} ml ({progressPct}%)
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className="h-full bg-sky-500 rounded-full transition-all"
                  style={{ width: `${progressPct || 0}%` }}
                />
              </div>
            </div>
          )}

          {/* Primary Actions */}
          <div className="mt-3.5 flex flex-wrap gap-2">
            {isWater ? (
              <>
                <button
                  type="button"
                  onClick={() => onLogWaterAndClose(250)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold tabular-nums transition-colors"
                >
                  <Droplets className="w-3.5 h-3.5" />
                  +250 ml
                </button>
                <button
                  type="button"
                  onClick={() => onLogWaterAndClose(500)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-sky-500 hover:bg-slate-800 text-white text-xs font-semibold tabular-nums transition-colors"
                >
                  +500 ml
                </button>
                <button
                  type="button"
                  onClick={onComplete}
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Done
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onComplete}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Mark as Done
                </button>
                <button
                  type="button"
                  onClick={onSkipToday}
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Skip Today
                </button>
              </>
            )}
          </div>

          {/* Snooze Row + Next Reminder Footer */}
          <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slate-400 mr-0.5" />
              {[5, 10, 15].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onSnooze(mins)}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 tabular-nums"
                >
                  +{mins}m
                </button>
              ))}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {popup.nextReminderTime ? `Next: ${popup.nextReminderTime}` : (
                <button type="button" onClick={onDismiss} className="hover:underline">
                  Dismiss
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
