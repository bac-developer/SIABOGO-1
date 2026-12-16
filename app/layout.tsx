import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SIABOGO — SD BOPKRI Gondolayu',
  description:
    'Sistem Informasi, Administrasi dan Keuangan Sekolah SD BOPKRI Gondolayu (Jl. Jend. Sudirman No. 24, Gowongan, Jetis YK · Telp. (0274) 523134).',
  openGraph: {
    title: 'SIABOGO — SD BOPKRI Gondolayu',
    description:
      'Sistem Informasi, Administrasi dan Keuangan Sekolah SD BOPKRI Gondolayu.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SIABOGO — SD BOPKRI Gondolayu',
    description:
      'Sistem Informasi, Administrasi dan Keuangan Sekolah SD BOPKRI Gondolayu.',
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
