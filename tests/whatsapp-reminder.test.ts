import { describe, it, expect } from 'vitest';
import { dueReminderText, dueReminderLink } from '../lib/whatsapp';

const base = { gardenName: 'Royal Garden', customerName: 'Ramesh', eventDate: '2027-02-10', slot: 'raat', balance: 40000 };

describe('due reminder', () => {
  it('Hinglish text has garden, customer, date, slot and baaki rakam', () => {
    const t = dueReminderText(base)!;
    expect(t).toContain('Royal Garden');
    expect(t).toContain('Ramesh');
    expect(t).toMatch(/40,000/);
    expect(t).toContain('Raat');
    expect(t).toContain('Namaste');
  });
  it('Hindi text is Devanagari with the amount', () => {
    const t = dueReminderText({ ...base, lang: 'hindi' })!;
    expect(t).toContain('नमस्ते Ramesh जी');
    expect(t).toContain('बाकी है');
    expect(t).toMatch(/40,000/);
    expect(t).toContain('Royal Garden');
  });
  it('no reminder when nothing is due', () => {
    expect(dueReminderText({ ...base, balance: 0 })).toBeNull();
    expect(dueReminderText({ ...base, balance: -5 })).toBeNull();
    expect(dueReminderLink('9876543210', { ...base, balance: 0 })).toBeNull();
  });
  it('link opens wa.me with 91 + number and the text encoded', () => {
    const u = dueReminderLink('98765 43210', base)!;
    expect(u.startsWith('https://wa.me/919876543210?text=')).toBe(true);
    expect(decodeURIComponent(u.split('?text=')[1])).toBe(dueReminderText(base));
  });
  it('Hindi link round-trips Unicode', () => {
    const u = dueReminderLink('9876543210', { ...base, lang: 'hindi' })!;
    expect(decodeURIComponent(u.split('?text=')[1])).toBe(dueReminderText({ ...base, lang: 'hindi' }));
  });
  it('bad phone gives no link', () => {
    expect(dueReminderLink('123', base)).toBeNull();
    expect(dueReminderLink('', base)).toBeNull();
  });
});
