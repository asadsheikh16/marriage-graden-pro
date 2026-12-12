import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveBooking } from '../app/g/[gardenId]/bookings/actions';
import { addPayment } from '../app/g/[gardenId]/bookings/[bookingId]/payment-actions';

const h = vi.hoisted(() => ({
  requireGarden: vi.fn(), rpc: vi.fn(), revalidatePath: vi.fn(),
  redirect: vi.fn((path: string): never => { throw new Error(`NEXT_REDIRECT:${path}`); }),
}));
vi.mock('next/navigation', () => ({ redirect: h.redirect }));
vi.mock('next/cache', () => ({ revalidatePath: h.revalidatePath }));
vi.mock('@/lib/auth', () => ({ requireGarden: h.requireGarden }));

const path = '/g/test-garden/bookings/test-booking';
const bookingForm = () => {
  const form = new FormData();
  for (const [key, val] of Object.entries({ customer_name: 'Test Customer', phone: '9000000002', event_type: 'engagement', event_date: '2027-03-16', slot: 'din', status: 'hold', qty_hall: '', rate_hall: '' })) form.set(key, val);
  return form;
};
const paymentForm = () => {
  const form = new FormData();
  for (const [key, val] of Object.entries({ amount: '50000', mode: 'cash', paid_on: '2026-12-10' })) form.set(key, val);
  return form;
};

beforeEach(() => {
  vi.clearAllMocks();
  // order() await bhi hota hai aur .limit() bhi chahiye (duplicate-payment guard ke liye)
  const orderResult = Object.assign(
    Promise.resolve({ data: [{ id: 'hall', name: 'Hall', unit_type: 'event', peak_rate: 0, off_rate: 0 }] }),
    { limit: vi.fn().mockResolvedValue({ data: [] }) },
  );
  const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
    order: vi.fn(() => orderResult),
    maybeSingle: vi.fn().mockResolvedValue({ data: { balance: 215000 } }),
  };
  h.requireGarden.mockResolvedValue({ role: 'owner', sb: { from: () => query, rpc: h.rpc } });
  h.rpc.mockImplementation(async (name: string) => ({ data: name === 'season_of' ? 'off' : 'test-booking', error: null }));
});

describe('booking server action', () => {
  it('redirects to the zero confirmation with inputs intact and no database save', async () => {
    await expect(saveBooking('test-garden', null, bookingForm())).rejects.toThrow('NEXT_REDIRECT:');
    const dest = new URL(h.redirect.mock.calls[0][0], 'https://fixture.invalid');
    expect(dest.searchParams.get('error')).toContain('Kul rakam ₹0 hai');
    expect(dest.searchParams.get('zero_ok')).toBe('1');
    expect(dest.searchParams.get('customer_name')).toBe('Test Customer');
    expect(dest.searchParams.get('rate_hall')).toBe('');
    expect(h.rpc.mock.calls.map(([name]) => name)).toEqual(['season_of']);
    expect(h.redirect).toHaveBeenCalledTimes(1);
  });

  it('saves a zero booking only after confirmation', async () => {
    const form = bookingForm();
    form.set('confirm_zero', '1');
    await expect(saveBooking('test-garden', null, form)).rejects.toThrow(`NEXT_REDIRECT:${path}?saved=1`);
    expect(h.rpc).toHaveBeenCalledWith('save_booking', expect.objectContaining({ p_lines: [], p_money: { discount: 0, advance: 0, balance_paid: 0 } }));
  });
});

