'use client';

// ServiceWorkerRegister — /sw.js ko register karta hai (sirf production build mein).
// Register fail ho to chupchaap ignore: app bina PWA ke bhi poori chalti hai.
import { useEffect } from 'react';

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  return null;
}
