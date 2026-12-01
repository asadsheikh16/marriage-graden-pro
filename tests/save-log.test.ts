import { describe, it, expect } from 'vitest';
import { safeDbErrorLog } from '../lib/errors';

describe('safeDbErrorLog (diagnostic log, no customer data)', () => {
  it('schema/function error: code + message', () => {
    expect(safeDbErrorLog({ code: 'PGRST202', message: 'Could not find the function public.save_booking(p_a) in the schema cache' }))
      .toEqual({ code: 'PGRST202', message: 'Could not find the function public.save_booking(p_a) in the schema cache' });
    expect(safeDbErrorLog({ code: '42703', message: 'column "x" does not exist' }).message).toContain('column');
  });
  it('data-bearing classes: only code (+constraint name), never message/hint/details', () => {
    const r = safeDbErrorLog({ code: '23505', message: 'duplicate key value violates unique constraint "one_per_slot"', ...({ details: 'Key (phone)=(9876543210) already exists', hint: 'x' } as object) });
    expect(r).toEqual({ code: '23505', constraint: 'one_per_slot' });
    expect(JSON.stringify(safeDbErrorLog({ code: 'P0001', message: 'Customer Ramesh 9876543210 problem' }))).not.toMatch(/Ramesh|9876/);
  });
  it('schema-class message: quoted values, emails, long numbers redacted', () => {
    const m = safeDbErrorLog({ code: '42883', message: "function f(text) does not exist near 'Ramesh Kumar' a@b.com 9876543210" }).message!;
    expect(m).not.toMatch(/Ramesh|a@b|9876/);
    expect(m).toContain('function f(text) does not exist');
  });
  it('missing error: code none', () => { expect(safeDbErrorLog(null)).toEqual({ code: 'none' }); });
});
