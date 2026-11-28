import mysql from 'mysql2/promise';

export interface MysqlConfig {
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
  ssl?: boolean | object;
}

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
    } catch (e) {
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

export async function testMysqlConnection(): Promise<{
  connected: boolean;
  message: string;
  host?: string;
  database?: string;
  tableExists?: boolean;
  taskCount?: number;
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
    const [rows] = await activePool.query('SELECT 1 as health_check');
    
    // Check if tasks table exists
    let tableExists = false;
    let taskCount = 0;
    try {
      const [tableCheck]: any = await activePool.query(
        "SELECT COUNT(*) as cnt FROM information_schema.tables WHERE table_schema = ? AND table_name = 'tasks'",
        [config.database]
      );
      tableExists = tableCheck && tableCheck[0] && tableCheck[0].cnt > 0;

      if (tableExists) {
        const [countResult]: any = await activePool.query('SELECT COUNT(*) as count FROM tasks');
        taskCount = countResult?.[0]?.count || 0;
      }
    } catch (tblErr) {
      console.warn('Could not inspect tasks table:', tblErr);
    }

    return {
      connected: true,
      message: 'Successfully connected to AWS MySQL server!',
      host: config.host,
      database: config.database,
      tableExists,
      taskCount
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

export const SQL_SCHEMA_DDL = `-- ==========================================================
-- AWS MySQL / phpMyAdmin Schema for Executive Task Management
-- Run this SQL in phpMyAdmin under the "SQL" tab of your database
-- ==========================================================

CREATE TABLE IF NOT EXISTS \`tasks\` (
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
  \`data\` JSON NOT NULL,
  \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_category\` (\`category\`),
  KEY \`idx_status\` (\`status\`),
  KEY \`idx_priority\` (\`priority\`),
  KEY \`idx_due_date\` (\`due_date\`),
  KEY \`idx_assigned_to\` (\`assigned_to\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

let tableEnsured = false;

export async function initMysqlSchema(): Promise<{ success: boolean; message: string }> {
  try {
    const activePool = getMysqlPool();
    await activePool.query(SQL_SCHEMA_DDL);
    tableEnsured = true;
    return {
      success: true,
      message: 'Tasks table created or verified successfully in AWS MySQL!'
    };
  } catch (err: any) {
    return {
      success: false,
      message: `Failed to create tables in AWS MySQL: ${err.message || err.code}`
    };
  }
}

async function ensureTasksTable(): Promise<void> {
  if (tableEnsured) return;
  const activePool = getMysqlPool();
  await activePool.query(SQL_SCHEMA_DDL);
  tableEnsured = true;
}

export async function getAllTasksFromMysql(): Promise<any[]> {
  await ensureTasksTable();
  const activePool = getMysqlPool();
  const [rows]: any = await activePool.query(
    'SELECT id, data FROM tasks ORDER BY updated_at DESC'
  );

  return rows.map((row: any) => {
    let taskData = row.data;
    if (typeof taskData === 'string') {
      try {
        taskData = JSON.parse(taskData);
      } catch (e) {}
    }
    return {
      ...taskData,
      id: row.id
    };
  });
}

export async function saveTaskToMysql(task: any): Promise<void> {
  if (!task || !task.id) throw new Error('Task ID is required');

  await ensureTasksTable();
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
    task.id,
    task.title || '',
    task.description || '',
    task.category || 'DEPARTMENT_WORK',
    task.subcategory || 'General',
    task.priority || 'MEDIUM',
    task.status || 'NEW',
    task.assignedTo || null,
    task.createdDate || null,
    task.dueDate || null,
    task.completionDate || null,
    task.estimatedTimeHours || 0,
    task.actualTimeHours || 0,
    JSON.stringify(task)
  ];

  await activePool.query(query, values);
}

export async function batchSaveTasksToMysql(tasks: any[]): Promise<number> {
  if (!tasks || tasks.length === 0) return 0;
  await ensureTasksTable();
  let count = 0;
  for (const task of tasks) {
    if (task && task.id) {
      await saveTaskToMysql(task);
      count++;
    }
  }
  return count;
}

export async function deleteTaskFromMysql(taskId: string): Promise<void> {
  if (!taskId) return;
  await ensureTasksTable();
  const activePool = getMysqlPool();
  await activePool.query('DELETE FROM tasks WHERE id = ?', [taskId]);
}

export async function clearAllTasksFromMysql(): Promise<void> {
  await ensureTasksTable();
  const activePool = getMysqlPool();
  await activePool.query('DELETE FROM tasks');
}
