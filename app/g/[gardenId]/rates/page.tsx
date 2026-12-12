// Phase 1 (rates): owner-only page. Change: staff ke direct URL par ab redirect (307 to dashboard), pehle 200 "sirf owner" text tha. Rates ki query role check ke baad hi chalti hai.
import { redirect } from 'next/navigation';
import { requireGarden } from '@/lib/auth';
import { canEditRates } from '@/lib/roles';
import { formatINR, prettyDate, todayISO } from '@/lib/format';
import { seasonFor } from '@/lib/money';
import { Flash } from '@/components/Flash';
import { SubmitButton } from '@/components/SubmitButton';
import { RateInput } from '@/components/RateInput';
import { saveRates, addRate, addSeason, deleteSeason } from './actions';

// Rate card aur season (sirf owner). Staff ko ye page nahi milta.
// Phase 1 change: staff ke direct URL par ab redirect hota hai (pehle 200 par "sirf owner" text tha).
// Queries role check ke BAAD chalti hain, staff ke liye koi rate query nahi.
export default async function RatesPage({ params, searchParams }: {
  params: Promise<{ gardenId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const { gardenId: gid } = await params;
  const { sb, role } = await requireGarden(gid);
  if (!canEditRates(role)) redirect(`/g/${gid}`);
  const [{ data: items }, { data: seasons }] = await Promise.all([
    sb.from('rate_items').select('*').eq('garden_id', gid).order('sort_order'),
    sb.from('peak_seasons').select('*').eq('garden_id', gid).order('start_date'),
  ]);

  const todaySeason = seasonFor(todayISO(), (seasons ?? []) as { start_date: string; end_date: string }[]);
  return (
    <main className="space-y-6 p-4">
      <h1 className="text-xl font-bold text-navy">Rate card aur season</h1>
      <Flash error={sp.error} ok={sp.saved === '1'} />

      <section className="space-y-3">
        <h2 className="font-semibold">Rate items</h2>
        {/* Aaj ka season saaf dikhe, taaki owner ko pata rahe nayi booking me kaunsa rate lagega */}
        <p className="rounded-lg border border-gold/50 bg-amber-50/60 p-2 text-xs text-stone-700">
          Aaj ({prettyDate(todayISO())}) ka season: <b>{todaySeason === 'peak' ? 'Peak' : 'Off-season'}</b> - nayi booking me {todaySeason === 'peak' ? 'peak' : 'off'} rate lagega.
          {' '}Purani booking ka rate us waqt ka snapshot hai, rate card badalne se wo nahi badalta.
        </p>
        <p className="text-xs text-stone-600">Peak aur off-season ke rate alag. Booking banate waqt season ke hisaab se apne aap lagte hain.</p>
        {/* Ek hi form: saare rates badlo, ek baar "Sab save karein" dabao */}
        <form action={saveRates.bind(null, gid)} className="space-y-3">
          {(items ?? []).map((it) => (
            <div key={it.id} className="grid grid-cols-2 gap-2 rounded-lg border bg-white p-3 md:grid-cols-6">
              <input name={`name_${it.id}`} defaultValue={it.name} aria-label="Item ka naam" className="col-span-2 rounded border p-2 md:col-span-2" />
              <RateInput name={`peak_${it.id}`} label="Peak ₹" defaultValue={it.peak_rate} />
              <RateInput name={`off_${it.id}`} label="Off ₹" defaultValue={it.off_rate} />
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" name={`active_${it.id}`} defaultChecked={it.active} /> Active</label>
              <p className="col-span-2 self-center text-xs text-stone-500 md:col-span-1">{it.unit_type === 'plate' ? 'Per plate' : 'Per event'}</p>
            </div>
          ))}
          <SubmitButton label="Sab save karein" pendingLabel="Save ho raha hai..." className="w-full rounded-lg bg-navy p-3 font-semibold text-white" />
        </form>
        <form action={addRate.bind(null, gid)} className="grid grid-cols-2 gap-2 rounded-lg border border-dashed p-3 md:grid-cols-5">
          <input name="name" required placeholder="Naya item (jaise Mehndi stage)" className="col-span-2 rounded border p-2" />
          <select name="unit_type" className="rounded border p-2"><option value="event">Per event</option><option value="plate">Per plate</option></select>
          <input name="peak_rate" inputMode="decimal" placeholder="Peak ₹" className="rounded border p-2" />
          <input name="off_rate" inputMode="decimal" placeholder="Off ₹" className="rounded border p-2" />
          <SubmitButton label="+ Item jodein" pendingLabel="Jud raha hai..." className="col-span-2 rounded bg-gold p-2 font-semibold text-navy md:col-span-5" />
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">Peak season (muhurat wale dates)</h2>
        <p className="text-xs text-stone-600">Agar yahan koi date nahi, to Nov se Feb tak peak maana jaata hai.</p>
        <ul className="divide-y rounded-lg border bg-white">
          {(seasons ?? []).map((s) => (
            <li key={s.id} className="flex items-center justify-between p-3 text-sm">
              <span>{s.label}: {prettyDate(s.start_date)} se {prettyDate(s.end_date)}</span>
              <form action={deleteSeason.bind(null, gid, s.id)}><SubmitButton label="Hatao" pendingLabel="..." className="text-red-700 underline" /></form>
            </li>
          ))}
          {(seasons ?? []).length === 0 && <li className="p-3 text-sm text-stone-600">Abhi koi custom season nahi.</li>}
        </ul>
        <form action={addSeason.bind(null, gid)} className="grid grid-cols-2 gap-2 rounded-lg border border-dashed p-3 md:grid-cols-4">
          <input name="label" placeholder="Label (jaise Shaadi muhurat 2027)" className="col-span-2 rounded border p-2" />
          <input type="date" name="start_date" required aria-label="Start date" className="rounded border p-2" />
          <input type="date" name="end_date" required aria-label="End date" className="rounded border p-2" />
          <SubmitButton label="+ Season jodein" pendingLabel="Jud raha hai..." className="col-span-2 rounded bg-navy p-2 text-white md:col-span-4" />
        </form>
      </section>
    </main>
  );
}
