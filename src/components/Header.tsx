import React from 'react';
import {
  Search,
  Bell,
  Moon,
  Sun,
  Menu,
  Calendar,
  Settings,
  CheckSquare,
  Database,
  Clock
} from 'lucide-react';
import { Task, NotificationItem } from '../types';

interface HeaderProps {
  tasks?: Task[];
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  onOpenMobileSidebar?: () => void;
  onToggleSidebar?: () => void;
  onQuickAdd?: (categoryPreset?: string) => void;
  onOpenDailyWorking?: () => void;
  notifications?: NotificationItem[];
  unreadNotificationCount?: number;
  onOpenNotifications?: () => void;
  onToggleNotifications?: () => void;
  onOpenSettings?: () => void;
  onOpenMysqlModal?: () => void;
  onOpenGoogleCalendar?: () => void;
  onOpenGoogleTasks?: () => void;
  isDarkMode?: boolean;
  onToggleDarkMode?: () => void;
  onClearAllData?: () => void;
  onAddAllToDb?: () => void;
  onSelectTask?: (task: Task) => void;
}

export const Header: React.FC<HeaderProps> = ({
  searchQuery = '',
  onSearchChange = (_query: string) => {},
  onOpenMobileSidebar,
  onToggleSidebar,
  onOpenDailyWorking,
  notifications = [],
  unreadNotificationCount,
  onOpenNotifications,
  onToggleNotifications,
  onOpenSettings,
  onOpenMysqlModal,
  onOpenGoogleCalendar,
  onOpenGoogleTasks,
  isDarkMode = false,
  onToggleDarkMode = () => {},
}) => {
  const unreadCount =
    unreadNotificationCount !== undefined
      ? unreadNotificationCount
      : (notifications || []).filter(n => n && !n.isRead).length;

  const handleSidebarToggle = onToggleSidebar || onOpenMobileSidebar || (() => {});
  const handleNotifToggle = onOpenNotifications || onToggleNotifications || (() => {});

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0B0F1A]/95 backdrop-blur-md border-b border-[#ECEEF5] dark:border-slate-800/80 px-4 sm:px-6 lg:px-8 py-3 transition-colors">
      <div className="flex items-center justify-between gap-4">
        {/* Left: Mobile Sidebar Toggle + Clean Search */}
        <div className="flex items-center gap-3 flex-1 max-w-md">
          <button
            onClick={handleSidebarToggle}
            className="lg:hidden p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
            aria-label="Toggle menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search tasks, notes, contacts..."
              className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-[#F7F8FC] dark:bg-slate-900 border border-[#ECEEF5] dark:border-slate-800 rounded-xl text-[#1A1D2B] dark:text-slate-100 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]/40 transition-all"
            />
          </div>
        </div>

        {/* Right: Clean Utility Icons */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenDailyWorking && (
            <button
              onClick={onOpenDailyWorking}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#6C47FF] dark:text-indigo-300 bg-[#EEEBFF] dark:bg-indigo-950/60 hover:opacity-90 rounded-xl transition-opacity cursor-pointer whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Daily Working</span>
            </button>
          )}

          {onOpenGoogleCalendar && (
            <button
              onClick={onOpenGoogleCalendar}
              className="p-2 text-slate-500 dark:text-slate-400 hover:text-[#6C47FF] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              title="Google Calendar Reminders"
            >
              <Calendar className="w-4 h-4" />
            </button>
          )}

          {onOpenGoogleTasks && (
            <button
              onClick={onOpenGoogleTasks}
              className="p-2 text-slate-500 dark:text-slate-400 hover:text-[#6C47FF] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              title="Google Tasks Sync"
            >
              <CheckSquare className="w-4 h-4" />
            </button>
          )}

          {onOpenMysqlModal && (
            <button
              onClick={onOpenMysqlModal}
              className="p-2 text-slate-500 dark:text-slate-400 hover:text-[#6C47FF] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              title="AWS MySQL & phpMyAdmin Integration"
            >
              <Database className="w-4 h-4" />
            </button>
          )}

          {/* Notifications button visible below xl (on xl it sits in the right panel) */}
          <button
            onClick={handleNotifToggle}
            className="xl:hidden relative p-2 text-slate-500 dark:text-slate-400 hover:text-[#6C47FF] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            title="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 w-3.5 h-3.5 bg-rose-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          <button
            onClick={onToggleDarkMode}
            className="p-2 text-slate-500 dark:text-slate-400 hover:text-[#6C47FF] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          {onOpenSettings && (
            <button
              onClick={onOpenSettings}
              className="p-2 text-slate-500 dark:text-slate-400 hover:text-[#6C47FF] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              title="Settings & Data Management"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
