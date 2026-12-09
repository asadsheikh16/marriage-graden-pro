// PWA manifest — phone ke home screen par install ke liye (Phase 6).
// Next.js ise /manifest.webmanifest par serve karta hai.
import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'UtsavGhar',
    short_name: 'UtsavGhar',
    description: 'Marriage garden booking, calendar, enquiry aur payment ka hisaab',
    start_url: '/',
    display: 'standalone',
    background_color: '#720F26',
    theme_color: '#720F26',
    lang: 'hi',
    icons: [
      { src: '/icons/ug-icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/ug-icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/ug-icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
