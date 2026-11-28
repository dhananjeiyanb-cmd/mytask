import React, { useState, useEffect } from 'react';
import { 
  X, 
  Database, 
  Server, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Copy, 
  Check, 
  UploadCloud, 
  DownloadCloud, 
  Terminal, 
  ExternalLink,
  ShieldCheck,
  Layers,
  KeyRound,
  Info
} from 'lucide-react';
import { Task, MeetingNote, MomTemplateConfig } from '../types';
import { 
  checkMysqlStatus, 
  getMysqlSchemaText, 
  initializeMysqlTables, 
  syncAllToMysqlApi,
  fetchAllFromMysqlApi,
  MysqlStatusResponse,
  MysqlFullWorkspaceData
} from '../lib/mysqlApi';

interface AwsMysqlModalProps {
  isOpen: boolean;
  onClose: () => void;
  tasks: Task[];
  meetings?: MeetingNote[];
  momTemplate?: MomTemplateConfig;
  onTasksLoadedFromMysql: (tasks: Task[]) => void;
  onWorkspaceLoadedFromMysql?: (data: MysqlFullWorkspaceData) => void;
  onShowToast: (message: string, type: 'success' | 'info' | 'error') => void;
}

export const AwsMysqlModal: React.FC<AwsMysqlModalProps> = ({
  isOpen,
  onClose,
  tasks,
  meetings = [],
  momTemplate,
  onTasksLoadedFromMysql,
  onWorkspaceLoadedFromMysql,
  onShowToast
}) => {
  const [activeTab, setActiveTab] = useState<'status' | 'sql' | 'guide'>('status');
  const [status, setStatus] = useState<MysqlStatusResponse | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isCreatingTable, setIsCreatingTable] = useState(false);
  const [sqlSchema, setSqlSchema] = useState<string>('');
  const [isCopiedSql, setIsCopiedSql] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadStatus();
      loadSchema();
    }
  }, [isOpen]);

  const loadStatus = async () => {
    setIsChecking(true);
    try {
      const res = await checkMysqlStatus();
      setStatus(res);
    } catch (e: any) {
      setStatus({
        connected: false,
        message: e.message || 'Error connecting to backend API'
      });
    } finally {
      setIsChecking(false);
    }
  };

  const loadSchema = async () => {
    try {
      const data = await getMysqlSchemaText();
      setSqlSchema(data.sql);
    } catch (e) {
      console.warn('Could not load schema DDL:', e);
    }
  };

  const handleCopySql = () => {
    if (!sqlSchema) return;
    navigator.clipboard.writeText(sqlSchema);
    setIsCopiedSql(true);
    setTimeout(() => setIsCopiedSql(false), 3000);
    onShowToast('SQL script copied! Paste it in the phpMyAdmin SQL tab.', 'success');
  };

  const handleCreateTables = async () => {
    setIsCreatingTable(true);
    try {
      const result = await initializeMysqlTables();
      if (result.success) {
        onShowToast(result.message, 'success');
        await loadStatus();
      } else {
        onShowToast(result.message, 'error');
      }
    } catch (err: any) {
      onShowToast(err.message || 'Failed to create tables in AWS MySQL', 'error');
    } finally {
      setIsCreatingTable(false);
    }
  };

  const handlePushToMysql = async () => {
    setIsSyncing(true);
    try {
      const result = await syncAllToMysqlApi({
        tasks: tasks || [],
        meetings: meetings || [],
        momTemplate: momTemplate as MomTemplateConfig
      });
      onShowToast(result.message, 'success');
      await loadStatus();
    } catch (err: any) {
      onShowToast(err.message || 'Failed to sync workspace data to AWS MySQL', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePullFromMysql = async () => {
    setIsSyncing(true);
    try {
      const workspaceData = await fetchAllFromMysqlApi();
      const totalItems = (workspaceData.tasks?.length || 0) + (workspaceData.meetings?.length || 0);
      if (totalItems > 0 || workspaceData.momTemplate) {
        if (onWorkspaceLoadedFromMysql) {
          onWorkspaceLoadedFromMysql(workspaceData);
        } else if (workspaceData.tasks?.length > 0) {
          onTasksLoadedFromMysql(workspaceData.tasks);
        }
        onShowToast(
          `Loaded ${workspaceData.tasks.length} task(s), ${workspaceData.meetings.length} meeting(s), and settings from AWS MySQL!`,
          'success'
        );
        onClose();
      } else {
        onShowToast('AWS MySQL tables are currently empty.', 'info');
      }
    } catch (err: any) {
      onShowToast(err.message || 'Failed to fetch data from AWS MySQL', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-60 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto">
        
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 rounded-xl">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <span>AWS MySQL & phpMyAdmin Integration</span>
                {status?.connected ? (
                  <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold rounded-full border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    Connected
                  </span>
                ) : (
                  <span className="px-2 py-0.5 bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-bold rounded-full border border-amber-300 dark:border-amber-800">
                    Configuration Pending
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Direct SQL connectivity to Amazon RDS / EC2 MySQL managed with phpMyAdmin
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-800/40 px-5 pt-2 text-xs font-semibold gap-2">
          <button
            onClick={() => setActiveTab('status')}
            className={`pb-2.5 px-3 border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'status'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 font-bold'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>Connection & Sync</span>
          </button>
          <button
            onClick={() => setActiveTab('sql')}
            className={`pb-2.5 px-3 border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'sql'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 font-bold'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>phpMyAdmin SQL Schema</span>
          </button>
          <button
            onClick={() => setActiveTab('guide')}
            className={`pb-2.5 px-3 border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'guide'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 font-bold'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>AWS Setup Guide</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs custom-scrollbar">
          
          {/* TAB 1: Status & Sync */}
          {activeTab === 'status' && (
            <div className="space-y-4">
              
              {/* Connection Status Card */}
              <div className={`p-4 rounded-xl border ${
                status?.connected 
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60' 
                  : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
              }`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    {status?.connected ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                        {status?.connected ? 'AWS MySQL Connected' : 'AWS MySQL Not Connected Yet'}
                      </h4>
                      <p className="text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                        {status?.message || 'Checking database parameters...'}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={loadStatus}
                    disabled={isChecking}
                    className="p-1.5 bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-600 border border-slate-200 dark:border-slate-600 rounded-lg cursor-pointer transition-all shrink-0"
                    title="Refresh connection status"
                  >
                    <RefreshCw className={`w-4 h-4 ${isChecking ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                {/* Connection Parameters Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3 pt-3 border-t border-slate-200 dark:border-slate-700/60 text-[11px]">
                  <div>
                    <span className="text-slate-500 block">Host Endpoint</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-200 truncate block">
                      {status?.host || '(not set)'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Database Schema</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-200 truncate block">
                      {status?.database || '(not set)'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">SQL Tables</span>
                    <span className={`font-bold block ${status?.tableExists ? 'text-emerald-600' : 'text-slate-500'}`}>
                      {status?.tableExists ? 'Ready (3 tables)' : 'Not Created'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Records in MySQL</span>
                    <span className="font-bold text-slate-900 dark:text-slate-200 block">
                      {status?.taskCount !== undefined
                        ? `${status.taskCount} tasks · ${status.meetingCount || 0} MoMs`
                        : '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                
                {/* Create / Verify Table in MySQL */}
                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-indigo-600" />
                    <span className="font-bold text-slate-900 dark:text-slate-100">1. Initialize Tables in AWS</span>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">
                    Creates `tasks`, `meetings`, and `app_settings` tables in your AWS database for automatic syncing of all data.
                  </p>
                  <button
                    onClick={handleCreateTables}
                    disabled={!status?.connected || isCreatingTable}
                    className={`w-full py-2 rounded-xl font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      status?.connected
                        ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                    <span>{isCreatingTable ? 'Creating...' : 'Create Table in AWS MySQL'}</span>
                  </button>
                </div>

                {/* Push tasks to AWS MySQL */}
                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center gap-2">
                    <UploadCloud className="w-4 h-4 text-emerald-600" />
                    <span className="font-bold text-slate-900 dark:text-slate-100">2. Push Tasks to MySQL</span>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">
                    Saves and upserts your {tasks.length} active tasks into AWS MySQL so you can view them in phpMyAdmin.
                  </p>
                  <button
                    onClick={handlePushToMysql}
                    disabled={!status?.connected || isSyncing}
                    className={`w-full py-2 rounded-xl font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      status?.connected
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <UploadCloud className="w-4 h-4" />
                    <span>{isSyncing ? 'Syncing...' : `Sync ${tasks.length} Tasks to MySQL`}</span>
                  </button>
                </div>

                {/* Pull tasks from AWS MySQL */}
                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <DownloadCloud className="w-4 h-4 text-blue-600" />
                      <span className="font-bold text-slate-900 dark:text-slate-100">3. Load Dataset from AWS MySQL</span>
                    </div>
                    {status?.taskCount !== undefined && (
                      <span className="text-[11px] font-bold text-blue-600 bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded-md border border-blue-200 dark:border-blue-800">
                        {status.taskCount} tasks available in MySQL
                      </span>
                    )}
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">
                    Fetches all records saved in your AWS MySQL database and populates your current dashboard workspace.
                  </p>
                  <button
                    onClick={handlePullFromMysql}
                    disabled={!status?.connected || isSyncing}
                    className={`w-full py-2 rounded-xl font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      status?.connected
                        ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <DownloadCloud className="w-4 h-4" />
                    <span>{isSyncing ? 'Loading...' : 'Import All Tasks from AWS MySQL'}</span>
                  </button>
                </div>

              </div>

            </div>
          )}

          {/* TAB 2: SQL Schema for phpMyAdmin */}
          {activeTab === 'sql' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                    SQL DDL Statement for phpMyAdmin
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Paste this into phpMyAdmin's <strong>SQL</strong> tab to manually create or verify the table.
                  </p>
                </div>
                <button
                  onClick={handleCopySql}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                >
                  {isCopiedSql ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy SQL Script</span>
                    </>
                  )}
                </button>
              </div>

              {/* SQL Script View */}
              <div className="relative">
                <pre className="p-4 bg-slate-900 text-indigo-200 rounded-xl font-mono text-[11px] overflow-x-auto border border-slate-800 leading-relaxed max-h-72 custom-scrollbar select-all">
                  {sqlSchema || '-- Loading SQL schema...'}
                </pre>
              </div>

              {/* Step-by-step phpMyAdmin instructions */}
              <div className="p-3.5 bg-indigo-50/70 dark:bg-indigo-950/30 rounded-xl border border-indigo-200/80 dark:border-indigo-800/50 space-y-1.5">
                <span className="font-bold text-indigo-900 dark:text-indigo-200 block text-xs">
                  How to run this in phpMyAdmin:
                </span>
                <ol className="list-decimal list-inside space-y-1 text-slate-700 dark:text-slate-300 text-[11px] leading-relaxed">
                  <li>Log in to your <strong>phpMyAdmin</strong> web interface in your browser.</li>
                  <li>Click your database name (e.g. <code>tasks_db</code>) on the left sidebar.</li>
                  <li>Click on the <strong>"SQL"</strong> tab in the top navigation bar.</li>
                  <li>Paste the copied script into the query box and click the <strong>"Go"</strong> button at bottom right.</li>
                  <li>Your <code>tasks</code> table will be created instantly and ready for use!</li>
                </ol>
              </div>
            </div>
          )}

          {/* TAB 3: AWS Setup Guide */}
          {activeTab === 'guide' && (
            <div className="space-y-3.5 text-slate-700 dark:text-slate-300 text-[11px] leading-relaxed">
              
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <h5 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 text-xs">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Step 1: AWS VPC Security Group (Port 3306)
                </h5>
                <p>
                  To allow external connections to your Amazon RDS instance or EC2 MySQL server:
                </p>
                <ul className="list-disc list-inside space-y-1 pl-1 text-slate-600 dark:text-slate-400">
                  <li>In AWS Management Console, navigate to <strong>RDS</strong> or <strong>EC2</strong>.</li>
                  <li>Select your instance and click on its associated <strong>VPC Security Group</strong>.</li>
                  <li>Go to the <strong>Inbound Rules</strong> tab and click <strong>Edit inbound rules</strong>.</li>
                  <li>Add a rule: Type = <strong>MYSQL/Aurora (TCP 3306)</strong>, Source = <code>0.0.0.0/0</code> (or your specific server IP).</li>
                  <li>Click <strong>Save rules</strong>.</li>
                </ul>
              </div>

              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <h5 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 text-xs">
                  <KeyRound className="w-4 h-4 text-indigo-600" />
                  Step 2: Amazon RDS Public Accessibility
                </h5>
                <p>
                  If using AWS RDS outside an internal AWS VPC:
                </p>
                <ul className="list-disc list-inside space-y-1 pl-1 text-slate-600 dark:text-slate-400">
                  <li>Open your RDS database in AWS Console.</li>
                  <li>Click <strong>Modify</strong>.</li>
                  <li>Under <strong>Connectivity</strong>, ensure <strong>Publicly Accessible</strong> is set to <strong>Yes</strong>.</li>
                  <li>Save changes and apply immediately.</li>
                </ul>
              </div>

              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <h5 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 text-xs">
                  <Info className="w-4 h-4 text-blue-600" />
                  Step 3: Provide Credentials via Environment Variables
                </h5>
                <p>
                  Configure the credentials in your environment or Settings / Secrets panel:
                </p>
                <div className="font-mono bg-slate-900 text-slate-200 p-2.5 rounded-lg text-[11px] space-y-1">
                  <div>DB_HOST=&quot;mydb.xxxxxx.us-east-1.rds.amazonaws.com&quot;</div>
                  <div>DB_PORT=3306</div>
                  <div>DB_USER=&quot;admin&quot;</div>
                  <div>DB_PASSWORD=&quot;your_password&quot;</div>
                  <div>DB_NAME=&quot;tasks_db&quot;</div>
                  <div>DB_SSL=false</div>
                </div>
              </div>

            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 flex items-center justify-between text-xs shrink-0">
          <span className="text-[11px] text-slate-500">
            Supports Amazon RDS, Aurora MySQL & AWS EC2 LAMP/LEMP phpMyAdmin stacks
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded-xl font-bold cursor-pointer transition-all"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
