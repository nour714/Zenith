import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Masar | مسار',
    short_name: 'Masar',
    description:
      'Local-first learning & productivity workspace: YouTube playlists, Markdown notes with Gemini AI, and To-Do board.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F1F2F4',
    theme_color: '#F1F2F4',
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
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
