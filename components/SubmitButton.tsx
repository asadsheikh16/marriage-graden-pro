'use client';

// SubmitButton — form ka save button jo submit hote hi DISABLE ho jaata hai.
// Isse double-click ya slow network par dobara tap karne se DOUBLE entry nahi banti.
// Ye <form> ke andar hi use karna hai (useFormStatus usi form ko dekhta hai).
import { useEffect, useState } from 'react';
import { useFormStatus } from 'react-dom';

export function SubmitButton({
  label,
  pendingLabel = 'Save ho raha hai...',
  className = '',
}: {
  label: string;
  pendingLabel?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  // Pehle tap par hi band: slow network par dobara tap karne se double entry nahi banti.
  // Agar browser ki validation ne submit roka (koi field khaali), 2s baad button wapas chalu ho jata hai.
  const [tapped, setTapped] = useState(false);
  useEffect(() => {
    if (!tapped || pending) return;
    const t = setTimeout(() => setTapped(false), 2000);
    return () => clearTimeout(t);
  }, [tapped, pending]);
  const busy = pending || tapped;
  return (
    <button
      type="submit"
      disabled={busy}
      aria-disabled={busy}
      // Agli tick par band karo: usi click par disable karne se browser ka submit hi ruk jata tha.
      onClick={() => setTimeout(() => setTapped(true), 0)}
      className={`${className} disabled:cursor-not-allowed disabled:opacity-60`}
    >
      {busy ? pendingLabel : label}
    </button>
  );
}
