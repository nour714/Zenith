import type { Metadata, Viewport } from 'next';
import { Cairo } from 'next/font/google';
import { MasarProvider } from '@/components/layout/MasarProvider';
import './globals.css';

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700', '800', '900'],
  variable: '--font-cairo',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#F1F2F4',
};

export const metadata: Metadata = {
  title: 'Masar | مسار — Local-First Learning & Productivity',
  description:
    'Track YouTube playlists, write Markdown notes with Gemini AI, and manage tasks 100% locally in your browser.',
  icons: {
    icon: '/icons/icon-192.png',
    apple: '/icons/icon-192.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${cairo.variable} ${cairo.className} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F1F2F4] font-sans text-[#141518] antialiased selection:bg-[#DDF867] selection:text-[#141518]">
        <MasarProvider>{children}</MasarProvider>
      </body>
    </html>
  );
}
