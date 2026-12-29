'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
} from 'firebase/firestore';
import {
  AlertCircle,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Pencil,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { db } from '@/lib/firebase';
import { useAuth } from './AuthContext';
import {
  EmployeeRecord,
  MonthlyReportRecord,
  PAYMENT_TYPES,
  PaymentRecord,
  PaymentStatus,
  PaymentType,
  PayrollRecord,
  SCHOOL_INFO,
  SchoolSettingsRecord,
  StudentRecord,
} from '@/lib/types';
import {
  formatDateId,
  formatMonthLabel,
  formatRupiah,
  getCurrentMonthKey,
  getRecentMonthKeys,
  normalizeEmployee,
  normalizePayroll,
} from '@/lib/format';
import {
  adminUpdatePaymentStatus,
  treasurerApprovePayroll,
  treasurerApprovePayrollsBatch,
} from '@/lib/firestoreService';
import {
  downloadMonthlyPayrollReportPdf,
  downloadMonthlyReportPdf,
  downloadReceiptPdf,
  downloadSalarySlipPdf,
} from '@/lib/pdf';
import { ReceiptModal } from './ReceiptModal';
import { SalarySlipModal } from './SalarySlipModal';
import { TreasurerPaymentEditModal, TreasurerPayrollEditModal } from './TreasurerModals';

type TreasurerTab =
  | 'slip-pribadi'
  | 'persetujuan-gaji'
  | 'ringkasan-keuangan'
  | 'laporan-bulanan'
  | 'rincian-transaksi';

export function TreasurerDashboard() {
  const {
    firebaseUser,
    userProfile,
    linkedEmployee,
    authReady,
    isTreasurer,
    signOutUser,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<TreasurerTab>('persetujuan-gaji');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [reports, setReports] = useState<MonthlyReportRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [settings, setSettings] = useState<SchoolSettingsRecord | null>(null);
  const [loading, setLoading] = useState(true);

  const [payrollMonthFilter, setPayrollMonthFilter] = useState(getCurrentMonthKey());
  const [reportMonth, setReportMonth] = useState(getCurrentMonthKey());
  const [paySearch, setPaySearch] = useState('');
  const [payStatusFilter, setPayStatusFilter] = useState<'Semua' | PaymentStatus>('Semua');
  const [payTypeFilter, setPayTypeFilter] = useState<'Semua' | PaymentType>('Semua');
  const [payMonthFilter, setPayMonthFilter] = useState<'Semua' | string>('Semua');

  const [selectedSlip, setSelectedSlip] = useState<PayrollRecord | null>(null);
  const [editingPayroll, setEditingPayroll] = useState<PayrollRecord | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<PaymentRecord | null>(null);
  const [editingPayment, setEditingPayment] = useState<PaymentRecord | null>(null);
  const [verifyingPaymentId, setVerifyingPaymentId] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [batchApproving, setBatchApproving] = useState(false);

  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ msg, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser || !isTreasurer) return;

    const unsubStudents = onSnapshot(
      query(collection(db, 'students'), limit(1000)),
      (snap) => {
        const list: StudentRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StudentRecord, 'id'>),
        }));
        list.sort((a, b) => a.name.localeCompare(b.name));
        setStudents(list);
      },
      (err) => {
        console.error('Treasurer students snapshot error:', err);
        showToast('Gagal memuat data siswa.', 'error');
      }
    );

    const unsubPayments = onSnapshot(
      query(collection(db, 'payments'), limit(1500)),
      (snap) => {
        const list: PaymentRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PaymentRecord, 'id'>),
        }));
        list.sort((a, b) => (b.monthKey || '').localeCompare(a.monthKey || ''));
        setPayments(list);
      },
      (err) => {
        console.error('Treasurer payments snapshot error:', err);
        showToast('Gagal memuat laporan pembayaran.', 'error');
      }
    );

    const unsubReports = onSnapshot(
      query(collection(db, 'monthlyReports'), limit(36)),
      (snap) => {
        const list: MonthlyReportRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MonthlyReportRecord, 'id'>),
        }));
        list.sort((a, b) => b.monthKey.localeCompare(a.monthKey));
        setReports(list);
      },
      (err) => {
        console.error('Treasurer monthlyReports snapshot error:', err);
        showToast('Gagal memuat arsip laporan bulanan.', 'error');
      }
    );

    const unsubEmployees = onSnapshot(
      query(collection(db, 'employees'), limit(500)),
      (snap) => {
        const list: EmployeeRecord[] = snap.docs.map((d) =>
          normalizeEmployee({
            id: d.id,
            ...(d.data() as Record<string, unknown>),
          })
        );
        list.sort((a, b) => a.name.localeCompare(b.name));
        setEmployees(list);
      },
      (err) => {
        console.error('Treasurer employees snapshot error:', err);
        showToast('Gagal memuat daftar pegawai.', 'error');
      }
    );

    const unsubPayrolls = onSnapshot(
      query(collection(db, 'payrolls'), limit(1000)),
      (snap) => {
        const list: PayrollRecord[] = snap.docs.map((d) =>
          normalizePayroll({
            id: d.id,
            ...(d.data() as Record<string, unknown>),
          })
        );
        list.sort(
          (a, b) =>
            (b.monthKey || '').localeCompare(a.monthKey || '') ||
            a.employeeName.localeCompare(b.employeeName)
        );
        setPayrolls(list);
        setLoading(false);
      },
      (err) => {
        console.error('Treasurer payrolls snapshot error:', err);
        setLoading(false);
        showToast('Gagal memuat data penggajian.', 'error');
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, 'schoolSettings', 'default'),
      (snap) => {
        if (snap.exists()) {
          setSettings({
            id: snap.id,
            ...(snap.data() as Omit<SchoolSettingsRecord, 'id'>),
          });
        }
      },
      (err) => {
        console.error('Treasurer settings snapshot error:', err);
      }
    );

    return () => {
      unsubStudents();
      unsubPayments();
      unsubReports();
      unsubEmployees();
      unsubPayrolls();
      unsubSettings();
    };
  }, [authReady, firebaseUser, isTreasurer, showToast]);

  const studentMap = useMemo(() => {
    const map = new Map<string, StudentRecord>();
    students.forEach((s) => map.set(s.id, s));
    return map;
  }, [students]);

  const personalEmployee = useMemo(() => {
    if (linkedEmployee) return linkedEmployee;
    const targetEmail = (userProfile?.email || firebaseUser?.email || '').toLowerCase();
    return (
      employees.find((e) => e.id === userProfile?.employeeId) ||
      employees.find((e) => targetEmail && e.email.toLowerCase() === targetEmail) ||
      employees.find((e) => e.id === 'emp_19820415') ||
      employees.find((e) => e.name.toLowerCase().includes('eni utaminingsih')) ||
      null
    );
  }, [linkedEmployee, employees, userProfile, firebaseUser]);

  const personalPayrolls = useMemo(() => {
    const targetEmpId = personalEmployee?.id || userProfile?.employeeId || '';
    const list = payrolls.filter(
      (p) =>
        (targetEmpId && p.employeeId === targetEmpId) ||
        p.employeeName.toLowerCase().includes('eni utaminingsih')
    );
    return [...list].sort((a, b) => (b.monthKey || '').localeCompare(a.monthKey || ''));
  }, [payrolls, personalEmployee, userProfile]);

  const personalStats = useMemo(() => {
    const currentYear = String(new Date().getFullYear());
    const issuedSlips = personalPayrolls.filter(
      (p) => p.status === 'Disetujui Bendahara' || p.status === 'Dibayarkan'
    );
    const paidSlips = personalPayrolls.filter((p) => p.status === 'Dibayarkan');
    const latestSlip = issuedSlips[0] || personalPayrolls[0] || null;
    const totalPaidYear = paidSlips
      .filter((p) => (p.monthKey || '').startsWith(currentYear))
      .reduce((sum, p) => sum + p.netSalary, 0);

    return {
      latestNet: latestSlip ? latestSlip.netSalary : 0,
      latestPeriod: latestSlip ? latestSlip.period : 'Belum ada slip',
      totalPaidYear,
      paidCount: paidSlips.length,
      issuedCount: issuedSlips.length,
      totalSlips: personalPayrolls.length,
    };
  }, [personalPayrolls]);

  const monthlyPayrolls = useMemo(
    () =>
      payrolls
        .filter((p) => p.monthKey === payrollMonthFilter)
        .sort((a, b) => a.employeeName.localeCompare(b.employeeName)),
    [payrolls, payrollMonthFilter]
  );

  const payrollStats = useMemo(() => {
    const totalGross = monthlyPayrolls.reduce((s, p) => s + p.grossSalary, 0);
    const totalDeductions = monthlyPayrolls.reduce((s, p) => s + p.totalDeduction, 0);
    const totalNet = monthlyPayrolls.reduce((s, p) => s + p.netSalary, 0);
    const draftCount = monthlyPayrolls.filter((p) => p.status === 'Draft').length;
    const approvedCount = monthlyPayrolls.filter((p) => p.status === 'Disetujui Bendahara').length;
    const paidCount = monthlyPayrolls.filter((p) => p.status === 'Dibayarkan').length;
    return {
      totalGross,
      totalDeductions,
      totalNet,
      draftCount,
      approvedCount,
      paidCount,
    };
  }, [monthlyPayrolls]);

  const totalPendingDraftPayrolls = useMemo(
    () => payrolls.filter((p) => p.status === 'Draft').length,
    [payrolls]
  );

  const totalPendingPayments = useMemo(
    () => payments.filter((p) => p.status === 'Menunggu Verifikasi').length,
    [payments]
  );

  const overallStats = useMemo(() => {
    const paid = payments.filter((p) => p.status === 'Lunas');
    const pending = payments.filter((p) => p.status === 'Menunggu Verifikasi');
    const unpaid = payments.filter((p) => p.status === 'Belum Lunas');
    return {
      totalCollected: paid.reduce((s, p) => s + p.amount, 0),
      paidCount: paid.length,
      totalPending: pending.reduce((s, p) => s + p.amount, 0),
      pendingCount: pending.length,
      totalUnpaid: unpaid.reduce((s, p) => s + p.amount, 0),
      unpaidCount: unpaid.length,
    };
  }, [payments]);

  const categoryBreakdown = useMemo(() => {
    return PAYMENT_TYPES.map((type) => {
      const items = payments.filter((p) => p.paymentType === type);
      const target = items.reduce((s, p) => s + p.amount, 0);
      const collected = items
        .filter((p) => p.status === 'Lunas')
        .reduce((s, p) => s + p.amount, 0);
      const unpaidCount = items.filter((p) => p.status === 'Belum Lunas').length;
      const pct = target > 0 ? Math.round((collected / target) * 100) : 0;
      return { type, target, collected, unpaidCount, pct };
    });
  }, [payments]);

  const recentMonths = useMemo(() => getRecentMonthKeys(6).reverse(), []);
  const monthlyTrend = useMemo(() => {
    const data = recentMonths.map((mk) => {
      const items = payments.filter((p) => p.monthKey === mk);
      const collected = items
        .filter((p) => p.status === 'Lunas')
        .reduce((s, p) => s + p.amount, 0);
      const target = items.reduce((s, p) => s + p.amount, 0);
      return { monthKey: mk, label: formatMonthLabel(mk), collected, target };
    });
    const maxVal = Math.max(1, ...data.map((d) => Math.max(d.collected, d.target)));
    return { data, maxVal };
  }, [payments, recentMonths]);

  const reportStats = useMemo(() => {
    const items = payments.filter((p) => p.monthKey === reportMonth);
    const totalTarget = items.reduce((s, p) => s + p.amount, 0);
    const paid = items.filter((p) => p.status === 'Lunas');
    const pending = items.filter((p) => p.status === 'Menunggu Verifikasi');
    const unpaid = items.filter((p) => p.status === 'Belum Lunas');
    const totalCollected = paid.reduce((s, p) => s + p.amount, 0);
    const totalPending = pending.reduce((s, p) => s + p.amount, 0);
    const totalUnpaid = unpaid.reduce((s, p) => s + p.amount, 0);
    const rate = totalTarget > 0 ? Math.round((totalCollected / totalTarget) * 100) : 0;

    const byCategory = PAYMENT_TYPES.map((type) => {
      const catItems = items.filter((p) => p.paymentType === type);
      return {
        type,
        target: catItems.reduce((s, p) => s + p.amount, 0),
        collected: catItems
          .filter((p) => p.status === 'Lunas')
          .reduce((s, p) => s + p.amount, 0),
        unpaid: catItems
          .filter((p) => p.status !== 'Lunas')
          .reduce((s, p) => s + p.amount, 0),
        count: catItems.length,
      };
    });

    const payrollItems = payrolls.filter((pr) => pr.monthKey === reportMonth);
    const payrollGross = payrollItems.reduce((s, pr) => s + pr.grossSalary, 0);
    const payrollDeduction = payrollItems.reduce((s, pr) => s + pr.totalDeduction, 0);
    const payrollNet = payrollItems.reduce((s, pr) => s + pr.netSalary, 0);

    return {
      items,
      totalTarget,
      totalCollected,
      totalPending,
      totalUnpaid,
      paidCount: paid.length,
      unpaidCount: unpaid.length,
      rate,
      byCategory,
      payrollItems,
      payrollGross,
      payrollDeduction,
      payrollNet,
    };
  }, [payments, payrolls, reportMonth]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (payStatusFilter !== 'Semua' && p.status !== payStatusFilter) return false;
      if (payTypeFilter !== 'Semua' && p.paymentType !== payTypeFilter) return false;
      if (payMonthFilter !== 'Semua' && p.monthKey !== payMonthFilter) return false;
      if (paySearch.trim()) {
        const q = paySearch.toLowerCase();
        return (
          p.studentName.toLowerCase().includes(q) ||
          p.nis.toLowerCase().includes(q) ||
          p.receiptNumber.toLowerCase().includes(q) ||
          p.virtualAccount.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [payments, payStatusFilter, payTypeFilter, payMonthFilter, paySearch]);

  const runPdfDownload = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (err) {
      console.error('PDF generation error:', err);
      showToast(
        err instanceof Error ? err.message : 'Gagal membuat atau mengunduh dokumen PDF.',
        'error'
      );
    }
  };

  const handleToggleApproveSlip = async (
    payroll: PayrollRecord,
    nextStatus: 'Disetujui Bendahara' | 'Draft'
  ) => {
    setApprovingId(payroll.id);
    try {
      await treasurerApprovePayroll({ payroll, nextStatus });
      showToast(
        nextStatus === 'Disetujui Bendahara'
          ? `Penerbitan slip gaji ${payroll.employeeName} (${payroll.period}) disetujui.`
          : `Slip gaji ${payroll.employeeName} dikembalikan ke status Draft.`
      );
    } catch (err) {
      console.error('Treasurer approve slip error:', err);
      showToast(
        err instanceof Error ? err.message : 'Gagal memperbarui status persetujuan slip gaji.',
        'error'
      );
    } finally {
      setApprovingId(null);
    }
  };

  const handleBatchApproveDrafts = async () => {
    if (payrollStats.draftCount === 0) return;
    setBatchApproving(true);
    try {
      const count = await treasurerApprovePayrollsBatch(monthlyPayrolls);
      showToast(
        `${count} slip gaji periode ${formatMonthLabel(payrollMonthFilter)} berhasil disetujui Bendahara.`
      );
    } catch (err) {
      console.error('Batch approve payrolls error:', err);
      showToast(
        err instanceof Error ? err.message : 'Gagal menyetujui slip gaji secara massal.',
        'error'
      );
    } finally {
      setBatchApproving(false);
    }
  };

  const handleQuickVerifyPayment = async (payment: PaymentRecord) => {
    setVerifyingPaymentId(payment.id);
    try {
      await adminUpdatePaymentStatus({
        payment,
        status: 'Lunas',
        paymentMethod: payment.paymentMethod || 'Virtual Account Sekolah',
        notes: payment.notes,
      });
      showToast(
        `Pembayaran ${payment.studentName} (${payment.period}) telah disetujui dan berstatus Lunas.`
      );
    } catch (err) {
      console.error('Treasurer verify payment error:', err);
      showToast(
        err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran siswa.',
        'error'
      );
    } finally {
      setVerifyingPaymentId(null);
    }
  };

  const handleExportReportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header =
      'NIS,Nama Siswa,Kelas,Jenis Pembayaran,Periode,Virtual Account,Nominal,Status,No Kwitansi,Tanggal Bayar\n';
    const rows = reportStats.items
      .map((p) =>
        [
          esc(p.nis),
          esc(p.studentName),
          esc(p.className),
          esc(p.paymentType),
          esc(p.period),
          esc(p.virtualAccount),
          p.amount,
          esc(p.status),
          esc(p.receiptNumber),
          esc(p.paidAt),
        ].join(',')
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Laporan_Keuangan_SIABOGO_${reportMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderPayrollStatusBadge = (p: PayrollRecord) => {
    if (p.status === 'Dibayarkan') {
      return (
        <div>
          <span className="inline-flex items-center gap-1 font-medium text-emerald-700 whitespace-nowrap">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Dibayarkan
          </span>
          {p.paidAt && (
            <div className="text-[11px] text-slate-500 mt-0.5">{formatDateId(p.paidAt)}</div>
          )}
        </div>
      );
    }
    if (p.status === 'Disetujui Bendahara') {
      return (
        <span className="inline-flex items-center gap-1 font-medium text-sky-700 whitespace-nowrap">
          <ShieldCheck className="w-3.5 h-3.5" />
          Disetujui Bendahara
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 font-medium text-amber-700 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5" />
        Draft (Menunggu Persetujuan)
      </span>
    );
  };

  const renderPaymentStatusBadge = (status: PaymentStatus) => {
    if (status === 'Lunas') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Lunas
        </span>
      );
    }
    if (status === 'Menunggu Verifikasi') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          Menunggu Verifikasi
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        Belum Lunas
      </span>
    );
  };

  const navGroups: Array<{
    groupLabel: string;
    items: Array<{ id: TreasurerTab; label: string; icon: React.ReactNode; badge?: number }>;
  }> = [
    {
      groupLabel: 'Peran Bendahara Sekolah',
      items: [
        {
          id: 'persetujuan-gaji',
          label: 'Persetujuan Slip Gaji',
          icon: <FileCheck2 className="w-4 h-4" />,
          badge: totalPendingDraftPayrolls,
        },
        {
          id: 'ringkasan-keuangan',
          label: 'Ringkasan Keuangan',
          icon: <LayoutDashboard className="w-4 h-4" />,
        },
        {
          id: 'laporan-bulanan',
          label: 'Laporan Bulanan & Arsip',
          icon: <BarChart3 className="w-4 h-4" />,
        },
        {
          id: 'rincian-transaksi',
          label: 'Rincian Pembayaran Siswa',
          icon: <Receipt className="w-4 h-4" />,
          badge: totalPendingPayments,
        },
      ],
    },
    {
      groupLabel: 'Peran Guru (Pribadi)',
      items: [
        {
          id: 'slip-pribadi',
          label: 'Slip Gaji Pribadi',
          icon: <Wallet className="w-4 h-4" />,
        },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);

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
            <div className="text-xs text-emerald-700 font-medium mt-0.5 truncate">
              Bendahara &amp; Guru
            </div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-5 overflow-y-auto">
          {navGroups.map((group) => (
            <div key={group.groupLabel} className="space-y-1">
              <div className="px-3 text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                {group.groupLabel}
              </div>
              {group.items.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      {item.icon}
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className={`text-xs font-mono tabular-nums ${
                          active ? 'text-emerald-100' : 'text-amber-700'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-2">
          <div className="space-y-0.5">
            <div className="font-semibold text-slate-900 truncate">
              {personalEmployee?.name || userProfile?.name || SCHOOL_INFO.signatories.bendahara.name}
            </div>
            <div className="truncate">Bendahara &amp; Guru</div>
            <div className="truncate font-mono text-[11px]">
              {userProfile?.email || firebaseUser?.email}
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
                  {SCHOOL_INFO.portalName} Bendahara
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
            <nav className="flex-1 p-4 space-y-4 overflow-y-auto">
              {navGroups.map((group) => (
                <div key={group.groupLabel} className="space-y-1">
                  <div className="px-3 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    {group.groupLabel}
                  </div>
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                        activeTab === item.id
                          ? 'bg-emerald-700 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        {item.icon}
                        <span>{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span className="text-xs font-mono tabular-nums">{item.badge}</span>
                      )}
                    </button>
                  ))}
                </div>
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
                {SCHOOL_INFO.schoolName} · Portal Bendahara &amp; Guru
              </div>
              <h1 className="text-base font-semibold text-slate-900 truncate">
                {allNavItems.find((n) => n.id === activeTab)?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-slate-600">
              {personalEmployee?.name || userProfile?.name}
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

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto space-y-6">
          {toast && (
            <div
              className={`p-3.5 border rounded-lg flex items-center justify-between gap-3 text-xs font-medium ${
                toast.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <span className="flex items-center gap-2">
                {toast.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                )}
                {toast.msg}
              </span>
              <button type="button" onClick={() => setToast(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TAB 1 (BENDAHARA): PERSETUJUAN PENERBITAN SLIP GAJI */}
          {activeTab === 'persetujuan-gaji' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Menunggu Persetujuan Bendahara</div>
                  <div className="text-2xl font-bold font-mono text-amber-700 tabular-nums mt-1.5">
                    {payrollStats.draftCount} Slip
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Dibuat Admin TU ({formatMonthLabel(payrollMonthFilter)})
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Disetujui Siap Terbit / Cair</div>
                  <div className="text-2xl font-bold font-mono text-sky-700 tabular-nums mt-1.5">
                    {payrollStats.approvedCount} Slip
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Telah disetujui penerbitannya
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Sudah Dibayarkan</div>
                  <div className="text-2xl font-bold font-mono text-emerald-700 tabular-nums mt-1.5">
                    {payrollStats.paidCount} Slip
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Dari total {monthlyPayrolls.length} slip bulan ini
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Total Gaji Bersih Bulan Ini</div>
                  <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
                    {formatRupiah(payrollStats.totalNet)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Kotor {formatRupiah(payrollStats.totalGross)}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Persetujuan Penerbitan Slip Gaji (Dibuat Admin TU)
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Periksa rincian penerimaan dan potongan slip gaji yang disusun Admin TU,
                      lalu klik Setujui Penerbitan sebelum dicairkan dan diterbitkan kepada GTK.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={payrollMonthFilter}
                      onChange={(e) => setPayrollMonthFilter(e.target.value)}
                      className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg"
                    >
                      {getRecentMonthKeys(12).map((mk) => (
                        <option key={mk} value={mk}>
                          {formatMonthLabel(mk)}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() =>
                        void runPdfDownload(() =>
                          downloadMonthlyPayrollReportPdf({
                            monthLabel: formatMonthLabel(payrollMonthFilter),
                            monthKey: payrollMonthFilter,
                            payrolls: monthlyPayrolls,
                            totalGross: payrollStats.totalGross,
                            totalDeductions: payrollStats.totalDeductions,
                            totalNet: payrollStats.totalNet,
                          })
                        )
                      }
                      disabled={monthlyPayrolls.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Unduh Rekap Gaji PDF
                    </button>

                    <button
                      type="button"
                      onClick={handleBatchApproveDrafts}
                      disabled={payrollStats.draftCount === 0 || batchApproving}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {batchApproving
                        ? 'Menyetujui...'
                        : `Setujui Semua Draft (${payrollStats.draftCount})`}
                    </button>
                  </div>
                </div>

                {loading ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Memuat daftar slip gaji...
                  </div>
                ) : monthlyPayrolls.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Belum ada slip gaji yang dibuat Admin Tata Usaha untuk periode{' '}
                    {formatMonthLabel(payrollMonthFilter)}.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                          <th className="py-3 px-4">Pegawai &amp; Jabatan</th>
                          <th className="py-3 px-4">No. Slip &amp; Rekening</th>
                          <th className="py-3 px-4 text-right">Gaji Kotor</th>
                          <th className="py-3 px-4 text-right">Potongan</th>
                          <th className="py-3 px-4 text-right">Gaji Bersih</th>
                          <th className="py-3 px-4">Status Penerbitan</th>
                          <th className="py-3 px-4 text-right">Aksi Bendahara</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {monthlyPayrolls.map((pr) => (
                          <tr key={pr.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-sm text-slate-900">
                                {pr.employeeName}
                              </div>
                              <div className="text-slate-500 mt-0.5">
                                {pr.position} · {pr.category}
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-700">
                              <div>{pr.slipNumber}</div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {pr.bankName || '-'} · {pr.bankAccount || '-'}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {formatRupiah(pr.grossSalary)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-red-700 tabular-nums">
                              - {formatRupiah(pr.totalDeduction)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-sm text-slate-900 tabular-nums">
                              {formatRupiah(pr.netSalary)}
                            </td>
                            <td className="py-3 px-4">{renderPayrollStatusBadge(pr)}</td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {pr.status === 'Draft' && (
                                  <button
                                    type="button"
                                    disabled={approvingId === pr.id}
                                    onClick={() =>
                                      handleToggleApproveSlip(pr, 'Disetujui Bendahara')
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    {approvingId === pr.id
                                      ? 'Memproses...'
                                      : 'Setujui Penerbitan'}
                                  </button>
                                )}
                                {pr.status === 'Disetujui Bendahara' && (
                                  <button
                                    type="button"
                                    disabled={approvingId === pr.id}
                                    onClick={() => handleToggleApproveSlip(pr, 'Draft')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100/70 disabled:opacity-50 rounded-lg whitespace-nowrap"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    {approvingId === pr.id ? 'Memproses...' : 'Batalkan'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setEditingPayroll(pr)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100/70 rounded-lg whitespace-nowrap"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedSlip(pr)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  Periksa Slip
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void runPdfDownload(() => downloadSalarySlipPdf(pr))}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-emerald-800 bg-emerald-50 border border-emerald-700/30 rounded-lg hover:bg-emerald-100/70 whitespace-nowrap"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  PDF
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2 (BENDAHARA - READ ONLY): RINGKASAN KEUANGAN */}
          {activeTab === 'ringkasan-keuangan' && (
            <div className="space-y-6">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2.5 text-xs text-slate-700">
                <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                <span>
                  <strong className="text-slate-900">Mode Akses Laporan Bendahara (Hanya Baca):</strong>{' '}
                  Anda dapat memantau seluruh ringkasan keuangan, mengunduh PDF, dan mengekspor CSV,
                  namun tidak dapat mengedit atau menghapus catatan keuangan dan laporan.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Total Pemasukan (Lunas)</div>
                  <div className="text-2xl font-bold font-mono text-emerald-700 tabular-nums mt-1.5">
                    {formatRupiah(overallStats.totalCollected)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {overallStats.paidCount} transaksi terverifikasi
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Menunggu Verifikasi Kasir</div>
                  <div className="text-2xl font-bold font-mono text-amber-700 tabular-nums mt-1.5">
                    {formatRupiah(overallStats.totalPending)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {overallStats.pendingCount} konfirmasi dari orang tua
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Total Tunggakan Aktif</div>
                  <div className="text-2xl font-bold font-mono text-red-700 tabular-nums mt-1.5">
                    {formatRupiah(overallStats.totalUnpaid)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {overallStats.unpaidCount} tagihan belum lunas
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Total Siswa Terdaftar</div>
                  <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
                    {students.length} Siswa
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {employees.filter((e) => e.status === 'Aktif').length} GTK aktif terdaftar
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
                  <div className="pb-4 border-b border-slate-200">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Tren Realisasi Pembayaran 6 Bulan Terakhir
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Perbandingan total tagihan (abu-abu) terhadap penerimaan lunas (hijau)
                    </p>
                  </div>

                  <div className="mt-6 h-52 flex items-end gap-4">
                    {monthlyTrend.data.map((m) => {
                      const targetPct = Math.round((m.target / monthlyTrend.maxVal) * 100);
                      const collectedPct = Math.round((m.collected / monthlyTrend.maxVal) * 100);
                      return (
                        <div key={m.monthKey} className="flex-1 flex flex-col items-center h-full">
                          <div className="flex-1 w-full flex items-end justify-center gap-1.5">
                            <div
                              title={`Target: ${formatRupiah(m.target)}`}
                              style={{ height: `${Math.max(4, targetPct)}%` }}
                              className="w-4 sm:w-5 bg-slate-200 rounded-t"
                            />
                            <div
                              title={`Lunas: ${formatRupiah(m.collected)}`}
                              style={{ height: `${Math.max(4, collectedPct)}%` }}
                              className="w-4 sm:w-5 bg-emerald-700 rounded-t"
                            />
                          </div>
                          <div className="mt-2 text-[11px] font-medium text-slate-600 text-center truncate w-full">
                            {m.label.split(' ')[0].slice(0, 3)}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                            {m.collected > 0 ? `${Math.round(m.collected / 1000)}rb` : '0'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div className="pb-4 border-b border-slate-200">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Realisasi per Jenis Pembayaran
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Akumulasi penerimaan lunas dibanding total tagihan
                    </p>
                  </div>

                  <div className="space-y-4">
                    {categoryBreakdown.map((cat) => (
                      <div key={cat.type} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900">{cat.type}</span>
                          <span className="font-mono text-slate-600 tabular-nums">
                            {cat.pct}% ({formatRupiah(cat.collected)})
                          </span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${cat.pct}%` }}
                            className="h-full bg-emerald-700 rounded-full"
                          />
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Target {formatRupiah(cat.target)} · {cat.unpaidCount} belum lunas
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3 (BENDAHARA - READ ONLY): LAPORAN BULANAN, PENGGAJIAN & ARSIP */}
          {activeTab === 'laporan-bulanan' && (
            <div className="space-y-6">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2.5 text-xs text-slate-700">
                <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                <span>
                  <strong className="text-slate-900">Laporan Keuangan Lengkap (Hanya Baca):</strong>{' '}
                  Bendahara memiliki akses penuh melihat dan mengunduh laporan real-time, rekap
                  penggajian, serta arsip laporan bulanan tanpa izin mengubah atau menghapus data.
                </span>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Laporan Realisasi Keuangan Siswa ({formatMonthLabel(reportMonth)})
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Rekonsiliasi pemasukan SPP, Kegiatan, Ekskul, serta ringkasan pengeluaran
                      gaji GTK bulan terpilih.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={reportMonth}
                      onChange={(e) => setReportMonth(e.target.value)}
                      className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg"
                    >
                      {getRecentMonthKeys(12).map((mk) => (
                        <option key={mk} value={mk}>
                          {formatMonthLabel(mk)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleExportReportCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Ekspor CSV
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void runPdfDownload(() =>
                          downloadMonthlyReportPdf({
                            monthLabel: formatMonthLabel(reportMonth),
                            monthKey: reportMonth,
                            payments: reportStats.items,
                            totalTarget: reportStats.totalTarget,
                            totalCollected: reportStats.totalCollected,
                            totalPending: reportStats.totalPending,
                            totalUnpaid: reportStats.totalUnpaid,
                          })
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Unduh Laporan PDF
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-xs text-slate-500">Target Tagihan Bulan Ini</div>
                    <div className="text-lg font-bold font-mono text-slate-900 tabular-nums mt-1">
                      {formatRupiah(reportStats.totalTarget)}
                    </div>
                  </div>
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-xs text-slate-500">Terkumpul Lunas</div>
                    <div className="text-lg font-bold font-mono text-emerald-700 tabular-nums mt-1">
                      {formatRupiah(reportStats.totalCollected)}
                    </div>
                  </div>
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-xs text-slate-500">Sisa Tunggakan</div>
                    <div className="text-lg font-bold font-mono text-red-700 tabular-nums mt-1">
                      {formatRupiah(reportStats.totalUnpaid)}
                    </div>
                  </div>
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-xs text-slate-500">Kolektibilitas</div>
                    <div className="text-lg font-bold font-mono text-slate-900 tabular-nums mt-1">
                      {reportStats.rate}% ({reportStats.paidCount}/{reportStats.items.length})
                    </div>
                  </div>
                </div>

                <div className="mt-6 overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-4">Kategori Pembayaran</th>
                        <th className="py-2.5 px-4 text-right">Jumlah Tagihan</th>
                        <th className="py-2.5 px-4 text-right">Target Nominal</th>
                        <th className="py-2.5 px-4 text-right">Terkumpul Lunas</th>
                        <th className="py-2.5 px-4 text-right">Belum Terselesaikan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {reportStats.byCategory.map((c) => (
                        <tr key={c.type}>
                          <td className="py-2.5 px-4 font-semibold text-slate-900">{c.type}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {c.count}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {formatRupiah(c.target)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-emerald-700 font-semibold tabular-nums">
                            {formatRupiah(c.collected)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-red-700 tabular-nums">
                            {formatRupiah(c.unpaid)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Payroll expense summary for the selected report month */}
                <div className="mt-6 pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Rekap Belanja Penggajian GTK ({formatMonthLabel(reportMonth)})
                    </h3>
                    <div className="text-xs text-slate-600 mt-1 flex flex-wrap gap-x-4 gap-y-1 font-mono tabular-nums">
                      <span>Jumlah Slip: {reportStats.payrollItems.length}</span>
                      <span>Gaji Kotor: {formatRupiah(reportStats.payrollGross)}</span>
                      <span>Potongan: {formatRupiah(reportStats.payrollDeduction)}</span>
                      <span className="font-bold text-slate-900">
                        Total Gaji Bersih: {formatRupiah(reportStats.payrollNet)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={reportStats.payrollItems.length === 0}
                    onClick={() =>
                      void runPdfDownload(() =>
                        downloadMonthlyPayrollReportPdf({
                          monthLabel: formatMonthLabel(reportMonth),
                          monthKey: reportMonth,
                          payrolls: reportStats.payrollItems,
                          totalGross: reportStats.payrollGross,
                          totalDeductions: reportStats.payrollDeduction,
                          totalNet: reportStats.payrollNet,
                        })
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh Rekap Penggajian PDF
                  </button>
                </div>
              </div>

              {/* Archived Reports & Closing Info (Read-Only) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Informasi Jadwal Pelaporan
                  </h3>
                  <div className="text-xs space-y-2.5 text-slate-600">
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                      <span>Tahun Ajaran Aktif</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {settings?.academicYear || '2026/2027'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                      <span>Tanggal Tutup Buku</span>
                      <span className="font-mono font-semibold text-slate-900">
                        Tanggal {settings?.closingDay ?? 25}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                      <span>Email Tujuan Laporan</span>
                      <span className="font-mono text-slate-900 truncate max-w-[180px]">
                        {settings?.reportRecipientEmail || SCHOOL_INFO.adminEmail}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <span>Arsip Terakhir</span>
                      <span className="font-mono text-slate-900">
                        {settings?.lastAutoReportSentAt
                          ? formatDateId(settings.lastAutoReportSentAt)
                          : '-'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Riwayat Arsip Laporan Bulanan
                    </h3>
                  </div>
                  {reports.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Belum ada snapshot laporan bulanan yang diarsipkan oleh Admin Tata Usaha.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <tr>
                            <th className="py-2.5 px-4">Periode</th>
                            <th className="py-2.5 px-4 text-right">Target</th>
                            <th className="py-2.5 px-4 text-right">Terkumpul Lunas</th>
                            <th className="py-2.5 px-4 text-right">Menunggu</th>
                            <th className="py-2.5 px-4 text-right">Tunggakan</th>
                            <th className="py-2.5 px-4">Transaksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {reports.map((r) => (
                            <tr key={r.id}>
                              <td className="py-2.5 px-4 font-semibold text-slate-900">
                                {r.monthLabel}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                                {formatRupiah(r.totalTarget)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono text-emerald-700 font-semibold tabular-nums">
                                {formatRupiah(r.totalCollected)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono text-amber-700 tabular-nums">
                                {formatRupiah(r.totalPending)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono text-red-700 tabular-nums">
                                {formatRupiah(r.totalUnpaid)}
                              </td>
                              <td className="py-2.5 px-4 font-mono text-slate-600 tabular-nums">
                                {r.paidCount} lunas · {r.unpaidCount} belum
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4 (BENDAHARA - READ ONLY): RINCIAN PEMBAYARAN SISWA */}
          {activeTab === 'rincian-transaksi' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-lg flex items-center gap-2.5 text-xs text-emerald-900">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  <strong className="text-emerald-950">Persetujuan &amp; Edit Bendahara:</strong>{' '}
                  Anda dapat memverifikasi pembayaran siswa yang menunggu persetujuan, mengubah
                  status/metode/catatan pembayaran, dan mengunduh kwitansi PDF tanpa hak hapus data
                  atau mengubah nominal tagihan.
                </span>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 flex-1">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={paySearch}
                        onChange={(e) => setPaySearch(e.target.value)}
                        placeholder="Cari nama, NIS, VA, kwitansi..."
                        className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-60"
                      />
                    </div>
                    <select
                      value={payStatusFilter}
                      onChange={(e) =>
                        setPayStatusFilter(e.target.value as 'Semua' | PaymentStatus)
                      }
                      className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="Semua">Semua Status</option>
                      <option value="Lunas">Lunas</option>
                      <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                      <option value="Belum Lunas">Belum Lunas</option>
                    </select>
                    <select
                      value={payTypeFilter}
                      onChange={(e) => setPayTypeFilter(e.target.value as 'Semua' | PaymentType)}
                      className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="Semua">Semua Kategori</option>
                      {PAYMENT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <select
                      value={payMonthFilter}
                      onChange={(e) => setPayMonthFilter(e.target.value)}
                      className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="Semua">Semua Bulan</option>
                      {getRecentMonthKeys(12).map((mk) => (
                        <option key={mk} value={mk}>
                          {formatMonthLabel(mk)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="text-xs font-mono text-slate-500 tabular-nums">
                    {filteredPayments.length} transaksi ditampilkan
                  </div>
                </div>

                {filteredPayments.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Tidak ada catatan transaksi pembayaran yang sesuai filter.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                          <th className="py-3 px-4">Siswa &amp; NIS</th>
                          <th className="py-3 px-4">Pembayaran &amp; Periode</th>
                          <th className="py-3 px-4">Virtual Account</th>
                          <th className="py-3 px-4 text-right">Nominal</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Dokumen</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {filteredPayments.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-sm text-slate-900">
                                {p.studentName}
                              </div>
                              <div className="font-mono text-slate-500 mt-0.5">
                                NIS {p.nis} · Kelas {p.className}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-900">{p.paymentType}</div>
                              <div className="text-slate-500 mt-0.5">{p.period}</div>
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-700 tabular-nums">
                              {p.virtualAccount}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                              {formatRupiah(p.amount)}
                            </td>
                            <td className="py-3 px-4">{renderPaymentStatusBadge(p.status)}</td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {p.status === 'Menunggu Verifikasi' && (
                                  <button
                                    type="button"
                                    disabled={verifyingPaymentId === p.id}
                                    onClick={() => void handleQuickVerifyPayment(p)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    {verifyingPaymentId === p.id
                                      ? 'Memproses...'
                                      : 'Setujui Lunas'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setEditingPayment(p)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100/70 rounded-lg whitespace-nowrap"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  Edit
                                </button>
                                {p.status === 'Lunas' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => setReceiptPayment(p)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      Kwitansi
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void runPdfDownload(() =>
                                          downloadReceiptPdf(p, studentMap.get(p.studentId) || null)
                                        )
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-emerald-800 bg-emerald-50 border border-emerald-700/30 rounded-lg hover:bg-emerald-100/70 whitespace-nowrap"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      PDF
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5 (GURU): SLIP GAJI PRIBADI */}
          {activeTab === 'slip-pribadi' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                    <Briefcase className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs text-emerald-700 font-semibold">
                      Akses Guru &amp; Bendahara Terverifikasi
                    </div>
                    <h2 className="text-base font-bold text-slate-900 mt-0.5">
                      {personalEmployee?.name ||
                        userProfile?.name ||
                        SCHOOL_INFO.signatories.bendahara.name}
                    </h2>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {personalEmployee?.position ||
                        userProfile?.requestedPosition ||
                        'Bendahara & Guru Wali Kelas'}{' '}
                      · NIP{' '}
                      <span className="font-mono">
                        {personalEmployee?.nip || userProfile?.nip || '-'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 shrink-0">
                  <div className="text-slate-500">Rekening Penerimaan Gaji</div>
                  <div className="font-mono font-semibold text-slate-900 mt-0.5">
                    {personalEmployee?.bankName || '-'} · {personalEmployee?.bankAccount || '-'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Gaji Bersih Terakhir</div>
                  <div className="text-xl font-bold font-mono text-emerald-700 tabular-nums mt-1.5">
                    {formatRupiah(personalStats.latestNet)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 truncate">
                    {personalStats.latestPeriod}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Total Diterima Tahun Ini</div>
                  <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
                    {formatRupiah(personalStats.totalPaidYear)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {personalStats.paidCount} slip berstatus dibayarkan
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Gaji Pokok Terdaftar</div>
                  <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
                    {formatRupiah(personalEmployee?.baseSalary || 0)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">Komponen gaji pokok bulanan</div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Total Slip Pribadi</div>
                  <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
                    {personalStats.totalSlips} Slip
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {personalStats.issuedCount} slip telah diterbitkan
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h3 className="text-base font-semibold text-slate-900">
                    Riwayat Slip Gaji Pribadi
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Daftar slip gaji pribadi Anda sebagai Guru / Tenaga Pendidik{' '}
                    {SCHOOL_INFO.schoolName}.
                  </p>
                </div>

                {loading ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Memuat slip gaji pribadi...
                  </div>
                ) : personalPayrolls.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Belum ada slip gaji pribadi yang tercatat untuk akun Anda.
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
                        {personalPayrolls.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-sm text-slate-900">
                                {p.period}
                              </div>
                              <div className="font-mono text-slate-500 mt-0.5">{p.slipNumber}</div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                              {formatRupiah(p.grossSalary)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">
                              - {formatRupiah(p.totalDeduction)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-sm tabular-nums text-slate-900">
                              {formatRupiah(p.netSalary)}
                            </td>
                            <td className="py-3 px-4">{renderPayrollStatusBadge(p)}</td>
                            <td className="py-3 px-4 text-right">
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
                                  onClick={() =>
                                    void runPdfDownload(() => downloadSalarySlipPdf(p))
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  Unduh PDF
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      <SalarySlipModal payroll={selectedSlip} onClose={() => setSelectedSlip(null)} />
      {editingPayroll && (
        <TreasurerPayrollEditModal
          key={editingPayroll.id}
          payroll={editingPayroll}
          onClose={() => setEditingPayroll(null)}
          onSuccess={(msg) => showToast(msg)}
        />
      )}
      {editingPayment && (
        <TreasurerPaymentEditModal
          key={editingPayment.id}
          payment={editingPayment}
          onClose={() => setEditingPayment(null)}
          onSuccess={(msg) => showToast(msg)}
        />
      )}
      <ReceiptModal
        payment={receiptPayment}
        student={receiptPayment ? studentMap.get(receiptPayment.studentId) || null : null}
        onClose={() => setReceiptPayment(null)}
      />
    </div>
  );
}
