import mysql from 'mysql2/promise';

export interface MysqlConfig {
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
  ssl?: boolean | object;
}

const ALLOWED_SETTING_KEYS = new Set(['mom_template', 'app_prefs']);

let pool: mysql.Pool | null = null;

export function getMysqlConfig(): MysqlConfig {
  const host = process.env.DB_HOST || process.env.MYSQL_HOST;
  const port = parseInt(process.env.DB_PORT || process.env.MYSQL_PORT || '3306', 10);
  const user = process.env.DB_USER || process.env.MYSQL_USER;
  const password = process.env.DB_PASSWORD || process.env.MYSQL_PASSWORD;
  const database = process.env.DB_NAME || process.env.MYSQL_DATABASE;

  const sslVal = process.env.DB_SSL || process.env.MYSQL_SSL;
  let ssl: boolean | object | undefined = undefined;
  if (sslVal === 'true' || sslVal === '1') {
    ssl = { rejectUnauthorized: false };
  } else if (sslVal && sslVal.startsWith('{')) {
    try {
      ssl = JSON.parse(sslVal);
    } catch {
      ssl = { rejectUnauthorized: false };
    }
  }

  return { host, port, user, password, database, ssl };
}

export function isMysqlConfigured(): boolean {
  const config = getMysqlConfig();
  return Boolean(config.host && config.user && config.database);
}

export function getMysqlPool(): mysql.Pool {
  if (!pool) {
    const config = getMysqlConfig();
    if (!config.host || !config.user || !config.database) {
      throw new Error(
        'AWS MySQL is not configured. Please set DB_HOST, DB_USER, DB_PASSWORD, and DB_NAME in environment variables.'
      );
    }

    pool = mysql.createPool({
      host: config.host,
      port: config.port || 3306,
      user: config.user,
      password: config.password || '',
      database: config.database,
      ssl: config.ssl as any,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      connectTimeout: 10000,
    });
  }
  return pool;
}

const CREATE_TASKS_TABLE_SQL = `CREATE TABLE IF NOT EXISTS \`tasks\` (
  \`id\` VARCHAR(64) NOT NULL,
  \`title\` VARCHAR(255) NOT NULL,
  \`description\` TEXT,
  \`category\` VARCHAR(64) NOT NULL,
  \`subcategory\` VARCHAR(64) NOT NULL,
  \`priority\` VARCHAR(32) NOT NULL,
  \`status\` VARCHAR(32) NOT NULL,
  \`assigned_to\` VARCHAR(128) DEFAULT NULL,
  \`created_date\` VARCHAR(32) DEFAULT NULL,
  \`due_date\` VARCHAR(32) DEFAULT NULL,
  \`completion_date\` VARCHAR(32) DEFAULT NULL,
  \`estimated_time_hours\` DECIMAL(6,2) DEFAULT 0.00,
  \`actual_time_hours\` DECIMAL(6,2) DEFAULT 0.00,
  \`data\` LONGTEXT NOT NULL,
  \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_category\` (\`category\`),
  KEY \`idx_status\` (\`status\`),
  KEY \`idx_priority\` (\`priority\`),
  KEY \`idx_due_date\` (\`due_date\`),
  KEY \`idx_assigned_to\` (\`assigned_to\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`;

const CREATE_MEETINGS_TABLE_SQL = `CREATE TABLE IF NOT EXISTS \`meetings\` (
  \`id\` VARCHAR(64) NOT NULL,
  \`ref_number\` VARCHAR(64) DEFAULT NULL,
  \`title\` VARCHAR(255) NOT NULL,
  \`meeting_date\` VARCHAR(32) DEFAULT NULL,
  \`start_time\` VARCHAR(16) DEFAULT NULL,
  \`end_time\` VARCHAR(16) DEFAULT NULL,
  \`venue\` VARCHAR(255) DEFAULT NULL,
  \`chairperson\` VARCHAR(128) DEFAULT NULL,
  \`department\` VARCHAR(128) DEFAULT NULL,
  \`data\` LONGTEXT NOT NULL,
  \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_meeting_date\` (\`meeting_date\`),
  KEY \`idx_ref_number\` (\`ref_number\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`;

