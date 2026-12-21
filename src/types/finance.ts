export type TransactionType = 'DEBIT' | 'CREDIT';

export type PaymentMode =
  | 'UPI'
  | 'CARD'
  | 'NET_BANKING'
  | 'CASH'
  | 'BANK_TRANSFER'
  | 'OTHER';

export type TransactionStatus = 'COMPLETED' | 'FAILED' | 'PENDING';

export type TransactionSource =
  | 'MANUAL'
  | 'GPAY_PDF'
  | 'BANK_PDF'
  | 'CSV'
  | 'XLSX'
  | 'BANK_SYNC';

export type FinanceSubTab = 'OVERVIEW' | 'REPORTS' | 'IMPORT' | 'CATEGORIES';

export type DateRangePreset =
  | 'TODAY'
  | 'YESTERDAY'
  | 'THIS_WEEK'
  | 'THIS_MONTH'
  | 'PREVIOUS_MONTH'
  | 'THIS_YEAR'
  | 'ALL'
  | 'CUSTOM';

export interface FinanceCategory {
  id: string;
  name: string;
  subcategories: string[];
  icon?: string;
  color?: string;
  isCustom?: boolean;
}

export interface MerchantRule {
  id: string;
  merchantPattern: string; // normalized lowercase substring or exact match
  matchType: 'EXACT' | 'CONTAINS';
  categoryId: string;
  subcategoryId: string;
  transactionType?: TransactionType;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface TransactionRecord {
  transactionId: string;
  date: string;           // YYYY-MM-DD
  time?: string;          // HH:mm (24h)
  description: string;
  merchant: string;
  amountPaise: number;    // Strictly positive integer (INR * 100)
  currency: 'INR';
  transactionType: TransactionType;
  paymentMode: PaymentMode;
  categoryId: string;
  subcategoryId: string;
  upiReference?: string;
  accountId?: string;
  status: TransactionStatus;
  source: TransactionSource;
  notes?: string;
  isExcluded: boolean;
  isRefund?: boolean;
  isSelfTransfer?: boolean;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export interface ImportHistoryItem {
  id: string;
  filename: string;
  source: TransactionSource;
  importedAtIso: string;
  totalRows: number;
  importedCount: number;
  duplicateCount: number;
  failedCount: number;
  status: 'COMPLETED' | 'PARTIAL' | 'FAILED';
  notes?: string;
}

export interface FinanceMetaDoc {
  customCategories: FinanceCategory[];
  merchantRules: MerchantRule[];
  importHistory: ImportHistoryItem[];
  selfAccountKeywords: string[];
  updatedAtIso?: string;
}

export type DuplicateMatchLevel = 'NONE' | 'EXACT' | 'POSSIBLE';

export interface DuplicateMatchInfo {
  level: DuplicateMatchLevel;
  reason: string;
  matchedTransaction?: TransactionRecord;
}

export interface ImportPreviewRow {
  tempId: string;
  date: string;
  time?: string;
  merchant: string;
  description: string;
  amountPaise: number;
  transactionType: TransactionType;
  paymentMode: PaymentMode;
  categoryId: string;
  subcategoryId: string;
  upiReference?: string;
  accountId?: string;
  status: TransactionStatus;
  source: TransactionSource;
  isRefund?: boolean;
  isSelfTransfer?: boolean;
  notes?: string;
  duplicate: DuplicateMatchInfo;
  selected: boolean;
  error?: string;
  categoryMatchedByRule?: boolean;
}

export interface TransactionFilterState {
  datePreset: DateRangePreset;
  customFrom: string;
  customTo: string;
  search: string;
  categoryId: string;
  transactionType: 'ALL' | TransactionType;
  status: 'ALL' | TransactionStatus;
  paymentMode: 'ALL' | PaymentMode;
  includeExcluded: boolean;
}

export interface FinanceSummaryStats {
  totalTransactions: number;
  completedCount: number;
  pendingCount: number;
  failedCount: number;
  excludedCount: number;
  selfTransferCount: number;
  refundCount: number;
  totalSentPaise: number;        // Completed, non-excluded, non-self-transfer debits
  totalReceivedPaise: number;    // Completed, non-excluded, non-self-transfer credits
  totalRefundPaise: number;      // Completed credits flagged as refunds
  netAmountPaise: number;        // Received - Sent
  totalUpiExpensePaise: number;  // Completed UPI debits (non-excluded, non-self-transfer)
  pendingAmountPaise: number;
  uncategorizedCount: number;
}

/**
 * Prepared contract for future authorized Bank / Account Aggregator synchronization.
 * No automatic scraping or simulated GPay sync is performed.
 */
export interface BankSyncConnection {
  providerId: string;
  providerName: string;
  status: 'DISCONNECTED' | 'AUTHORIZED' | 'ERROR';
  lastSyncedAtIso?: string;
}

export interface BankSyncProvider {
  id: string;
  name: string;
  fetchTransactions: (params: {
    userId: string;
    fromDate: string;
    toDate: string;
  }) => Promise<Omit<TransactionRecord, 'transactionId' | 'createdAtIso' | 'updatedAtIso'>[]>;
}
