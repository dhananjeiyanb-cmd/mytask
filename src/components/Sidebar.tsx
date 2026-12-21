import React, { useState } from 'react';
import {
  Inbox,
  Star,
  Calendar,
  Clock,
  FileText,
  BellRing,
  BarChart3,
  Plus,
  X,
  Droplets,
  PanelLeftClose,
  PanelLeftOpen,
  Users,
  Wallet
} from 'lucide-react';
import { ViewMode, MainCategory, Task } from '../types';
import { ActiveTimerState } from './DailyWorkingView';
import { isBrainCampusTask } from '../utils/brandEquityReminders';

interface SidebarProps {
  currentView: ViewMode;
  onViewChange?: (view: ViewMode) => void;
  onNavigateView?: (view: ViewMode) => void;
  onNavigateCategory?: (category: MainCategory) => void;
  selectedCategory?: MainCategory;
  tasks?: Task[];
  meetingsCount?: number;
  remindersCount?: number;
  habitsCount?: number;
  staffCount?: number;
  activeTimer?: ActiveTimerState | null;
  onQuickAdd?: (categoryPreset?: string) => void;
  onOpenStaffMaster?: () => void;
  onOpenGoogleCalendar?: () => void;
  onOpenGoogleTasks?: () => void;
  isOpen?: boolean;
  onCloseMobile?: () => void;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onViewChange,
  onNavigateView,
  tasks = [],
  meetingsCount = 0,
  remindersCount = 0,
  habitsCount = 0,
  staffCount = 0,
  activeTimer,
  onQuickAdd = () => {},
  onOpenStaffMaster,
  isOpen = false,
  onCloseMobile,
  onClose
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const handleCloseSidebar = () => {
    if (onClose) onClose();
    if (onCloseMobile) onCloseMobile();
  };

  const handleSelectView = (view: ViewMode) => {
    if (onNavigateView) onNavigateView(view);
    else if (onViewChange) onViewChange(view);
    handleCloseSidebar();
  };

  const primaryNav: Array<{
    id: ViewMode;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
    isRecording?: boolean;
  }> = [
    {
      id: 'MY_TASKS',
      label: 'All Tasks',
      icon: Inbox,
      count: tasks.filter(t => !t.isArchived && t.status !== 'COMPLETED' && !isBrainCampusTask(t)).length || undefined
    },
    { id: 'DASHBOARD', label: 'Today Task', icon: Star },
    { id: 'HABIT_TRACKER', label: 'Habit Tracker', icon: Droplets, count: habitsCount || undefined },
    { id: 'DAILY_WORKING', label: 'Daily Working', icon: Clock, isRecording: Boolean(activeTimer) },
    { id: 'MEETING_NOTES', label: 'Meeting Notes', icon: FileText, count: meetingsCount || undefined },
    { id: 'REMINDERS', label: 'Reminders', icon: BellRing, count: remindersCount || undefined },
    { id: 'CALENDAR', label: 'Upcoming', icon: Calendar },
    { id: 'BALANCE', label: 'Balance', icon: Wallet },
    { id: 'REPORTS', label: 'Reports', icon: BarChart3 },
  ];

  const brainCampusCount = tasks.filter(t => !t.isArchived && isBrainCampusTask(t)).length;

  const workGroups: Array<{ id: ViewMode; label: string; count?: number }> = [
    { id: 'TOP_PRIORITY', label: 'Top Priority' },
    { id: 'DEPARTMENT_WORK', label: 'Department Work' },
    { id: 'FOLLOW_UPS', label: 'Follow-ups' },
    { id: 'INSTITUTIONAL_WORK', label: 'Institutional Work' },
    { id: 'INNOVATION_HUB', label: 'Brain Campus', count: brainCampusCount || undefined },
  ];

