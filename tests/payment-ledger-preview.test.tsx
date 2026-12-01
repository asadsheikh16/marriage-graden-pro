// Sirf screenshot ke liye: PaymentLedger ko nakli (demo) data se HTML mein likhta hai. Database nahi chhuta.
import { it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync } from 'node:fs';
import { PaymentLedger } from '../components/PaymentLedger';
import { buildLedger, type PaymentRow } from '../lib/payments';

it('renders demo ledger html', () => {
  const pays: PaymentRow[] = [
    { id: 'a', receipt_no: 1, paid_on: '2027-01-05', amount: 20000, mode: 'upi', note: 'pehli kisht', voided_at: null, created_at: '2027-01-05T10:00' },
    { id: 'b', receipt_no: 2, paid_on: '2027-01-12', amount: 5000, mode: 'cash', note: null, voided_at: '2027-01-12T12:00', created_at: '2027-01-12T10:00' },
    { id: 'c', receipt_no: 3, paid_on: '2027-01-20', amount: 10000, mode: 'bank', note: null, voided_at: null, created_at: '2027-01-20T10:00' },
  ];
  const ledger = buildLedger(100000, 30000, 30000, pays);
  const html = renderToStaticMarkup(
    <PaymentLedger ledger={ledger} balance={40000} today="2027-01-25" canAdd links={{ a: 'https://wa.me/x', c: 'https://wa.me/y' }}
      addAction={async () => {}} voidAction={async () => {}} />);
  expect(html).toContain('R-0001');
  expect(html).toContain('R-0003');
  expect(html).toContain('hata di gayi');
  writeFileSync('/tmp/ledger.html', html);
});
