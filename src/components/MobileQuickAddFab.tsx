import React, { useState } from 'react';
import { Plus, X, Droplets, CheckSquare, BellRing } from 'lucide-react';

interface MobileQuickAddFabProps {
  glassSizeMl: number;
  todayWaterMl: number;
  waterTargetMl: number;
  onLogWater: (amountMl: number) => void;
  onAddTask: () => void;
  onAddReminder: () => void;
}

export const MobileQuickAddFab: React.FC<MobileQuickAddFabProps> = ({
  glassSizeMl,
  todayWaterMl,
  waterTargetMl,
  onLogWater,
  onAddTask,
  onAddReminder
}) => {
  const [open, setOpen] = useState(false);

  const handleAction = (fn: () => void) => {
    try {
      navigator.vibrate?.(15);
    } catch {}
    setOpen(false);
    fn();
  };

  return (
    <div className="lg:hidden no-print">
      {/* Backdrop when speed-dial is open */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/25 backdrop-blur-[1px]"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex flex-col items-end gap-2.5">
        {open && (
          <div className="flex flex-col items-end gap-2 mb-1">
            <button
              type="button"
              onClick={() => handleAction(() => onLogWater(glassSizeMl))}
              className="flex items-center gap-2.5 pl-3.5 pr-3 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 shadow-lg text-slate-900 dark:text-white active:scale-95 transition-transform cursor-pointer"
            >
              <div className="text-right">
                <div className="text-xs font-semibold leading-tight">
                  Log +{glassSizeMl} ml Water
                </div>
                <div className="text-[10px] text-sky-600 dark:text-sky-400 tabular-nums">
                  {todayWaterMl.toLocaleString()} / {waterTargetMl.toLocaleString()} ml
                </div>
              </div>
              <span className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-900/60 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
                <Droplets className="w-4 h-4" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleAction(onAddReminder)}
              className="flex items-center gap-2.5 pl-3.5 pr-3 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 shadow-lg text-slate-900 dark:text-white active:scale-95 transition-transform cursor-pointer"
            >
              <span className="text-xs font-semibold">New Reminder</span>
              <span className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleAction(onAddTask)}
              className="flex items-center gap-2.5 pl-3.5 pr-3 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 shadow-lg text-slate-900 dark:text-white active:scale-95 transition-transform cursor-pointer"
            >
              <span className="text-xs font-semibold">New Task</span>
              <span className="w-9 h-9 rounded-xl bg-[#EEEBFF] dark:bg-indigo-900/60 text-[#6C47FF] dark:text-indigo-300 flex items-center justify-center shrink-0">
                <CheckSquare className="w-4 h-4" />
              </span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            try {
              navigator.vibrate?.(10);
            } catch {}
            setOpen((v) => !v);
          }}
          aria-label={open ? 'Close quick add menu' : 'Quick add task or log water'}
          aria-expanded={open}
          className={`w-13 h-13 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-[#6C47FF]/30 active:scale-95 transition-all cursor-pointer ${
            open
              ? 'bg-slate-800 dark:bg-slate-700 rotate-90'
              : 'bg-[#6C47FF] hover:bg-[#5B38EE]'
          }`}
        >
          {open ? <X className="w-6 h-6" /> : <Plus className="w-6 h-6" />}
        </button>
      </div>
    </div>
  );
};
