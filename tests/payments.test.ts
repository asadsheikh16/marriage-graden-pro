import { describe, it, expect } from 'vitest';
import { buildLedger, parsePaymentForm, paymentErrorMessage, receiptNumberLabel, paymentReceiptText, type PaymentRow } from '../lib/payments';

const p = (n: number, amount: number, created: string, voided: string | null = null, mode = 'cash'): PaymentRow =>
  ({ id: `p${n}`, receipt_no: n, paid_on: '2027-01-05', amount, mode, note: null, voided_at: voided, created_at: created });

describe('ledger', () => {
  it('old booking, no ledger rows: advance + old paid show, balance right', () => {
    const l = buildLedger(100000, 30000, 10000, []);
    expect(l.entries.map((e) => e.kind)).toEqual(['advance', 'old']);
    expect(l.entries[1]).toMatchObject({ amount: 10000, balanceAfter: 60000 });
    expect(l.mismatch).toBe(false);
  });
  it('payments show running balance after each', () => {
    const l = buildLedger(100000, 30000, 30000, [p(1, 20000, '2027-01-05T10:00'), p(2, 10000, '2027-01-06T10:00')]);
    const bal = l.entries.filter((e) => e.kind === 'payment').map((e) => (e as { balanceAfter: number }).balanceAfter);
    expect(bal).toEqual([50000, 40000]);
    expect(l.entries[0]).toMatchObject({ kind: 'advance', balanceAfter: 70000 });
  });
  it('voided payment is listed but does not change balance', () => {
    const l = buildLedger(100000, 0, 20000, [p(1, 20000, '2027-01-05T10:00'), p(2, 5000, '2027-01-06T10:00', '2027-01-06T11:00')]);
    expect(l.entries.map((e) => e.kind)).toEqual(['payment', 'voided']);
    expect(l.entries[0]).toMatchObject({ balanceAfter: 80000 });
    expect(l.mismatch).toBe(false);
  });
  it('mismatch when booking form lowered jama below ledger', () => {
    expect(buildLedger(100000, 0, 5000, [p(1, 20000, '2027-01-05T10:00')]).mismatch).toBe(true);
  });
  it('float safety: 0.1 + 0.2 style amounts', () => {
    const l = buildLedger(1000.3, 0, 0.3, [p(1, 0.1, '2027-01-05T10:00'), p(2, 0.2, '2027-01-05T11:00')]);
    expect(l.mismatch).toBe(false);
    expect((l.entries[1] as { balanceAfter: number }).balanceAfter).toBe(1000);
  });
});

describe('payment form', () => {
  const ok = { amount: '5,000', mode: 'upi', paid_on: '2027-01-05', note: ' kisht ' };
  it('accepts a good payment and cleans it', () => {
    expect(parsePaymentForm(ok, 10000)).toEqual({ ok: true, value: { amount: 5000, mode: 'upi', paid_on: '2027-01-05', note: 'kisht' } });
  });
  it('rejects zero, negative, text, overpay', () => {
    for (const a of ['0', '-5', 'abc', '', '10000.01']) expect(parsePaymentForm({ ...ok, amount: a }, 10000).ok).toBe(false);
  });
  it('accepts exactly the balance', () => { expect(parsePaymentForm({ ...ok, amount: '10000' }, 10000).ok).toBe(true); });
  it('rejects bad mode, bad date, long note, 3-decimal amount', () => {
    expect(parsePaymentForm({ ...ok, mode: 'cheque' }, 1e6).ok).toBe(false);
    expect(parsePaymentForm({ ...ok, paid_on: '05-01-2027' }, 1e6).ok).toBe(false);
    expect(parsePaymentForm({ ...ok, paid_on: '2027-13-45' }, 1e6).ok).toBe(false);
    expect(parsePaymentForm({ ...ok, note: 'x'.repeat(201) }, 1e6).ok).toBe(false);
    expect(parsePaymentForm({ ...ok, amount: '10.123' }, 1e6).ok).toBe(false);
  });
});

describe('messages', () => {
  it('maps DB errors to Hinglish, unknown to null', () => {
    expect(paymentErrorMessage({ message: 'OVERPAY' })).toMatch(/zyada/);
    expect(paymentErrorMessage({ message: 'LEDGER_MISMATCH' })).toMatch(/jama/);
    expect(paymentErrorMessage({ message: 'something else' })).toBeNull();
    expect(paymentErrorMessage(null)).toBeNull();
  });
  it('receipt number and text', () => {
    expect(receiptNumberLabel(7)).toBe('R-0007');
    const t = paymentReceiptText({ gardenName: 'Royal', customerName: 'Ramesh', receiptNo: 3, paidOn: '2027-01-05', amount: 20000, mode: 'upi', eventDate: '2027-02-10', total: 100000, received: 50000, balance: 50000 });
    expect(t).toContain('R-0003');
    expect(t).toContain('UPI');
    expect(t).toMatch(/Baaki: .*50,000/);
  });
});

import { resolveBalancePaid } from '../lib/payments';
describe('balance jama lock', () => {
  it('no ledger payments: form value is used (old behaviour)', () => {
    expect(resolveBalancePaid(8000, 5000, false)).toBe(8000);
    expect(resolveBalancePaid(0, null, false)).toBe(0);
  });
  it('ledger payments exist: stored value wins, form cannot lower it', () => {
    expect(resolveBalancePaid(0, 20000, true)).toBe(20000);
    expect(resolveBalancePaid(99999, 20000, true)).toBe(20000);
  });
  it('ledger exists but stored unknown: fall back to form value', () => {
    expect(resolveBalancePaid(3000, null, true)).toBe(3000);
  });
});
