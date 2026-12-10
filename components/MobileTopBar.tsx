'use client';

// Mobile top bar: scroll neeche karte waqt chhup jata hai, upar scroll karne par wapas aata hai.
// Wajah: sticky header ke neeche form ki heading kat-ti dikhti thi (Asad ki report, 10 Dec).
// Neeche padhte waqt bar gayab = heading poora dikhta hai; upar scroll karte hi naam/logout wapas.

import { useEffect, useState } from 'react';

export function MobileTopBar({ children }: { children: React.ReactNode }) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const y = window.scrollY;
        if (y > last + 4 && y > 80) setHidden(true);       // neeche ja rahe hain: chhupo
        else if (y < last - 4) setHidden(false);            // upar aa rahe hain: dikho
        last = y;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <header
      className={`sticky top-0 z-20 border-b border-gold/50 bg-burgundy text-ivory transition-transform duration-200 md:hidden ${hidden ? '-translate-y-full' : 'translate-y-0'}`}
      style={{ background: 'linear-gradient(135deg, #720F26 0%, #400817 100%)' }}
    >
      {children}
    </header>
  );
}
