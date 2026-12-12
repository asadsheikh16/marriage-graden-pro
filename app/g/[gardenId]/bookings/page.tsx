import Link from 'next/link';
import { getGardenName, requireGarden } from '@/lib/auth';
import { canSeeMoney } from '@/lib/roles';
import { parsePage, rangeFor, PAGE_SIZE } from '@/lib/pagination';
import { bookingReference, todayISO, formatINR, SLOT_LABEL, EVENT_LABEL, prettyDate } from '@/lib/format';
import { holdState, HOLD_EXPIRED_LABEL } from '@/lib/hold';
import { Pager } from '@/components/Pager';
import { dueReminderLink } from '@/lib/whatsapp';
import { paymentState, PAY_STATE_LABEL, PAY_STATE_CLASS } from '@/lib/money';
import { WhatsAppLink } from '@/components/WhatsAppLink';

const FILTERS = ['all', 'upcoming', 'past', 'pending'] as const;

// Booking list: search (naam / phone / date), filter, pagination (20 per page, server side).
export default async function BookingsPage({ params, searchParams }: {
  params: Promise<{ gardenId: string }>;
  searchParams: Promise<{ q?: string; f?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const { gardenId: gid } = await params;
  const { sb, role } = await requireGarden(gid);
  const owner = canSeeMoney(role);
  const today = todayISO();
  const f = (FILTERS as readonly string[]).includes(sp.f ?? '') ? sp.f! : 'all';
  const q = (sp.q ?? '').trim().slice(0, 60);
  const page = parsePage(sp.page);
  const pendingFilter = f === 'pending' && owner;

  // Owner ko paisa wala join; pending filter ke liye inner join
  const money = owner ? `, booking_money${pendingFilter ? '!inner' : ''}(total_amount, balance, payment_status)` : '';
  let query = sb.from('bookings')
    .select(`id, customer_name, phone, event_type, event_date, slot, status, hold_until${money}`, { count: 'exact' })
    .eq('garden_id', gid);

  if (f === 'upcoming') query = query.gte('event_date', today).neq('status', 'cancelled').order('event_date', { ascending: true });
  else if (f === 'past') query = query.lt('event_date', today).order('event_date', { ascending: false });
  else query = query.order('event_date', { ascending: false });

  // Dashboard wale "Pending payment" se mel khana chahiye: sirf confirmed bookings (hold/cancelled nahi)
  if (pendingFilter) query = query.eq('booking_money.payment_status', 'pending').eq('status', 'confirmed');

  if (q) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(q)) {
      query = query.eq('event_date', q);
    } else {
      // , ( ) % jaise characters hata do taaki filter na toote
      const term = q.replace(/[,()%*]/g, '').trim();
      const digits = q.replace(/\D/g, '');
      const ors = [`customer_name.ilike.%${term}%`];
      if (digits.length >= 3) ors.push(`phone.ilike.%${digits}%`);
      query = query.or(ors.join(','));
    }
  }

  const { from, to } = rangeFor(page, PAGE_SIZE);
  const { data, count, error } = await query.range(from, to);
  const rows = (data ?? []) as unknown as Array<{
    id: string; customer_name: string; phone: string; event_type: string; event_date: string; slot: string; status: string;
    hold_until: string | null;
    booking_money?: { total_amount: number; balance: number; payment_status: string } | null;
  }>;

  // Reminder ke liye garden ka naam (sirf owner, aur sirf jab list mein baaki wali booking ho)
  const needsName = owner && rows.some((r) => {
    const mm = Array.isArray(r.booking_money) ? r.booking_money[0] : r.booking_money;
    return r.status !== 'cancelled' && mm && Number(mm.balance) > 0;
  });
  const gardenName = needsName ? await getGardenName(gid) : null;

  const tabs = [
    { key: 'all', label: 'Sab' }, { key: 'upcoming', label: 'Aane wale' },
    { key: 'past', label: 'Pichle' }, ...(owner ? [{ key: 'pending', label: 'Pending payment' }] : []),
  ];

  return (
    <main className="space-y-3 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-navy">Bookings</h1>
        <Link href={`/g/${gid}/bookings/new`} className="rounded-lg bg-gold px-3 py-2 text-sm font-semibold text-navy">+ Naya</Link>
      </div>

      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="Naam / phone / date" className="min-w-0 flex-1 rounded border bg-white p-2" />
        <input type="hidden" name="f" value={f} />
        <button className="rounded bg-navy px-4 text-white">Dhundo</button>
      </form>

      <div className="flex flex-wrap gap-2 text-sm">
        {tabs.map((t) => (
          <Link key={t.key} href={`?f=${t.key}${q ? `&q=${encodeURIComponent(q)}` : ''}`}
            className={`rounded-full border px-3 py-1 ${f === t.key ? 'bg-navy text-white' : 'bg-white'}`}>{t.label}</Link>
        ))}
      </div>

      {error && <p className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">List load nahi hui. Refresh karein.</p>}
      {!error && rows.length === 0 && <p className="text-sm text-stone-600">Koi booking nahi mili.</p>}

      <ul className="divide-y rounded-lg border bg-white">
        {rows.map((b) => {
          const m = Array.isArray(b.booking_money) ? b.booking_money[0] : b.booking_money;
          const remind = owner && gardenName && m && b.status !== 'cancelled'
            ? dueReminderLink(b.phone, { gardenName, customerName: b.customer_name, eventDate: b.event_date, slot: b.slot, balance: Number(m.balance) })
            : null;
          return (
            <li key={b.id}>
              <Link href={`/g/${gid}/bookings/${b.id}`} className="block p-3">
                <div className="flex justify-between gap-2">
                  <span className="min-w-0 truncate font-semibold">{b.customer_name}</span>
                  <span className="whitespace-nowrap text-xs text-stone-500">{prettyDate(b.event_date)}</span>
                </div>
                <div className="text-xs text-stone-500">{bookingReference(b.id)}</div>
                <div className="text-xs text-stone-600">
                  {EVENT_LABEL[b.event_type]} · {SLOT_LABEL[b.slot]} · {b.phone}
                  {b.status === 'hold' && holdState(b.status, b.hold_until) === 'expired'
                    ? <span className="ml-2 rounded bg-red-200 px-1 font-semibold text-red-900">{HOLD_EXPIRED_LABEL}</span>
                    : b.status === 'hold' && <span className="ml-2 rounded bg-amber-200 px-1">HOLD</span>}
                  {b.status === 'cancelled' && <span className="ml-2 rounded bg-stone-300 px-1">CANCELLED</span>}
                </div>
                {owner && m && (
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <span>Baaki {formatINR(Number(m.balance))}</span>
                    <span className={`rounded-full border px-2 py-0.5 font-semibold ${PAY_STATE_CLASS[paymentState(Number(m.total_amount), Number(m.total_amount) - Number(m.balance))]}`}>
                      {PAY_STATE_LABEL[paymentState(Number(m.total_amount), Number(m.total_amount) - Number(m.balance))]}
                    </span>
                  </div>
                )}
              </Link>
              {remind && (
                <div className="px-3 pb-3">
                  <WhatsAppLink href={remind} className="inline-block rounded bg-green-600 px-3 py-2 text-sm font-semibold text-white">WhatsApp reminder bhejein</WhatsAppLink>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <Pager base={`/g/${gid}/bookings`} page={page} count={count ?? 0} query={{ q, f }} />
    </main>
  );
}
