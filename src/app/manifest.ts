import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'My Digital Wardrobe',
    short_name: 'Wardrobe',
    description: 'Private personal menswear fashion profile, discovery archive, style board, and closet catalog.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F8F6F1',
    theme_color: '#1C1C1B',
    orientation: 'portrait-primary',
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
        purpose: 'maskable',
      },
      {
        src: '/icons/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  };
}
