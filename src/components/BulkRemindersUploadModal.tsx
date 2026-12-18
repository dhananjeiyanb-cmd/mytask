import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  Upload,
  Download,
  Plus,
  Trash2,
  CalendarCheck,
  Loader2,
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Star
} from 'lucide-react';
import {
  PersonalSubTab,
  ReminderItem,
  ReminderRecurrence,
  ReminderType
} from '../types';
import {
  ParsedBulkReminderRow,
  generateSampleRemindersCsv,
  parseBulkRemindersText
} from '../utils/reminderUtils';
import { makeReminderDedupeSignature } from '../utils/academicScheduleEven2026_27';

export interface BulkImportOptions {
  syncToGoogleCalendar: boolean;
  googleToken?: string;
  onProgress?: (done: number, total: number) => void;
}

export interface BulkImportResult {
  savedCount: number;
  syncedCount: number;
  failedCalendarCount: number;
}

interface BulkRemindersUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  personalSubTabs?: PersonalSubTab[];
  googleToken: string | null;
  onEnsureGoogleToken: () => Promise<string | null>;
  onImportReminders: (
    items: ReminderItem[],
    options: BulkImportOptions
  ) => Promise<BulkImportResult>;
  onShowToast: (message: string, type: 'success' | 'info' | 'error') => void;
}

const LEAD_TIME_OPTIONS = [
  { value: 0, label: 'At event time' },
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
  { value: 1440, label: '1 day before' },
  { value: 2880, label: '2 days before' }
];

