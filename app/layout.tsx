import type { Metadata } from 'next';
import './globals.css';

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
    <html lang="id">
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#F8FAFC] text-[#0F172A] font-sans antialiased selection:bg-emerald-700 selection:text-white"
      >
        {children}
      </body>
    </html>
  );
}
