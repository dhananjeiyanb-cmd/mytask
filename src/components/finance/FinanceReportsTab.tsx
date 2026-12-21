import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';
import { Download, Printer } from 'lucide-react';
import { FinanceCategory, TransactionRecord } from '../../types/finance';
import {
  computeCategoryReport,
  computeMerchantReport,
  computePeriodReport,
  formatINR,
  formatINRCompact,
  getCategoryById,
  getReportEligibleTransactions,
  paiseToRupees
} from '../../utils/financeUtils';
import { exportSummaryReportToExcel, exportTransactionsToFile } from '../../utils/financeImportExport';

interface FinanceReportsTabProps {
  transactions: TransactionRecord[]; // already date-filtered
  rangeLabel: string;
  categories: FinanceCategory[];
  onSelectTransaction: (tx: TransactionRecord) => void;
}

type PeriodMode = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export const FinanceReportsTab: React.FC<FinanceReportsTabProps> = ({
  transactions,
  rangeLabel,
  categories,
  onSelectTransaction
}) => {
  const [periodMode, setPeriodMode] = useState<PeriodMode>('MONTHLY');

  const eligible = useMemo(() => getReportEligibleTransactions(transactions), [transactions]);
  const periodRows = useMemo(
    () => computePeriodReport(transactions, periodMode),
    [transactions, periodMode]
  );
  const categoryRows = useMemo(
    () => computeCategoryReport(transactions, categories),
    [transactions, categories]
  );
  const merchantRows = useMemo(() => computeMerchantReport(transactions), [transactions]);
  const topMerchants = useMemo(() => merchantRows.filter((m) => m.debitPaise > 0).slice(0, 10), [merchantRows]);
  const highestTxs = useMemo(
    () => [...eligible].sort((a, b) => b.amountPaise - a.amountPaise).slice(0, 10),
    [eligible]
  );

  const debitCreditTotals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const tx of eligible) {
      if (tx.transactionType === 'DEBIT') debit += tx.amountPaise;
      else credit += tx.amountPaise;
    }
    return { debit, credit, net: credit - debit };
  }, [eligible]);

  const handleDownloadExcelReport = () => {
    exportSummaryReportToExcel(
      [
        {
          name: `${periodMode} Summary`,
          rows: periodRows.map((r) => ({
            Period: r.label,
            'Debit (INR)': paiseToRupees(r.debitPaise),
            'Credit (INR)': paiseToRupees(r.creditPaise),
            'Net (INR)': paiseToRupees(r.netPaise),
            Transactions: r.count
          }))
        },
        {
          name: 'Category Expenses',
          rows: categoryRows.map((c) => ({
            Category: c.categoryName,
            'Debit (INR)': paiseToRupees(c.debitPaise),
            'Credit (INR)': paiseToRupees(c.creditPaise),
            'Share (%)': c.sharePct,
            Transactions: c.count
          }))
        },
        {
          name: 'Top Merchants',
          rows: merchantRows.map((m) => ({
            Merchant: m.merchant,
            'Spent (INR)': paiseToRupees(m.debitPaise),
            'Received (INR)': paiseToRupees(m.creditPaise),
            Transactions: m.count,
            'Last Date': m.lastDate
          }))
        },
        {
          name: 'Highest Transactions',
          rows: highestTxs.map((tx) => ({
            Date: tx.date,
            Merchant: tx.merchant,
            Type: tx.transactionType,
            'Amount (INR)': paiseToRupees(tx.amountPaise),
            Category: getCategoryById(tx.categoryId, categories).name,
            'UPI Ref': tx.upiReference || ''
          }))
        }
      ],
      `balance_report_${periodMode.toLowerCase()}`
    );
  };

  if (eligible.length === 0) {
    return (
      <div className="p-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-2">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">
          No completed transactions for {rangeLabel}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Add transactions or import a statement to generate Daily, Weekly, Monthly, Yearly, Category, and Merchant reports. Failed, excluded, and self-transfer entries are automatically excluded from totals.
        </p>
      </div>
    );
  }

  const chartPeriodData = periodRows.map((r) => ({
    label: r.label,
    Debit: paiseToRupees(r.debitPaise),
    Credit: paiseToRupees(r.creditPaise)
  }));

  const pieData = categoryRows
    .filter((c) => c.debitPaise > 0)
    .slice(0, 8)
    .map((c) => ({
      name: c.categoryName,
      value: paiseToRupees(c.debitPaise),
      color: c.color
    }));

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
          {(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] as PeriodMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setPeriodMode(mode)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                periodMode === mode
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {mode[0] + mode.slice(1).toLowerCase()}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => exportTransactionsToFile(eligible, categories, 'CSV', 'balance_report_tx')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadExcelReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel Report</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Debit vs Credit Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Debit (Completed Expenses)</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
            {formatINR(debitCreditTotals.debit, { showDecimals: true })}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Credit (Completed Received)</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatINR(debitCreditTotals.credit, { showDecimals: true })}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Net Cash Flow ({rangeLabel})</div>
          <div
            className={`mt-1 text-xl font-bold font-mono tabular-nums ${
              debitCreditTotals.net >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatINR(debitCreditTotals.net, { showDecimals: true, signed: true })}
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
            Debit vs Credit ({periodMode[0] + periodMode.slice(1).toLowerCase()})
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartPeriodData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatINRCompact(v * 100)} />
                <Tooltip formatter={(val: unknown) => formatINR(Number(val) * 100, { showDecimals: true })} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Debit" fill="#E11D48" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Credit" fill="#059669" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
            Category Expense Share
          </h3>
          {pieData.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-xs text-slate-500">
              No expense entries in this range.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={88}
                    paddingAngle={2}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: unknown) => formatINR(Number(val) * 100, { showDecimals: true })} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Category Table & Top 10 Merchants */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Category-wise Expense Report
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4 text-right">Count</th>
                  <th className="py-2.5 px-4 text-right">Spent</th>
                  <th className="py-2.5 px-4 text-right">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {categoryRows.map((c) => (
                  <tr key={c.categoryId}>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: c.color }}
                      />
                      <span>{c.categoryName}</span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                      {c.count}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {formatINR(c.debitPaise)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                      {c.sharePct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Top 10 Merchants by Spending
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Merchant</th>
                  <th className="py-2.5 px-4 text-right">Txns</th>
                  <th className="py-2.5 px-4 text-right">Total Spent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {topMerchants.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-slate-500">
                      No expense merchants yet.
                    </td>
                  </tr>
                ) : (
                  topMerchants.map((m, idx) => (
                    <tr key={`${m.merchant}-${idx}`}>
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 truncate max-w-[200px]">
                        {idx + 1}. {m.merchant}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                        {m.count}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-rose-600 dark:text-rose-400">
                        {formatINR(m.debitPaise)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Highest Transactions */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Highest Transactions
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Merchant / Person</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {highestTxs.map((tx) => (
                <tr
                  key={tx.transactionId}
                  onClick={() => onSelectTransaction(tx)}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {tx.date}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                    {tx.merchant}
                  </td>
                  <td className="py-2.5 px-4 text-slate-500">
                    {getCategoryById(tx.categoryId, categories).name} / {tx.subcategoryId}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                    {tx.transactionType === 'CREDIT' ? 'Credit' : 'Debit'}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono tabular-nums font-bold ${
                      tx.transactionType === 'CREDIT'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatINR(tx.amountPaise, { showDecimals: true })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
