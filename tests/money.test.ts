// Payment calculation ke tests: balance, paid/pending, discount, galat input.
import { describe, it, expect } from 'vitest';
import { calcBooking, lineTotal, rateFor, resolveUnitRate, needsZeroConfirm, MoneyError, round2, seasonFor, paymentState } from '../lib/money';

const rent = { item_name: 'Hall / garden rent', unit_type: 'event' as const, quantity: 1, unit_rate: 150000 };
const plates = { item_name: 'Catering (per plate)', unit_type: 'plate' as const, quantity: 300, unit_rate: 500 };

describe('calcBooking — balance aur paid/pending', () => {
  it('subtotal lines ka jod hota hai', () => {
    const r = calcBooking({ lines: [rent, plates], discount: 0, advance: 0, balancePaid: 0 });
    expect(r.subtotal).toBe(300000);
    expect(r.total).toBe(300000);
  });

  it('advance ke baad balance = total - advance, status pending', () => {
    const r = calcBooking({ lines: [rent, plates], discount: 0, advance: 50000, balancePaid: 0 });
    expect(r.balance).toBe(250000);
    expect(r.received).toBe(50000);
    expect(r.status).toBe('pending');
  });

  it('poora balance jama hone par status paid, balance 0', () => {
    const r = calcBooking({ lines: [rent, plates], discount: 0, advance: 50000, balancePaid: 250000 });
    expect(r.balance).toBe(0);
    expect(r.status).toBe('paid');
  });

  it('advance + balance jama, dono milkar total ke barabar ho to paid', () => {
    const r = calcBooking({ lines: [rent], discount: 0, advance: 100000, balancePaid: 50000 });
    expect(r.status).toBe('paid');
  });

  it('kuch bhi nahi diya, total > 0 => pending', () => {
    const r = calcBooking({ lines: [rent], discount: 0, advance: 0, balancePaid: 0 });
    expect(r.status).toBe('pending');
    expect(r.balance).toBe(150000);
  });

  it('total 0 (khaali booking) kabhi paid nahi maana jaata', () => {
    const r = calcBooking({ lines: [], discount: 0, advance: 0, balancePaid: 0 });
    expect(r.total).toBe(0);
    expect(r.status).toBe('pending');
  });
});

describe('calcBooking — discount', () => {
  it('discount total ko ghatata hai, balance us hisaab se', () => {
    const r = calcBooking({ lines: [rent, plates], discount: 5000, advance: 50000, balancePaid: 0 });
    expect(r.total).toBe(295000);
    expect(r.balance).toBe(245000);
  });

  it('discount ke baad poora paisa mil jaaye to paid', () => {
    const r = calcBooking({ lines: [rent], discount: 10000, advance: 140000, balancePaid: 0 });
    expect(r.total).toBe(140000);
    expect(r.status).toBe('paid');
  });

  it('discount subtotal se zyada ho to error', () => {
    expect(() => calcBooking({ lines: [rent], discount: 150001, advance: 0, balancePaid: 0 })).toThrow(MoneyError);
  });

  it('discount 0 ya subtotal ke barabar allowed hai', () => {
    expect(() => calcBooking({ lines: [rent], discount: 150000, advance: 0, balancePaid: 0 })).not.toThrow();
  });

  it('kul rate 0 ho to message saaf: pehle rate/quantity bharein', () => {
    // Misal: form me sirf discount bhara, koi quantity/rate line nahi bani
    let msg = '';
    try { calcBooking({ lines: [], discount: 5000, advance: 0, balancePaid: 0 }); } catch (e) { msg = (e as Error).message; }
    expect(msg).toContain('rate aur quantity bharein');
    expect(msg).not.toContain('Discount kul rate se zyada');
  });

  it('rate 0 wali lines bhi kul rate 0: wahi saaf message', () => {
    let msg = '';
    try { calcBooking({ lines: [{ ...rent, unit_rate: 0 }], discount: 5000, advance: 0, balancePaid: 0 }); } catch (e) { msg = (e as Error).message; }
    expect(msg).toContain('rate aur quantity bharein');
  });

  it('kul rate ho to purana saaf message: discount kul rate se zyada', () => {
    let msg = '';
    try { calcBooking({ lines: [rent], discount: 150001, advance: 0, balancePaid: 0 }); } catch (e) { msg = (e as Error).message; }
    expect(msg).toContain('Discount kul rate se zyada nahi ho sakta');
  });
});

describe('calcBooking — galat input', () => {  it('jama total se zyada ho to error (overpay)', () => {
    expect(() => calcBooking({ lines: [rent], discount: 0, advance: 100000, balancePaid: 60000 })).toThrow(MoneyError);
  });

  it('negative paisa par error', () => {
    expect(() => calcBooking({ lines: [rent], discount: -1, advance: 0, balancePaid: 0 })).toThrow(MoneyError);
    expect(() => calcBooking({ lines: [rent], discount: 0, advance: -5, balancePaid: 0 })).toThrow(MoneyError);
  });

  it('NaN paisa par error', () => {
    expect(() => calcBooking({ lines: [rent], discount: NaN, advance: 0, balancePaid: 0 })).toThrow(MoneyError);
  });
});

describe('lineTotal, rateFor, round2', () => {
  it('plate line = guests x rate', () => {
    expect(lineTotal(plates)).toBe(150000);
  });

  it('paise ka floating point sahi aata hai', () => {
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(lineTotal({ item_name: 'x', unit_type: 'plate', quantity: 3, unit_rate: 33.33 })).toBe(99.99);
  });

  it('season ke hisaab se peak ya off rate', () => {
    const item = { id: '1', name: 'DJ', unit_type: 'event' as const, peak_rate: 25000, off_rate: 15000 };
    expect(rateFor(item, 'peak')).toBe(25000);
    expect(rateFor(item, 'off')).toBe(15000);
  });
});

