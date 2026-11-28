import React, { useState, useEffect, useRef } from 'react';
import { CheckCircle2, X, AlertCircle } from 'lucide-react';
import {
  Task,
  ViewMode,
  MainCategory,
  TaskStatus,
  Attachment,
  WorkSession,
  MeetingNote,
  MeetingPoint,
  MomTemplateConfig
} from './types';
import { isLegacyDummyTask } from './data/initialTasks';
import { 
  syncTaskStatusesWithDates, 
  generateNotifications, 
  getTodayFormatted,
  generateTaskId
} from './utils/taskUtils';
import { DEFAULT_MOM_TEMPLATE } from './utils/momUtils';
import {
  subscribeToTasks,
  saveTaskToDb,
  batchSaveTasksToDb,
  deleteTaskFromDb,
  clearAllTasksFromDb,
  subscribeToMeetings,
  saveMeetingToDb,
  deleteMeetingFromDb,
  subscribeToMomTemplate,
  saveMomTemplateToDb
} from './lib/firebase';
import {
  checkMysqlStatus,
  saveTaskToMysqlApi,
  batchSaveTasksToMysqlApi,
  deleteTaskFromMysqlApi,
  clearAllTasksFromMysqlApi
} from './lib/mysqlApi';

import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { DashboardView } from './components/DashboardView';
import { DailyWorkingView, ActiveTimerState, formatMinutesToReadable } from './components/DailyWorkingView';
import { MeetingNotesView } from './components/MeetingNotesView';
import { RightSchedulePanel } from './components/RightSchedulePanel';
import { MyTasksView } from './components/MyTasksView';
import { DepartmentDashboardView } from './components/DepartmentDashboardView';
import { InnovationHubView } from './components/InnovationHubView';
import { FollowUpView } from './components/FollowUpView';
import { CalendarView } from './components/CalendarView';
import { KanbanView } from './components/KanbanView';
import { ReportsView } from './components/ReportsView';
import { TaskFormModal } from './components/TaskFormModal';
import { TaskDetailModal } from './components/TaskDetailModal';
import { NotificationDrawer } from './components/NotificationDrawer';
import { SettingsModal } from './components/SettingsModal';
import { GoogleCalendarModal } from './components/GoogleCalendarModal';
import { GoogleTasksModal } from './components/GoogleTasksModal';
import { AwsMysqlModal } from './components/AwsMysqlModal';

const STORAGE_KEY = 'exec_portal_tasks_v2';
const LEGACY_STORAGE_KEY = 'exec_portal_tasks_v1';
const ACTIVE_TIMER_KEY = 'exec_portal_active_timer_v1';
const MEETINGS_STORAGE_KEY = 'exec_portal_meetings_v1';
const MOM_TEMPLATE_STORAGE_KEY = 'exec_portal_mom_template_v1';

