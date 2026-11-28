import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Download,
  Upload,
  Database,
  Moon,
  Sun,
  FileText,
  Image as ImageIcon,
  Trash2,
  Check,
  Mail,
  UserPlus
} from 'lucide-react';
import { Task, MeetingNote, MomTemplateConfig, MomLayoutPreset, AssigneeContact } from '../types';
import {
  DEFAULT_MOM_TEMPLATE,
  SAMPLE_MOM_FORMAT_HTML,
  compressHeaderImage
} from '../utils/momUtils';

interface SettingsModalProps {
  isOpen: boolean;
  initialTab?: 'GENERAL' | 'MOM_TEMPLATE';
  onClose: () => void;
  tasks: Task[];
  meetings?: MeetingNote[];
  assigneeDirectory?: AssigneeContact[];
  onAddAssigneeContact?: (contact: Omit<AssigneeContact, 'id'>) => Promise<AssigneeContact> | AssigneeContact;
  onRemoveAssigneeContact?: (contactId: string) => Promise<void> | void;
  momTemplate: MomTemplateConfig;
  onSaveMomTemplate: (config: MomTemplateConfig, options?: { silent?: boolean }) => Promise<void> | void;
  onImportData: (tasks: Task[]) => void;
  onImportFullBackup?: (backup: {
    tasks?: Task[];
    meetings?: MeetingNote[];
    momTemplate?: MomTemplateConfig;
  }) => void;
  onClearAllData?: () => void;
  onAddAllToDb?: () => void;
  onOpenMysqlModal?: () => void;
  onShowToast?: (message: string, type: 'success' | 'info' | 'error') => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialTab = 'GENERAL',
  onClose,
  tasks,
  meetings = [],
  assigneeDirectory = [],
  onAddAssigneeContact,
  onRemoveAssigneeContact,
  momTemplate,
  onSaveMomTemplate,
  onImportData,
  onImportFullBackup,
  onClearAllData,
  onAddAllToDb,
  onOpenMysqlModal,
  onShowToast,
  isDarkMode,
  onToggleDarkMode
}) => {
  const [activeTab, setActiveTab] = useState<'GENERAL' | 'MOM_TEMPLATE'>(initialTab);
  const [confirmClear, setConfirmClear] = useState(false);
  const [draftMom, setDraftMom] = useState<MomTemplateConfig>(momTemplate || DEFAULT_MOM_TEMPLATE);
  const [isSavingMom, setIsSavingMom] = useState(false);
  const [autoSavedLabel, setAutoSavedLabel] = useState<boolean>(false);
  const [newContactName, setNewContactName] = useState<string>('');
  const [newContactEmail, setNewContactEmail] = useState<string>('');
  const lastSavedMomRef = useRef<string>('');

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      const initialConfig = momTemplate || DEFAULT_MOM_TEMPLATE;
      setDraftMom(initialConfig);
      lastSavedMomRef.current = JSON.stringify(initialConfig);
      setAutoSavedLabel(false);
    }
  }, [isOpen, initialTab]);

  // Automatic debounced save to database whenever MoM settings fields change
  useEffect(() => {
    if (!isOpen || activeTab !== 'MOM_TEMPLATE') return;
    const serialized = JSON.stringify(draftMom);
    if (!lastSavedMomRef.current || serialized === lastSavedMomRef.current) return;

    const timer = window.setTimeout(async () => {
      try {
        await onSaveMomTemplate(
          { ...draftMom, updatedAt: new Date().toISOString() },
          { silent: true }
        );
        lastSavedMomRef.current = serialized;
        setAutoSavedLabel(true);
      } catch {}
    }, 650);

    return () => window.clearTimeout(timer);
  }, [isOpen, activeTab, draftMom]);

  if (!isOpen) return null;

  const persistDraftImmediately = async (nextDraft: MomTemplateConfig, successMsg?: string) => {
    const withTimestamp = { ...nextDraft, updatedAt: new Date().toISOString() };
    setDraftMom(withTimestamp);
    lastSavedMomRef.current = JSON.stringify(withTimestamp);
    setIsSavingMom(true);
    try {
      await onSaveMomTemplate(withTimestamp, { silent: true });
      setAutoSavedLabel(true);
      if (successMsg) {
        onShowToast?.(successMsg, 'success');
      }
    } finally {
      setIsSavingMom(false);
    }
  };

  const handleExportJSON = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      tasks,
      meetings,
      momTemplate: draftMom
    };
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(payload, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `WorkManager_FullBackup_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (Array.isArray(parsed)) {
          onImportData(parsed);
          onClose();
        } else if (parsed && typeof parsed === 'object' && (Array.isArray(parsed.tasks) || Array.isArray(parsed.meetings) || parsed.momTemplate)) {
          if (onImportFullBackup) {
            onImportFullBackup(parsed);
          } else if (Array.isArray(parsed.tasks)) {
            onImportData(parsed.tasks);
          }
          onClose();
        } else {
          onShowToast?.('Invalid backup format. Must be a WorkManager backup file.', 'error');
        }
      } catch {
        onShowToast?.('Error parsing JSON backup file.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Upload Header Image File (PNG/JPG/WEBP/SVG) — saves immediately to database
  const handleUploadHeaderImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressHeaderImage(file, 1400);
      const nextDraft: MomTemplateConfig = {
        ...draftMom,
        headerImageDataUrl: dataUrl,
        headerImageName: file.name
      };
      await persistDraftImmediately(
        nextDraft,
        `Header image "${file.name}" saved automatically to database!`
      );
    } catch (err: any) {
      onShowToast?.(err?.message || 'Could not process header image.', 'error');
    }
    e.target.value = '';
  };

  // Upload Custom HTML Header File (.html/.htm/.txt) — saves immediately to database
  const handleUploadHeaderHtml = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const text = String(ev.target?.result || '');
      const nextDraft: MomTemplateConfig = {
        ...draftMom,
        headerHtmlContent: text,
        headerHtmlFileName: file.name
      };
      await persistDraftImmediately(
        nextDraft,
        `Header file "${file.name}" saved automatically to database!`
      );
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Upload MoM Format Template File (.html/.htm/.txt/.md/.json) — saves immediately to database
  const handleUploadMomFormat = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const text = String(ev.target?.result || '');
      if (file.name.toLowerCase().endsWith('.json')) {
        try {
          const parsed = JSON.parse(text);
          const nextDraft: MomTemplateConfig = {
            ...draftMom,
            ...parsed,
            customFormatFileName: file.name
          };
          await persistDraftImmediately(
            nextDraft,
            `MoM JSON config "${file.name}" saved automatically to database!`
          );
        } catch {
          onShowToast?.('Invalid JSON format file.', 'error');
        }
      } else {
        const nextDraft: MomTemplateConfig = {
          ...draftMom,
          layoutPreset: 'CUSTOM_TEMPLATE',
          customFormatContent: text,
          customFormatFileName: file.name
        };
        await persistDraftImmediately(
          nextDraft,
          `MoM format template "${file.name}" saved automatically to database!`
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadSampleMomFormat = () => {
    const blob = new Blob([SAMPLE_MOM_FORMAT_HTML], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Sample_MoM_Format_Template.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSaveMom = async () => {
    setIsSavingMom(true);
    try {
      await onSaveMomTemplate({
        ...draftMom,
        updatedAt: new Date().toISOString()
      });
      onClose();
    } finally {
      setIsSavingMom(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-[#6C47FF]" />
            <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
              System Settings &amp; MoM Templates
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Settings Tab Bar */}
        <div className="flex items-center gap-6 px-6 pt-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold shrink-0">
          <button
            onClick={() => setActiveTab('GENERAL')}
            className={`pb-3 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'GENERAL'
                ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            General &amp; Database
          </button>
          <button
            onClick={() => setActiveTab('MOM_TEMPLATE')}
            className={`pb-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'MOM_TEMPLATE'
                ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>MoM Format &amp; Header Files</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs custom-scrollbar">
          {activeTab === 'GENERAL' && (
            <>
              {/* Dark Mode */}
              <div className="flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                <div>
                  <span className="font-bold text-slate-900 dark:text-slate-100 block">Theme Appearance</span>
                  <span className="text-slate-500 text-[11px]">Toggle Dark / Light mode UI</span>
                </div>
                <button
                  onClick={onToggleDarkMode}
                  className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
                  <span>{isDarkMode ? 'Dark Mode' : 'Light Mode'}</span>
                </button>
              </div>

              {/* Team / Assignee Email Directory (for Google Calendar dropdown in Meeting Notes) */}
              {onAddAssigneeContact && (
                <div className="p-3.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Mail className="w-4 h-4 text-[#6C47FF]" />
                      Team Email ID Dropdown Directory ({assigneeDirectory.length})
                    </span>
                    <span className="text-slate-500 text-[11px]">
                      Saved email IDs appear automatically in the Meeting Notes Google Calendar assignee dropdown.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={newContactName}
                      onChange={(e) => setNewContactName(e.target.value)}
                      placeholder="Person Name"
                      className="sm:col-span-4 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                    <input
                      type="email"
                      value={newContactEmail}
                      onChange={(e) => setNewContactEmail(e.target.value)}
                      placeholder="colleague@gmail.com"
                      className="sm:col-span-5 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const cleanEmail = newContactEmail.trim().toLowerCase();
                        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
                          onShowToast?.('Please enter a valid email address.', 'error');
                          return;
                        }
                        await onAddAssigneeContact({
                          name: newContactName.trim() || cleanEmail.split('@')[0],
                          email: cleanEmail
                        });
                        setNewContactName('');
                        setNewContactEmail('');
                      }}
                      className="sm:col-span-3 py-2 px-3 bg-[#6C47FF] hover:bg-[#5B38EE] text-white font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>

                  {assigneeDirectory.length > 0 && (
                    <div className="divide-y divide-slate-200/70 dark:divide-slate-700/70 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 max-h-36 overflow-y-auto custom-scrollbar">
                      {assigneeDirectory.map(contact => (
                        <div
                          key={contact.id}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-[11.5px]"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-semibold text-slate-800 dark:text-slate-100">{contact.name}</span>
                            <span className="text-slate-400 font-mono ml-2">{contact.email}</span>
                          </div>
                          {onRemoveAssigneeContact && (
                            <button
                              type="button"
                              onClick={() => onRemoveAssigneeContact(contact.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer shrink-0"
                              title="Remove email"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Backup & Export */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <div>
                  <span className="font-bold text-slate-900 dark:text-slate-100 block">Backup Local Data</span>
                  <span className="text-slate-500 text-[11px]">Download all tasks, work logs, contacts, and records as JSON.</span>
                </div>
                <button
                  onClick={handleExportJSON}
                  className="w-full py-2 bg-[#6C47FF] hover:bg-[#5B38EE] text-white font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Export Backup File (.json)
                </button>
              </div>

              {/* Restore / Import */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <div>
                  <span className="font-bold text-slate-900 dark:text-slate-100 block">Restore from Backup</span>
                  <span className="text-slate-500 text-[11px]">Upload a previously saved JSON backup file.</span>
                </div>
                <label className="w-full py-2 bg-slate-800 text-white dark:bg-slate-700 hover:bg-slate-700 font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer">
                  <Upload className="w-4 h-4" /> Import Backup File
                  <input type="file" accept=".json" onChange={handleImportFile} className="hidden" />
                </label>
              </div>

              {/* Add All into Database */}
              {onAddAllToDb && (
                <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800/60 space-y-2">
                  <div>
                    <span className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                      <Database className="w-4 h-4 text-emerald-600" />
                      Sync All Workspace Data to Database
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400 text-[11px]">
                      Everything auto-saves automatically. Click below to force-sync all tasks, daily work logs, meeting notes, and MoM templates to Firestore &amp; AWS MySQL.
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      onAddAllToDb();
                      onClose();
                    }}
                    className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    <Database className="w-4 h-4" /> Sync All to Database Now
                  </button>
                </div>
              )}

              {/* AWS MySQL / phpMyAdmin Integration */}
              {onOpenMysqlModal && (
                <div className="p-3.5 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-800/60 space-y-2">
                  <div>
                    <span className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <Database className="w-4 h-4 text-amber-600" />
                      AWS MySQL &amp; phpMyAdmin Integration
                    </span>
                    <span className="text-amber-700 dark:text-amber-400 text-[11px]">
                      Connect to Amazon RDS / EC2 MySQL, export SQL DDL schemas for phpMyAdmin, and sync SQL tables.
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      onClose();
                      onOpenMysqlModal();
                    }}
                    className="w-full py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    <Database className="w-4 h-4" /> Manage AWS MySQL Connection
                  </button>
                </div>
              )}

              {/* Clear All Data */}
              {onClearAllData && (
                <div className="p-3.5 bg-red-50 dark:bg-red-950/40 rounded-xl border border-red-200 dark:border-red-800/80 space-y-2">
                  <div>
                    <span className="font-bold text-red-900 dark:text-red-200 block">Clear All Database Tasks</span>
                    <span className="text-red-700 dark:text-red-400 text-[11px]">Wipe all tasks from your database for a completely fresh start.</span>
                  </div>
                  {!confirmClear ? (
                    <button
                      onClick={() => setConfirmClear(true)}
                      className="w-full py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <X className="w-4 h-4" /> Clear All Tasks
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          onClearAllData();
                          setConfirmClear(false);
                          onClose();
                        }}
                        className="flex-1 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl cursor-pointer"
                      >
                        Confirm Delete All
                      </button>
                      <button
                        onClick={() => setConfirmClear(false)}
                        className="flex-1 py-2 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold rounded-xl cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {activeTab === 'MOM_TEMPLATE' && (
            <div className="space-y-5">
              {/* 1. Upload Official Header File (Image Banner / Letterhead or HTML Header) */}
              <div className="p-4 bg-[#F7F8FC] dark:bg-slate-800/70 rounded-xl border border-[#ECEEF5] dark:border-slate-700 space-y-3">
                <div>
                  <span className="font-bold text-slate-900 dark:text-slate-100 block text-sm">
                    1. Upload Official Header / Letterhead File
                  </span>
                  <span className="text-slate-500 text-[11px]">
                    Upload your institution/company letterhead banner image (.png, .jpg, .svg) or an HTML header file (.html). It will appear at the top of every printed &amp; exported MoM report.
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="py-2.5 px-3 bg-[#6C47FF] hover:bg-[#5B38EE] text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer">
                    <ImageIcon className="w-4 h-4" />
                    <span>Upload Header Image</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleUploadHeaderImage}
                      className="hidden"
                    />
                  </label>

                  <label className="py-2.5 px-3 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>Upload HTML Header (.html)</span>
                    <input
                      type="file"
                      accept=".html,.htm,.txt"
                      onChange={handleUploadHeaderHtml}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Uploaded Header Image Preview */}
                {draftMom.headerImageDataUrl && (
                  <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Header Image: {draftMom.headerImageName || 'Uploaded Banner'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          persistDraftImmediately(
                            {
                              ...draftMom,
                              headerImageDataUrl: undefined,
                              headerImageName: undefined
                            },
                            'Header image removed and database updated.'
                          )
                        }
                        className="text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Remove
                      </button>
                    </div>
                    <img
                      src={draftMom.headerImageDataUrl}
                      alt="Header Preview"
                      className="max-h-24 max-w-full object-contain mx-auto rounded-lg"
                    />
                  </div>
                )}

                {/* Uploaded HTML Header indicator */}
                {draftMom.headerHtmlContent && (
                  <div className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#6C47FF]">
                      Custom HTML Header Active: {draftMom.headerHtmlFileName || 'header.html'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        persistDraftImmediately(
                          {
                            ...draftMom,
                            headerHtmlContent: undefined,
                            headerHtmlFileName: undefined
                          },
                          'Custom HTML header removed and database updated.'
                        )
                      }
                      className="text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  </div>
                )}
              </div>

              {/* 2. Upload MoM Format Template File */}
              <div className="p-4 bg-[#F7F8FC] dark:bg-slate-800/70 rounded-xl border border-[#ECEEF5] dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-slate-100 block text-sm">
                      2. Upload MoM Format Template File
                    </span>
                    <span className="text-slate-500 text-[11px]">
                      Upload your own MoM layout (.html, .txt, .md, or .json) using placeholders like <code>{'{{MEETING_TITLE}}'}</code>, <code>{'{{POINTS_TABLE}}'}</code>, <code>{'{{DATE}}'}</code>, <code>{'{{ATTENDEES}}'}</code>.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadSampleMomFormat}
                    className="text-[11px] font-semibold text-[#6C47FF] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Download className="w-3 h-3" /> Sample Format (.html)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="py-2.5 px-3 bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>Upload MoM Format File</span>
                    <input
                      type="file"
                      accept=".html,.htm,.txt,.md,.json"
                      onChange={handleUploadMomFormat}
                      className="hidden"
                    />
                  </label>

                  <select
                    value={draftMom.layoutPreset}
                    onChange={(e) =>
                      setDraftMom(prev => ({
                        ...prev,
                        layoutPreset: e.target.value as MomLayoutPreset
                      }))
                    }
                    className="px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold"
                  >
                    <option value="FORMAL_TABLE">Layout: Formal MoM Table</option>
                    <option value="EXECUTIVE_BRIEF">Layout: Executive Numbered Brief</option>
                    <option value="CUSTOM_TEMPLATE">Layout: Custom Uploaded Format</option>
                  </select>
                </div>

                {draftMom.customFormatFileName && (
                  <div className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Uploaded Format: {draftMom.customFormatFileName}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        persistDraftImmediately(
                          {
                            ...draftMom,
                            layoutPreset: 'FORMAL_TABLE',
                            customFormatContent: undefined,
                            customFormatFileName: undefined
                          },
                          'Custom MoM format cleared and database updated.'
                        )
                      }
                      className="text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Clear Custom Format
                    </button>
                  </div>
                )}

                {draftMom.layoutPreset === 'CUSTOM_TEMPLATE' && (
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      Custom MoM Format Source (HTML / Text with Placeholders)
                    </label>
                    <textarea
                      rows={5}
                      value={draftMom.customFormatContent || ''}
                      onChange={(e) =>
                        setDraftMom(prev => ({ ...prev, customFormatContent: e.target.value }))
                      }
                      placeholder="Paste or upload your MoM HTML/Text template..."
                      className="w-full p-3 font-mono text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl"
                    />
                  </div>
                )}
              </div>

              {/* 3. Letterhead Text & Signatory Labels */}
              <div className="p-4 bg-[#F7F8FC] dark:bg-slate-800/70 rounded-xl border border-[#ECEEF5] dark:border-slate-700 space-y-3">
                <span className="font-bold text-slate-900 dark:text-slate-100 block text-sm">
                  3. Letterhead Details &amp; Signatories
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      Organization / Institution Name
                    </label>
                    <input
                      type="text"
                      value={draftMom.organizationName}
                      onChange={(e) => setDraftMom(prev => ({ ...prev, organizationName: e.target.value }))}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      Department / Subtitle Line
                    </label>
                    <input
                      type="text"
                      value={draftMom.departmentLine}
                      onChange={(e) => setDraftMom(prev => ({ ...prev, departmentLine: e.target.value }))}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      Document Heading
                    </label>
                    <input
                      type="text"
                      value={draftMom.documentTitle}
                      onChange={(e) => setDraftMom(prev => ({ ...prev, documentTitle: e.target.value }))}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      Header Alignment
                    </label>
                    <select
                      value={draftMom.headerAlignment}
                      onChange={(e) =>
                        setDraftMom(prev => ({ ...prev, headerAlignment: e.target.value as 'left' | 'center' }))
                      }
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl"
                    >
                      <option value="center">Centered Letterhead</option>
                      <option value="left">Left-Aligned Letterhead</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      Left Signatory Label
                    </label>
                    <input
                      type="text"
                      value={draftMom.preparedByLabel}
                      onChange={(e) => setDraftMom(prev => ({ ...prev, preparedByLabel: e.target.value }))}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      Right Signatory Label
                    </label>
                    <input
                      type="text"
                      value={draftMom.approvedByLabel}
                      onChange={(e) => setDraftMom(prev => ({ ...prev, approvedByLabel: e.target.value }))}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      Footer Note
                    </label>
                    <input
                      type="text"
                      value={draftMom.footerNote}
                      onChange={(e) => setDraftMom(prev => ({ ...prev, footerNote: e.target.value }))}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-slate-50/70 dark:bg-slate-800/40">
          <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
            {activeTab === 'MOM_TEMPLATE' && autoSavedLabel ? 'Auto-saved to database' : ''}
          </div>
          <div className="flex items-center gap-2">
            {activeTab === 'MOM_TEMPLATE' ? (
              <>
                <button
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
                >
                  Close
                </button>
                <button
                  onClick={handleSaveMom}
                  disabled={isSavingMom}
                  className="px-4 py-2 text-xs font-semibold bg-[#6C47FF] hover:bg-[#5B38EE] text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{isSavingMom ? 'Saving...' : 'Save & Done'}</span>
                </button>
              </>
            ) : (
              <button
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl cursor-pointer"
              >
                Close
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
