// tests/expenses.test.ts — lib/expenses.ts ke unit tests.
// Sabse zaroori: category keys schema.sql ke check list se MILNE chahiye,
// warna app accept kare aur database reject kare.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABEL, isExpenseCategory, totalExpenses, sumByCategory } from '../lib/expenses';

describe('expense categories', () => {
  it('har category ka label hai', () => {
    for (const c of EXPENSE_CATEGORIES) expect(EXPENSE_CATEGORY_LABEL[c]).toBeTruthy();
  });

  it('isExpenseCategory sahi/galat pehchanta hai', () => {
    expect(isExpenseCategory('catering')).toBe(true);
    expect(isExpenseCategory('hacking')).toBe(false);
    expect(isExpenseCategory('')).toBe(false);
  });

  it('schema.sql ke check mein yahi categories hain (app aur DB sync)', () => {
    const schema = readFileSync(join(__dirname, '..', 'schema.sql'), 'utf8');
    const m = schema.match(/category\s+text not null default 'other'\s*check \(category in \(([^)]+)\)\)/);
    expect(m).toBeTruthy();
    const dbList = m![1].split(',').map((s) => s.trim().replace(/'/g, ''));
    expect([...dbList].sort()).toEqual([...EXPENSE_CATEGORIES].sort());
  });

  it('migrations/004 mein bhi wahi categories hain', () => {
    const mig = readFileSync(join(__dirname, '..', 'migrations', '004_expenses.sql'), 'utf8');
    for (const c of EXPENSE_CATEGORIES) expect(mig).toContain(`'${c}'`);
  });
});

describe('expense totals', () => {
  it('totalExpenses sahi jod deta hai', () => {
    expect(totalExpenses([{ amount: 100 }, { amount: 250.5 }])).toBeCloseTo(350.5);
    expect(totalExpenses([])).toBe(0);
  });

  it('sumByCategory category ke hisaab se jodta hai, bada pehle', () => {
    const out = sumByCategory([
      { category: 'catering', amount: 100 },
      { category: 'staff', amount: 500 },
      { category: 'catering', amount: 50 },
    ]);
    expect(out).toEqual([
      { category: 'staff', total: 500 },
      { category: 'catering', total: 150 },
    ]);
  });
});
