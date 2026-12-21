import React, { useEffect, useMemo, useState } from 'react';
import { X, AlertTriangle, CheckCircle2, Sparkles, ShieldAlert } from 'lucide-react';
import {
  FinanceCategory,
  MerchantRule,
  PaymentMode,
  TransactionRecord,
  TransactionStatus,
  TransactionType
} from '../../types/finance';
import {
  categorizeMerchant,
  detectDuplicateTransaction,
  detectRefund,
  detectSelfTransfer,
  formatINR,
  formatTransactionId,
  paiseToRupees,
  rupeesToPaise,
  toLocalDateStr
} from '../../utils/financeUtils';

interface TransactionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingTransaction: TransactionRecord | null;
  allTransactions: TransactionRecord[];
  categories: FinanceCategory[];
  merchantRules: MerchantRule[];
  selfAccountKeywords: string[];
  onSave: (
    tx: TransactionRecord,
    options: { isEdit: boolean; saveMerchantRule?: boolean }
  ) => Promise<void>;
}

const PAYMENT_MODES: Array<{ value: PaymentMode; label: string }> = [
  { value: 'UPI', label: 'UPI (GPay / PhonePe / Paytm)' },
  { value: 'CARD', label: 'Card' },
  { value: 'NET_BANKING', label: 'Net Banking' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer (NEFT / IMPS)' },
  { value: 'CASH', label: 'Cash' },
  { value: 'OTHER', label: 'Other' }
];

export const TransactionFormModal: React.FC<TransactionFormModalProps> = ({
  isOpen,
  onClose,
  editingTransaction,
  allTransactions,
  categories,
  merchantRules,
  selfAccountKeywords,
  onSave
}) => {
  const [date, setDate] = useState(toLocalDateStr(new Date()));
  const [time, setTime] = useState('');
  const [merchant, setMerchant] = useState('');
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [transactionType, setTransactionType] = useState<TransactionType>('DEBIT');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [categoryId, setCategoryId] = useState('OTHERS');
  const [subcategoryId, setSubcategoryId] = useState('Uncategorized');
  const [upiReference, setUpiReference] = useState('');
  const [accountId, setAccountId] = useState('');
  const [status, setStatus] = useState<TransactionStatus>('COMPLETED');
  const [notes, setNotes] = useState('');
  const [isRefund, setIsRefund] = useState(false);
  const [isSelfTransfer, setIsSelfTransfer] = useState(false);
  const [isExcluded, setIsExcluded] = useState(false);
  const [saveMerchantRule, setSaveMerchantRule] = useState(false);
  const [userTouchedCategory, setUserTouchedCategory] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmStep, setConfirmStep] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setConfirmStep(false);
    setIsSaving(false);

    if (editingTransaction) {
      setDate(editingTransaction.date || toLocalDateStr(new Date()));
      setTime(editingTransaction.time || '');
      setMerchant(editingTransaction.merchant || '');
      setDescription(editingTransaction.description || '');
      setAmountInput(String(paiseToRupees(editingTransaction.amountPaise)));
      setTransactionType(editingTransaction.transactionType);
      setPaymentMode(editingTransaction.paymentMode);
      setCategoryId(editingTransaction.categoryId || 'OTHERS');
      setSubcategoryId(editingTransaction.subcategoryId || 'Uncategorized');
      setUpiReference(editingTransaction.upiReference || '');
      setAccountId(editingTransaction.accountId || '');
      setStatus(editingTransaction.status);
      setNotes(editingTransaction.notes || '');
      setIsRefund(Boolean(editingTransaction.isRefund));
      setIsSelfTransfer(Boolean(editingTransaction.isSelfTransfer));
      setIsExcluded(Boolean(editingTransaction.isExcluded));
      setSaveMerchantRule(false);
      setUserTouchedCategory(true);
    } else {
      const now = new Date();
      setDate(toLocalDateStr(now));
      setTime(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
      setMerchant('');
      setDescription('');
      setAmountInput('');
      setTransactionType('DEBIT');
      setPaymentMode('UPI');
      setCategoryId('OTHERS');
      setSubcategoryId('Uncategorized');
      setUpiReference('');
      setAccountId('');
      setStatus('COMPLETED');
      setNotes('');
      setIsRefund(false);
      setIsSelfTransfer(false);
      setIsExcluded(false);
      setSaveMerchantRule(false);
      setUserTouchedCategory(false);
    }
  }, [isOpen, editingTransaction]);

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === categoryId) || categories[0],
    [categories, categoryId]
  );

  // Live duplicate check
  const amountPaise = useMemo(() => rupeesToPaise(amountInput), [amountInput]);
  const duplicateInfo = useMemo(() => {
    if (!date || amountPaise <= 0) return { level: 'NONE' as const, reason: '' };
    return detectDuplicateTransaction(
      {
        date,
        amountPaise,
        transactionType,
        upiReference: upiReference.trim() || undefined,
        accountId: accountId.trim() || undefined,
        merchant: merchant.trim()
      },
      allTransactions,
      editingTransaction?.transactionId
    );
  }, [date, amountPaise, transactionType, upiReference, accountId, merchant, allTransactions, editingTransaction]);

  // Auto-categorize when typing merchant for new transactions (unless user already picked manually)
  useEffect(() => {
    if (!isOpen || userTouchedCategory || editingTransaction) return;
    if (!merchant.trim() && !description.trim()) return;
    const match = categorizeMerchant(merchant, description, merchantRules, transactionType);
    if (match.matchedBy !== 'DEFAULT') {
      setCategoryId(match.categoryId);
      setSubcategoryId(match.subcategoryId);
    }
    setIsRefund(detectRefund(merchant, description, transactionType));
    setIsSelfTransfer(detectSelfTransfer(merchant, description, selfAccountKeywords));
  }, [merchant, description, transactionType, userTouchedCategory, editingTransaction, isOpen, merchantRules, selfAccountKeywords]);

  if (!isOpen) return null;

  const handleApplyAutoCategory = () => {
    const match = categorizeMerchant(merchant, description, merchantRules, transactionType);
    setCategoryId(match.categoryId);
    setSubcategoryId(match.subcategoryId);
    setUserTouchedCategory(false);
  };

  const handleCategoryChange = (nextCatId: string) => {
    setCategoryId(nextCatId);
    setUserTouchedCategory(true);
    const cat = categories.find((c) => c.id === nextCatId);
    if (cat && cat.subcategories.length > 0) {
      setSubcategoryId(cat.subcategories[0]);
    } else {
      setSubcategoryId('Uncategorized');
    }
    if (editingTransaction && merchant.trim()) {
      setSaveMerchantRule(true);
    }
  };

  const validateAndProceed = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!date) {
      setErrorMsg('Transaction date is required.');
      return;
    }
    if (!merchant.trim()) {
      setErrorMsg('Merchant / Person name is required.');
      return;
    }
    if (amountPaise <= 0) {
      setErrorMsg('Amount must be greater than zero.');
      return;
    }
    if (!categoryId) {
      setErrorMsg('Please select a category or choose Uncategorized.');
      return;
    }
    if (duplicateInfo.level === 'EXACT' && upiReference.trim()) {
      setErrorMsg(
        `Duplicate UPI Reference detected: ${duplicateInfo.reason}. Change the reference number or cancel.`
      );
      return;
    }

    setConfirmStep(true);
  };

  const handleConfirmSave = async () => {
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const nowIso = new Date().toISOString();
      const tx: TransactionRecord = {
        transactionId: editingTransaction?.transactionId || formatTransactionId('TXN'),
        date,
        time: time.trim() || undefined,
        merchant: merchant.trim(),
        description: description.trim() || merchant.trim(),
        amountPaise,
        currency: 'INR',
        transactionType,
        paymentMode,
        categoryId: categoryId || 'OTHERS',
        subcategoryId: subcategoryId || 'Uncategorized',
        upiReference: upiReference.trim() || undefined,
        accountId: accountId.trim() || undefined,
        status,
        source: editingTransaction?.source || 'MANUAL',
        notes: notes.trim() || undefined,
        isExcluded,
        isRefund,
        isSelfTransfer,
        createdAtIso: editingTransaction?.createdAtIso || nowIso,
        updatedAtIso: nowIso
      };
      await onSave(tx, {
        isEdit: Boolean(editingTransaction),
        saveMerchantRule: saveMerchantRule && Boolean(merchant.trim())
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save transaction.');
      setConfirmStep(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {editingTransaction ? 'Edit Transaction' : 'Add Transaction'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {editingTransaction
                ? `ID: ${editingTransaction.transactionId}`
                : 'Amounts are stored accurately in integer paise (INR).'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
          {errorMsg && (
            <div className="mb-4 flex items-start gap-2.5 p-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 text-xs text-rose-700 dark:text-rose-300">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {duplicateInfo.level !== 'NONE' && (
            <div
              className={`mb-4 flex items-start gap-2.5 p-3 rounded-xl border text-xs ${
                duplicateInfo.level === 'EXACT'
                  ? 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                  : 'border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {duplicateInfo.level === 'EXACT'
                    ? 'Duplicate transaction detected'
                    : 'Possible duplicate — please double check'}
                </p>
                <p className="mt-0.5">{duplicateInfo.reason}</p>
                {duplicateInfo.matchedTransaction && (
                  <p className="mt-1 font-mono text-[11px] opacity-90">
                    Existing: {duplicateInfo.matchedTransaction.date} ·{' '}
                    {duplicateInfo.matchedTransaction.merchant} ·{' '}
                    {formatINR(duplicateInfo.matchedTransaction.amountPaise)}
                  </p>
                )}
              </div>
            </div>
          )}

          {confirmStep ? (
            <div className="space-y-5">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Confirm transaction details before saving</span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Merchant / Person</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{merchant}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Amount</span>
                    <span
                      className={`font-mono tabular-nums font-bold ${
                        transactionType === 'CREDIT'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {transactionType === 'CREDIT' ? '+' : '-'}
                      {formatINR(amountPaise, { showDecimals: true })}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Date &amp; Time</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {date} {time && `· ${time}`}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Category</span>
                    <span className="text-slate-800 dark:text-slate-200">
                      {activeCategory?.name || categoryId} / {subcategoryId}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Type &amp; Mode</span>
                    <span className="text-slate-800 dark:text-slate-200">
                      {transactionType === 'DEBIT' ? 'Debit (Sent)' : 'Credit (Received)'} · {paymentMode}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Status</span>
                    <span className="text-slate-800 dark:text-slate-200">{status}</span>
                  </div>
                  {upiReference && (
                    <div className="col-span-2">
                      <span className="text-slate-500 dark:text-slate-400 block">UPI Reference</span>
                      <span className="font-mono text-slate-800 dark:text-slate-200">{upiReference}</span>
                    </div>
                  )}
                  {saveMerchantRule && (
                    <div className="col-span-2 text-indigo-700 dark:text-indigo-300 font-medium">
                      Will save merchant rule: &ldquo;{merchant.trim()}&rdquo; → {activeCategory?.name} / {subcategoryId}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmStep(false)}
                  disabled={isSaving}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Back to Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmSave()}
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl bg-[#6C47FF] hover:bg-[#5B38EE] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {isSaving
                    ? 'Saving...'
                    : editingTransaction
                      ? 'Confirm & Update'
                      : 'Confirm & Save'}
                </button>
              </div>
            </div>
          ) : (
            <form id="balance-tx-form" onSubmit={validateAndProceed} className="space-y-4">
              {/* Transaction Type Segmented Switch */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setTransactionType('DEBIT')}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    transactionType === 'DEBIT'
                      ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Debit (Money Sent)
                </button>
                <button
                  type="button"
                  onClick={() => setTransactionType('CREDIT')}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    transactionType === 'CREDIT'
                      ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Credit (Money Received)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Merchant / Person Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={merchant}
                    onChange={(e) => setMerchant(e.target.value)}
                    placeholder="e.g. Indian Oil, Swiggy, Amazon"
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Amount (INR) *
                  </label>
                  <input
                    type="number"
                    required
                    step="0.01"
                    min="0.01"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="e.g. 450.00"
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Transaction Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Transaction Time
                  </label>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Description
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Fuel refill, Dinner order, Electricity bill..."
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Main Category *
                    </label>
                    <button
                      type="button"
                      onClick={handleApplyAutoCategory}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6C47FF] dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      Auto-detect
                    </button>
                  </div>
                  <select
                    value={categoryId}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Subcategory
                  </label>
                  <select
                    value={subcategoryId}
                    onChange={(e) => {
                      setSubcategoryId(e.target.value);
                      setUserTouchedCategory(true);
                      if (editingTransaction && merchant.trim()) setSaveMerchantRule(true);
                    }}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {(activeCategory?.subcategories || ['Uncategorized']).map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Transaction Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TransactionStatus)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="COMPLETED">Completed</option>
                    <option value="PENDING">Pending</option>
                    <option value="FAILED">Failed</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    UPI Reference / UTR
                  </label>
                  <input
                    type="text"
                    value={upiReference}
                    onChange={(e) => setUpiReference(e.target.value)}
                    placeholder="12-digit UPI ref ID"
                    className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Account / Bank Identifier
                  </label>
                  <input
                    type="text"
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    placeholder="e.g. HDFC-4321, SBI-8901"
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Personal Notes
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional remarks..."
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Flags */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isRefund}
                    onChange={(e) => setIsRefund(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Mark as Refund</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isSelfTransfer}
                    onChange={(e) => setIsSelfTransfer(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Self Transfer (exclude from income/expense)</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isExcluded}
                    onChange={(e) => setIsExcluded(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Exclude from reports</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer text-[#6C47FF] dark:text-indigo-400 font-medium">
                  <input
                    type="checkbox"
                    checked={saveMerchantRule}
                    onChange={(e) => setSaveMerchantRule(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Remember category rule for &ldquo;{merchant.trim() || 'merchant'}&rdquo;</span>
                </label>
              </div>
            </form>
          )}
        </div>

        {/* Footer (form step only) */}
        {!confirmStep && (
          <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="balance-tx-form"
              className="px-5 py-2 rounded-xl bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold cursor-pointer"
            >
              Review &amp; Save
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
