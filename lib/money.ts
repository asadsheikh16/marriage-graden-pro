// lib/money.ts — Paise ka hisaab (payment calculation).
// Ye file pure functions rakhti hai (koi database nahi), taaki unit tests chal sakein.
// schema.sql mein bhi SAME rule hai (subtotal - discount = total; balance = total - jama).
// Agar dono mein farak aaye to tests fail honge — yahi iska kaam hai.

export type UnitType = 'event' | 'plate';
export type Season = 'peak' | 'off';

/** Ek rate line: jaise "Catering (per plate)" 300 plate x Rs 500 */
export interface RateLine {
  item_name: string;
  unit_type: UnitType;
  quantity: number;
  unit_rate: number;
}

/** Rate card ka ek item (owner admin screen se badalta hai, hardcode nahi) */
export interface RateItem {
  id: string;
  name: string;
  unit_type: UnitType;
  peak_rate: number;
  off_rate: number;
}

export interface MoneyInput {
  lines: RateLine[];
  discount: number;      // rupees mein
  advance: number;       // booking ke waqt mili advance
  balancePaid: number;   // baad mein mila balance (jama)
}

export interface MoneyResult {
  subtotal: number;      // sab lines ka jod
  discount: number;
  total: number;         // subtotal - discount
  received: number;      // advance + balancePaid
  balance: number;       // total - received (baaki paisa)
  status: 'paid' | 'pending';
}

/** Galat input par ye error (Hinglish message ke saath) */
export class MoneyError extends Error {}

/** 2 decimal tak round (floating point ki galti se bachne ke liye) */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Ek line ka total = quantity x unit_rate */
export function lineTotal(line: RateLine): number {
  return round2(line.quantity * line.unit_rate);
}

/**
 * Aqal ki hadd. Isse badi quantity ya rakam aam taur par galti hoti hai - sabse aam galti:
 * rate quantity wale dabbe me likh dena (jaise 100000 x ₹2,30,000).
 * Database ki asli hadd: booking_lines.line_total numeric(12,2) = ₹9,99,99,999.99, aur
 * usse paar jaate hi database error deta hai jise owner ko samajh nahi aata.
 */
export const MAX_LINE_QTY = 20_000;          // ek line me itni quantity: garden booking me kabhi nahi
export const MAX_BOOKING_AMOUNT = 99_99_99_999; // ₹99,99,99,999 (~100 crore) - isse badi rakam galti hai

/** Indian style number (1,00,000) - message padhne me saaf lage. */
function inrNumber(n: number): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n);
}

/**
 * Ek line ki quantity/rakam itni badi hai ki save hi nahi ho sakti: saaf Hinglish message ke saath roko.
 * (Warna database numeric overflow deta hai aur screen par generic "Kuch gadbad hui" aata hai.)
 */
export function checkLineLimits(line: RateLine): void {
  if (!Number.isFinite(line.quantity) || line.quantity < 0) {
    throw new MoneyError(`${line.item_name} ki quantity sahi nahi hai`);
  }
  if (line.quantity > MAX_LINE_QTY) {
    throw new MoneyError(
      `${line.item_name}: quantity ${inrNumber(line.quantity)} bahut badi hai (ek line me ${inrNumber(MAX_LINE_QTY)} se zyada nahi). ` +
      'Pehla dabba quantity (kitne) ke liye hai, doosra rate (₹) ke liye - dono check karein.',
    );
  }
  const total = lineTotal(line);
  if (!Number.isFinite(total) || total > MAX_BOOKING_AMOUNT) {
    throw new MoneyError(
      `${line.item_name}: ${inrNumber(line.quantity)} x ₹${inrNumber(line.unit_rate)} = ₹${inrNumber(total)} - itni badi rakam save nahi ho sakti. ` +
      'Shayad rate quantity wale dabbe me likh gaya hai: pehla dabba quantity, doosra rate (₹).',
    );
  }
}

/**
 * Booking form ka season: SQL wale season_of() jaisa hi rule.
 * Peak season dates di hui hain to unke andar = peak, warna off;
 * koi peak season set nahi hai to Nov-Feb peak.
 */
