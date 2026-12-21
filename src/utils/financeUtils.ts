import {
  DateRangePreset,
  DuplicateMatchInfo,
  FinanceCategory,
  FinanceSummaryStats,
  MerchantRule,
  TransactionFilterState,
  TransactionRecord,
  TransactionType
} from '../types/finance';

// ============================================================================
// Default Categories & Subcategories
// ============================================================================
export const DEFAULT_FINANCE_CATEGORIES: FinanceCategory[] = [
  {
    id: 'FOOD',
    name: 'Food',
    subcategories: ['Restaurant', 'Grocery', 'Tea and Snacks', 'Food Delivery', 'Bakery'],
    icon: 'Utensils',
    color: '#F59E0B'
  },
  {
    id: 'TRAVEL',
    name: 'Travel',
    subcategories: ['Petrol', 'Bus', 'Train', 'Taxi', 'Auto', 'Flight'],
    icon: 'Car',
    color: '#0EA5E9'
  },
  {
    id: 'HOME',
    name: 'Home',
    subcategories: ['Rent', 'Electricity', 'Water', 'Groceries', 'Maintenance'],
    icon: 'Home',
    color: '#10B981'
  },
  {
    id: 'SHOPPING',
    name: 'Shopping',
    subcategories: ['Clothing', 'Electronics', 'Online Shopping', 'Household Items'],
    icon: 'ShoppingBag',
    color: '#8B5CF6'
  },
  {
    id: 'PERSONAL',
    name: 'Personal',
    subcategories: ['Salon', 'Personal Care', 'Entertainment', 'Other Personal Expenses'],
    icon: 'User',
    color: '#EC4899'
  },
  {
    id: 'MEDICAL',
    name: 'Medical',
    subcategories: ['Hospital', 'Pharmacy', 'Healthcare'],
    icon: 'Stethoscope',
    color: '#EF4444'
  },
  {
    id: 'EDUCATION',
    name: 'Education',
    subcategories: ['Books', 'Courses', 'Education Fees'],
    icon: 'GraduationCap',
    color: '#6366F1'
  },
  {
    id: 'FINANCIAL',
    name: 'Financial',
    subcategories: ['EMI', 'Loan', 'Insurance', 'Bank Charges'],
    icon: 'Landmark',
    color: '#14B8A6'
  },
  {
    id: 'UTILITIES',
    name: 'Utilities',
    subcategories: ['Mobile Recharge', 'Internet', 'Broadband'],
    icon: 'Wifi',
    color: '#3B82F6'
  },
  {
    id: 'OTHERS',
    name: 'Others',
    subcategories: ['Miscellaneous', 'Uncategorized'],
    icon: 'Tag',
    color: '#64748B'
  }
];

export const UNCATEGORIZED_CATEGORY_ID = 'OTHERS';
export const UNCATEGORIZED_SUBCATEGORY = 'Uncategorized';

export function mergeFinanceCategories(custom: FinanceCategory[] = []): FinanceCategory[] {
  const customMap = new Map<string, FinanceCategory>();
  for (const c of custom) {
    if (c && c.id && c.name) {
      customMap.set(c.id, { ...c, isCustom: true });
    }
  }

  const merged: FinanceCategory[] = DEFAULT_FINANCE_CATEGORIES.map((def) => {
    const override = customMap.get(def.id);
    if (!override) return def;
    customMap.delete(def.id);
    const subSet = new Set([...def.subcategories, ...(override.subcategories || [])]);
    return {
      ...def,
      name: override.name || def.name,
      subcategories: Array.from(subSet),
      color: override.color || def.color
    };
  });

  for (const extra of customMap.values()) {
    merged.push(extra);
  }
  return merged;
}

export function getCategoryById(
  categoryId: string,
  allCategories: FinanceCategory[]
): FinanceCategory {
  return (
    allCategories.find((c) => c.id === categoryId) ||
    DEFAULT_FINANCE_CATEGORIES.find((c) => c.id === categoryId) ||
    DEFAULT_FINANCE_CATEGORIES[DEFAULT_FINANCE_CATEGORIES.length - 1]
  );
}

export function isUncategorizedTx(tx: Pick<TransactionRecord, 'categoryId' | 'subcategoryId'>): boolean {
  return (
    !tx.categoryId ||
    tx.categoryId === 'UNCATEGORIZED' ||
    (tx.categoryId === 'OTHERS' &&
      (!tx.subcategoryId || tx.subcategoryId.toLowerCase() === 'uncategorized'))
  );
}

