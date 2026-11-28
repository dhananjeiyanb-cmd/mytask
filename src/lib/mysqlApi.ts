import { Task } from '../types';

export interface MysqlStatusResponse {
  connected: boolean;
  message: string;
  host?: string;
  database?: string;
  tableExists?: boolean;
  taskCount?: number;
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
