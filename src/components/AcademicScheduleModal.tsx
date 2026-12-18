import React, { useMemo, useState } from 'react';
import {
  X,
  CalendarPlus,
  CalendarCheck,
  CheckCircle2,
  Download,
  Loader2,
  Search,
  Sparkles
} from 'lucide-react';
import { ReminderItem } from '../types';
import {
  ACADEMIC_CATEGORY_LABELS,
  ACADEMIC_YEAR_LABELS,
  AcademicEventCategory,
  AcademicYearTag,
  COMBINED_EVEN_SEM_2026_27_DATES,
  CombinedAcademicDateEntry,
  RAW_THREE_SCHEDULE_COUNT,
  convertAcademicEntryToReminder,
  findExistingMatchingReminder
} from '../utils/academicScheduleEven2026_27';
import { formatReminderFullDate } from '../utils/reminderUtils';
import { getInclusiveDaysCount } from '../lib/googleCalendar';
import { BulkImportOptions, BulkImportResult } from './BulkRemindersUploadModal';

interface AcademicScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingReminders: ReminderItem[];
  googleToken: string | null;
  onEnsureGoogleToken: () => Promise<string | null>;
  onImportReminders: (
    items: ReminderItem[],
    options: BulkImportOptions
  ) => Promise<BulkImportResult>;
  onShowToast: (message: string, type: 'success' | 'info' | 'error') => void;
}

