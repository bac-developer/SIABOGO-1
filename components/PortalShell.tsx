'use client';

import React from 'react';
import { MotionConfig, motion } from 'motion/react';
import { useAuth } from './AuthContext';
import { LandingPortal } from './LandingPortal';
import { ParentRegistration } from './ParentRegistration';
import { ParentDashboard } from './ParentDashboard';
import { AdminDashboard } from './AdminDashboard';
import { PendingVerificationScreen } from './PendingVerificationScreen';
import { StaffDashboard } from './StaffDashboard';

export function PortalShell() {
  const {
    firebaseUser,
    authReady,
    isAdmin,
    isApprovedStaffOrPrincipal,
    isPendingVerification,
    isRejectedVerification,
    needsRoleRegistration,
  } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="text-lg font-bold tracking-tight text-slate-900">SIABOGO</div>
          <div className="text-xs text-slate-500">Memuat sesi portal sekolah...</div>
        </div>
      </div>
    );
  }

  let viewKey = 'landing';
  let content: React.ReactNode = <LandingPortal />;

  if (firebaseUser) {
    if (isAdmin) {
      viewKey = 'admin';
      content = <AdminDashboard />;
    } else if (isPendingVerification || isRejectedVerification) {
      viewKey = 'pending-verification';
      content = <PendingVerificationScreen />;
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
