// lib/calendar.ts — calendar ke din-box ka hisaab (pure, test ho sakta hai).
// Har din: status (booked > hold > free) aur box mein dikhne wali chhoti lines (function ka naam + slot).
// Cancelled booking yahan aati hi nahi (page query .neq('status','cancelled') karti hai), phir bhi yahan bhi skip hoti hai.
import { functionTypeLabel } from './function-types';

export interface CalRow { id?: string; event_date: string; slot: string; status: string; customer_name?: string | null; event_type?: string | null }
export type DayStatus = 'booked' | 'hold' | 'free';
export interface DayItem { text: string; status: 'confirmed' | 'hold'; label: string }
export interface DaySummary { status: DayStatus; items: DayItem[]; extra: number }

const SHORT_SLOT: Record<string, string> = { din: 'Din', raat: 'Raat', full: 'Full day' };
// Box chhota hai, isliye lamba naam chhota karte hain (asli naam lib/function-types.ts mein hi rehta hai).
const SHORT_TYPE: Record<string, string> = { birthday_other: 'Bday', reception: 'Recep.', engagement: 'Sagai' };

export function shortFunctionLabel(type: string | null | undefined): string {
  if (!type) return 'Booking';
  return SHORT_TYPE[type] ?? functionTypeLabel(type);
}

export const MAX_ITEMS_PER_DAY = 2;

export function summarizeDays(rows: CalRow[]): Map<string, DaySummary> {
  const byDate = new Map<string, CalRow[]>();
  for (const r of rows) {
    if (r.status !== 'confirmed' && r.status !== 'hold') continue;
    byDate.set(r.event_date, [...(byDate.get(r.event_date) ?? []), r]);
  }
  const out = new Map<string, DaySummary>();
  for (const [date, list] of byDate) {
    // confirmed pehle, phir hold; barabar par din pehle, phir raat
    const order = (r: CalRow) => (r.status === 'confirmed' ? 0 : 1) * 10 + (r.slot === 'din' ? 0 : r.slot === 'raat' ? 1 : 2);
    const sorted = [...list].sort((a, b) => order(a) - order(b));
    const items = sorted.map((r): DayItem => {
      const name = shortFunctionLabel(r.event_type);
      const base = `${name} · ${SHORT_SLOT[r.slot] ?? r.slot}`;
      const status = r.status === 'hold' ? 'hold' : 'confirmed';
      // Box chhota hai (mobile par ~45px): text mein sirf function ka naam; slot aur hold ka rang/label aria aur din ke haal mein.
      return { text: name, status, label: `${r.customer_name ? r.customer_name + ', ' : ''}${base}${status === 'hold' ? ' (hold)' : ''}` };
    });
    out.set(date, {
      status: sorted.some((r) => r.status === 'confirmed') ? 'booked' : 'hold',
      items: items.slice(0, MAX_ITEMS_PER_DAY),
      extra: Math.max(0, items.length - MAX_ITEMS_PER_DAY),
    });
  }
  return out;
}

export function dayStatus(map: Map<string, DaySummary>, date: string): DayStatus {
  return map.get(date)?.status ?? 'free';
}

export const STATUS_TEXT: Record<DayStatus, string> = { booked: 'booked', hold: 'hold', free: 'khaali' };
