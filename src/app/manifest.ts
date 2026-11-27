import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Masar | مسار',
    short_name: 'Masar',
    description:
      'Local-first learning & productivity workspace: YouTube playlists, Markdown notes with Gemini AI, and To-Do board.',
    start_url: '/',
    display: 'standalone',
    background_color: '#090d16',
    theme_color: '#0d9488',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
