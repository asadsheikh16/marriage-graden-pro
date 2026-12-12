'use server';

// Payment ledger actions — payment likhna aur galat payment void karna. DONO sirf owner.
// Asli rokthaam database mein hai (migrations/005: add_payment / void_payment, owner-only, overpay block).
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireGarden } from '@/lib/auth';
import { canSeeMoney } from '@/lib/roles';
import { friendlyDbError } from '@/lib/errors';
import { parsePaymentForm, paymentErrorMessage } from '@/lib/payments';

export async function addPayment(gardenId: string, bookingId: string, fd: FormData) {
  const { sb, role } = await requireGarden(gardenId);
  const back = `/g/${gardenId}/bookings/${bookingId}`;
  if (!canSeeMoney(role)) redirect(`/g/${gardenId}`);
  const fail = (msg: string) => redirect(`${back}?error=${encodeURIComponent(msg)}#ledger`);

  const { data: m } = await sb.from('booking_money').select('balance').eq('booking_id', bookingId).eq('garden_id', gardenId).maybeSingle();
  if (!m) return fail('Is booking mein abhi koi rate/rakam nahi hai. Pehle booking mein rate save karein.');

  const parsed = parsePaymentForm({
    amount: fd.get('amount'), mode: fd.get('mode'), paid_on: fd.get('paid_on'), note: fd.get('note'),
  }, Number(m.balance));
  if (!parsed.ok) return fail(parsed.error);

  // Double tap / dobara submit: 8 second ke andar bilkul same payment (rakam + date + mode) ho to
  // dobara entry nahi karte - owner ko ek hi payment dikhni chahiye.
  const { data: recent } = await sb.from('booking_payments')
    .select('id, created_at')
    .eq('booking_id', bookingId).eq('garden_id', gardenId)
    .eq('amount', parsed.value.amount).eq('paid_on', parsed.value.paid_on).eq('mode', parsed.value.mode)
    .order('created_at', { ascending: false }).limit(1);
  const lastAt = recent?.[0]?.created_at ? new Date(recent[0].created_at).getTime() : 0;
  if (lastAt && Date.now() - lastAt < 8000) {
    revalidatePath(back);
    redirect(`${back}?saved=1#ledger`);
  }

  const { error } = await sb.rpc('add_payment', {
    p_booking: bookingId, p_amount: parsed.value.amount, p_mode: parsed.value.mode,
    p_paid_on: parsed.value.paid_on, p_note: parsed.value.note,
  });
  if (error) return fail(paymentErrorMessage(error) ?? friendlyDbError(error));
  // Drop the cached booking view before redirecting back to updated totals.
  revalidatePath(back);
  redirect(`${back}?saved=1#ledger`);
}

export async function voidPayment(gardenId: string, bookingId: string, paymentId: string) {
  const { sb, role } = await requireGarden(gardenId);
  const back = `/g/${gardenId}/bookings/${bookingId}`;
  if (!canSeeMoney(role)) redirect(`/g/${gardenId}`);
  const { error } = await sb.rpc('void_payment', { p_payment: paymentId });
  if (error) return redirect(`${back}?error=${encodeURIComponent(paymentErrorMessage(error) ?? friendlyDbError(error))}#ledger`);
  redirect(`${back}?saved=1#ledger`);
}
