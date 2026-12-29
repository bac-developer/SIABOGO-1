'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  ArrowRight,
  Briefcase,
  Check,
  GraduationCap,
  LogIn,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { LoginRoleIntent, useAuth } from './AuthContext';
import { SCHOOL_INFO } from '@/lib/types';

const ROLE_OPTIONS: Array<{
  id: LoginRoleIntent;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'parent',
    title: 'Orang Tua Siswa',
    subtitle: 'Pantau tagihan, VA siswa & kwitansi',
    icon: <Users className="w-4 h-4" />,
  },
  {
    id: 'staff',
    title: 'Guru / TU / Bendahara',
    subtitle: 'Slip gaji pribadi, kasir & penggajian, serta persetujuan Bendahara',
    icon: <Briefcase className="w-4 h-4" />,
  },
  {
    id: 'principal',
    title: 'Kepala Sekolah',
    subtitle: 'Slip gaji & rekap laporan sekolah',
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
  const {
    signInWithGoogle,
    loadingAuth,
    authError,
    isInAppBrowser,
    intendedRole,
    setIntendedRole,
  } = useAuth();
  const [logoError, setLogoError] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const activeRoleOption = ROLE_OPTIONS.find((r) => r.id === intendedRole) || ROLE_OPTIONS[0];

  const handleCopyPortalUrl = () => {
    if (typeof window !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex items-center justify-center p-4 sm:p-8 lg:p-12 relative overflow-hidden">
      {/* Subtle architectural dot backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:24px_24px] opacity-40"
      />

      <main className="relative z-10 w-full max-w-5xl bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left Identity Panel: Official School Logo & Portal Title */}
        <section className="lg:col-span-5 bg-gradient-to-br from-[#0F2942] via-[#133857] to-[#0B4F3C] text-white p-8 sm:p-10 lg:p-12 flex flex-col items-center justify-center text-center">
          <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-full bg-white p-2.5 shadow-md ring-4 ring-white/15 flex items-center justify-center shrink-0">
            {!logoError ? (
              <Image
                src={SCHOOL_INFO.logoUrl}
                alt={`Logo ${SCHOOL_INFO.schoolName}`}
                width={144}
                height={144}
                referrerPolicy="no-referrer"
                priority
                onError={() => setLogoError(true)}
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="w-full h-full rounded-full bg-emerald-50 flex flex-col items-center justify-center text-[#0F2942]">
                <ShieldCheck className="w-10 h-10 text-emerald-700" />
                <span className="text-[11px] font-bold tracking-tight mt-1">BOGOTA</span>
              </div>
            )}
          </div>

          <h1 className="mt-7 text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
            {SCHOOL_INFO.portalName}
          </h1>
          <p className="mt-2 text-sm font-semibold tracking-wide text-emerald-100">
            {SCHOOL_INFO.schoolName.toUpperCase()}
          </p>
          <p className="mt-2.5 text-xs text-slate-200/90 max-w-xs leading-relaxed">
            {SCHOOL_INFO.portalFullName}
          </p>
          <p className="mt-3 text-[11px] text-slate-300/85 max-w-xs leading-relaxed">
            {SCHOOL_INFO.address} · Telp. {SCHOOL_INFO.phone}
          </p>
        </section>

        {/* Right Access Panel: Role Selection & Google Sign-In Only */}
        <section className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col justify-center">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 text-balance">
              Masuk ke Portal Sekolah
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Pilih peran akses masuk Anda, lalu lanjutkan dengan akun Google.
            </p>
          </div>

          {/* Role Selection */}
          <div className="mt-7">
            <div className="text-xs font-semibold text-slate-700 mb-3">
              Pilih Peran Akses Masuk
            </div>
            <div
              className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              role="radiogroup"
              aria-label="Pilih Peran Akses Masuk"
            >
              {ROLE_OPTIONS.map((role) => {
                const selected = intendedRole === role.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setIntendedRole(role.id)}
                    className={`group text-left p-4 rounded-xl border transition-all duration-150 flex items-start gap-3 min-h-[76px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 ${
                      selected
                        ? 'bg-emerald-50/70 border-emerald-700 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        selected
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-100 text-slate-500 group-hover:text-slate-700'
                      }`}
                    >
                      {role.icon}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 whitespace-nowrap truncate">
                          {role.title}
                        </span>
                        {selected && (
                          <Check className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                        {role.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {isInAppBrowser && (
            <div
              role="status"
              className="mt-5 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-2"
            >
              <p className="leading-relaxed">
                Anda membuka portal dari browser bawaan aplikasi. Google Login sering diblokir di
                browser ini — buka tautan di <strong>Google Chrome</strong> atau{' '}
                <strong>Safari</strong> agar login berjalan lancar.
              </p>
              <button
                type="button"
                onClick={handleCopyPortalUrl}
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-amber-300 text-amber-900 rounded-lg hover:bg-amber-100/60 transition-colors"
              >
                {copiedLink ? 'Tautan Tersalin!' : 'Salin Tautan Portal'}
              </button>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="mt-5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 space-y-2"
            >
              <p className="leading-relaxed">{authError}</p>
              <button
                type="button"
                onClick={handleCopyPortalUrl}
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-red-200 text-red-800 rounded-lg hover:bg-red-100/50 transition-colors"
              >
                {copiedLink ? 'Tautan Tersalin!' : 'Salin Tautan untuk Dibuka di Chrome/Safari'}
              </button>
            </div>
          )}

          {/* Primary Google Sign-In Action */}
          <div className="mt-7">
            <button
              type="button"
              onClick={() => signInWithGoogle(intendedRole)}
              disabled={loadingAuth}
              className="w-full h-12 px-6 inline-flex items-center justify-center gap-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 active:scale-[0.99] disabled:opacity-60 rounded-xl transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 whitespace-nowrap"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>
                {loadingAuth
                  ? 'Menghubungkan akun Google...'
                  : `Masuk dengan Google (${activeRoleOption.title})`}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