// ============================================================================
// Integer-Paise Monetary Math & Indian Numbering Format
// ============================================================================
export function rupeesToPaise(input: string | number): number {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return 0;
    return Math.round(Math.abs(input) * 100);
  }
  const cleaned = String(input)
    .replace(/[₹,\s]/g, '')
    .replace(/^(INR|Rs\.?)/i, '')
    .replace(/(Cr\.?|Dr\.?)$/i, '')
    .trim();
  const parsed = Number.parseFloat(cleaned);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(Math.abs(parsed) * 100);
}

export function paiseToRupees(paise: number): number {
  return (Number.isFinite(paise) ? paise : 0) / 100;
}

export function formatINR(paise: number, options?: { showDecimals?: boolean; signed?: boolean }): string {
  const safePaise = Number.isFinite(paise) ? Math.round(paise) : 0;
  const isNeg = safePaise < 0;
  const absRupees = Math.abs(safePaise) / 100;
  const hasDecimals = options?.showDecimals ?? safePaise % 100 !== 0;

  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 2
  }).format(absRupees);

  if (isNeg) return `-${formatted}`;
  if (options?.signed && safePaise > 0) return `+${formatted}`;
  return formatted;
}

export function formatINRCompact(paise: number): string {
  const abs = Math.abs(paise) / 100;
  const sign = paise < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)}L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}k`;
  return formatINR(paise, { showDecimals: false });
}

export function formatTransactionId(prefix = 'TXN'): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}_${Date.now()}_${rand}`;
}

