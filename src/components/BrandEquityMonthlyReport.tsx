import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  RotateCcw,
  Calendar
} from 'lucide-react';
import { BrandEquityCompletionLog, Task } from '../types';
import {
  BRAND_EQUITY_FREQUENCY_META,
  BrandEquityFrequency,
  COORDINATOR_ROLE,
  INSTITUTION_NAME,
  getBrandEquityMonthAudit,
  getBrandEquityMonthlyOverview,
  getMonthKeyFromDateStr,
  shiftMonthKey
} from '../utils/brandEquityReminders';
import { formatReminderFullDate, getLocalTodayDateStr } from '../utils/reminderUtils';

interface BrandEquityMonthlyReportProps {
  tasks: Task[];
  brandEquityLogs: BrandEquityCompletionLog[];
  initialMonthKey?: string;
  selectedMonth?: string;
  onSelectedMonthChange?: (monthKey: string) => void;
  onToggleBrandEquityCompletion?: (params: {
    taskDefId: string;
    monthKey: string;
    slotKey: string;
    note?: string;
    forceCompleted?: boolean;
  }) => Promise<void>;
  onSelectTask?: (task: Task) => void;
}

type AuditStatusFilter = 'ALL' | 'NOT_COMPLETED' | 'COMPLETED';
type AuditFreqFilter = 'ALL' | BrandEquityFrequency;

