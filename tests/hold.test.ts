// Hold expiry (lib/hold.ts) aur hold_until form parsing (lib/form.ts) ke tests.
import { describe, it, expect } from 'vitest';
import { holdState, todayIST, HOLD_EXPIRED_LABEL } from '../lib/hold';
import { parseBookingForm } from '../lib/form';

function fd(entries: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

const base = {
  customer_name: 'Test Customer',
  phone: '9876543210',
  event_type: 'shaadi',
  event_date: '2027-02-10',
  slot: 'din',
  guests: '100',
};

describe('todayIST', () => {
  it('IST mein sahi date deta hai (UTC ke peechhe/aage nahi)', () => {
    // 2027-01-15 18:30 UTC = 2027-01-16 00:00 IST
    expect(todayIST(new Date('2027-01-15T18:30:00Z'))).toBe('2027-01-16');
    // 2027-01-15 18:29 UTC = abhi bhi 15 Jan IST
    expect(todayIST(new Date('2027-01-15T18:29:59Z'))).toBe('2027-01-15');
  });
});

describe('holdState', () => {
  it('confirmed ya cancelled booking hold nahi hoti', () => {
    expect(holdState('confirmed', '2020-01-01', '2027-01-15')).toBe(null);
    expect(holdState('cancelled', null, '2027-01-15')).toBe(null);
  });
  it('bina hold_until ke hold hamesha active', () => {
    expect(holdState('hold', null, '2027-01-15')).toBe('active');
    expect(holdState('hold', undefined, '2027-01-15')).toBe('active');
  });
  it('aakhri date aaj hai to abhi active, kal se expired', () => {
    expect(holdState('hold', '2027-01-15', '2027-01-15')).toBe('active');
    expect(holdState('hold', '2027-01-15', '2027-01-16')).toBe('expired');
  });
  it('aane wali date par active, purani date par expired', () => {
    expect(holdState('hold', '2027-02-01', '2027-01-15')).toBe('active');
    expect(holdState('hold', '2027-01-01', '2027-01-15')).toBe('expired');
  });
  it('label ka naam stable hai', () => {
    expect(HOLD_EXPIRED_LABEL).toBe('HOLD EXPIRED');
  });
});

describe('parseBookingForm — hold_until', () => {
  it('hold + sahi date -> hold_until save hota hai', () => {
    const r = parseBookingForm(fd({ ...base, status: 'hold', hold_until: '2027-01-20' }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.hold_until).toBe('2027-01-20');
  });
  it('hold + khaali date -> hold_until null (kabhi expire nahi)', () => {
    const r = parseBookingForm(fd({ ...base, status: 'hold', hold_until: '' }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.hold_until).toBe(null);
  });
  it('hold + gadbad date -> error', () => {
    const r = parseBookingForm(fd({ ...base, status: 'hold', hold_until: '20-01-2027' }));
    expect(r.ok).toBe(false);
  });
  it('confirmed booking par hold_until hamesha null (chahe form me kuch bhi ho)', () => {
    const r = parseBookingForm(fd({ ...base, status: 'confirmed', hold_until: '2027-01-20' }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.hold_until).toBe(null);
  });
});
