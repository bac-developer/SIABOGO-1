'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  onSnapshot,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '@/lib/firebase';
import {
  EmployeeRecord,
  MAX_LENGTHS,
  SCHOOL_INFO,
  StudentDirectoryItem,
  StudentRecord,
  UserProfile,
} from '@/lib/types';
import { clampString, normalizeEmployee, normalizeWaNumber } from '@/lib/format';

export type LoginRoleIntent = 'parent' | 'staff' | 'principal' | 'admin';

interface AuthContextValue {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  linkedStudent: StudentRecord | null;
  linkedEmployee: EmployeeRecord | null;
  authReady: boolean;
  loadingAuth: boolean;
  authError: string | null;
  profileLoadError: string | null;
  isInAppBrowser: boolean;
  intendedRole: LoginRoleIntent;
  setIntendedRole: (role: LoginRoleIntent) => void;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isTreasurer: boolean;
  isApprovedCashier: boolean;
  canUploadPayrollExcel: boolean;
  isApprovedStaffOrPrincipal: boolean;
  isPendingVerification: boolean;
  isRejectedVerification: boolean;
  needsRoleRegistration: boolean;
  signInWithGoogle: (roleHint?: LoginRoleIntent) => Promise<void>;
  retryLoadProfile: () => Promise<void>;
  signOutUser: () => Promise<void>;
  registerParentAccount: (params: {
    student: StudentDirectoryItem;
    parentName: string;
    parentWa: string;
  }) => Promise<void>;
  registerStaffAccount: (params: {
    role: 'staff' | 'principal' | 'cashier';
    fullName: string;
    nip: string;
    position: string;
    waNumber: string;
    selectedEmployeeId?: string;
  }) => Promise<void>;
  updateParentContact: (params: {
    parentName: string;
    parentWa: string;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const INTENT_STORAGE_KEY = 'siabogo_intended_role';

function detectInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|Instagram|Line\/|MicroMessenger|BytedanceWebview|TikTok|;\s*wv\)/i.test(ua);
}

function getAuthErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  const msg = err instanceof Error ? err.message : String(err || '');
  const match = msg.match(/auth\/[a-z0-9-]+/i);
  return match ? match[0].toLowerCase() : '';
}

