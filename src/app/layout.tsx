import type { Metadata, Viewport } from 'next';
import { PwaRegistrar } from '@/components/PwaRegistrar';
import { ToastProvider } from '@/components/ToastProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'My Digital Wardrobe — Personal Menswear Profile',
  description:
    'Private personal men’s fashion profile, clothing discovery archive, style board, and wardrobe inventory.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/favicon.svg',
    apple: '/icons/apple-touch-icon.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Wardrobe',
  },
};

export const viewport: Viewport = {
  themeColor: '#1C1C1B',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-[#F8F6F1] text-[#1C1C1B] antialiased">
        <ToastProvider>
          {children}
          <PwaRegistrar />
        </ToastProvider>
      </body>
    </html>
  );
}