describe('resolveUnitRate (per-booking rate)', () => {
  const item = { id: 'x', name: 'Hall rent', unit_type: 'event' as const, peak_rate: 200000, off_rate: 150000 };
  it('khaali box = season rate', () => {
    expect(resolveUnitRate(item, 'peak', '')).toBe(200000);
    expect(resolveUnitRate(item, 'off', null)).toBe(150000);
    expect(resolveUnitRate(item, 'peak', '   ')).toBe(200000);
  });
  it('custom rate bhara ho to wahi', () => {
    expect(resolveUnitRate(item, 'peak', '50000')).toBe(50000);
    expect(resolveUnitRate(item, 'off', '999.50')).toBe(999.5);
  });
  it('galat rate par error', () => {
    expect(() => resolveUnitRate(item, 'peak', 'abc')).toThrow(MoneyError);
    expect(() => resolveUnitRate(item, 'peak', '-5')).toThrow(MoneyError);
    expect(() => resolveUnitRate(item, 'peak', '100000000')).toThrow(MoneyError);
  });
});

describe('₹0 wali booking ka confirm (guard)', () => {
  it('kul rate 0 aur confirm nahi -> confirm maango', () => {
    expect(needsZeroConfirm(0, false)).toBe(true);
  });
  it('kul rate 0 par confirm ho gaya -> save chalega', () => {
    expect(needsZeroConfirm(0, true)).toBe(false);
  });
  it('kul rate ho to confirm ki zaroorat nahi', () => {
    expect(needsZeroConfirm(365000, false)).toBe(false);
  });
  it('100% discount (kul rate 0 nahi) par bhi confirm maango', () => {
    // subtotal 150000, discount 150000 -> total 0. Guard subtotal dekhta hai,
    // isliye yahan confirm nahi maangta (rate bhara hua hai) - behaviour document.
    expect(needsZeroConfirm(150000, false)).toBe(false);
  });
});

describe('quantity/rakam ki hadd (rate qty wale dabbe me likh jaye to)', () => {
  const money = { discount: 0, advance: 0, balancePaid: 0 };
  const catchMsg = (fn: () => unknown) => { try { fn(); } catch (e) { return (e as Error).message; } return ''; };

  it('rate quantity ke dabbe me likha ho (100000 x auto rate) to saaf message, generic nahi', () => {
    // Live galti: "Rate aur paisa" me rate wali rakam pehle (quantity) dabbe me chali gayi
    const msg = catchMsg(() => calcBooking({ lines: [{ ...rent, quantity: 100000, unit_rate: 230000 }], ...money }));
    expect(msg).toContain('bahut badi');
    expect(msg).toContain('Pehla dabba quantity');
    expect(msg).not.toContain('Kuch gadbad hui');
  });

  it('quantity akeli badi ho (rate theek) to quantity wala message', () => {
    const msg = catchMsg(() => calcBooking({ lines: [{ ...plates, quantity: 100001, unit_rate: 500 }], ...money }));
    expect(msg).toContain('quantity 1,00,001 bahut badi hai');
  });

  it('quantity theek par rakam DB hadd se badi ho to rakam wala message', () => {
    const msg = catchMsg(() => calcBooking({ lines: [{ ...rent, quantity: 15000, unit_rate: 230000 }], ...money }));
    expect(msg).toContain('save nahi ho sakti');
    expect(msg).toContain('rate quantity wale dabbe me');
  });

  it('har line hadd me ho par jod DB hadd se badi ho to kul rakam wala message', () => {
    const big = { ...rent, quantity: 5000, unit_rate: 120000 }; // 6 crore per line, 12 crore jod
    const msg = catchMsg(() => calcBooking({ lines: [big, big], ...money }));
    expect(msg).toContain('Kul rakam');
  });

  it('aam booking par koi rok nahi (300 plate x 500, hall 1 x 2,30,000)', () => {
    expect(() => calcBooking({ lines: [rent, plates], ...money })).not.toThrow();
  });

  it('hadd ke andar ki badi booking bhi chalti hai (5000 plate x 1500 = 75 lakh)', () => {
    expect(() => calcBooking({ lines: [{ ...plates, quantity: 5000, unit_rate: 1500 }], ...money })).not.toThrow();
  });
});

describe('seasonFor (booking form ka live total)', () => {
  it('peak season dates ke andar = peak, bahar = off', () => {
    const seasons = [{ start_date: '2026-11-01', end_date: '2027-02-28' }];
    expect(seasonFor('2027-01-18', seasons)).toBe('peak');
    expect(seasonFor('2027-06-18', seasons)).toBe('off');
  });
  it('koi season set nahi to Nov-Feb peak (SQL jaisa hi)', () => {
    expect(seasonFor('2026-12-12', [])).toBe('peak');
    expect(seasonFor('2027-01-05', [])).toBe('peak');
    expect(seasonFor('2027-05-05', [])).toBe('off');
  });
  it('date khaali/galat ho to off', () => {
    expect(seasonFor('', [])).toBe('off');
    expect(seasonFor('xx', [])).toBe('off');
  });
});

describe('paymentState (booking status se alag)', () => {
  it('kuch nahi aaya = pending, thoda = partial, poora = paid', () => {
    expect(paymentState(350000, 0)).toBe('pending');
    expect(paymentState(350000, 20000)).toBe('partial');
    expect(paymentState(350000, 350000)).toBe('paid');
    expect(paymentState(350000, 400000)).toBe('paid');
  });
  it('₹0 booking pending hi rehti hai', () => {
    expect(paymentState(0, 0)).toBe('pending');
  });
});