export function normalizeMerchantKey(merchant: string): string {
  return (merchant || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeUpiRef(ref?: string): string {
  return (ref || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().trim();
}

// ============================================================================
// Automatic Merchant-Based Categorization Engine
// ============================================================================
interface KeywordRule {
  keywords: string[];
  categoryId: string;
  subcategoryId: string;
}

const BUILTIN_MERCHANT_RULES: KeywordRule[] = [
  // Travel — Petrol
  {
    keywords: ['indian oil', 'indianoil', 'iocl', 'bharat petroleum', 'bpcl', 'hindustan petroleum', 'hpcl', 'hp petrol', 'shell', 'nayara', 'essar', 'petrol', 'fuel', 'diesel', 'bunk'],
    categoryId: 'TRAVEL',
    subcategoryId: 'Petrol'
  },
  // Travel — Others
  { keywords: ['irctc', 'indian railway', 'railways', 'train', 'metro', 'cmrl', 'bmrcl', 'dmrc'], categoryId: 'TRAVEL', subcategoryId: 'Train' },
  { keywords: ['redbus', 'abhibus', 'ksrtc', 'tnstc', 'setc', 'bmtc', 'bus pass', 'bus ticket'], categoryId: 'TRAVEL', subcategoryId: 'Bus' },
  { keywords: ['indigo', 'air india', 'vistara', 'spicejet', 'akasa', 'makemytrip', 'goibibo', 'cleartrip', 'flight', 'airline'], categoryId: 'TRAVEL', subcategoryId: 'Flight' },
  { keywords: ['uber', 'ola', 'rapido', 'cab', 'taxi'], categoryId: 'TRAVEL', subcategoryId: 'Taxi' },
  { keywords: ['auto', 'namma yatri', 'jugnoo'], categoryId: 'TRAVEL', subcategoryId: 'Auto' },

  // Food
  { keywords: ['swiggy', 'zomato', 'eatsure', 'dominos', 'pizza hut', 'kfc', 'mcdonald', 'burger king', 'subway'], categoryId: 'FOOD', subcategoryId: 'Food Delivery' },
  { keywords: ['bakery', 'cake', 'iyengar', 'pastry', 'sweets', 'haldiram', 'adyar ananda', 'a2b', 'saravana bhavan'], categoryId: 'FOOD', subcategoryId: 'Bakery' },
  { keywords: ['tea', 'coffee', 'chai', 'cafe', 'starbucks', 'ccd', 'snacks', 'juice', 'coolbar'], categoryId: 'FOOD', subcategoryId: 'Tea and Snacks' },
  { keywords: ['blinkit', 'zepto', 'instamart', 'bigbasket', 'dmart', 'd mart', 'reliance smart', 'more supermarket', 'supermarket', 'grocery', 'groceries', 'kirana', 'fruits', 'vegetables', 'milk', 'aavin', 'dairy'], categoryId: 'FOOD', subcategoryId: 'Grocery' },
  { keywords: ['restaurant', 'hotel', 'biryani', 'dining', 'mess', 'canteen', 'food court', 'bistro', 'dhaba', 'kitchen'], categoryId: 'FOOD', subcategoryId: 'Restaurant' },

  // Home
  { keywords: ['electricity', 'tangedco', 'tneb', 'bescom', 'msedcl', 'tata power', 'adani electricity', 'cesc', 'eb bill', 'power bill', 'electricity board'], categoryId: 'HOME', subcategoryId: 'Electricity' },
  { keywords: ['house rent', 'flat rent', 'rent payment', 'landlord', 'nobroker rent', 'pg rent'], categoryId: 'HOME', subcategoryId: 'Rent' },
  { keywords: ['water board', 'water bill', 'bwssb', 'cmwssb', 'water can', 'bisleri'], categoryId: 'HOME', subcategoryId: 'Water' },
  { keywords: ['maintenance', 'society', 'apartment', 'plumber', 'electrician', 'carpenter', 'urban company', 'gas', 'indane', 'hp gas', 'bharat gas'], categoryId: 'HOME', subcategoryId: 'Maintenance' },

  // Utilities
  { keywords: ['airtel', 'jio', 'vi ', 'vodafone', 'idea', 'bsnl', 'recharge', 'prepaid', 'postpaid', 'mobile bill'], categoryId: 'UTILITIES', subcategoryId: 'Mobile Recharge' },
  { keywords: ['act fibernet', 'hathway', 'excitel', 'jiofiber', 'airtel xstream', 'broadband', 'fiber'], categoryId: 'UTILITIES', subcategoryId: 'Broadband' },
  { keywords: ['internet', 'wifi', 'isp'], categoryId: 'UTILITIES', subcategoryId: 'Internet' },

  // Shopping
  { keywords: ['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'snapdeal', 'tata cliq'], categoryId: 'SHOPPING', subcategoryId: 'Online Shopping' },
  { keywords: ['croma', 'reliance digital', 'vijay sales', 'apple', 'samsung', 'lenovo', 'hp store', 'electronics', 'mobile shop'], categoryId: 'SHOPPING', subcategoryId: 'Electronics' },
  { keywords: ['zudio', 'max fashion', 'pantaloons', 'westside', 'trends', 'allen solly', 'peter england', 'textiles', 'silks', 'pothys', 'saravana stores', 'garments', 'clothing'], categoryId: 'SHOPPING', subcategoryId: 'Clothing' },
  { keywords: ['ikea', 'home centre', 'furniture', 'utensils', 'household', 'hardware'], categoryId: 'SHOPPING', subcategoryId: 'Household Items' },

  // Medical
  { keywords: ['apollo', 'medplus', '1mg', 'netmeds', 'pharmeasy', 'pharmacy', 'medicals', 'medical shop', 'chemist', 'tablet', 'medicine'], categoryId: 'MEDICAL', subcategoryId: 'Pharmacy' },
  { keywords: ['hospital', 'clinic', 'dental', 'diagnostic', 'scan', 'lab test', 'thyrocare', 'lal path', 'nursing home', 'doctor'], categoryId: 'MEDICAL', subcategoryId: 'Hospital' },
  { keywords: ['health', 'physio', 'ayurveda', 'optical', 'lenskart'], categoryId: 'MEDICAL', subcategoryId: 'Healthcare' },

  // Education
  { keywords: ['udemy', 'coursera', 'nptel', 'edx', 'unacademy', 'byju', 'course', 'workshop', 'fdp'], categoryId: 'EDUCATION', subcategoryId: 'Courses' },
  { keywords: ['college fee', 'tuition', 'exam fee', 'school fee', 'university', 'semester fee', 'education'], categoryId: 'EDUCATION', subcategoryId: 'Education Fees' },
  { keywords: ['book', 'stationary', 'stationery', 'xerox', 'printout', 'notebook'], categoryId: 'EDUCATION', subcategoryId: 'Books' },

  // Financial
  { keywords: ['emi', 'bajaj finserv', 'home credit', 'installment'], categoryId: 'FINANCIAL', subcategoryId: 'EMI' },
  { keywords: ['loan', 'repayment', 'mortgage'], categoryId: 'FINANCIAL', subcategoryId: 'Loan' },
  { keywords: ['lic', 'insurance', 'star health', 'hdfc ergo', 'icici lombard', 'policybazaar', 'premium'], categoryId: 'FINANCIAL', subcategoryId: 'Insurance' },
  { keywords: ['bank charge', 'sms charge', 'service charge', 'annual fee', 'penalty', 'gst charge', 'neft charge', 'imps charge'], categoryId: 'FINANCIAL', subcategoryId: 'Bank Charges' },

  // Personal
  { keywords: ['salon', 'barber', 'haircut', 'spa', 'parlour', 'parlor', 'naturals', 'green trends', 'toni guy'], categoryId: 'PERSONAL', subcategoryId: 'Salon' },
  { keywords: ['bookmyshow', 'pvr', 'inox', 'cinema', 'movie', 'netflix', 'prime video', 'hotstar', 'spotify', 'youtube premium', 'entertainment', 'gym', 'cult fit'], categoryId: 'PERSONAL', subcategoryId: 'Entertainment' },
  { keywords: ['cosmetic', 'perfume', 'personal care', 'grooming'], categoryId: 'PERSONAL', subcategoryId: 'Personal Care' }
];

export interface CategorizationResult {
  categoryId: string;
  subcategoryId: string;
  matchedBy: 'USER_RULE' | 'AUTO_ENGINE' | 'DEFAULT';
  ruleId?: string;
}

/**
 * Classifies a transaction using saved user merchant rules FIRST (never overwritten),
 * then deterministic Indian/GPay merchant keywords, then OTHERS / Uncategorized.
 */
export function categorizeMerchant(
  merchant: string,
  description: string,
  userRules: MerchantRule[] = [],
  txType?: TransactionType
): CategorizationResult {
  const merchantKey = normalizeMerchantKey(merchant);
  const fullKey = normalizeMerchantKey(`${merchant} ${description}`);

  // 1. User-created merchant rules always take highest priority
  const sortedRules = [...userRules].sort(
    (a, b) => (b.merchantPattern?.length || 0) - (a.merchantPattern?.length || 0)
  );
  for (const rule of sortedRules) {
    const pattern = normalizeMerchantKey(rule.merchantPattern);
    if (!pattern) continue;
    if (rule.transactionType && txType && rule.transactionType !== txType) continue;

    if (rule.matchType === 'EXACT' && merchantKey === pattern) {
      return {
        categoryId: rule.categoryId,
        subcategoryId: rule.subcategoryId,
        matchedBy: 'USER_RULE',
        ruleId: rule.id
      };
    }
    if (rule.matchType === 'CONTAINS' && (merchantKey.includes(pattern) || fullKey.includes(pattern))) {
      return {
        categoryId: rule.categoryId,
        subcategoryId: rule.subcategoryId,
        matchedBy: 'USER_RULE',
        ruleId: rule.id
      };
    }
  }

  // 2. Built-in merchant keyword engine
  for (const rule of BUILTIN_MERCHANT_RULES) {
    for (const kw of rule.keywords) {
      if (merchantKey.includes(kw) || fullKey.includes(kw)) {
        return {
          categoryId: rule.categoryId,
          subcategoryId: rule.subcategoryId,
          matchedBy: 'AUTO_ENGINE'
        };
      }
    }
  }

  return {
    categoryId: UNCATEGORIZED_CATEGORY_ID,
    subcategoryId: UNCATEGORIZED_SUBCATEGORY,
    matchedBy: 'DEFAULT'
  };
}

export function detectRefund(merchant: string, description: string, txType: TransactionType): boolean {
  if (txType !== 'CREDIT') return false;
  const hay = `${merchant} ${description}`.toLowerCase();
  return /\b(refund|reversal|reversed|cashback|chargeback|rev-|returned)\b/.test(hay);
}

export function detectSelfTransfer(
  merchant: string,
  description: string,
  selfKeywords: string[] = []
): boolean {
  const hay = `${merchant} ${description}`.toLowerCase();
  if (/\b(self transfer|transfer to self|own account|self trf|to self)\b/.test(hay)) {
    return true;
  }
  for (const kw of selfKeywords) {
    const clean = kw.trim().toLowerCase();
    if (clean.length >= 3 && hay.includes(clean)) return true;
  }
  return false;
}

// ============================================================================
// Duplicate Detection Engine (Multi-signal, never assumes same date+amount = dup)
// ============================================================================
export function detectDuplicateTransaction(
  candidate: {
    date: string;
    amountPaise: number;
    transactionType: TransactionType;
    upiReference?: string;
    accountId?: string;
    merchant?: string;
  },
  existing: TransactionRecord[],
  ignoreTransactionId?: string
): DuplicateMatchInfo {
  const candRef = normalizeUpiRef(candidate.upiReference);
  const candAcct = (candidate.accountId || '').trim().toLowerCase();
  const candMerchant = normalizeMerchantKey(candidate.merchant || '');

  // Pass 1: Strong exact duplicate match by UPI Reference ID
  if (candRef.length >= 6) {
    const matchByRef = existing.find(
      (tx) =>
        tx.transactionId !== ignoreTransactionId &&
        normalizeUpiRef(tx.upiReference) === candRef
    );
    if (matchByRef) {
      return {
        level: 'EXACT',
        reason: `Matching UPI Reference ID (${candRef})`,
        matchedTransaction: matchByRef
      };
    }
  }

  // Pass 2: Strong exact duplicate match by Account + Date + Amount + Type
  if (candAcct.length >= 2) {
    const matchByComposite = existing.find(
      (tx) =>
        tx.transactionId !== ignoreTransactionId &&
        (tx.accountId || '').trim().toLowerCase() === candAcct &&
        tx.date === candidate.date &&
        tx.amountPaise === candidate.amountPaise &&
        tx.transactionType === candidate.transactionType
    );
    if (matchByComposite) {
      return {
        level: 'EXACT',
        reason: 'Matching account, date, amount, and type',
        matchedTransaction: matchByComposite
      };
    }
  }

  // Pass 3: Uncertain match (same date + amount + type, NO matching reference/account)
  // Flagged for manual review — NOT auto-assumed to be duplicate.
  const possible = existing.find(
    (tx) =>
      tx.transactionId !== ignoreTransactionId &&
      tx.date === candidate.date &&
      tx.amountPaise === candidate.amountPaise &&
      tx.transactionType === candidate.transactionType
  );
  if (possible) {
    const sameMerchant =
      candMerchant && normalizeMerchantKey(possible.merchant) === candMerchant;
    return {
      level: 'POSSIBLE',
      reason: sameMerchant
        ? 'Same date, amount, type, and merchant — review before importing'
        : 'Same date, amount, and type (different or missing UPI Ref) — manual review',
      matchedTransaction: possible
    };
  }

  return { level: 'NONE', reason: '' };
}

// ============================================================================
// Date Range Resolution & Filtering
// ============================================================================
export function toLocalDateStr(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function resolveDateRange(
  preset: DateRangePreset,
  customFrom: string,
  customTo: string,
  now = new Date()
): { from: string; to: string; label: string } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (preset) {
    case 'TODAY': {
      const s = toLocalDateStr(today);
      return { from: s, to: s, label: 'Today' };
    }
    case 'YESTERDAY': {
      const y = new Date(today);
      y.setDate(y.getDate() - 1);
      const s = toLocalDateStr(y);
      return { from: s, to: s, label: 'Yesterday' };
    }
    case 'THIS_WEEK': {
      const dayOfWeek = today.getDay(); // 0 = Sun
      const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      const start = new Date(today);
      start.setDate(start.getDate() - diffToMonday);
      return { from: toLocalDateStr(start), to: toLocalDateStr(today), label: 'This Week' };
    }
    case 'THIS_MONTH': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      return { from: toLocalDateStr(start), to: toLocalDateStr(end), label: 'This Month' };
    }
    case 'PREVIOUS_MONTH': {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return { from: toLocalDateStr(start), to: toLocalDateStr(end), label: 'Previous Month' };
    }
    case 'THIS_YEAR': {
      const start = new Date(today.getFullYear(), 0, 1);
      const end = new Date(today.getFullYear(), 11, 31);
      return { from: toLocalDateStr(start), to: toLocalDateStr(end), label: 'This Year' };
    }
    case 'CUSTOM': {
      return {
        from: customFrom || '',
        to: customTo || '',
        label: customFrom || customTo ? `${customFrom || 'Start'} to ${customTo || 'Today'}` : 'Custom Range'
      };
    }
    case 'ALL':
    default:
      return { from: '', to: '', label: 'All Time' };
  }
}

export function filterTransactionsByDateRange(
  transactions: TransactionRecord[],
  from: string,
  to: string
): TransactionRecord[] {
  return transactions.filter((tx) => {
    if (from && tx.date < from) return false;
    if (to && tx.date > to) return false;
    return true;
  });
}

export function filterTransactions(
  transactions: TransactionRecord[],
  filters: TransactionFilterState
): TransactionRecord[] {
  const { from, to } = resolveDateRange(filters.datePreset, filters.customFrom, filters.customTo);
  const q = filters.search.trim().toLowerCase();

  return transactions.filter((tx) => {
    if (from && tx.date < from) return false;
    if (to && tx.date > to) return false;
    if (!filters.includeExcluded && tx.isExcluded) return false;
    if (filters.categoryId === 'UNCATEGORIZED') {
      if (!isUncategorizedTx(tx)) return false;
    } else if (filters.categoryId !== 'ALL' && tx.categoryId !== filters.categoryId) {
      return false;
    }
    if (filters.transactionType !== 'ALL' && tx.transactionType !== filters.transactionType) {
      return false;
    }
    if (filters.status !== 'ALL' && tx.status !== filters.status) return false;
    if (filters.paymentMode !== 'ALL' && tx.paymentMode !== filters.paymentMode) return false;
    if (q) {
      const hay = [
        tx.merchant,
        tx.description,
        tx.upiReference,
        tx.notes,
        tx.categoryId,
        tx.subcategoryId,
        tx.accountId,
        tx.date,
        String(paiseToRupees(tx.amountPaise))
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// ============================================================================
// Accurate Data Summary & Reports (Excludes Failed, Excluded & Self-Transfers)
// ============================================================================
export function computeFinanceSummary(transactions: TransactionRecord[]): FinanceSummaryStats {
  let completedCount = 0;
  let pendingCount = 0;
  let failedCount = 0;
  let excludedCount = 0;
  let selfTransferCount = 0;
  let refundCount = 0;
  let totalSentPaise = 0;
  let totalReceivedPaise = 0;
  let totalRefundPaise = 0;
  let totalUpiExpensePaise = 0;
  let pendingAmountPaise = 0;
  let uncategorizedCount = 0;

  for (const tx of transactions) {
    if (tx.isExcluded) {
      excludedCount++;
      continue;
    }
    if (isUncategorizedTx(tx)) {
      uncategorizedCount++;
    }
    if (tx.status === 'FAILED') {
      failedCount++;
      continue;
    }
    if (tx.status === 'PENDING') {
      pendingCount++;
      pendingAmountPaise += tx.amountPaise;
      continue;
    }

    completedCount++;
    if (tx.isSelfTransfer) {
      selfTransferCount++;
      continue;
    }

    if (tx.transactionType === 'DEBIT') {
      totalSentPaise += tx.amountPaise;
      if (tx.paymentMode === 'UPI') {
        totalUpiExpensePaise += tx.amountPaise;
      }
    } else {
      if (tx.isRefund) {
        refundCount++;
        totalRefundPaise += tx.amountPaise;
      }
      totalReceivedPaise += tx.amountPaise;
    }
  }

  return {
    totalTransactions: transactions.length,
    completedCount,
    pendingCount,
    failedCount,
    excludedCount,
    selfTransferCount,
    refundCount,
    totalSentPaise,
    totalReceivedPaise,
    totalRefundPaise,
    netAmountPaise: totalReceivedPaise - totalSentPaise,
    totalUpiExpensePaise,
    pendingAmountPaise,
    uncategorizedCount
  };
}

export function getReportEligibleTransactions(transactions: TransactionRecord[]): TransactionRecord[] {
  return transactions.filter(
    (tx) => !tx.isExcluded && !tx.isSelfTransfer && tx.status === 'COMPLETED'
  );
}

export interface CategoryBreakdownRow {
  categoryId: string;
  categoryName: string;
  color: string;
  debitPaise: number;
  creditPaise: number;
  count: number;
  sharePct: number;
}

export function computeCategoryReport(
  transactions: TransactionRecord[],
  categories: FinanceCategory[]
): CategoryBreakdownRow[] {
  const eligible = getReportEligibleTransactions(transactions);
  const map = new Map<string, { debitPaise: number; creditPaise: number; count: number }>();

  let totalDebit = 0;
  for (const tx of eligible) {
    const key = tx.categoryId || UNCATEGORIZED_CATEGORY_ID;
    const prev = map.get(key) || { debitPaise: 0, creditPaise: 0, count: 0 };
    if (tx.transactionType === 'DEBIT') {
      prev.debitPaise += tx.amountPaise;
      totalDebit += tx.amountPaise;
    } else {
      prev.creditPaise += tx.amountPaise;
    }
    prev.count += 1;
    map.set(key, prev);
  }

  const rows: CategoryBreakdownRow[] = [];
  for (const [categoryId, stats] of map.entries()) {
    const cat = getCategoryById(categoryId, categories);
    rows.push({
      categoryId,
      categoryName: cat.name,
      color: cat.color || '#64748B',
      debitPaise: stats.debitPaise,
      creditPaise: stats.creditPaise,
      count: stats.count,
      sharePct: totalDebit > 0 ? Math.round((stats.debitPaise / totalDebit) * 1000) / 10 : 0
    });
  }

  return rows.sort((a, b) => b.debitPaise - a.debitPaise || b.creditPaise - a.creditPaise);
}

export interface MerchantReportRow {
  merchant: string;
  debitPaise: number;
  creditPaise: number;
  count: number;
  categoryId: string;
  lastDate: string;
}

export function computeMerchantReport(
  transactions: TransactionRecord[]
): MerchantReportRow[] {
  const eligible = getReportEligibleTransactions(transactions);
  const map = new Map<string, MerchantReportRow>();

  for (const tx of eligible) {
    const key = normalizeMerchantKey(tx.merchant) || 'unknown';
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        merchant: tx.merchant,
        debitPaise: tx.transactionType === 'DEBIT' ? tx.amountPaise : 0,
        creditPaise: tx.transactionType === 'CREDIT' ? tx.amountPaise : 0,
        count: 1,
        categoryId: tx.categoryId,
        lastDate: tx.date
      });
    } else {
      if (tx.transactionType === 'DEBIT') existing.debitPaise += tx.amountPaise;
      else existing.creditPaise += tx.amountPaise;
      existing.count += 1;
      if (tx.date > existing.lastDate) existing.lastDate = tx.date;
    }
  }

  return Array.from(map.values()).sort((a, b) => b.debitPaise - a.debitPaise);
}

export interface PeriodReportRow {
  period: string;
  label: string;
  debitPaise: number;
  creditPaise: number;
  netPaise: number;
  count: number;
}

export function computePeriodReport(
  transactions: TransactionRecord[],
  granularity: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'
): PeriodReportRow[] {
  const eligible = getReportEligibleTransactions(transactions);
  const map = new Map<string, PeriodReportRow>();

  for (const tx of eligible) {
    let periodKey = tx.date;
    let label = tx.date;

    if (granularity === 'YEARLY') {
      periodKey = tx.date.slice(0, 4);
      label = periodKey;
    } else if (granularity === 'MONTHLY') {
      periodKey = tx.date.slice(0, 7);
      const [y, m] = periodKey.split('-');
      const d = new Date(Number(y), Number(m) - 1, 1);
      label = Number.isNaN(d.getTime())
        ? periodKey
        : d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    } else if (granularity === 'WEEKLY') {
      const d = new Date(`${tx.date}T00:00:00`);
      if (!Number.isNaN(d.getTime())) {
        const day = d.getDay();
        const diff = day === 0 ? 6 : day - 1;
        const mon = new Date(d);
        mon.setDate(d.getDate() - diff);
        periodKey = toLocalDateStr(mon);
        label = `Wk ${mon.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`;
      }
    }

    const row = map.get(periodKey) || {
      period: periodKey,
      label,
      debitPaise: 0,
      creditPaise: 0,
      netPaise: 0,
      count: 0
    };
    if (tx.transactionType === 'DEBIT') row.debitPaise += tx.amountPaise;
    else row.creditPaise += tx.amountPaise;
    row.netPaise = row.creditPaise - row.debitPaise;
    row.count += 1;
    map.set(periodKey, row);
  }

  return Array.from(map.values()).sort((a, b) => a.period.localeCompare(b.period));
}

export function formatDateDisplay(dateStr: string, timeStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const formatted = d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
  return timeStr ? `${formatted} · ${timeStr}` : formatted;
}
