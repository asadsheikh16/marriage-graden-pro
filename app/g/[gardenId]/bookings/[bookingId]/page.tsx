import Link from 'next/link';
import { getGardenName, requireGarden } from '@/lib/auth';
import { canEditBooking, canSeeMoney } from '@/lib/roles';
import { bookingReference, formatINR, prettyDate, todayISO, SLOT_LABEL, EVENT_LABEL, IST_OFFSET } from '@/lib/format';
import { receiptText, reminderText, waLink, dueReminderLink } from '@/lib/whatsapp';
import { WhatsAppLink } from '@/components/WhatsAppLink';
import { paymentState, PAY_STATE_LABEL, PAY_STATE_CLASS } from '@/lib/money';
import { holdState, HOLD_EXPIRED_LABEL } from '@/lib/hold';
import { Flash } from '@/components/Flash';
import { BookingFields, type RateRow } from '@/components/BookingFields';
import { SubmitButton } from '@/components/SubmitButton';
import { saveBooking, cancelBooking, saveChecklist } from '../actions';
import { PaymentLedger } from '@/components/PaymentLedger';
import { buildLedger, paymentReceiptText, type PaymentRow } from '@/lib/payments';
import { addPayment, voidPayment } from './payment-actions';

// Booking ka detail: customer, paisa (owner), rate lines (owner), checklist, WhatsApp receipt aur reminder.
export default async function BookingDetail({ params, searchParams }: {
  params: Promise<{ gardenId: string; bookingId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const { gardenId: gid, bookingId: bid } = await params;
  const { sb, role } = await requireGarden(gid);
  const owner = canSeeMoney(role);

  type MoneyRow = { total_amount: number; balance: number; payment_status: string; advance: number; balance_paid: number; discount: number; subtotal: number };
  let money = null as MoneyRow | null;
  let lines = [] as { item_name: string; unit_type: string; quantity: number; unit_rate: number; line_total: number }[];
  let items: RateRow[] = [];
  let garden: { name: string } | null = null;
  let payments: PaymentRow[] = [];
  let seasons: { start_date: string; end_date: string }[] = [];
  const qty: Record<string, string> = {};
  const rates: Record<string, string> = {};
  // Start independent reads together after the same garden membership/role check.
  const [bookingRes, checklistRes, moneyView] = await Promise.all([
    sb.from('bookings').select('*').eq('id', bid).eq('garden_id', gid).maybeSingle(),
    sb.from('function_checklist').select('id, label, done').eq('booking_id', bid).eq('garden_id', gid).order('label'),
    owner ? Promise.all([
      sb.from('booking_money').select('*').eq('booking_id', bid).eq('garden_id', gid).maybeSingle(),
      sb.from('booking_lines').select('*').eq('booking_id', bid).eq('garden_id', gid),
      sb.from('rate_items').select('id, name, unit_type, peak_rate, off_rate').eq('garden_id', gid).eq('active', true).order('sort_order'),
      getGardenName(gid),
      sb.from('booking_payments').select('id, receipt_no, paid_on, amount, mode, note, voided_at, created_at').eq('booking_id', bid).eq('garden_id', gid).order('created_at'),
      sb.from('peak_seasons').select('start_date, end_date').eq('garden_id', gid),
    ]) : null,
  ]);
  const b = bookingRes.data;
  if (!b) return <main className="p-4"><p>Ye booking nahi mili.</p><Link href={`/g/${gid}/bookings`} className="underline">Wapas list par</Link></main>;
  const checklist = checklistRes.data;
  if (moneyView) {
    const [m, l, it, gardenName, pay, seasonRows] = moneyView;
    // Ledger table (migrations/005) abhi database mein na ho to error aati hai: tab ledger khaali dikhti hai, baaki page chalta hai.
    payments = ((pay.error ? [] : pay.data) ?? []) as PaymentRow[];
    money = m.data as MoneyRow | null;
    lines = (l.data ?? []) as typeof lines;
    items = (it.data ?? []) as RateRow[];
    garden = gardenName ? { name: gardenName } : null;
    seasons = ((seasonRows.error ? [] : seasonRows.data) ?? []) as { start_date: string; end_date: string }[];
    for (const line of lines) {
      const match = items.find((i) => i.name === line.item_name);
      if (match) { qty[match.id] = String(line.quantity); rates[match.id] = String(line.unit_rate); }
    }
  }

  // Form ki values: booking ki asli values, URL ke error-wali values se badli hui
  const v: Record<string, string | undefined> = {
    customer_name: b.customer_name, phone: b.phone, event_type: b.event_type, event_date: b.event_date,
    slot: b.slot, guests: String(b.guests), status: b.status, notes: b.notes ?? '',
    hold_until: b.hold_until ?? '',
    discount: money ? String(money.discount) : '', advance: money ? String(money.advance) : '', balance_paid: money ? String(money.balance_paid) : '',
    ...Object.fromEntries(Object.entries(sp).filter(([, val]) => val !== undefined)),
  };
  const hasError = Boolean(sp.error);
  const cancelled = b.status === 'cancelled';
  const received = money ? Number(money.advance) + Number(money.balance_paid) : 0;
  const discountAmt = money ? Number(money.discount) || 0 : 0;
  const subtotalAmt = money ? Number(money.subtotal) || 0 : 0;
  const pdfBase = `/g/${gid}/bookings/${bid}/pdf`;
  const receiptLink = owner && money && garden
    ? waLink(b.phone, receiptText({ gardenName: garden.name, customerName: b.customer_name, eventType: b.event_type, eventDate: b.event_date, slot: b.slot, total: Number(money.total_amount), received, balance: Number(money.balance), subtotal: subtotalAmt, discount: discountAmt }))
    : null;
  const reminderLink = owner && money && garden
    ? waLink(b.phone, reminderText({ gardenName: garden.name, customerName: b.customer_name, eventDate: b.event_date, slot: b.slot, balance: Number(money.balance) }))
    : null;

  const dueArgs = owner && money && garden && !cancelled
    ? { gardenName: garden.name, customerName: b.customer_name, eventDate: b.event_date, slot: b.slot, balance: Number(money.balance) }
    : null;
  const dueLinkHinglish = dueArgs ? dueReminderLink(b.phone, dueArgs) : null;
  const dueLinkHindi = dueArgs ? dueReminderLink(b.phone, { ...dueArgs, lang: 'hindi' }) : null;
  // Booking ki halat (confirmed/hold) aur payment ki halat (pending/partial/paid) alag-alag
  const payState = paymentState(Number(money?.total_amount ?? 0), received);

  return (
    <main className="space-y-4 p-4">
      <Link href={`/g/${gid}/bookings`} className="text-sm underline">‹ Bookings</Link>
      <header>
        <h1 className="text-xl font-bold text-navy">{b.customer_name}</h1>
        <p className="text-xs font-medium text-stone-600">Booking ref: {bookingReference(b.id)}</p>
        <p className="text-sm text-stone-600">
          {prettyDate(b.event_date)} · {SLOT_LABEL[b.slot]} · {EVENT_LABEL[b.event_type]} · {b.phone}
          {b.status === 'hold' && holdState(b.status, b.hold_until) === 'expired'
            ? <span className="ml-2 rounded bg-red-200 px-1 font-semibold text-red-900">{HOLD_EXPIRED_LABEL} - confirm ya cancel karein</span>
            : b.status === 'hold' && <span className="ml-2 rounded bg-amber-200 px-1">HOLD</span>}
          {cancelled && <span className="ml-2 rounded bg-stone-300 px-1">CANCELLED</span>}
        </p>
        <p className="text-xs text-stone-500">Time: IST (+{IST_OFFSET.slice(1)})</p>
      </header>
      <Flash error={sp.error} ok={sp.saved === '1' && !hasError} />

      {owner && money && (
        <section className="grid grid-cols-2 gap-3 rounded-lg border bg-white p-4 text-sm">
          <div><p className="text-stone-500">Kul rate (bina discount)</p><p className="font-semibold">{formatINR(subtotalAmt)}</p></div>
          <div><p className="text-stone-500">Discount</p><p className={`font-semibold ${discountAmt > 0 ? 'text-green-700' : 'text-stone-500'}`}>{discountAmt > 0 ? `- ${formatINR(discountAmt)}` : '—'}</p></div>
          <div><p className="text-stone-500">Kul rakam</p><p className="font-semibold">{formatINR(Number(money.total_amount))}</p></div>
          <div><p className="text-stone-500">Kul jama</p><p className="font-semibold">{formatINR(received)}</p></div>
          <div><p className="text-stone-500">Baaki</p><p className="font-semibold">{formatINR(Number(money.balance))}</p></div>
          <div className="col-span-2 flex flex-wrap items-center gap-2 border-t pt-2">
            <span className="text-stone-500">Booking:</span>
            <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${b.status === 'confirmed' ? 'border-green-300 bg-green-100 text-green-800' : b.status === 'hold' ? 'border-amber-300 bg-amber-100 text-amber-900' : 'border-stone-300 bg-stone-200 text-stone-700'}`}>
              {b.status === 'confirmed' ? 'Confirmed' : b.status === 'hold' ? 'Hold' : 'Cancelled'}
            </span>
            <span className="ml-2 text-stone-500">Payment:</span>
            <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${PAY_STATE_CLASS[payState]}`}>{PAY_STATE_LABEL[payState]}</span>
            {payState === 'partial' && <span className="text-xs text-stone-500">({formatINR(received)} mila, {formatINR(Number(money.balance))} baaki)</span>}
          </div>
          {lines.length > 0 && (
            <div className="col-span-2 border-t pt-2">
              {lines.map((l) => (
                <p key={l.item_name} className="flex justify-between"><span>{l.item_name} ({l.quantity} x {formatINR(Number(l.unit_rate))})</span><span>{formatINR(Number(l.line_total))}</span></p>
              ))}
            </div>
          )}
          <div className="col-span-2 flex flex-wrap gap-2 pt-2">
            <a href={pdfBase} download className="inline-flex min-h-[44px] items-center rounded border px-3 font-semibold">Booking bill PDF</a>
            {/* Ek hi button: andar se chuniye kaunsa message bhejna hai (pehle 4 alag buttons confuse karte the) */}
            {(receiptLink || reminderLink || dueLinkHinglish || dueLinkHindi) && (
              <details className="w-full rounded-lg border border-green-600/60 bg-white">
                <summary className="cursor-pointer list-none rounded-lg bg-green-600 px-3 py-2 font-semibold text-white">
                  WhatsApp par bhejein
                </summary>
                <div className="space-y-2 p-3">
                  {receiptLink && <WhatsAppLink href={receiptLink} className="block rounded bg-green-600 px-3 py-2 text-center text-white">Booking receipt</WhatsAppLink>}
                  {reminderLink && <WhatsAppLink href={reminderLink} className="block rounded border px-3 py-2 text-center">Function se pehle ka reminder</WhatsAppLink>}
                  {dueLinkHinglish && <WhatsAppLink href={dueLinkHinglish} className="block rounded bg-amber-500 px-3 py-2 text-center font-semibold text-white">Baaki rakam reminder (Hinglish)</WhatsAppLink>}
                  {dueLinkHindi && <WhatsAppLink href={dueLinkHindi} className="block rounded border border-amber-500 px-3 py-2 text-center">Baaki rakam reminder (हिंदी)</WhatsAppLink>}
                </div>
              </details>
            )}
            {dueArgs && dueArgs.balance > 0 && !dueLinkHinglish && <p className="w-full text-sm font-semibold text-red-700">Phone number sahi nahi hai, WhatsApp link nahi ban saka.</p>}
          </div>
        </section>
      )}

      {owner && money && !cancelled && garden && (() => {
        const ledger = buildLedger(Number(money.total_amount), Number(money.advance), Number(money.balance_paid), payments);
        const links: Record<string, string | null> = {};
        let running = Number(money.advance) + ledger.oldPaid;
        for (const e of ledger.entries) {
          if (e.kind !== 'payment') continue;
          running += Number(e.payment.amount);
          links[e.payment.id] = waLink(b.phone, paymentReceiptText({
            gardenName: garden!.name, customerName: b.customer_name, receiptNo: e.payment.receipt_no, paidOn: e.payment.paid_on,
            amount: Number(e.payment.amount), mode: e.payment.mode, eventDate: b.event_date,
            total: Number(money!.total_amount), received: running, balance: e.balanceAfter,
          }));
        }
        return <PaymentLedger ledger={ledger} balance={Number(money.balance)} today={todayISO()} canAdd links={links} pdfBase={pdfBase}
          summary={{ total: Number(money.total_amount), received: Number(money.advance) + Number(money.balance_paid), balance: Number(money.balance) }}
          addAction={addPayment.bind(null, gid, bid)} voidAction={voidPayment.bind(null, gid, bid)} />;
      })()}

      <section id="checklist" className="rounded-lg border bg-white p-4">
        <h2 className="font-semibold">Function-day checklist</h2>
        <form action={saveChecklist.bind(null, gid, bid)} className="mt-2 space-y-2">
          {(checklist ?? []).map((c) => (
            <label key={c.id} className="flex items-center gap-3 p-1 text-sm">
              <input type="checkbox" name={`item_${c.id}`} defaultChecked={c.done} className="h-5 w-5" />
              {c.label}
            </label>
          ))}
          <SubmitButton label="Checklist save" pendingLabel="..." className="rounded bg-navy px-4 py-2 text-white" />
        </form>
      </section>

      {canEditBooking(role) && !cancelled && (
        <section className="space-y-4 rounded-lg border bg-white p-4">
          <h2 className="font-semibold">Edit karein</h2>
          <form action={saveBooking.bind(null, gid, bid)} className="space-y-4">
            <BookingFields v={v} owner={owner} items={items} qty={qty} rates={rates} seasons={seasons} />
            <SubmitButton label={sp.zero_ok === '1' ? 'Haan, ₹0 par save karein' : sp.past_ok === '1' ? 'Haan, purani date par save karein' : 'Changes save karein'} className="w-full rounded-lg bg-navy p-3 font-semibold text-white" />
          </form>
          <form action={cancelBooking.bind(null, gid, bid)}>
            <SubmitButton label="Booking cancel karein" pendingLabel="Cancel ho rahi hai..." className="w-full rounded-lg border border-red-300 p-3 text-red-700" />
          </form>
        </section>
      )}
    </main>
  );
}
