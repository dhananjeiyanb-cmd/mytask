import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Plus,
  Upload,
  Search,
  Download,
  Printer,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Edit3,
  Trash2,
  X,
  Wallet,
  Loader2,
  AlertTriangle
} from 'lucide-react';
import {
  DateRangePreset,
  FinanceCategory,
  FinanceMetaDoc,
  FinanceSubTab,
  ImportHistoryItem,
  MerchantRule,
  PaymentMode,
  TransactionFilterState,
  TransactionRecord,
  TransactionStatus,
  TransactionType
} from '../../types/finance';
import {
  computeFinanceSummary,
  filterTransactions,
  formatDateDisplay,
  formatINR,
  getCategoryById,
  isUncategorizedTx,
  mergeFinanceCategories,
  normalizeMerchantKey,
  resolveDateRange
} from '../../utils/financeUtils';
import { exportTransactionsToFile } from '../../utils/financeImportExport';
import {
  EMPTY_FINANCE_META,
  batchSaveTransactionsToDb,
  deleteTransactionFromDb,
  loadLocalFinanceMeta,
  loadLocalTransactions,
  saveFinanceMetaToDb,
  saveLocalFinanceMeta,
  saveLocalTransactions,
  saveTransactionToDb,
  subscribeToFinanceMeta,
  subscribeToTransactions
} from '../../lib/financeFirestore';
import { CategoryIcon } from './CategoryIcon';
import { TransactionFormModal } from './TransactionFormModal';
import { TransactionDetailDrawer } from './TransactionDetailDrawer';
import { FinanceImportTab } from './FinanceImportTab';
import { FinanceReportsTab } from './FinanceReportsTab';
import { FinanceCategoriesTab } from './FinanceCategoriesTab';

interface FinanceViewProps {
  authUser: User | null;
  isLocalMode: boolean;
  onShowToast?: (message: string, type: 'success' | 'info' | 'error') => void;
}

const DATE_PRESETS: Array<{ id: DateRangePreset; label: string }> = [
  { id: 'TODAY', label: 'Today' },
  { id: 'YESTERDAY', label: 'Yesterday' },
  { id: 'THIS_WEEK', label: 'This Week' },
  { id: 'THIS_MONTH', label: 'This Month' },
  { id: 'PREVIOUS_MONTH', label: 'Previous Month' },
  { id: 'THIS_YEAR', label: 'This Year' },
  { id: 'ALL', label: 'All Time' },
  { id: 'CUSTOM', label: 'Custom' }
];

type SortField = 'DATE' | 'AMOUNT' | 'MERCHANT';