export const BulkRemindersUploadModal: React.FC<BulkRemindersUploadModalProps> = ({
  isOpen,
  onClose,
  personalSubTabs = [],
  googleToken,
  onEnsureGoogleToken,
  onImportReminders,
  onShowToast
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [rawText, setRawText] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [defaultType, setDefaultType] = useState<ReminderType>('SPECIAL_DAY');
  const [dateOrder, setDateOrder] = useState<'DMY' | 'MDY'>('DMY');
  const [selectedSubTabId, setSelectedSubTabId] = useState<string>('');
  const [popupMinutesBefore, setPopupMinutesBefore] = useState<number>(1440);
  const [sendEmailReminder, setSendEmailReminder] = useState<boolean>(false);
  const [syncToGoogleCalendar, setSyncToGoogleCalendar] = useState<boolean>(true);
  const [dedupeRepeatedDates, setDedupeRepeatedDates] = useState<boolean>(true);

  const [rows, setRows] = useState<ParsedBulkReminderRow[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const reparseText = (
    text: string,
    nextType: ReminderType,
    nextOrder: 'DMY' | 'MDY'
  ) => {
    const parsed = parseBulkRemindersText(text, {
      defaultType: nextType,
      dateOrder: nextOrder
    });
    setRows(parsed);
  };

  const handleRawTextChange = (val: string) => {
    setRawText(val);
    reparseText(val, defaultType, dateOrder);
  };

  const handleDefaultTypeChange = (nextType: ReminderType) => {
    setDefaultType(nextType);
    if (rawText.trim()) {
      reparseText(rawText, nextType, dateOrder);
    }
  };

  const handleDateOrderChange = (nextOrder: 'DMY' | 'MDY') => {
    setDateOrder(nextOrder);
    if (rawText.trim()) {
      reparseText(rawText, defaultType, nextOrder);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setRawText(content);
      reparseText(content, defaultType, dateOrder);
    };
    reader.onerror = () => {
      onShowToast('Could not read the selected file. Please check the CSV/TXT format.', 'error');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadSampleCsv = () => {
    const csv = generateSampleRemindersCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'special_days_bulk_template.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleLoadSampleIntoEditor = () => {
    const sample = generateSampleRemindersCsv();
    setUploadedFileName(null);
    setRawText(sample);
    reparseText(sample, defaultType, dateOrder);
  };

  const handleAddEmptyRow = () => {
    const newRow: ParsedBulkReminderRow = {
      rowKey: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: '',
      date: '',
      type: defaultType,
      recurrence:
        defaultType === 'BIRTHDAY' || defaultType === 'SPECIAL_DAY'
          ? 'YEARLY'
          : defaultType === 'BILL'
          ? 'MONTHLY'
          : 'NONE',
      whatsappNumber: '',
      relation: '',
      notes: '',
      rawLine: '',
      error: 'Enter title and date'
    };
    setRows((prev) => [...prev, newRow]);
  };

  const updateRow = (
    rowKey: string,
    patch: Partial<ParsedBulkReminderRow>
  ) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        const next: ParsedBulkReminderRow = { ...row, ...patch };
        if (patch.type === 'BIRTHDAY') {
          next.recurrence = 'YEARLY';
        } else if (patch.type === 'BILL' && next.recurrence === 'NONE') {
          next.recurrence = 'MONTHLY';
        }
        if (!next.title.trim()) {
          next.error = 'Missing title or name';
        } else if (!/^\d{4}-\d{2}-\d{2}$/.test(next.date)) {
          next.error = 'Pick a valid date';
        } else {
          next.error = undefined;
        }
        return next;
      })
    );
  };

  const removeRow = (rowKey: string) => {
    setRows((prev) => prev.filter((r) => r.rowKey !== rowKey));
  };

  const handleClearAll = () => {
    setRawText('');
    setUploadedFileName(null);
    setRows([]);
  };

  const { validRows, invalidCount, duplicateInBatchCount } = useMemo(() => {
    const valid: ParsedBulkReminderRow[] = [];
    const seen = new Set<string>();
    let invalid = 0;
    let duplicateInBatch = 0;
    for (const r of rows) {
      if (!r.error && r.title.trim() && /^\d{4}-\d{2}-\d{2}$/.test(r.date)) {
        const sig = makeReminderDedupeSignature(r.date, r.endDate, r.title);
        if (dedupeRepeatedDates && seen.has(sig)) {
          duplicateInBatch += 1;
          continue;
        }
        seen.add(sig);
        valid.push(r);
      } else {
        invalid += 1;
      }
    }
    return {
      validRows: valid,
      invalidCount: invalid,
      duplicateInBatchCount: duplicateInBatch
    };
  }, [rows, dedupeRepeatedDates]);

  const handleConfirmImport = async () => {
    if (validRows.length === 0) {
      onShowToast('Add or paste at least one valid date before uploading.', 'error');
      return;
    }

    setIsImporting(true);
    setProgress(null);

    try {
      let tokenForSync: string | undefined;
      if (syncToGoogleCalendar) {
        const obtained = await onEnsureGoogleToken();
        if (obtained) {
          tokenForSync = obtained;
        } else {
          setIsImporting(false);
          return;
        }
      }

      const nowIso = new Date().toISOString();
      const baseTs = Date.now();
      const itemsToSave: ReminderItem[] = validRows.map((row, index) => {
        const cleanTitle = row.title.trim();
        const isBirthday = row.type === 'BIRTHDAY';
        const displayTitle = isBirthday
          ? /birthday/i.test(cleanTitle)
            ? cleanTitle
            : `${cleanTitle}'s Birthday`
          : cleanTitle;
        const personName = isBirthday
          ? cleanTitle.replace(/'s\s+birthday$/i, '').replace(/\s+birthday$/i, '').trim() || cleanTitle
          : undefined;

        const cleanWhatsapp = row.whatsappNumber?.trim() || undefined;

        return {
          id: `REM_${baseTs}_${index}_${Math.random().toString(36).slice(2, 5)}`,
          type: row.type,
          title: displayTitle,
          personName,
          relation: row.type !== 'BILL' ? row.relation?.trim() || undefined : undefined,
          billCategory: row.type === 'BILL' ? row.relation?.trim() || undefined : undefined,
          date: row.date,
          endDate: row.endDate && row.endDate > row.date ? row.endDate : undefined,
          allDay: true,
          recurrence: isBirthday ? 'YEARLY' : row.recurrence,
          popupMinutesBefore,
          sendEmailReminder,
          phone: cleanWhatsapp,
          whatsappNumber: cleanWhatsapp,
          whatsappAutoSend: isBirthday ? Boolean(cleanWhatsapp) : undefined,
          notes: row.notes?.trim() || undefined,
          isCompleted: false,
          personalSubTabId: selectedSubTabId || undefined,
          createdAt: nowIso,
          updatedAt: nowIso
        };
      });

      if (syncToGoogleCalendar && tokenForSync) {
        setProgress({ done: 0, total: itemsToSave.length });
      }

      await onImportReminders(itemsToSave, {
        syncToGoogleCalendar: Boolean(syncToGoogleCalendar && tokenForSync),
        googleToken: tokenForSync,
        onProgress: (done, total) => setProgress({ done, total })
      });

      handleClearAll();
      onClose();
    } finally {
      setIsImporting(false);
      setProgress(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-900/55 backdrop-blur-xs"
        onClick={() => !isImporting && onClose()}
      />

      <div className="relative w-full max-w-4xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-[#6C47FF] dark:text-indigo-400 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                Bulk Upload Dates (Special Days, Birthdays &amp; Reminders)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Upload a CSV file or paste rows from Excel / Google Sheets and save directly to Google Calendar.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isImporting}
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-4 custom-scrollbar flex-1">
          {/* Top Bar: Upload CSV + Sample Template + Defaults */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5 flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/plain"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={isImporting}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload CSV / TXT
              </button>
              <button
                type="button"
                disabled={isImporting}
                onClick={handleDownloadSampleCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Sample CSV
              </button>
              <button
                type="button"
                disabled={isImporting}
                onClick={handleLoadSampleIntoEditor}
                className="text-xs font-semibold text-[#6C47FF] dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap px-1"
              >
                Try sample
              </button>
            </div>

            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Default Category
              </label>
              <select
                value={defaultType}
                disabled={isImporting}
                onChange={(e) => handleDefaultTypeChange(e.target.value as ReminderType)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
              >
                <option value="BILL">Bill (Monthly / Bi-Monthly / Yearly)</option>
                <option value="SPECIAL_DAY">Special Day (Yearly)</option>
                <option value="BIRTHDAY">Birthday (Yearly)</option>
                <option value="GENERAL">General Reminder</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Date Format
              </label>
              <select
                value={dateOrder}
                disabled={isImporting}
                onChange={(e) => handleDateOrderChange(e.target.value as 'DMY' | 'MDY')}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF] tabular-nums"
              >
                <option value="DMY">DD/MM/YYYY</option>
                <option value="MDY">MM/DD/YYYY</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Alert Timing
              </label>
              <select
                value={popupMinutesBefore}
                disabled={isImporting}
                onChange={(e) => setPopupMinutesBefore(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
              >
                {LEAD_TIME_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {personalSubTabs.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                Assign batch to Personal Sub-Tab (Optional):
              </label>
              <select
                value={selectedSubTabId}
                disabled={isImporting}
                onChange={(e) => setSelectedSubTabId(e.target.value)}
                className="sm:w-64 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
              >
                <option value="">None (Reminders &amp; Special Days only)</option>
                {personalSubTabs.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                    {st.description ? ` (${st.description})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Paste Area */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Paste Dates (One per line — comma or tab separated)
                {uploadedFileName && (
                  <span className="ml-2 text-[11px] font-normal text-indigo-600 dark:text-indigo-400">
                    Loaded: {uploadedFileName}
                  </span>
                )}
              </label>
              {rows.length > 0 && (
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={handleClearAll}
                  className="text-[11px] font-medium text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  Clear all
                </button>
              )}
            </div>
            <textarea
              rows={4}
              disabled={isImporting}
              value={rawText}
              onChange={(e) => handleRawTextChange(e.target.value)}
              placeholder={
                'Paste from Excel, Sheets, or type one per line:\nShanmathi, 22/08/1993, +91 9876543210, Birthday, Yearly, Wife\nDr. Ramesh Kumar, 15/09/1982, +91 9840012345, Birthday, Yearly, Colleague\nWedding Anniversary, 14/06/2018, , Special Day, Yearly, Anniversary'
              }
              className="w-full px-3 py-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#6C47FF] focus:bg-white dark:focus:bg-slate-950 resize-y"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Columns supported: <span className="font-medium text-slate-700 dark:text-slate-300">Title/Name, Date</span> (required) · optional: <span className="font-medium text-emerald-700 dark:text-emerald-400">WhatsApp Number</span>, <span className="font-medium text-slate-700 dark:text-slate-300">Type, Repeat, Occasion/Relation, Notes</span>. Accepts DD/MM/YYYY, YYYY-MM-DD, or &quot;15 Aug 2026&quot;.
            </p>
          </div>

          {/* Live Editable Preview Table */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Preview &amp; Edit Before Saving
                </span>
                {rows.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium tabular-nums">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {validRows.length} ready
                  </span>
                )}
                {invalidCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium tabular-nums">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {invalidCount} needs date/title
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={isImporting}
                onClick={handleAddEmptyRow}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-[#6C47FF] hover:text-[#6C47FF] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Row Manually
              </button>
            </div>

            {rows.length > 0 ? (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[820px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-2 px-3 w-8 text-center">#</th>
                      <th className="py-2 px-2">Title / Name *</th>
                      <th className="py-2 px-2 w-36">Date *</th>
                      <th className="py-2 px-2 w-40 text-emerald-700 dark:text-emerald-400">WhatsApp No.</th>
                      <th className="py-2 px-2 w-32">Type</th>
                      <th className="py-2 px-2 w-28">Repeat</th>
                      <th className="py-2 px-2 w-32">Relation / Cat.</th>
                      <th className="py-2 px-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
                    {rows.map((row, idx) => (
                      <tr
                        key={row.rowKey}
                        className={
                          row.error
                            ? 'bg-rose-50/50 dark:bg-rose-950/20'
                            : 'bg-white dark:bg-slate-900/40'
                        }
                      >
                        <td className="py-2 px-3 text-center text-[11px] text-slate-400 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            disabled={isImporting}
                            value={row.title}
                            onChange={(e) => updateRow(row.rowKey, { title: e.target.value })}
                            placeholder="e.g., Shanmathi"
                            className="w-full px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-[#6C47FF]"
                          />
                          {row.error && (
                            <p className="text-[10px] text-rose-600 dark:text-rose-400 mt-0.5">
                              {row.error}
                            </p>
                          )}
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="date"
                            disabled={isImporting}
                            value={row.date}
                            onChange={(e) => updateRow(row.rowKey, { date: e.target.value })}
                            className="w-full px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-[#6C47FF] tabular-nums"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="tel"
                            disabled={isImporting}
                            value={row.whatsappNumber || ''}
                            onChange={(e) =>
                              updateRow(row.rowKey, { whatsappNumber: e.target.value })
                            }
                            placeholder="+91 9876543210"
                            className="w-full px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600 tabular-nums"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <select
                            disabled={isImporting}
                            value={row.type}
                            onChange={(e) =>
                              updateRow(row.rowKey, { type: e.target.value as ReminderType })
                            }
                            className="w-full px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-[#6C47FF]"
                          >
                            <option value="BILL">Bill</option>
                            <option value="SPECIAL_DAY">Special Day</option>
                            <option value="BIRTHDAY">Birthday</option>
                            <option value="GENERAL">General</option>
                          </select>
                        </td>
                        <td className="py-1.5 px-2">
                          <select
                            disabled={isImporting || row.type === 'BIRTHDAY'}
                            value={row.type === 'BIRTHDAY' ? 'YEARLY' : row.recurrence}
                            onChange={(e) =>
                              updateRow(row.rowKey, {
                                recurrence: e.target.value as ReminderRecurrence
                              })
                            }
                            className="w-full px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:border-[#6C47FF]"
                          >
                            <option value="MONTHLY">Monthly</option>
                            <option value="BI_MONTHLY">Bi-Monthly</option>
                            <option value="QUARTERLY">Quarterly</option>
                            <option value="HALF_YEARLY">Half-Yearly</option>
                            <option value="YEARLY">Yearly</option>
                            <option value="BI_WEEKLY">Every 2 Weeks</option>
                            <option value="WEEKLY">Weekly</option>
                            <option value="DAILY">Daily</option>
                            <option value="NONE">One-time</option>
                          </select>
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            disabled={isImporting}
                            value={row.relation || ''}
                            onChange={(e) => updateRow(row.rowKey, { relation: e.target.value })}
                            placeholder="Anniversary, Holiday..."
                            className="w-full px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-[#6C47FF]"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          <button
                            type="button"
                            disabled={isImporting}
                            onClick={() => removeRow(row.rowKey)}
                            title="Remove row"
                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl py-7 px-4 text-center">
                <Star className="w-5 h-5 text-slate-400 mx-auto mb-1.5" />
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Upload a CSV file, paste dates above, or click “Add Row Manually”
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Every valid row will appear here for review before saving to your database and Google Calendar.
                </p>
              </div>
            )}
          </div>

          {/* Google Calendar Sync & Email Checkboxes */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5 space-y-2.5">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={isImporting}
                checked={syncToGoogleCalendar}
                onChange={(e) => setSyncToGoogleCalendar(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-[#6C47FF] focus:ring-[#6C47FF]"
              />
              <span className="text-xs text-slate-700 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <CalendarCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Also save all uploaded dates to Google Calendar
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {googleToken
                    ? 'Google Calendar is connected. Yearly Special Days and Birthdays will be created as recurring events.'
                    : 'You will be prompted to connect Google Calendar when you click Upload & Save.'}
                </span>
              </span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={isImporting}
                checked={sendEmailReminder}
                onChange={(e) => setSendEmailReminder(e.target.checked)}
                className="rounded border-slate-300 text-[#6C47FF] focus:ring-[#6C47FF]"
              />
              <span className="text-xs text-slate-600 dark:text-slate-400">
                Include Google Calendar email alert alongside popup reminder
              </span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={isImporting}
                checked={dedupeRepeatedDates}
                onChange={(e) => setDedupeRepeatedDates(e.target.checked)}
                className="rounded border-slate-300 text-[#6C47FF] focus:ring-[#6C47FF]"
              />
              <span className="text-xs text-slate-600 dark:text-slate-400">
                Automatically skip repeated dates &amp; duplicate events
                {duplicateInBatchCount > 0 ? ` (${duplicateInBatchCount} duplicate row${duplicateInBatchCount === 1 ? '' : 's'} skipped)` : ''}
              </span>
            </label>
          </div>

          {/* Live Progress Bar while Bulk Syncing */}
          {isImporting && progress && (
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/60 dark:bg-indigo-950/30 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-indigo-900 dark:text-indigo-200 tabular-nums">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6C47FF]" />
                  Saving to Google Calendar...
                </span>
                <span>
                  {progress.done} / {progress.total}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-indigo-200/70 dark:bg-indigo-900/60 overflow-hidden">
                <div
                  className="h-full bg-[#6C47FF] transition-all duration-200"
                  style={{
                    width: `${Math.min(100, Math.round((progress.done / Math.max(1, progress.total)) * 100))}%`
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {validRows.length > 0 ? (
              <span>
                Ready to save{' '}
                <strong className="text-slate-900 dark:text-white">{validRows.length}</strong>{' '}
                {validRows.length === 1 ? 'date' : 'dates'}
                {invalidCount > 0 ? ` (${invalidCount} incomplete skipped)` : ''}
              </span>
            ) : (
              <span>No valid rows queued yet</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isImporting}
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isImporting || validRows.length === 0}
              onClick={handleConfirmImport}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {isImporting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {progress
                    ? `Syncing ${progress.done}/${progress.total}...`
                    : 'Saving Dates...'}
                </>
              ) : syncToGoogleCalendar ? (
                <>
                  <CalendarCheck className="w-3.5 h-3.5" />
                  Save {validRows.length || ''} {validRows.length === 1 ? 'Date' : 'Dates'} &amp; Add to Google Calendar
                </>
              ) : (
                <>Save {validRows.length || ''} {validRows.length === 1 ? 'Date' : 'Dates'}</>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