export function seasonFor(dateISO: string, seasons: { start_date: string; end_date: string }[]): Season {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return 'off';
  if (seasons.length > 0) {
    return seasons.some((s) => dateISO >= s.start_date && dateISO <= s.end_date) ? 'peak' : 'off';
  }
  const month = Number(dateISO.slice(5, 7));
  return [11, 12, 1, 2].includes(month) ? 'peak' : 'off';
}

/** Season ke hisaab se item ka rate: peak ho to peak_rate, warna off_rate */
export function rateFor(item: RateItem, season: Season): number {
  return season === 'peak' ? item.peak_rate : item.off_rate;
}

/**
 * Booking form ka rate: owner ne rate box bhara ho to wahi rate, khaali ho to season rate.
 * Khaali string ya null = season rate. Galat value (NaN, negative, 1 crore se zyada) par MoneyError.
 */
export function resolveUnitRate(item: RateItem, season: Season, raw: string | null): number {
  const t = (raw ?? '').trim();
  if (t === '') return rateFor(item, season);
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > 99_99_999) {
    throw new MoneyError(`${item.name} ka rate sahi nahi hai`);
  }
  return round2(n);
}

/**
 * Booking ka poora hisaab.
 * - subtotal = sab lines ka jod
 * - total = subtotal - discount (discount subtotal se zyada nahi ho sakta)
 * - received = advance + balance jama
 * - balance = total - received (baaki paisa, kabhi negative nahi)
 * - status = 'paid' sirf tab jab total > 0 aur received >= total, warna 'pending'
 * Galat input par MoneyError.
 */
export function calcBooking(input: MoneyInput): MoneyResult {
  const { lines, discount, advance, balancePaid } = input;
  for (const n of [discount, advance, balancePaid]) {
    if (!Number.isFinite(n) || n < 0) {
      throw new MoneyError('Paise 0 ya usse zyada hone chahiye');
    }
  }
  for (const l of lines) checkLineLimits(l);
  const subtotal = round2(lines.reduce((sum, l) => sum + lineTotal(l), 0));
  if (subtotal > MAX_BOOKING_AMOUNT) {
    throw new MoneyError(
      `Kul rakam ₹${inrNumber(subtotal)} bahut badi hai. Quantity aur rate dono check karein: pehla dabba quantity, doosra rate (₹).`,
    );
  }
  if (discount > subtotal) {
    // subtotal 0 ka matlab: koi rate/quantity line nahi bani (ya sab rate 0 hai).
    // Tab "discount total se zyada" kehna galat lagta hai - asli baat saaf batao.
    throw new MoneyError(subtotal === 0
      ? 'Discount lagane se pehle rate aur quantity bharein - abhi kul rakam ₹0 hai'
      : 'Discount kul rate se zyada nahi ho sakta');
  }
  const total = round2(subtotal - discount);
  const received = round2(advance + balancePaid);
  if (received > total) {
    throw new MoneyError('Jama ki rakam total se zyada hai');
  }
  const balance = round2(total - received);
  return {
    subtotal,
    discount: round2(discount),
    total,
    received,
    balance,
    status: total > 0 && received >= total ? 'paid' : 'pending',
  };
}

/** Payment ki halat: kuch nahi aaya = pending, thoda aaya = partial, poora = paid. */
export type PayState = 'pending' | 'partial' | 'paid';

export function paymentState(total: number, received: number): PayState {
  if (!(total > 0)) return 'pending';
  if (received >= total) return 'paid';
  return received > 0 ? 'partial' : 'pending';
}

export const PAY_STATE_LABEL: Record<PayState, string> = { pending: 'Pending', partial: 'Partial', paid: 'Paid' };

/** Badge ka rang: pending laal, partial amber, paid hara */
export const PAY_STATE_CLASS: Record<PayState, string> = {
  pending: 'bg-red-100 text-red-800 border-red-300',
  partial: 'bg-amber-100 text-amber-900 border-amber-300',
  paid: 'bg-green-100 text-green-800 border-green-300',
};

/**
 * ₹0 wali booking chupchaap save na ho: owner ko ek baar confirm karna padta hai.
 * (Karan aam taur par rate card me rate 0 hona ya quantity khaali chhod dena hota hai.)
 */
export function needsZeroConfirm(subtotal: number, alreadyConfirmed: boolean): boolean {
  return round2(subtotal) === 0 && !alreadyConfirmed;
}
