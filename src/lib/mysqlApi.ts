import { Task, MeetingNote, MomTemplateConfig, AssigneeContact, CustomCategoryItem } from '../types';

export interface MysqlStatusResponse {
  connected: boolean;
  message: string;
  host?: string;
  database?: string;
  tableExists?: boolean;
  taskCount?: number;
  meetingCount?: number;
}

export interface MysqlFullWorkspaceData {
  tasks: Task[];
  meetings: MeetingNote[];
  momTemplate: MomTemplateConfig | null;
  appPrefs: {
    isDarkMode?: boolean;
    activeTimer?: { taskId: string; startedAtIso: string; startTimeHHMM: string } | null;
    assigneeDirectory?: AssigneeContact[];
    customCategories?: CustomCategoryItem[];
    updatedAt?: string;
  } | null;
}

export async function checkMysqlStatus(): Promise<MysqlStatusResponse> {
  try {
    const res = await fetch('/api/mysql/status');
    return await res.json();
  } catch (err: any) {
    return {
      connected: false,
      message: `Failed to contact backend API: ${err.message || 'Network error'}`
    };
  }
}

export async function getMysqlSchemaText(): Promise<{ sql: string; database: string; host: string }> {
  const res = await fetch('/api/mysql/schema');
  if (!res.ok) throw new Error('Failed to fetch SQL schema definition');
  return await res.json();
}

export async function initializeMysqlTables(): Promise<{ success: boolean; message: string }> {
  const res = await fetch('/api/mysql/init-tables', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  });
  return await res.json();
}

// =========================================================================
// Tasks
// =========================================================================
export async function fetchTasksFromMysql(): Promise<Task[]> {
  const res = await fetch('/api/mysql/tasks');
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.message || 'Failed to fetch tasks from MySQL');
  }
  return data.tasks || [];
}

export async function saveTaskToMysqlApi(task: Task): Promise<void> {
  const res = await fetch('/api/mysql/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(task)
  });
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.message || 'Failed to save task to MySQL');
  }
}

export async function batchSaveTasksToMysqlApi(tasks: Task[]): Promise<number> {
  const res = await fetch('/api/mysql/tasks/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tasks })
  });
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.message || 'Failed to batch save tasks to MySQL');
  }
  return data.count || 0;
}

export async function deleteTaskFromMysqlApi(taskId: string): Promise<void> {
  const res = await fetch(`/api/mysql/tasks/${encodeURIComponent(taskId)}`, {
    method: 'DELETE'
  });
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.message || 'Failed to delete task from MySQL');
  }
}

export async function clearAllTasksFromMysqlApi(): Promise<void> {
  const res = await fetch('/api/mysql/tasks', {
    method: 'DELETE'
  });
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.message || 'Failed to clear tasks from MySQL');
  }
}

// =========================================================================
// Meeting Notes (MoM)
// =========================================================================
export async function fetchMeetingsFromMysql(): Promise<MeetingNote[]> {
  const res = await fetch('/api/mysql/meetings');
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.message || 'Failed to fetch meetings from MySQL');
  }
  return data.meetings || [];
}

export async function saveMeetingToMysqlApi(meeting: MeetingNote): Promise<void> {
  const res = await fetch('/api/mysql/meetings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(meeting)
  });
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.message || 'Failed to save meeting to MySQL');
  }
}

export async function batchSaveMeetingsToMysqlApi(meetings: MeetingNote[]): Promise<number> {
  const res = await fetch('/api/mysql/meetings/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ meetings })
  });
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.message || 'Failed to batch save meetings to MySQL');
  }
  return data.count || 0;
}

export async function deleteMeetingFromMysqlApi(meetingId: string): Promise<void> {
  const res = await fetch(`/api/mysql/meetings/${encodeURIComponent(meetingId)}`, {
    method: 'DELETE'
  });
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.message || 'Failed to delete meeting from MySQL');
  }
}

// =========================================================================
// App Settings (MoM Template & Preferences) + Full Workspace Sync
// =========================================================================
export async function saveSettingToMysqlApi(
  key: 'mom_template' | 'app_prefs',
  value: Record<string, any>
): Promise<void> {
  const res = await fetch(`/api/mysql/settings/${encodeURIComponent(key)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value)
  });
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.message || `Failed to save ${key} to MySQL`);
  }
}

export async function syncAllToMysqlApi(payload: {
  tasks: Task[];
  meetings: MeetingNote[];
  momTemplate: MomTemplateConfig;
  appPrefs?: Record<string, any>;
}): Promise<{ taskCount: number; meetingCount: number; message: string }> {
  const res = await fetch('/api/mysql/sync-all', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.message || 'Failed to sync all workspace data to MySQL');
  }
  return {
    taskCount: data.taskCount || 0,
    meetingCount: data.meetingCount || 0,
    message: data.message
  };
}

export async function fetchAllFromMysqlApi(): Promise<MysqlFullWorkspaceData> {
  const res = await fetch('/api/mysql/all');
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.message || 'Failed to load workspace data from MySQL');
  }
  return {
    tasks: data.tasks || [],
    meetings: data.meetings || [],
    momTemplate: data.momTemplate || null,
    appPrefs: data.appPrefs || null
  };
}
