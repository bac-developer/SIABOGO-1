'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  LogOut,
  Menu,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { db } from '@/lib/firebase';
import { useAuth } from './AuthContext';
import { MonthlyReportRecord, PayrollRecord, SCHOOL_INFO } from '@/lib/types';
import { formatDateId, formatRupiah, normalizePayroll } from '@/lib/format';
import { downloadSalarySlipPdf } from '@/lib/pdf';
import { SalarySlipModal } from './SalarySlipModal';

type StaffTab = 'slip-gaji' | 'laporan-sekolah';

export function StaffDashboard() {
  const {
    firebaseUser,
    userProfile,
    linkedEmployee,
    authReady,
    isApprovedStaffOrPrincipal,
    signOutUser,
  } = useAuth();

  const isPrincipal = userProfile?.role === 'principal';
  const [activeTab, setActiveTab] = useState<StaffTab>('slip-gaji');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [monthlyReports, setMonthlyReports] = useState<MonthlyReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSlip, setSelectedSlip] = useState<PayrollRecord | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const employeeId = userProfile?.employeeId || '';

  useEffect(() => {
    if (!authReady || !firebaseUser || !isApprovedStaffOrPrincipal || !employeeId) {
      return;
    }

    const qPayrolls = query(
      collection(db, 'payrolls'),
      where('employeeId', '==', employeeId),
      limit(100)
    );

    const unsubPayrolls = onSnapshot(
      qPayrolls,
      (snap) => {
        const list: PayrollRecord[] = snap.docs.map((d) =>
          normalizePayroll({
            id: d.id,
            ...(d.data() as Record<string, unknown>),
          })
        );
        list.sort((a, b) => (b.monthKey || '').localeCompare(a.monthKey || ''));
        setPayrolls(list);
        setLoading(false);
      },
      (err) => {
        console.error('Staff payrolls snapshot error:', err);
        setLoading(false);
        setActionError('Gagal memuat data slip gaji. Silakan muat ulang halaman.');
      }
    );

    let unsubReports: (() => void) | undefined;
    if (isPrincipal) {
      unsubReports = onSnapshot(
        query(collection(db, 'monthlyReports'), limit(24)),
        (snap) => {
          const list: MonthlyReportRecord[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MonthlyReportRecord, 'id'>),
          }));
          list.sort((a, b) => b.monthKey.localeCompare(a.monthKey));
          setMonthlyReports(list);
        },
        (err) => {
          console.error('Principal reports snapshot error:', err);
          setActionError('Gagal memuat arsip laporan bulanan sekolah.');
        }
      );
    }

    return () => {
      unsubPayrolls();
      if (unsubReports) unsubReports();
    };
  }, [authReady, firebaseUser, isApprovedStaffOrPrincipal, employeeId, isPrincipal]);

  const handleDownloadSlip = async (payroll: PayrollRecord) => {
    setActionError(null);
    try {
      await downloadSalarySlipPdf(payroll);
    } catch (err) {
      console.error('Salary slip PDF error:', err);
      setActionError(err instanceof Error ? err.message : 'Gagal mengunduh slip gaji PDF.');
    }
  };

  const stats = useMemo(() => {
    const currentYear = String(new Date().getFullYear());
    const issuedSlips = payrolls.filter(
      (p) => p.status === 'Disetujui Bendahara' || p.status === 'Dibayarkan'
    );
    const paidSlips = payrolls.filter((p) => p.status === 'Dibayarkan');
    const latestSlip = issuedSlips[0] || payrolls[0] || null;
    const totalPaidYear = paidSlips
      .filter((p) => (p.monthKey || '').startsWith(currentYear))
      .reduce((sum, p) => sum + p.netSalary, 0);

    return {
      latestNet: latestSlip ? latestSlip.netSalary : 0,
      latestPeriod: latestSlip ? latestSlip.period : 'Belum ada slip',
      totalPaidYear,
      paidCount: paidSlips.length,
      totalSlips: issuedSlips.length,
    };
  }, [payrolls]);

  const navItems: Array<{ id: StaffTab; label: string; icon: React.ReactNode }> = [
    { id: 'slip-gaji', label: 'Slip Gaji Saya', icon: <Wallet className="w-4 h-4" /> },
    ...(isPrincipal
      ? [
          {
            id: 'laporan-sekolah' as StaffTab,
            label: 'Rekap Keuangan Sekolah',
            icon: <BarChart3 className="w-4 h-4" />,
          },
        ]
      : []),
  ];

  const roleDisplay = isPrincipal ? 'Kepala Sekolah' : 'Guru / Karyawan (GTK)';

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-slate-200 shrink-0">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-3">
          <Image
            src={SCHOOL_INFO.logoUrl}
            alt={`Logo ${SCHOOL_INFO.schoolName}`}
            width={36}
            height={36}
            referrerPolicy="no-referrer"
            className="w-9 h-9 object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="text-base font-bold tracking-tight text-slate-900 leading-tight">
              {SCHOOL_INFO.portalName}
            </div>
            <div className="text-xs text-slate-500 mt-0.5 truncate">Portal {roleDisplay}</div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                activeTab === item.id
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-2">
          <div className="space-y-0.5">
            <div className="font-semibold text-slate-900 truncate">
              {linkedEmployee?.name || userProfile?.name}
            </div>
            <div className="truncate">
              {linkedEmployee?.position || userProfile?.requestedPosition}
            </div>
            <div className="font-mono text-[11px] truncate">
              NIP {linkedEmployee?.nip || userProfile?.nip || '-'}
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 space-y-0.5">
            <div className="font-medium text-slate-700">{SCHOOL_INFO.schoolName}</div>
            <div>{SCHOOL_INFO.address}</div>
            <div className="font-mono">Telp. {SCHOOL_INFO.phone}</div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Image
                  src={SCHOOL_INFO.logoUrl}
                  alt={`Logo ${SCHOOL_INFO.schoolName}`}
                  width={28}
                  height={28}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 object-contain shrink-0"
                />
                <span className="font-bold text-slate-900 truncate">
                  {SCHOOL_INFO.portalName} {roleDisplay}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    activeTab === item.id
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="truncate">
              <div className="text-xs text-slate-500 truncate">
                {SCHOOL_INFO.schoolName} · {roleDisplay}
              </div>
              <h1 className="text-base font-semibold text-slate-900 truncate">
                {navItems.find((n) => n.id === activeTab)?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-600">
              {userProfile?.email}
            </span>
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

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto space-y-6">
          {actionError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-3 text-xs font-medium text-red-800">
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {actionError}
              </span>
              <button type="button" onClick={() => setActionError(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === 'slip-gaji' && (
            <>
              {/* Profile Summary Card */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                    <Briefcase className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs text-emerald-700 font-semibold">
                      Akun Terverifikasi Admin Tata Usaha
                    </div>
                    <h2 className="text-base font-bold text-slate-900 mt-0.5">
                      {linkedEmployee?.name || userProfile?.name}
                    </h2>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {linkedEmployee?.position || userProfile?.requestedPosition} ·{' '}
                      {linkedEmployee?.category || roleDisplay} · NIP{' '}
                      <span className="font-mono">
                        {linkedEmployee?.nip || userProfile?.nip || '-'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 shrink-0">
                  <div className="text-slate-500">Rekening Penerimaan Gaji</div>
                  <div className="font-mono font-semibold text-slate-900 mt-0.5">
                    {linkedEmployee?.bankName || '-'} · {linkedEmployee?.bankAccount || '-'}
                  </div>
                </div>
              </div>

              {/* 4 KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Gaji Bersih Terakhir</div>
                  <div className="text-xl font-bold font-mono text-emerald-700 tabular-nums mt-1.5">
                    {formatRupiah(stats.latestNet)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 truncate">{stats.latestPeriod}</div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Total Diterima Tahun Ini</div>
                  <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
                    {formatRupiah(stats.totalPaidYear)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {stats.paidCount} slip berstatus dibayarkan
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Gaji Pokok Terdaftar</div>
                  <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
                    {formatRupiah(linkedEmployee?.baseSalary || 0)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">Komponen gaji pokok bulanan</div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Total Slip Diterbitkan</div>
                  <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
                    {stats.totalSlips} Slip
                  </div>
                  <div className="text-xs text-slate-500 mt-1">Tersedia unduhan PDF resmi</div>
                </div>
              </div>

              {/* Payroll Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      Riwayat Slip Gaji Bulanan
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Klik Lihat Slip atau Unduh PDF untuk memperoleh bukti slip gaji berstempel
                      resmi {SCHOOL_INFO.schoolName}.
                    </p>
                  </div>
                </div>

                {loading ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Memuat data slip gaji...
                  </div>
                ) : payrolls.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Belum ada slip gaji yang diterbitkan oleh Bendahara / Admin Tata Usaha untuk
                    akun Anda.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                          <th className="py-3 px-4">Periode &amp; No. Slip</th>
                          <th className="py-3 px-4 text-right">Gaji Kotor</th>
                          <th className="py-3 px-4 text-right">Potongan</th>
                          <th className="py-3 px-4 text-right">Gaji Bersih</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {payrolls.map((p) => {
                          const totalDeduction = p.totalDeduction;
                          return (
                            <tr key={p.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-4">
                                <div className="font-semibold text-sm text-slate-900">
                                  {p.period}
                                </div>
                                <div className="font-mono text-slate-500 mt-0.5">
                                  {p.slipNumber}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                                {formatRupiah(p.grossSalary)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">
                                - {formatRupiah(totalDeduction)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-sm tabular-nums text-slate-900">
                                {formatRupiah(p.netSalary)}
                              </td>
                              <td className="py-3 px-4">
                                {p.status === 'Dibayarkan' ? (
                                  <div>
                                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 whitespace-nowrap">
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      Dibayarkan
                                    </span>
                                    {p.paidAt && (
                                      <div className="text-[11px] text-slate-500 mt-0.5">
                                        {formatDateId(p.paidAt)}
                                      </div>
                                    )}
                                  </div>
                                ) : p.status === 'Disetujui Bendahara' ? (
                                  <span className="inline-flex items-center gap-1.5 font-medium text-sky-700 whitespace-nowrap">
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    Disetujui Bendahara
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 whitespace-nowrap">
                                    <Clock className="w-3.5 h-3.5" />
                                    Menunggu Persetujuan Bendahara
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right">
                                {p.status === 'Draft' ? (
                                  <span className="text-[11px] text-slate-400">
                                    Menunggu persetujuan penerbitan
                                  </span>
                                ) : (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedSlip(p)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      Lihat Slip
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleDownloadSlip(p)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      Unduh PDF
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 2 (PRINCIPAL ONLY): REKAP KEUANGAN SEKOLAH */}
          {activeTab === 'laporan-sekolah' && isPrincipal && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">
                  Arsip Rekapitulasi Laporan Bulanan Keuangan Siswa
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ringkasan penerimaan dan tunggakan bulanan yang diarsipkan oleh Bendahara &amp;
                  Admin Tata Usaha untuk evaluasi Kepala Sekolah.
                </p>
              </div>

              {monthlyReports.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Belum ada arsip laporan bulanan yang diterbitkan Admin Tata Usaha.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-3 px-4">Periode</th>
                        <th className="py-3 px-4 text-right">Target Tagihan</th>
                        <th className="py-3 px-4 text-right">Terkumpul Lunas</th>
                        <th className="py-3 px-4 text-right">Menunggu Verifikasi</th>
                        <th className="py-3 px-4 text-right">Tunggakan</th>
                        <th className="py-3 px-4 text-right">Transaksi Lunas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {monthlyReports.map((rep) => (
                        <tr key={rep.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-semibold text-sm text-slate-900">
                            {rep.monthLabel}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {formatRupiah(rep.totalTarget)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                            {formatRupiah(rep.totalCollected)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-amber-700 tabular-nums">
                            {formatRupiah(rep.totalPending)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-red-700 tabular-nums">
                            {formatRupiah(rep.totalUnpaid)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {rep.paidCount} lunas · {rep.unpaidCount} belum
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      <SalarySlipModal payroll={selectedSlip} onClose={() => setSelectedSlip(null)} />
    </div>
  );
}
