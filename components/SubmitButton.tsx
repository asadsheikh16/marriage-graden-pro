'use client';

// SubmitButton — form ka save button jo submit hote hi DISABLE ho jaata hai.
// Isse double-click ya slow network par dobara tap karne se DOUBLE entry nahi banti.
// Ye <form> ke andar hi use karna hai (useFormStatus usi form ko dekhta hai).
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
  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className={`${className} disabled:cursor-not-allowed disabled:opacity-60`}
    >
      {pending ? pendingLabel : label}
    </button>
  );
}
