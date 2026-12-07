import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'SIABOGO — Sistem Informasi & Administrasi SD Bopkri Gondolayu Yogyakarta',
  description:
    'Portal resmi pencatatan pembayaran siswa SD Bopkri Gondolayu Yogyakarta dengan Virtual Account per siswa, kwitansi digital PDF berstempel sekolah, laporan bulanan otomatis, dan pengingat WhatsApp.',
  openGraph: {
    title: 'SIABOGO — SD Bopkri Gondolayu Yogyakarta',
    description:
      'Sistem Informasi dan Administrasi Pembayaran Siswa SD Bopkri Gondolayu Yogyakarta.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SIABOGO — SD Bopkri Gondolayu Yogyakarta',
    description:
      'Sistem Informasi dan Administrasi Pembayaran Siswa SD Bopkri Gondolayu Yogyakarta.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#F8FAFC] text-[#0F172A] font-sans antialiased selection:bg-emerald-700 selection:text-white"
      >
        {children}
      </body>
    </html>
  );
}
