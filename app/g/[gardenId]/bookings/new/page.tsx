import { requireGarden } from '@/lib/auth';
import { canSeeMoney } from '@/lib/roles';
import { Flash } from '@/components/Flash';
import { BookingFields, type RateRow } from '@/components/BookingFields';
import { SubmitButton } from '@/components/SubmitButton';
import { saveBooking } from '../actions';

// Naya booking form. Owner ko rate card aur paisa wala hissa bhi. Staff ko sirf details.
export default async function NewBookingPage({ params, searchParams }: {
  params: Promise<{ gardenId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const { gardenId: gid } = await params;
  const { sb, role } = await requireGarden(gid);
  const owner = canSeeMoney(role);
  const { data: items } = owner
    ? await sb.from('rate_items').select('id, name, unit_type, peak_rate, off_rate').eq('garden_id', gid).eq('active', true).order('sort_order')
    : { data: [] as RateRow[] };
  // Live total ke liye peak season dates (sirf owner ke form me kaam aati hain)
  const { data: seasons } = owner
    ? await sb.from('peak_seasons').select('start_date, end_date').eq('garden_id', gid)
    : { data: [] as { start_date: string; end_date: string }[] };

  // Auto-fill ab form ke andar hota hai (event type ke hisaab se). URL wali qty values yahan se jaati hain.
  const qty: Record<string, string> = {};
  for (const it of (items ?? []) as RateRow[]) {
    if (sp[`qty_${it.id}`] !== undefined) qty[it.id] = sp[`qty_${it.id}`]!;
  }

  return (
    <main className="p-4">
      <h1 className="text-xl font-bold text-navy">Naya booking</h1>
      <Flash error={sp.error} />
      <form action={saveBooking.bind(null, gid, null)} className="mt-4 space-y-4">
        <BookingFields v={sp} owner={owner} items={(items ?? []) as RateRow[]} qty={qty} autoFill guests={sp.guests ?? ''} seasons={(seasons ?? []) as { start_date: string; end_date: string }[]} showAdvance />
        <SubmitButton label={sp.zero_ok === '1' ? 'Haan, ₹0 par save karein' : sp.past_ok === '1' ? 'Haan, purani date par save karein' : 'Booking save karein'} className="w-full rounded-lg bg-navy p-3 font-semibold text-white" />
      </form>
    </main>
  );
}
