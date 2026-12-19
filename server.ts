import express from 'express';
import http from 'http';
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
  getAllMeetingsFromMysql,
  saveMeetingToMysql,
  batchSaveMeetingsToMysql,
  deleteMeetingFromMysql,
  isValidSettingKey,
  getAppSettingFromMysql,
  saveAppSettingToMysql,
  SQL_SCHEMA_DDL,
  getMysqlConfig
} from './server/mysql.js';
import {
  verifyFirebaseIdToken,
  getVapidPublicInfo,
  validatePushSubscription,
  registerUserSubscription,
  removeUserSubscription,
  updateUserSchedule,
  getUserPushStatus,
  sendPushToUser,
  startPushScheduler
} from './server/pushScheduler.js';
import {
  getUserWhatsAppStatus,
  syncUserWhatsAppSchedule,
  sendWhatsAppBirthdayNow,
  startWhatsAppBirthdayScheduler
} from './server/whatsappBirthdayScheduler.js';

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware for parsing JSON bodies (10mb supports compressed MoM header letterhead images)
  app.use(express.json({ limit: '10mb' }));

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // =========================================================================
  // Web Push & Background Reminder Scheduler Routes (Authenticated)
  // =========================================================================
  app.get('/api/push/vapid-public-key', (_req, res) => {
    const info = getVapidPublicInfo();
    res.json({
      success: true,
      publicKey: info.publicKey,
      configuredViaEnv: info.configuredViaEnv
    });
  });

  app.get('/api/push/status', async (req, res) => {
    const user = await verifyFirebaseIdToken(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    res.json({ success: true, ...getUserPushStatus(user.uid) });
  });

  app.post('/api/push/subscribe', async (req, res) => {
    const user = await verifyFirebaseIdToken(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    const validSub = validatePushSubscription(req.body?.subscription);
    if (!validSub) {
      return res.status(400).json({ success: false, message: 'Invalid HTTPS push subscription payload' });
    }
    const count = registerUserSubscription(user.uid, validSub);
    res.json({ success: true, subscriptionCount: count });
  });

  app.post('/api/push/unsubscribe', async (req, res) => {
    const user = await verifyFirebaseIdToken(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : undefined;
    const count = removeUserSubscription(user.uid, endpoint);
    res.json({ success: true, subscriptionCount: count });
  });

  app.post('/api/push/sync-schedule', async (req, res) => {
    const user = await verifyFirebaseIdToken(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    if (!req.body || typeof req.body !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid schedule payload' });
    }
    updateUserSchedule(user.uid, req.body);
    res.json({ success: true, ...getUserPushStatus(user.uid) });
  });

  app.post('/api/push/test', async (req, res) => {
    const user = await verifyFirebaseIdToken(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    const result = await sendPushToUser(user.uid, {
      title: 'WATER & HABIT PUSH TEST',
      body: 'Background Web Push is active and connected to your device.',
      tag: `push-test-${Date.now()}`,
      url: '/?view=HABIT_TRACKER&tab=WATER',
      category: 'WATER'
    });
    if (result.sent === 0) {
      return res.status(400).json({
        success: false,
        message: 'No active push subscription registered on this browser. Enable Background Push first.'
      });
    }
    res.json({ success: true, ...result });
  });

  startPushScheduler();

  // =========================================================================
  // WhatsApp Automated Birthday Wish Routes (Authenticated via Firebase JWT)
  // =========================================================================
  app.get('/api/whatsapp/status', async (req, res) => {
    const user = await verifyFirebaseIdToken(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    res.json({ success: true, ...getUserWhatsAppStatus(user.uid) });
  });

  app.post('/api/whatsapp/sync', async (req, res) => {
    const user = await verifyFirebaseIdToken(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    if (!req.body || typeof req.body !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid WhatsApp schedule payload' });
    }
    const status = syncUserWhatsAppSchedule(user.uid, req.body);
    res.json({ success: true, ...status });
  });

  app.post('/api/whatsapp/send-now', async (req, res) => {
    const user = await verifyFirebaseIdToken(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    const { reminderId, personName, recipientNumber, message, defaultCountryCode } = req.body || {};
    const result = await sendWhatsAppBirthdayNow(user.uid, {
      reminderId,
      personName,
      recipientNumber,
      message,
      defaultCountryCode
    });
    if (!result.success) {
      return res.status(result.cloudApiConfigured ? 502 : 400).json(result);
    }
    res.json(result);
  });

  startWhatsAppBirthdayScheduler();

  // AWS MySQL Status & Configuration Check
  app.get('/api/mysql/status', async (_req, res) => {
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
  app.get('/api/mysql/schema', (_req, res) => {
    const config = getMysqlConfig();
    res.json({
      sql: SQL_SCHEMA_DDL,
      database: config.database || 'your_database_name',
      host: config.host || 'your_aws_host'
    });
  });

  // Create tables in AWS MySQL automatically
  app.post('/api/mysql/init-tables', async (_req, res) => {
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

  // =========================================================================
  // Tasks Routes
  // =========================================================================
  app.get('/api/mysql/tasks', async (_req, res) => {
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

  app.post('/api/mysql/tasks', async (req, res) => {
    try {
      const task = req.body;
      if (!task || typeof task !== 'object' || typeof task.id !== 'string' || !task.id.trim()) {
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

  app.delete('/api/mysql/tasks/:id', async (req, res) => {
    try {
      const { id } = req.params;
      if (!id || id.length > 64) {
        return res.status(400).json({ success: false, message: 'Invalid task ID' });
      }
      await deleteTaskFromMysql(id);
      res.json({ success: true, message: `Task ${id} deleted from MySQL` });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to delete task from MySQL'
      });
    }
  });

  app.delete('/api/mysql/tasks', async (_req, res) => {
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

  // =========================================================================
  // Meeting Notes (MoM) Routes
  // =========================================================================
  app.get('/api/mysql/meetings', async (_req, res) => {
    try {
      const meetings = await getAllMeetingsFromMysql();
      res.json({ success: true, meetings, count: meetings.length });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to fetch meetings from MySQL'
      });
    }
  });

  app.post('/api/mysql/meetings', async (req, res) => {
    try {
      const meeting = req.body;
      if (!meeting || typeof meeting !== 'object' || typeof meeting.id !== 'string' || !meeting.id.trim()) {
        return res.status(400).json({ success: false, message: 'Invalid meeting object' });
      }
      await saveMeetingToMysql(meeting);
      res.json({ success: true, message: `Meeting ${meeting.id} saved to MySQL` });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to save meeting to MySQL'
      });
    }
  });

  app.post('/api/mysql/meetings/batch', async (req, res) => {
    try {
      const { meetings } = req.body;
      if (!Array.isArray(meetings)) {
        return res.status(400).json({ success: false, message: 'meetings must be an array' });
      }
      const count = await batchSaveMeetingsToMysql(meetings);
      res.json({ success: true, count, message: `Saved ${count} meetings to AWS MySQL` });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to batch save meetings to MySQL'
      });
    }
  });

  app.delete('/api/mysql/meetings/:id', async (req, res) => {
    try {
      const { id } = req.params;
      if (!id || id.length > 64) {
        return res.status(400).json({ success: false, message: 'Invalid meeting ID' });
      }
      await deleteMeetingFromMysql(id);
      res.json({ success: true, message: `Meeting ${id} deleted from MySQL` });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to delete meeting from MySQL'
      });
    }
  });

  // =========================================================================
  // Settings Routes (MoM Template / Header Files & App Preferences)
  // =========================================================================
  app.get('/api/mysql/settings/:key', async (req, res) => {
    try {
      const { key } = req.params;
      if (!isValidSettingKey(key)) {
        return res.status(400).json({ success: false, message: 'Invalid setting key' });
      }
      const value = await getAppSettingFromMysql(key);
      res.json({ success: true, value });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to fetch setting from MySQL'
      });
    }
  });

  app.put('/api/mysql/settings/:key', async (req, res) => {
    try {
      const { key } = req.params;
      if (!isValidSettingKey(key)) {
        return res.status(400).json({ success: false, message: 'Invalid setting key' });
      }
      if (!req.body || typeof req.body !== 'object') {
        return res.status(400).json({ success: false, message: 'Invalid setting payload' });
      }
      await saveAppSettingToMysql(key, req.body);
      res.json({ success: true, message: `Setting ${key} saved to MySQL` });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to save setting to MySQL'
      });
    }
  });

  // Full Workspace Sync Route (Tasks + Meetings + MoM Template + Preferences)
  app.post('/api/mysql/sync-all', async (req, res) => {
    try {
      const { tasks, meetings, momTemplate, appPrefs } = req.body || {};
      let taskCount = 0;
      let meetingCount = 0;

      if (Array.isArray(tasks) && tasks.length > 0) {
        taskCount = await batchSaveTasksToMysql(tasks);
      }
      if (Array.isArray(meetings) && meetings.length > 0) {
        meetingCount = await batchSaveMeetingsToMysql(meetings);
      }
      if (momTemplate && typeof momTemplate === 'object') {
        await saveAppSettingToMysql('mom_template', momTemplate);
      }
      if (appPrefs && typeof appPrefs === 'object') {
        await saveAppSettingToMysql('app_prefs', appPrefs);
      }

      res.json({
        success: true,
        taskCount,
        meetingCount,
        message: `Synced ${taskCount} task(s), ${meetingCount} meeting(s), and settings to AWS MySQL.`
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to sync all data to MySQL'
      });
    }
  });

  // Fetch Full Workspace Snapshot from MySQL
  app.get('/api/mysql/all', async (_req, res) => {
    try {
      const [tasks, meetings, momTemplate, appPrefs] = await Promise.all([
        getAllTasksFromMysql(),
        getAllMeetingsFromMysql(),
        getAppSettingFromMysql('mom_template'),
        getAppSettingFromMysql('app_prefs')
      ]);
      res.json({
        success: true,
        tasks,
        meetings,
        momTemplate,
        appPrefs
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to load workspace data from MySQL'
      });
    }
  });

  const httpServer = http.createServer(app);

  // Vite middleware for development (HMR & WS disabled to prevent WebSocket proxy errors in preview iframe)
  if (process.env.NODE_ENV !== 'production') {
    const disableHmrClientWsPlugin = {
      name: 'disable-hmr-client-ws',
      enforce: 'post' as const,
      transform(code: string, id: string) {
        const normalizedId = id.replace(/\\/g, '/');
        if (
          normalizedId.includes('vite/dist/client/client.mjs') ||
          normalizedId === '/@vite/client'
        ) {
          return {
            code: code
              .replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR WebSocket disabled in preview */'
              )
              .replace(
                'throw new Error("send was called before connect");',
                'return;'
              )
              .replace(
                'throw new Error("invoke was called before connect");',
                'return undefined;'
              ),
            map: null,
          };
        }
        return null;
      },
    };

    const vite = await createViteServer({
      plugins: [disableHmrClientWsPlugin],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
