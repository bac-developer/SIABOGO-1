'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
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
  intendedRole: LoginRoleIntent;
  setIntendedRole: (role: LoginRoleIntent) => void;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  canUploadPayrollExcel: boolean;
  isApprovedStaffOrPrincipal: boolean;
  isPendingVerification: boolean;
  isRejectedVerification: boolean;
  needsRoleRegistration: boolean;
  signInWithGoogle: (roleHint?: LoginRoleIntent) => Promise<void>;
  signOutUser: () => Promise<void>;
  registerParentAccount: (params: {
    student: StudentDirectoryItem;
    parentName: string;
    parentWa: string;
  }) => Promise<void>;
  registerStaffAccount: (params: {
    role: 'staff' | 'principal';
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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [linkedStudent, setLinkedStudent] = useState<StudentRecord | null>(null);
  const [linkedEmployee, setLinkedEmployee] = useState<EmployeeRecord | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [intendedRole, setIntendedRoleState] = useState<LoginRoleIntent>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.sessionStorage.getItem(INTENT_STORAGE_KEY);
      if (saved === 'parent' || saved === 'staff' || saved === 'principal' || saved === 'admin') {
        return saved;
      }
    }
    return 'parent';
  });

  const setIntendedRole = useCallback((role: LoginRoleIntent) => {
    setIntendedRoleState(role);
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(INTENT_STORAGE_KEY, role);
    }
  }, []);

  useEffect(() => {
    testConnection();

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      setAuthError(null);
      if (!user) {
        setFirebaseUser(null);
        setUserProfile(null);
        setLinkedStudent(null);
        setLinkedEmployee(null);
        setAuthReady(true);
        return;
      }

      setFirebaseUser(user);
      try {
        const normalizedEmail = (user.email || '').toLowerCase();
        const isBootstrapped =
          SCHOOL_INFO.superAdminEmails.some((e) => e.toLowerCase() === normalizedEmail) &&
          user.emailVerified;

        const userRef = doc(db, 'users', user.uid);
        let userSnap;
        try {
          userSnap = await getDoc(userRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        }

        if (userSnap && userSnap.exists()) {
          const raw = userSnap.data() as Partial<UserProfile>;
          const normalized: UserProfile = {
            uid: raw.uid || user.uid,
            email: raw.email || user.email || '',
            name: raw.name || user.displayName || '',
            role: isBootstrapped ? 'admin' : raw.role || 'parent',
            verificationStatus: isBootstrapped ? 'approved' : raw.verificationStatus || 'approved',
            studentId: isBootstrapped ? '' : raw.studentId || '',
            studentName: isBootstrapped ? '' : raw.studentName || '',
            employeeId: isBootstrapped ? '' : raw.employeeId || '',
            requestedPosition:
              raw.requestedPosition ||
              (isBootstrapped
                ? normalizedEmail === 'bogotaacademiccenter@gmail.com'
                  ? 'Superadmin 2'
                  : 'Admin Tata Usaha'
                : ''),
            nip: raw.nip || '',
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
              await updateDoc(userRef, {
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
        setAuthError(msg);
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribeAuth;
  }, []);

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
        handleFirestoreError(error, OperationType.GET, `users/${currentUid}`);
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
        console.error(
          'Firestore Error (students listener):',
          JSON.stringify({
            error: msg,
            operationType: OperationType.GET,
            path: `students/${linkedStudentId}`,
            userId: firebaseUser.uid,
          })
        );
        void clearOrphanedStudentLink(
          'Tautan data siswa telah direset atau diubah oleh Admin. Silakan pilih kembali nama siswa pada menu pendaftaran.'
        );
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authReady, firebaseUser, linkedStudentId]);

  // Real-time listener for linked employee when approved staff/principal
  const linkedEmployeeId =
    (userProfile?.role === 'staff' || userProfile?.role === 'principal') &&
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
        handleFirestoreError(error, OperationType.GET, `employees/${linkedEmployeeId}`);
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
        const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
        if (!msg.includes('popup-closed-by-user')) {
          setAuthError(msg);
        }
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
      const cleanEmail = clampString(firebaseUser.email, MAX_LENGTHS.email);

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
      role: 'staff' | 'principal';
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
        position || (role === 'principal' ? 'Kepala Sekolah' : 'Guru / Karyawan'),
        MAX_LENGTHS.position
      );
      const cleanWa = clampString(normalizeWaNumber(waNumber), MAX_LENGTHS.waNumber);
      const cleanEmail = clampString(firebaseUser.email, MAX_LENGTHS.email);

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

  const canUploadPayrollExcel =
    Boolean(firebaseUser) &&
    isAdmin &&
    (isSuperAdmin || userProfile?.role === 'admin');

  const isStaffOrPrincipal =
    userProfile?.role === 'staff' || userProfile?.role === 'principal';

  const isPendingVerification =
    authReady &&
    Boolean(firebaseUser) &&
    !isAdmin &&
    isStaffOrPrincipal &&
    userProfile?.verificationStatus === 'pending';

  const isRejectedVerification =
    authReady &&
    Boolean(firebaseUser) &&
    !isAdmin &&
    isStaffOrPrincipal &&
    userProfile?.verificationStatus === 'rejected';

  const isApprovedStaffOrPrincipal =
    authReady &&
    Boolean(firebaseUser) &&
    !isAdmin &&
    isStaffOrPrincipal &&
    userProfile?.verificationStatus === 'approved';

  const needsRoleRegistration =
    authReady &&
    Boolean(firebaseUser) &&
    !isAdmin &&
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
        intendedRole,
        setIntendedRole,
        isAdmin,
        isSuperAdmin,
        canUploadPayrollExcel,
        isApprovedStaffOrPrincipal,
        isPendingVerification,
        isRejectedVerification,
        needsRoleRegistration,
        signInWithGoogle,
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
