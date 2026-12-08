import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'पंचक्रम (PanchKram) — पंचकर्मा क्यू मैनेजमेंट सिस्टम',
    short_name: 'पंचक्रम',
    description:
      'पंचकर्मा क्यू मैनेजमेंट सिस्टम — Panchakarma Queue Management System PWA.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#F2F4F4',
    theme_color: '#0F766E',
    orientation: 'portrait',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
