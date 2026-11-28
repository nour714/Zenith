import type { Metadata } from 'next';
import {
  Geist_Mono,
  IBM_Plex_Sans_Arabic,
  Plus_Jakarta_Sans,
} from 'next/font/google';
import { MasarProvider } from '@/components/layout/MasarProvider';
import './globals.css';

const ibmPlexSansArabic = IBM_Plex_Sans_Arabic({
  variable: '--font-ibm-plex-arabic',
  subsets: ['arabic'],
  weight: ['400', '500', '600', '700'],
});

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: '--font-plus-jakarta',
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
      className={`${ibmPlexSansArabic.variable} ${plusJakartaSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F1F2F4] text-[#141518] antialiased selection:bg-[#DDF867] selection:text-[#141518]">
        <MasarProvider>{children}</MasarProvider>
      </body>
    </html>
  );
}
