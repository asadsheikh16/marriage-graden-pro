'use client';

// WhatsApp ka button: phone par seedha WhatsApp app khole (whatsapp:// scheme),
// browser ka wa.me page na khule. Desktop par wa.me hi theek hai.
// Text aur phone wahi rehte hain - dono link wa.me wale href se hi bante hain.
// Agar app na khule (WhatsApp install nahi hai), 1.5s baad wa.me page khul jata hai - button dead nahi rehta.
import type { MouseEvent, ReactNode } from 'react';
import { waAppHref } from '@/lib/whatsapp';

const MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(typeof navigator === 'undefined' ? '' : navigator.userAgent);

export function WhatsAppLink({ href, className, children }: {
  href: string;               // wa.me link (desktop par yahi khulta hai)
  className?: string;
  children: ReactNode;
}) {
  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    const app = waAppHref(href);
    if (!app || !MOBILE) return;      // desktop: default wa.me
    e.preventDefault();
    const started = Date.now();
    let settled = false;
    const fallback = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      document.removeEventListener('visibilitychange', onHide);
      // App khul gaya hota to page chhup jata; tab tak visible hai to app nahi khula
      if (document.visibilityState === 'visible' && Date.now() - started < 4000) window.location.href = href;
    }, 1500);
    const onHide = () => {
      settled = true;
      window.clearTimeout(fallback);
    };
    document.addEventListener('visibilitychange', onHide, { once: true });
    window.location.href = app;       // WhatsApp app
  }

  return <a href={href} onClick={onClick} className={className}>{children}</a>;
}