export const FinanceView: React.FC<FinanceViewProps> = ({
  authUser,
  isLocalMode,
  onShowToast
}) => {
  const uid = authUser && !isLocalMode ? authUser.uid : null;

  const [transactions, setTransactions] = useState<TransactionRecord[]>(() =>
    uid ? [] : loadLocalTransactions()
  );
  const [meta, setMeta] = useState<FinanceMetaDoc>(() =>
    uid ? EMPTY_FINANCE_META : loadLocalFinanceMeta()
  );
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(uid));
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<FinanceSubTab>('OVERVIEW');
  const [filters, setFilters] = useState<TransactionFilterState>({
    datePreset: 'THIS_MONTH',
    customFrom: '',
    customTo: '',
    search: '',
    categoryId: 'ALL',
    transactionType: 'ALL',
    status: 'ALL',
    paymentMode: 'ALL',
    includeExcluded: true
  });

  const [sortField, setSortField] = useState<SortField>('DATE');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);
  const [selectedTx, setSelectedTx] = useState<TransactionRecord | null>(null);
  const [deletingTxId, setDeletingTxId] = useState<string | null>(null);

  // Subscribe to Firestore (strictly under users/{uid}/transactions)
  useEffect(() => {
    if (!uid) {
      setTransactions(loadLocalTransactions());
      setMeta(loadLocalFinanceMeta());
      setIsLoading(false);
      setLoadError(null);
      return;
    }

    setIsLoading(true);
    setLoadError(null);

    const unsubTx = subscribeToTransactions(
      uid,
      (rows) => {
        setTransactions(rows);
        saveLocalTransactions(rows);
        setIsLoading(false);
      },
      (err) => {
        setLoadError(err.message || 'Unable to load transactions from Firestore.');
        setIsLoading(false);
      }
    );

    const unsubMeta = subscribeToFinanceMeta(
      uid,
      (docMeta) => {
        setMeta(docMeta);
        saveLocalFinanceMeta(docMeta);
      },
      () => {
        // non-blocking metadata read error
      }
    );

    return () => {
      unsubTx();
      unsubMeta();
    };
  }, [uid]);

  const allCategories = useMemo(
    () => mergeFinanceCategories(meta.customCategories),
    [meta.customCategories]
  );

  const dateRange = useMemo(
    () => resolveDateRange(filters.datePreset, filters.customFrom, filters.customTo),
    [filters.datePreset, filters.customFrom, filters.customTo]
  );

  // Transactions in selected date range (drives KPIs & Reports accurately)
  const dateScopedTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (dateRange.from && tx.date < dateRange.from) return false;
      if (dateRange.to && tx.date > dateRange.to) return false;
      return true;
    });
  }, [transactions, dateRange]);

  const summary = useMemo(
    () => computeFinanceSummary(dateScopedTransactions),
    [dateScopedTransactions]
  );

  const filteredTransactions = useMemo(() => {
    const list = filterTransactions(transactions, filters);
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'DATE') {
        const ka = `${a.date} ${a.time || '00:00'}`;
        const kb = `${b.date} ${b.time || '00:00'}`;
        cmp = ka.localeCompare(kb);
      } else if (sortField === 'AMOUNT') {
        cmp = a.amountPaise - b.amountPaise;
      } else {
        cmp = (a.merchant || '').localeCompare(b.merchant || '');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [transactions, filters, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedTransactions = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredTransactions.slice(start, start + pageSize);
  }, [filteredTransactions, safePage, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [filters, pageSize]);

  const persistMeta = async (next: FinanceMetaDoc) => {
    setMeta(next);
    saveLocalFinanceMeta(next);
    if (uid) {
      await saveFinanceMetaToDb(uid, next);
    }
  };

  const handleSaveTransaction = async (
    tx: TransactionRecord,
    options: { isEdit: boolean; saveMerchantRule?: boolean }
  ) => {
    if (uid) {
      await saveTransactionToDb(uid, tx, options.isEdit);
    } else {
      const next = options.isEdit
        ? transactions.map((t) => (t.transactionId === tx.transactionId ? tx : t))
        : [tx, ...transactions];
      setTransactions(next);
      saveLocalTransactions(next);
    }

    if (options.saveMerchantRule && tx.merchant.trim()) {
      const pattern = normalizeMerchantKey(tx.merchant);
      if (pattern) {
        const nowIso = new Date().toISOString();
        const rule: MerchantRule = {
          id: `rule_${Date.now()}`,
          merchantPattern: pattern,
          matchType: 'CONTAINS',
          categoryId: tx.categoryId,
          subcategoryId: tx.subcategoryId,
          createdAtIso: nowIso,
          updatedAtIso: nowIso
        };
        const nextRules = [
          rule,
          ...meta.merchantRules.filter((r) => normalizeMerchantKey(r.merchantPattern) !== pattern)
        ];
        await persistMeta({ ...meta, merchantRules: nextRules });
      }
    }

    if (selectedTx?.transactionId === tx.transactionId) {
      setSelectedTx(tx);
    }
    onShowToast?.(
      options.isEdit
        ? `Updated transaction "${tx.merchant}".`
        : `Saved transaction "${tx.merchant}" (${formatINR(tx.amountPaise)}).`,
      'success'
    );
  };

  const handleDeleteTransaction = async (tx: TransactionRecord) => {
    if (uid) {
      await deleteTransactionFromDb(uid, tx.transactionId);
    } else {
      const next = transactions.filter((t) => t.transactionId !== tx.transactionId);
      setTransactions(next);
      saveLocalTransactions(next);
    }
    setDeletingTxId(null);
    if (selectedTx?.transactionId === tx.transactionId) {
      setSelectedTx(null);
    }
    onShowToast?.(`Deleted transaction "${tx.merchant}".`, 'info');
  };

  const handleToggleExcluded = async (tx: TransactionRecord) => {
    const updated: TransactionRecord = {
      ...tx,
      isExcluded: !tx.isExcluded,
      updatedAtIso: new Date().toISOString()
    };
    await handleSaveTransaction(updated, { isEdit: true });
  };

  const handleCommitImport = async (
    records: TransactionRecord[],
    historyEntry: ImportHistoryItem
  ) => {
    if (uid) {
      await batchSaveTransactionsToDb(uid, records);
    } else {
      const next = [...records, ...transactions];
      setTransactions(next);
      saveLocalTransactions(next);
    }
    const nextHistory = [historyEntry, ...meta.importHistory].slice(0, 100);
    await persistMeta({ ...meta, importHistory: nextHistory });
    onShowToast?.(
      `Imported ${records.length} transaction${records.length === 1 ? '' : 's'} from "${historyEntry.filename}".`,
      'success'
    );
    setActiveTab('OVERVIEW');
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'MERCHANT' ? 'asc' : 'desc');
    }
  };

  const hasActiveTableFilters =
    filters.search.trim().length > 0 ||
    filters.categoryId !== 'ALL' ||
    filters.transactionType !== 'ALL' ||
    filters.status !== 'ALL' ||
    filters.paymentMode !== 'ALL';

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="text-[24px] sm:text-[26px] font-bold tracking-tight text-[#1A1D2B] dark:text-white flex items-center gap-2.5">
            <Wallet className="w-6 h-6 text-[#6C47FF]" />
            <span>Balance</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Personal UPI, Google Pay, and bank transaction ledger synced securely to your account.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('IMPORT')}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Statement</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setIsFormOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Transaction</span>
          </button>
        </div>
      </div>

      {/* Print-only Header */}
      <div className="hidden print:block pb-3 border-b border-slate-300">
        <h1 className="text-xl font-bold text-slate-900">Balance — Transaction Report</h1>
        <p className="text-xs text-slate-600">
          Period: {dateRange.label} · Generated {new Date().toLocaleString('en-IN')}
        </p>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-6 border-b border-[#ECEEF5] dark:border-slate-800 text-[13px] overflow-x-auto custom-scrollbar no-print">
        {(
          [
            { id: 'OVERVIEW', label: 'Overview & Ledger', count: dateScopedTransactions.length || undefined },
            { id: 'REPORTS', label: 'Reports & Charts' },
            { id: 'IMPORT', label: 'Import Statement' },
            { id: 'CATEGORIES', label: 'Categories & Rules', count: meta.merchantRules.length || undefined }
          ] as Array<{ id: FinanceSubTab; label: string; count?: number }>
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 px-0.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-2 ${
                isActive
                  ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white font-semibold'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Date Range Filter Strip (shared by Overview & Reports) */}
      {(activeTab === 'OVERVIEW' || activeTab === 'REPORTS') && (
        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl">
            {DATE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, datePreset: p.id }))}
                className={`px-2.5 py-1.5 text-[11.5px] font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  filters.datePreset === p.id
                    ? 'bg-white dark:bg-slate-900 text-[#6C47FF] dark:text-indigo-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {filters.datePreset === 'CUSTOM' && (
            <div className="flex items-center gap-2 text-xs">
              <input
                type="date"
                value={filters.customFrom}
                onChange={(e) => setFilters((prev) => ({ ...prev, customFrom: e.target.value }))}
                aria-label="From date"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={filters.customTo}
                onChange={(e) => setFilters((prev) => ({ ...prev, customTo: e.target.value }))}
                aria-label="To date"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
              />
            </div>
          )}
        </div>
      )}

      {loadError && (
        <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Loading State */}
      {isLoading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400 text-xs">
          <Loader2 className="w-6 h-6 animate-spin text-[#6C47FF]" />
          <span>Loading your transactions...</span>
        </div>
      ) : activeTab === 'IMPORT' ? (
        <FinanceImportTab
          existingTransactions={transactions}
          categories={allCategories}
          merchantRules={meta.merchantRules}
          selfAccountKeywords={meta.selfAccountKeywords}
          importHistory={meta.importHistory}
          onCommitImport={handleCommitImport}
          onShowToast={onShowToast}
        />
      ) : activeTab === 'REPORTS' ? (
        <FinanceReportsTab
          transactions={dateScopedTransactions}
          rangeLabel={dateRange.label}
          categories={allCategories}
          onSelectTransaction={(tx) => setSelectedTx(tx)}
        />
      ) : activeTab === 'CATEGORIES' ? (
        <FinanceCategoriesTab
          allCategories={allCategories}
          customCategories={meta.customCategories}
          merchantRules={meta.merchantRules}
          selfAccountKeywords={meta.selfAccountKeywords}
          onSaveCustomCategories={(customCategories) => persistMeta({ ...meta, customCategories })}
          onSaveMerchantRules={(merchantRules) => persistMeta({ ...meta, merchantRules })}
          onSaveSelfKeywords={(selfAccountKeywords) => persistMeta({ ...meta, selfAccountKeywords })}
        />
      ) : (
        <div className="space-y-6">
          {/* 6 Summary KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
            <SummaryCard
              label="Total Transactions"
              value={String(summary.totalTransactions)}
              sub={`${summary.completedCount} completed`}
            />
            <SummaryCard
              label="Total Money Sent"
              value={formatINR(summary.totalSentPaise)}
              valueClass="text-rose-600 dark:text-rose-400"
              sub="Completed debits"
            />
            <SummaryCard
              label="Total Money Received"
              value={formatINR(summary.totalReceivedPaise)}
              valueClass="text-emerald-600 dark:text-emerald-400"
              sub="Completed credits"
            />
            <SummaryCard
              label="Net Amount"
              value={formatINR(summary.netAmountPaise, { signed: true })}
              valueClass={
                summary.netAmountPaise >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }
              sub={dateRange.label}
            />
            <SummaryCard
              label="Total UPI Expenses"
              value={formatINR(summary.totalUpiExpensePaise)}
              sub="UPI debits"
            />
            <SummaryCard
              label="Uncategorized"
              value={String(summary.uncategorizedCount)}
              valueClass={summary.uncategorizedCount > 0 ? 'text-amber-600 dark:text-amber-400' : undefined}
              sub="Needs review"
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  categoryId: prev.categoryId === 'UNCATEGORIZED' ? 'ALL' : 'UNCATEGORIZED'
                }))
              }
            />
          </div>

          {/* Quiet Accuracy Strip (Pending / Failed / Refunds / Self-Transfers / Excluded) */}
          {(summary.pendingCount > 0 ||
            summary.failedCount > 0 ||
            summary.refundCount > 0 ||
            summary.selfTransferCount > 0 ||
            summary.excludedCount > 0) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 px-1">
              {summary.pendingCount > 0 && (
                <span>
                  Pending: <strong className="font-mono text-amber-600 dark:text-amber-400">{summary.pendingCount}</strong> ({formatINR(summary.pendingAmountPaise)})
                </span>
              )}
              {summary.failedCount > 0 && (
                <span>· Failed (excluded): <strong className="font-mono">{summary.failedCount}</strong></span>
              )}
              {summary.refundCount > 0 && (
                <span>
                  · Refunds: <strong className="font-mono text-emerald-600 dark:text-emerald-400">{summary.refundCount}</strong> ({formatINR(summary.totalRefundPaise)})
                </span>
              )}
              {summary.selfTransferCount > 0 && (
                <span>· Self-transfers (excluded): <strong className="font-mono">{summary.selfTransferCount}</strong></span>
              )}
              {summary.excludedCount > 0 && (
                <span>· Excluded by you: <strong className="font-mono">{summary.excludedCount}</strong></span>
              )}
            </div>
          )}

          {/* Table Search, Filters & Export Bar */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 no-print">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[210px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={filters.search}
                  onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
                  placeholder="Search merchant, UPI ref, notes..."
                  className="w-full pl-9 pr-8 py-2 text-xs bg-white dark:bg-slate-900 border border-[#E3E6F0] dark:border-slate-800 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]/40"
                />
                {filters.search && (
                  <button
                    type="button"
                    onClick={() => setFilters((prev) => ({ ...prev, search: '' }))}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={filters.categoryId}
                onChange={(e) => setFilters((prev) => ({ ...prev, categoryId: e.target.value }))}
                aria-label="Filter by category"
                className="px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-[#E3E6F0] dark:border-slate-800 rounded-lg"
              >
                <option value="ALL">All Categories</option>
                <option value="UNCATEGORIZED">Uncategorized Only</option>
                {allCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={filters.transactionType}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    transactionType: e.target.value as 'ALL' | TransactionType
                  }))
                }
                aria-label="Filter by type"
                className="px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-[#E3E6F0] dark:border-slate-800 rounded-lg"
              >
                <option value="ALL">Debit &amp; Credit</option>
                <option value="DEBIT">Debit Only</option>
                <option value="CREDIT">Credit Only</option>
              </select>

              <select
                value={filters.status}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    status: e.target.value as 'ALL' | TransactionStatus
                  }))
                }
                aria-label="Filter by status"
                className="px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-[#E3E6F0] dark:border-slate-800 rounded-lg"
              >
                <option value="ALL">All Statuses</option>
                <option value="COMPLETED">Completed</option>
                <option value="PENDING">Pending</option>
                <option value="FAILED">Failed</option>
              </select>

              <select
                value={filters.paymentMode}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    paymentMode: e.target.value as 'ALL' | PaymentMode
                  }))
                }
                aria-label="Filter by mode"
                className="px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-[#E3E6F0] dark:border-slate-800 rounded-lg"
              >
                <option value="ALL">All Modes</option>
                <option value="UPI">UPI</option>
                <option value="CARD">Card</option>
                <option value="NET_BANKING">Net Banking</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CASH">Cash</option>
                <option value="OTHER">Other</option>
              </select>

              {hasActiveTableFilters && (
                <button
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({
                      ...prev,
                      search: '',
                      categoryId: 'ALL',
                      transactionType: 'ALL',
                      status: 'ALL',
                      paymentMode: 'ALL'
                    }))
                  }
                  className="text-xs font-semibold text-[#6C47FF] dark:text-indigo-400 hover:underline cursor-pointer px-1"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={filteredTransactions.length === 0}
                onClick={() => exportTransactionsToFile(filteredTransactions, allCategories, 'CSV')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                disabled={filteredTransactions.length === 0}
                onClick={() => exportTransactionsToFile(filteredTransactions, allCategories, 'XLSX')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </div>
          </div>

          {/* Transaction Table */}
          <div className="bg-white dark:bg-slate-900 border border-[#ECEEF5] dark:border-slate-800 rounded-xl overflow-hidden">
            {filteredTransactions.length === 0 ? (
              <div className="py-16 px-6 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {transactions.length === 0
                    ? 'No transactions recorded yet'
                    : 'No transactions match your selected filters'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {transactions.length === 0
                    ? 'Add a transaction manually or upload your Google Pay PDF, Bank PDF, CSV, or Excel statement to get started.'
                    : 'Try expanding the date range or clearing your search and filters.'}
                </p>
                <div className="pt-1 flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('IMPORT')}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Import Statement
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTx(null);
                      setIsFormOpen(true);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold cursor-pointer"
                  >
                    Add Transaction
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto custom-scrollbar">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F8F9FC] dark:bg-slate-800/60 border-b border-[#ECEEF5] dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        <th className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => toggleSort('DATE')}
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <span>Date</span>
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => toggleSort('MERCHANT')}
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <span>Merchant / Person</span>
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2.5 px-3">Description</th>
                        <th className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => toggleSort('AMOUNT')}
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <span>Amount</span>
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2.5 px-3">Type</th>
                        <th className="py-2.5 px-3">Mode</th>
                        <th className="py-2.5 px-3">Category</th>
                        <th className="py-2.5 px-3">Subcategory</th>
                        <th className="py-2.5 px-3">UPI Ref</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Notes</th>
                        <th className="py-2.5 px-3 text-right no-print">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F2F8] dark:divide-slate-800/80">
                      {pagedTransactions.map((tx) => {
                        const cat = getCategoryById(tx.categoryId, allCategories);
                        const isCredit = tx.transactionType === 'CREDIT';
                        const isUncat = isUncategorizedTx(tx);
                        return (
                          <tr
                            key={tx.transactionId}
                            onClick={() => setSelectedTx(tx)}
                            className={`transition-colors hover:bg-[#FAFBFD] dark:hover:bg-slate-800/40 cursor-pointer ${
                              tx.isExcluded ? 'opacity-55' : ''
                            }`}
                          >
                            <td className="py-2.5 px-3 font-mono tabular-nums text-[11.5px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {formatDateDisplay(tx.date, tx.time)}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100 max-w-[180px] truncate">
                              {tx.merchant}
                              {tx.isSelfTransfer && (
                                <span className="ml-1.5 text-[10px] font-medium text-slate-400">· Self</span>
                              )}
                              {tx.isRefund && (
                                <span className="ml-1.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">· Refund</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 max-w-[180px] truncate">
                              {tx.description || '—'}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                                tx.status === 'FAILED'
                                  ? 'line-through text-slate-400'
                                  : isCredit
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isCredit ? '+' : '-'}
                              {formatINR(tx.amountPaise, { showDecimals: true })}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                              {isCredit ? 'Credit' : 'Debit'}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap text-slate-500 dark:text-slate-400">
                              {tx.paymentMode.replace('_', ' ')}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 ${
                                  isUncat
                                    ? 'text-amber-600 dark:text-amber-400 font-medium'
                                    : 'text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                <CategoryIcon iconName={cat.icon} className="w-3 h-3 shrink-0 opacity-75" />
                                <span>{cat.name}</span>
                              </span>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap text-slate-500 dark:text-slate-400">
                              {tx.subcategoryId || 'Uncategorized'}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 max-w-[130px] truncate">
                              {tx.upiReference || '—'}
                            </td>
                            <td
                              className={`py-2.5 px-3 whitespace-nowrap font-medium ${
                                tx.status === 'COMPLETED'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : tx.status === 'FAILED'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {tx.status === 'COMPLETED'
                                ? 'Completed'
                                : tx.status === 'FAILED'
                                  ? 'Failed'
                                  : 'Pending'}
                            </td>
                            <td className="py-2.5 px-3 text-slate-500 max-w-[140px] truncate">
                              {tx.notes || '—'}
                            </td>
                            <td
                              className="py-2.5 px-3 text-right whitespace-nowrap no-print"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {deletingTxId === tx.transactionId ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteTransaction(tx)}
                                    className="px-2 py-1 rounded bg-rose-600 text-white text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeletingTxId(null)}
                                    className="px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[10.5px] cursor-pointer"
                                  >
                                    No
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedTx(tx)}
                                    className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-white rounded-lg cursor-pointer"
                                    title="View details"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingTx(tx);
                                      setIsFormOpen(true);
                                    }}
                                    className="p-1.5 text-slate-400 hover:text-[#6C47FF] rounded-lg cursor-pointer"
                                    title="Edit transaction"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeletingTxId(tx.transactionId)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                                    title="Delete transaction"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar */}
                <div className="px-4 py-3 border-t border-[#ECEEF5] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400 no-print">
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums">
                      Showing {(safePage - 1) * pageSize + 1}–
                      {Math.min(safePage * pageSize, filteredTransactions.length)} of{' '}
                      {filteredTransactions.length}
                    </span>
                    <select
                      value={pageSize}
                      onChange={(e) => setPageSize(Number(e.target.value))}
                      aria-label="Rows per page"
                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      {[10, 20, 50, 100].map((n) => (
                        <option key={n} value={n}>
                          {n} / page
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-2 font-mono tabular-nums">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                      aria-label="Next page"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modals & Drawer */}
      <TransactionFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingTx(null);
        }}
        editingTransaction={editingTx}
        allTransactions={transactions}
        categories={allCategories}
        merchantRules={meta.merchantRules}
        selfAccountKeywords={meta.selfAccountKeywords}
        onSave={handleSaveTransaction}
      />

      <TransactionDetailDrawer
        transaction={selectedTx}
        categories={allCategories}
        onClose={() => setSelectedTx(null)}
        onEdit={(tx) => {
          setSelectedTx(null);
          setEditingTx(tx);
          setIsFormOpen(true);
        }}
        onDelete={handleDeleteTransaction}
        onToggleExcluded={handleToggleExcluded}
      />
    </div>
  );
};

const SummaryCard: React.FC<{
  label: string;
  value: string;
  sub: string;
  valueClass?: string;
  onClick?: () => void;
}> = ({ label, value, sub, valueClass, onClick }) => {
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`text-left p-4 rounded-xl border border-[#ECEEF5] dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1 transition-colors ${
        onClick ? 'hover:border-[#6C47FF]/60 cursor-pointer' : ''
      }`}
    >
      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
        {label}
      </div>
      <div
        className={`text-lg font-bold font-mono tabular-nums tracking-tight truncate ${
          valueClass || 'text-[#1A1D2B] dark:text-white'
        }`}
      >
        {value}
      </div>
      <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">{sub}</div>
    </Wrapper>
  );
};
