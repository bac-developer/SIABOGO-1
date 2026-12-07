'use client';

import React from 'react';
import {
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  GraduationCap,
  MessageSquare,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { LoginRoleIntent, useAuth } from './AuthContext';
import { SCHOOL_INFO, VA_PREFIXES } from '@/lib/types';

const ROLE_OPTIONS: Array<{
  id: LoginRoleIntent;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'parent',
    title: 'Orang Tua Siswa',
    subtitle: 'Pantau tagihan, VA siswa & kwitansi PDF',
    icon: <Users className="w-4 h-4" />,
  },
  {
    id: 'staff',
    title: 'Guru / Karyawan',
    subtitle: 'Akses slip gaji bulanan (verifikasi admin)',
    icon: <Briefcase className="w-4 h-4" />,
  },
  {
    id: 'principal',
    title: 'Kepala Sekolah',
    subtitle: 'Slip gaji & rekap laporan keuangan sekolah',
    icon: <GraduationCap className="w-4 h-4" />,
  },
  {
    id: 'admin',
    title: 'Admin Tata Usaha',
    subtitle: 'Kelola pembayaran, penggajian & verifikasi',
    icon: <UserCheck className="w-4 h-4" />,
  },
];

export function LandingPortal() {
  const { signInWithGoogle, loadingAuth, authError, intendedRole, setIntendedRole } = useAuth();

  const activeRoleOption = ROLE_OPTIONS.find((r) => r.id === intendedRole) || ROLE_OPTIONS[0];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#beranda"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            SIABOGO
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#jenis-pembayaran" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Pembayaran Siswa
            </a>
            <a href="#penggajian" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Penggajian GTK
            </a>
            <a href="#kwitansi" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Kwitansi &amp; Slip PDF
            </a>
            <a href="#notifikasi" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Pengingat WA
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => signInWithGoogle(intendedRole)}
              disabled={loadingAuth}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span>{loadingAuth ? 'Menghubungkan...' : 'Masuk dengan Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main id="beranda" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            {/* Left Content */}
            <div className="lg:col-span-7 flex flex-col justify-center">
              <div className="text-xs font-medium text-emerald-800 tracking-wide mb-3">
                {SCHOOL_INFO.schoolName} · {SCHOOL_INFO.portalFullName}
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight text-slate-900 leading-[1.15] text-balance max-w-2xl">
                Administrasi Keuangan Siswa &amp; Penggajian GTK Terpadu dalam Satu Portal
              </h1>

              <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-xl">
                Portal resmi untuk memantau tagihan SPP Bulanan, Uang Kegiatan Tahunan, dan Uang
                Ekskul Per Semester beserta Virtual Account khusus siswa, serta pengelolaan gaji
                dan slip gaji digital resmi bagi Guru, Karyawan, dan Kepala Sekolah.
              </p>

              {/* Role Selector */}
              <div className="mt-7 max-w-xl">
                <div className="text-xs font-semibold text-slate-700 mb-2.5">
                  Pilih Peran Akses Masuk:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ROLE_OPTIONS.map((role) => {
                    const selected = intendedRole === role.id;
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => setIntendedRole(role.id)}
                        className={`text-left p-3.5 rounded-xl border transition-colors flex items-start gap-3 ${
                          selected
                            ? 'bg-emerald-50 border-emerald-700 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <span
                          className={`mt-0.5 shrink-0 ${
                            selected ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {role.icon}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900">{role.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{role.subtitle}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {authError && (
                <div className="mt-5 p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 max-w-xl">
                  {authError}
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => signInWithGoogle(intendedRole)}
                  disabled={loadingAuth}
                  className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  <span>
                    {loadingAuth
                      ? 'Menghubungkan Google...'
                      : `Masuk sebagai ${activeRoleOption.title}`}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <span className="text-xs text-slate-500">
                  Pendaftaran Guru/Karyawan &amp; Kepala Sekolah memerlukan verifikasi Admin
                </span>
              </div>

              <div className="mt-10 pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-6 max-w-xl">
                <div>
                  <div className="text-sm font-semibold text-slate-900">Kasir Sekolah</div>
                  <div className="text-xs text-slate-600 mt-1">{SCHOOL_INFO.signatories.kasir.name}</div>
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900">Bendahara</div>
                  <div className="text-xs text-slate-600 mt-1">{SCHOOL_INFO.signatories.bendahara.name}</div>
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900">Kepala Sekolah</div>
                  <div className="text-xs text-slate-600 mt-1">{SCHOOL_INFO.signatories.kepalaSekolah.name}</div>
                </div>
              </div>
            </div>

            {/* Right Interactive Portal Preview */}
            <div className="lg:col-span-5 flex">
              <div className="w-full bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                    <div>
                      <div className="text-xs text-slate-500">Struktur Virtual Account &amp; Layanan</div>
                      <div className="text-base font-semibold text-slate-900 mt-0.5">
                        Pembayaran Siswa &amp; Penggajian GTK
                      </div>
                    </div>
                    <Building2 className="w-5 h-5 text-emerald-700 shrink-0" />
                  </div>

                  <div className="mt-5 space-y-3">
                    {Object.entries(VA_PREFIXES).map(([paymentType, info]) => (
                      <div
                        key={paymentType}
                        className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{paymentType}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{info.bank}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-sm font-semibold text-emerald-800 tabular-nums">
                            {info.code} + NIS
                          </div>
                          <div className="text-[11px] text-slate-500">Unik per siswa</div>
                        </div>
                      </div>
                    ))}

                    <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-lg flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          Portal Slip Gaji GTK &amp; Kepala Sekolah
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          Tenaga Pendidik · Kependidikan · Kepala Sekolah
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-xs font-semibold text-emerald-800">
                          SLIP PDF
                        </div>
                        <div className="text-[11px] text-slate-600">Verifikasi Admin</div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-5 border-t border-slate-200 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="text-xs text-slate-600 leading-relaxed">
                    Setiap pembayaran siswa dan pencairan gaji GTK menerbitkan{' '}
                    <span className="font-semibold text-slate-900">
                      dokumen PDF resmi berstempel sekolah
                    </span>{' '}
                    yang diketahui Kasir, Bendahara, dan Kepala Sekolah.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Column Feature Strip */}
        <section id="jenis-pembayaran" className="border-t border-slate-200 bg-white py-12">
          <div className="max-w-7xl mx-auto px-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="p-5 border border-slate-200 rounded-xl bg-slate-50/50">
                <CreditCard className="w-5 h-5 text-emerald-700 mb-3" />
                <h2 className="text-sm font-semibold text-slate-900">Virtual Account Spesifik</h2>
                <p className="text-xs text-slate-600 leading-relaxed mt-1.5">
                  Setiap siswa memperoleh 3 nomor VA berbeda untuk SPP Bulanan, Uang Kegiatan
                  Tahunan, dan Uang Ekskul Per Semester.
                </p>
              </div>

              <div id="penggajian" className="p-5 border border-slate-200 rounded-xl bg-slate-50/50">
                <Briefcase className="w-5 h-5 text-emerald-700 mb-3" />
                <h2 className="text-sm font-semibold text-slate-900">Penggajian &amp; Slip Gaji GTK</h2>
                <p className="text-xs text-slate-600 leading-relaxed mt-1.5">
                  Tenaga Pendidik, Tenaga Kependidikan, dan Kepala Sekolah dapat memantau rincian
                  gaji dan mengunduh slip gaji PDF setelah diverifikasi Admin.
                </p>
              </div>

              <div id="kwitansi" className="p-5 border border-slate-200 rounded-xl bg-slate-50/50">
                <FileCheck2 className="w-5 h-5 text-emerald-700 mb-3" />
                <h2 className="text-sm font-semibold text-slate-900">Kwitansi &amp; Slip Berstempel</h2>
                <p className="text-xs text-slate-600 leading-relaxed mt-1.5">
                  Unduh bukti sah berstempel sekolah yang diketahui Kasir, Bendahara, dan Kepala
                  Sekolah secara real-time.
                </p>
              </div>

              <div id="notifikasi" className="p-5 border border-slate-200 rounded-xl bg-slate-50/50">
                <MessageSquare className="w-5 h-5 text-emerald-700 mb-3" />
                <h2 className="text-sm font-semibold text-slate-900">Pengingat WhatsApp &amp; Email</h2>
                <p className="text-xs text-slate-600 leading-relaxed mt-1.5">
                  Kirim pengingat tagihan siswa dan pemberitahuan slip gaji langsung melalui
                  WhatsApp dan email terintegrasi.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <span>
              {SCHOOL_INFO.portalName} · {SCHOOL_INFO.schoolName} · {SCHOOL_INFO.address}
            </span>
          </div>
          <div>Admin Tata Usaha: {SCHOOL_INFO.adminEmail}</div>
        </div>
      </footer>
    </div>
  );
}
