// components/PaymentLedger.tsx — booking ki payment ledger (sirf owner ko dikhta hai).
// Har payment: tareekh, kitna, Cash/UPI/Bank, receipt number, baaki kitna bacha. Nayi payment ka form, galat ho to void.
import { formatINR, prettyDate } from '../lib/format';
import { MODE_LABEL, PAYMENT_MODES, receiptNumberLabel, type Ledger } from '../lib/payments';
import { SubmitButton } from './SubmitButton';
import { WhatsAppLink } from './WhatsAppLink';
import { PaymentAmount } from './PaymentAmount';

export interface LedgerLinks { [paymentId: string]: string | null }

export function PaymentLedger({ ledger, balance, today, canAdd, links, pdfBase, addAction, voidAction, summary }: {
  ledger: Ledger; balance: number; today: string; canAdd: boolean; links: LedgerLinks;
  pdfBase?: string;
  summary?: { total: number; received: number; balance: number };
  addAction: (fd: FormData) => Promise<void>;
  voidAction: (paymentId: string) => Promise<void>;
}) {
  return (
    <section id="ledger" className="space-y-3 rounded-lg border bg-white p-4" aria-labelledby="ledger-h">
      <h2 id="ledger-h" className="font-semibold">Payment ledger</h2>
      {summary && (
        <div className="grid grid-cols-3 gap-2 rounded-lg bg-cream/70 p-2 text-center text-sm">
          <p><span className="block text-xs text-stone-500">Kul rakam</span><b>{formatINR(summary.total)}</b></p>
          <p><span className="block text-xs text-stone-500">Jama</span><b className="text-green-700">{formatINR(summary.received)}</b></p>
          <p><span className="block text-xs text-stone-500">Baaki</span><b className={summary.balance > 0 ? 'text-red-700' : 'text-green-700'}>{formatINR(summary.balance)}</b></p>
        </div>
      )}
      {ledger.mismatch && (
        <p role="alert" className="rounded bg-red-100 p-2 text-sm font-semibold text-red-900">
          Hisaab mein farak hai: booking form mein &quot;ab tak jama&quot; ledger se kam kar diya gaya hai. Pehle usko theek karein.
        </p>
      )}
      {ledger.entries.length === 0 && <p className="text-sm text-stone-600">Abhi koi payment nahi likhi.</p>}
      <ul className="divide-y text-sm">
        {ledger.entries.map((e, i) => {
          if (e.kind === 'advance') return <li key={i} className="flex justify-between py-2"><span>Advance (booking ke time)</span><span><b>{formatINR(e.amount)}</b> · baaki {formatINR(e.balanceAfter)}</span></li>;
          if (e.kind === 'old') return <li key={i} className="flex justify-between py-2"><span>Pehle ka jama (ledger se pehle)</span><span><b>{formatINR(e.amount)}</b> · baaki {formatINR(e.balanceAfter)}</span></li>;
          if (e.kind === 'voided') {
            const p = e.payment;
            return <li key={p.id} className="space-y-1 py-2 text-stone-500"><p className="line-through">{receiptNumberLabel(p.receipt_no)} · {prettyDate(p.paid_on)} · {MODE_LABEL[p.mode] ?? p.mode} · {formatINR(Number(p.amount))} (hata di gayi)</p>{pdfBase && <a className="inline-flex min-h-[44px] items-center rounded border px-3" href={`${pdfBase}?payment=${encodeURIComponent(p.id)}`} download>Void receipt PDF</a>}</li>;
          }
          const p = e.payment, link = links[p.id];
          return (
            <li key={p.id} className="space-y-1 py-2">
              <div className="flex justify-between gap-2">
                <span><b>{receiptNumberLabel(p.receipt_no)}</b> · {prettyDate(p.paid_on)} · {MODE_LABEL[p.mode] ?? p.mode}</span>
                <span><b>{formatINR(Number(p.amount))}</b> · baaki {formatINR(e.balanceAfter)}</span>
              </div>
              {p.note && <p className="text-stone-600">{p.note}</p>}
              <div className="flex flex-wrap gap-2">
                {pdfBase && <a className="inline-flex min-h-[44px] items-center rounded border px-3 font-medium" href={`${pdfBase}?payment=${encodeURIComponent(p.id)}`} download>Receipt PDF</a>}
                {link && <WhatsAppLink href={link} className="rounded bg-green-600 px-3 py-2 text-white">Receipt WhatsApp par</WhatsAppLink>}
                {canAdd && (
                  <form action={voidAction.bind(null, p.id)}>
                    <SubmitButton label="Galat hai, hatayein" pendingLabel="..." className="rounded border border-red-300 px-3 py-2 text-red-700" />
                  </form>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {canAdd && balance > 0 && (
        <form action={addAction} className="space-y-3 border-t pt-3">
          <p className="text-sm font-semibold">Nayi payment (baaki {formatINR(balance)})</p>
          <PaymentAmount balance={balance} />
          <label className="block text-sm">Kaise mila
            <select name="mode" defaultValue="cash" className="mt-1 w-full rounded border p-3 text-base">
              {PAYMENT_MODES.map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
            </select>
          </label>
          <label className="block text-sm">Tareekh
            <input name="paid_on" type="date" defaultValue={today} required className="mt-1 w-full rounded border p-3 text-base" />
          </label>
          <label className="block text-sm">Note (zaroori nahi)
            <input name="note" type="text" maxLength={200} className="mt-1 w-full rounded border p-3 text-base" />
          </label>
          <SubmitButton label="Payment jodein" className="w-full rounded-lg bg-navy p-3 font-semibold text-white" />
        </form>
      )}
      {canAdd && balance <= 0 && <p className="text-sm font-semibold text-green-700">Poora paisa mil gaya (baaki ₹0).</p>}
    </section>
  );
}
