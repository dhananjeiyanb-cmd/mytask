import React, { useState } from 'react';
import { X, Edit3, Trash2, EyeOff, Eye, ArrowDownLeft, ArrowUpRight, AlertTriangle } from 'lucide-react';
import { FinanceCategory, TransactionRecord } from '../../types/finance';
import { formatDateDisplay, formatINR, getCategoryById } from '../../utils/financeUtils';
import { CategoryIcon } from './CategoryIcon';

interface TransactionDetailDrawerProps {
  transaction: TransactionRecord | null;
  categories: FinanceCategory[];
  onClose: () => void;
  onEdit: (tx: TransactionRecord) => void;
  onDelete: (tx: TransactionRecord) => Promise<void>;
  onToggleExcluded: (tx: TransactionRecord) => Promise<void>;
}

export const TransactionDetailDrawer: React.FC<TransactionDetailDrawerProps> = ({
  transaction,
  categories,
  onClose,
  onEdit,
  onDelete,
  onToggleExcluded
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  if (!transaction) return null;

  const cat = getCategoryById(transaction.categoryId, categories);
  const isCredit = transaction.transactionType === 'CREDIT';

  const handleDeleteConfirm = async () => {
    setIsBusy(true);
    try {
      await onDelete(transaction);
      setConfirmDelete(false);
      onClose();
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[65] flex justify-end bg-slate-900/50 backdrop-blur-xs">
      <div className="flex-1" onClick={onClose} />
      <aside className="relative w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Transaction Details
            </h2>
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {transaction.transactionId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
            aria-label="Close drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 custom-scrollbar">
          {/* Amount Hero */}
          <div className="pb-5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              {isCredit ? (
                <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
              ) : (
                <ArrowUpRight className="w-4 h-4 text-rose-600" />
              )}
              <span>{isCredit ? 'Credit · Money Received' : 'Debit · Money Sent'}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  transaction.status === 'COMPLETED'
                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                    : transaction.status === 'FAILED'
                      ? 'text-rose-600 dark:text-rose-400 font-semibold'
                      : 'text-amber-600 dark:text-amber-400 font-semibold'
                }
              >
                {transaction.status}
              </span>
            </div>
            <div
              className={`mt-2 text-3xl font-bold font-mono tabular-nums tracking-tight ${
                transaction.status === 'FAILED'
                  ? 'line-through text-slate-400'
                  : isCredit
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-900 dark:text-white'
              }`}
            >
              {isCredit ? '+' : '-'}
              {formatINR(transaction.amountPaise, { showDecimals: true })}
            </div>
            <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {transaction.merchant}
            </p>
            {transaction.description && transaction.description !== transaction.merchant && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {transaction.description}
              </p>
            )}
          </div>

          {/* Flags Notice */}
          {(transaction.isExcluded || transaction.isRefund || transaction.isSelfTransfer) && (
            <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl p-3 space-y-1">
              {transaction.isExcluded && <p>• Excluded from dashboard totals and reports.</p>}
              {transaction.isSelfTransfer && <p>• Marked as Self Transfer (excluded from income/expense).</p>}
              {transaction.isRefund && <p>• Identified as a Refund.</p>}
            </div>
          )}

          {/* Structured Metadata */}
          <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            <DetailRow label="Transaction ID" value={transaction.transactionId} mono />
            <DetailRow
              label="Date & Time"
              value={formatDateDisplay(transaction.date, transaction.time)}
              mono
            />
            <DetailRow label="Merchant / Person" value={transaction.merchant} />
            <DetailRow
              label="Category"
              value={
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                  <CategoryIcon iconName={cat.icon} className="w-3.5 h-3.5 text-slate-500" />
                  {cat.name} / {transaction.subcategoryId || 'Uncategorized'}
                </span>
              }
            />
            <DetailRow label="Payment Method" value={transaction.paymentMode.replace('_', ' ')} />
            <DetailRow
              label="UPI Reference"
              value={transaction.upiReference || 'Not provided'}
              mono={Boolean(transaction.upiReference)}
            />
            <DetailRow label="Account Identifier" value={transaction.accountId || 'Not specified'} />
            <DetailRow label="Source" value={transaction.source.replace('_', ' ')} />
            <DetailRow label="Currency" value={transaction.currency} />
            <DetailRow
              label="Personal Notes"
              value={transaction.notes || 'No remarks added'}
            />
            <DetailRow
              label="Created Date"
              value={
                transaction.createdAtIso
                  ? new Date(transaction.createdAtIso).toLocaleString('en-IN')
                  : '—'
              }
              mono
            />
            <DetailRow
              label="Last Updated"
              value={
                transaction.updatedAtIso
                  ? new Date(transaction.updatedAtIso).toLocaleString('en-IN')
                  : '—'
              }
              mono
            />
          </dl>

          {/* Delete Confirmation Box */}
          {confirmDelete && (
            <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 space-y-3 text-xs">
              <div className="flex items-start gap-2 text-rose-800 dark:text-rose-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <p>
                  Permanently delete this transaction ({formatINR(transaction.amountPaise)})? This cannot be undone.
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleDeleteConfirm()}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-60"
                >
                  {isBusy ? 'Deleting...' : 'Delete Permanently'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void onToggleExcluded(transaction)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {transaction.isExcluded ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{transaction.isExcluded ? 'Include' : 'Exclude'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
            <button
              type="button"
              onClick={() => onEdit(transaction)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};

const DetailRow: React.FC<{ label: string; value: React.ReactNode; mono?: boolean }> = ({
  label,
  value,
  mono
}) => (
  <div className="py-2.5 flex items-start justify-between gap-4">
    <dt className="text-slate-500 dark:text-slate-400 shrink-0">{label}</dt>
    <dd
      className={`text-right text-slate-900 dark:text-slate-100 break-all ${
        mono ? 'font-mono tabular-nums text-[11.5px]' : ''
      }`}
    >
      {value}
    </dd>
  </div>
);