describe('payment server action', () => {
  it('8 second ke andar bilkul same payment dobara aaye to dusri entry nahi banti', async () => {
    // Double tap: pehli payment abhi-abhi lagi hai (created_at ab)
    const q = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      order: vi.fn(() => Object.assign(Promise.resolve({ data: [] }), {
        limit: vi.fn().mockResolvedValue({ data: [{ id: 'p1', created_at: new Date().toISOString() }] }),
      })),
      maybeSingle: vi.fn().mockResolvedValue({ data: { balance: 215000 } }),
    };
    h.requireGarden.mockResolvedValue({ role: 'owner', sb: { from: () => q, rpc: h.rpc } });
    await expect(addPayment('test-garden', 'test-booking', paymentForm())).rejects.toThrow(`NEXT_REDIRECT:${path}?saved=1#ledger`);
    expect(h.rpc).not.toHaveBeenCalled();   // dobara add_payment nahi chala
  });

  it('invalidates the booking route after the payment saves and before redirect', async () => {
    await expect(addPayment('test-garden', 'test-booking', paymentForm())).rejects.toThrow(`NEXT_REDIRECT:${path}?saved=1#ledger`);
    expect(h.rpc).toHaveBeenCalledWith('add_payment', expect.objectContaining({ p_amount: 50000 }));
    expect(h.revalidatePath).toHaveBeenCalledWith(path);
    expect(h.rpc.mock.invocationCallOrder[0]).toBeLessThan(h.revalidatePath.mock.invocationCallOrder[0]);
    expect(h.revalidatePath.mock.invocationCallOrder[0]).toBeLessThan(h.redirect.mock.invocationCallOrder[0]);
  });

  it('does not invalidate on a rejected payment', async () => {
    const form = paymentForm();
    form.set('amount', '500000');
    await expect(addPayment('test-garden', 'test-booking', form)).rejects.toThrow('NEXT_REDIRECT:');
    expect(h.rpc).not.toHaveBeenCalled();
    expect(h.revalidatePath).not.toHaveBeenCalled();
  });
});

describe('booking server action — quantity/rakam ki hadd', () => {
  it('absurd quantity par saaf message aur database tak baat nahi jaati', async () => {
    const form = bookingForm();
    form.set('qty_hall', '100000');
    form.set('rate_hall', '230000');
    await expect(saveBooking('test-garden', null, form)).rejects.toThrow('NEXT_REDIRECT:');
    const dest = new URL(h.redirect.mock.calls[0][0], 'https://fixture.invalid');
    expect(dest.searchParams.get('error')).toContain('bahut badi');
    expect(dest.searchParams.get('error')).not.toContain('Kuch gadbad hui');
    // qty_/rate_ wapas bheje gaye taaki owner sudhaar sake
    expect(dest.searchParams.get('qty_hall')).toBe('100000');
    expect(dest.searchParams.get('rate_hall')).toBe('230000');
    expect(h.rpc.mock.calls.map(([name]) => name)).not.toContain('save_booking');
  });

  it('database numeric overflow (22003) par generic message nahi, saaf message', async () => {
    h.rpc.mockImplementation(async (name: string) => name === 'season_of'
      ? { data: 'off', error: null }
      : { data: null, error: { code: '22003', message: 'numeric field overflow' } });
    const form = bookingForm();
    form.set('qty_hall', '1');
    form.set('rate_hall', '100000');
    await expect(saveBooking('test-garden', null, form)).rejects.toThrow('NEXT_REDIRECT:');
    const dest = new URL(h.redirect.mock.calls[0][0], 'https://fixture.invalid');
    expect(dest.searchParams.get('error')).toContain('bahut badi');
    expect(dest.searchParams.get('error')).not.toContain('Kuch gadbad hui');
  });
});

describe('booking save ke saath advance', () => {
  it('advance likha ho to booking save hone ke baad ledger me ek payment banti hai', async () => {
    const form = bookingForm();
    form.set('qty_hall', '1');
    form.set('rate_hall', '100000');
    form.set('advance_now', '25000');
    await expect(saveBooking('test-garden', null, form)).rejects.toThrow('NEXT_REDIRECT:');
    const names = h.rpc.mock.calls.map(([n]) => n);
    expect(names).toContain('save_booking');
    expect(names).toContain('add_payment');
    const pay = h.rpc.mock.calls.find(([n]) => n === 'add_payment')![1];
    expect(pay.p_amount).toBe(25000);
    expect(pay.p_mode).toBe('cash');
  });
  it('advance khaali ho to koi extra payment nahi', async () => {
    const form = bookingForm();
    form.set('qty_hall', '1');
    form.set('rate_hall', '100000');
    await expect(saveBooking('test-garden', null, form)).rejects.toThrow('NEXT_REDIRECT:');
    expect(h.rpc.mock.calls.map(([n]) => n)).not.toContain('add_payment');
  });
});
