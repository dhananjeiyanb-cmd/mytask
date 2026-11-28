import React, { useState, useEffect, useMemo } from 'react';
import {
  Play,
  Square,
  Clock,
  Calendar,
  Plus,
  Download,
  Copy,
  Printer,
  Check,
  Trash2,
  Edit3,
  FileBarChart2,
  AlertCircle,
  Search,
  CheckCircle2,
  X
} from 'lucide-react';
import { Task, WorkSession, MainCategory } from '../types';
import { getTodayFormatted, getDateOffsetFormatted } from '../utils/taskUtils';

export interface ActiveTimerState {
  taskId: string;
  startedAtIso: string;
  startTimeHHMM: string;
}

interface DailyWorkingViewProps {
  tasks: Task[];
  activeTimer: ActiveTimerState | null;
  onStartTimer: (taskId: string) => void;
  onStopTimer: (outcome: 'COMPLETED' | 'IN_PROGRESS' | 'PENDING', remarks: string) => void;
  onCancelTimer: () => void;
  onAddWorkSession: (
    target: { taskId?: string; newTaskTitle?: string; category?: MainCategory },
    session: Omit<WorkSession, 'id' | 'createdAt'>
  ) => Promise<void> | void;
  onUpdateWorkSession: (taskId: string, sessionId: string, updates: Partial<WorkSession>) => void;
  onDeleteWorkSession: (taskId: string, sessionId: string) => void;
  onSelectTask: (task: Task) => void;
  onShowToast?: (message: string, type: 'success' | 'info' | 'error') => void;
}

