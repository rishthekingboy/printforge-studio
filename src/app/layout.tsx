import type { Metadata } from 'next';
import { Space_Grotesk, Plus_Jakarta_Sans, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';
import Navbar from '@/components/Navbar';

const space = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space',
  weight: ['500', '600', '700'],
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  weight: ['400', '500', '600', '700'],
});

const mono = IBM_Plex_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  weight: ['400', '500', '600'],
});

export const metadata: Metadata = {
  title: 'PrintForge Studio — Custom Web-to-Print Platform',
  description:
    'Six print divisions, parameter-driven pricing, constrained in-browser designer, versioned proofs, and automated production print files.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${space.variable} ${jakarta.variable} ${mono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="font-sans min-h-screen flex flex-col bg-stone-100 text-stone-900"
      >
        <Navbar />
        <main className="flex-1">{children}</main>
        <footer className="border-t border-stone-300 bg-stone-50 py-6 text-xs text-stone-800/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
            <span className="font-mono">
              PRINTFORGE STUDIO · 6 DIVISIONS · 300–600 DPI SERVER-SIDE OUTPUT
            </span>
            <span>Transactional Web-to-Print · Xero-Ready Accounting</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
