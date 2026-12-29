'use client';

import React from 'react';
import Image from 'next/image';
import { Clock, LogOut, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { useAuth } from './AuthContext';
import { SCHOOL_INFO } from '@/lib/types';

export function PendingVerificationScreen() {
  const { userProfile, firebaseUser, isRejectedVerification, signOutUser } = useAuth();

  const roleLabel =
    userProfile?.role === 'principal'
      ? 'Kepala Sekolah'
      : userProfile?.role === 'cashier'
      ? 'TU / Kasir (Tata Usaha)'
      : 'Guru / Karyawan (GTK)';

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Image
              src={SCHOOL_INFO.logoUrl}
              alt={`Logo ${SCHOOL_INFO.schoolName}`}
              width={36}
              height={36}
              referrerPolicy="no-referrer"
              className="w-9 h-9 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="text-base font-bold tracking-tight text-slate-900 truncate">
                {SCHOOL_INFO.portalName} · Status Verifikasi Akun
              </div>
              <div className="text-xs text-slate-500 truncate">
                {SCHOOL_INFO.schoolName} · {SCHOOL_INFO.address} · Telp. {SCHOOL_INFO.phone}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={signOutUser}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          {isRejectedVerification ? (
            <div className="flex items-start gap-3.5 pb-5 border-b border-slate-200">
              <XCircle className="w-7 h-7 text-red-700 shrink-0 mt-0.5" />
              <div>
                <h1 className="text-lg font-bold text-slate-900">
                  Permintaan Verifikasi Ditolak
                </h1>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  Admin Tata Usaha belum dapat menyetujui akses untuk akun ini. Silakan hubungi
                  Admin ({SCHOOL_INFO.adminEmail}) atau Bendahara Sekolah untuk konfirmasi data
                  kepegawaian Anda.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3.5 pb-5 border-b border-slate-200">
              <Clock className="w-7 h-7 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <h1 className="text-lg font-bold text-slate-900">
                  Menunggu Verifikasi Admin Tata Usaha
                </h1>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  Permintaan akses portal penggajian &amp; slip gaji Anda telah diterima. Halaman
                  ini akan terbuka secara otomatis setelah Admin Tata Usaha menyetujui akun Anda.
                </p>
              </div>
            </div>
          )}

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Nama Lengkap</span>
              <span className="font-semibold text-slate-900">{userProfile?.name || '-'}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Email Google</span>
              <span className="font-mono text-slate-900">
                {userProfile?.email || firebaseUser?.email}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Peran Diajukan</span>
              <span className="font-semibold text-emerald-800">{roleLabel}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Jabatan / Unit</span>
              <span className="font-medium text-slate-900">
                {userProfile?.requestedPosition || '-'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">NIP / NUPTK</span>
              <span className="font-mono text-slate-900">{userProfile?.nip || '-'}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">No. WhatsApp</span>
              <span className="font-mono text-slate-900">{userProfile?.waNumber || '-'}</span>
            </div>
          </div>

          <div className="flex items-start gap-2.5 text-xs text-slate-600 bg-white border border-slate-200 rounded-lg p-3.5">
            {isRejectedVerification ? (
              <ShieldAlert className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            )}
            <span>
              Untuk mempercepat proses aktivasi, Anda dapat menginformasikan pengajuan akun ini ke
              Tata Usaha {SCHOOL_INFO.schoolName} ({SCHOOL_INFO.phone}).
            </span>
          </div>

          <button
            type="button"
            onClick={signOutUser}
            className="w-full py-2.5 px-4 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Keluar dari Akun
          </button>
        </div>
      </main>
    </div>
  );
}
