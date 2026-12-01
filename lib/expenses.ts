// lib/expenses.ts — kharcha (expenses) ke categories aur jodne ke helpers.
// Category keys schema.sql ke check se MILNE chahiye (tests/expenses.test.ts ye pakka karta hai).

export const EXPENSE_CATEGORIES = [
  'decoration', 'catering', 'staff', 'light_tent', 'dj_sound', 'safai', 'maintenance', 'other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  decoration: 'Decoration (saj-sajja)',
  catering: 'Catering / khana',
  staff: 'Staff / mazdoor',
  light_tent: 'Light / tent',
  dj_sound: 'DJ / sound',
  safai: 'Safai / cleaning',
  maintenance: 'Maintenance / repair',
  other: 'Anyanya (other)',
};

export interface ExpenseRow {
  id: string;
  expense_date: string;
  category: string;
  description: string;
  amount: number;
}

/** Category key sahi hai ya nahi (form se aayi value pe) */
export function isExpenseCategory(v: string): v is ExpenseCategory {
  return (EXPENSE_CATEGORIES as readonly string[]).includes(v);
}

/** Expense rows ka total */
export function totalExpenses(rows: Pick<ExpenseRow, 'amount'>[]): number {
  return rows.reduce((s, r) => s + Number(r.amount), 0);
}

/** Category ke hisaab se jod (report cards ke liye), sabse bada pehle */
export function sumByCategory(rows: Pick<ExpenseRow, 'category' | 'amount'>[]): { category: string; total: number }[] {
  const map = new Map<string, number>();
  for (const r of rows) map.set(r.category, (map.get(r.category) ?? 0) + Number(r.amount));
  return [...map.entries()].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total);
}
