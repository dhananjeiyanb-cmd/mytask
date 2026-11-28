import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  testMysqlConnection,
  initMysqlSchema,
  getAllTasksFromMysql,
  saveTaskToMysql,
  batchSaveTasksToMysql,
  deleteTaskFromMysql,
  clearAllTasksFromMysql,
  SQL_SCHEMA_DDL,
  getMysqlConfig
} from './server/mysql.js';

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware for parsing JSON bodies
  app.use(express.json({ limit: '10mb' }));

  // API Routes
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // AWS MySQL Status & Configuration Check
  app.get('/api/mysql/status', async (req, res) => {
    try {
      const status = await testMysqlConnection();
      res.json(status);
    } catch (err: any) {
      res.status(500).json({
        connected: false,
        message: err.message || 'Internal server error checking MySQL'
      });
    }
  });

  // Get raw SQL schema definition for phpMyAdmin copy-paste
  app.get('/api/mysql/schema', (req, res) => {
    const config = getMysqlConfig();
    res.json({
      sql: SQL_SCHEMA_DDL,
      database: config.database || 'your_database_name',
      host: config.host || 'your_aws_host'
    });
  });

  // Create table in AWS MySQL automatically
  app.post('/api/mysql/init-tables', async (req, res) => {
    try {
      const result = await initMysqlSchema();
      res.json(result);
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Error executing schema creation'
      });
    }
  });

  // Fetch all tasks from AWS MySQL
  app.get('/api/mysql/tasks', async (req, res) => {
    try {
      const tasks = await getAllTasksFromMysql();
      res.json({ success: true, tasks, count: tasks.length });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to fetch tasks from MySQL'
      });
    }
  });

  // Save / Update a single task in AWS MySQL
  app.post('/api/mysql/tasks', async (req, res) => {
    try {
      const task = req.body;
      if (!task || !task.id) {
        return res.status(400).json({ success: false, message: 'Invalid task object' });
      }
      await saveTaskToMysql(task);
      res.json({ success: true, message: `Task ${task.id} saved to MySQL` });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to save task to MySQL'
      });
    }
  });

  // Batch sync / save multiple tasks to AWS MySQL
  app.post('/api/mysql/tasks/batch', async (req, res) => {
    try {
      const { tasks } = req.body;
      if (!Array.isArray(tasks)) {
        return res.status(400).json({ success: false, message: 'tasks must be an array' });
      }
      const count = await batchSaveTasksToMysql(tasks);
      res.json({ success: true, count, message: `Saved ${count} tasks to AWS MySQL` });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to batch save tasks to MySQL'
      });
    }
  });

  // Delete a task from AWS MySQL
  app.delete('/api/mysql/tasks/:id', async (req, res) => {
    try {
      const { id } = req.params;
      await deleteTaskFromMysql(id);
      res.json({ success: true, message: `Task ${id} deleted from MySQL` });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to delete task from MySQL'
      });
    }
  });

  // Clear all tasks from AWS MySQL
  app.delete('/api/mysql/tasks', async (req, res) => {
    try {
      await clearAllTasksFromMysql();
      res.json({ success: true, message: 'All tasks cleared from MySQL' });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to clear tasks from MySQL'
      });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
