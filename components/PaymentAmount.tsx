'use client';

// Payment ka amount box + "Poora baaki" shortcut.
// Owner ko baaki rakam dobara type nahi karni padti (aur galat digit ka risk kam hota hai).
import { useState } from 'react';
import { formatINR } from '@/lib/format';

export function PaymentAmount({ balance }: { balance: number }) {
  const [value, setValue] = useState('');
  return (
    <label className="block text-sm">
      Kitna mila (₹)
      <input
        name="amount"
        type="text"
        inputMode="decimal"
        required
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="mt-1 w-full rounded border p-3 text-base"
      />
      {balance > 0 && (
        <button
          type="button"
          onClick={() => setValue(String(balance))}
          className="mt-1 rounded border border-navy/30 px-2 py-1 text-xs font-semibold text-navy"
        >
          Poora baaki {formatINR(balance)}
        </button>
      )}
    </label>
  );
}
