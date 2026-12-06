import React, { useState, useEffect, useMemo } from 'react';
import { Bell, Clock, Play, Square, Calendar, Plus, PanelRightClose } from 'lucide-react';
import { Task, ViewMode } from '../types';
import { getTodayFormatted } from '../utils/taskUtils';
import { ActiveTimerState, formatMinutesToReadable, formatTime12h } from './DailyWorkingView';

interface RightSchedulePanelProps {
  tasks: Task[];
  unreadNotificationCount: number;
  activeTimer: ActiveTimerState | null;
  onOpenNotifications: () => void;
  onSelectTask: (task: Task) => void;
  onNavigateView: (view: ViewMode) => void;
  onQuickAdd: () => void;
  onHide?: () => void;
}

const PASTEL_CARDS = [
  'bg-[#FEF3D7] text-[#5C4818] dark:bg-amber-950/40 dark:text-amber-200',
  'bg-[#DCEEFF] text-[#1E3A5F] dark:bg-sky-950/40 dark:text-sky-200',
  'bg-[#FDE2E2] text-[#6B2127] dark:bg-rose-950/40 dark:text-rose-200',
  'bg-[#D9FCEB] text-[#154D37] dark:bg-emerald-950/40 dark:text-emerald-200',
];

export const RightSchedulePanel: React.FC<RightSchedulePanelProps> = ({
  tasks,
  unreadNotificationCount,
  activeTimer,
  onOpenNotifications,
  onSelectTask,
  onNavigateView,
  onQuickAdd,
  onHide
}) => {
  const today = getTodayFormatted();
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!activeTimer) {
      setElapsedSec(0);
      return;
    }
    const tick = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - new Date(activeTimer.startedAtIso).getTime()) / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeTimer]);

  const activeTask = useMemo(
    () => (activeTimer ? tasks.find(t => t.id === activeTimer.taskId) || null : null),
    [activeTimer, tasks]
  );

  // Build Today's Work & Schedule cards from real work sessions logged today + tasks due today
  const scheduleCards = useMemo(() => {
    const items: Array<{
      id: string;
      timeLabel: string;
      title: string;
      subtitle: string;
      badge?: string;
      task: Task;
    }> = [];

    // 1. Today's recorded daily work sessions
    tasks.forEach(task => {
      (task.workSessions || [])
        .filter(s => s.date === today)
        .forEach(s => {
          items.push({
            id: `sess-${s.id}`,
            timeLabel: `${formatTime12h(s.startTime)} - ${formatTime12h(s.endTime)}`,
            title: task.title,
            subtitle: s.remarks ? s.remarks : `${formatMinutesToReadable(s.durationMinutes)} logged`,
            badge: s.outcome === 'COMPLETED' ? 'Done' : s.outcome === 'PENDING' ? 'Pending' : formatMinutesToReadable(s.durationMinutes),
            task
          });
        });
    });

    // 2. Tasks scheduled/due today (exclude completed tasks so they stay in Completed tab only)
    const shownTaskIds = new Set(items.map(i => i.task.id));
    tasks
      .filter(t => !t.isArchived && t.status !== 'COMPLETED' && t.dueDate === today && !shownTaskIds.has(t.id))
      .slice(0, 4)
      .forEach(t => {
        items.push({
          id: `due-${t.id}`,
          timeLabel: `Due Today · ${t.priority}`,
          title: t.title,
          subtitle: t.assignedTo || t.subcategory || 'Scheduled',
          badge: 'Scheduled',
          task: t
        });
      });

    return items.slice(0, 6);
  }, [tasks, today]);

  const todayTotalMinutes = useMemo(() => {
    let mins = 0;
    tasks.forEach(t => {
      (t.workSessions || []).forEach(s => {
        if (s.date === today) mins += s.durationMinutes || 0;
      });
    });
    return mins;
  }, [tasks, today]);

  const activeCount = useMemo(
    () => tasks.filter(t => !t.isArchived && t.status !== 'COMPLETED' && t.status !== 'CANCELLED').length,
    [tasks]
  );

  const formattedClock = useMemo(() => {
    const h = Math.floor(elapsedSec / 3600);
    const m = Math.floor((elapsedSec % 3600) / 60);
    const s = elapsedSec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, [elapsedSec]);

  return (
    <aside className="hidden xl:flex w-80 shrink-0 bg-white dark:bg-[#0D121F] border-l border-[#ECEEF5] dark:border-slate-800/80 flex-col h-full overflow-y-auto custom-scrollbar p-6 space-y-6">
      {/* Top Right Utility Strip (Hide toggle + Notification + Counter Box) */}
      <div className="flex items-center justify-between gap-2">
        {onHide ? (
          <button
            type="button"
            onClick={onHide}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#1A1D2B] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            title="Hide Today's Working window"
            aria-label="Hide Today's Working window"
          >
            <PanelRightClose className="w-4 h-4" />
            <span>Hide</span>
          </button>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-2.5">
          <button
            onClick={onOpenNotifications}
            className="p-2.5 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer relative"
            title="Notifications & Reminders"
          >
            <Bell className="w-4 h-4" />
            {unreadNotificationCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center tabular-nums">
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            )}
          </button>

          <button
            onClick={() => onNavigateView('DAILY_WORKING')}
            className="h-10 min-w-10 px-3 rounded-xl bg-[#22C59B] hover:bg-[#1BB18A] text-white font-bold text-sm shadow-sm shadow-emerald-500/20 flex items-center justify-center transition-colors cursor-pointer tabular-nums"
            title={`${activeCount} active tasks — click to open Daily Working`}
          >
            {activeCount}
          </button>
        </div>
      </div>

      {/* Section Title */}
      <div className="flex items-center justify-between">
        <h2 className="text-[17px] font-bold text-[#1A1D2B] dark:text-slate-100 tracking-tight">
          Today&apos;s Working
        </h2>
        <span className="text-xs font-mono font-semibold text-[#6C47FF] dark:text-indigo-400 tabular-nums">
          {formatMinutesToReadable(todayTotalMinutes)}
        </span>
      </div>

      {/* Live Running Timer Card (if active) */}
      {activeTimer && (
        <div
          onClick={() => onNavigateView('DAILY_WORKING')}
          className="p-4 rounded-2xl bg-[#EEEBFF] dark:bg-indigo-950/60 text-[#2E1F7A] dark:text-indigo-100 space-y-2.5 cursor-pointer hover:opacity-95 transition-opacity"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold opacity-80">
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              Started {formatTime12h(activeTimer.startTimeHHMM)}
            </span>
            <span className="font-mono font-bold tabular-nums">{formattedClock}</span>
          </div>
          <div className="text-sm font-bold leading-snug line-clamp-2">
            {activeTask ? activeTask.title : activeTimer.taskId}
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/80 dark:bg-slate-900/70 text-[11px] font-semibold text-[#6C47FF] dark:text-indigo-300">
            <Square className="w-3 h-3 fill-current" />
            <span>Open Timer to Stop &amp; Log</span>
          </div>
        </div>
      )}

      {/* Pastel Schedule / Daily Work Cards (inspired by screenshot's pastel meeting cards) */}
      <div className="space-y-3.5 flex-1">
        {scheduleCards.length === 0 ? (
          <div className="space-y-3">
            <div
              onClick={() => onNavigateView('DAILY_WORKING')}
              className="p-4 rounded-2xl bg-[#FEF3D7] dark:bg-amber-950/40 text-[#5C4818] dark:text-amber-200 space-y-2 cursor-pointer hover:opacity-95 transition-opacity"
            >
              <div className="text-[11px] font-semibold opacity-75">Daily Time Tracker</div>
              <div className="text-sm font-bold">Start Daily Working Log</div>
              <p className="text-xs opacity-80 leading-relaxed">
                Record start &amp; end times for your tasks and keep pending remarks in one place.
              </p>
              <div className="pt-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 dark:bg-slate-900/60 text-[11px] font-semibold">
                  <Play className="w-3 h-3 fill-current" /> Open Daily Working
                </span>
              </div>
            </div>

            <div
              onClick={onQuickAdd}
              className="p-4 rounded-2xl bg-[#DCEEFF] dark:bg-sky-950/40 text-[#1E3A5F] dark:text-sky-200 space-y-2 cursor-pointer hover:opacity-95 transition-opacity"
            >
              <div className="text-[11px] font-semibold opacity-75">Fresh Workspace</div>
              <div className="text-sm font-bold">Add Your First Task</div>
              <p className="text-xs opacity-80 leading-relaxed">
                Every task you add automatically saves to your database and appears here on its scheduled day.
              </p>
              <div className="pt-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 dark:bg-slate-900/60 text-[11px] font-semibold">
                  <Plus className="w-3 h-3" /> Quick Add Task
                </span>
              </div>
            </div>
          </div>
        ) : (
          scheduleCards.map((item, idx) => (
            <div
              key={item.id}
              onClick={() => onSelectTask(item.task)}
              className={`p-4 rounded-2xl space-y-2.5 cursor-pointer hover:opacity-95 transition-opacity ${
                PASTEL_CARDS[idx % PASTEL_CARDS.length]
              }`}
            >
              <div className="text-[11px] font-semibold opacity-75 font-mono tabular-nums">
                {item.timeLabel}
              </div>
              <div className="text-sm font-bold leading-snug line-clamp-2">
                {item.title}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] opacity-80 truncate">{item.subtitle}</span>
                {item.badge && (
                  <span className="px-2.5 py-0.5 rounded-full bg-white/75 dark:bg-slate-900/60 text-[11px] font-semibold shrink-0">
                    {item.badge}
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Quick Footer Link */}
      <button
        onClick={() => onNavigateView('CALENDAR')}
        className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <Calendar className="w-3.5 h-3.5" />
        <span>Open Full Calendar</span>
      </button>
    </aside>
  );
};
