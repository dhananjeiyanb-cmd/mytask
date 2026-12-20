import React from 'react';
import { Star, Droplets, Inbox, Sparkles, Menu } from 'lucide-react';
import { HabitSubTab, ViewMode } from '../types';

interface MobileBottomNavProps {
  currentView: ViewMode;
  habitSubTab: HabitSubTab;
  pendingTasksCount?: number;
  brainCampusCount?: number;
  waterPct?: number;
  onNavigateToday: () => void;
  onNavigateWater: () => void;
  onNavigateTasks: () => void;
  onNavigateBrainCampus: () => void;
  onOpenMore: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentView,
  habitSubTab,
  pendingTasksCount = 0,
  brainCampusCount = 0,
  waterPct = 0,
  onNavigateToday,
  onNavigateWater,
  onNavigateTasks,
  onNavigateBrainCampus,
  onOpenMore
}) => {
  const isToday = currentView === 'DASHBOARD';
  const isWater = currentView === 'HABIT_TRACKER' && habitSubTab === 'WATER';
  const isTasks = currentView === 'MY_TASKS';
  const isBrain = currentView === 'INNOVATION_HUB';

  const items: Array<{
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    badge?: string;
    onClick: () => void;
  }> = [
    {
      id: 'today',
      label: 'Today',
      icon: Star,
      active: isToday,
      onClick: onNavigateToday
    },
    {
      id: 'water',
      label: 'Water',
      icon: Droplets,
      active: isWater,
      badge: waterPct > 0 ? `${Math.min(waterPct, 999)}%` : undefined,
      onClick: onNavigateWater
    },
    {
      id: 'tasks',
      label: 'Tasks',
      icon: Inbox,
      active: isTasks,
      badge: pendingTasksCount > 0 ? (pendingTasksCount > 99 ? '99+' : String(pendingTasksCount)) : undefined,
      onClick: onNavigateTasks
    },
    {
      id: 'brain',
      label: 'Brain',
      icon: Sparkles,
      active: isBrain,
      badge: brainCampusCount > 0 ? (brainCampusCount > 99 ? '99+' : String(brainCampusCount)) : undefined,
      onClick: onNavigateBrainCampus
    },
    {
      id: 'more',
      label: 'More',
      icon: Menu,
      active: !isToday && !isWater && !isTasks && !isBrain,
      onClick: onOpenMore
    }
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#0F1420]/95 backdrop-blur-md border-t border-[#ECEEF5] dark:border-slate-800 pb-[env(safe-area-inset-bottom)] no-print shadow-[0_-4px_20px_rgba(15,23,42,0.06)] dark:shadow-[0_-4px_20px_rgba(0,0,0,0.35)]"
    >
      <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer active:scale-95 ${
                item.active
                  ? 'text-[#6C47FF] dark:text-indigo-300 font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {item.active && (
                <span className="absolute top-0 w-8 h-[3px] rounded-b-full bg-[#6C47FF] dark:bg-indigo-400" />
              )}
              <span className="relative">
                <Icon
                  className={`w-5 h-5 ${
                    item.id === 'water' && item.active
                      ? 'text-sky-600 dark:text-sky-400'
                      : ''
                  }`}
                />
                {item.badge && (
                  <span
                    className={`absolute -top-1.5 -right-3 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums leading-none ${
                      item.id === 'water'
                        ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/80 dark:text-sky-200'
                        : 'bg-[#EEEBFF] text-[#6C47FF] dark:bg-indigo-900/80 dark:text-indigo-200'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </span>
              <span className="leading-none truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
