import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'पंचक्रम (PanchKram) — AYUSH Hospital Panchakarma & Quota',
    short_name: 'पंचक्रम',
    description:
      'Mobile-first multi-tenant AYUSH Hospital Panchakarma management, dynamic quota & billing PWA.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F2F4F4',
    theme_color: '#0F766E',
    orientation: 'portrait',
    icons: [
      {
        src: '/images/panchkram-logo.jpg',
        sizes: '512x512',
        type: 'image/jpeg',
      },
    ],
  };
}
