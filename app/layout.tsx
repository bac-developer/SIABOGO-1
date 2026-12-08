import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SIABOGO — SD BOPKRI Gondolayu Yogyakarta',
  description:
    'Sistem Informasi, Administrasi dan Keuangan Sekolah SD BOPKRI Gondolayu Yogyakarta: pembayaran siswa berbasis Virtual Account, kwitansi digital PDF, dan penggajian GTK.',
  openGraph: {
    title: 'SIABOGO — SD BOPKRI Gondolayu Yogyakarta',
    description:
      'Sistem Informasi, Administrasi dan Keuangan Sekolah SD BOPKRI Gondolayu Yogyakarta.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SIABOGO — SD BOPKRI Gondolayu Yogyakarta',
    description:
      'Sistem Informasi, Administrasi dan Keuangan Sekolah SD BOPKRI Gondolayu Yogyakarta.',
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
