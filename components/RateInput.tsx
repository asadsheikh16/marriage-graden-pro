'use client';

// Rate ka dabba + neeche live ₹ preview (Indian comma ke saath).
// Isse owner ko turant dikhta hai ki 230000 ka matlab ₹2,30,000 hai - ek zero kam/zyada ka pata chal jata hai.
import { useState } from 'react';
import { formatINR } from '@/lib/format';

export function RateInput({ name, label, defaultValue }: {
  name: string;
  label: string;
  defaultValue: number | string;
}) {
  const [value, setValue] = useState(String(defaultValue ?? ''));
  const n = Number(String(value).replace(/,/g, ''));
  const ok = String(value).trim() !== '' && Number.isFinite(n) && n >= 0;
  return (
    <label className="text-xs">
      {label}
      <input
        name={name}
        inputMode="decimal"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="mt-1 w-full rounded border p-2"
      />
      <span className={`mt-1 block text-[11px] ${ok ? 'text-stone-500' : 'text-red-600'}`}>
        {ok ? formatINR(n) : 'sahi number likhein'}
      </span>
    </label>
  );
}