export const AcademicScheduleModal: React.FC<AcademicScheduleModalProps> = ({
  isOpen,
  onClose,
  existingReminders,
  googleToken,
  onEnsureGoogleToken,
  onImportReminders,
  onShowToast
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | AcademicEventCategory>('ALL');
  const [yearFilter, setYearFilter] = useState<'ALL' | AcademicYearTag>('ALL');
  const [includeSaturdayHolidays, setIncludeSaturdayHolidays] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [popupMinutesBefore, setPopupMinutesBefore] = useState<number>(1440);
  const [syncToGoogleCalendar, setSyncToGoogleCalendar] = useState<boolean>(false);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const enrichedEntries = useMemo(() => {
    return COMBINED_EVEN_SEM_2026_27_DATES.map((entry) => {
      const existing = findExistingMatchingReminder(entry, existingReminders);
      const spanDays =
        entry.endDate && entry.endDate > entry.date
          ? getInclusiveDaysCount(entry.date, entry.endDate)
          : 1;
      return {
        entry,
        existing,
        isAdded: Boolean(existing),
        isSyncedGoogle: Boolean(existing?.googleCalendarEventId),
        spanDays
      };
    });
  }, [existingReminders]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedEntries.filter(({ entry }) => {
      if (!includeSaturdayHolidays && entry.isRegularSaturdayHoliday) return false;
      if (categoryFilter !== 'ALL' && entry.category !== categoryFilter) return false;
      if (yearFilter !== 'ALL' && !entry.yearTags.includes(yearFilter)) return false;
      if (!q) return true;
      const hay = [entry.title, entry.yearScopeLabel, entry.date, entry.endDate, entry.notes]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [enrichedEntries, includeSaturdayHolidays, categoryFilter, yearFilter, searchQuery]);

  const candidateEntries = useMemo(
    () =>
      enrichedEntries.filter(
        ({ entry }) => includeSaturdayHolidays || !entry.isRegularSaturdayHoliday
      ),
    [enrichedEntries, includeSaturdayHolidays]
  );

  const newEntries = useMemo(
    () => candidateEntries.filter((x) => !x.isAdded),
    [candidateEntries]
  );

  const alreadyAddedCount = candidateEntries.length - newEntries.length;
  const duplicatesRemovedCount =
    RAW_THREE_SCHEDULE_COUNT - COMBINED_EVEN_SEM_2026_27_DATES.length;

  if (!isOpen) return null;

  const handleImportCombined = async (onlyMissing: boolean) => {
    const sourceList: CombinedAcademicDateEntry[] = (onlyMissing
      ? newEntries
      : candidateEntries
    ).map((x) => x.entry);

    if (sourceList.length === 0) {
      onShowToast(
        'All selected Even Sem 2026–27 dates are already in Reminders & Calendar.',
        'info'
      );
      return;
    }

    setIsImporting(true);
    setProgress(null);

    try {
      let tokenForSync: string | undefined;
      if (syncToGoogleCalendar) {
        const obtained = await onEnsureGoogleToken();
        if (!obtained) {
          setIsImporting(false);
          return;
        }
        tokenForSync = obtained;
      }

      const itemsToSave: ReminderItem[] = sourceList.map((entry) => {
        const existing = findExistingMatchingReminder(entry, existingReminders);
        const built = convertAcademicEntryToReminder(entry, { popupMinutesBefore });
        return existing
          ? {
              ...built,
              id: existing.id,
              isCompleted: existing.isCompleted ?? false,
              googleCalendarEventId: existing.googleCalendarEventId,
              googleCalendarLink: existing.googleCalendarLink,
              googleSyncedAt: existing.googleSyncedAt,
              createdAt: existing.createdAt || built.createdAt
            }
          : built;
      });

      const result = await onImportReminders(itemsToSave, {
        syncToGoogleCalendar: Boolean(tokenForSync),
        googleToken: tokenForSync,
        onProgress: (done, total) => setProgress({ done, total })
      });

      if (result.savedCount > 0) {
        onClose();
      }
    } finally {
      setIsImporting(false);
      setProgress(null);
    }
  };

  const handleDownloadCombinedCsv = () => {
    const headers = ['Title', 'Start Date', 'End Date', 'Type', 'Years', 'Notes'];
    const rows = filteredEntries.map(({ entry }) => [
      `"${entry.title.replace(/"/g, '""')}"`,
      entry.date,
      entry.endDate || '',
      entry.category === 'MEETING_AUDIT' ? 'General' : 'Special Day',
      `"${entry.yearScopeLabel.replace(/"/g, '""')}"`,
      `"${entry.notes.replace(/"/g, '""')}"`
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Sasurie_Even_Sem_2026_27_Combined_Schedule.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Sparkles className="w-4 h-4 text-[#6C47FF]" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Combined Academic Schedule — Even Sem 2026–27
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                0 Repeated Dates
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Merged II Year B.E/B.Tech, III Year B.E/B.Tech, and IV Year &amp; II M.E/M.Tech/MBA schedules into one deduplicated timeline ready for Reminders &amp; Calendar.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-slate-200 dark:border-slate-800 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-xs">
          <div className="px-4 py-2.5">
            <div className="text-[10px] uppercase font-semibold tracking-wider text-slate-500">
              3 PDFs Combined
            </div>
            <div className="font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {RAW_THREE_SCHEDULE_COUNT} raw → {COMBINED_EVEN_SEM_2026_27_DATES.length} unique
            </div>
          </div>
          <div className="px-4 py-2.5">
            <div className="text-[10px] uppercase font-semibold tracking-wider text-slate-500">
              Duplicates Removed
            </div>
            <div className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              {duplicatesRemovedCount} repeated dates merged
            </div>
          </div>
          <div className="px-4 py-2.5">
            <div className="text-[10px] uppercase font-semibold tracking-wider text-slate-500">
              Already Saved
            </div>
            <div className="font-bold text-indigo-600 dark:text-indigo-400 tabular-nums mt-0.5">
              {alreadyAddedCount} / {candidateEntries.length}
            </div>
          </div>
          <div className="px-4 py-2.5">
            <div className="text-[10px] uppercase font-semibold tracking-wider text-slate-500">
              Ready to Add
            </div>
            <div className="font-bold text-[#6C47FF] dark:text-indigo-300 tabular-nums mt-0.5">
              {newEntries.length} new {newEntries.length === 1 ? 'date' : 'dates'}
            </div>
          </div>
        </div>

        {/* Filters & Controls */}
        <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5 bg-white dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: `All (${COMBINED_EVEN_SEM_2026_27_DATES.length})` },
                  {
                    id: 'MILESTONE',
                    label: ACADEMIC_CATEGORY_LABELS.MILESTONE
                  },
                  {
                    id: 'MEETING_AUDIT',
                    label: ACADEMIC_CATEGORY_LABELS.MEETING_AUDIT
                  },
                  {
                    id: 'HOLIDAY',
                    label: ACADEMIC_CATEGORY_LABELS.HOLIDAY
                  }
                ] as Array<{ id: 'ALL' | AcademicEventCategory; label: string }>
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setCategoryFilter(pill.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    categoryFilter === pill.id
                      ? 'bg-[#6C47FF] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value as 'ALL' | AcademicYearTag)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 font-medium"
              >
                <option value="ALL">All Programmes</option>
                <option value="II_YEAR">{ACADEMIC_YEAR_LABELS.II_YEAR}</option>
                <option value="III_YEAR">{ACADEMIC_YEAR_LABELS.III_YEAR}</option>
                <option value="IV_YEAR_PG">{ACADEMIC_YEAR_LABELS.IV_YEAR_PG}</option>
              </select>

              <div className="relative w-44">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search event or date..."
                  className="w-full pl-8 pr-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeSaturdayHolidays}
                onChange={(e) => setIncludeSaturdayHolidays(e.target.checked)}
                className="rounded border-slate-300 text-[#6C47FF]"
              />
              <span>Include regular 2nd/4th Saturday holidays (11)</span>
            </label>

            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5">
                <span className="text-slate-500">Alert:</span>
                <select
                  value={popupMinutesBefore}
                  onChange={(e) => setPopupMinutesBefore(Number(e.target.value))}
                  className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                >
                  <option value={0}>On day</option>
                  <option value={1440}>1 day before</option>
                  <option value={2880}>2 days before</option>
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={syncToGoogleCalendar}
                  onChange={(e) => setSyncToGoogleCalendar(e.target.checked)}
                  className="rounded border-slate-300 text-[#6C47FF]"
                />
                <span>
                  Also sync to Google Calendar{googleToken ? ' (Connected)' : ''}
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Scrollable Deduplicated Schedule Table */}
        <div className="flex-1 overflow-y-auto px-6 py-3 custom-scrollbar">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-200/80 dark:divide-slate-800">
            {filteredEntries.map(({ entry, isAdded, isSyncedGoogle, spanDays }) => (
              <div
                key={entry.id}
                className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-40 shrink-0 tabular-nums">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {formatReminderFullDate(entry.date)}
                    </div>
                    {spanDays > 1 && entry.endDate && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        → {formatReminderFullDate(entry.endDate)} ({spanDays}d)
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center flex-wrap gap-1.5">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {entry.title}
                      </span>
                      {entry.mergedFromCount > 1 && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                          Merged ×{entry.mergedFromCount}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {entry.yearScopeLabel}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                      entry.category === 'HOLIDAY'
                        ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                        : entry.category === 'MEETING_AUDIT'
                        ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300'
                        : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {ACADEMIC_CATEGORY_LABELS[entry.category]}
                  </span>

                  {isAdded ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-3 h-3" />
                      {isSyncedGoogle ? 'Added & Synced' : 'In Reminders & Calendar'}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300">
                      Ready
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleDownloadCombinedCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Combined CSV ({filteredEntries.length})
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {isImporting && progress && (
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mr-2">
                Syncing {progress.done}/{progress.total}...
              </span>
            )}

            {alreadyAddedCount > 0 && newEntries.length > 0 && (
              <button
                type="button"
                disabled={isImporting}
                onClick={() => void handleImportCombined(false)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Refresh All {candidateEntries.length}
              </button>
            )}

            {newEntries.length > 0 ? (
              <button
                type="button"
                disabled={isImporting}
                onClick={() => void handleImportCombined(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-50"
              >
                {isImporting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CalendarPlus className="w-3.5 h-3.5" />
                )}
                Add {newEntries.length} Unique Dates to Reminders &amp; Calendar
              </button>
            ) : (
              <button
                type="button"
                disabled={isImporting}
                onClick={() => void handleImportCombined(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-50"
              >
                {isImporting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CalendarCheck className="w-3.5 h-3.5" />
                )}
                Update All {candidateEntries.length} Combined Dates (No Duplicates)
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
