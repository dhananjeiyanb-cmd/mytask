import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  FinanceCategory,
  FinanceMetaDoc,
  ImportHistoryItem,
  MerchantRule,
  PaymentMode,
  TransactionRecord,
  TransactionSource,
  TransactionStatus,
  TransactionType
} from '../types/finance';

const FINANCE_META_DOC_ID = 'config';
const MAX_TRANSACTIONS_QUERY = 2000;

export const LOCAL_TRANSACTIONS_KEY = 'exec_portal_finance_transactions_v1';
export const LOCAL_FINANCE_META_KEY = 'exec_portal_finance_meta_v1';

const VALID_TYPES = new Set<TransactionType>(['DEBIT', 'CREDIT']);
const VALID_MODES = new Set<PaymentMode>([
  'UPI',
  'CARD',
  'NET_BANKING',
  'CASH',
  'BANK_TRANSFER',
  'OTHER'
]);
const VALID_STATUSES = new Set<TransactionStatus>(['COMPLETED', 'FAILED', 'PENDING']);
const VALID_SOURCES = new Set<TransactionSource>([
  'MANUAL',
  'GPAY_PDF',
  'BANK_PDF',
  'CSV',
  'XLSX',
  'BANK_SYNC'
]);

const clampStr = (val: unknown, maxLen: number, fallback = ''): string => {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
};

