import * as XLSX from 'xlsx';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  FinanceCategory,
  ImportPreviewRow,
  MerchantRule,
  PaymentMode,
  TransactionRecord,
  TransactionSource,
  TransactionStatus,
  TransactionType
} from '../types/finance';
import {
  categorizeMerchant,
  detectDuplicateTransaction,
  detectRefund,
  detectSelfTransfer,
  getCategoryById,
  paiseToRupees,
  rupeesToPaise
} from './financeUtils';

// Configure local Vite-bundled PDF.js worker (works offline & in iframe)
if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

const MONTH_MAP: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12'
};

export function parseFlexibleDate(raw: unknown): string {
  if (!raw && raw !== 0) return '';
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === 'number' && raw > 25000 && raw < 80000) {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${String(parsed.y).padStart(4, '0')}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }

  const s = String(raw).trim();
  // YYYY-MM-DD
  let m = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }
  // DD/MM/YYYY or DD-MM-YY
  m = s.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (m) {
    const year = m[3].length === 2 ? `20${m[3]}` : m[3];
    const day = Number(m[1]);
    const month = Number(m[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  // DD Mon YYYY or DD Mon, YYYY
  m = s.match(/(\d{1,2})\s+([A-Za-z]{3,9}),?\s+(\d{2,4})/);
  if (m) {
    const monthNum = MONTH_MAP[m[2].toLowerCase()];
    const year = m[3].length === 2 ? `20${m[3]}` : m[3];
    if (monthNum) {
      return `${year}-${monthNum}-${m[1].padStart(2, '0')}`;
    }
  }
  // Mon DD, YYYY
  m = s.match(/([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})/);
  if (m) {
    const monthNum = MONTH_MAP[m[1].toLowerCase()];
    if (monthNum) {
      return `${m[3]}-${monthNum}-${m[2].padStart(2, '0')}`;
    }
  }
  return '';
}

function parseFlexibleTime(raw: string): string | undefined {
  const m = raw.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM|am|pm)?/);
  if (!m) return undefined;
  let hh = Number(m[1]);
  const mm = m[2];
  const mer = m[3]?.toUpperCase();
  if (mer === 'PM' && hh < 12) hh += 12;
  if (mer === 'AM' && hh === 12) hh = 0;
  if (hh < 0 || hh > 23) return undefined;
  return `${String(hh).padStart(2, '0')}:${mm}`;
}

function parsePaymentMode(text: string): PaymentMode {
  const t = text.toLowerCase();
  if (t.includes('upi') || t.includes('gpay') || t.includes('google pay') || t.includes('phonepe') || t.includes('paytm')) {
    return 'UPI';
  }
  if (t.includes('card') || t.includes('visa') || t.includes('mastercard') || t.includes('rupay') || t.includes('pos')) {
    return 'CARD';
  }
  if (t.includes('neft') || t.includes('rtgs') || t.includes('imps')) {
    return 'BANK_TRANSFER';
  }
  if (t.includes('netbank') || t.includes('net bank')) {
    return 'NET_BANKING';
  }
  if (t.includes('cash') || t.includes('atm')) {
    return 'CASH';
  }
  return 'UPI';
}

function parseStatus(text: string): TransactionStatus {
  const t = text.toLowerCase();
  if (t.includes('fail') || t.includes('declin') || t.includes('reject')) return 'FAILED';
  if (t.includes('pend') || t.includes('process')) return 'PENDING';
  return 'COMPLETED';
}

