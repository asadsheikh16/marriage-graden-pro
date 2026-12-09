// UtsavGhar splash: har cold start par ek baar (sessionStorage), ~4.7 second. UG royal badge (ring draw,
// crown, monogram, diamonds) + toran + wordmark + tagline. CSS animation mein pathLength ka use nahi — explicit
// dash lengths (Chrome/Tailwind ke saath pathLength CSS mein kaam nahi karta).
'use client';

import { useEffect, useState } from 'react';
import { BRAND_TAGLINE } from '@/lib/brand';

const SEEN_KEY = 'ug-splash-seen'; // sessionStorage: app cold start par ek baar (installed PWA mein bhi dikhe)
const SHOW_MS = 4700; // badge ~2.6s mein poora, phir ~1.6s ruk kar fade

// Splash: har session mein pehli baar. Server par hamesha dikhta hai, client par
// agar is session mein dekha hai to turant hat jaata hai, taaki hydration na toote.
export function Splash() {
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem(SEEN_KEY) === '1'; } catch { seen = false; }
    if (seen) { setVisible(false); return; }
    // Storage tab likhte hain jab splash band ho (StrictMode ke double-effect se bachne ke liye)
    const fade = setTimeout(() => setLeaving(true), SHOW_MS - 300);
    const gone = setTimeout(() => {
      try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* storage band ho to bhi chalega */ }
      setVisible(false);
    }, SHOW_MS);
    return () => { clearTimeout(fade); clearTimeout(gone); };
  }, []);

  if (!visible) return null;
  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 text-center transition-opacity duration-300 ${leaving ? 'opacity-0' : 'opacity-100'}`}
      style={{ background: 'radial-gradient(120% 90% at 50% 38%, #FFFDF7 0%, #FAF3E3 62%, #F1E4CB 100%)' }}
    >
      <svg width="150" height="150" viewBox="0 0 240 240" fill="none" role="img" aria-label="UtsavGhar badge">
        <defs>
          <linearGradient id="ug-gold" gradientUnits="userSpaceOnUse" x1="0" y1="30" x2="0" y2="210">
            <stop offset="0" stopColor="#EBCE87" />
            <stop offset="1" stopColor="#C49A3F" />
          </linearGradient>
        </defs>
        {/* 660 = 2*pi*105, 604 = 2*pi*96 — explicit lengths, pathLength nahi */}
        <rect className="ug-tile" x="6" y="6" width="228" height="228" rx="48" fill="#5C0B1F" />
        <circle className="ug-ring1" cx="120" cy="120" r="105" stroke="#C9A24B" strokeWidth="4" />
        <circle className="ug-ring2" cx="120" cy="120" r="96" stroke="#C9A24B" strokeOpacity="0.55" strokeWidth="1.5" />
        <g className="ug-crown" stroke="url(#ug-gold)" strokeLinecap="round" fill="none">
          <path d="M 96 60 Q 120 38 144 62" strokeWidth="4.5" />
          <path d="M 120 46 L 120 40" strokeWidth="4" />
          <circle cx="120" cy="36" r="4.5" fill="url(#ug-gold)" stroke="none" />
        </g>
        <text className="ug-mono" x="120" y="152" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="600" fontSize="92" letterSpacing="1" fill="url(#ug-gold)">UG</text>
        <g fill="#C9A24B">
          <rect className="ug-dmd ug-dmd1" x="99.5" y="175.5" width="5" height="5" transform="rotate(45 102 178)" />
          <rect className="ug-dmd ug-dmd2" x="117.5" y="175.5" width="5" height="5" transform="rotate(45 120 178)" />
          <rect className="ug-dmd ug-dmd3" x="135.5" y="175.5" width="5" height="5" transform="rotate(45 138 178)" />
        </g>
      </svg>
      <svg className="ug-toran mt-3" width="240" height="56" viewBox="0 0 640 150" fill="none">
        <defs>
          <linearGradient id="ug-tgold" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="640" y2="0">
            <stop offset="0" stopColor="#8C6A1C" />
            <stop offset="0.5" stopColor="#C9A24B" />
            <stop offset="1" stopColor="#8C6A1C" />
          </linearGradient>
        </defs>
        <path className="ug-festoon" d="M 14 26 Q 320 118 626 26" stroke="url(#ug-tgold)" strokeWidth="7" strokeLinecap="round" fill="none" />
        <path className="ug-festoon ug-festoon2" d="M 14 26 Q 320 96 626 26" stroke="url(#ug-tgold)" strokeWidth="3.2" strokeLinecap="round" fill="none" opacity="0.65" />
        <g fill="url(#ug-tgold)" className="ug-drops">
          <path d="M 96 62 q 10 17 0 32 q -10 -15 0 -32 z" />
          <path d="M 192 84 q 10 17 0 32 q -10 -15 0 -32 z" />
          <path d="M 320 94 q 11 19 0 36 q -11 -17 0 -36 z" />
          <path d="M 448 84 q 10 17 0 32 q -10 -15 0 -32 z" />
          <path d="M 544 62 q 10 17 0 32 q -10 -15 0 -32 z" />
        </g>
      </svg>
      <h1 className="ug-word rmg-title mt-1 text-3xl font-semibold" style={{ color: '#5C0B1F' }}>
        Utsav<span style={{ color: '#8C6A1C' }}>Ghar</span>
      </h1>
      <span className="ug-rule mt-3 block h-0.5 w-28 rounded" style={{ background: 'linear-gradient(90deg, transparent, #C9A24B 18%, #8C6A1C 50%, #C9A24B 82%, transparent)' }} />
      <p className="ug-tag mt-3 text-sm tracking-[0.3em]" style={{ color: '#7A5C2E' }}>{BRAND_TAGLINE.toUpperCase()}</p>
    </div>
  );
}