const CREATE_APP_SETTINGS_TABLE_SQL = `CREATE TABLE IF NOT EXISTS \`app_settings\` (
  \`setting_key\` VARCHAR(64) NOT NULL,
  \`data\` LONGTEXT NOT NULL,
  \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`setting_key\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`;

export const SQL_SCHEMA_DDL = `-- ==========================================================
-- AWS MySQL / phpMyAdmin Schema for WorkManager (Full Auto-Sync)
-- Stores Tasks, Daily Working Sessions, Meeting Notes (MoM),
-- and MoM Header/Format Templates + Workspace Preferences.
-- Run this SQL in phpMyAdmin under the "SQL" tab of your database
-- ==========================================================

${CREATE_TASKS_TABLE_SQL}

${CREATE_MEETINGS_TABLE_SQL}

${CREATE_APP_SETTINGS_TABLE_SQL}
`;

let tablesEnsured = false;

export async function ensureMysqlTables(): Promise<void> {
  if (tablesEnsured) return;
  const activePool = getMysqlPool();
  await activePool.query(CREATE_TASKS_TABLE_SQL);
  await activePool.query(CREATE_MEETINGS_TABLE_SQL);
  await activePool.query(CREATE_APP_SETTINGS_TABLE_SQL);
  tablesEnsured = true;
}

export async function initMysqlSchema(): Promise<{ success: boolean; message: string }> {
  try {
    tablesEnsured = false;
    await ensureMysqlTables();
    return {
      success: true,
      message: 'All tables (tasks, meetings, app_settings) created or verified in AWS MySQL!'
    };
  } catch (err: any) {
    return {
      success: false,
      message: `Failed to create tables in AWS MySQL: ${err.message || err.code}`
    };
  }
}

export async function testMysqlConnection(): Promise<{
  connected: boolean;
  message: string;
  host?: string;
  database?: string;
  tableExists?: boolean;
  taskCount?: number;
  meetingCount?: number;
}> {
  const config = getMysqlConfig();
  if (!config.host || !config.user || !config.database) {
    return {
      connected: false,
      message: 'AWS MySQL environment variables (DB_HOST, DB_USER, DB_NAME) are not configured yet.',
      host: config.host || '(not set)',
      database: config.database || '(not set)'
    };
  }

  try {
    const activePool = getMysqlPool();
    await activePool.query('SELECT 1 as health_check');

    let tableExists = false;
    let taskCount = 0;
    let meetingCount = 0;

    try {
      const [tableCheck]: any = await activePool.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = ? AND table_name IN ('tasks', 'meetings', 'app_settings')",
        [config.database]
      );
      const foundTables = new Set((tableCheck || []).map((r: any) => String(r.table_name || r.TABLE_NAME)));
      tableExists = foundTables.has('tasks') && foundTables.has('meetings') && foundTables.has('app_settings');

      if (foundTables.has('tasks')) {
        const [countResult]: any = await activePool.query('SELECT COUNT(*) as count FROM tasks');
        taskCount = countResult?.[0]?.count || 0;
      }
      if (foundTables.has('meetings')) {
        const [mCountResult]: any = await activePool.query('SELECT COUNT(*) as count FROM meetings');
        meetingCount = mCountResult?.[0]?.count || 0;
      }
    } catch (tblErr) {
      console.warn('Could not inspect MySQL tables:', tblErr);
    }

    return {
      connected: true,
      message: 'Successfully connected to AWS MySQL server!',
      host: config.host,
      database: config.database,
      tableExists,
      taskCount,
      meetingCount
    };
  } catch (error: any) {
    return {
      connected: false,
      message: `Failed to connect to AWS MySQL: ${error.message || error.code || 'Network error'}`,
      host: config.host,
      database: config.database
    };
  }
}

// ============================================================================
// Tasks & Daily Working Sessions
// ============================================================================
export async function getAllTasksFromMysql(): Promise<any[]> {
  await ensureMysqlTables();
  const activePool = getMysqlPool();
  const [rows]: any = await activePool.query(
    'SELECT id, data FROM tasks ORDER BY updated_at DESC'
  );

  return rows.map((row: any) => {
    let taskData = row.data;
    if (typeof taskData === 'string') {
      try {
        taskData = JSON.parse(taskData);
      } catch {}
    }
    return {
      ...taskData,
      id: row.id
    };
  });
}

export async function saveTaskToMysql(task: any): Promise<void> {
  if (!task || typeof task.id !== 'string' || !task.id.trim() || task.id.length > 64) {
    throw new Error('Valid task ID is required');
  }

  await ensureMysqlTables();
  const activePool = getMysqlPool();
  const query = `
    INSERT INTO tasks (
      id, title, description, category, subcategory, priority, status,
      assigned_to, created_date, due_date, completion_date,
      estimated_time_hours, actual_time_hours, data
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      title = VALUES(title),
      description = VALUES(description),
      category = VALUES(category),
      subcategory = VALUES(subcategory),
      priority = VALUES(priority),
      status = VALUES(status),
      assigned_to = VALUES(assigned_to),
      created_date = VALUES(created_date),
      due_date = VALUES(due_date),
      completion_date = VALUES(completion_date),
      estimated_time_hours = VALUES(estimated_time_hours),
      actual_time_hours = VALUES(actual_time_hours),
      data = VALUES(data),
      updated_at = CURRENT_TIMESTAMP
  `;

  const values = [
    task.id.trim(),
    String(task.title || '').slice(0, 255),
    String(task.description || ''),
    String(task.category || 'DEPARTMENT_WORK').slice(0, 64),
    String(task.subcategory || 'General').slice(0, 64),
    String(task.priority || 'MEDIUM').slice(0, 32),
    String(task.status || 'NEW').slice(0, 32),
    task.assignedTo ? String(task.assignedTo).slice(0, 128) : null,
    task.createdDate ? String(task.createdDate).slice(0, 32) : null,
    task.dueDate ? String(task.dueDate).slice(0, 32) : null,
    task.completionDate ? String(task.completionDate).slice(0, 32) : null,
    Number(task.estimatedTimeHours) || 0,
    Number(task.actualTimeHours) || 0,
    JSON.stringify(task)
  ];

  await activePool.query(query, values);
}

export async function batchSaveTasksToMysql(tasks: any[]): Promise<number> {
  if (!tasks || tasks.length === 0) return 0;
  await ensureMysqlTables();
  let count = 0;
  for (const task of tasks) {
    if (task && typeof task.id === 'string' && task.id.trim()) {
      await saveTaskToMysql(task);
      count++;
    }
  }
  return count;
}

export async function deleteTaskFromMysql(taskId: string): Promise<void> {
  if (!taskId || typeof taskId !== 'string') return;
  await ensureMysqlTables();
  const activePool = getMysqlPool();
  await activePool.query('DELETE FROM tasks WHERE id = ?', [taskId.trim()]);
}

export async function clearAllTasksFromMysql(): Promise<void> {
  await ensureMysqlTables();
  const activePool = getMysqlPool();
  await activePool.query('DELETE FROM tasks');
}

// ============================================================================
// Meeting Notes (MoM)
// ============================================================================
export async function getAllMeetingsFromMysql(): Promise<any[]> {
  await ensureMysqlTables();
  const activePool = getMysqlPool();
  const [rows]: any = await activePool.query(
    'SELECT id, data FROM meetings ORDER BY meeting_date DESC, updated_at DESC'
  );

  return rows.map((row: any) => {
    let meetingData = row.data;
    if (typeof meetingData === 'string') {
      try {
        meetingData = JSON.parse(meetingData);
      } catch {}
    }
    return {
      ...meetingData,
      id: row.id
    };
  });
}

export async function saveMeetingToMysql(meeting: any): Promise<void> {
  if (!meeting || typeof meeting.id !== 'string' || !meeting.id.trim() || meeting.id.length > 64) {
    throw new Error('Valid meeting ID is required');
  }

  await ensureMysqlTables();
  const activePool = getMysqlPool();
  const query = `
    INSERT INTO meetings (
      id, ref_number, title, meeting_date, start_time, end_time,
      venue, chairperson, department, data
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      ref_number = VALUES(ref_number),
      title = VALUES(title),
      meeting_date = VALUES(meeting_date),
      start_time = VALUES(start_time),
      end_time = VALUES(end_time),
      venue = VALUES(venue),
      chairperson = VALUES(chairperson),
      department = VALUES(department),
      data = VALUES(data),
      updated_at = CURRENT_TIMESTAMP
  `;

  const values = [
    meeting.id.trim(),
    meeting.refNumber ? String(meeting.refNumber).slice(0, 64) : null,
    String(meeting.title || 'Untitled Meeting').slice(0, 255),
    meeting.date ? String(meeting.date).slice(0, 32) : null,
    meeting.startTime ? String(meeting.startTime).slice(0, 16) : null,
    meeting.endTime ? String(meeting.endTime).slice(0, 16) : null,
    meeting.venue ? String(meeting.venue).slice(0, 255) : null,
    meeting.chairperson ? String(meeting.chairperson).slice(0, 128) : null,
    meeting.department ? String(meeting.department).slice(0, 128) : null,
    JSON.stringify(meeting)
  ];

  await activePool.query(query, values);
}

export async function batchSaveMeetingsToMysql(meetings: any[]): Promise<number> {
  if (!meetings || meetings.length === 0) return 0;
  await ensureMysqlTables();
  let count = 0;
  for (const meeting of meetings) {
    if (meeting && typeof meeting.id === 'string' && meeting.id.trim()) {
      await saveMeetingToMysql(meeting);
      count++;
    }
  }
  return count;
}

export async function deleteMeetingFromMysql(meetingId: string): Promise<void> {
  if (!meetingId || typeof meetingId !== 'string') return;
  await ensureMysqlTables();
  const activePool = getMysqlPool();
  await activePool.query('DELETE FROM meetings WHERE id = ?', [meetingId.trim()]);
}

// ============================================================================
// App Settings (MoM Template + Header Files & Workspace Preferences)
// ============================================================================
export function isValidSettingKey(key: string): boolean {
  return ALLOWED_SETTING_KEYS.has(key);
}

export async function getAppSettingFromMysql(key: string): Promise<any | null> {
  if (!isValidSettingKey(key)) {
    throw new Error('Unsupported setting key');
  }
  await ensureMysqlTables();
  const activePool = getMysqlPool();
  const [rows]: any = await activePool.query(
    'SELECT data FROM app_settings WHERE setting_key = ?',
    [key]
  );
  if (!rows || rows.length === 0) return null;
  let val = rows[0].data;
  if (typeof val === 'string') {
    try {
      val = JSON.parse(val);
    } catch {}
  }
  return val;
}

export async function saveAppSettingToMysql(key: string, value: any): Promise<void> {
  if (!isValidSettingKey(key)) {
    throw new Error('Unsupported setting key');
  }
  await ensureMysqlTables();
  const activePool = getMysqlPool();
  await activePool.query(
    `INSERT INTO app_settings (setting_key, data) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE data = VALUES(data), updated_at = CURRENT_TIMESTAMP`,
    [key, JSON.stringify(value ?? {})]
  );
}