function extractUpiRef(text: string): string {
  const explicit = text.match(
    /(?:UPI\s*(?:transaction\s*)?(?:ID|Ref(?:erence)?|No\.?)|UTR|Ref(?:erence)?\s*(?:No\.?|ID)?)\s*[:#\-]?\s*([A-Za-z0-9]{8,22})/i
  );
  if (explicit) return explicit[1].toUpperCase();
  const twelve = text.match(/\b(\d{12})\b/);
  if (twelve) return twelve[1];
  return '';
}

function buildPreviewRow(
  raw: {
    date: string;
    time?: string;
    merchant: string;
    description: string;
    amountPaise: number;
    transactionType: TransactionType;
    paymentMode: PaymentMode;
    upiReference?: string;
    accountId?: string;
    status: TransactionStatus;
    source: TransactionSource;
    notes?: string;
  },
  index: number,
  existing: TransactionRecord[],
  userRules: MerchantRule[],
  selfKeywords: string[]
): ImportPreviewRow {
  const merchant = (raw.merchant || '').trim().slice(0, 200) || 'Unknown Merchant';
  const description = (raw.description || '').trim().slice(0, 1000) || merchant;
  const catResult = categorizeMerchant(merchant, description, userRules, raw.transactionType);
  const isRefund = detectRefund(merchant, description, raw.transactionType);
  const isSelfTransfer = detectSelfTransfer(merchant, description, selfKeywords);
  const duplicate = detectDuplicateTransaction(
    {
      date: raw.date,
      amountPaise: raw.amountPaise,
      transactionType: raw.transactionType,
      upiReference: raw.upiReference,
      accountId: raw.accountId,
      merchant
    },
    existing
  );

  const error =
    !raw.date
      ? 'Missing/invalid date'
      : raw.amountPaise <= 0
        ? 'Amount must be greater than zero'
        : undefined;

  return {
    tempId: `imp_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    date: raw.date,
    time: raw.time,
    merchant,
    description,
    amountPaise: raw.amountPaise,
    transactionType: raw.transactionType,
    paymentMode: raw.paymentMode,
    categoryId: catResult.categoryId,
    subcategoryId: catResult.subcategoryId,
    upiReference: raw.upiReference?.trim() || undefined,
    accountId: raw.accountId?.trim() || undefined,
    status: raw.status,
    source: raw.source,
    isRefund,
    isSelfTransfer,
    notes: raw.notes,
    duplicate,
    selected: !error && duplicate.level !== 'EXACT',
    error,
    categoryMatchedByRule: catResult.matchedBy === 'USER_RULE'
  };
}

// ============================================================================
// CSV / XLSX Statement Parser
// ============================================================================
function findColKey(headers: string[], patterns: RegExp[]): string | undefined {
  return headers.find((h) => patterns.some((re) => re.test(h.trim().toLowerCase())));
}

export async function parseSpreadsheetStatement(
  file: File,
  existing: TransactionRecord[],
  userRules: MerchantRule[],
  selfKeywords: string[]
): Promise<{ rows: ImportPreviewRow[]; source: TransactionSource }> {
  const isCsv = file.name.toLowerCase().endsWith('.csv');
  const source: TransactionSource = isCsv ? 'CSV' : 'XLSX';
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return { rows: [], source };

  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });

  // Locate header row (first row with >= 3 non-empty cells containing date/amount/desc keywords)
  let headerIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 25); i++) {
    const row = (matrix[i] || []).map((c) => String(c || '').trim().toLowerCase());
    const joined = row.join(' ');
    if (
      row.filter(Boolean).length >= 2 &&
      (joined.includes('date') || joined.includes('txn')) &&
      (joined.includes('amount') || joined.includes('debit') || joined.includes('withdrawal') || joined.includes('paid'))
    ) {
      headerIdx = i;
      break;
    }
  }

  const headers = (matrix[headerIdx] || []).map((h, i) => String(h || '').trim() || `col_${i}`);
  const dataRows = matrix.slice(headerIdx + 1);

  const dateCol = findColKey(headers, [/^date$/, /txn.*date/, /transaction.*date/, /value.*date/, /date/]);
  const timeCol = findColKey(headers, [/^time$/, /txn.*time/]);
  const merchantCol = findColKey(headers, [/merchant/, /payee/, /person/, /counterparty/, /beneficiary/, /name/]);
  const descCol = findColKey(headers, [/description/, /narration/, /particular/, /details/, /remark/]);
  const amountCol = findColKey(headers, [/^amount/, /txn.*amount/, /transaction.*amount/, /^inr/]);
  const debitCol = findColKey(headers, [/debit/, /withdrawal/, /dr\b/, /paid out/, /spent/]);
  const creditCol = findColKey(headers, [/credit/, /deposit/, /cr\b/, /received/]);
  const typeCol = findColKey(headers, [/^type$/, /dr\/cr/, /txn.*type/, /transaction.*type/]);
  const modeCol = findColKey(headers, [/mode/, /method/, /channel/]);
  const refCol = findColKey(headers, [/upi.*ref/, /ref.*no/, /utr/, /reference/, /txn.*id/, /transaction.*id/]);
  const statusCol = findColKey(headers, [/status/, /state/]);
  const accountCol = findColKey(headers, [/account/, /bank/]);
  const noteCol = findColKey(headers, [/note/, /comment/]);

  const idxOf = (key?: string) => (key ? headers.indexOf(key) : -1);
  const rows: ImportPreviewRow[] = [];

  for (let i = 0; i < dataRows.length; i++) {
    const arr = dataRows[i];
    if (!Array.isArray(arr) || arr.every((c) => String(c ?? '').trim() === '')) continue;

    const getVal = (key?: string) => {
      const idx = idxOf(key);
      return idx >= 0 ? arr[idx] : '';
    };
    const rawDate = getVal(dateCol);
    const date = parseFlexibleDate(rawDate);
    const rawTimeStr = String(getVal(timeCol) || rawDate || '');
    const time = parseFlexibleTime(rawTimeStr);

    const rawDebit = getVal(debitCol);
    const rawCredit = getVal(creditCol);
    const rawAmount = getVal(amountCol);
    const rawType = String(getVal(typeCol) || '').trim().toLowerCase();

    let amountPaise = 0;
    let transactionType: TransactionType = 'DEBIT';

    if (debitCol || creditCol) {
      const dPaise = rupeesToPaise(String(rawDebit ?? ''));
      const cPaise = rupeesToPaise(String(rawCredit ?? ''));
      if (dPaise > 0) {
        amountPaise = dPaise;
        transactionType = 'DEBIT';
      } else if (cPaise > 0) {
        amountPaise = cPaise;
        transactionType = 'CREDIT';
      }
    }

    if (amountPaise === 0 && rawAmount !== '') {
      const amtStr = String(rawAmount);
      amountPaise = rupeesToPaise(amtStr);
      if (
        rawType.includes('cr') ||
        rawType.includes('credit') ||
        rawType.includes('receiv') ||
        rawType.includes('income') ||
        /\bcr\b/i.test(amtStr) ||
        amtStr.trim().startsWith('+')
      ) {
        transactionType = 'CREDIT';
      } else if (
        rawType.includes('dr') ||
        rawType.includes('debit') ||
        rawType.includes('paid') ||
        rawType.includes('sent') ||
        /\bdr\b/i.test(amtStr) ||
        amtStr.trim().startsWith('-')
      ) {
        transactionType = 'DEBIT';
      }
    }

    if (!date && amountPaise === 0) continue;

    const description = String(getVal(descCol) || '').trim();
    let merchant = String(getVal(merchantCol) || '').trim();
    if (!merchant && description) {
      merchant = cleanMerchantFromNarration(description);
    }

    const modeText = `${String(getVal(modeCol) || '')} ${description}`;
    const refText = String(getVal(refCol) || '').trim() || extractUpiRef(description);
    const statusText = String(getVal(statusCol) || 'COMPLETED');
    const accountId = String(getVal(accountCol) || '').trim();
    const notes = String(getVal(noteCol) || '').trim() || undefined;

    rows.push(
      buildPreviewRow(
        {
          date,
          time,
          merchant,
          description: description || merchant,
          amountPaise,
          transactionType,
          paymentMode: parsePaymentMode(modeText),
          upiReference: refText,
          accountId,
          status: parseStatus(statusText),
          source,
          notes
        },
        i,
        existing,
        userRules,
        selfKeywords
      )
    );
  }

  return { rows, source };
}

function cleanMerchantFromNarration(narration: string): string {
  // Common Indian bank UPI narration patterns:
  // UPI/DR/123456789012/SWIGGY/HDFC/swiggy@axis...
  // Paid to Swiggy
  // Received from Ramesh Kumar
  const paidMatch = narration.match(/(?:paid to|sent to|received from)\s+(.+?)(?:\s+via|\s+upi|\s+using|$)/i);
  if (paidMatch && paidMatch[1]) return paidMatch[1].trim().slice(0, 120);

  if (/^UPI[/-]/i.test(narration)) {
    const parts = narration.split(/[/-]/).map((p) => p.trim()).filter(Boolean);
    const candidate = parts.find(
      (p) =>
        p.length >= 3 &&
        !/^(UPI|DR|CR|DEBIT|CREDIT|PAY|OKAXIS|OKHDFCBANK|OKICICI|OKSBI|YBL|IBL|PAYTM)$/i.test(p) &&
        !/^\d+$/.test(p)
    );
    if (candidate) return candidate.slice(0, 120);
  }

  return narration.split('|')[0].trim().slice(0, 120);
}

// ============================================================================
// Google Pay PDF & Bank PDF Statement Parser (pdfjs-dist)
// ============================================================================
async function extractPdfLines(file: File): Promise<string[]> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const allLines: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const rowBuckets = new Map<number, Array<{ x: number; text: string }>>();

    for (const item of textContent.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const y = Math.round((item.transform?.[5] || 0) / 3) * 3;
      const x = item.transform?.[4] || 0;
      const bucket = rowBuckets.get(y) || [];
      bucket.push({ x, text: item.str.trim() });
      rowBuckets.set(y, bucket);
    }

    const sortedYs = Array.from(rowBuckets.keys()).sort((a, b) => b - a);
    for (const y of sortedYs) {
      const lineItems = (rowBuckets.get(y) || []).sort((a, b) => a.x - b.x);
      const line = lineItems.map((i) => i.text).join(' ').replace(/\s+/g, ' ').trim();
      if (line) allLines.push(line);
    }
  }

  return allLines;
}

export async function parsePdfStatement(
  file: File,
  existing: TransactionRecord[],
  userRules: MerchantRule[],
  selfKeywords: string[]
): Promise<{ rows: ImportPreviewRow[]; source: TransactionSource; rawLineCount: number }> {
  const lines = await extractPdfLines(file);
  const fullText = lines.join('\n').toLowerCase();
  const isGPay =
    fullText.includes('google pay') ||
    fullText.includes('gpay') ||
    fullText.includes('upi transaction id') ||
    (fullText.includes('paid to') && fullText.includes('received from'));
  const source: TransactionSource = isGPay ? 'GPAY_PDF' : 'BANK_PDF';

  const rows: ImportPreviewRow[] = [];

  if (isGPay) {
    // Parse Google Pay statement blocks (supports multi-line date + Paid to/Received from + UPI ID + ₹amount)
    let currentBlock: string[] = [];
    const dateStartRe = /^(?:\d{1,2}\s+[A-Za-z]{3,9},?\s+\d{4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/;

    const flushBlock = (blockLines: string[]) => {
      if (blockLines.length === 0) return;
      const blockText = blockLines.join(' ');
      const date = parseFlexibleDate(blockText);
      const amountMatch = blockText.match(/(?:₹|INR|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)/i);
      if (!date || !amountMatch) return;

      const amountPaise = rupeesToPaise(amountMatch[1]);
      if (amountPaise <= 0) return;

      const isCredit = /\b(received from|refund from|cashback|credited|money received)\b/i.test(blockText);
      const transactionType: TransactionType = isCredit ? 'CREDIT' : 'DEBIT';

      let merchant = 'Google Pay Contact';
      const merchantMatch = blockText.match(
        /(?:paid to|sent to|received from|refund from)\s+(.+?)(?=\s+(?:₹|INR|Rs\.?|UPI|Transaction|Completed|Failed|Pending|Paid by|To:|From:|\d{1,2}:\d{2})|$)/i
      );
      if (merchantMatch && merchantMatch[1]) {
        merchant = merchantMatch[1].trim();
      } else {
        merchant = cleanMerchantFromNarration(blockText);
      }

      const upiReference = extractUpiRef(blockText);
      const acctMatch = blockText.match(/(?:paid by|paid to bank|bank account)\s+([A-Za-z0-9\s*xX-]{4,30})/i);
      const time = parseFlexibleTime(blockText);
      const status = parseStatus(blockText);

      rows.push(
        buildPreviewRow(
          {
            date,
            time,
            merchant,
            description: blockText.slice(0, 400),
            amountPaise,
            transactionType,
            paymentMode: 'UPI',
            upiReference,
            accountId: acctMatch?.[1]?.trim(),
            status,
            source: 'GPAY_PDF'
          },
          rows.length,
          existing,
          userRules,
          selfKeywords
        )
      );
    };

    for (const line of lines) {
      if (
        /^(transaction statement|page \d+|date\s+transaction|statement period|opening balance|closing balance)/i.test(
          line
        )
      ) {
        continue;
      }
      if (dateStartRe.test(line)) {
        flushBlock(currentBlock);
        currentBlock = [line];
      } else if (currentBlock.length > 0) {
        currentBlock.push(line);
        if (currentBlock.length > 6) {
          flushBlock(currentBlock);
          currentBlock = [];
        }
      }
    }
    flushBlock(currentBlock);
  }

  // Fallback / standard Bank PDF tabular line parser
  if (rows.length === 0) {
    const lineDateRe = /^(\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4}|\d{4}[-/]\d{1,2}[-/]\d{1,2})\s+(.+)/;
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(lineDateRe);
      if (!m) continue;
      const date = parseFlexibleDate(m[1]);
      if (!date) continue;
      const rest = m[2];
      // Extract monetary amounts at end of row
      const amtMatches = [...rest.matchAll(/(?:₹|INR|Rs\.?\s*)?(\d{1,3}(?:,\d{2,3})*\.\d{2}|\d+\.\d{2})\s*(Cr|Dr|CR|DR)?/g)];
      if (amtMatches.length === 0) continue;

      // Pick first plausible transaction amount (avoid closing balance when >=2 numbers exist)
      const picked = amtMatches.length >= 2 ? amtMatches[amtMatches.length - 2] : amtMatches[0];
      const amountPaise = rupeesToPaise(picked[1]);
      if (amountPaise <= 0) continue;

      const marker = (picked[2] || '').toUpperCase();
      const isCredit =
        marker === 'CR' ||
        /\b(cr|credit|deposit|received|refund|salary|neft cr|imps cr|upi\/cr)\b/i.test(rest);
      const transactionType: TransactionType = isCredit && marker !== 'DR' ? 'CREDIT' : 'DEBIT';

      const desc = rest
        .replace(picked[0], '')
        .replace(/\s+/g, ' ')
        .trim();

      rows.push(
        buildPreviewRow(
          {
            date,
            time: parseFlexibleTime(rest),
            merchant: cleanMerchantFromNarration(desc),
            description: desc || rest,
            amountPaise,
            transactionType,
            paymentMode: parsePaymentMode(rest),
            upiReference: extractUpiRef(rest),
            status: parseStatus(rest),
            source: 'BANK_PDF'
          },
          rows.length,
          existing,
          userRules,
          selfKeywords
        )
      );
    }
  }

  return { rows, source, rawLineCount: lines.length };
}

// ============================================================================
// Export CSV & Excel (.xlsx)
// ============================================================================
export function exportTransactionsToFile(
  transactions: TransactionRecord[],
  categories: FinanceCategory[],
  format: 'CSV' | 'XLSX',
  filenamePrefix = 'balance_transactions'
): void {
  const rows = transactions.map((tx) => {
    const cat = getCategoryById(tx.categoryId, categories);
    return {
      'Transaction ID': tx.transactionId,
      Date: tx.date,
      Time: tx.time || '',
      'Merchant / Person': tx.merchant,
      Description: tx.description,
      'Amount (INR)': paiseToRupees(tx.amountPaise),
      Type: tx.transactionType === 'DEBIT' ? 'Debit' : 'Credit',
      'Payment Mode': tx.paymentMode,
      Category: cat.name,
      Subcategory: tx.subcategoryId || '',
      'UPI Reference': tx.upiReference || '',
      Account: tx.accountId || '',
      Status: tx.status,
      Source: tx.source,
      Refund: tx.isRefund ? 'Yes' : 'No',
      'Self Transfer': tx.isSelfTransfer ? 'Yes' : 'No',
      Excluded: tx.isExcluded ? 'Yes' : 'No',
      Notes: tx.notes || ''
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Transactions');

  const stamp = new Date().toISOString().slice(0, 10);
  if (format === 'CSV') {
    XLSX.writeFile(wb, `${filenamePrefix}_${stamp}.csv`, { bookType: 'csv' });
  } else {
    XLSX.writeFile(wb, `${filenamePrefix}_${stamp}.xlsx`, { bookType: 'xlsx' });
  }
}

export function exportSummaryReportToExcel(
  sheetData: Array<{ name: string; rows: Record<string, string | number>[] }>,
  filenamePrefix = 'balance_report'
): void {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheetData) {
    const ws = XLSX.utils.json_to_sheet(
      sheet.rows.length > 0 ? sheet.rows : [{ Info: 'No data for selected range' }]
    );
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `${filenamePrefix}_${stamp}.xlsx`, { bookType: 'xlsx' });
}