  const personalGroups: Array<{ id: ViewMode; label: string }> = [
    { id: 'PERSONAL_WORK', label: 'Personal Work' },
    { id: 'HOME_WORKS', label: 'Home Works' },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-40 lg:hidden"
          onClick={handleCloseSidebar}
        />
      )}

      {/* Airy Collapsible Left Sidebar */}
      <aside
        className={`fixed lg:relative inset-y-0 left-0 z-40 h-full ${
          isCollapsed ? 'lg:w-[72px] w-60' : 'w-60'
        } bg-[#F7F8FC] dark:bg-[#0F1420] text-[#2C3040] dark:text-slate-200 flex flex-col border-r border-[#ECEEF5] dark:border-slate-800/80 transition-all duration-200 ease-out shrink-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Top Minimal Brand Row */}
        <div className={`${isCollapsed ? 'lg:px-3 px-6' : 'px-5'} pt-5 pb-4 flex items-center justify-between gap-2`}>
          <button
            onClick={() => handleSelectView('DASHBOARD')}
            className="flex items-center gap-2.5 cursor-pointer text-left min-w-0"
            title="WorkManager"
          >
            <span className="w-7 h-7 rounded-lg bg-[#6C47FF] text-white font-bold text-sm flex items-center justify-center shadow-xs shrink-0">
              W
            </span>
            {!isCollapsed && (
              <span className="font-bold text-[15px] tracking-tight text-[#1A1D2B] dark:text-white whitespace-nowrap truncate">
                WorkManager
              </span>
            )}
          </button>

          <button
            onClick={() => setIsCollapsed((v) => !v)}
            className="hidden lg:inline-flex p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>

          <button
            onClick={handleCloseSidebar}
            className="lg:hidden p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Navigation Sections */}
        <nav className={`flex-1 overflow-y-auto ${isCollapsed ? 'lg:px-2 px-4' : 'px-4'} py-2 space-y-6 custom-scrollbar`}>
          {/* Primary Views */}
          <div className="space-y-1">
            {primaryNav.map(item => {
              const Icon = item.icon;
              const isActive = currentView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectView(item.id)}
                  title={isCollapsed ? item.label : undefined}
                  className={`w-full flex items-center ${
                    isCollapsed ? 'lg:justify-center justify-between px-3 lg:px-2' : 'justify-between px-3'
                  } py-2 rounded-xl text-[13.5px] transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#EEEBFF] dark:bg-indigo-950/70 text-[#6C47FF] dark:text-indigo-300 font-semibold'
                      : 'text-[#3C4257] dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-800/60 font-medium'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#6C47FF] dark:text-indigo-300' : 'text-slate-400 dark:text-slate-500'}`} />
                    <span className={`truncate ${isCollapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                  </span>

                  {!isCollapsed && (
                    item.isRecording ? (
                      <span className="text-[10px] font-mono font-bold text-rose-600 dark:text-rose-400">
                        LIVE
                      </span>
                    ) : item.count !== undefined ? (
                      <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
                        {item.count}
                      </span>
                    ) : null
                  )}
                </button>
              );
            })}
            {onOpenStaffMaster && (
              <button
                type="button"
                onClick={() => {
                  onOpenStaffMaster();
                  handleCloseSidebar();
                }}
                title={isCollapsed ? 'Staff Master' : undefined}
                className={`w-full flex items-center ${
                  isCollapsed ? 'lg:justify-center justify-between px-3 lg:px-2' : 'justify-between px-3'
                } py-2 rounded-xl text-[13.5px] transition-colors cursor-pointer whitespace-nowrap text-[#3C4257] dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-800/60 font-medium`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Users className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500" />
                  <span className={`truncate ${isCollapsed ? 'lg:hidden' : ''}`}>Staff Master</span>
                </span>
                {!isCollapsed && staffCount > 0 && (
                  <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
                    {staffCount}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Work Group */}
          {!isCollapsed && (
            <div className="space-y-1 pt-2 border-t border-[#ECEEF5] dark:border-slate-800/80">
              <div className="px-3 py-1.5 flex items-center gap-2.5 text-[13px] font-semibold text-[#10B981]">
                <span className="w-3 h-3 rounded-[4px] border-2 border-[#10B981] shrink-0" />
                <span>Work</span>
              </div>

              <div className="space-y-0.5 pl-1">
                {workGroups.map(item => {
                  const isActive = currentView === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelectView(item.id)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'text-[#6C47FF] dark:text-indigo-300 font-semibold bg-white/80 dark:bg-slate-800/60'
                          : 'text-[#697086] dark:text-slate-400 hover:text-[#1A1D2B] dark:hover:text-slate-200 font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-2.5 h-2.5 rounded-[3px] border shrink-0 ${isActive ? 'border-[#6C47FF] bg-[#6C47FF]' : 'border-slate-300 dark:border-slate-600'}`} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.count !== undefined && (
                        <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Personal & Family Group */}
          {!isCollapsed && (
            <div className="space-y-1">
              <div className="px-3 py-1.5 flex items-center gap-2.5 text-[13px] font-semibold text-[#F96B6B]">
                <span className="w-3 h-3 rounded-[4px] border-2 border-[#F96B6B] shrink-0" />
                <span>Personal</span>
              </div>

              <div className="space-y-0.5 pl-1">
                {personalGroups.map(item => {
                  const isActive = currentView === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelectView(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'text-[#6C47FF] dark:text-indigo-300 font-semibold bg-white/80 dark:bg-slate-800/60'
                          : 'text-[#697086] dark:text-slate-400 hover:text-[#1A1D2B] dark:hover:text-slate-200 font-medium'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-[3px] border shrink-0 ${isActive ? 'border-[#6C47FF] bg-[#6C47FF]' : 'border-slate-300 dark:border-slate-600'}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </nav>

        {/* Bottom-Left Signature Violet Floating '+' Add Button */}
        <div className={`${isCollapsed ? 'lg:p-3 p-5 flex justify-center' : 'p-5'}`}>
          <button
            onClick={() => {
              onQuickAdd();
              handleCloseSidebar();
            }}
            className="w-12 h-12 rounded-2xl bg-[#6C47FF] hover:bg-[#5B38EE] text-white shadow-lg shadow-[#6C47FF]/30 flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
            title="Add New Task"
            aria-label="Add New Task"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      </aside>
    </>
  );
};
