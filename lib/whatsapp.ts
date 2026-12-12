// lib/whatsapp.ts — WhatsApp wale links (receipt aur reminder). Koi API nahi, sirf wa.me link.
// Customer ko link bhejna owner ka kaam hai (link khud message bhejta nahi, sirf chat khulti hai).

import { formatINR, EVENT_LABEL, SLOT_LABEL, prettyDate } from './format';

/** Phone ko wa.me ke format mein: 91 + 10 digit. Galat ho to null. */
export function normalizeWaPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return '91' + digits;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

/** wa.me link, message pehle se bhara hua */
export function waLink(phone: string, text: string): string | null {
  const p = normalizeWaPhone(phone);
  if (!p) return null;
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

/**
 * Usi wa.me link se WhatsApp app ka link (whatsapp:// scheme): phone aur text bilkul wahi.
 * Phone par ye seedha app kholta hai, browser ka api.whatsapp.com page nahi.
 * wa.me ka link nahi ho to null (tab purana href hi chalta hai).
 */
export function waAppHref(webHref: string): string | null {
  const m = /^https:\/\/wa\.me\/(\d+)\?text=([\s\S]+)$/.exec(webHref);
  if (!m) return null;
  return `whatsapp://send?phone=${m[1]}&text=${m[2]}`;
}

export interface ReceiptInput {
  gardenName: string;
  customerName: string;
  eventType: string;
  eventDate: string;
  slot: string;
  total: number;
  received: number;
  balance: number;
  subtotal?: number;     // discount se pehle ka kul rate (dikhane ke liye)
  discount?: number;     // diya gaya discount (0 ya khaali = line nahi)
}

/** Advance receipt (Hinglish). Amount, date, slot sab saaf likhe hote hain. */
export function receiptText(i: ReceiptInput): string {
  const discount = i.discount ?? 0;
  return [
    `Namaste ${i.customerName} ji,`,
    `${i.gardenName} ki taraf se booking receipt:`,
    `Event: ${EVENT_LABEL[i.eventType] ?? i.eventType}`,
    `Date: ${prettyDate(i.eventDate)}`,
    `Slot: ${SLOT_LABEL[i.slot] ?? i.slot}`,
    ...(i.subtotal !== undefined ? [`Kul rate: ${formatINR(i.subtotal)}`] : []),
    ...(discount > 0 ? [`Discount: - ${formatINR(discount)}`] : []),
    `Kul rakam: ${formatINR(i.total)}`,
    `Abhi tak mila: ${formatINR(i.received)}`,
    `Baaki balance: ${formatINR(i.balance)}`,
    `Dhanyavaad! Kisi bhi sawal ke liye yahin message karein.`,
  ].join('\n');
}

export interface ReminderInput {
  gardenName: string;
  customerName: string;
  eventDate: string;
  slot: string;
  balance: number;
}

/** 2 din pehle ka reminder (Hinglish). Balance ho to yaad dilaata hai. */
export function reminderText(i: ReminderInput): string {
  const balanceLine = i.balance > 0
    ? `Baaki balance ${formatINR(i.balance)} hai, please time par jama karein.`
    : 'Aapka payment poora ho chuka hai.';
  return [
    `Namaste ${i.customerName} ji,`,
    `${i.gardenName} par aapka function ${prettyDate(i.eventDate)} ko hai (${SLOT_LABEL[i.slot] ?? i.slot}).`,
    balanceLine,
    'Kisi bhi tarah ki madad ke liye is chat par likhein. Dhanyavaad!',
  ].join('\n');
}

export type ReminderLang = 'hinglish' | 'hindi';

export interface DueReminderInput {
  gardenName: string;
  customerName: string;
  eventDate: string;
  slot: string;
  balance: number;
  lang?: ReminderLang;
}

/**
 * Baaki rakam ka reminder (payment due). Garden ka naam, function ki tareekh aur baaki rakam ke saath.
 * Hinglish (default) ya Hindi (Devanagari). Balance 0 ya kam ho to null: poora paisa mil chuka hai, reminder nahi banta.
 */
export function dueReminderText(i: DueReminderInput): string | null {
  if (!(i.balance > 0)) return null;
  const when = prettyDate(i.eventDate);
  const slot = SLOT_LABEL[i.slot] ?? i.slot;
  if (i.lang === 'hindi') {
    return [
      `नमस्ते ${i.customerName} जी,`,
      `${i.gardenName} की ओर से याद दिलाना चाहते हैं: आपके कार्यक्रम (${when}, ${slot}) का ${formatINR(i.balance)} बाकी है।`,
      'कृपया समय पर जमा कर दें। धन्यवाद!',
    ].join('\n');
  }
  return [
    `Namaste ${i.customerName} ji,`,
    `${i.gardenName} ki taraf se yaad dilana hai: aapke function (${when}, ${slot}) ka ${formatINR(i.balance)} baaki hai.`,
    'Kripya time par jama kar dein. Dhanyavaad!',
  ].join('\n');
}

/** Reminder ka wa.me link. Phone galat ya balance 0 ho to null (button nahi dikhta). */
export function dueReminderLink(phone: string, input: DueReminderInput): string | null {
  const text = dueReminderText(input);
  return text === null ? null : waLink(phone, text);
}