export default function App() {
  // 1. Live Task State connected to Firestore (+ AWS MySQL when connected) — starts completely clean with zero dummy data
  const [tasks, setTasks] = useState<Task[]>(() => {
    try {
      // Remove legacy localStorage cache that held old dummy tasks
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      const cached = localStorage.getItem(STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          const freshOnly = parsed.filter((t: Task) => !isLegacyDummyTask(t));
          return syncTaskStatusesWithDates(freshOnly);
        }
      }
    } catch (e) {
      console.warn('Error reading from localStorage cache:', e);
    }
    return [];
  });
  const [isLoadingDb, setIsLoadingDb] = useState<boolean>(true);
  const isMysqlConnectedRef = useRef<boolean>(false);
  const isPurgingLegacyRef = useRef<boolean>(false);
  const tasksRef = useRef<Task[]>(tasks);

  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  // 1b. Meeting Notes (MoM) & Custom MoM Template / Header Config State
  const [meetings, setMeetings] = useState<MeetingNote[]>(() => {
    try {
      const cached = localStorage.getItem(MEETINGS_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [momTemplate, setMomTemplate] = useState<MomTemplateConfig>(() => {
    try {
      const cached = localStorage.getItem(MOM_TEMPLATE_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') {
          return { ...DEFAULT_MOM_TEMPLATE, ...parsed };
        }
      }
    } catch {}
    return DEFAULT_MOM_TEMPLATE;
  });

  // Detect AWS MySQL connection status so every fresh task automatically syncs to MySQL when configured
  const refreshMysqlStatus = async () => {
    try {
      const status = await checkMysqlStatus();
      isMysqlConnectedRef.current = Boolean(status?.connected);
    } catch {
      isMysqlConnectedRef.current = false;
    }
  };

  useEffect(() => {
    refreshMysqlStatus();
  }, []);

  // Dual-database auto-persistence helpers (Firestore + AWS MySQL when connected)
  const persistTaskAuto = async (task: Task): Promise<void> => {
    await saveTaskToDb(task);
    if (isMysqlConnectedRef.current) {
      try {
        await saveTaskToMysqlApi(task);
      } catch (err) {
        console.warn('Background AWS MySQL auto-sync failed:', err);
      }
    }
  };

  const deleteTaskAuto = async (taskId: string): Promise<void> => {
    await deleteTaskFromDb(taskId);
    if (isMysqlConnectedRef.current) {
      try {
        await deleteTaskFromMysqlApi(taskId);
      } catch (err) {
        console.warn('Background AWS MySQL delete sync failed:', err);
      }
    }
  };

  const batchPersistTasksAuto = async (taskList: Task[]): Promise<number> => {
    const count = await batchSaveTasksToDb(taskList);
    if (isMysqlConnectedRef.current && taskList.length > 0) {
      try {
        await batchSaveTasksToMysqlApi(taskList);
      } catch (err) {
        console.warn('Background AWS MySQL batch sync failed:', err);
      }
    }
    return count;
  };

  const clearAllTasksAuto = async (taskList: Task[]): Promise<void> => {
    await clearAllTasksFromDb(taskList);
    if (isMysqlConnectedRef.current) {
      try {
        await clearAllTasksFromMysqlApi();
      } catch (err) {
        console.warn('Background AWS MySQL clear sync failed:', err);
      }
    }
  };

  // Sync localStorage cache whenever tasks state updates (including empty state)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch (e) {
      console.warn('Failed to cache tasks in localStorage:', e);
    }
  }, [tasks]);

  useEffect(() => {
    const unsubscribe = subscribeToTasks(
      async (fetchedTasks) => {
        setIsLoadingDb(false);
        const allFetched = fetchedTasks || [];
        const legacyDummies = allFetched.filter(isLegacyDummyTask);
        const freshTasks = allFetched.filter(t => !isLegacyDummyTask(t));

        // Automatically purge any leftover legacy dummy tasks from Firestore & MySQL
        if (legacyDummies.length > 0 && !isPurgingLegacyRef.current) {
          isPurgingLegacyRef.current = true;
          try {
            await clearAllTasksFromDb(legacyDummies);
            if (isMysqlConnectedRef.current) {
              for (const dummy of legacyDummies) {
                await deleteTaskFromMysqlApi(dummy.id).catch(() => {});
              }
            }
            setToastNotification({
              type: 'info',
              message: `Cleared ${legacyDummies.length} legacy dummy tasks. Ready for your fresh data — every new task auto-saves to the database.`
            });
            setTimeout(() => setToastNotification(null), 5000);
          } catch (err) {
            console.error('Error purging legacy dummy tasks:', err);
          } finally {
            isPurgingLegacyRef.current = false;
          }
        }

        const synced = syncTaskStatusesWithDates(freshTasks);
        setTasks(synced);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(synced));
        } catch (e) {}
      },
      (err) => {
        console.error('Firestore subscription error:', err);
        setIsLoadingDb(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // Subscribe to Meeting Notes & MoM Template Settings in Firestore + sync localStorage
  useEffect(() => {
    try {
      localStorage.setItem(MEETINGS_STORAGE_KEY, JSON.stringify(meetings));
    } catch {}
  }, [meetings]);

  useEffect(() => {
    try {
      localStorage.setItem(MOM_TEMPLATE_STORAGE_KEY, JSON.stringify(momTemplate));
    } catch {}
  }, [momTemplate]);

  useEffect(() => {
    const unsubMeetings = subscribeToMeetings(
      (fetchedMeetings) => {
        setMeetings(fetchedMeetings || []);
      },
      (err) => console.error('Firestore meetings subscription error:', err)
    );

    const unsubTemplate = subscribeToMomTemplate(
      (fetchedConfig) => {
        if (fetchedConfig) {
          setMomTemplate({ ...DEFAULT_MOM_TEMPLATE, ...fetchedConfig });
        }
      },
      (err) => console.error('Firestore MoM template subscription error:', err)
    );

    return () => {
      unsubMeetings();
      unsubTemplate();
    };
  }, []);

  // 2. Navigation & View State
  const [currentView, setCurrentView] = useState<ViewMode>('DASHBOARD');
  const [selectedCategory, setSelectedCategory] = useState<MainCategory | undefined>(undefined);

  // 2b. Daily Working Live Timer State (persisted across tab switches & reloads)
  const [activeTimer, setActiveTimer] = useState<ActiveTimerState | null>(() => {
    try {
      const saved = localStorage.getItem(ACTIVE_TIMER_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return null;
  });

  useEffect(() => {
    try {
      if (activeTimer) {
        localStorage.setItem(ACTIVE_TIMER_KEY, JSON.stringify(activeTimer));
      } else {
        localStorage.removeItem(ACTIVE_TIMER_KEY);
      }
    } catch {}
  }, [activeTimer]);

  // 3. UI Control States (Default Light Mode matching clean airy reference UI)
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const pref = localStorage.getItem('exec_portal_theme');
      if (pref === 'dark') return true;
      if (pref === 'light') return false;
    } catch {}
    return false;
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem('exec_portal_theme', isDarkMode ? 'dark' : 'light');
    } catch {}
  }, [isDarkMode]);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);

  // 4. Modal States
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);

  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [formCategoryPreset, setFormCategoryPreset] = useState<MainCategory | undefined>(undefined);
  const [formDueDatePreset, setFormDueDatePreset] = useState<string | undefined>(undefined);

  const [isNotificationOpen, setIsNotificationOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'GENERAL' | 'MOM_TEMPLATE'>('GENERAL');
  const [isMysqlModalOpen, setIsMysqlModalOpen] = useState<boolean>(false);
  const [isGoogleCalendarOpen, setIsGoogleCalendarOpen] = useState<boolean>(false);
  const [isGoogleTasksOpen, setIsGoogleTasksOpen] = useState<boolean>(false);
  const [toastNotification, setToastNotification] = useState<{ message: string; type: 'success' | 'info' | 'error' } | null>(null);

  // Notifications calculation
  const notifications = generateNotifications(tasks);

  // Navigation Handlers
  const handleNavigateToView = (view: ViewMode) => {
    setCurrentView(view);
    setSelectedCategory(undefined);
    setIsSidebarOpen(false);
  };

  const handleNavigateToCategory = (category: MainCategory) => {
    setSelectedCategory(category);
    if (category === 'DEPARTMENT_WORK') setCurrentView('DEPARTMENT_WORK');
    else if (category === 'FOLLOW_UPS') setCurrentView('FOLLOW_UPS');
    else if (category === 'INNOVATION_HUB') setCurrentView('INNOVATION_HUB');
    else if (category === 'TOP_PRIORITY') setCurrentView('TOP_PRIORITY');
    else setCurrentView('MY_TASKS');
    setIsSidebarOpen(false);
  };

  // Task Operations - Persisting directly to Firestore
  const handleSaveTask = async (taskData: Partial<Task>) => {
    if (editingTask) {
      // Update existing task
      const updated: Task = {
        ...editingTask,
        ...taskData,
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            action: 'Updated',
            description: 'Task details updated via form editor.',
            timestamp: new Date().toLocaleString()
          },
          ...(editingTask.activityLogs || [])
        ]
      };
      try {
        await persistTaskAuto(updated);
        setTasks(prev => prev.map(t => t.id === updated.id ? updated : t));
        setToastNotification({
          type: 'success',
          message: `Task "${updated.title}" (${updated.id}) updated and automatically saved to database!`
        });
        setTimeout(() => setToastNotification(null), 4000);
      } catch (err: any) {
        console.error('Error saving updated task to database:', err);
        setToastNotification({
          type: 'error',
          message: `Failed to update database: ${err.message || 'Unknown error'}`
        });
      }

      if (taskData.googleSyncEmail || taskData.googleCalendarEventId || taskData.googleTaskId) {
        setToastNotification({
          type: 'success',
          message: `Task updated & auto-fixed to Google Calendar & Google Tasks (${taskData.googleSyncEmail || 'dhananjeiyan.backup@gmail.com'})`
        });
        setTimeout(() => setToastNotification(null), 5000);
      }
    } else {
      // Create new task with guaranteed unique ID to prevent overwriting existing tasks
      let newId = taskData.id;
      if (!newId || tasks.some(t => t.id === newId)) {
        newId = generateTaskId(tasks);
      }
      while (tasks.some(t => t.id === newId)) {
        newId = generateTaskId([...tasks, { id: newId } as Task]);
      }

      const newTask: Task = {
        id: newId,
        title: taskData.title || 'Untitled Task',
        description: taskData.description || '',
        category: taskData.category || 'DEPARTMENT_WORK',
        subcategory: taskData.subcategory || 'General',
        priority: taskData.priority || 'MEDIUM',
        status: taskData.status || 'NEW',
        startDate: taskData.startDate || undefined,
        dueDate: taskData.dueDate || '',
        reminderDate: taskData.reminderDate || undefined,
        assignedTo: taskData.assignedTo || '',
        relatedOrganization: taskData.relatedOrganization || '',
        estimatedTimeHours: taskData.estimatedTimeHours || 1,
        createdDate: taskData.createdDate || getTodayFormatted(),
        isArchived: false,
        notes: taskData.notes || [],
        activityLogs: taskData.activityLogs || [
          {
            id: `act_${Date.now()}`,
            action: 'Created',
            description: 'Task created.',
            timestamp: new Date().toLocaleString()
          }
        ],
        followUpRequired: taskData.followUpRequired || false,
        contact: taskData.contact,
        placement: taskData.placement,
        innovation: taskData.innovation,
        recurrence: taskData.recurrence || 'NONE',
        googleCalendarEventId: taskData.googleCalendarEventId,
        googleCalendarLink: taskData.googleCalendarLink,
        googleTaskId: taskData.googleTaskId,
        googleSyncEmail: taskData.googleSyncEmail
      };

      try {
        await persistTaskAuto(newTask);
        setTasks(prev => {
          const filtered = prev.filter(t => t.id !== newTask.id);
          return [newTask, ...filtered];
        });
        setToastNotification({
          type: 'success',
          message: `Task "${newTask.title}" (${newTask.id}) automatically added to database!`
        });
        setTimeout(() => setToastNotification(null), 4000);
      } catch (err: any) {
        console.error('Error saving new task to database:', err);
        setToastNotification({
          type: 'error',
          message: `Failed to save new task to database: ${err.message || 'Unknown error'}`
        });
      }

      if (taskData.googleSyncEmail || taskData.googleCalendarEventId || taskData.googleTaskId) {
        setToastNotification({
          type: 'success',
          message: `Task "${newTask.title}" fixed automatically to Google Calendar & Google Tasks for ${newTask.googleSyncEmail || 'dhananjeiyan.backup@gmail.com'}`
        });
        setTimeout(() => setToastNotification(null), 6000);
      }
    }

    setIsFormModalOpen(false);
    setEditingTask(null);
  };

  const handleDeleteTask = async (taskId: string) => {
    setTasks(prev => prev.filter(t => t.id !== taskId));
    if (selectedTask?.id === taskId) {
      setSelectedTask(null);
      setIsDetailModalOpen(false);
    }
    try {
      await deleteTaskAuto(taskId);
      setToastNotification({
        type: 'info',
        message: `Task ${taskId} removed from database.`
      });
      setTimeout(() => setToastNotification(null), 3000);
    } catch (err: any) {
      console.error('Error deleting task from database:', err);
    }
  };

  const handleDuplicateTask = async (task: Task) => {
    let newId = generateTaskId(tasks);
    while (tasks.some(t => t.id === newId)) {
      newId = generateTaskId([...tasks, { id: newId } as Task]);
    }

    const duplicated: Task = {
      ...task,
      id: newId,
      title: `${task.title} (Copy)`,
      createdDate: getTodayFormatted(),
      status: 'NEW',
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Duplicated',
          description: `Duplicated from ${task.id}.`,
          timestamp: new Date().toLocaleString()
        }
      ]
    };

    setTasks(prev => [duplicated, ...prev]);
    try {
      await persistTaskAuto(duplicated);
      setToastNotification({
        type: 'success',
        message: `Task duplicated as ${duplicated.id} and automatically saved to database.`
      });
      setTimeout(() => setToastNotification(null), 3000);
    } catch (err: any) {
      console.error('Error saving duplicated task to database:', err);
    }
  };

  const handleUpdateStatus = async (taskId: string, newStatus: TaskStatus) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) return;

    const updated: Task = {
      ...existing,
      status: newStatus,
      completionDate: newStatus === 'COMPLETED' ? getTodayFormatted() : undefined,
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Status Change',
          description: `Status updated from ${existing.status} to ${newStatus}.`,
          timestamp: new Date().toLocaleString()
        },
        ...(existing.activityLogs || [])
      ]
    };

    setTasks(prev => prev.map(t => t.id === taskId ? updated : t));
    if (selectedTask && selectedTask.id === taskId) {
      setSelectedTask(updated);
    }

    try {
      await persistTaskAuto(updated);
    } catch (err: any) {
      console.error('Error updating task status in database:', err);
    }
  };

  const handleAddNote = async (taskId: string, note: string) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) return;

    const updatedNotes = [...(existing.notes || []), `${new Date().toLocaleDateString()}: ${note}`];
    const updated: Task = {
      ...existing,
      notes: updatedNotes,
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Note Added',
          description: `Added note: "${note.substring(0, 30)}..."`,
          timestamp: new Date().toLocaleString()
        },
        ...(existing.activityLogs || [])
      ]
    };

    setTasks(prev => prev.map(t => t.id === taskId ? updated : t));
    if (selectedTask && selectedTask.id === taskId) {
      setSelectedTask(updated);
    }

    try {
      await persistTaskAuto(updated);
    } catch (err: any) {
      console.error('Error saving note in database:', err);
    }
  };

  const handleAddFollowUpLog = async (taskId: string, logNote: string, nextDate?: string) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) return;

    const updatedContact = existing.contact ? {
      ...existing.contact,
      lastContactedDate: getTodayFormatted(),
      nextFollowUpDate: nextDate || existing.contact.nextFollowUpDate,
      notes: `${existing.contact.notes ? existing.contact.notes + ' | ' : ''}${getTodayFormatted()}: ${logNote}`
    } : undefined;

    const updated: Task = {
      ...existing,
      contact: updatedContact,
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Follow-up Logged',
          description: `Follow-up contact logged. Next date set to ${nextDate || 'N/A'}.`,
          timestamp: new Date().toLocaleString()
        },
        ...(existing.activityLogs || [])
      ]
    };

    setTasks(prev => prev.map(t => t.id === taskId ? updated : t));
    if (selectedTask && selectedTask.id === taskId) {
      setSelectedTask(updated);
    }

    try {
      await persistTaskAuto(updated);
    } catch (err: any) {
      console.error('Error saving follow-up in database:', err);
    }
  };

  const handleAddAttachment = async (taskId: string, attachment: Attachment) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) return;

    const currentAttachments = existing.attachments || [];
    const updated: Task = {
      ...existing,
      attachments: [...currentAttachments, attachment],
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Updated',
          description: `Attached project document "${attachment.name}" (${attachment.size}).`,
          timestamp: new Date().toLocaleString()
        },
        ...(existing.activityLogs || [])
      ]
    };

    setTasks(prev => prev.map(t => t.id === taskId ? updated : t));
    if (selectedTask && selectedTask.id === taskId) {
      setSelectedTask(updated);
    }

    try {
      await persistTaskAuto(updated);
    } catch (err: any) {
      console.error('Error saving attachment in database:', err);
    }
  };

  const handleDeleteAttachment = async (taskId: string, attachmentId: string) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) return;

    const currentAttachments = existing.attachments || [];
    const removedAtt = currentAttachments.find(a => a.id === attachmentId);
    const updated: Task = {
      ...existing,
      attachments: currentAttachments.filter(a => a.id !== attachmentId),
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Updated',
          description: `Removed document attachment "${removedAtt?.name || attachmentId}".`,
          timestamp: new Date().toLocaleString()
        },
        ...(existing.activityLogs || [])
      ]
    };

    setTasks(prev => prev.map(t => t.id === taskId ? updated : t));
    if (selectedTask && selectedTask.id === taskId) {
      setSelectedTask(updated);
    }

    try {
      await persistTaskAuto(updated);
    } catch (err: any) {
      console.error('Error deleting attachment in database:', err);
    }
  };

  const handleAddAllToDatabase = async () => {
    if (tasks.length === 0) {
      setToastNotification({
        type: 'info',
        message: 'No tasks to sync yet. Create a fresh task and it will automatically be saved to the database.'
      });
      setTimeout(() => setToastNotification(null), 4000);
      return;
    }
    try {
      setIsLoadingDb(true);
      const count = await batchPersistTasksAuto(tasks);
      setToastNotification({
        type: 'success',
        message: `Successfully synchronized all ${count} tasks to database!`
      });
      setTimeout(() => setToastNotification(null), 5000);
    } catch (err: any) {
      console.error('Error syncing tasks to database:', err);
      setToastNotification({
        type: 'error',
        message: `Error syncing tasks to database: ${err?.message || 'Check database permissions'}`
      });
      setTimeout(() => setToastNotification(null), 5000);
    } finally {
      setIsLoadingDb(false);
    }
  };

  const handleClearAllData = async () => {
    try {
      setIsLoadingDb(true);
      await clearAllTasksAuto(tasks);
      setTasks([]);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
      setToastNotification({
        type: 'info',
        message: 'All tasks have been cleared from database. Ready for fresh entries.'
      });
      setTimeout(() => setToastNotification(null), 4000);
    } catch (err: any) {
      console.error('Error clearing tasks from database:', err);
      setTasks([]);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
    } finally {
      setIsLoadingDb(false);
    }
  };

  const handleImportTasks = async (importedTasks: Task[]) => {
    const freshImported = importedTasks.filter(t => !isLegacyDummyTask(t));
    setTasks(prev => [...freshImported, ...prev]);
    await batchPersistTasksAuto(freshImported);
    setToastNotification({
      type: 'success',
      message: `Imported ${freshImported.length} tasks and automatically saved to database!`
    });
    setTimeout(() => setToastNotification(null), 4000);
  };

  const handleQuickAdd = (categoryPreset?: string, dueDatePreset?: string) => {
    setEditingTask(null);
    setFormCategoryPreset(categoryPreset as MainCategory);
    setFormDueDatePreset(dueDatePreset);
    setIsFormModalOpen(true);
  };

  const handleSelectTask = (task: Task) => {
    setSelectedTask(task);
    setIsDetailModalOpen(true);
  };

  const handleSelectTaskById = (taskId: string) => {
    const t = tasks.find(x => x.id === taskId);
    if (t) {
      handleSelectTask(t);
    }
  };

  // =========================================================================
  // Daily Working Time Tracking Handlers (Auto-Saved to Firestore & MySQL)
  // =========================================================================
  const showToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToastNotification({ message, type });
    setTimeout(() => setToastNotification(null), 4000);
  };

  const handleStartTimer = async (taskId: string) => {
    const targetTask = tasks.find(t => t.id === taskId);
    if (!targetTask) return;

    const now = new Date();
    const startTimeHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    setActiveTimer({
      taskId,
      startedAtIso: now.toISOString(),
      startTimeHHMM
    });

    // Automatically move NEW/PENDING task to IN_PROGRESS when work begins
    if (targetTask.status === 'NEW' || targetTask.status === 'PENDING') {
      await handleUpdateStatus(taskId, 'IN_PROGRESS');
    }
    showToast(`Started Daily Working timer for "${targetTask.title}"`, 'info');
  };

  const handleStopTimer = async (
    outcome: 'COMPLETED' | 'IN_PROGRESS' | 'PENDING',
    remarks: string
  ) => {
    if (!activeTimer) return;
    const now = new Date();
    const endTimeHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const elapsedMins = Math.max(
      1,
      Math.round((now.getTime() - new Date(activeTimer.startedAtIso).getTime()) / 60000)
    );
    const timerTaskId = activeTimer.taskId;
    const startHHMM = activeTimer.startTimeHHMM;
    setActiveTimer(null);

    await handleAddWorkSession(
      { taskId: timerTaskId },
      {
        date: getTodayFormatted(),
        startTime: startHHMM,
        endTime: endTimeHHMM,
        durationMinutes: elapsedMins,
        outcome,
        remarks
      }
    );
  };

  const handleCancelTimer = () => {
    setActiveTimer(null);
    showToast('Active timer discarded.', 'info');
  };

  const handleAddWorkSession = async (
    target: { taskId?: string; newTaskTitle?: string; category?: MainCategory },
    sessionInput: Omit<WorkSession, 'id' | 'createdAt'>
  ) => {
    const newSession: WorkSession = {
      ...sessionInput,
      id: `ws_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString()
    };

    const nextStatus: TaskStatus =
      sessionInput.outcome === 'COMPLETED'
        ? 'COMPLETED'
        : sessionInput.outcome === 'PENDING'
        ? 'PENDING'
        : 'IN_PROGRESS';

    if (target.newTaskTitle) {
      let newId = generateTaskId(tasks);
      while (tasks.some(t => t.id === newId)) {
        newId = generateTaskId([...tasks, { id: newId } as Task]);
      }
      const totalHours = Number((newSession.durationMinutes / 60).toFixed(2));
      const createdTask: Task = {
        id: newId,
        title: target.newTaskTitle,
        description: sessionInput.remarks || '',
        category: target.category || 'DEPARTMENT_WORK',
        subcategory: 'General',
        priority: 'MEDIUM',
        status: nextStatus,
        createdDate: getTodayFormatted(),
        dueDate: sessionInput.date || getTodayFormatted(),
        completionDate: nextStatus === 'COMPLETED' ? sessionInput.date : undefined,
        actualTimeHours: totalHours,
        workSessions: [newSession],
        notes: sessionInput.remarks ? [`${sessionInput.date}: ${sessionInput.remarks}`] : [],
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            action: 'Work Session Logged',
            description: `Logged ${formatMinutesToReadable(newSession.durationMinutes)} (${newSession.startTime}–${newSession.endTime})${newSession.remarks ? ` — ${newSession.remarks}` : ''}`,
            timestamp: new Date().toLocaleString()
          }
        ],
        recurrence: 'NONE',
        isArchived: false
      };

      setTasks(prev => [createdTask, ...prev]);
      try {
        await persistTaskAuto(createdTask);
        showToast(
          `Created "${createdTask.title}" & saved ${formatMinutesToReadable(newSession.durationMinutes)} work session to database!`,
          'success'
        );
      } catch (err: any) {
        console.error('Error saving new task + work session:', err);
        showToast(`Failed to save work session: ${err?.message || 'Database error'}`, 'error');
      }
      return;
    }

    if (!target.taskId) return;
    const existing = tasks.find(t => t.id === target.taskId);
    if (!existing) return;

    const updatedSessions = [newSession, ...(existing.workSessions || [])];
    const totalMinutes = updatedSessions.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
    const updatedTask: Task = {
      ...existing,
      status: nextStatus,
      completionDate: nextStatus === 'COMPLETED' ? sessionInput.date : existing.completionDate,
      actualTimeHours: Number((totalMinutes / 60).toFixed(2)),
      workSessions: updatedSessions,
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Work Session Logged',
          description: `Logged ${formatMinutesToReadable(newSession.durationMinutes)} (${newSession.startTime}–${newSession.endTime}) · ${newSession.outcome}${newSession.remarks ? ` — ${newSession.remarks}` : ''}`,
          timestamp: new Date().toLocaleString()
        },
        ...(existing.activityLogs || [])
      ]
    };

    setTasks(prev => prev.map(t => (t.id === updatedTask.id ? updatedTask : t)));
    if (selectedTask?.id === updatedTask.id) {
      setSelectedTask(updatedTask);
    }

    try {
      await persistTaskAuto(updatedTask);
      showToast(
        `Saved ${formatMinutesToReadable(newSession.durationMinutes)} work session for "${updatedTask.title}" to database!`,
        'success'
      );
    } catch (err: any) {
      console.error('Error saving work session:', err);
      showToast(`Failed to save work session: ${err?.message || 'Database error'}`, 'error');
    }
  };

  const handleUpdateWorkSession = async (
    taskId: string,
    sessionId: string,
    updates: Partial<WorkSession>
  ) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) return;

    const updatedSessions = (existing.workSessions || []).map(s =>
      s.id === sessionId ? { ...s, ...updates } : s
    );
    const totalMinutes = updatedSessions.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
    const updatedTask: Task = {
      ...existing,
      actualTimeHours: Number((totalMinutes / 60).toFixed(2)),
      workSessions: updatedSessions
    };

    setTasks(prev => prev.map(t => (t.id === taskId ? updatedTask : t)));
    if (selectedTask?.id === taskId) {
      setSelectedTask(updatedTask);
    }

    try {
      await persistTaskAuto(updatedTask);
      showToast('Work session updated and saved to database.', 'success');
    } catch (err: any) {
      console.error('Error updating work session:', err);
      showToast('Failed to update work session in database.', 'error');
    }
  };

  const handleDeleteWorkSession = async (taskId: string, sessionId: string) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) return;

    const updatedSessions = (existing.workSessions || []).filter(s => s.id !== sessionId);
    const totalMinutes = updatedSessions.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
    const updatedTask: Task = {
      ...existing,
      actualTimeHours: Number((totalMinutes / 60).toFixed(2)),
      workSessions: updatedSessions
    };

    setTasks(prev => prev.map(t => (t.id === taskId ? updatedTask : t)));
    if (selectedTask?.id === taskId) {
      setSelectedTask(updatedTask);
    }

    try {
      await persistTaskAuto(updatedTask);
      showToast('Work session removed from database.', 'info');
    } catch (err: any) {
      console.error('Error deleting work session:', err);
    }
  };

  // =========================================================================
  // Meeting Notes (MoM), Template Settings & Point -> Task / Follow-up Handlers
  // =========================================================================
  const handleSaveMeeting = async (meeting: MeetingNote) => {
    setMeetings(prev => {
      const exists = prev.some(m => m.id === meeting.id);
      const next = exists
        ? prev.map(m => (m.id === meeting.id ? meeting : m))
        : [meeting, ...prev];
      return next.sort((a, b) =>
        `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`)
      );
    });
    try {
      await saveMeetingToDb(meeting);
      showToast(`Meeting "${meeting.title}" (${meeting.refNumber}) saved to database!`, 'success');
    } catch (err: any) {
      console.error('Error saving meeting note to Firestore:', err);
      showToast(`Failed to save meeting note: ${err?.message || 'Database error'}`, 'error');
    }
  };

  const handleDeleteMeeting = async (meetingId: string) => {
    setMeetings(prev => prev.filter(m => m.id !== meetingId));
    try {
      await deleteMeetingFromDb(meetingId);
      showToast('Meeting note deleted from database.', 'info');
    } catch (err: any) {
      console.error('Error deleting meeting note:', err);
      showToast('Failed to delete meeting note from database.', 'error');
    }
  };

  const handleSaveMomTemplate = async (config: MomTemplateConfig) => {
    const merged: MomTemplateConfig = {
      ...DEFAULT_MOM_TEMPLATE,
      ...config,
      updatedAt: new Date().toISOString()
    };
    setMomTemplate(merged);
    try {
      localStorage.setItem(MOM_TEMPLATE_STORAGE_KEY, JSON.stringify(merged));
    } catch {}
    try {
      await saveMomTemplateToDb(merged);
      showToast('MoM format template & header files saved to database!', 'success');
    } catch (err: any) {
      console.error('Error saving MoM template to Firestore:', err);
      showToast(`Saved locally, but cloud sync failed: ${err?.message || 'Check file size'}`, 'error');
    }
  };

  const allocateUniqueTaskId = (): string => {
    const currentList = tasksRef.current;
    let newId = generateTaskId(currentList);
    while (currentList.some(t => t.id === newId)) {
      newId = generateTaskId([...currentList, { id: newId } as Task]);
    }
    return newId;
  };

  const handleConvertPointToTask = async (
    meeting: MeetingNote,
    point: MeetingPoint
  ): Promise<string | undefined> => {
    if (point.addedToTaskId) return point.addedToTaskId;

    const newId = allocateUniqueTaskId();
    const newTask: Task = {
      id: newId,
      title: point.text,
      description: `Action item from Meeting: ${meeting.title} (${meeting.refNumber || meeting.id})${meeting.date ? ` on ${meeting.date}` : ''}.${point.remarks ? `\nRemarks: ${point.remarks}` : ''}`,
      category: 'DEPARTMENT_WORK',
      subcategory: 'Department Meetings',
      priority: point.priority || 'MEDIUM',
      status: 'NEW',
      createdDate: getTodayFormatted(),
      dueDate: point.dueDate || meeting.date || getTodayFormatted(),
      assignedTo: point.owner || meeting.chairperson || '',
      relatedOrganization: meeting.department || meeting.venue || '',
      estimatedTimeHours: 1,
      isArchived: false,
      recurrence: 'NONE',
      notes: [
        `Origin: MoM ${meeting.refNumber || meeting.id} — ${meeting.title}`,
        ...(point.remarks ? [`Remarks: ${point.remarks}`] : [])
      ],
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Created',
          description: `Converted from meeting note "${meeting.title}" (${meeting.refNumber || meeting.id}).`,
          timestamp: new Date().toLocaleString()
        }
      ]
    };

    tasksRef.current = [newTask, ...tasksRef.current];
    setTasks(prev => [newTask, ...prev.filter(t => t.id !== newTask.id)]);

    const updatedMeeting: MeetingNote = {
      ...meeting,
      updatedAt: new Date().toISOString(),
      points: (meeting.points || []).map(p =>
        p.id === point.id ? { ...p, addedToTaskId: newTask.id } : p
      )
    };
    setMeetings(prev => {
      const exists = prev.some(m => m.id === updatedMeeting.id);
      return exists
        ? prev.map(m => (m.id === updatedMeeting.id ? updatedMeeting : m))
        : [updatedMeeting, ...prev];
    });

    try {
      await persistTaskAuto(newTask);
      await saveMeetingToDb(updatedMeeting);
      showToast(`Added "${newTask.title}" to Tasks (${newTask.id}) and saved to database!`, 'success');
      return newTask.id;
    } catch (err: any) {
      console.error('Error converting meeting point to task:', err);
      showToast(`Failed to save task: ${err?.message || 'Database error'}`, 'error');
      return undefined;
    }
  };

  const handleConvertPointToFollowUp = async (
    meeting: MeetingNote,
    point: MeetingPoint
  ): Promise<string | undefined> => {
    if (point.addedToFollowUpId) return point.addedToFollowUpId;

    const newId = allocateUniqueTaskId();
    const followUpDate = point.dueDate || meeting.date || getTodayFormatted();
    const newFollowUp: Task = {
      id: newId,
      title: point.text,
      description: `Follow-up from Meeting: ${meeting.title} (${meeting.refNumber || meeting.id})${meeting.date ? ` on ${meeting.date}` : ''}.${point.remarks ? `\nRemarks: ${point.remarks}` : ''}`,
      category: 'FOLLOW_UPS',
      subcategory: 'Faculty Follow-up',
      priority: point.priority || 'HIGH',
      status: 'PENDING',
      createdDate: getTodayFormatted(),
      dueDate: followUpDate,
      assignedTo: point.owner || meeting.chairperson || '',
      relatedOrganization: meeting.department || meeting.venue || '',
      followUpRequired: true,
      followUpDate,
      contact: {
        personName: point.owner || meeting.chairperson || 'Meeting Participant',
        departmentOrOrg: meeting.department || meeting.venue || meeting.title,
        contactType: 'In-Person',
        lastContactedDate: meeting.date || getTodayFormatted(),
        nextFollowUpDate: followUpDate,
        notes: point.remarks || `Follow-up logged from MoM ${meeting.refNumber || meeting.id}: ${point.text}`,
        status: 'Pending'
      },
      estimatedTimeHours: 1,
      isArchived: false,
      recurrence: 'NONE',
      notes: [
        `Origin: MoM ${meeting.refNumber || meeting.id} — ${meeting.title}`,
        ...(point.remarks ? [`Remarks: ${point.remarks}`] : [])
      ],
      activityLogs: [
        {
          id: `act_${Date.now()}`,
          action: 'Follow-up Logged',
          description: `Converted from meeting note "${meeting.title}" (${meeting.refNumber || meeting.id}).`,
          timestamp: new Date().toLocaleString()
        }
      ]
    };

    tasksRef.current = [newFollowUp, ...tasksRef.current];
    setTasks(prev => [newFollowUp, ...prev.filter(t => t.id !== newFollowUp.id)]);

    const updatedMeeting: MeetingNote = {
      ...meeting,
      updatedAt: new Date().toISOString(),
      points: (meeting.points || []).map(p =>
        p.id === point.id ? { ...p, addedToFollowUpId: newFollowUp.id } : p
      )
    };
    setMeetings(prev => {
      const exists = prev.some(m => m.id === updatedMeeting.id);
      return exists
        ? prev.map(m => (m.id === updatedMeeting.id ? updatedMeeting : m))
        : [updatedMeeting, ...prev];
    });

    try {
      await persistTaskAuto(newFollowUp);
      await saveMeetingToDb(updatedMeeting);
      showToast(`Added "${newFollowUp.title}" to Follow-ups (${newFollowUp.id}) and saved to database!`, 'success');
      return newFollowUp.id;
    } catch (err: any) {
      console.error('Error converting meeting point to follow-up:', err);
      showToast(`Failed to save follow-up: ${err?.message || 'Database error'}`, 'error');
      return undefined;
    }
  };

  // Render main content area based on currentView
  const renderMainContent = () => {
    switch (currentView) {
      case 'DASHBOARD':
        return (
          <DashboardView
            tasks={tasks}
            searchQuery={searchQuery}
            activeTimer={activeTimer}
            onStartTimer={handleStartTimer}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAdd={handleQuickAdd}
            onNavigateToView={handleNavigateToView}
            onNavigateToCategory={handleNavigateToCategory}
          />
        );

      case 'DAILY_WORKING':
        return (
          <DailyWorkingView
            tasks={tasks}
            activeTimer={activeTimer}
            onStartTimer={handleStartTimer}
            onStopTimer={handleStopTimer}
            onCancelTimer={handleCancelTimer}
            onAddWorkSession={handleAddWorkSession}
            onUpdateWorkSession={handleUpdateWorkSession}
            onDeleteWorkSession={handleDeleteWorkSession}
            onSelectTask={handleSelectTask}
            onShowToast={showToast}
          />
        );

      case 'MEETING_NOTES':
        return (
          <MeetingNotesView
            meetings={meetings}
            momTemplate={momTemplate}
            onSaveMeeting={handleSaveMeeting}
            onDeleteMeeting={handleDeleteMeeting}
            onConvertPointToTask={handleConvertPointToTask}
            onConvertPointToFollowUp={handleConvertPointToFollowUp}
            onSelectTaskById={handleSelectTaskById}
            onOpenMomSettings={() => {
              setSettingsInitialTab('MOM_TEMPLATE');
              setIsSettingsOpen(true);
            }}
            onShowToast={showToast}
          />
        );

      case 'DEPARTMENT_WORK':
        return (
          <DepartmentDashboardView
            tasks={tasks}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAdd={handleQuickAdd}
          />
        );

      case 'INNOVATION_HUB':
        return (
          <InnovationHubView
            tasks={tasks}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAdd={handleQuickAdd}
          />
        );

      case 'FOLLOW_UPS':
        return (
          <FollowUpView
            tasks={tasks}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAdd={handleQuickAdd}
            onAddFollowUpLog={handleAddFollowUpLog}
          />
        );

      case 'CALENDAR':
        return (
          <CalendarView
            tasks={tasks}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAddForDate={(dateStr) => handleQuickAdd(undefined, dateStr)}
            onOpenGoogleCalendarModal={() => setIsGoogleCalendarOpen(true)}
          />
        );

      case 'KANBAN':
        return (
          <KanbanView
            tasks={tasks}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAdd={() => handleQuickAdd()}
          />
        );

      case 'REPORTS':
        return (
          <ReportsView 
            tasks={tasks}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAdd={() => handleQuickAdd()}
          />
        );

      case 'TOP_PRIORITY':
        return (
          <MyTasksView
            tasks={tasks}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAdd={() => handleQuickAdd('TOP_PRIORITY')}
            initialFilter="CRITICAL"
          />
        );

      case 'INSTITUTIONAL_WORK':
        return (
          <MyTasksView
            tasks={tasks.filter(t => t.category === 'INSTITUTIONAL_WORK')}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAdd={() => handleQuickAdd('INSTITUTIONAL_WORK')}
          />
        );

      case 'PERSONAL_WORK':
        return (
          <MyTasksView
            tasks={tasks.filter(t => t.category === 'PERSONAL_WORK')}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAdd={() => handleQuickAdd('PERSONAL_WORK')}
          />
        );

      case 'HOME_WORKS':
        return (
          <MyTasksView
            tasks={tasks.filter(t => t.category === 'HOME_WORKS')}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAdd={() => handleQuickAdd('HOME_WORKS')}
          />
        );

      case 'MY_TASKS':
      default:
        return (
          <MyTasksView
            tasks={tasks}
            onSelectTask={handleSelectTask}
            onUpdateStatus={handleUpdateStatus}
            onQuickAdd={() => handleQuickAdd()}
          />
        );
    }
  };

  return (
    <div className="h-screen h-dvh w-full bg-white dark:bg-[#0B0F1A] text-[#1A1D2B] dark:text-slate-100 flex overflow-hidden antialiased selection:bg-[#6C47FF] selection:text-white">
      {/* Left Navigation Sidebar */}
      <Sidebar
        currentView={currentView}
        onNavigateView={handleNavigateToView}
        onNavigateCategory={handleNavigateToCategory}
        selectedCategory={selectedCategory}
        tasks={tasks}
        meetingsCount={meetings.length}
        activeTimer={activeTimer}
        onQuickAdd={handleQuickAdd}
        onOpenGoogleCalendar={() => setIsGoogleCalendarOpen(true)}
        onOpenGoogleTasks={() => setIsGoogleTasksOpen(true)}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      {/* Center Column: Minimal Top Bar + Main Content */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-white dark:bg-[#0B0F1A]">
        <Header
          tasks={tasks}
          unreadNotificationCount={notifications.length}
          onOpenNotifications={() => setIsNotificationOpen(true)}
          onOpenSettings={() => {
            setSettingsInitialTab('GENERAL');
            setIsSettingsOpen(true);
          }}
          onOpenMysqlModal={() => setIsMysqlModalOpen(true)}
          onOpenGoogleCalendar={() => setIsGoogleCalendarOpen(true)}
          onOpenGoogleTasks={() => setIsGoogleTasksOpen(true)}
          onOpenDailyWorking={() => handleNavigateToView('DAILY_WORKING')}
          onQuickAdd={() => handleQuickAdd()}
          onClearAllData={handleClearAllData}
          onAddAllToDb={handleAddAllToDatabase}
          isDarkMode={isDarkMode}
          onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSelectTask={handleSelectTask}
          onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        />

        {/* Floating Auto-Sync Notification Banner */}
        {toastNotification && (
          <div className={`fixed top-16 right-4 z-50 max-w-md ${
            toastNotification.type === 'error'
              ? 'bg-rose-600 border-rose-400'
              : toastNotification.type === 'info'
              ? 'bg-[#6C47FF] border-indigo-400'
              : 'bg-emerald-600 border-emerald-400'
          } text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-3 border`}>
            {toastNotification.type === 'error' ? (
              <AlertCircle className="w-5 h-5 shrink-0 text-rose-200" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-200" />
            )}
            <p className="text-xs font-semibold leading-relaxed flex-1">
              {toastNotification.message}
            </p>
            <button
              onClick={() => setToastNotification(null)}
              className="p-1 hover:bg-black/20 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Main Scrollable Workspace */}
        <main className="flex-1 min-w-0 overflow-y-auto px-5 py-6 sm:px-8 sm:py-7 lg:px-10 custom-scrollbar">
          <div className="max-w-5xl mx-auto w-full min-w-0">
            {renderMainContent()}
          </div>
        </main>
      </div>

      {/* Right Pastel Schedule & Live Daily Working Column (xl screens) */}
      <RightSchedulePanel
        tasks={tasks}
        unreadNotificationCount={notifications.length}
        activeTimer={activeTimer}
        onOpenNotifications={() => setIsNotificationOpen(true)}
        onSelectTask={handleSelectTask}
        onNavigateView={handleNavigateToView}
        onQuickAdd={() => handleQuickAdd()}
      />

      {/* Task Creation / Editing Modal */}
      <TaskFormModal
        isOpen={isFormModalOpen}
        onClose={() => { 
          setIsFormModalOpen(false); 
          setEditingTask(null);
          setFormCategoryPreset(undefined);
          setFormDueDatePreset(undefined);
        }}
        onSave={handleSaveTask}
        editingTask={editingTask}
        tasks={tasks}
        categoryPreset={formCategoryPreset}
        defaultDueDate={formDueDatePreset}
      />

      {/* Task Detail View Modal */}
      <TaskDetailModal
        task={selectedTask}
        isOpen={isDetailModalOpen}
        onClose={() => { setIsDetailModalOpen(false); setSelectedTask(null); }}
        onEdit={(task) => {
          setIsDetailModalOpen(false);
          setEditingTask(task);
          setIsFormModalOpen(true);
        }}
        onDelete={handleDeleteTask}
        onDuplicate={handleDuplicateTask}
        onUpdateStatus={handleUpdateStatus}
        onAddNote={handleAddNote}
        onAddFollowUpLog={handleAddFollowUpLog}
        onAddAttachment={handleAddAttachment}
        onDeleteAttachment={handleDeleteAttachment}
      />

      {/* Notification Drawer */}
      <NotificationDrawer
        isOpen={isNotificationOpen}
        onClose={() => setIsNotificationOpen(false)}
        notifications={notifications}
        onSelectTaskById={handleSelectTaskById}
        onMarkAllRead={() => {}}
      />

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        initialTab={settingsInitialTab}
        onClose={() => setIsSettingsOpen(false)}
        tasks={tasks}
        momTemplate={momTemplate}
        onSaveMomTemplate={handleSaveMomTemplate}
        onImportData={handleImportTasks}
        onClearAllData={handleClearAllData}
        onAddAllToDb={handleAddAllToDatabase}
        onOpenMysqlModal={() => setIsMysqlModalOpen(true)}
        onShowToast={(message, type) => {
          setToastNotification({ message, type });
          setTimeout(() => setToastNotification(null), 4000);
        }}
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
      />

      {/* AWS MySQL & phpMyAdmin Integration Modal */}
      <AwsMysqlModal
        isOpen={isMysqlModalOpen}
        onClose={() => {
          setIsMysqlModalOpen(false);
          refreshMysqlStatus();
        }}
        tasks={tasks}
        onTasksLoadedFromMysql={async (mysqlTasks) => {
          const freshMysqlTasks = mysqlTasks.filter(t => !isLegacyDummyTask(t));
          setTasks(freshMysqlTasks);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(freshMysqlTasks));
          } catch (e) {}
          if (freshMysqlTasks.length > 0) {
            await batchSaveTasksToDb(freshMysqlTasks).catch(() => {});
          }
        }}
        onShowToast={(message, type) => {
          setToastNotification({ message, type });
          setTimeout(() => setToastNotification(null), 4000);
        }}
      />

      {/* Google Calendar & Daily Reminders Modal */}
      <GoogleCalendarModal
        isOpen={isGoogleCalendarOpen}
        onClose={() => setIsGoogleCalendarOpen(false)}
        tasks={tasks}
      />

      {/* Google Tasks Integration Modal */}
      <GoogleTasksModal
        isOpen={isGoogleTasksOpen}
        onClose={() => setIsGoogleTasksOpen(false)}
        tasks={tasks}
        onImportTask={handleSaveTask}
      />

    </div>
  );
}