export const sanitizeTxId = (rawId: string): string => {
  const cleaned = (rawId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `TXN_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
};

const clampNonEmpty = (val: unknown, maxLen: number, fallback: string): string => {
  const s = typeof val === 'string' ? val.trim() : '';
  const nonEmpty = s || fallback;
  return nonEmpty.length > maxLen ? nonEmpty.slice(0, maxLen) : nonEmpty;
};

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function buildTransactionPayload(
  tx: TransactionRecord,
  forUpdate: boolean
): Record<string, unknown> {
  const safeId = sanitizeTxId(tx.transactionId);
  const safeAmount = Math.max(1, Math.min(100000000000, Math.round(Number(tx.amountPaise) || 0)));
  const nowIso = new Date().toISOString();

  const payload: Record<string, unknown> = {
    date: clampNonEmpty(tx.date, 32, nowIso.slice(0, 10)),
    time: clampStr(tx.time, 16, ''),
    description: clampStr(tx.description, 1000, ''),
    merchant: clampNonEmpty(tx.merchant, 200, 'Unknown Merchant'),
    amountPaise: safeAmount,
    currency: 'INR',
    transactionType: VALID_TYPES.has(tx.transactionType) ? tx.transactionType : 'DEBIT',
    paymentMode: VALID_MODES.has(tx.paymentMode) ? tx.paymentMode : 'UPI',
    categoryId: clampNonEmpty(tx.categoryId, 80, 'OTHERS'),
    subcategoryId: clampStr(tx.subcategoryId, 100, 'Uncategorized'),
    upiReference: clampStr(tx.upiReference, 128, ''),
    accountId: clampStr(tx.accountId, 128, ''),
    status: VALID_STATUSES.has(tx.status) ? tx.status : 'COMPLETED',
    source: VALID_SOURCES.has(tx.source) ? tx.source : 'MANUAL',
    notes: clampStr(tx.notes, 2000, ''),
    isExcluded: Boolean(tx.isExcluded),
    isRefund: Boolean(tx.isRefund),
    isSelfTransfer: Boolean(tx.isSelfTransfer),
    updatedAtIso: nowIso,
    updatedAt: serverTimestamp()
  };

  if (!forUpdate) {
    payload.transactionId = safeId;
    payload.createdAtIso = tx.createdAtIso || nowIso;
    payload.createdAt = serverTimestamp();
  } else {
    // Include transactionId so isValidTransaction passes on update when checking incoming().transactionId
    payload.transactionId = safeId;
  }

  return stripUndefined(payload);
}

function mapDocToTransaction(id: string, data: Record<string, unknown>): TransactionRecord {
  return {
    transactionId: typeof data.transactionId === 'string' ? data.transactionId : id,
    date: typeof data.date === 'string' ? data.date : '',
    time: typeof data.time === 'string' && data.time ? data.time : undefined,
    description: typeof data.description === 'string' ? data.description : '',
    merchant: typeof data.merchant === 'string' ? data.merchant : 'Unknown',
    amountPaise: typeof data.amountPaise === 'number' ? Math.round(data.amountPaise) : 0,
    currency: 'INR',
    transactionType: VALID_TYPES.has(data.transactionType as TransactionType)
      ? (data.transactionType as TransactionType)
      : 'DEBIT',
    paymentMode: VALID_MODES.has(data.paymentMode as PaymentMode)
      ? (data.paymentMode as PaymentMode)
      : 'UPI',
    categoryId: typeof data.categoryId === 'string' ? data.categoryId : 'OTHERS',
    subcategoryId: typeof data.subcategoryId === 'string' ? data.subcategoryId : 'Uncategorized',
    upiReference: typeof data.upiReference === 'string' && data.upiReference ? data.upiReference : undefined,
    accountId: typeof data.accountId === 'string' && data.accountId ? data.accountId : undefined,
    status: VALID_STATUSES.has(data.status as TransactionStatus)
      ? (data.status as TransactionStatus)
      : 'COMPLETED',
    source: VALID_SOURCES.has(data.source as TransactionSource)
      ? (data.source as TransactionSource)
      : 'MANUAL',
    notes: typeof data.notes === 'string' && data.notes ? data.notes : undefined,
    isExcluded: Boolean(data.isExcluded),
    isRefund: Boolean(data.isRefund),
    isSelfTransfer: Boolean(data.isSelfTransfer),
    createdAtIso: typeof data.createdAtIso === 'string' ? data.createdAtIso : undefined,
    updatedAtIso: typeof data.updatedAtIso === 'string' ? data.updatedAtIso : undefined
  };
}

// ============================================================================
// Firestore Subscriptions & CRUD — users/{uid}/transactions/{transactionId}
// ============================================================================
export function subscribeToTransactions(
  uid: string,
  onUpdate: (txs: TransactionRecord[]) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${uid}/transactions`;
  const q = query(
    collection(db, 'users', uid, 'transactions'),
    orderBy('date', 'desc'),
    limit(MAX_TRANSACTIONS_QUERY)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: TransactionRecord[] = [];
      snapshot.forEach((docSnap) => {
        items.push(mapDocToTransaction(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (structuredErr) {
        onError?.(structuredErr as Error);
      }
    }
  );
}

export async function saveTransactionToDb(
  uid: string,
  tx: TransactionRecord,
  isUpdate = false
): Promise<TransactionRecord> {
  const safeId = sanitizeTxId(tx.transactionId);
  const path = `users/${uid}/transactions/${safeId}`;
  const docRef = doc(db, 'users', uid, 'transactions', safeId);

  try {
    if (isUpdate) {
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        await updateDoc(docRef, buildTransactionPayload({ ...tx, transactionId: safeId }, true));
      } else {
        await setDoc(docRef, buildTransactionPayload({ ...tx, transactionId: safeId }, false));
      }
    } else {
      await setDoc(docRef, buildTransactionPayload({ ...tx, transactionId: safeId }, false));
    }
    return { ...tx, transactionId: safeId };
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function batchSaveTransactionsToDb(
  uid: string,
  txs: TransactionRecord[]
): Promise<number> {
  if (!txs.length) return 0;
  const path = `users/${uid}/transactions`;
  try {
    const BATCH_SIZE = 400;
    let count = 0;
    for (let i = 0; i < txs.length; i += BATCH_SIZE) {
      const chunk = txs.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      for (const tx of chunk) {
        const safeId = sanitizeTxId(tx.transactionId);
        const docRef = doc(db, 'users', uid, 'transactions', safeId);
        batch.set(docRef, buildTransactionPayload({ ...tx, transactionId: safeId }, false));
        count++;
      }
      await batch.commit();
    }
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTransactionFromDb(uid: string, transactionId: string): Promise<void> {
  const safeId = sanitizeTxId(transactionId);
  const path = `users/${uid}/transactions/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAllTransactionsOnce(uid: string): Promise<TransactionRecord[]> {
  const path = `users/${uid}/transactions`;
  try {
    const q = query(
      collection(db, 'users', uid, 'transactions'),
      orderBy('date', 'desc'),
      limit(MAX_TRANSACTIONS_QUERY)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapDocToTransaction(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ============================================================================
// Finance Metadata (Custom Categories, Merchant Rules, Import History)
// ============================================================================
export const EMPTY_FINANCE_META: FinanceMetaDoc = {
  customCategories: [],
  merchantRules: [],
  importHistory: [],
  selfAccountKeywords: []
};

function sanitizeFinanceMeta(meta: FinanceMetaDoc, ownerId: string, forUpdate: boolean) {
  const customCategories: FinanceCategory[] = (meta.customCategories || [])
    .filter((c) => c && c.id && c.name)
    .slice(0, 100)
    .map((c) => ({
      id: clampStr(c.id, 80),
      name: clampStr(c.name, 80),
      subcategories: (c.subcategories || []).map((s) => clampStr(s, 80)).filter(Boolean).slice(0, 50),
      color: clampStr(c.color, 32, '#64748B'),
      isCustom: true
    }));

  const merchantRules: MerchantRule[] = (meta.merchantRules || [])
    .filter((r) => r && r.id && r.merchantPattern && r.categoryId)
    .slice(0, 500)
    .map((r) => ({
      id: clampStr(r.id, 128),
      merchantPattern: clampStr(r.merchantPattern, 200),
      matchType: r.matchType === 'EXACT' ? 'EXACT' : 'CONTAINS',
      categoryId: clampStr(r.categoryId, 80),
      subcategoryId: clampStr(r.subcategoryId, 100, 'Uncategorized'),
      ...(r.transactionType && VALID_TYPES.has(r.transactionType)
        ? { transactionType: r.transactionType }
        : {}),
      createdAtIso: clampStr(r.createdAtIso, 64, new Date().toISOString()),
      updatedAtIso: clampStr(r.updatedAtIso, 64, new Date().toISOString())
    }));

  const importHistory: ImportHistoryItem[] = (meta.importHistory || [])
    .filter((h) => h && h.id && h.filename)
    .slice(0, 100)
    .map((h) => ({
      id: clampStr(h.id, 128),
      filename: clampStr(h.filename, 200),
      source: VALID_SOURCES.has(h.source) ? h.source : 'CSV',
      importedAtIso: clampStr(h.importedAtIso, 64, new Date().toISOString()),
      totalRows: Math.max(0, Math.round(Number(h.totalRows) || 0)),
      importedCount: Math.max(0, Math.round(Number(h.importedCount) || 0)),
      duplicateCount: Math.max(0, Math.round(Number(h.duplicateCount) || 0)),
      failedCount: Math.max(0, Math.round(Number(h.failedCount) || 0)),
      status: h.status === 'PARTIAL' || h.status === 'FAILED' ? h.status : 'COMPLETED',
      ...(h.notes ? { notes: clampStr(h.notes, 300) } : {})
    }));

  const selfAccountKeywords = (meta.selfAccountKeywords || [])
    .map((k) => clampStr(k, 80))
    .filter(Boolean)
    .slice(0, 30);

  const payload: Record<string, unknown> = {
    customCategories,
    merchantRules,
    importHistory,
    selfAccountKeywords,
    updatedAtIso: new Date().toISOString(),
    updatedAt: serverTimestamp()
  };

  if (!forUpdate) {
    payload.ownerId = ownerId;
    payload.createdAt = serverTimestamp();
  } else {
    payload.ownerId = ownerId;
  }

  return payload;
}

export function subscribeToFinanceMeta(
  uid: string,
  onUpdate: (meta: FinanceMetaDoc) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${uid}/financeMeta/${FINANCE_META_DOC_ID}`;
  const docRef = doc(db, 'users', uid, 'financeMeta', FINANCE_META_DOC_ID);
  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(EMPTY_FINANCE_META);
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      onUpdate({
        customCategories: Array.isArray(d.customCategories) ? (d.customCategories as FinanceCategory[]) : [],
        merchantRules: Array.isArray(d.merchantRules) ? (d.merchantRules as MerchantRule[]) : [],
        importHistory: Array.isArray(d.importHistory) ? (d.importHistory as ImportHistoryItem[]) : [],
        selfAccountKeywords: Array.isArray(d.selfAccountKeywords)
          ? (d.selfAccountKeywords as string[])
          : [],
        updatedAtIso: typeof d.updatedAtIso === 'string' ? d.updatedAtIso : undefined
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (structuredErr) {
        onError?.(structuredErr as Error);
      }
    }
  );
}

export async function saveFinanceMetaToDb(
  uid: string,
  meta: FinanceMetaDoc
): Promise<void> {
  const path = `users/${uid}/financeMeta/${FINANCE_META_DOC_ID}`;
  const docRef = doc(db, 'users', uid, 'financeMeta', FINANCE_META_DOC_ID);
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, sanitizeFinanceMeta(meta, uid, true));
    } else {
      await setDoc(docRef, sanitizeFinanceMeta(meta, uid, false));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================================
// Local Mode Cache Helpers (Offline / Unauthenticated Fallback)
// ============================================================================
export function loadLocalTransactions(): TransactionRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_TRANSACTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalTransactions(txs: TransactionRecord[]): void {
  try {
    localStorage.setItem(LOCAL_TRANSACTIONS_KEY, JSON.stringify(txs.slice(0, 2000)));
  } catch {
    // ignore storage quota
  }
}

export function loadLocalFinanceMeta(): FinanceMetaDoc {
  try {
    const raw = localStorage.getItem(LOCAL_FINANCE_META_KEY);
    if (!raw) return EMPTY_FINANCE_META;
    const parsed = JSON.parse(raw);
    return {
      customCategories: Array.isArray(parsed?.customCategories) ? parsed.customCategories : [],
      merchantRules: Array.isArray(parsed?.merchantRules) ? parsed.merchantRules : [],
      importHistory: Array.isArray(parsed?.importHistory) ? parsed.importHistory : [],
      selfAccountKeywords: Array.isArray(parsed?.selfAccountKeywords) ? parsed.selfAccountKeywords : []
    };
  } catch {
    return EMPTY_FINANCE_META;
  }
}

export function saveLocalFinanceMeta(meta: FinanceMetaDoc): void {
  try {
    localStorage.setItem(LOCAL_FINANCE_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage quota
  }
}
