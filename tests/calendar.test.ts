import { describe, it, expect } from 'vitest';
import { summarizeDays, dayStatus, shortFunctionLabel, MAX_ITEMS_PER_DAY } from '../lib/calendar';

const r = (event_date: string, slot: string, status: string, event_type = 'shaadi', customer_name = 'A') => ({ event_date, slot, status, event_type, customer_name });

describe('calendar day boxes', () => {
  it('empty month: every day is free', () => {
    const m = summarizeDays([]);
    expect(dayStatus(m, '2026-12-05')).toBe('free');
  });
  it('confirmed day is booked with function name and slot', () => {
    const m = summarizeDays([r('2026-12-12', 'raat', 'confirmed')]);
    expect(dayStatus(m, '2026-12-12')).toBe('booked');
    expect(m.get('2026-12-12')!.items[0].text).toBe('Shaadi');
    expect(m.get('2026-12-12')!.items[0].label).toBe('A, Shaadi · Raat');
  });
  it('hold only day is hold, item marked hold, label says hold', () => {
    const m = summarizeDays([r('2026-12-13', 'din', 'hold', 'reception')]);
    expect(dayStatus(m, '2026-12-13')).toBe('hold');
    expect(m.get('2026-12-13')!.items[0].text).toBe('Recep.');
    expect(m.get('2026-12-13')!.items[0].status).toBe('hold');
    expect(m.get('2026-12-13')!.items[0].label).toContain('(hold)');
  });
  it('confirmed beats hold on the same day, confirmed listed first', () => {
    const m = summarizeDays([r('2026-12-14', 'din', 'hold'), r('2026-12-14', 'raat', 'confirmed', 'reception')]);
    const d = m.get('2026-12-14')!;
    expect(d.status).toBe('booked');
    expect(d.items[0].status).toBe('confirmed');
    expect(d.items[1].status).toBe('hold');
  });
  it('cancelled is ignored (free)', () => {
    expect(dayStatus(summarizeDays([r('2026-12-15', 'full', 'cancelled')]), '2026-12-15')).toBe('free');
  });
  it('more than the box limit shows +N', () => {
    const m = summarizeDays([r('2026-12-16', 'din', 'confirmed'), r('2026-12-16', 'raat', 'confirmed'), r('2026-12-16', 'full', 'hold')]);
    const d = m.get('2026-12-16')!;
    expect(d.items.length).toBe(MAX_ITEMS_PER_DAY);
    expect(d.extra).toBe(1);
  });
  it('long type name is shortened, unknown type falls back', () => {
    expect(shortFunctionLabel('birthday_other')).toBe('Bday');
    expect(shortFunctionLabel('reception')).toBe('Recep.');
    expect(shortFunctionLabel('engagement')).toBe('Sagai');
    expect(shortFunctionLabel(null)).toBe('Booking');
    expect(shortFunctionLabel('weird')).toBe('weird');
  });
  it('aria label carries customer name', () => {
    const m = summarizeDays([r('2026-12-17', 'din', 'confirmed', 'tilak', 'Ramesh')]);
    expect(m.get('2026-12-17')!.items[0].label).toBe('Ramesh, Tilak · Din');
  });
});
