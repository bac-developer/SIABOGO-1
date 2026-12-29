'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import {
  AlertCircle,
  Briefcase,
  GraduationCap,
  LogOut,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from './AuthContext';
import { fetchStaffDirectory, fetchStudentDirectory } from '@/lib/firestoreService';
import { SCHOOL_INFO, StaffDirectoryItem, StudentDirectoryItem } from '@/lib/types';

type RegistrationTab = 'parent' | 'staff' | 'cashier' | 'principal';

export function ParentRegistration() {
  const {
    firebaseUser,
    authError,
    intendedRole,
    signOutUser,
    registerParentAccount,
    registerStaffAccount,
  } = useAuth();

  const initialTab: RegistrationTab =
    intendedRole === 'staff' || intendedRole === 'principal' ? intendedRole : 'parent';

  const [activeTab, setActiveTab] = useState<RegistrationTab>(initialTab);

  // Parent registration state
  const [studentDirectory, setStudentDirectory] = useState<StudentDirectoryItem[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [parentName, setParentName] = useState(firebaseUser?.displayName || '');
  const [parentWa, setParentWa] = useState('');

  // Staff / Principal registration state
  const [staffDirectory, setStaffDirectory] = useState<StaffDirectoryItem[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(true);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [staffName, setStaffName] = useState(firebaseUser?.displayName || '');
  const [staffNip, setStaffNip] = useState('');
  const [staffPosition, setStaffPosition] = useState(
    initialTab === 'principal' ? 'Kepala Sekolah' : ''
  );
  const [staffWa, setStaffWa] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchStudentDirectory()
      .then((items) => {
        if (!active) return;
        setStudentDirectory(items);
        const firstAvailable = items.find((s) => !s.isLinked);
        if (firstAvailable) {
          setSelectedStudentId(firstAvailable.studentId);
        }
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat daftar nama siswa.');
      })
      .finally(() => {
        if (active) setLoadingStudents(false);
      });

    fetchStaffDirectory()
      .then((items) => {
        if (!active) return;
        setStaffDirectory(items);
      })
      .catch(() => {
        // Non-blocking: staff can still submit manual identity for Admin verification
      })
      .finally(() => {
        if (active) setLoadingStaff(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const filteredStudentDirectory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return studentDirectory;
    return studentDirectory.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q)
    );
  }, [studentDirectory, searchQuery]);

  const selectedStudent = useMemo(
    () => studentDirectory.find((s) => s.studentId === selectedStudentId) || null,
    [studentDirectory, selectedStudentId]
  );

  const filteredStaffDirectory = useMemo(() => {
    if (activeTab === 'principal') {
      return staffDirectory.filter(
        (s) => s.category === 'Kepala Sekolah' || s.position.toLowerCase().includes('kepala')
      );
    }
    return staffDirectory;
  }, [staffDirectory, activeTab]);

  const handleTabSwitch = (nextTab: RegistrationTab) => {
    setActiveTab(nextTab);
    setErrorMsg(null);
    setSelectedEmployeeId('');
    if (nextTab === 'principal') {
      setStaffPosition('Kepala Sekolah');
    } else if (nextTab === 'cashier') {
      setStaffPosition('Staf TU / Kasir');
    } else if (
      nextTab === 'staff' &&
      (staffPosition === 'Kepala Sekolah' || staffPosition === 'Staf TU / Kasir')
    ) {
      setStaffPosition('');
    }
  };

  const handleSelectDirectoryEmployee = (empId: string) => {
    setSelectedEmployeeId(empId);
    const matched = staffDirectory.find((e) => e.employeeId === empId);
    if (matched) {
      setStaffName(matched.name);
      setStaffNip(matched.nip);
      setStaffPosition(matched.position);
    }
  };

  const handleParentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedStudent) {
      setErrorMsg('Silakan pilih nama siswa dari menu dropdown.');
      return;
    }
    if (selectedStudent.isLinked) {
      setErrorMsg('Siswa ini sudah terhubung dengan akun orang tua lain.');
      return;
    }
    if (!parentName.trim()) {
      setErrorMsg('Silakan isi nama lengkap Orang Tua / Wali.');
      return;
    }
    if (!parentWa.trim() || parentWa.replace(/\D/g, '').length < 9) {
      setErrorMsg('Silakan isi nomor WhatsApp aktif yang valid (minimal 9 digit).');
      return;
    }

    setSubmitting(true);
    try {
      await registerParentAccount({
        student: selectedStudent,
        parentName,
        parentWa,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghubungkan akun orang tua.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!staffName.trim()) {
      setErrorMsg('Silakan isi nama lengkap Anda.');
      return;
    }
    if (!staffPosition.trim()) {
      setErrorMsg('Silakan isi jabatan atau unit tugas Anda.');
      return;
    }
    if (!staffWa.trim() || staffWa.replace(/\D/g, '').length < 9) {
      setErrorMsg('Silakan isi nomor WhatsApp aktif yang valid (minimal 9 digit).');
      return;
    }

    setSubmitting(true);
    try {
      await registerStaffAccount({
        role:
          activeTab === 'principal'
            ? 'principal'
            : activeTab === 'cashier'
            ? 'cashier'
            : 'staff',
        fullName: staffName,
        nip: staffNip,
        position: staffPosition,
        waNumber: staffWa,
        selectedEmployeeId: selectedEmployeeId || undefined,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim permintaan verifikasi akun.');
    } finally {
      setSubmitting(false);
    }
  };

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
                {SCHOOL_INFO.portalName} · Pendaftaran &amp; Sinkronisasi Akun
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
        <div className="max-w-2xl w-full bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div className="flex items-start gap-3 pb-5 border-b border-slate-200">
            <UserCheck className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Pilih Peran &amp; Lengkapi Data Akun SIABOGO
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Akun Google Anda siap didaftarkan ke portal {SCHOOL_INFO.schoolName}. Pilih peran
                yang sesuai di bawah ini.
              </p>
            </div>
          </div>

          <div className="mt-4 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
            <span>Akun Google Terautentikasi:</span>
            <span className="font-mono font-medium text-slate-900">{firebaseUser?.email}</span>
          </div>

          {intendedRole === 'admin' && (
            <div className="mt-4 p-3.5 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2.5 text-xs text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Akses Admin Tata Usaha Terbatas:</span> Akun Google{' '}
                <span className="font-mono">{firebaseUser?.email}</span> belum terdaftar sebagai
                Admin TU. Anda dapat keluar dan masuk dengan akun Admin resmi ({SCHOOL_INFO.adminEmail}),
                atau mendaftar sebagai Orang Tua / Guru di bawah ini.
              </div>
            </div>
          )}

          {/* Role Switcher Tabs */}
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => handleTabSwitch('parent')}
              className={`p-3 rounded-lg border text-left transition-colors flex items-center gap-2.5 ${
                activeTab === 'parent'
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <div>
                <div className="text-xs font-semibold">Orang Tua Siswa</div>
                <div
                  className={`text-[11px] ${
                    activeTab === 'parent' ? 'text-emerald-100' : 'text-slate-500'
                  }`}
                >
                  Akses via NIS
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleTabSwitch('staff')}
              className={`p-3 rounded-lg border text-left transition-colors flex items-center gap-2.5 ${
                activeTab === 'staff'
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Briefcase className="w-4 h-4 shrink-0" />
              <div>
                <div className="text-xs font-semibold">Guru / Karyawan</div>
                <div
                  className={`text-[11px] ${
                    activeTab === 'staff' ? 'text-emerald-100' : 'text-slate-500'
                  }`}
                >
                  Slip gaji pribadi
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleTabSwitch('cashier')}
              className={`p-3 rounded-lg border text-left transition-colors flex items-center gap-2.5 ${
                activeTab === 'cashier'
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Wallet className="w-4 h-4 shrink-0" />
              <div>
                <div className="text-xs font-semibold">TU / Kasir</div>
                <div
                  className={`text-[11px] ${
                    activeTab === 'cashier' ? 'text-emerald-100' : 'text-slate-500'
                  }`}
                >
                  Slip &amp; akses kasir
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleTabSwitch('principal')}
              className={`p-3 rounded-lg border text-left transition-colors flex items-center gap-2.5 ${
                activeTab === 'principal'
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <div>
                <div className="text-xs font-semibold">Kepala Sekolah</div>
                <div
                  className={`text-[11px] ${
                    activeTab === 'principal' ? 'text-emerald-100' : 'text-slate-500'
                  }`}
                >
                  Verifikasi admin
                </div>
              </div>
            </button>
          </div>

          {(errorMsg || authError) && (
            <div className="mt-4 p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg || authError}</span>
            </div>
          )}

          {/* TAB: ORANG TUA SISWA */}
          {activeTab === 'parent' && (
            <>
              {loadingStudents ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  Memuat direktori nama siswa...
                </div>
              ) : studentDirectory.length === 0 ? (
                <div className="mt-6 p-5 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-900">
                  <p className="font-semibold">Belum ada data siswa di sistem.</p>
                  <p className="text-xs text-amber-800 mt-1 leading-relaxed">
                    Admin Tata Usaha ({SCHOOL_INFO.adminEmail}) perlu mengunggah data siswa terlebih
                    dahulu sebelum orang tua dapat memilih nama siswa pada menu dropdown.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleParentSubmit} className="mt-6 space-y-5">
                  <div>
                    <label
                      htmlFor="filter-student"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Cari Nama / NIS Siswa (Opsional)
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="filter-student"
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Ketik nama siswa, NIS, atau kelas..."
                        className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="student-dropdown"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Pilih Nama Siswa <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="student-dropdown"
                      value={selectedStudentId}
                      onChange={(e) => setSelectedStudentId(e.target.value)}
                      required
                      className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                    >
                      <option value="">-- Pilih Nama Siswa --</option>
                      {filteredStudentDirectory.map((s) => (
                        <option key={s.studentId} value={s.studentId} disabled={s.isLinked}>
                          {s.name} — NIS {s.nis} · Kelas {s.className}
                          {s.isLinked ? ' (Sudah Terhubung)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="parent-name"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Nama Lengkap Orang Tua / Wali <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="parent-name"
                      type="text"
                      required
                      maxLength={120}
                      value={parentName}
                      onChange={(e) => setParentName(e.target.value)}
                      placeholder="Contoh: Ibu Maria Ratna Dewi"
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="parent-wa"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Nomor WhatsApp Orang Tua (Untuk Pengingat &amp; Notifikasi){' '}
                      <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="parent-wa"
                      type="tel"
                      required
                      maxLength={30}
                      value={parentWa}
                      onChange={(e) => setParentWa(e.target.value)}
                      placeholder="Contoh: 081234567890"
                      className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
                  >
                    {submitting ? 'Menyimpan & Menghubungkan...' : 'Simpan & Hubungkan Data Siswa'}
                  </button>
                </form>
              )}
            </>
          )}

          {/* TAB: GURU / KARYAWAN, TU / KASIR & KEPALA SEKOLAH */}
          {(activeTab === 'staff' || activeTab === 'cashier' || activeTab === 'principal') && (
            <form onSubmit={handleStaffSubmit} className="mt-6 space-y-5">
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2.5 text-xs text-amber-900">
                <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Memerlukan Verifikasi Admin Tata Usaha:</span>{' '}
                  {activeTab === 'cashier'
                    ? 'Setelah disetujui Admin, akun TU / Kasir dapat mengecek slip gaji pribadi, menginput pembayaran siswa, membuat slip gaji (Draft), serta menambah/mengedit nama guru pada penggajian.'
                    : 'Setelah Anda mengirim data kepegawaian, Admin akan memverifikasi identitas Anda sebelum akses Slip Gaji Digital dibuka.'}
                </div>
              </div>

              {!loadingStaff && filteredStaffDirectory.length > 0 && (
                <div>
                  <label
                    htmlFor="staff-dropdown"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Pilih Nama Anda dari Direktori Pegawai (Opsional)
                  </label>
                  <select
                    id="staff-dropdown"
                    value={selectedEmployeeId}
                    onChange={(e) => handleSelectDirectoryEmployee(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  >
                    <option value="">-- Isi manual atau pilih dari direktori sekolah --</option>
                    {filteredStaffDirectory.map((emp) => (
                      <option
                        key={emp.employeeId}
                        value={emp.employeeId}
                        disabled={emp.isLinked}
                      >
                        {emp.name} · {emp.position}
                        {emp.nip ? ` (NIP ${emp.nip})` : ''}
                        {emp.isLinked ? ' (Sudah Terhubung)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="staff-name"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Nama Lengkap &amp; Gelar <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="staff-name"
                    type="text"
                    required
                    maxLength={120}
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="Contoh: Yohanes Krisna Wibowo, S.Pd"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </div>

                <div>
                  <label
                    htmlFor="staff-nip"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    NIP / NUPTK / NIK Pegawai
                  </label>
                  <input
                    id="staff-nip"
                    type="text"
                    maxLength={40}
                    value={staffNip}
                    onChange={(e) => setStaffNip(e.target.value)}
                    placeholder="Contoh: 19870910201104"
                    className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="staff-position"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Jabatan / Unit Tugas <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="staff-position"
                    type="text"
                    required
                    maxLength={120}
                    value={staffPosition}
                    onChange={(e) => setStaffPosition(e.target.value)}
                    placeholder={
                      activeTab === 'principal'
                        ? 'Kepala Sekolah'
                        : 'Contoh: Guru Kelas 4A / Staf TU'
                    }
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </div>

                <div>
                  <label
                    htmlFor="staff-wa"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Nomor WhatsApp Aktif <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="staff-wa"
                    type="tel"
                    required
                    maxLength={30}
                    value={staffWa}
                    onChange={(e) => setStaffWa(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                {submitting
                  ? 'Mengirim Permintaan...'
                  : 'Ajukan Verifikasi Akun ke Admin Tata Usaha'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
