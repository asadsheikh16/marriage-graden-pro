// PDF renderer coverage: real PDF bytes, owner fixture only, no service calls.
import { expect, it } from 'vitest';
import { renderReceiptPdf, type ReceiptData } from '../lib/receipt-pdf';

const fixture: ReceiptData = {
  garden: { name: 'Demo Gulmohar Garden' },
  booking: { id: 'c1fbe51b-d139-453f-906c-e4a25de22eea', customer_name: 'Demo Customer', phone: '9000000001', event_type: 'shaadi', event_date: '2027-03-15', slot: 'din', guests: 100, status: 'confirmed' },
  money: { subtotal: '230000', discount: '15000', total_amount: '215000', advance: 0, balance_paid: '50000', balance: '165000' },
  lines: [{ item_name: 'Hall', quantity: 1, unit_rate: '230000', line_total: '230000' }],
  payments: [{ id: 'payment-a', receipt_no: 1, paid_on: '2027-01-12', amount: 50000, mode: 'upi', note: null, voided_at: null, created_at: '2027-01-12T11:00:00Z' }],
};

it('writes A4 PDF files for the bill and payment', async () => {
  for (const id of [undefined, 'payment-a']) {
    const doc = await renderReceiptPdf(fixture, id);
    expect(doc?.toString('ascii', 0, 5)).toBe('%PDF-');
    expect(doc?.toString('ascii')).toContain('/MediaBox [0 0 595.28 841.89]');
  }
});

it('returns no PDF for a missing payment', async () => {
  expect(await renderReceiptPdf(fixture, 'unknown')).toBeNull();
});

it('paginates long lists and names', async () => {
  const lines = Array.from({ length: 52 }, (_, i) => ({ ...fixture.lines[0], item_name: `${i + 1}. बहुत लंबा नाम ${'Decoration and catering '.repeat(4)}` }));
  const doc = await renderReceiptPdf({ ...fixture, lines });
  const num = doc?.toString('ascii').match(/\/Type \/Page\b/g)?.length ?? 0;
  expect(num).toBeGreaterThan(2);
  expect(num).toBeLessThan(8);
});

it('formats the same display-only reference for the app and PDF', async () => {
  const { bookingReference } = await import('../lib/format');
  expect(bookingReference(fixture.booking.id)).toBe('B-C1FBE51B');
});
