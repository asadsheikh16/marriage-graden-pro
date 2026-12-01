// lib/hold.ts — Hold (tentative booking) ki expiry ka hisaab.
//
// Rule (simple rakha gaya hai):
// - Hold ke saath owner ek "aakhri date" (hold_until) de sakta hai.
// - Us date tak hold ACTIVE hai. Agle din se hold EXPIRED maana jaata hai.
// - Expired hold ka data DELETE nahi hota. Owner use confirm ya cancel karta hai.
// - Hold (active ya expired) kabhi bhi confirmed booking ko block nahi karta
//   (double-booking guard ka rule pehle se yehi hai).

export type HoldState = 'active' | 'expired';

/** Aaj ki date IST (Asia/Kolkata) mein, YYYY-MM-DD format mein. */
export function todayIST(now: Date = new Date()): string {
  // UTC time ko 5:30 ghante aage karke uske UTC parts padhna = IST wall clock.
  // Ye har timezone mein same jawab deta hai (server US mein ho ya India mein).
  return new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 10);
}

/**
 * Booking ki hold-sthiti batao.
 * - status 'hold' nahi hai  -> null (ye booking hold hi nahi hai)
 * - hold_until khaali hai   -> 'active' (aakhri date ke bina hold kabhi expire nahi hota)
 * - hold_until aaj ya aage  -> 'active' (aakhri din tak hold chalta hai)
 * - hold_until beet chuki   -> 'expired'
 */
export function holdState(
  status: string,
  holdUntil: string | null | undefined,
  today: string = todayIST(),
): HoldState | null {
  if (status !== 'hold') return null;
  if (!holdUntil) return 'active';
  return holdUntil < today ? 'expired' : 'active';
}

export const HOLD_EXPIRED_LABEL = 'HOLD EXPIRED';
