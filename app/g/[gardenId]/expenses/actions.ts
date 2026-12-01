'use server';

// Expenses actions — kharcha likhna aur hatana. DONO sirf owner (canSeeMoney).
// Asli rokthaam RLS (expenses_owner_all) mein hai; role check UI ke liye hai.
import { redirect } from 'next/navigation';
import { requireGarden } from '@/lib/auth';
import { canSeeMoney } from '@/lib/roles';
import { parseNumber } from '@/lib/form';
import { isExpenseCategory } from '@/lib/expenses';
import { friendlyDbError } from '@/lib/errors';

/** Naya kharcha likho (sirf owner) */
export async function addExpense(gardenId: string, fd: FormData) {
  const { sb, role, userId } = await requireGarden(gardenId);
  const back = `/g/${gardenId}/expenses`;
  if (!canSeeMoney(role)) redirect(`/g/${gardenId}`);

  const description = String(fd.get('description') ?? '').trim();
  if (description.length < 2) return redirect(`${back}?error=${encodeURIComponent('Kharcha kis cheez ka hai, likhein')}`);

  const amount = parseNumber(fd.get('amount'));
  if (Number.isNaN(amount) || amount <= 0) return redirect(`${back}?error=${encodeURIComponent('Amount sahi number mein likhein (0 se zyada)')}`);

  const date = String(fd.get('expense_date') ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
    return redirect(`${back}?error=${encodeURIComponent('Date sahi nahi hai')}`);
  }

  const catRaw = String(fd.get('category') ?? 'other');
  const category = isExpenseCategory(catRaw) ? catRaw : 'other';

  const { error } = await sb.from('expenses').insert({
    garden_id: gardenId, expense_date: date, category, description, amount, created_by: userId,
  });
  if (error) return redirect(`${back}?error=${encodeURIComponent(friendlyDbError(error))}`);
  redirect(`${back}?saved=1&month=${date.slice(0, 7)}`);
}

/** Kharcha ka entry hatao (sirf owner) */
export async function deleteExpense(gardenId: string, expenseId: string, month: string) {
  const { sb, role } = await requireGarden(gardenId);
  if (!canSeeMoney(role)) redirect(`/g/${gardenId}`);
  const { error } = await sb.from('expenses').delete().eq('id', expenseId).eq('garden_id', gardenId);
  const back = `/g/${gardenId}/expenses?month=${encodeURIComponent(month)}`;
  if (error) return redirect(`${back}&error=${encodeURIComponent(friendlyDbError(error))}`);
  redirect(`${back}&saved=1`);
}