function mapFirebaseAuthError(err: unknown): string {
  const code = getAuthErrorCode(err);
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  if (code === 'auth/popup-blocked') {
    return 'Pop-up login Google diblokir oleh browser perangkat ini. Izinkan pop-up di pengaturan browser atau buka situs ini melalui Google Chrome / Safari.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Permintaan login sebelumnya dibatalkan. Silakan klik tombol Masuk dengan Google satu kali lagi.';
  }
  if (code === 'auth/unauthorized-domain') {
    return `Domain (${host || 'perangkat ini'}) belum terdaftar di Firebase Authorized Domains. Hubungi Admin agar domain ini ditambahkan pada Firebase Authentication.`;
  }
  if (code === 'auth/operation-not-supported-in-this-environment' || code === 'auth/web-storage-unsupported') {
    return 'Browser atau mode penyamaran pada perangkat ini memblokir penyimpanan sesi login. Buka tautan ini di Google Chrome atau Safari dengan cookie aktif.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Koneksi ke server autentikasi Google gagal. Periksa koneksi internet perangkat Anda lalu coba lagi.';
  }
  if (code === 'auth/user-disabled') {
    return 'Akun Google ini dinonaktifkan pada sistem.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'Email ini sudah terdaftar dengan metode masuk yang berbeda.';
  }
  const rawMsg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
  if (/disallowed_useragent/i.test(rawMsg)) {
    return 'Google memblokir login dari browser bawaan aplikasi (WhatsApp/IG/FB). Salin tautan portal dan buka langsung di Google Chrome atau Safari.';
  }
  return rawMsg;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [linkedStudent, setLinkedStudent] = useState<StudentRecord | null>(null);
  const [linkedEmployee, setLinkedEmployee] = useState<EmployeeRecord | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profileLoadError, setProfileLoadError] = useState<string | null>(null);
  const [isInAppBrowser] = useState<boolean>(() => detectInAppBrowser());
  const [intendedRole, setIntendedRoleState] = useState<LoginRoleIntent>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved =
          window.localStorage.getItem(INTENT_STORAGE_KEY) ||
          window.sessionStorage.getItem(INTENT_STORAGE_KEY);
        if (saved === 'parent' || saved === 'staff' || saved === 'principal' || saved === 'admin') {
          return saved;
        }
      } catch {
        // Ignore storage errors in restricted contexts
      }
    }
    return 'parent';
  });

  const setIntendedRole = useCallback((role: LoginRoleIntent) => {
    setIntendedRoleState(role);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(INTENT_STORAGE_KEY, role);
      } catch {
        // Ignore storage errors
      }
      try {
        window.sessionStorage.setItem(INTENT_STORAGE_KEY, role);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const loadUserProfile = useCallback(async (user: User) => {
    setProfileLoadError(null);
    setAuthError(null);
    try {
      const normalizedEmail = (user.email || '').toLowerCase();
      const isBootstrapped =
        SCHOOL_INFO.superAdminEmails.some((e) => e.toLowerCase() === normalizedEmail) &&
        user.emailVerified;
      const isBootstrappedTreasurerUser =
        !isBootstrapped &&
        SCHOOL_INFO.treasurerEmails.some((e) => e.toLowerCase() === normalizedEmail) &&
        user.emailVerified;
      const isBootstrappedCashierUser =
        !isBootstrapped &&
        !isBootstrappedTreasurerUser &&
        SCHOOL_INFO.cashierEmails.some((e) => e.toLowerCase() === normalizedEmail) &&
        user.emailVerified;

      const resolveCashierEmployeeInfo = async (
        currentEmpId: string,
        currentNip: string
      ): Promise<{ employeeId: string; nip: string; position: string }> => {
        if (currentEmpId) {
          return {
            employeeId: currentEmpId,
            nip: currentNip,
            position: 'Staf TU / Kasir',
          };
        }
        try {
          const empSnap = await getDocs(query(collection(db, 'employees'), limit(100)));
          const matched = empSnap.docs
            .map((d) => ({
              id: d.id,
              ...(d.data() as {
                email?: string;
                nip?: string;
                position?: string;
              }),
            }))
            .find((e) => (e.email || '').toLowerCase() === normalizedEmail);
          if (matched) {
            return {
              employeeId: matched.id,
              nip: currentNip || matched.nip || '',
              position: matched.position || 'Staf TU / Kasir',
            };
          }
        } catch {
          // Non-blocking: Admin can link employee record later in Verifikasi Akun
        }
        return {
          employeeId: '',
          nip: currentNip,
          position: 'Staf TU / Kasir',
        };
      };

      const resolveTreasurerEmployeeInfo = async (
        currentEmpId: string,
        currentNip: string
      ): Promise<{ employeeId: string; nip: string; position: string }> => {
        if (currentEmpId) {
          return {
            employeeId: currentEmpId,
            nip: currentNip,
            position: 'Bendahara & Guru',
          };
        }
        try {
          const empSnap = await getDocs(query(collection(db, 'employees'), limit(100)));
          const empDocs = empSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as {
              email?: string;
              name?: string;
              nip?: string;
              position?: string;
            }),
          }));
          const matched =
            empDocs.find((e) => (e.email || '').toLowerCase() === normalizedEmail) ||
            empDocs.find((e) => e.id === 'emp_19820415') ||
            empDocs.find((e) => (e.name || '').toLowerCase().includes('eni utaminingsih'));
          if (matched) {
            return {
              employeeId: matched.id,
              nip: currentNip || matched.nip || '',
              position: matched.position || 'Bendahara & Guru',
            };
          }
        } catch {
          // Ignore lookup error if employee collection empty or unreachable
        }
        return {
          employeeId: '',
          nip: currentNip || '19820415200802',
          position: 'Bendahara & Guru',
        };
      };

      const userRef = doc(db, 'users', user.uid);
      let userSnap;
      try {
        userSnap = await getDoc(userRef);
      } catch (firstErr) {
        // Retry once after brief delay for flaky mobile connections after OAuth redirect/popup
        await new Promise((r) => setTimeout(r, 600));
        try {
          userSnap = await getDoc(userRef);
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(firstErr);
          setProfileLoadError(
            `Gagal memuat data akun dari server (${errMsg}). Periksa koneksi internet Anda lalu coba lagi.`
          );
          return;
        }
      }

      if (userSnap && userSnap.exists()) {
        const raw = userSnap.data() as Partial<UserProfile> & { createdAt?: unknown };
        const treasurerEmp = isBootstrappedTreasurerUser
          ? await resolveTreasurerEmployeeInfo(raw.employeeId || '', raw.nip || '')
          : null;
        const cashierEmp = isBootstrappedCashierUser
          ? await resolveCashierEmployeeInfo(raw.employeeId || '', raw.nip || '')
          : null;

        const normalized: UserProfile = {
          uid: raw.uid || user.uid,
          email: raw.email || user.email || '',
          name:
            raw.name ||
            user.displayName ||
            (isBootstrappedTreasurerUser
              ? SCHOOL_INFO.signatories.bendahara.name
              : isBootstrappedCashierUser
              ? 'Staf TU / Kasir'
              : ''),
          role: isBootstrapped
            ? 'admin'
            : isBootstrappedTreasurerUser
            ? 'treasurer'
            : isBootstrappedCashierUser
            ? 'cashier'
            : raw.role || 'parent',
          verificationStatus:
            isBootstrapped || isBootstrappedTreasurerUser || isBootstrappedCashierUser
              ? 'approved'
              : raw.verificationStatus || 'approved',
          studentId:
            isBootstrapped || isBootstrappedTreasurerUser || isBootstrappedCashierUser
              ? ''
              : raw.studentId || '',
          studentName:
            isBootstrapped || isBootstrappedTreasurerUser || isBootstrappedCashierUser
              ? ''
              : raw.studentName || '',
          employeeId: isBootstrapped
            ? ''
            : isBootstrappedTreasurerUser
            ? treasurerEmp?.employeeId || raw.employeeId || ''
            : isBootstrappedCashierUser
            ? cashierEmp?.employeeId || raw.employeeId || ''
            : raw.employeeId || '',
          requestedPosition:
            raw.requestedPosition ||
            (isBootstrapped
              ? normalizedEmail === 'bogotaacademiccenter@gmail.com'
                ? 'Superadmin 2'
                : 'Admin Tata Usaha'
              : isBootstrappedTreasurerUser
              ? treasurerEmp?.position || 'Bendahara & Guru'
              : isBootstrappedCashierUser
              ? cashierEmp?.position || 'Staf TU / Kasir'
              : ''),
          nip:
            raw.nip ||
            (isBootstrappedTreasurerUser
              ? treasurerEmp?.nip || '19820415200802'
              : isBootstrappedCashierUser
              ? cashierEmp?.nip || ''
              : ''),
          waNumber: raw.waNumber || '',
        };
        if (isBootstrapped) {
          const adminDocRef = doc(db, 'admins', user.uid);
          const adminSnap = await getDoc(adminDocRef);
          if (!adminSnap.exists()) {
            await setDoc(adminDocRef, {
              uid: user.uid,
              email: clampString(user.email || SCHOOL_INFO.adminEmail, MAX_LENGTHS.email),
              name: clampString(user.displayName || 'Superadmin SIABOGO', MAX_LENGTHS.name),
              createdAt: serverTimestamp(),
            });
          }
          if (
            !raw.verificationStatus ||
            raw.role !== 'admin' ||
            raw.verificationStatus !== 'approved'
          ) {
            await setDoc(userRef, {
              ...normalized,
              role: 'admin',
              verificationStatus: 'approved',
              studentId: '',
              studentName: '',
              employeeId: '',
              requestedPosition:
                normalizedEmail === 'bogotaacademiccenter@gmail.com'
                  ? 'Superadmin 2'
                  : 'Admin Tata Usaha',
              nip: raw.nip || '',
              createdAt: raw.createdAt || serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } else if (isBootstrappedTreasurerUser) {
          if (
            raw.role !== 'treasurer' ||
            raw.verificationStatus !== 'approved' ||
            raw.studentId !== '' ||
            raw.studentName !== '' ||
            (!raw.employeeId && Boolean(normalized.employeeId))
          ) {
            await updateDoc(userRef, {
              role: 'treasurer',
              verificationStatus: 'approved',
              studentId: '',
              studentName: '',
              employeeId: normalized.employeeId,
              requestedPosition: clampString(
                normalized.requestedPosition || 'Bendahara & Guru',
                MAX_LENGTHS.position
              ),
              nip: clampString(normalized.nip, MAX_LENGTHS.nip),
              name: clampString(
                normalized.name || SCHOOL_INFO.signatories.bendahara.name,
                MAX_LENGTHS.name
              ),
              updatedAt: serverTimestamp(),
            });
          }
        } else if (isBootstrappedCashierUser) {
          if (
            raw.role !== 'cashier' ||
            raw.verificationStatus !== 'approved' ||
            raw.studentId !== '' ||
            raw.studentName !== '' ||
            (!raw.employeeId && Boolean(normalized.employeeId))
          ) {
            await updateDoc(userRef, {
              role: 'cashier',
              verificationStatus: 'approved',
              studentId: '',
              studentName: '',
              employeeId: normalized.employeeId,
              requestedPosition: clampString(
                normalized.requestedPosition || 'Staf TU / Kasir',
                MAX_LENGTHS.position
              ),
              nip: clampString(normalized.nip, MAX_LENGTHS.nip),
              name: clampString(normalized.name || 'Staf TU / Kasir', MAX_LENGTHS.name),
              updatedAt: serverTimestamp(),
            });
          }
        }
        setUserProfile(normalized);
      } else if (isBootstrapped) {
        const adminName = clampString(user.displayName || 'Admin SIABOGO', MAX_LENGTHS.name);
        const adminEmail = clampString(user.email || SCHOOL_INFO.adminEmail, MAX_LENGTHS.email);

        try {
          const adminDocRef = doc(db, 'admins', user.uid);
          const adminSnap = await getDoc(adminDocRef);
          if (!adminSnap.exists()) {
            await setDoc(adminDocRef, {
              uid: user.uid,
              email: adminEmail,
              name: adminName,
              createdAt: serverTimestamp(),
            });
          }

          const newAdminProfile: UserProfile = {
            uid: user.uid,
            email: adminEmail,
            name: adminName,
            role: 'admin',
            verificationStatus: 'approved',
            studentId: '',
            studentName: '',
            employeeId: '',
            requestedPosition:
              normalizedEmail === 'bogotaacademiccenter@gmail.com'
                ? 'Superadmin 2'
                : 'Admin Tata Usaha',
            nip: '',
            waNumber: '',
          };
          await setDoc(userRef, {
            ...newAdminProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setUserProfile(newAdminProfile);
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
        }
      } else if (isBootstrappedTreasurerUser) {
        const treasurerEmp = await resolveTreasurerEmployeeInfo('', '');
        const treasurerName = clampString(
          user.displayName || SCHOOL_INFO.signatories.bendahara.name,
          MAX_LENGTHS.name
        );
        const treasurerEmail = clampString(user.email || '', MAX_LENGTHS.email).toLowerCase();
        const newTreasurerProfile: UserProfile = {
          uid: user.uid,
          email: treasurerEmail,
          name: treasurerName,
          role: 'treasurer',
          verificationStatus: 'approved',
          studentId: '',
          studentName: '',
          employeeId: treasurerEmp.employeeId,
          requestedPosition: clampString(treasurerEmp.position, MAX_LENGTHS.position),
          nip: clampString(treasurerEmp.nip, MAX_LENGTHS.nip),
          waNumber: '',
        };
        try {
          await setDoc(userRef, {
            ...newTreasurerProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setUserProfile(newTreasurerProfile);
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
        }
      } else if (isBootstrappedCashierUser) {
        const cashierEmp = await resolveCashierEmployeeInfo('', '');
        const cashierName = clampString(
          user.displayName || 'Staf TU / Kasir',
          MAX_LENGTHS.name
        );
        const cashierEmail = clampString(user.email || '', MAX_LENGTHS.email).toLowerCase();
        const newCashierProfile: UserProfile = {
          uid: user.uid,
          email: cashierEmail,
          name: cashierName,
          role: 'cashier',
          verificationStatus: 'approved',
          studentId: '',
          studentName: '',
          employeeId: cashierEmp.employeeId,
          requestedPosition: clampString(cashierEmp.position, MAX_LENGTHS.position),
          nip: clampString(cashierEmp.nip, MAX_LENGTHS.nip),
          waNumber: '',
        };
        try {
          await setDoc(userRef, {
            ...newCashierProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setUserProfile(newCashierProfile);
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
        }
      } else {
        let isManualAdmin = false;
        try {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          isManualAdmin = adminSnap.exists();
        } catch {
          isManualAdmin = false;
        }

        if (isManualAdmin) {
          const fallbackAdmin: UserProfile = {
            uid: user.uid,
            email: user.email || '',
            name: user.displayName || 'Admin Sekolah',
            role: 'admin',
            verificationStatus: 'approved',
            studentId: '',
            studentName: '',
            employeeId: '',
            requestedPosition: 'Admin Sekolah',
            nip: '',
            waNumber: '',
          };
          setUserProfile(fallbackAdmin);
        } else {
          setUserProfile(null);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat profil pengguna.';
      setProfileLoadError(msg);
    }
  }, []);

  useEffect(() => {
    testConnection();

    getRedirectResult(auth).catch((err) => {
      const code = getAuthErrorCode(err);
      if (code && code !== 'auth/popup-closed-by-user') {
        setAuthError(mapFirebaseAuthError(err));
      }
    });

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setFirebaseUser(null);
        setUserProfile(null);
        setLinkedStudent(null);
        setLinkedEmployee(null);
        setProfileLoadError(null);
        setAuthReady(true);
        return;
      }

      setFirebaseUser(user);
      await loadUserProfile(user);
      setAuthReady(true);
    });

    return unsubscribeAuth;
  }, [loadUserProfile]);

  const retryLoadProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoadingAuth(true);
    try {
      await loadUserProfile(auth.currentUser);
    } finally {
      setLoadingAuth(false);
    }
  }, [loadUserProfile]);

  // Live listener on own /users/{uid} so pending staff/principal approvals unlock in real time
  const currentUid = firebaseUser?.uid || '';
  useEffect(() => {
    if (!authReady || !currentUid) return;
    const unsubscribe = onSnapshot(
      doc(db, 'users', currentUid),
      (snap) => {
        // Ignore latency-compensated local writes so downstream listeners wait for server commit
        if (!snap.exists() || snap.metadata.hasPendingWrites) return;
        const raw = snap.data() as Partial<UserProfile>;
        setUserProfile({
          uid: raw.uid || currentUid,
          email: raw.email || '',
          name: raw.name || '',
          role: raw.role || 'parent',
          verificationStatus: raw.verificationStatus || 'approved',
          studentId: raw.studentId || '',
          studentName: raw.studentName || '',
          employeeId: raw.employeeId || '',
          requestedPosition: raw.requestedPosition || '',
          nip: raw.nip || '',
          waNumber: raw.waNumber || '',
        });
      },
      (error) => {
        console.error('Firestore Error (users listener):', error);
        setProfileLoadError(
          'Koneksi ke profil akun sedang terganggu. Silakan muat ulang jika data belum tampil.'
        );
      }
    );
    return unsubscribe;
  }, [authReady, currentUid]);

  // Real-time listener for linked student when logged in as parent
  const linkedStudentId =
    userProfile?.role === 'parent' && userProfile.studentId ? userProfile.studentId : '';

  useEffect(() => {
    if (!authReady || !firebaseUser || !linkedStudentId) {
      return;
    }

    let cancelled = false;
    const clearOrphanedStudentLink = async (reason: string) => {
      if (cancelled) return;
      setLinkedStudent(null);
      setAuthError(reason);
      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          studentId: '',
          studentName: '',
          verificationStatus: 'approved',
          employeeId: '',
          requestedPosition: '',
          nip: '',
          updatedAt: serverTimestamp(),
        });
        if (!cancelled) {
          setUserProfile((prev) =>
            prev ? { ...prev, studentId: '', studentName: '' } : prev
          );
        }
      } catch (cleanupErr) {
        console.error('Failed to clear orphaned student link:', cleanupErr);
      }
    };

    const studentRef = doc(db, 'students', linkedStudentId);
    const unsubscribe = onSnapshot(
      studentRef,
      (snap) => {
        if (snap.exists()) {
          setLinkedStudent({
            id: snap.id,
            ...(snap.data() as Omit<StudentRecord, 'id'>),
          });
        } else {
          void clearOrphanedStudentLink(
            'Data siswa yang sebelumnya terhubung tidak ditemukan. Silakan pilih kembali nama siswa.'
          );
        }
      },
      (error) => {
        const msg = error instanceof Error ? error.message : String(error);
        const code = (error as { code?: string })?.code || '';
        console.error(
          'Firestore Error (students listener):',
          JSON.stringify({
            error: msg,
            code,
            operationType: OperationType.GET,
            path: `students/${linkedStudentId}`,
            userId: firebaseUser.uid,
          })
        );
        if (code === 'permission-denied' || msg.includes('PERMISSION_DENIED')) {
          void clearOrphanedStudentLink(
            'Tautan data siswa telah direset atau diubah oleh Admin. Silakan pilih kembali nama siswa pada menu pendaftaran.'
          );
        } else {
          setAuthError('Koneksi ke data siswa sedang terganggu. Memuat ulang otomatis...');
        }
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authReady, firebaseUser, linkedStudentId]);

  // Real-time listener for linked employee when approved staff, principal, treasurer, or cashier
  const linkedEmployeeId =
    (userProfile?.role === 'staff' ||
      userProfile?.role === 'principal' ||
      userProfile?.role === 'treasurer' ||
      userProfile?.role === 'cashier') &&
    userProfile.verificationStatus === 'approved' &&
    userProfile.employeeId
      ? userProfile.employeeId
      : '';

  useEffect(() => {
    if (!authReady || !firebaseUser || !linkedEmployeeId) {
      return;
    }

    const empRef = doc(db, 'employees', linkedEmployeeId);
    const unsubscribe = onSnapshot(
      empRef,
      (snap) => {
        if (snap.exists()) {
          setLinkedEmployee(
            normalizeEmployee({
              id: snap.id,
              ...(snap.data() as Record<string, unknown>),
            })
          );
        } else {
          setLinkedEmployee(null);
        }
      },
      (error) => {
        console.error('Firestore Error (employees listener):', error);
        setAuthError('Data kepegawaian sedang diperbarui atau akses berubah.');
      }
    );

    return unsubscribe;
  }, [authReady, firebaseUser, linkedEmployeeId]);

  const activeLinkedStudent = linkedStudentId ? linkedStudent : null;
  const activeLinkedEmployee = linkedEmployeeId ? linkedEmployee : null;

  const signInWithGoogle = useCallback(
    async (roleHint?: LoginRoleIntent) => {
      if (roleHint) {
        setIntendedRole(roleHint);
      }
      setLoadingAuth(true);
      setAuthError(null);

      try {
        await signInWithPopup(auth, googleProvider);
      } catch (err) {
        const code = getAuthErrorCode(err);
        if (code === 'auth/popup-closed-by-user') {
          return;
        }

        const isTopLevelWindow =
          typeof window !== 'undefined' && window.self === window.top;

        if (
          isTopLevelWindow &&
          (code === 'auth/popup-blocked' ||
            code === 'auth/operation-not-supported-in-this-environment')
        ) {
          try {
            await signInWithRedirect(auth, googleProvider);
            return;
          } catch (redirectErr) {
            setAuthError(mapFirebaseAuthError(redirectErr));
            return;
          }
        }

        setAuthError(mapFirebaseAuthError(err));
      } finally {
        setLoadingAuth(false);
      }
    },
    [setIntendedRole]
  );

  const signOutUser = useCallback(async () => {
    setLoadingAuth(true);
    try {
      await signOut(auth);
      setUserProfile(null);
      setLinkedStudent(null);
      setLinkedEmployee(null);
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  const registerParentAccount = useCallback(
    async ({
      student,
      parentName,
      parentWa,
    }: {
      student: StudentDirectoryItem;
      parentName: string;
      parentWa: string;
    }) => {
      if (!firebaseUser || !firebaseUser.email) {
        throw new Error('Akun Google belum terautentikasi.');
      }

      const cleanParentName = clampString(parentName, MAX_LENGTHS.name);
      const cleanWa = clampString(normalizeWaNumber(parentWa), MAX_LENGTHS.waNumber);
      const cleanEmail = clampString(firebaseUser.email, MAX_LENGTHS.email).toLowerCase();

      if (!cleanParentName || !cleanWa) {
        throw new Error('Nama orang tua dan nomor WhatsApp wajib diisi.');
      }

      const batch = writeBatch(db);
      const userRef = doc(db, 'users', firebaseUser.uid);
      const studentRef = doc(db, 'students', student.studentId);
      const dirRef = doc(db, 'studentDirectory', student.studentId);

      const newProfile: UserProfile = {
        uid: firebaseUser.uid,
        email: cleanEmail,
        name: cleanParentName,
        role: 'parent',
        verificationStatus: 'approved',
        studentId: student.studentId,
        studentName: clampString(student.name, MAX_LENGTHS.name),
        employeeId: '',
        requestedPosition: '',
        nip: '',
        waNumber: cleanWa,
      };

      if (userProfile) {
        batch.update(userRef, {
          studentId: student.studentId,
          studentName: clampString(student.name, MAX_LENGTHS.name),
          name: cleanParentName,
          waNumber: cleanWa,
          verificationStatus: 'approved',
          employeeId: '',
          requestedPosition: '',
          nip: '',
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(userRef, {
          ...newProfile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.update(studentRef, {
        parentUid: firebaseUser.uid,
        parentName: cleanParentName,
        parentWa: cleanWa,
        parentEmail: cleanEmail,
        updatedAt: serverTimestamp(),
      });

      batch.update(dirRef, {
        isLinked: true,
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
        setUserProfile(newProfile);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Missing or insufficient permissions') || msg.includes('PERMISSION_DENIED')) {
          throw new Error(
            'Siswa ini sudah terhubung dengan akun orang tua lain atau email Google Anda tidak cocok dengan data yang didaftarkan admin sekolah.'
          );
        }
        handleFirestoreError(err, OperationType.WRITE, `students/${student.studentId}`);
      }
    },
    [firebaseUser, userProfile]
  );

  const registerStaffAccount = useCallback(
    async ({
      role,
      fullName,
      nip,
      position,
      waNumber,
      selectedEmployeeId,
    }: {
      role: 'staff' | 'principal' | 'cashier';
      fullName: string;
      nip: string;
      position: string;
      waNumber: string;
      selectedEmployeeId?: string;
    }) => {
      if (!firebaseUser || !firebaseUser.email) {
        throw new Error('Akun Google belum terautentikasi.');
      }

      const cleanName = clampString(fullName, MAX_LENGTHS.name);
      const cleanNip = clampString(nip, MAX_LENGTHS.nip);
      const cleanPosition = clampString(
        position ||
          (role === 'principal'
            ? 'Kepala Sekolah'
            : role === 'cashier'
            ? 'Staf TU / Kasir'
            : 'Guru / Karyawan'),
        MAX_LENGTHS.position
      );
      const cleanWa = clampString(normalizeWaNumber(waNumber), MAX_LENGTHS.waNumber);
      const cleanEmail = clampString(firebaseUser.email, MAX_LENGTHS.email).toLowerCase();

      if (!cleanName || !cleanWa) {
        throw new Error('Nama lengkap dan nomor WhatsApp wajib diisi.');
      }

      const newProfile: UserProfile = {
        uid: firebaseUser.uid,
        email: cleanEmail,
        name: cleanName,
        role,
        verificationStatus: 'pending',
        studentId: '',
        studentName: '',
        employeeId: selectedEmployeeId || '',
        requestedPosition: cleanPosition,
        nip: cleanNip,
        waNumber: cleanWa,
      };

      try {
        await setDoc(doc(db, 'users', firebaseUser.uid), {
          ...newProfile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setUserProfile(newProfile);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${firebaseUser.uid}`);
      }
    },
    [firebaseUser]
  );

  const updateParentContact = useCallback(
    async ({ parentName, parentWa }: { parentName: string; parentWa: string }) => {
      if (!firebaseUser || !userProfile || !userProfile.studentId) return;
      const cleanName = clampString(parentName, MAX_LENGTHS.name);
      const cleanWa = clampString(normalizeWaNumber(parentWa), MAX_LENGTHS.waNumber);
      if (!cleanName || !cleanWa) {
        throw new Error('Nama dan nomor WhatsApp tidak boleh kosong.');
      }

      const batch = writeBatch(db);
      batch.update(doc(db, 'users', firebaseUser.uid), {
        name: cleanName,
        waNumber: cleanWa,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'students', userProfile.studentId), {
        parentName: cleanName,
        parentWa: cleanWa,
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
        setUserProfile((prev) => (prev ? { ...prev, name: cleanName, waNumber: cleanWa } : prev));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `students/${userProfile.studentId}`);
      }
    },
    [firebaseUser, userProfile]
  );

  const isSuperAdmin =
    Boolean(firebaseUser) &&
    Boolean(firebaseUser?.emailVerified) &&
    SCHOOL_INFO.superAdminEmails.some(
      (e) => e.toLowerCase() === (firebaseUser?.email || '').toLowerCase()
    );

  const isAdmin =
    Boolean(firebaseUser) &&
    (userProfile?.role === 'admin' || isSuperAdmin);

  const isTreasurer =
    authReady &&
    Boolean(firebaseUser) &&
    !isAdmin &&
    ((Boolean(firebaseUser?.emailVerified) &&
      SCHOOL_INFO.treasurerEmails.some(
        (e) => e.toLowerCase() === (firebaseUser?.email || '').toLowerCase()
      )) ||
      (userProfile?.role === 'treasurer' && userProfile?.verificationStatus === 'approved'));

  const isApprovedCashier =
    authReady &&
    Boolean(firebaseUser) &&
    !isAdmin &&
    !isTreasurer &&
    ((Boolean(firebaseUser?.emailVerified) &&
      SCHOOL_INFO.cashierEmails.some(
        (e) => e.toLowerCase() === (firebaseUser?.email || '').toLowerCase()
      )) ||
      (userProfile?.role === 'cashier' && userProfile?.verificationStatus === 'approved'));

  const canUploadPayrollExcel =
    Boolean(firebaseUser) &&
    ((isAdmin && (isSuperAdmin || userProfile?.role === 'admin')) || isApprovedCashier);

  const isStaffFamily =
    userProfile?.role === 'staff' ||
    userProfile?.role === 'principal' ||
    userProfile?.role === 'cashier';

  const isPendingVerification =
    authReady &&
    Boolean(firebaseUser) &&
    !isAdmin &&
    !isTreasurer &&
    !isApprovedCashier &&
    isStaffFamily &&
    userProfile?.verificationStatus === 'pending';

  const isRejectedVerification =
    authReady &&
    Boolean(firebaseUser) &&
    !isAdmin &&
    !isTreasurer &&
    !isApprovedCashier &&
    isStaffFamily &&
    userProfile?.verificationStatus === 'rejected';

  const isApprovedStaffOrPrincipal =
    authReady &&
    Boolean(firebaseUser) &&
    !isAdmin &&
    !isTreasurer &&
    !isApprovedCashier &&
    (userProfile?.role === 'staff' || userProfile?.role === 'principal') &&
    userProfile?.verificationStatus === 'approved';

  const needsRoleRegistration =
    authReady &&
    Boolean(firebaseUser) &&
    !isAdmin &&
    !isTreasurer &&
    !isApprovedCashier &&
    (!userProfile || (userProfile.role === 'parent' && !userProfile.studentId));

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userProfile,
        linkedStudent: activeLinkedStudent,
        linkedEmployee: activeLinkedEmployee,
        authReady,
        loadingAuth,
        authError,
        profileLoadError,
        isInAppBrowser,
        intendedRole,
        setIntendedRole,
        isAdmin,
        isSuperAdmin,
        isTreasurer,
        isApprovedCashier,
        canUploadPayrollExcel,
        isApprovedStaffOrPrincipal,
        isPendingVerification,
        isRejectedVerification,
        needsRoleRegistration,
        signInWithGoogle,
        retryLoadProfile,
        signOutUser,
        registerParentAccount,
        registerStaffAccount,
        updateParentContact,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
