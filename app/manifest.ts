// PWA manifest — phone ke home screen par install ke liye (Phase 6).
// Next.js ise /manifest.webmanifest par serve karta hai.
import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Marriage Garden Pro',
    short_name: 'MG Pro',
    description: 'Marriage garden booking, calendar, enquiry aur payment ka hisaab',
    start_url: '/',
    display: 'standalone',
    background_color: '#FAF6F0',
    theme_color: '#720F26',
    lang: 'hi',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
