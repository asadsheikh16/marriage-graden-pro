// Expenses page — garden ka kharcha (OWNER ONLY). Staff ke direct URL par dashboard redirect.
// Month filter, category ka jod (expense_summary RPC), list aur delete.
import { redirect } from 'next/navigation';
import { requireGarden } from '@/lib/auth';
import { canSeeMoney } from '@/lib/roles';
import { formatINR, prettyDate, todayISO, monthRange } from '@/lib/format';
import { EXPENSE_CATEGORY_LABEL, type ExpenseRow } from '@/lib/expenses';
import { Flash } from '@/components/Flash';
import { SubmitButton } from '@/components/SubmitButton';
import { addExpense, deleteExpense } from './actions';

export default async function ExpensesPage({ params, searchParams }: {
  params: Promise<{ gardenId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const { gardenId: gid } = await params;
  const { sb, role } = await requireGarden(gid);
  if (!canSeeMoney(role)) redirect(`/g/${gid}`);

  // Month filter (YYYY-MM); default = abhi chalta mahina
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? '') ? sp.month! : todayISO().slice(0, 7);
  const { from, to } = monthRange(month);

  const [{ data: rows }, { data: summary, error: sumErr }] = await Promise.all([
    sb.from('expenses').select('id, expense_date, category, description, amount')
      .eq('garden_id', gid).gte('expense_date', from).lte('expense_date', to)
      .order('expense_date', { ascending: false }).order('created_at', { ascending: false }),
    sb.rpc('expense_summary', { p_garden: gid, p_from: from, p_to: to }),
  ]);
  const expenses = (rows ?? []) as ExpenseRow[];
  const monthTotal = expenses.reduce((s, r) => s + Number(r.amount), 0);

  return (
    <main className="space-y-4 p-4">
      <h1 className="text-xl font-bold text-navy">Kharcha (expenses)</h1>
      <Flash error={sp.error} ok={sp.saved === '1'} />

      <form method="GET" className="flex items-center gap-2">
        <label className="text-sm">Mahina: <input type="month" name="month" defaultValue={month} className="rounded border p-2" /></label>
        <button className="rounded border px-3 py-2 text-sm">Dikhao</button>
      </form>

      <section className="rounded-lg border bg-white p-4">
        <h2 className="font-semibold">Is mahine ka jod: {formatINR(monthTotal)}</h2>
        {sumErr && <p className="mt-1 text-xs text-red-700">Summary load nahi hui.</p>}
        <ul className="mt-2 space-y-1 text-sm">
          {((summary ?? []) as { category: string; entry_count: number; total: number }[]).map((s) => (
            <li key={s.category} className="flex justify-between">
              <span>{EXPENSE_CATEGORY_LABEL[s.category as keyof typeof EXPENSE_CATEGORY_LABEL] ?? s.category} ({s.entry_count})</span>
              <span className="font-semibold">{formatINR(Number(s.total))}</span>
            </li>
          ))}
        </ul>
      </section>

      <details className="rounded-lg border bg-white p-4" open={Boolean(sp.error) || undefined}>
        <summary className="cursor-pointer font-semibold">+ Naya kharcha</summary>
        <form action={addExpense.bind(null, gid)} className="mt-3 grid gap-3 md:grid-cols-2">
          <input type="date" name="expense_date" required defaultValue={todayISO()} aria-label="Kharcha ki date" className="rounded border p-3" />
          <select name="category" className="rounded border p-3">
            {Object.entries(EXPENSE_CATEGORY_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <input name="description" required minLength={2} placeholder="Kis cheez ka kharcha? *" className="rounded border p-3 md:col-span-2" />
          <input name="amount" inputMode="decimal" required placeholder="Amount (₹)" className="rounded border p-3" />
          <SubmitButton label="Kharcha save karein" className="rounded-lg bg-navy p-3 font-semibold text-white" />
        </form>
      </details>

      <ul className="divide-y rounded-lg border bg-white">
        {expenses.map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-2 p-3 text-sm">
            <div className="min-w-0">
              <div className="font-semibold">{e.description}</div>
              <div className="text-xs text-stone-600">
                {prettyDate(e.expense_date)} · {EXPENSE_CATEGORY_LABEL[e.category as keyof typeof EXPENSE_CATEGORY_LABEL] ?? e.category}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className="font-semibold">{formatINR(Number(e.amount))}</span>
              <form action={deleteExpense.bind(null, gid, e.id, month)}>
                <SubmitButton label="Hatao" pendingLabel="..." className="text-red-700 underline" />
              </form>
            </div>
          </li>
        ))}
      </ul>
      {expenses.length === 0 && <p className="text-sm text-stone-600">Is mahine koi kharcha nahi likha.</p>}
      <p className="text-xs text-stone-500">Kharcha sirf owner dekh sakta hai; staff ko ye page nahi milta.</p>
    </main>
  );
}
