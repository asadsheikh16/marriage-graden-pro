// lib/payments.ts — payment ledger ka hisaab (pure functions, test ho sakte hain). Database: migrations/005_payment_ledger.sql.
// Ledger: har payment ki alag entry (tareekh, kitna, Cash/UPI/Bank, receipt number). Booking ka purana advance
// aur ledger se pehle ka jama "pehle ka jama" ki tarah dikhta hai (unki row nahi banti, kuch badla nahi jaata).

import { formatINR, prettyDate } from './format';

export const PAYMENT_MODES = ['cash', 'upi', 'bank'] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number] | 'other';
export const MODE_LABEL: Record<string, string> = { cash: 'Cash', upi: 'UPI', bank: 'Bank', other: 'Other' };

export interface PaymentRow {
  id: string; receipt_no: number; paid_on: string; amount: number; mode: string;
  note: string | null; voided_at: string | null; created_at: string;
}

export type LedgerEntry =
  | { kind: 'advance'; amount: number; balanceAfter: number }
  | { kind: 'old'; amount: number; balanceAfter: number }
  | { kind: 'payment'; payment: PaymentRow; balanceAfter: number }
  | { kind: 'voided'; payment: PaymentRow };

export interface Ledger { entries: LedgerEntry[]; mismatch: boolean; oldPaid: number }

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Ledger ki list banao. total = booking ka kul rakam, advance/balancePaid booking_money se.
 * "Pehle ka jama" = balance_paid minus ledger ki chalu payments. Agar ye minus aaye (booking form se jama
 * kam kar diya gaya) to mismatch = true, aur screen par saaf warning dikhti hai.
 */
export function buildLedger(total: number, advance: number, balancePaid: number, payments: PaymentRow[]): Ledger {
  const sorted = [...payments].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.receipt_no - b.receipt_no);
  const active = sorted.filter((p) => !p.voided_at);
  const ledgerSum = r2(active.reduce((s, p) => s + Number(p.amount), 0));
  const oldPaid = r2(balancePaid - ledgerSum);
  const entries: LedgerEntry[] = [];
  let bal = total;
  if (advance > 0) { bal = r2(bal - advance); entries.push({ kind: 'advance', amount: advance, balanceAfter: bal }); }
  if (oldPaid > 0) { bal = r2(bal - oldPaid); entries.push({ kind: 'old', amount: oldPaid, balanceAfter: bal }); }
  for (const p of sorted) {
    if (p.voided_at) { entries.push({ kind: 'voided', payment: p }); continue; }
    bal = r2(bal - Number(p.amount));
    entries.push({ kind: 'payment', payment: p, balanceAfter: bal });
  }
  return { entries, mismatch: oldPaid < 0, oldPaid };
}

export interface PaymentInput { amount: number; mode: string; paid_on: string; note: string | null }

/** Form se aayi payment ko check karo. balance = abhi baaki rakam (overpay pehle hi rok dete hain; asli rok database mein hai). */
export function parsePaymentForm(
  raw: { amount: unknown; mode: unknown; paid_on: unknown; note: unknown }, balance: number,
): { ok: true; value: PaymentInput } | { ok: false; error: string } {
  const amount = Number(String(raw.amount ?? '').replace(/[,\s₹]/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: 'Rakam sahi number mein likhein (0 se zyada)' };
  if (Math.round(amount * 100) !== amount * 100 && Math.abs(Math.round(amount * 100) - amount * 100) > 1e-6) return { ok: false, error: 'Rakam mein paise (2 ank tak) hi likhein' };
  if (amount > balance + 1e-9) return { ok: false, error: `Rakam baaki (${formatINR(balance)}) se zyada nahi ho sakti` };
  const mode = String(raw.mode ?? '');
  if (!(PAYMENT_MODES as readonly string[]).includes(mode)) return { ok: false, error: 'Cash, UPI ya Bank chuniye' };
  const paid_on = String(raw.paid_on ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paid_on) || Number.isNaN(Date.parse(`${paid_on}T00:00:00Z`))) return { ok: false, error: 'Date sahi nahi hai' };
  const note = String(raw.note ?? '').trim();
  if (note.length > 200) return { ok: false, error: 'Note 200 akshar se chhota likhein' };
  return { ok: true, value: { amount: Math.round(amount * 100) / 100, mode, paid_on, note: note || null } };
}

/** Database ke payment errors (migrations/005 ke message) ko Hinglish mein. null = ye payment error nahi hai. */
export function paymentErrorMessage(err: { code?: string | null; message?: string | null } | null | undefined): string | null {
  const m = err?.message ?? '';
  if (m.includes('OVERPAY')) return 'Rakam baaki se zyada hai. Page refresh karke dekhiye.';
  if (m.includes('BOOKING_CANCELLED')) return 'Cancelled booking par payment nahi likh sakte.';
  if (m.includes('AMOUNT_INVALID')) return 'Rakam sahi number mein likhein (0 se zyada).';
  if (m.includes('MODE_INVALID')) return 'Cash, UPI ya Bank chuniye.';
  if (m.includes('DATE_INVALID')) return 'Date sahi nahi hai.';
  if (m.includes('ALREADY_VOIDED')) return 'Ye payment pehle hi hata di gayi hai.';
  if (m.includes('LEDGER_MISMATCH')) return 'Hisaab mil nahi raha (booking form mein jama badla hua hai). Pehle booking ka jama theek karein.';
  if (m.includes('NO_MONEY_ROW')) return 'Is booking mein abhi koi rate/rakam nahi hai. Pehle booking mein rate save karein.';
  return null;
}

export function receiptNumberLabel(n: number): string {
  return `R-${String(n).padStart(4, '0')}`;
}

export interface PaymentReceiptInput {
  gardenName: string; customerName: string; receiptNo: number; paidOn: string; amount: number; mode: string;
  eventDate: string; total: number; received: number; balance: number;
}

/** Ek payment ki receipt (WhatsApp text, Hinglish). */
export function paymentReceiptText(i: PaymentReceiptInput): string {
  return [
    `Namaste ${i.customerName} ji,`,
    `${i.gardenName} ki taraf se payment receipt ${receiptNumberLabel(i.receiptNo)}:`,
    `Mila: ${formatINR(i.amount)} (${MODE_LABEL[i.mode] ?? i.mode}) - ${prettyDate(i.paidOn)}`,
    `Function: ${prettyDate(i.eventDate)}`,
    `Kul rakam: ${formatINR(i.total)}`,
    `Ab tak mila: ${formatINR(i.received)}`,
    `Baaki: ${formatINR(i.balance)}`,
    'Dhanyavaad!',
  ].join('\n');
}

/**
 * Booking form save par "balance jama" kaun si value jaaye.
 * Ledger mein payment ho to jama sirf ledger se badalta hai: form ki value ignore, database ki value rehti hai
 * (warna form se jama kam hone par ledger aur booking ka hisaab mil nahi paata). Ledger khaali ho to form ki value chalti hai.
 */
export function resolveBalancePaid(posted: number, stored: number | null, hasLedgerPayments: boolean): number {
  return hasLedgerPayments && stored !== null ? stored : posted;
}
