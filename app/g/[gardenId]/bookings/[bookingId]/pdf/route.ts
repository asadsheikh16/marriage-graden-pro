// Private download: use the signed-in owner's Supabase session and scope every query to the garden.
import { supabaseServer } from '@/lib/supabase-server';
import { renderReceiptPdf } from '@/lib/receipt-pdf';
import { buildLedger } from '@/lib/payments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const privateHeader = { 'Cache-Control': 'private, no-store' };
const message = (text: string, status: number) => new Response(text, { status, headers: privateHeader });
const validId = (v: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);

export async function GET(req: Request, { params }: { params: Promise<{ gardenId: string; bookingId: string }> }) {
  const { gardenId: gid, bookingId: bid } = await params;
  const paymentId = new URL(req.url).searchParams.get('payment');
  if (!validId(gid) || !validId(bid) || (paymentId !== null && !validId(paymentId))) return message('PDF nahi mila.', 404);
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return message('Pehle login karein.', 401);
  const { data: role, error: roleError } = await sb.rpc('my_role', { p_garden: gid });
  if (roleError) return message('PDF abhi nahi bana. Phir se try karein.', 503);
  if (role !== 'owner') return message('PDF sirf owner download kar sakta hai.', 403);

  const [garden, booking, money, lines, payments] = await Promise.all([
    sb.from('gardens').select('name, owner_phone').eq('id', gid).maybeSingle(),
    sb.from('bookings').select('id, customer_name, phone, event_type, event_date, slot, guests, status').eq('id', bid).eq('garden_id', gid).maybeSingle(),
    sb.from('booking_money').select('subtotal, discount, total_amount, advance, balance_paid, balance').eq('booking_id', bid).eq('garden_id', gid).maybeSingle(),
    sb.from('booking_lines').select('item_name, quantity, unit_rate, line_total').eq('booking_id', bid).eq('garden_id', gid).order('id'),
    sb.from('booking_payments').select('id, receipt_no, paid_on, amount, mode, note, voided_at, created_at').eq('booking_id', bid).eq('garden_id', gid).order('created_at'),
  ]);
  if (garden.error || booking.error || money.error || lines.error || payments.error) return message('PDF abhi nahi bana. Phir se try karein.', 503);
  if (!garden.data || !booking.data || !money.data) return message('Is booking ka PDF nahi mila.', 404);
  const ledger = buildLedger(Number(money.data.total_amount), Number(money.data.advance), Number(money.data.balance_paid), payments.data ?? []);
  if (ledger.mismatch) return message('Jama aur payment ledger ka hisaab nahi mil raha. PDF se pehle booking ka hisaab check karein.', 409);

  try {
    const file = await renderReceiptPdf({ garden: garden.data, booking: booking.data, money: money.data, lines: lines.data ?? [], payments: payments.data ?? [] }, paymentId ?? undefined);
    if (!file) return message('Ye payment nahi mili.', 404);
    const filename = paymentId ? `payment-receipt-${paymentId.slice(0, 8)}.pdf` : `booking-bill-${bid.slice(0, 8)}.pdf`;
    return new Response(new Uint8Array(file), { headers: { ...privateHeader, 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${filename}"`, 'X-Content-Type-Options': 'nosniff' } });
  } catch {
    return message('PDF abhi nahi bana. Phir se try karein.', 500);
  }
}
