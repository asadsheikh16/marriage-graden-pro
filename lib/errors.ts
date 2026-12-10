// lib/errors.ts — database ki technical error ko Hinglish message mein badalna.
// Client ko raw error (jaise SQLSTATE) kabhi nahi dikhna chahiye.

import { DOUBLE_BOOKING_MESSAGE } from './slots';

export interface DbErrorLike {
  code?: string | null;
  message?: string | null;
}

export function friendlyDbError(err: DbErrorLike | null | undefined): string {
  if (!err) return 'Kuch gadbad hui, phir se try karein.';
  const msg = err.message ?? '';

  // 23505 = unique violation. Hamara double-booking trigger isi code se rokta hai.
  if (err.code === '23505') {
    if (msg.includes(DOUBLE_BOOKING_MESSAGE)) {
      return `${DOUBLE_BOOKING_MESSAGE}. Dusri date ya slot chuniye.`;
    }
    return 'Ye record pehle se hai.';
  }
  // 23514 = check constraint: paisa ya discount galat
  if (err.code === '23514') {
    return 'Paise ka hisaab galat hai (discount ya jama total se zyada hai). Check karke phir save karein.';
  }
  // 22003 = numeric out of range: quantity x rate itni badi ki database ki hadd paar.
  // (Form pehle hi rok deta hai; ye database se aane wale case ke liye hai.)
  if (err.code === '22003') {
    return 'Quantity ya rate bahut badi hai - rakam database ki hadd se zyada ho gayi. Pehla dabba quantity (kitne), doosra rate (₹) - dono check karein.';
  }
  // 42501 = permission / RLS. Staff ne owner wala kaam kiya.
  if (err.code === '42501') {
    return 'Aapko ye kaam karne ki permission nahi hai. Owner se poochhiye.';
  }
  if (err.code === 'P0002' || msg.includes('NOT_FOUND')) {
    return 'Ye booking nahi mili. Page refresh karke dekhiye.';
  }
  return 'Kuch gadbad hui, thodi der baad phir try karein.';
}

/**
 * Sirf diagnostic: asli DB error server log (Vercel Runtime Logs) ke liye, customer data ke bina.
 * Message sirf schema/function wale errors (PGRST*, 42*) ka, jin mein data nahi hota; baaki par sirf code
 * aur constraint ka naam. hint/details kabhi nahi (unmein values aa sakti hain). Screen par kuch nahi badalta.
 */
export function safeDbErrorLog(e: { code?: string; message?: string } | null | undefined): Record<string, string> {
  const code = e?.code ?? 'none';
  const msg = e?.message ?? '';
  const out: Record<string, string> = { code };
  if (/^(PGRST|42)/.test(code)) {
    // Sirf identifiers: '...' wala text aur lambe number/email jaise dynamic hisse hata do
    out.message = msg
      .replace(/'[^']*'/g, "'?'")
      .replace(/[\w.+-]+@[\w.-]+/g, '?')
      .replace(/\d{4,}/g, '?')
      .slice(0, 200);
  }
  const constraint = /constraint "([A-Za-z0-9_]+)"/.exec(msg)?.[1];
  if (constraint) out.constraint = constraint;
  return out;
}
