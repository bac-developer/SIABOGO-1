'use client';

import React from 'react';
import Image from 'next/image';
import { MotionConfig, motion } from 'motion/react';
import { SCHOOL_INFO } from '@/lib/types';
import { useAuth } from './AuthContext';
import { LandingPortal } from './LandingPortal';
import { ParentRegistration } from './ParentRegistration';
import { ParentDashboard } from './ParentDashboard';
import { AdminDashboard } from './AdminDashboard';
import { PendingVerificationScreen } from './PendingVerificationScreen';
import { StaffDashboard } from './StaffDashboard';
import { TreasurerDashboard } from './TreasurerDashboard';
import { CashierDashboard } from './CashierDashboard';

export function PortalShell() {
  const {
    firebaseUser,
    authReady,
    loadingAuth,
    profileLoadError,
    isAdmin,
    isTreasurer,
    isApprovedCashier,
    isApprovedStaffOrPrincipal,
    isPendingVerification,
    isRejectedVerification,
    needsRoleRegistration,
    retryLoadProfile,
    signOutUser,
  } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="text-center space-y-2.5 flex flex-col items-center">
          <Image
            src={SCHOOL_INFO.logoUrl}
            alt={`Logo ${SCHOOL_INFO.schoolName}`}
            width={56}
            height={56}
            referrerPolicy="no-referrer"
            priority
            className="w-14 h-14 object-contain"
          />
          <div className="text-lg font-bold tracking-tight text-slate-900">
            {SCHOOL_INFO.portalName}
          </div>
          <div className="text-xs font-medium text-slate-700">{SCHOOL_INFO.schoolName}</div>
          <div className="text-xs text-slate-500">Memuat sesi portal sekolah...</div>
        </div>
      </div>
    );
  }

  let viewKey = 'landing';
  let content: React.ReactNode = <LandingPortal />;

  if (firebaseUser) {
    if (profileLoadError) {
      viewKey = 'profile-error';
      content = (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4">
            <div className="text-base font-bold text-slate-900">
              Gagal Memuat Profil Akun
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{profileLoadError}</p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={retryLoadProfile}
                disabled={loadingAuth}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors"
              >
                {loadingAuth ? 'Memuat...' : 'Coba Lagi'}
              </button>
              <button
                type="button"
                onClick={signOutUser}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Keluar
              </button>
            </div>
          </div>
        </div>
      );
    } else if (isAdmin) {
      viewKey = 'admin';
      content = <AdminDashboard />;
    } else if (isTreasurer) {
      viewKey = 'treasurer';
      content = <TreasurerDashboard />;
    } else if (isPendingVerification || isRejectedVerification) {
      viewKey = 'pending-verification';
      content = <PendingVerificationScreen />;
    } else if (isApprovedCashier) {
      viewKey = 'cashier';
      content = <CashierDashboard />;
    } else if (isApprovedStaffOrPrincipal) {
      viewKey = 'staff';
      content = <StaffDashboard />;
    } else if (needsRoleRegistration) {
      viewKey = 'register';
      content = <ParentRegistration />;
    } else {
      viewKey = 'parent';
      content = <ParentDashboard />;
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        key={viewKey}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      >
        {content}
      </motion.div>
    </MotionConfig>
  );
}