export const BrandEquityMonthlyReport: React.FC<BrandEquityMonthlyReportProps> = ({
  tasks,
  brandEquityLogs,
  initialMonthKey,
  selectedMonth: controlledMonth,
  onSelectedMonthChange,
  onToggleBrandEquityCompletion,
  onSelectTask
}) => {
  const todayStr = getLocalTodayDateStr();
  const [internalMonth, setInternalMonth] = useState<string>(
    () => initialMonthKey || getMonthKeyFromDateStr(todayStr)
  );
  const selectedMonth = controlledMonth || internalMonth;
  const setSelectedMonth = (next: string | ((prev: string) => string)) => {
    const resolved = typeof next === 'function' ? next(selectedMonth) : next;
    if (onSelectedMonthChange) {
      onSelectedMonthChange(resolved);
    } else {
      setInternalMonth(resolved);
    }
  };
  const [statusFilter, setStatusFilter] = useState<AuditStatusFilter>('ALL');
  const [freqFilter, setFreqFilter] = useState<AuditFreqFilter>('ALL');
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    if (initialMonthKey && !controlledMonth) {
      setInternalMonth(initialMonthKey);
    }
  }, [initialMonthKey, controlledMonth]);

  const audit = useMemo(
    () => getBrandEquityMonthAudit(selectedMonth, brandEquityLogs, tasks, todayStr),
    [selectedMonth, brandEquityLogs, tasks, todayStr]
  );

  const monthlyOverview = useMemo(
    () => getBrandEquityMonthlyOverview(brandEquityLogs, tasks, selectedMonth, todayStr),
    [brandEquityLogs, tasks, selectedMonth, todayStr]
  );

  const filteredPendingSlots = useMemo(() => {
    return audit.pendingSlots.filter((s) =>
      freqFilter === 'ALL' ? true : s.def.frequency === freqFilter
    );
  }, [audit.pendingSlots, freqFilter]);

  const filteredCompletedRecords = useMemo(() => {
    return audit.completedMonthRecords.filter((rec) => {
      if (freqFilter === 'ALL') return true;
      return rec.def?.frequency === freqFilter;
    });
  }, [audit.completedMonthRecords, freqFilter]);

  const handleExportCsv = () => {
    const headers = [
      'Month',
      'Status',
      'Task',
      'Frequency',
      'Slot / Cycle',
      'Deadline',
      'Responsible',
      'Completed Date',
      'Notes / Details'
    ];
    const rows: string[][] = [];

    for (const s of audit.pendingSlots) {
      const missedNote =
        s.def.frequency === 'DAILY' && s.dailyMissedDates && s.dailyMissedDates.length > 0
          ? `Missed ${s.dailyMissedDates.length} day(s): ${s.dailyMissedDates.slice(0, 8).join(', ')}${s.dailyMissedDates.length > 8 ? '...' : ''}`
          : 'Pending completion';
      rows.push([
        audit.monthLabel,
        'NOT COMPLETED',
        s.def.title,
        BRAND_EQUITY_FREQUENCY_META[s.def.frequency].shortLabel,
        s.slotLabel,
        s.def.deadlineText,
        s.def.owner,
        '',
        missedNote
      ]);
    }

    for (const rec of audit.completedMonthRecords) {
      rows.push([
        audit.monthLabel,
        'COMPLETED',
        rec.title,
        rec.frequencyLabel,
        rec.slotLabel,
        rec.def?.deadlineText || '',
        rec.owner,
        rec.completedDate,
        rec.note || ''
      ]);
    }

    const csvEscape = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))].join('\n');

    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `Brand_Equity_Report_${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopySummary = () => {
    const lines: string[] = [
      `${INSTITUTION_NAME}`,
      `${COORDINATOR_ROLE} — Monthly Completion Audit (${audit.monthLabel})`,
      `Progress: ${audit.completedTargets}/${audit.totalTargets} Completed (${audit.completionPercent}%) | Not Completed: ${audit.pendingTargets}`,
      ''
    ];

    lines.push(`NOT COMPLETED IN ${audit.monthLabel.toUpperCase()} (${audit.pendingSlots.length}):`);
    if (audit.pendingSlots.length === 0) {
      lines.push('  - None! All scheduled items completed.');
    } else {
      audit.pendingSlots.forEach((s, i) => {
        lines.push(
          `  ${i + 1}. ${s.def.title} [${BRAND_EQUITY_FREQUENCY_META[s.def.frequency].shortLabel} · ${s.slotLabel}] — ${s.def.owner}`
        );
      });
    }

    lines.push('');
    lines.push(
      `COMPLETED RECORDS IN ${audit.monthLabel.toUpperCase()} (${audit.completedMonthRecords.length}):`
    );
    if (audit.completedMonthRecords.length === 0) {
      lines.push('  - No completed records logged yet.');
    } else {
      audit.completedMonthRecords.forEach((r, i) => {
        lines.push(
          `  ${i + 1}. ${r.title} (${r.frequencyLabel} · ${r.slotLabel}) — Done ${r.completedDate}${r.note ? ` · ${r.note}` : ''}`
        );
      });
    }

    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedSummary(true);
    window.setTimeout(() => setCopiedSummary(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Header & Month Picker Bar */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            {COORDINATOR_ROLE} — Monthly Completion &amp; Pending Audit
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {INSTITUTION_NAME} · Inspect everything completed under{' '}
            <strong className="text-slate-700 dark:text-slate-200">{audit.monthLabel}</strong> and
            spot every item not completed yet.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Month selector */}
          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 overflow-hidden">
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
              title="Previous month"
              className="px-2.5 py-2 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="month"
              aria-label="Report month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) setSelectedMonth(e.target.value);
              }}
              className="px-2 py-1.5 text-xs font-bold text-slate-900 dark:text-white bg-transparent focus:outline-none tabular-nums cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
              title="Next month"
              className="px-2.5 py-2 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            {copiedSummary ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedSummary ? 'Copied' : 'Copy Audit'}
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export {audit.monthShortLabel} CSV
          </button>
        </div>
      </div>

      {/* 4 Monthly KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {audit.monthShortLabel} Completion
          </div>
          <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">
            {audit.completionPercent}%
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {audit.completedTargets} of {audit.totalTargets} scheduled slots
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/60 dark:bg-rose-950/25 p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
            Not Completed
          </div>
          <div className="text-2xl font-black text-rose-700 dark:text-rose-300 mt-1 tabular-nums">
            {audit.pendingTargets}
          </div>
          <div className="text-xs text-rose-700/80 dark:text-rose-400/80">
            Action needed in {audit.monthShortLabel}
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/25 p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            Completed Records
          </div>
          <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
            {audit.completedMonthRecords.length}
          </div>
          <div className="text-xs text-emerald-700/80 dark:text-emerald-400/80">
            All data filed under {audit.monthShortLabel}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Daily LinkedIn Posts
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {audit.dailyLoggedCount}
            <span className="text-sm font-semibold text-slate-400">
              /{audit.dailyExpectedCount}
            </span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {audit.dailyMissedDates.length} day{audit.dailyMissedDates.length === 1 ? '' : 's'} not logged
          </div>
        </div>
      </div>

      {/* Month-wise Overview Comparison Table */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/50 overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/80">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#6C47FF] dark:text-indigo-400 shrink-0" />
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              Month-wise Report Overview
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Click any month to inspect completed &amp; pending tasks
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2.5 px-4">Month</th>
                <th className="py-2.5 px-3">Completed</th>
                <th className="py-2.5 px-3">Not Completed</th>
                <th className="py-2.5 px-3">Records</th>
                <th className="py-2.5 px-3 min-w-[140px]">Progress</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {monthlyOverview.map((row) => {
                const isSelected = row.monthKey === selectedMonth;
                return (
                  <tr
                    key={row.monthKey}
                    onClick={() => setSelectedMonth(row.monthKey)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#F4F2FF] dark:bg-indigo-950/35'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      <span>{row.monthLabel}</span>
                      {row.isCurrentMonth && (
                        <span className="ml-2 text-[10px] font-bold uppercase tracking-wide text-[#6C47FF] dark:text-indigo-400">
                          Current
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {row.completedTargets}/{row.totalTargets}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                      {row.pendingTargets}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 tabular-nums">
                      {row.completedRecordsCount}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              row.completionPercent >= 100
                                ? 'bg-emerald-500'
                                : row.completionPercent >= 50
                                ? 'bg-[#6C47FF]'
                                : 'bg-amber-500'
                            }`}
                            style={{ width: `${Math.min(100, row.completionPercent)}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-bold tabular-nums w-9 text-right">
                          {row.completionPercent}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <span
                        className={`text-[11px] font-semibold ${
                          isSelected
                            ? 'text-[#6C47FF] dark:text-indigo-300'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {isSelected ? 'Viewing' : 'View Month'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Filters Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'ALL', label: `All (${audit.pendingSlots.length + audit.completedMonthRecords.length})` },
              { id: 'NOT_COMPLETED', label: `Not Completed (${audit.pendingSlots.length})` },
              { id: 'COMPLETED', label: `Completed in ${audit.monthShortLabel} (${audit.completedMonthRecords.length})` }
            ] as Array<{ id: AuditStatusFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === f.id
                  ? f.id === 'NOT_COMPLETED'
                    ? 'bg-rose-600 text-white'
                    : f.id === 'COMPLETED'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#6C47FF] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'ALL', label: 'All Cadences' },
              { id: 'DAILY', label: 'Daily' },
              { id: 'BI_WEEKLY', label: 'Bi-Weekly' },
              { id: 'MONTHLY', label: 'Monthly' }
            ] as Array<{ id: AuditFreqFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFreqFilter(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                freqFilter === tab.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1: NOT COMPLETED IN SELECTED MONTH */}
      {statusFilter !== 'COMPLETED' && (
        <section className="rounded-2xl border border-rose-200 dark:border-rose-900/70 bg-white dark:bg-slate-900/50 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-rose-200/80 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200">
                Not Completed in {audit.monthLabel} ({filteredPendingSlots.length})
              </h3>
            </div>
            <span className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
              Pending Brand Equity deliverables
            </span>
          </div>

          {filteredPendingSlots.length > 0 ? (
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {filteredPendingSlots.map((slot) => (
                <div
                  key={slot.key}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {slot.def.title}
                      </span>
                      <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        · {BRAND_EQUITY_FREQUENCY_META[slot.def.frequency].shortLabel} ({slot.slotLabel})
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Deadline: {slot.def.deadlineText} · Responsible:{' '}
                      <strong className="text-slate-700 dark:text-slate-300 font-medium">
                        {slot.def.owner}
                      </strong>
                    </div>
                    {slot.def.frequency === 'DAILY' &&
                      slot.dailyMissedDates &&
                      slot.dailyMissedDates.length > 0 && (
                        <div className="text-[11px] text-rose-700 dark:text-rose-400 mt-1 tabular-nums">
                          Not logged dates ({slot.dailyMissedDates.length}):{' '}
                          {slot.dailyMissedDates
                            .slice(0, 10)
                            .map((d) => formatReminderFullDate(d))
                            .join(', ')}
                          {slot.dailyMissedDates.length > 10
                            ? ` +${slot.dailyMissedDates.length - 10} more`
                            : ''}
                        </div>
                      )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {slot.task && onSelectTask && (
                      <button
                        type="button"
                        onClick={() => onSelectTask(slot.task!)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-[#6C47FF] hover:text-[#6C47FF] cursor-pointer whitespace-nowrap"
                      >
                        Open Task
                      </button>
                    )}
                    {onToggleBrandEquityCompletion && (
                      <button
                        type="button"
                        onClick={() =>
                          void onToggleBrandEquityCompletion({
                            taskDefId: slot.def.id,
                            monthKey: selectedMonth,
                            slotKey:
                              slot.def.frequency === 'DAILY' &&
                              slot.dailyMissedDates &&
                              slot.dailyMissedDates.length > 0
                                ? slot.dailyMissedDates[slot.dailyMissedDates.length - 1]
                                : slot.slotKey,
                            forceCompleted: true
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {slot.def.frequency === 'DAILY'
                          ? 'Mark Latest Day Done'
                          : 'Mark Completed'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-5 py-8 text-center">
              <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Everything is completed for {audit.monthLabel}!
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                No pending Brand Equity items in this filter.
              </p>
            </div>
          )}
        </section>
      )}

      {/* SECTION 2: ALL COMPLETED DATA UNDER SELECTED MONTH */}
      {statusFilter !== 'NOT_COMPLETED' && (
        <section className="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-white dark:bg-slate-900/50 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <h3 className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                Completed Data Under {audit.monthLabel} ({filteredCompletedRecords.length})
              </h3>
            </div>
            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              Archive of all completed Brand Equity records
            </span>
          </div>

          {filteredCompletedRecords.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2.5 px-4">Task / Activity</th>
                    <th className="py-2.5 px-3">Cadence</th>
                    <th className="py-2.5 px-3">Slot / Cycle</th>
                    <th className="py-2.5 px-3">Responsible</th>
                    <th className="py-2.5 px-3">Completed Date</th>
                    <th className="py-2.5 px-3">Notes / Details</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {filteredCompletedRecords.map((rec) => (
                    <tr
                      key={rec.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">
                        {rec.title}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {rec.frequencyLabel}
                      </td>
                      <td className="py-2.5 px-3 text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap">
                        {rec.slotLabel}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {rec.owner}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                        {formatReminderFullDate(rec.completedDate)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 max-w-[240px] truncate">
                        {rec.note || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {rec.log && onToggleBrandEquityCompletion ? (
                          <button
                            type="button"
                            onClick={() =>
                              void onToggleBrandEquityCompletion({
                                taskDefId: rec.log!.taskDefId,
                                monthKey: rec.log!.monthKey,
                                slotKey: rec.log!.slotKey
                              })
                            }
                            title="Reopen as Not Completed"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-rose-600 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Undo
                          </button>
                        ) : rec.task && onSelectTask ? (
                          <button
                            type="button"
                            onClick={() => onSelectTask(rec.task!)}
                            className="text-[11px] font-semibold text-[#6C47FF] dark:text-indigo-400 hover:underline cursor-pointer"
                          >
                            Open Task
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              <Clock className="w-6 h-6 text-slate-400 mx-auto mb-2" />
              No completed Brand Equity records saved under {audit.monthLabel} yet.
            </div>
          )}
        </section>
      )}
    </div>
  );
};