export function formatMinutesToReadable(totalMinutes: number): string {
  const safeMins = Math.max(0, Math.round(totalMinutes || 0));
  const hrs = Math.floor(safeMins / 60);
  const mins = safeMins % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatTime12h(hhmm: string): string {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '--:--';
  const [hStr, mStr] = hhmm.split(':');
  let h = parseInt(hStr, 10);
  if (isNaN(h)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${mStr} ${suffix}`;
}

export function calcDurationMinutes(startTime: string, endTime: string): number {
  if (!startTime || !endTime || !startTime.includes(':') || !endTime.includes(':')) return 0;
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if ([sh, sm, eh, em].some(isNaN)) return 0;
  let diff = (eh * 60 + em) - (sh * 60 + sm);
  if (diff < 0) diff += 24 * 60; // overnight session
  return diff;
}

function getCurrentHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function getOneHourAgoHHMM(): string {
  const d = new Date(Date.now() - 60 * 60 * 1000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

interface FlattenedSession {
  task: Task;
  session: WorkSession;
}

export const DailyWorkingView: React.FC<DailyWorkingViewProps> = ({
  tasks,
  activeTimer,
  onStartTimer,
  onStopTimer,
  onCancelTimer,
  onAddWorkSession,
  onUpdateWorkSession,
  onDeleteWorkSession,
  onSelectTask,
  onShowToast
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'LOG' | 'TASK_REPORT' | 'PENDING_REMARKS'>('LOG');
  const [entryMode, setEntryMode] = useState<'TIMER' | 'MANUAL'>('TIMER');

  // Task target state (existing or create new inline)
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [isCreatingNewTask, setIsCreatingNewTask] = useState<boolean>(false);
  const [newTaskTitle, setNewTaskTitle] = useState<string>('');
  const [newTaskCategory, setNewTaskCategory] = useState<MainCategory>('DEPARTMENT_WORK');

  // Live timer display & stop form
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [timerOutcome, setTimerOutcome] = useState<'COMPLETED' | 'IN_PROGRESS' | 'PENDING'>('PENDING');
  const [timerRemarks, setTimerRemarks] = useState<string>('');

  // Manual entry form
  const [manualDate, setManualDate] = useState<string>(getTodayFormatted());
  const [manualStart, setManualStart] = useState<string>(getOneHourAgoHHMM());
  const [manualEnd, setManualEnd] = useState<string>(getCurrentHHMM());
  const [manualOutcome, setManualOutcome] = useState<'COMPLETED' | 'IN_PROGRESS' | 'PENDING'>('IN_PROGRESS');
  const [manualRemarks, setManualRemarks] = useState<string>('');

  // Filters for Daily Work Log
  const [dateFilter, setDateFilter] = useState<'TODAY' | 'YESTERDAY' | 'THIS_WEEK' | 'ALL' | 'CUSTOM'>('TODAY');
  const [customDate, setCustomDate] = useState<string>(getTodayFormatted());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'COMPLETED' | 'IN_PROGRESS' | 'PENDING'>('ALL');

  // Inline remark editing
  const [editingSessionKey, setEditingSessionKey] = useState<string | null>(null);
  const [editingRemarksText, setEditingRemarksText] = useState<string>('');
  const [editingOutcomeVal, setEditingOutcomeVal] = useState<'COMPLETED' | 'IN_PROGRESS' | 'PENDING'>('PENDING');

  // Particular task report state
  const [reportTaskId, setReportTaskId] = useState<string>('');
  const [copiedReport, setCopiedReport] = useState<boolean>(false);

  // Sync default selectedTaskId when tasks load
  useEffect(() => {
    if (!selectedTaskId && tasks.length > 0) {
      setSelectedTaskId(tasks[0].id);
    }
    if (!reportTaskId && tasks.length > 0) {
      const taskWithSessions = tasks.find(t => t.workSessions && t.workSessions.length > 0);
      setReportTaskId((taskWithSessions || tasks[0]).id);
    }
  }, [tasks, selectedTaskId, reportTaskId]);

  // Live ticking timer interval
  useEffect(() => {
    if (!activeTimer) {
      setElapsedSeconds(0);
      return;
    }
    const updateTick = () => {
      const diff = Math.max(0, Math.floor((Date.now() - new Date(activeTimer.startedAtIso).getTime()) / 1000));
      setElapsedSeconds(diff);
    };
    updateTick();
    const timer = setInterval(updateTick, 1000);
    return () => clearInterval(timer);
  }, [activeTimer]);

  const activeTimerTask = useMemo(() => {
    if (!activeTimer) return null;
    return tasks.find(t => t.id === activeTimer.taskId) || null;
  }, [activeTimer, tasks]);

  const formattedLiveClock = useMemo(() => {
    const hrs = Math.floor(elapsedSeconds / 3600);
    const mins = Math.floor((elapsedSeconds % 3600) / 60);
    const secs = elapsedSeconds % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }, [elapsedSeconds]);

  // Flatten all recorded work sessions across all tasks
  const allSessions: FlattenedSession[] = useMemo(() => {
    const rows: FlattenedSession[] = [];
    tasks.forEach(task => {
      (task.workSessions || []).forEach(session => {
        rows.push({ task, session });
      });
    });
    return rows.sort((a, b) => {
      const keyA = `${a.session.date} ${a.session.startTime}`;
      const keyB = `${b.session.date} ${b.session.startTime}`;
      return keyB.localeCompare(keyA);
    });
  }, [tasks]);

  const todayStr = getTodayFormatted();
  const yesterdayStr = getDateOffsetFormatted(-1);
  const weekAgoStr = getDateOffsetFormatted(-7);

  // Filtered sessions for the Daily Log table
  const filteredSessions = useMemo(() => {
    return allSessions.filter(({ task, session }) => {
      if (dateFilter === 'TODAY' && session.date !== todayStr) return false;
      if (dateFilter === 'YESTERDAY' && session.date !== yesterdayStr) return false;
      if (dateFilter === 'THIS_WEEK' && session.date < weekAgoStr) return false;
      if (dateFilter === 'CUSTOM' && session.date !== customDate) return false;

      if (statusFilter !== 'ALL' && session.outcome !== statusFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = task.title.toLowerCase().includes(q);
        const matchId = task.id.toLowerCase().includes(q);
        const matchRemarks = (session.remarks || '').toLowerCase().includes(q);
        const matchCat = (task.subcategory || task.category).toLowerCase().includes(q);
        if (!matchTitle && !matchId && !matchRemarks && !matchCat) return false;
      }

      return true;
    });
  }, [allSessions, dateFilter, customDate, statusFilter, searchQuery, todayStr, yesterdayStr, weekAgoStr]);

  // Pending remarks sessions
  const pendingRemarksSessions = useMemo(() => {
    return allSessions.filter(
      ({ session }) => session.outcome === 'PENDING' || (session.remarks && session.remarks.trim().length > 0)
    );
  }, [allSessions]);

  // KPI metrics for current filtered view
  const kpiStats = useMemo(() => {
    const totalMinutes = filteredSessions.reduce((acc, r) => acc + (r.session.durationMinutes || 0), 0);
    const uniqueTaskIds = new Set(filteredSessions.map(r => r.task.id));
    const pendingCount = filteredSessions.filter(r => r.session.outcome === 'PENDING').length;
    return {
      totalMinutes,
      sessionCount: filteredSessions.length,
      taskCount: uniqueTaskIds.size,
      pendingCount
    };
  }, [filteredSessions]);

  const manualDurationMinutes = useMemo(
    () => calcDurationMinutes(manualStart, manualEnd),
    [manualStart, manualEnd]
  );

  // Start Live Timer handler
  const handleStartLiveTimer = async () => {
    if (isCreatingNewTask || tasks.length === 0) {
      if (!newTaskTitle.trim()) {
        onShowToast?.('Enter a task name to start tracking.', 'error');
        return;
      }
      // Create task via onAddWorkSession? Better: start timer only on existing task or create new task first via a 0-min? No, let's keep manual for inline new task or prompt user. Actually, let's handle starting timer for existing tasks cleanly, and if creating new task, allow creating via manual or auto-create!
      onShowToast?.('Please create the task first or use Manual Entry to create & log in one step.', 'info');
      return;
    }
    if (!selectedTaskId) {
      onShowToast?.('Select a task to start working on.', 'error');
      return;
    }
    onStartTimer(selectedTaskId);
  };

  const handleStopAndSaveTimer = () => {
    if (timerOutcome === 'PENDING' && !timerRemarks.trim()) {
      onShowToast?.('Please add a brief pending remark explaining what remains.', 'info');
      return;
    }
    onStopTimer(timerOutcome, timerRemarks.trim());
    setTimerRemarks('');
    setTimerOutcome('PENDING');
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const useNewTask = isCreatingNewTask || tasks.length === 0;
    if (useNewTask && !newTaskTitle.trim()) {
      onShowToast?.('Please enter a task title.', 'error');
      return;
    }
    if (!useNewTask && !selectedTaskId) {
      onShowToast?.('Please select a task.', 'error');
      return;
    }
    if (manualDurationMinutes <= 0) {
      onShowToast?.('End time must be after start time.', 'error');
      return;
    }

    await onAddWorkSession(
      useNewTask
        ? { newTaskTitle: newTaskTitle.trim(), category: newTaskCategory }
        : { taskId: selectedTaskId },
      {
        date: manualDate,
        startTime: manualStart,
        endTime: manualEnd,
        durationMinutes: manualDurationMinutes,
        outcome: manualOutcome,
        remarks: manualRemarks.trim()
      }
    );

    setManualRemarks('');
    if (useNewTask) {
      setNewTaskTitle('');
      setIsCreatingNewTask(false);
    }
  };

  // Selected Task for Particular Task Report
  const reportTask = useMemo(() => {
    return tasks.find(t => t.id === reportTaskId) || null;
  }, [tasks, reportTaskId]);

  const reportTaskSessions = useMemo(() => {
    if (!reportTask) return [];
    return [...(reportTask.workSessions || [])].sort((a, b) =>
      `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`)
    );
  }, [reportTask]);

  const reportTaskTotalMinutes = useMemo(() => {
    return reportTaskSessions.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
  }, [reportTaskSessions]);

  // Export CSV helper (Daily log OR Particular task)
  const exportSessionsToCsv = (rows: FlattenedSession[], filename: string) => {
    if (rows.length === 0) {
      onShowToast?.('No recorded sessions to export.', 'info');
      return;
    }
    const headers = [
      'Date',
      'Task ID',
      'Task Title',
      'Category',
      'Start Time',
      'End Time',
      'Duration (Minutes)',
      'Duration (Hours)',
      'Session Status',
      'Pending Remarks / Notes'
    ];
    const escapeCsv = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csvRows = rows.map(({ task, session }) =>
      [
        session.date,
        task.id,
        task.title,
        task.subcategory || task.category,
        formatTime12h(session.startTime),
        formatTime12h(session.endTime),
        session.durationMinutes,
        (session.durationMinutes / 60).toFixed(2),
        session.outcome,
        session.remarks || ''
      ]
        .map(escapeCsv)
        .join(',')
    );
    const totalMins = rows.reduce((acc, r) => acc + (r.session.durationMinutes || 0), 0);
    csvRows.push(
      ['TOTAL', '', `${rows.length} sessions`, '', '', '', totalMins, (totalMins / 60).toFixed(2), '', '']
        .map(escapeCsv)
        .join(',')
    );

    const blob = new Blob([[headers.join(','), ...csvRows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onShowToast?.(`Downloaded ${filename}`, 'success');
  };

  const copyFormattedReport = (rows: FlattenedSession[], headerTitle: string) => {
    if (rows.length === 0) {
      onShowToast?.('No sessions available to copy.', 'info');
      return;
    }
    const totalMins = rows.reduce((acc, r) => acc + (r.session.durationMinutes || 0), 0);
    const lines = [
      `${headerTitle}`,
      `Total Time Spent: ${formatMinutesToReadable(totalMins)} (${(totalMins / 60).toFixed(2)} hrs) across ${rows.length} session(s)`,
      '------------------------------------------------------------',
      ...rows.map(({ task, session }, idx) => {
        const remarkPart = session.remarks ? ` | Remarks: ${session.remarks}` : '';
        return `${idx + 1}. [${session.date}] ${formatTime12h(session.startTime)} - ${formatTime12h(session.endTime)} (${formatMinutesToReadable(session.durationMinutes)}) | ${task.title} (${task.id}) | Status: ${session.outcome}${remarkPart}`;
      })
    ];
    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2500);
    onShowToast?.('Formatted report copied to clipboard!', 'success');
  };

  const getOutcomeChipStyle = (outcome: WorkSession['outcome']) => {
    switch (outcome) {
      case 'COMPLETED':
        return 'bg-[#DCFCE7] text-[#15803D] dark:bg-emerald-950/70 dark:text-emerald-300';
      case 'IN_PROGRESS':
        return 'bg-[#E0F2FE] text-[#0369A1] dark:bg-sky-950/70 dark:text-sky-300';
      case 'PENDING':
      default:
        return 'bg-[#FFE4E6] text-[#BE123C] dark:bg-rose-950/70 dark:text-rose-300';
    }
  };

  const formatOutcomeLabel = (outcome: WorkSession['outcome']) => {
    if (outcome === 'COMPLETED') return 'Completed';
    if (outcome === 'IN_PROGRESS') return 'In Progress';
    return 'Pending';
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Page Title & Underline Sub-Tab Bar (matching reference screenshot) */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#1A1D2B] dark:text-slate-100">
              Daily Working
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Record start &amp; end time per task, capture pending remarks, and export individual task time reports.
            </p>
          </div>

          <div className="flex items-center gap-2 no-print">
            <button
              onClick={() =>
                exportSessionsToCsv(
                  activeSubTab === 'TASK_REPORT' && reportTask
                    ? reportTaskSessions.map(s => ({ task: reportTask, session: s }))
                    : filteredSessions,
                  activeSubTab === 'TASK_REPORT' && reportTask
                    ? `Task_Report_${reportTask.id}_${todayStr}.csv`
                    : `Daily_Working_Report_${todayStr}.csv`
                )
              }
              className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              onClick={() => window.print()}
              className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#6C47FF] hover:bg-[#5B38EE] text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Report</span>
            </button>
          </div>
        </div>

        {/* Underline Tabs */}
        <div className="flex items-center gap-6 border-b border-slate-200/80 dark:border-slate-800 text-sm overflow-x-auto no-print">
          <button
            onClick={() => setActiveSubTab('LOG')}
            className={`pb-3 px-1 font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'LOG'
                ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-[#EEEBFF] dark:bg-indigo-950 text-[#6C47FF] dark:text-indigo-300 tabular-nums">
              {allSessions.length}
            </span>
            <span>Daily Log &amp; Timer</span>
          </button>

          <button
            onClick={() => setActiveSubTab('TASK_REPORT')}
            className={`pb-3 px-1 font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'TASK_REPORT'
                ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <FileBarChart2 className="w-4 h-4" />
            <span>Particular Task Report</span>
          </button>

          <button
            onClick={() => setActiveSubTab('PENDING_REMARKS')}
            className={`pb-3 px-1 font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'PENDING_REMARKS'
                ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-[#FFE4E6] dark:bg-rose-950 text-[#BE123C] dark:text-rose-300 tabular-nums">
              {pendingRemarksSessions.length}
            </span>
            <span>Pending Remarks</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: DAILY WORK LOG & LIVE TIMER                                */}
      {/* ================================================================= */}
      {activeSubTab === 'LOG' && (
        <div className="space-y-6">
          {/* Time Recorder Panel */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-4 no-print">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#6C47FF]" />
                <h2 className="text-sm font-bold text-[#1A1D2B] dark:text-slate-100">
                  Record Work Session
                </h2>
                <span className="text-xs text-slate-400">· Auto-saved to database</span>
              </div>

              {/* Mode Switcher */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setEntryMode('TIMER')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    entryMode === 'TIMER'
                      ? 'bg-white dark:bg-slate-700 text-[#1A1D2B] dark:text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Live Timer
                </button>
                <button
                  type="button"
                  onClick={() => setEntryMode('MANUAL')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    entryMode === 'MANUAL'
                      ? 'bg-white dark:bg-slate-700 text-[#1A1D2B] dark:text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Manual Start / End Time
                </button>
              </div>
            </div>

            {/* LIVE TIMER MODE */}
            {entryMode === 'TIMER' && (
              <div className="space-y-4">
                {!activeTimer ? (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-8 space-y-1.5">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                        Select Task to Start Working On
                      </label>
                      {tasks.length === 0 ? (
                        <div className="flex items-center justify-between px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-500">
                          <span>No tasks created yet. Switch to Manual Entry or click + to add a task first.</span>
                          <button
                            type="button"
                            onClick={() => {
                              setEntryMode('MANUAL');
                              setIsCreatingNewTask(true);
                            }}
                            className="text-[#6C47FF] font-bold hover:underline cursor-pointer ml-2 shrink-0"
                          >
                            Create &amp; Log
                          </button>
                        </div>
                      ) : (
                        <select
                          value={selectedTaskId}
                          onChange={(e) => setSelectedTaskId(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]"
                        >
                          {tasks.map(t => (
                            <option key={t.id} value={t.id}>
                              {t.id} — {t.title} ({t.status})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="md:col-span-4">
                      <button
                        type="button"
                        onClick={handleStartLiveTimer}
                        disabled={tasks.length === 0}
                        className="w-full py-2.5 px-4 bg-[#6C47FF] hover:bg-[#5B38EE] disabled:opacity-50 text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>Start Working Now</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-[#F5F3FF] dark:bg-indigo-950/40 border border-[#DDD6FE] dark:border-indigo-800 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-[#6C47FF] dark:text-indigo-300">
                          Currently Recording · Started at {formatTime12h(activeTimer.startTimeHHMM)}
                        </div>
                        <div className="text-base font-bold text-[#1A1D2B] dark:text-white">
                          {activeTimerTask ? `${activeTimerTask.id} — ${activeTimerTask.title}` : activeTimer.taskId}
                        </div>
                      </div>

                      <div className="font-mono text-2xl sm:text-3xl font-bold text-[#6C47FF] dark:text-indigo-300 tabular-nums tracking-tight">
                        {formattedLiveClock}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                      <div className="md:col-span-3 space-y-1">
                        <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                          Session Result
                        </label>
                        <select
                          value={timerOutcome}
                          onChange={(e) => setTimerOutcome(e.target.value as any)}
                          className="w-full px-3 py-2 text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                        >
                          <option value="COMPLETED">Completed</option>
                          <option value="IN_PROGRESS">In Progress</option>
                          <option value="PENDING">Pending (Needs Follow-up)</option>
                        </select>
                      </div>

                      <div className="md:col-span-6 space-y-1">
                        <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                          {timerOutcome === 'PENDING' ? 'Pending Remarks (Required for Pending)' : 'Work Remarks / Notes'}
                        </label>
                        <input
                          type="text"
                          value={timerRemarks}
                          onChange={(e) => setTimerRemarks(e.target.value)}
                          placeholder={
                            timerOutcome === 'PENDING'
                              ? 'Explain what is pending or blocking completion...'
                              : 'Brief summary of work completed in this session...'
                          }
                          className="w-full px-3.5 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]"
                        />
                      </div>

                      <div className="md:col-span-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleStopAndSaveTimer}
                          className="flex-1 py-2 px-3 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>Stop &amp; Save</span>
                        </button>
                        <button
                          type="button"
                          onClick={onCancelTimer}
                          className="p-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer"
                          title="Discard timer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* MANUAL START / END TIME MODE */}
            {entryMode === 'MANUAL' && (
              <form onSubmit={handleManualSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  {/* Task Selector OR Inline New Task */}
                  <div className="md:col-span-5 space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Task
                      </label>
                      {tasks.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setIsCreatingNewTask(!isCreatingNewTask)}
                          className="text-[11px] font-semibold text-[#6C47FF] hover:underline cursor-pointer"
                        >
                          {isCreatingNewTask ? 'Select Existing Task' : '+ New Task'}
                        </button>
                      )}
                    </div>

                    {isCreatingNewTask || tasks.length === 0 ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newTaskTitle}
                          onChange={(e) => setNewTaskTitle(e.target.value)}
                          placeholder="Enter fresh task title..."
                          required
                          className="flex-1 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]"
                        />
                        <select
                          value={newTaskCategory}
                          onChange={(e) => setNewTaskCategory(e.target.value as MainCategory)}
                          className="w-32 px-2 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                        >
                          <option value="DEPARTMENT_WORK">Dept Work</option>
                          <option value="TOP_PRIORITY">Priority</option>
                          <option value="FOLLOW_UPS">Follow-ups</option>
                          <option value="INSTITUTIONAL_WORK">Institutional</option>
                          <option value="INNOVATION_HUB">Innovation</option>
                          <option value="PERSONAL_WORK">Personal</option>
                          <option value="HOME_WORKS">Home</option>
                        </select>
                      </div>
                    ) : (
                      <select
                        value={selectedTaskId}
                        onChange={(e) => setSelectedTaskId(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]"
                      >
                        {tasks.map(t => (
                          <option key={t.id} value={t.id}>
                            {t.id} — {t.title}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Date */}
                  <div className="md:col-span-2 space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                      Date
                    </label>
                    <input
                      type="date"
                      value={manualDate}
                      onChange={(e) => setManualDate(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl tabular-nums"
                    />
                  </div>

                  {/* Start Time */}
                  <div className="md:col-span-2 space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                      Start Time
                    </label>
                    <input
                      type="time"
                      value={manualStart}
                      onChange={(e) => setManualStart(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl tabular-nums"
                    />
                  </div>

                  {/* End Time */}
                  <div className="md:col-span-2 space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                      End Time
                    </label>
                    <input
                      type="time"
                      value={manualEnd}
                      onChange={(e) => setManualEnd(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl tabular-nums"
                    />
                  </div>

                  {/* Calculated Duration */}
                  <div className="md:col-span-1 space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                      Total
                    </label>
                    <div className="px-2 py-2 text-xs font-mono font-bold text-center bg-[#F5F3FF] dark:bg-indigo-950/50 text-[#6C47FF] dark:text-indigo-300 rounded-xl tabular-nums">
                      {formatMinutesToReadable(manualDurationMinutes)}
                    </div>
                  </div>
                </div>

                {/* Second Row: Status + Pending Remarks + Submit */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-3 space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                      Work Status
                    </label>
                    <select
                      value={manualOutcome}
                      onChange={(e) => setManualOutcome(e.target.value as any)}
                      className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                    >
                      <option value="COMPLETED">Completed</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="PENDING">Pending (With Remarks)</option>
                    </select>
                  </div>

                  <div className="md:col-span-6 space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                      {manualOutcome === 'PENDING' ? 'Pending Remarks / Reason' : 'Work Notes / Remarks'}
                    </label>
                    <input
                      type="text"
                      value={manualRemarks}
                      onChange={(e) => setManualRemarks(e.target.value)}
                      placeholder={
                        manualOutcome === 'PENDING'
                          ? 'Record why it is pending & next step needed...'
                          : 'Optional summary of work accomplished...'
                      }
                      className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <button
                      type="submit"
                      className="w-full py-2 px-4 bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Save Work Log</span>
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>

          {/* Summary KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Total Time Logged</div>
              <div className="text-2xl font-bold text-[#1A1D2B] dark:text-white mt-1 tabular-nums">
                {formatMinutesToReadable(kpiStats.totalMinutes)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                {(kpiStats.totalMinutes / 60).toFixed(2)} hours
              </div>
            </div>

            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Work Sessions</div>
              <div className="text-2xl font-bold text-[#1A1D2B] dark:text-white mt-1 tabular-nums">
                {kpiStats.sessionCount}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Recorded entries</div>
            </div>

            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Tasks Worked On</div>
              <div className="text-2xl font-bold text-[#1A1D2B] dark:text-white mt-1 tabular-nums">
                {kpiStats.taskCount}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Distinct tasks</div>
            </div>

            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Pending Follow-ups</div>
              <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
                {kpiStats.pendingCount}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Sessions marked pending</div>
            </div>
          </div>

          {/* Filters Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(['TODAY', 'YESTERDAY', 'THIS_WEEK', 'ALL', 'CUSTOM'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setDateFilter(f)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                    dateFilter === f
                      ? 'bg-[#6C47FF] text-white'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {f === 'TODAY'
                    ? 'Today'
                    : f === 'YESTERDAY'
                    ? 'Yesterday'
                    : f === 'THIS_WEEK'
                    ? 'Last 7 Days'
                    : f === 'ALL'
                    ? 'All Dates'
                    : 'Pick Date'}
                </button>
              ))}

              {dateFilter === 'CUSTOM' && (
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg tabular-nums"
                />
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search task or remarks..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-medium"
              >
                <option value="ALL">All Status</option>
                <option value="COMPLETED">Completed</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="PENDING">Pending</option>
              </select>

              <button
                onClick={() => copyFormattedReport(filteredSessions, `Daily Working Report (${dateFilter})`)}
                className="px-3 py-1.5 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
              >
                {copiedReport ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>Copy</span>
              </button>
            </div>
          </div>

          {/* Recorded Sessions Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden">
            {filteredSessions.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Clock className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  No work sessions recorded for this period yet.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Start the live timer above or log start &amp; end times manually to begin tracking your daily hours.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold">Task</th>
                      <th className="py-3 px-4 font-semibold">Start → End</th>
                      <th className="py-3 px-4 font-semibold text-right">Duration</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold">Pending Remarks / Notes</th>
                      <th className="py-3 px-4 font-semibold text-right no-print">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredSessions.map(({ task, session }) => {
                      const rowKey = `${task.id}::${session.id}`;
                      const isEditing = editingSessionKey === rowKey;
                      return (
                        <tr
                          key={rowKey}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                            {session.date}
                          </td>
                          <td className="py-3 px-4">
                            <button
                              onClick={() => onSelectTask(task)}
                              className="text-left font-semibold text-[#1A1D2B] dark:text-slate-100 hover:text-[#6C47FF] transition-colors cursor-pointer block"
                            >
                              {task.title}
                            </button>
                            <span className="text-[11px] text-slate-400">
                              {task.id} · {task.subcategory || task.category.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                            {formatTime12h(session.startTime)} – {formatTime12h(session.endTime)}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-[#6C47FF] dark:text-indigo-300 text-right tabular-nums whitespace-nowrap">
                            {formatMinutesToReadable(session.durationMinutes)}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {isEditing ? (
                              <select
                                value={editingOutcomeVal}
                                onChange={(e) => setEditingOutcomeVal(e.target.value as any)}
                                className="px-2 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg"
                              >
                                <option value="COMPLETED">Completed</option>
                                <option value="IN_PROGRESS">In Progress</option>
                                <option value="PENDING">Pending</option>
                              </select>
                            ) : (
                              <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${getOutcomeChipStyle(session.outcome)}`}>
                                {formatOutcomeLabel(session.outcome)}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            {isEditing ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={editingRemarksText}
                                  onChange={(e) => setEditingRemarksText(e.target.value)}
                                  className="flex-1 px-2.5 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg"
                                  placeholder="Enter pending remarks..."
                                />
                                <button
                                  onClick={() => {
                                    onUpdateWorkSession(task.id, session.id, {
                                      remarks: editingRemarksText.trim(),
                                      outcome: editingOutcomeVal
                                    });
                                    setEditingSessionKey(null);
                                  }}
                                  className="px-2 py-1 bg-[#6C47FF] text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  onClick={() => setEditingSessionKey(null)}
                                  className="px-2 py-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <span className={session.remarks ? 'text-slate-700 dark:text-slate-200' : 'text-slate-400 italic'}>
                                {session.remarks || 'No remarks'}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap no-print">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => {
                                  setReportTaskId(task.id);
                                  setActiveSubTab('TASK_REPORT');
                                }}
                                className="px-2 py-1 text-[11px] font-semibold text-[#6C47FF] hover:bg-[#EEEBFF] dark:hover:bg-indigo-950/60 rounded-lg cursor-pointer"
                                title="View full report for this task"
                              >
                                Report
                              </button>
                              <button
                                onClick={() => {
                                  setEditingSessionKey(rowKey);
                                  setEditingRemarksText(session.remarks || '');
                                  setEditingOutcomeVal(session.outcome);
                                }}
                                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                                title="Edit remarks or status"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => onDeleteWorkSession(task.id, session.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                                title="Delete work session"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: PARTICULAR TASK TIME & REMARKS REPORT                      */}
      {/* ================================================================= */}
      {activeSubTab === 'TASK_REPORT' && (
        <div className="space-y-6">
          {/* Task Picker Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
            <div className="flex-1 max-w-xl space-y-1">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                Select Particular Task to Generate Report
              </label>
              <select
                value={reportTaskId}
                onChange={(e) => setReportTaskId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]"
              >
                {tasks.length === 0 && <option value="">No tasks available yet</option>}
                {tasks.map(t => {
                  const totalMins = (t.workSessions || []).reduce((sum, s) => sum + (s.durationMinutes || 0), 0);
                  return (
                    <option key={t.id} value={t.id}>
                      {t.id} — {t.title} ({formatMinutesToReadable(totalMins)} logged)
                    </option>
                  );
                })}
              </select>
            </div>

            {reportTask && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() =>
                    copyFormattedReport(
                      reportTaskSessions.map(s => ({ task: reportTask, session: s })),
                      `Task Time Report: ${reportTask.title} (${reportTask.id})`
                    )
                  }
                  className="px-3.5 py-2 text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedReport ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Copy Summary</span>
                </button>
                <button
                  onClick={() =>
                    exportSessionsToCsv(
                      reportTaskSessions.map(s => ({ task: reportTask, session: s })),
                      `Task_Report_${reportTask.id}_${todayStr}.csv`
                    )
                  }
                  className="px-3.5 py-2 text-xs font-semibold bg-[#6C47FF] hover:bg-[#5B38EE] text-white rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Task CSV</span>
                </button>
              </div>
            )}
          </div>

          {!reportTask ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-500">
              Create a task and record work sessions to generate an individual task report.
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 space-y-6">
              {/* Printable Report Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800">
                <div className="space-y-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <span className="font-mono font-semibold">{reportTask.id}</span>
                    <span>·</span>
                    <span>{reportTask.subcategory || reportTask.category.replace('_', ' ')}</span>
                    <span>·</span>
                    <span>Due {reportTask.dueDate || 'Not set'}</span>
                  </div>
                  <h2 className="text-xl font-bold text-[#1A1D2B] dark:text-white">
                    {reportTask.title}
                  </h2>
                  {reportTask.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
                      {reportTask.description}
                    </p>
                  )}
                </div>

                <div className="text-left sm:text-right shrink-0">
                  <div className="text-xs text-slate-500">Total Time Spent</div>
                  <div className="text-3xl font-bold text-[#6C47FF] dark:text-indigo-300 tabular-nums">
                    {formatMinutesToReadable(reportTaskTotalMinutes)}
                  </div>
                  <div className="text-xs text-slate-400 tabular-nums">
                    {(reportTaskTotalMinutes / 60).toFixed(2)} hrs · {reportTaskSessions.length} session(s)
                  </div>
                </div>
              </div>

              {/* Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-2">
                <div>
                  <div className="text-xs text-slate-500">Current Status</div>
                  <div className="text-sm font-bold text-[#1A1D2B] dark:text-white mt-0.5">
                    {reportTask.status.replace('_', ' ')}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Estimated Effort</div>
                  <div className="text-sm font-bold text-[#1A1D2B] dark:text-white mt-0.5 tabular-nums">
                    {reportTask.estimatedTimeHours ? `${reportTask.estimatedTimeHours} hrs` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Assigned To</div>
                  <div className="text-sm font-bold text-[#1A1D2B] dark:text-white mt-0.5">
                    {reportTask.assignedTo || 'Self'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Pending Remarks</div>
                  <div className="text-sm font-bold text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
                    {reportTaskSessions.filter(s => s.outcome === 'PENDING').length} logged
                  </div>
                </div>
              </div>

              {/* Consolidated Pending Remarks */}
              {reportTaskSessions.some(s => s.remarks && s.remarks.trim()) && (
                <div className="p-4 rounded-xl bg-[#FFF5F5] dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60 space-y-2">
                  <div className="text-xs font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4" />
                    <span>Recorded Remarks &amp; Pending Notes</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                    {reportTaskSessions
                      .filter(s => s.remarks && s.remarks.trim())
                      .map(s => (
                        <li key={s.id} className="flex items-start gap-2">
                          <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                            [{s.date} · {formatOutcomeLabel(s.outcome)}]
                          </span>
                          <span>{s.remarks}</span>
                        </li>
                      ))}
                  </ul>
                </div>
              )}

              {/* Chronological Session Breakdown Table */}
              <div>
                <h3 className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-3">
                  Session-by-Session Time Log
                </h3>
                {reportTaskSessions.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
                    No work sessions have been recorded for this task yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200/80 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
                        <tr>
                          <th className="py-2.5 px-4 font-semibold">Date</th>
                          <th className="py-2.5 px-4 font-semibold">Start Time</th>
                          <th className="py-2.5 px-4 font-semibold">End Time</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Duration</th>
                          <th className="py-2.5 px-4 font-semibold">Status</th>
                          <th className="py-2.5 px-4 font-semibold">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {reportTaskSessions.map(s => (
                          <tr key={s.id}>
                            <td className="py-2.5 px-4 font-mono tabular-nums">{s.date}</td>
                            <td className="py-2.5 px-4 font-mono tabular-nums">{formatTime12h(s.startTime)}</td>
                            <td className="py-2.5 px-4 font-mono tabular-nums">{formatTime12h(s.endTime)}</td>
                            <td className="py-2.5 px-4 font-mono font-bold text-right text-[#6C47FF] dark:text-indigo-300 tabular-nums">
                              {formatMinutesToReadable(s.durationMinutes)}
                            </td>
                            <td className="py-2.5 px-4">
                              <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${getOutcomeChipStyle(s.outcome)}`}>
                                {formatOutcomeLabel(s.outcome)}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                              {s.remarks || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: PENDING REMARKS TRACKER                                    */}
      {/* ================================================================= */}
      {activeSubTab === 'PENDING_REMARKS' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden">
          {pendingRemarksSessions.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No pending remarks logged.
              </p>
              <p className="text-xs text-slate-500">
                Whenever you mark a daily work session as Pending or add remarks, it will appear here for easy follow-up.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {pendingRemarksSessions.map(({ task, session }) => (
                <div
                  key={`${task.id}::${session.id}`}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums">{session.date}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        {formatTime12h(session.startTime)} – {formatTime12h(session.endTime)} ({formatMinutesToReadable(session.durationMinutes)})
                      </span>
                      <span>·</span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${getOutcomeChipStyle(session.outcome)}`}>
                        {formatOutcomeLabel(session.outcome)}
                      </span>
                    </div>
                    <button
                      onClick={() => onSelectTask(task)}
                      className="text-sm font-bold text-[#1A1D2B] dark:text-white hover:text-[#6C47FF] cursor-pointer text-left"
                    >
                      {task.title} <span className="font-mono text-xs font-normal text-slate-400">({task.id})</span>
                    </button>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {session.remarks || 'Marked pending without additional remark text.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => {
                        setReportTaskId(task.id);
                        setActiveSubTab('TASK_REPORT');
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-[#6C47FF] bg-[#EEEBFF] dark:bg-indigo-950/60 dark:text-indigo-300 rounded-xl hover:opacity-90 cursor-pointer"
                    >
                      Task Report
                    </button>
                    {session.outcome === 'PENDING' && (
                      <button
                        onClick={() => onUpdateWorkSession(task.id, session.id, { outcome: 'COMPLETED' })}
                        className="px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300 rounded-xl hover:opacity-90 cursor-pointer"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
