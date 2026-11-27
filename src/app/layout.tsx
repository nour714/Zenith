import type { Metadata } from 'next';
import { Cairo, Geist, Geist_Mono } from 'next/font/google';
import { MasarProvider } from '@/components/layout/MasarProvider';
import './globals.css';

const cairo = Cairo({
  variable: '--font-cairo',
  subsets: ['arabic', 'latin'],
});

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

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
      className={`${cairo.variable} ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <MasarProvider>{children}</MasarProvider>
      </body>
    </html>
  );
}
