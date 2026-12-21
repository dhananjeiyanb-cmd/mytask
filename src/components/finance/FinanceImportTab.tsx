import React, { useMemo, useRef, useState } from 'react';
import {
  Upload,
  FileSpreadsheet,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  X,
  Info
} from 'lucide-react';
import {
  FinanceCategory,
  ImportHistoryItem,
  ImportPreviewRow,
  MerchantRule,
  TransactionRecord,
  TransactionSource,
  TransactionType
} from '../../types/finance';
import { formatINR, formatTransactionId, getCategoryById } from '../../utils/financeUtils';
import { parsePdfStatement, parseSpreadsheetStatement } from '../../utils/financeImportExport';

interface FinanceImportTabProps {
  existingTransactions: TransactionRecord[];
  categories: FinanceCategory[];
  merchantRules: MerchantRule[];
  selfAccountKeywords: string[];
  importHistory: ImportHistoryItem[];
  onCommitImport: (
    records: TransactionRecord[],
    historyEntry: ImportHistoryItem
  ) => Promise<void>;
  onShowToast?: (message: string, type: 'success' | 'info' | 'error') => void;
}

export const FinanceImportTab: React.FC<FinanceImportTabProps> = ({
  existingTransactions,
  categories,
  merchantRules,
  selfAccountKeywords,
  importHistory,
  onCommitImport,
  onShowToast
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [filename, setFilename] = useState<string>('');
  const [sourceType, setSourceType] = useState<TransactionSource>('CSV');
  const [previewRows, setPreviewRows] = useState<ImportPreviewRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [reviewDuplicateRow, setReviewDuplicateRow] = useState<ImportPreviewRow | null>(null);

  const summary = useMemo(() => {
    const exactDups = previewRows.filter((r) => r.duplicate.level === 'EXACT').length;
    const possibleDups = previewRows.filter((r) => r.duplicate.level === 'POSSIBLE').length;
    const invalid = previewRows.filter((r) => Boolean(r.error)).length;
    const selected = previewRows.filter((r) => r.selected && !r.error).length;
    return { total: previewRows.length, exactDups, possibleDups, invalid, selected };
  }, [previewRows]);

  const handleFilePicked = async (file?: File) => {
    if (!file) return;
    setParseError(null);
    setPreviewRows([]);
    setFilename(file.name);
    setIsParsing(true);

    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.csv') || lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const res = await parseSpreadsheetStatement(
          file,
          existingTransactions,
          merchantRules,
          selfAccountKeywords
        );
        setSourceType(res.source);
        setPreviewRows(res.rows);
        if (res.rows.length === 0) {
          setParseError('No transaction rows were detected in this file. Verify the Date and Amount columns.');
        }
      } else if (lower.endsWith('.pdf')) {
        const res = await parsePdfStatement(
          file,
          existingTransactions,
          merchantRules,
          selfAccountKeywords
        );
        setSourceType(res.source);
        setPreviewRows(res.rows);
        if (res.rows.length === 0) {
          setParseError(
            `Extracted ${res.rawLineCount} text lines from PDF, but could not match transaction rows. If this is a scanned image PDF, export a CSV/XLSX or text-based GPay statement instead.`
          );
        }
      } else {
        setParseError('Unsupported file format. Upload a .pdf, .csv, .xlsx, or .xls statement.');
      }
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Failed to read the uploaded statement.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const updateRow = (tempId: string, patch: Partial<ImportPreviewRow>) => {
    setPreviewRows((prev) => prev.map((r) => (r.tempId === tempId ? { ...r, ...patch } : r)));
  };

  const handleSelectAllValid = (checked: boolean) => {
    setPreviewRows((prev) =>
      prev.map((r) => ({
        ...r,
        selected: checked ? !r.error && r.duplicate.level !== 'EXACT' : false
      }))
    );
  };

  const handleConfirmImport = async () => {
    const toImport = previewRows.filter((r) => r.selected && !r.error && r.duplicate.level !== 'EXACT');
    if (toImport.length === 0) {
      onShowToast?.('No new valid rows selected for import.', 'info');
      return;
    }

    setIsSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const records: TransactionRecord[] = toImport.map((r, i) => ({
        transactionId: formatTransactionId(`IMP${i}`),
        date: r.date,
        time: r.time,
        merchant: r.merchant.trim() || 'Unknown Merchant',
        description: r.description.trim() || r.merchant.trim() || 'Imported transaction',
        amountPaise: r.amountPaise,
        currency: 'INR',
        transactionType: r.transactionType,
        paymentMode: r.paymentMode,
        categoryId: r.categoryId || 'OTHERS',
        subcategoryId: r.subcategoryId || 'Uncategorized',
        upiReference: r.upiReference,
        accountId: r.accountId,
        status: r.status,
        source: r.source,
        notes: r.notes,
        isExcluded: false,
        isRefund: r.isRefund,
        isSelfTransfer: r.isSelfTransfer,
        createdAtIso: nowIso,
        updatedAtIso: nowIso
      }));

      const historyEntry: ImportHistoryItem = {
        id: `hist_${Date.now()}`,
        filename: filename || 'Statement Import',
        source: sourceType,
        importedAtIso: nowIso,
        totalRows: previewRows.length,
        importedCount: records.length,
        duplicateCount: summary.exactDups,
        failedCount: summary.invalid,
        status:
          summary.invalid > 0 && records.length > 0
            ? 'PARTIAL'
            : records.length > 0
              ? 'COMPLETED'
              : 'FAILED'
      };

      await onCommitImport(records, historyEntry);
      setPreviewRows([]);
      setFilename('');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files?.[0];
          void handleFilePicked(f);
        }}
        className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 text-center space-y-3"
      >
        <div className="mx-auto w-11 h-11 rounded-xl bg-[#EEEBFF] dark:bg-indigo-950/70 text-[#6C47FF] dark:text-indigo-300 flex items-center justify-center">
          {isParsing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
        </div>
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Import Google Pay PDF, Bank Statement PDF, CSV, or XLSX
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-lg mx-auto">
            Files are parsed securely in your browser. Duplicate UPI references are blocked automatically, and uncertain matches are flagged for manual review before saving to Firestore.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              void handleFilePicked(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={isParsing}
            onClick={() => fileInputRef.current?.click()}
            className="px-5 py-2.5 rounded-xl bg-[#6C47FF] hover:bg-[#5B38EE] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            {isParsing ? 'Extracting Transactions...' : 'Choose Statement File'}
          </button>
        </div>
        <div className="flex items-center justify-center gap-4 text-[11px] text-slate-400 dark:text-slate-500 pt-1">
          <span className="inline-flex items-center gap-1">
            <FileText className="w-3.5 h-3.5" /> GPay &amp; Bank PDF
          </span>
          <span className="inline-flex items-center gap-1">
            <FileSpreadsheet className="w-3.5 h-3.5" /> CSV &amp; Excel (.xlsx)
          </span>
        </div>
      </div>

      {parseError && (
        <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{parseError}</span>
        </div>
      )}

      {/* Preview Table */}
      {previewRows.length > 0 && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Preview: {filename}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {summary.total} extracted · {summary.selected} ready to import ·{' '}
                <span className="text-rose-600 dark:text-rose-400 font-medium">
                  {summary.exactDups} exact duplicate{summary.exactDups === 1 ? '' : 's'} blocked
                </span>{' '}
                ·{' '}
                <span className="text-amber-600 dark:text-amber-400 font-medium">
                  {summary.possibleDups} to review
                </span>
                {summary.invalid > 0 && ` · ${summary.invalid} invalid`}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPreviewRows([]);
                  setFilename('');
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Discard
              </button>
              <button
                type="button"
                disabled={isSaving || summary.selected === 0}
                onClick={() => void handleConfirmImport()}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {isSaving ? 'Saving...' : `Import ${summary.selected} Transaction${summary.selected === 1 ? '' : 's'}`}
                </span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3 w-8">
                    <input
                      type="checkbox"
                      checked={summary.selected > 0 && summary.selected === previewRows.filter((r) => !r.error && r.duplicate.level !== 'EXACT').length}
                      onChange={(e) => handleSelectAllValid(e.target.checked)}
                      aria-label="Select all valid rows"
                    />
                  </th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Merchant</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-3">Category / Subcategory</th>
                  <th className="py-2.5 px-3">UPI Ref</th>
                  <th className="py-2.5 px-3">Duplicate Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {previewRows.map((row) => {
                  const cat = getCategoryById(row.categoryId, categories);
                  const isBlocked = Boolean(row.error) || row.duplicate.level === 'EXACT';
                  return (
                    <tr
                      key={row.tempId}
                      className={
                        row.duplicate.level === 'EXACT'
                          ? 'bg-rose-50/40 dark:bg-rose-950/20 opacity-75'
                          : row.duplicate.level === 'POSSIBLE'
                            ? 'bg-amber-50/40 dark:bg-amber-950/20'
                            : ''
                      }
                    >
                      <td className="py-2 px-3">
                        <input
                          type="checkbox"
                          disabled={isBlocked}
                          checked={row.selected && !isBlocked}
                          onChange={(e) => updateRow(row.tempId, { selected: e.target.checked })}
                        />
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                        {row.date || '—'}
                      </td>
                      <td className="py-2 px-3 min-w-[160px]">
                        <input
                          type="text"
                          value={row.merchant}
                          onChange={(e) => updateRow(row.tempId, { merchant: e.target.value })}
                          className="w-full px-2 py-1 text-xs rounded border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-[#6C47FF] bg-transparent"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <select
                          value={row.transactionType}
                          onChange={(e) =>
                            updateRow(row.tempId, {
                              transactionType: e.target.value as TransactionType
                            })
                          }
                          className="px-1.5 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          <option value="DEBIT">Debit</option>
                          <option value="CREDIT">Credit</option>
                        </select>
                      </td>
                      <td
                        className={`py-2 px-3 font-mono tabular-nums text-right font-semibold whitespace-nowrap ${
                          row.transactionType === 'CREDIT'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {formatINR(row.amountPaise, { showDecimals: true })}
                      </td>
                      <td className="py-2 px-3 min-w-[200px]">
                        <div className="flex items-center gap-1.5">
                          <select
                            value={row.categoryId}
                            onChange={(e) => {
                              const nextCat = categories.find((c) => c.id === e.target.value);
                              updateRow(row.tempId, {
                                categoryId: e.target.value,
                                subcategoryId: nextCat?.subcategories?.[0] || 'Uncategorized'
                              });
                            }}
                            className="px-1.5 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          >
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                          <select
                            value={row.subcategoryId}
                            onChange={(e) => updateRow(row.tempId, { subcategoryId: e.target.value })}
                            className="px-1.5 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 max-w-[120px]"
                          >
                            {cat.subcategories.map((sub) => (
                              <option key={sub} value={sub}>
                                {sub}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-500">
                        {row.upiReference || '—'}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {row.error ? (
                          <span className="text-rose-600 font-semibold">{row.error}</span>
                        ) : row.duplicate.level === 'EXACT' ? (
                          <button
                            type="button"
                            onClick={() => setReviewDuplicateRow(row)}
                            className="text-rose-600 dark:text-rose-400 font-semibold hover:underline cursor-pointer"
                          >
                            Duplicate (View)
                          </button>
                        ) : row.duplicate.level === 'POSSIBLE' ? (
                          <button
                            type="button"
                            onClick={() => setReviewDuplicateRow(row)}
                            className="text-amber-700 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
                          >
                            Review Match
                          </button>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            New
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Import History */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">Import History</h4>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {importHistory.length} import{importHistory.length === 1 ? '' : 's'}
          </span>
        </div>

        {importHistory.length === 0 ? (
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
            No statement imports yet. Upload a GPay PDF, Bank PDF, CSV, or XLSX file above.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Filename</th>
                  <th className="py-2.5 px-4">Source</th>
                  <th className="py-2.5 px-4">Imported At</th>
                  <th className="py-2.5 px-4 text-right">Records</th>
                  <th className="py-2.5 px-4 text-right">Duplicates Skipped</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {importHistory.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {item.filename}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400">
                      {item.source.replace('_', ' ')}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">
                      {new Date(item.importedAtIso).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-800 dark:text-slate-200">
                      {item.importedCount} / {item.totalRows}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-amber-600 dark:text-amber-400">
                      {item.duplicateCount}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-emerald-600 dark:text-emerald-400">
                      {item.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Duplicate Comparison Modal */}
      {reviewDuplicateRow && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Info className="w-4 h-4 text-amber-600" />
                <span>Duplicate Match Review</span>
              </div>
              <button
                type="button"
                onClick={() => setReviewDuplicateRow(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {reviewDuplicateRow.duplicate.reason}
            </p>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="font-semibold text-slate-500">Uploaded Row</div>
                <div className="font-bold text-slate-900 dark:text-white">{reviewDuplicateRow.merchant}</div>
                <div className="font-mono">{reviewDuplicateRow.date}</div>
                <div className="font-mono font-bold">{formatINR(reviewDuplicateRow.amountPaise, { showDecimals: true })}</div>
                <div className="font-mono text-[11px] text-slate-500">Ref: {reviewDuplicateRow.upiReference || 'None'}</div>
              </div>
              {reviewDuplicateRow.duplicate.matchedTransaction && (
                <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/30 space-y-1">
                  <div className="font-semibold text-amber-700 dark:text-amber-300">Original Saved Record</div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {reviewDuplicateRow.duplicate.matchedTransaction.merchant}
                  </div>
                  <div className="font-mono">{reviewDuplicateRow.duplicate.matchedTransaction.date}</div>
                  <div className="font-mono font-bold">
                    {formatINR(reviewDuplicateRow.duplicate.matchedTransaction.amountPaise, { showDecimals: true })}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">
                    Ref: {reviewDuplicateRow.duplicate.matchedTransaction.upiReference || 'None'}
                  </div>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              {reviewDuplicateRow.duplicate.level === 'POSSIBLE' && (
                <button
                  type="button"
                  onClick={() => {
                    updateRow(reviewDuplicateRow.tempId, {
                      selected: !reviewDuplicateRow.selected
                    });
                    setReviewDuplicateRow(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {reviewDuplicateRow.selected ? 'Skip This Row' : 'Keep & Import Anyway'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setReviewDuplicateRow(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
