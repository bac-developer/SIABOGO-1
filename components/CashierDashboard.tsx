'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import {
  AlertCircle,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { db } from '@/lib/firebase';
import { useAuth } from './AuthContext';
import {
  EmployeeRecord,
  PAYMENT_TYPES,
  PaymentRecord,
  PaymentStatus,
  PaymentType,
  PayrollRecord,
  SCHOOL_INFO,
  StudentRecord,
} from '@/lib/types';
import {
  buildWaLink,
  buildWaReceiptMessage,
  buildWaReminderMessage,
  buildWaSalarySlipMessage,
  formatDateId,
  formatMonthLabel,
  formatRupiah,
  getCurrentMonthKey,
  getEmployeeNetEstimate,
  getRecentMonthKeys,
  normalizeEmployee,
  normalizePayroll,
} from '@/lib/format';
import {
  adminUpdatePaymentStatus,
  generateBulkMonthlyPayrolls,
  markPayrollPaid,
  markReminderSent,
} from '@/lib/firestoreService';
import {
  downloadMonthlyPayrollReportPdf,
  downloadReceiptPdf,
  downloadSalarySlipPdf,
  downloadTransactionHistoryPdf,
  HistoryExportPeriodMode,
} from '@/lib/pdf';
import {
  BulkBillModal,
  EmployeeFormModal,
  PaymentFormModal,
  PayrollExcelUploadModal,
  PayrollFormModal,
} from './AdminModals';
import { ReceiptModal } from './ReceiptModal';
import { SalarySlipModal } from './SalarySlipModal';

type CashierTab = 'pembayaran' | 'penggajian' | 'slip-pribadi';

function toLocalDateKey(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, '0');
      const d = String(parsed.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    return '';
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    const dt = (value as { toDate: () => Date }).toDate();
    if (dt instanceof Date && !Number.isNaN(dt.getTime())) {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }
  return '';
}

function getTodayLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function csvEscapeCell(value: string | number): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function CashierDashboard() {
  const {
    firebaseUser,
    userProfile,
    linkedEmployee,
    authReady,
    isApprovedCashier,
    canUploadPayrollExcel,
    signOutUser,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<CashierTab>('pembayaran');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Payment filters
  const [paySearch, setPaySearch] = useState('');
  const [payStatusFilter, setPayStatusFilter] = useState<'Semua' | PaymentStatus>('Semua');
  const [payTypeFilter, setPayTypeFilter] = useState<'Semua' | PaymentType>('Semua');
  const [payMonthFilter, setPayMonthFilter] = useState<'Semua' | string>('Semua');
  const [updatingPaymentId, setUpdatingPaymentId] = useState<string | null>(null);

  // Payroll filters & actions
  const [payrollMonthFilter, setPayrollMonthFilter] = useState(getCurrentMonthKey());
  const [payrollSearch, setPayrollSearch] = useState('');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [generatingBulkPayroll, setGeneratingBulkPayroll] = useState(false);
  const [payingPayrollId, setPayingPayrollId] = useState<string | null>(null);

  // Modals
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [bulkBillOpen, setBulkBillOpen] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<PaymentRecord | null>(null);

  const [payrollModalOpen, setPayrollModalOpen] = useState(false);
  const [editingPayroll, setEditingPayroll] = useState<PayrollRecord | null>(null);
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [employeeModalOpen, setEmployeeModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeRecord | null>(null);
  const [selectedSlip, setSelectedSlip] = useState<PayrollRecord | null>(null);

  const [paymentDateById, setPaymentDateById] = useState<Record<string, string>>({});
  const [historyExportOpen, setHistoryExportOpen] = useState(false);
  const [exportPeriodMode, setExportPeriodMode] = useState<HistoryExportPeriodMode>('bulanan');
  const [exportDate, setExportDate] = useState(() => getTodayLocalDateKey());
  const [exportMonth, setExportMonth] = useState(() => getCurrentMonthKey());
  const [exportYear, setExportYear] = useState(() => String(new Date().getFullYear()));
  const [exportStatus, setExportStatus] = useState<'Semua' | PaymentStatus>('Semua');
  const [exportingHistoryPdf, setExportingHistoryPdf] = useState(false);

  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ msg, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser || !isApprovedCashier) return;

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
        console.error('Cashier students snapshot error:', err);
        showToast('Gagal memuat daftar siswa.', 'error');
      }
    );

    const unsubPayments = onSnapshot(
      query(collection(db, 'payments'), limit(1500)),
      (snap) => {
        const nextDates: Record<string, string> = {};
        const list: PaymentRecord[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const dateKey =
            toLocalDateKey(data.paidAt) ||
            toLocalDateKey(data.createdAt) ||
            toLocalDateKey(data.updatedAt);
          if (dateKey) nextDates[d.id] = dateKey;
          return {
            id: d.id,
            ...(data as Omit<PaymentRecord, 'id'>),
          };
        });
        list.sort((a, b) => (b.monthKey || '').localeCompare(a.monthKey || ''));
        setPaymentDateById(nextDates);
        setPayments(list);
        setLoading(false);
      },
      (err) => {
        console.error('Cashier payments snapshot error:', err);
        showToast('Gagal memuat data pembayaran siswa.', 'error');
        setLoading(false);
      }
    );

    const unsubEmployees = onSnapshot(
      query(collection(db, 'employees'), limit(500)),
      (snap) => {
        const list = snap.docs.map((d) =>
          normalizeEmployee({ id: d.id, ...(d.data() as Record<string, unknown>) })
        );
        list.sort((a, b) => a.name.localeCompare(b.name));
        setEmployees(list);
      },
      (err) => {
        console.error('Cashier employees snapshot error:', err);
        showToast('Gagal memuat data guru & pegawai.', 'error');
      }
    );

    const unsubPayrolls = onSnapshot(
      query(collection(db, 'payrolls'), limit(2000)),
      (snap) => {
        const list = snap.docs.map((d) =>
          normalizePayroll({ id: d.id, ...(d.data() as Record<string, unknown>) })
        );
        list.sort(
          (a, b) =>
            (b.monthKey || '').localeCompare(a.monthKey || '') ||
            a.employeeName.localeCompare(b.employeeName)
        );
        setPayrolls(list);
      },
      (err) => {
        console.error('Cashier payrolls snapshot error:', err);
        showToast('Gagal memuat data penggajian.', 'error');
      }
    );

    return () => {
      unsubStudents();
      unsubPayments();
      unsubEmployees();
      unsubPayrolls();
    };
  }, [authReady, firebaseUser, isApprovedCashier, showToast]);

  const monthOptions = useMemo(() => {
    const keys = new Set<string>(getRecentMonthKeys(12));
    payments.forEach((p) => p.monthKey && keys.add(p.monthKey));
    payrolls.forEach((p) => p.monthKey && keys.add(p.monthKey));
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [payments, payrolls]);

  const studentById = useMemo(() => {
    const map = new Map<string, StudentRecord>();
    students.forEach((s) => map.set(s.id, s));
    return map;
  }, [students]);

  const employeeById = useMemo(() => {
    const map = new Map<string, EmployeeRecord>();
    employees.forEach((e) => map.set(e.id, e));
    return map;
  }, [employees]);

  // Filtered payments & KPIs
  const filteredPayments = useMemo(() => {
    const q = paySearch.trim().toLowerCase();
    return payments.filter((p) => {
      if (payStatusFilter !== 'Semua' && p.status !== payStatusFilter) return false;
      if (payTypeFilter !== 'Semua' && p.paymentType !== payTypeFilter) return false;
      if (payMonthFilter !== 'Semua' && p.monthKey !== payMonthFilter) return false;
      if (!q) return true;
      return (
        p.studentName.toLowerCase().includes(q) ||
        p.nis.toLowerCase().includes(q) ||
        p.className.toLowerCase().includes(q) ||
        p.virtualAccount.toLowerCase().includes(q) ||
        p.receiptNumber.toLowerCase().includes(q)
      );
    });
  }, [payments, paySearch, payStatusFilter, payTypeFilter, payMonthFilter]);

  const paymentKpis = useMemo(() => {
    let lunas = 0;
    let pending = 0;
    let unpaid = 0;
    let pendingCount = 0;
    payments.forEach((p) => {
      if (p.status === 'Lunas') lunas += p.amount;
      else if (p.status === 'Menunggu Verifikasi') {
        pending += p.amount;
        pendingCount += 1;
      } else unpaid += p.amount;
    });
    return { lunas, pending, unpaid, pendingCount };
  }, [payments]);

  const exportYearOptions = useMemo(() => {
    const years = new Set<string>([String(new Date().getFullYear())]);
    payments.forEach((p) => {
      if (p.monthKey && /^\d{4}-/.test(p.monthKey)) years.add(p.monthKey.slice(0, 4));
      const dk = paymentDateById[p.id];
      if (dk && /^\d{4}-/.test(dk)) years.add(dk.slice(0, 4));
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [payments, paymentDateById]);

  const exportPeriodMeta = useMemo(() => {
    if (exportPeriodMode === 'harian') {
      const label = exportDate ? formatDateId(exportDate) : '-';
      return {
        label,
        fileSuffix: `Harian_${exportDate || getTodayLocalDateKey()}`,
      };
    }
    if (exportPeriodMode === 'bulanan') {
      const label = exportMonth ? formatMonthLabel(exportMonth) : '-';
      return {
        label,
        fileSuffix: `Bulanan_${exportMonth || getCurrentMonthKey()}`,
      };
    }
    return {
      label: `Tahun ${exportYear}`,
      fileSuffix: `Tahunan_${exportYear}`,
    };
  }, [exportPeriodMode, exportDate, exportMonth, exportYear]);

  const exportFilteredPayments = useMemo(() => {
    const filtered = payments.filter((p) => {
      if (exportStatus !== 'Semua' && p.status !== exportStatus) return false;
      const dateKey = paymentDateById[p.id] || '';
      if (exportPeriodMode === 'harian') {
        return Boolean(exportDate) && dateKey === exportDate;
      }
      if (exportPeriodMode === 'bulanan') {
        if (!exportMonth) return false;
        if (p.monthKey) return p.monthKey === exportMonth;
        return dateKey.startsWith(`${exportMonth}-`);
      }
      if (!exportYear) return false;
      return (
        (p.monthKey || '').startsWith(`${exportYear}-`) ||
        dateKey.startsWith(`${exportYear}-`)
      );
    });

    filtered.sort((a, b) => {
      const da = paymentDateById[a.id] || '';
      const dbKey = paymentDateById[b.id] || '';
      if (dbKey !== da) return dbKey.localeCompare(da);
      return (b.receiptNumber || b.studentName).localeCompare(
        a.receiptNumber || a.studentName
      );
    });
    return filtered;
  }, [payments, paymentDateById, exportPeriodMode, exportDate, exportMonth, exportYear, exportStatus]);

  const exportSummary = useMemo(() => {
    let totalAmount = 0;
    let totalCollected = 0;
    let totalPending = 0;
    let totalUnpaid = 0;
    exportFilteredPayments.forEach((p) => {
      totalAmount += p.amount;
      if (p.status === 'Lunas') totalCollected += p.amount;
      else if (p.status === 'Menunggu Verifikasi') totalPending += p.amount;
      else totalUnpaid += p.amount;
    });
    return { totalAmount, totalCollected, totalPending, totalUnpaid };
  }, [exportFilteredPayments]);

  const handleDownloadHistoryCsv = () => {
    if (exportFilteredPayments.length === 0) {
      showToast('Tidak ada transaksi pada periode yang dipilih.', 'error');
      return;
    }
    const headers = [
      'Tanggal Bayar/Input',
      'No Kwitansi',
      'NIS',
      'Nama Siswa',
      'Kelas',
      'Jenis Pembayaran',
      'Periode',
      'Virtual Account',
      'Nominal',
      'Status',
      'Metode Pembayaran',
      'Kasir',
      'Catatan',
    ];
    const rows = exportFilteredPayments.map((p) => {
      const rawDate = paymentDateById[p.id] || '';
      return [
        rawDate ? formatDateId(rawDate) : '-',
        p.receiptNumber || '-',
        p.nis,
        p.studentName,
        p.className,
        p.paymentType,
        p.monthKey ? formatMonthLabel(p.monthKey) : '-',
        p.virtualAccount || '-',
        p.amount,
        p.status,
        p.paymentMethod || '-',
        p.cashierName || '-',
        p.notes || '-',
      ]
        .map(csvEscapeCell)
        .join(',');
    });
    const csvContent = `\uFEFF${headers.map(csvEscapeCell).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Riwayat_Transaksi_SIABOGO_${exportPeriodMeta.fileSuffix}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(
      `Berhasil mengunduh CSV (${exportFilteredPayments.length} transaksi).`
    );
  };

  const handleDownloadHistoryPdf = async () => {
    if (exportFilteredPayments.length === 0) {
      showToast('Tidak ada transaksi pada periode yang dipilih.', 'error');
      return;
    }
    setExportingHistoryPdf(true);
    try {
      const dateLabelByPaymentId: Record<string, string> = {};
      exportFilteredPayments.forEach((p) => {
        const dk = paymentDateById[p.id];
        if (dk) dateLabelByPaymentId[p.id] = formatDateId(dk);
      });
      await downloadTransactionHistoryPdf({
        periodMode: exportPeriodMode,
        periodLabel: exportPeriodMeta.label,
        fileSuffix: exportPeriodMeta.fileSuffix,
        statusFilterLabel: exportStatus === 'Semua' ? 'Semua Status' : exportStatus,
        cashierName: linkedEmployee?.name || userProfile?.name || '',
        payments: exportFilteredPayments,
        dateLabelByPaymentId,
        ...exportSummary,
      });
      showToast(
        `Berhasil mengunduh PDF (${exportFilteredPayments.length} transaksi).`
      );
    } catch (err) {
      console.error('Export transaction history PDF error:', err);
      showToast('Gagal membuat file PDF riwayat transaksi.', 'error');
    } finally {
      setExportingHistoryPdf(false);
    }
  };

  // Filtered payrolls & KPIs for selected month
  const monthPayrolls = useMemo(
    () => payrolls.filter((p) => p.monthKey === payrollMonthFilter),
    [payrolls, payrollMonthFilter]
  );

  const filteredPayrolls = useMemo(() => {
    const q = payrollSearch.trim().toLowerCase();
    if (!q) return monthPayrolls;
    return monthPayrolls.filter(
      (p) =>
        p.employeeName.toLowerCase().includes(q) ||
        p.nip.toLowerCase().includes(q) ||
        p.position.toLowerCase().includes(q) ||
        p.slipNumber.toLowerCase().includes(q)
    );
  }, [monthPayrolls, payrollSearch]);

  const payrollKpis = useMemo(() => {
    let totalNet = 0;
    let draftCount = 0;
    let approvedCount = 0;
    let paidCount = 0;
    monthPayrolls.forEach((p) => {
      totalNet += p.netSalary;
      if (p.status === 'Draft') draftCount += 1;
      else if (p.status === 'Disetujui Bendahara') approvedCount += 1;
      else paidCount += 1;
    });
    return { totalNet, draftCount, approvedCount, paidCount };
  }, [monthPayrolls]);

  const filteredEmployees = useMemo(() => {
    const q = employeeSearch.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.nip.toLowerCase().includes(q) ||
        e.position.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
    );
  }, [employees, employeeSearch]);

  // Personal salary slips for this TU / Kasir account
  const personalEmployee = useMemo(() => {
    if (linkedEmployee) return linkedEmployee;
    if (userProfile?.employeeId) {
      const byId = employees.find((e) => e.id === userProfile.employeeId);
      if (byId) return byId;
    }
    const email = (userProfile?.email || firebaseUser?.email || '').toLowerCase();
    if (email) {
      const byEmail = employees.find((e) => (e.email || '').toLowerCase() === email);
      if (byEmail) return byEmail;
    }
    return null;
  }, [linkedEmployee, userProfile, firebaseUser, employees]);

  const personalPayrolls = useMemo(() => {
    if (!personalEmployee) return [];
    return payrolls.filter((p) => p.employeeId === personalEmployee.id);
  }, [payrolls, personalEmployee]);

  const personalKpis = useMemo(() => {
    const published = personalPayrolls.filter((p) => p.status !== 'Draft');
    const latest = published[0] || null;
    const totalPaid = published
      .filter((p) => p.status === 'Dibayarkan')
      .reduce((s, p) => s + p.netSalary, 0);
    return { publishedCount: published.length, latest, totalPaid };
  }, [personalPayrolls]);

  const handleVerifyPaymentPaid = async (payment: PaymentRecord) => {
    setUpdatingPaymentId(payment.id);
    try {
      await adminUpdatePaymentStatus({
        payment,
        status: 'Lunas',
        paymentMethod: payment.paymentMethod || 'Tunai / Kasir Sekolah',
      });
      showToast(`Pembayaran ${payment.studentName} (${payment.paymentType}) diverifikasi Lunas.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran.', 'error');
    } finally {
      setUpdatingPaymentId(null);
    }
  };

  const handleMarkReminder = async (payment: PaymentRecord) => {
    try {
      await markReminderSent(payment.id);
      showToast(
        payment.status === 'Lunas'
          ? `Waktu kirim bukti WhatsApp dicatat untuk ${payment.studentName}.`
          : `Waktu pengingat WhatsApp dicatat untuk ${payment.studentName}.`
      );
    } catch {
      // Non-blocking
    }
  };

  const handleGenerateBulkPayrolls = async () => {
    if (employees.filter((e) => e.status === 'Aktif').length === 0) {
      showToast('Belum ada data guru/pegawai aktif.', 'error');
      return;
    }
    setGeneratingBulkPayroll(true);
    try {
      const count = await generateBulkMonthlyPayrolls({
        employees,
        existingPayrolls: payrolls,
        monthKey: payrollMonthFilter,
        period: formatMonthLabel(payrollMonthFilter),
      });
      if (count === 0) {
        showToast(
          `Seluruh pegawai aktif sudah memiliki slip gaji untuk ${formatMonthLabel(
            payrollMonthFilter
          )}.`
        );
      } else {
        showToast(
          `${count} slip gaji Draft berhasil dibuat untuk ${formatMonthLabel(
            payrollMonthFilter
          )} (menunggu persetujuan Bendahara).`
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat slip gaji massal.', 'error');
    } finally {
      setGeneratingBulkPayroll(false);
    }
  };

  const handleMarkPayrollPaid = async (payroll: PayrollRecord) => {
    if (payroll.status !== 'Disetujui Bendahara') {
      showToast('Slip harus disetujui Bendahara terlebih dahulu sebelum dibayarkan.', 'error');
      return;
    }
    setPayingPayrollId(payroll.id);
    try {
      await markPayrollPaid(payroll);
      showToast(`Slip gaji ${payroll.employeeName} ditandai Dibayarkan.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menandai slip dibayarkan.', 'error');
    } finally {
      setPayingPayrollId(null);
    }
  };

  const handleDownloadMonthlyPayrollPdf = async () => {
    if (monthPayrolls.length === 0) {
      showToast('Belum ada slip gaji pada periode ini untuk direkap.', 'error');
      return;
    }
    try {
      const totalGross = monthPayrolls.reduce((s, p) => s + p.grossSalary, 0);
      const totalDeductions = monthPayrolls.reduce((s, p) => s + p.totalDeduction, 0);
      const totalNet = monthPayrolls.reduce((s, p) => s + p.netSalary, 0);
      await downloadMonthlyPayrollReportPdf({
        monthLabel: formatMonthLabel(payrollMonthFilter),
        monthKey: payrollMonthFilter,
        payrolls: monthPayrolls,
        totalGross,
        totalDeductions,
        totalNet,
      });
      showToast(`Rekap penggajian ${formatMonthLabel(payrollMonthFilter)} berhasil diunduh.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunduh PDF rekap gaji.', 'error');
    }
  };

  const handleDownloadReceipt = async (payment: PaymentRecord) => {
    try {
      await downloadReceiptPdf(payment, studentById.get(payment.studentId) || null);
      showToast(`Kwitansi ${payment.studentName} berhasil diunduh.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunduh kwitansi PDF.', 'error');
    }
  };

  const handleDownloadSlip = async (payroll: PayrollRecord) => {
    try {
      await downloadSalarySlipPdf(payroll);
      showToast(`Slip gaji ${payroll.employeeName} (${payroll.period}) berhasil diunduh.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunduh slip gaji PDF.', 'error');
    }
  };

  const navItems: Array<{
    section: string;
    items: Array<{ id: CashierTab; label: string; icon: React.ReactNode; badge?: number }>;
  }> = [
    {
      section: 'Peran Kasir & Tata Usaha',
      items: [
        {
          id: 'pembayaran',
          label: 'Input Pembayaran',
          icon: <CreditCard className="w-4 h-4 shrink-0" />,
          badge: paymentKpis.pendingCount || undefined,
        },
        {
          id: 'penggajian',
          label: 'Penggajian & Guru',
          icon: <Wallet className="w-4 h-4 shrink-0" />,
          badge: payrollKpis.approvedCount || undefined,
        },
      ],
    },
    {
      section: 'Peran Pribadi (Staff)',
      items: [
        {
          id: 'slip-pribadi',
          label: 'Slip Gaji Saya',
          icon: <Briefcase className="w-4 h-4 shrink-0" />,
        },
      ],
    },
  ];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-5 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white p-1 shrink-0 flex items-center justify-center">
            <Image
              src={SCHOOL_INFO.logoUrl}
              alt={`Logo ${SCHOOL_INFO.schoolName}`}
              width={36}
              height={36}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-white truncate">
              {SCHOOL_INFO.portalName}
            </div>
            <div className="text-[11px] text-emerald-200 truncate">TU / Kasir</div>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-5 overflow-y-auto">
        {navItems.map((group) => (
          <div key={group.section}>
            <div className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-300/70">
              {group.section}
            </div>
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                      active
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-200 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-amber-400 text-slate-900">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-white/10 space-y-3">
        <div className="text-xs min-w-0">
          <div className="font-semibold text-white truncate">
            {userProfile?.name || firebaseUser?.displayName || 'Staf TU / Kasir'}
          </div>
          <div className="text-[11px] text-slate-300 truncate">
            {userProfile?.email || firebaseUser?.email}
          </div>
        </div>
        <button
          type="button"
          onClick={signOutUser}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-100 bg-white/10 hover:bg-white/15 rounded-lg transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Keluar Portal
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-gradient-to-b from-[#0F2942] to-[#0B3B2E] text-white z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] bg-gradient-to-b from-[#0F2942] to-[#0B3B2E] text-white h-full z-10">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-200 hover:text-white"
              aria-label="Tutup menu"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-700 hover:bg-slate-100 rounded-lg"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {activeTab === 'pembayaran'
                  ? 'Kasir — Input & Verifikasi Pembayaran'
                  : activeTab === 'penggajian'
                  ? 'Tata Usaha — Slip Gaji & Data Guru'
                  : 'Slip Gaji Pribadi'}
              </h1>
              <p className="text-[11px] text-slate-500 truncate">
                {SCHOOL_INFO.schoolName} · Akses ganda TU / Kasir &amp; Slip Gaji Pribadi
              </p>
            </div>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md whitespace-nowrap">
            <ShieldCheck className="w-3.5 h-3.5" />
            TU / Kasir Aktif
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {toast && (
            <div
              role="status"
              className={`p-3.5 rounded-lg border text-xs flex items-center justify-between gap-3 ${
                toast.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <span className="flex items-center gap-2">
                {toast.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span>{toast.msg}</span>
              </span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="p-0.5 hover:opacity-75"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* TAB 1: INPUT PEMBAYARAN (KASIR) */}
          {activeTab === 'pembayaran' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-medium text-slate-500">Total Pembayaran Lunas</div>
                  <div className="mt-1 text-xl font-bold font-mono text-emerald-800 tabular-nums">
                    {formatRupiah(paymentKpis.lunas)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-medium text-slate-500">
                    Menunggu Verifikasi ({paymentKpis.pendingCount})
                  </div>
                  <div className="mt-1 text-xl font-bold font-mono text-amber-700 tabular-nums">
                    {formatRupiah(paymentKpis.pending)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-medium text-slate-500">Belum Lunas / Tunggakan</div>
                  <div className="mt-1 text-xl font-bold font-mono text-red-700 tabular-nums">
                    {formatRupiah(paymentKpis.unpaid)}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Daftar Transaksi &amp; Tagihan Siswa
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Input pembayaran baru, verifikasi transfer masuk, dan terbitkan kwitansi PDF.
                      Penghapusan transaksi hanya dapat dilakukan Superadmin.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setHistoryExportOpen(true)}
                      disabled={payments.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download History
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkBillOpen(true)}
                      disabled={students.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Users className="w-3.5 h-3.5" />
                      Tagihan Massal
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentModalOpen(true)}
                      disabled={students.length === 0}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Catat Pembayaran
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={paySearch}
                      onChange={(e) => setPaySearch(e.target.value)}
                      placeholder="Cari nama siswa, NIS, VA..."
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <select
                    value={payStatusFilter}
                    onChange={(e) =>
                      setPayStatusFilter(e.target.value as 'Semua' | PaymentStatus)
                    }
                    className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="Semua">Semua Status</option>
                    <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                    <option value="Belum Lunas">Belum Lunas</option>
                    <option value="Lunas">Lunas</option>
                  </select>
                  <select
                    value={payTypeFilter}
                    onChange={(e) => setPayTypeFilter(e.target.value as 'Semua' | PaymentType)}
                    className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="Semua">Semua Jenis Tagihan</option>
                    {PAYMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <select
                    value={payMonthFilter}
                    onChange={(e) => setPayMonthFilter(e.target.value)}
                    className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="Semua">Semua Bulan</option>
                    {monthOptions.map((mk) => (
                      <option key={mk} value={mk}>
                        {formatMonthLabel(mk)}
                      </option>
                    ))}
                  </select>
                </div>

                {loading ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    Memuat data transaksi...
                  </div>
                ) : filteredPayments.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    Tidak ada transaksi yang sesuai filter.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs border-collapse min-w-[820px]">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">Siswa</th>
                          <th className="py-2.5 px-3 font-semibold">Jenis &amp; Periode</th>
                          <th className="py-2.5 px-3 font-semibold">VA</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Nominal</th>
                          <th className="py-2.5 px-3 font-semibold">Status</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Aksi Kasir</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredPayments.map((p) => {
                          const student = studentById.get(p.studentId);
                          const parentWa = student?.parentWa || '';
                          const waUrl = buildWaLink(
                            parentWa,
                            p.status === 'Lunas'
                              ? buildWaReceiptMessage(p, student?.parentName)
                              : buildWaReminderMessage(p, student?.parentName)
                          );
                          return (
                            <tr key={p.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-900">{p.studentName}</div>
                                <div className="text-[11px] text-slate-500 font-mono">
                                  NIS {p.nis} · {p.className}
                                </div>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="text-slate-900 font-medium">{p.paymentType}</div>
                                <div className="text-[11px] text-slate-500">{p.period}</div>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                                {p.virtualAccount}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                {formatRupiah(p.amount)}
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                                    p.status === 'Lunas'
                                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                      : p.status === 'Menunggu Verifikasi'
                                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                      : 'bg-red-50 text-red-700 border border-red-200'
                                  }`}
                                >
                                  {p.status}
                                </span>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex items-center justify-end gap-1.5">
                                  {p.status !== 'Lunas' && (
                                    <button
                                      type="button"
                                      disabled={updatingPaymentId === p.id}
                                      onClick={() => handleVerifyPaymentPaid(p)}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded"
                                    >
                                      <CheckCircle2 className="w-3 h-3" />
                                      {updatingPaymentId === p.id ? '...' : 'Lunas'}
                                    </button>
                                  )}
                                  {p.status === 'Lunas' && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setReceiptPayment(p)}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-100"
                                      >
                                        <Receipt className="w-3 h-3" />
                                        Kwitansi
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDownloadReceipt(p)}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-800 border border-emerald-200 bg-emerald-50 rounded hover:bg-emerald-100"
                                      >
                                        <Download className="w-3 h-3" />
                                        PDF
                                      </button>
                                    </>
                                  )}
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => void handleMarkReminder(p)}
                                    title={
                                      parentWa
                                        ? `Kirim pesan WhatsApp ke ${parentWa}`
                                        : 'Nomor WA belum terdaftar — klik untuk kirim via WhatsApp dan pilih kontak'
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-300 rounded hover:bg-emerald-100 whitespace-nowrap"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                    Kirim WA
                                  </a>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: PENGGAJIAN & DATA GURU */}
          {activeTab === 'penggajian' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-medium text-slate-500">
                    Total Gaji Bersih ({formatMonthLabel(payrollMonthFilter)})
                  </div>
                  <div className="mt-1 text-lg font-bold font-mono text-slate-900 tabular-nums">
                    {formatRupiah(payrollKpis.totalNet)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-medium text-slate-500">Draft (Menunggu Bendahara)</div>
                  <div className="mt-1 text-lg font-bold font-mono text-amber-700 tabular-nums">
                    {payrollKpis.draftCount} slip
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-medium text-slate-500">Disetujui Bendahara</div>
                  <div className="mt-1 text-lg font-bold font-mono text-sky-700 tabular-nums">
                    {payrollKpis.approvedCount} slip
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-medium text-slate-500">Sudah Dibayarkan</div>
                  <div className="mt-1 text-lg font-bold font-mono text-emerald-800 tabular-nums">
                    {payrollKpis.paidCount} slip
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Kelola Slip Gaji Pegawai
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Buat slip gaji (Draft menunggu persetujuan Bendahara), tambah guru baru
                      langsung di formulir, edit nama guru pada slip, atau tandai slip yang sudah
                      disetujui sebagai Dibayarkan.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleGenerateBulkPayrolls}
                      disabled={generatingBulkPayroll}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {generatingBulkPayroll ? 'Membuat...' : 'Slip Massal (Draft)'}
                    </button>
                    {canUploadPayrollExcel && (
                      <button
                        type="button"
                        onClick={() => setExcelModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        Upload Excel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleDownloadMonthlyPayrollPdf}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Rekap PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPayroll(null);
                        setPayrollModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Buat Slip Gaji
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={payrollSearch}
                      onChange={(e) => setPayrollSearch(e.target.value)}
                      placeholder="Cari nama guru, NIP, jabatan, nomor slip..."
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <select
                    value={payrollMonthFilter}
                    onChange={(e) => setPayrollMonthFilter(e.target.value)}
                    className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    {monthOptions.map((mk) => (
                      <option key={mk} value={mk}>
                        Periode: {formatMonthLabel(mk)}
                      </option>
                    ))}
                  </select>
                </div>

                {filteredPayrolls.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    Belum ada slip gaji untuk {formatMonthLabel(payrollMonthFilter)}. Klik{' '}
                    <strong>Buat Slip Gaji</strong> atau <strong>Slip Massal (Draft)</strong>.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs border-collapse min-w-[820px]">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">Nama Guru / Pegawai</th>
                          <th className="py-2.5 px-3 font-semibold">Jabatan</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Gaji Kotor</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Potongan</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Gaji Bersih</th>
                          <th className="py-2.5 px-3 font-semibold">Status</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredPayrolls.map((slip) => {
                          const emp = employeeById.get(slip.employeeId);
                          const waUrl = emp?.waNumber
                            ? buildWaLink(emp.waNumber, buildWaSalarySlipMessage(slip))
                            : '';
                          return (
                            <tr key={slip.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-900">
                                  {slip.employeeName}
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono">
                                  {slip.nip || '-'} · {slip.slipNumber}
                                </div>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="text-slate-900">{slip.position}</div>
                                <div className="text-[11px] text-slate-500">{slip.category}</div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-slate-700 tabular-nums">
                                {formatRupiah(slip.grossSalary)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-red-700 tabular-nums">
                                - {formatRupiah(slip.totalDeduction)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-800 tabular-nums">
                                {formatRupiah(slip.netSalary)}
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                                    slip.status === 'Dibayarkan'
                                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                      : slip.status === 'Disetujui Bendahara'
                                      ? 'bg-sky-50 text-sky-800 border border-sky-200'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {slip.status}
                                </span>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex items-center justify-end gap-1.5">
                                  {slip.status === 'Disetujui Bendahara' && (
                                    <button
                                      type="button"
                                      disabled={payingPayrollId === slip.id}
                                      onClick={() => handleMarkPayrollPaid(slip)}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded"
                                    >
                                      <CheckCircle2 className="w-3 h-3" />
                                      {payingPayrollId === slip.id ? '...' : 'Bayar'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingPayroll(slip);
                                      setPayrollModalOpen(true);
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-100"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedSlip(slip)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-100"
                                  >
                                    <Eye className="w-3 h-3" />
                                    Slip
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadSlip(slip)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-800 border border-emerald-200 bg-emerald-50 rounded hover:bg-emerald-100"
                                  >
                                    <Download className="w-3 h-3" />
                                    PDF
                                  </button>
                                  {waUrl && slip.status !== 'Draft' && (
                                    <a
                                      href={waUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-800 border border-slate-300 rounded hover:bg-slate-100"
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                      WA
                                    </a>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Master Data Guru & Pegawai */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Master Data Guru &amp; Pegawai ({employees.length})
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Tambah atau perbarui nama guru, NIP, jabatan, dan struktur gaji dasar.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEmployee(null);
                      setEmployeeModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg self-start sm:self-auto"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Tambah Guru / Pegawai
                  </button>
                </div>

                <div className="relative max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={employeeSearch}
                    onChange={(e) => setEmployeeSearch(e.target.value)}
                    placeholder="Cari nama guru, NIP, jabatan..."
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                {filteredEmployees.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Belum ada data guru/pegawai yang cocok.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs border-collapse min-w-[700px]">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">Nama &amp; NIP</th>
                          <th className="py-2.5 px-3 font-semibold">Jabatan &amp; Kategori</th>
                          <th className="py-2.5 px-3 font-semibold">Rekening</th>
                          <th className="py-2.5 px-3 font-semibold text-right">
                            Estimasi Gaji Bersih
                          </th>
                          <th className="py-2.5 px-3 font-semibold">Status</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredEmployees.map((emp) => (
                          <tr key={emp.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-900">{emp.name}</div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {emp.nip || '-'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="text-slate-900">{emp.position}</div>
                              <div className="text-[11px] text-slate-500">{emp.category}</div>
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-slate-600 font-mono">
                              {emp.bankName || '-'} {emp.bankAccount || ''}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                              {formatRupiah(getEmployeeNetEstimate(emp))}
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                  emp.status === 'Aktif'
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                                }`}
                              >
                                {emp.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingEmployee(emp);
                                  setEmployeeModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-100"
                              >
                                <Edit3 className="w-3 h-3" />
                                Edit
                              </button>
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

          {/* TAB 3: SLIP GAJI SAYA (PRIBADI) */}
          {activeTab === 'slip-pribadi' && (
            <div className="space-y-6">
              {!personalEmployee ? (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 flex items-start gap-3 text-xs text-amber-900">
                  <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-sm">
                      Akun Belum Tertaut ke Data Kepegawaian
                    </div>
                    <p className="mt-1 leading-relaxed">
                      Minta Admin / Superadmin untuk menautkan akun Google ini ke data pegawai Anda
                      pada menu Verifikasi Akun agar riwayat slip gaji pribadi tampil di halaman
                      ini.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white border border-slate-200 rounded-xl p-4">
                      <div className="text-xs font-medium text-slate-500">Pegawai Tertaut</div>
                      <div className="mt-1 text-sm font-bold text-slate-900 truncate">
                        {personalEmployee.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {personalEmployee.position}
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-4">
                      <div className="text-xs font-medium text-slate-500">
                        Gaji Bersih Terakhir Terbit
                      </div>
                      <div className="mt-1 text-xl font-bold font-mono text-emerald-800 tabular-nums">
                        {personalKpis.latest ? formatRupiah(personalKpis.latest.netSalary) : '-'}
                      </div>
                      {personalKpis.latest && (
                        <div className="text-[11px] text-slate-500">
                          {personalKpis.latest.period}
                        </div>
                      )}
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-4">
                      <div className="text-xs font-medium text-slate-500">
                        Akumulasi Diterima (Dibayarkan)
                      </div>
                      <div className="mt-1 text-xl font-bold font-mono text-slate-900 tabular-nums">
                        {formatRupiah(personalKpis.totalPaid)}
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Riwayat Slip Gaji Pribadi
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Slip gaji berstatus Draft menunggu persetujuan Bendahara sebelum dapat
                        diunduh sebagai PDF resmi.
                      </p>
                    </div>

                    {personalPayrolls.length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-500">
                        Belum ada slip gaji yang tercatat untuk akun Anda.
                      </div>
                    ) : (
                      <div className="overflow-x-auto border border-slate-200 rounded-lg">
                        <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                            <tr>
                              <th className="py-2.5 px-3 font-semibold">Periode</th>
                              <th className="py-2.5 px-3 font-semibold">Nomor Slip</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Gaji Bersih</th>
                              <th className="py-2.5 px-3 font-semibold">Status</th>
                              <th className="py-2.5 px-3 font-semibold">Tgl. Bayar</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {personalPayrolls.map((slip) => {
                              const isDraft = slip.status === 'Draft';
                              return (
                                <tr key={slip.id} className="hover:bg-slate-50/70">
                                  <td className="py-2.5 px-3 font-semibold text-slate-900">
                                    {slip.period}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                                    {slip.slipNumber}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-800 tabular-nums">
                                    {isDraft ? '—' : formatRupiah(slip.netSalary)}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    {isDraft ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                                        <Clock className="w-3 h-3" />
                                        Menunggu Persetujuan Bendahara
                                      </span>
                                    ) : (
                                      <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                                          slip.status === 'Dibayarkan'
                                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                            : 'bg-sky-50 text-sky-800 border border-sky-200'
                                        }`}
                                      >
                                        {slip.status}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-[11px] text-slate-600">
                                    {slip.paidAt ? formatDateId(slip.paidAt) : '-'}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <div className="flex items-center justify-end gap-1.5">
                                      {isDraft ? (
                                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                          <Lock className="w-3 h-3" />
                                          Terkunci
                                        </span>
                                      ) : (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => setSelectedSlip(slip)}
                                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-100"
                                          >
                                            <Eye className="w-3 h-3" />
                                            Lihat
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleDownloadSlip(slip)}
                                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-800 border border-emerald-200 bg-emerald-50 rounded hover:bg-emerald-100"
                                          >
                                            <Download className="w-3 h-3" />
                                            PDF
                                          </button>
                                        </>
                                      )}
                                    </div>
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
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      <PaymentFormModal
        isOpen={paymentModalOpen}
        students={students}
        employees={employees}
        currentCashierName={linkedEmployee?.name || userProfile?.name || ''}
        onClose={() => setPaymentModalOpen(false)}
        onSuccess={(msg) => showToast(msg)}
      />

      <BulkBillModal
        isOpen={bulkBillOpen}
        students={students}
        existingPayments={payments}
        onClose={() => setBulkBillOpen(false)}
        onSuccess={(count) => showToast(`${count} tagihan massal berhasil dibuat.`)}
      />

      <ReceiptModal
        payment={receiptPayment}
        student={receiptPayment ? studentById.get(receiptPayment.studentId) || null : null}
        onClose={() => setReceiptPayment(null)}
      />

      {payrollModalOpen && (
        <PayrollFormModal
          key={editingPayroll?.id || 'new-cashier-payroll'}
          isOpen={payrollModalOpen}
          employees={employees}
          editingPayroll={editingPayroll}
          isCashierMode
          onClose={() => {
            setPayrollModalOpen(false);
            setEditingPayroll(null);
          }}
          onSuccess={(msg) => showToast(msg)}
        />
      )}

      <PayrollExcelUploadModal
        isOpen={excelModalOpen}
        canAccess={canUploadPayrollExcel}
        isSuperAdmin={false}
        isCashierMode
        defaultMonthKey={payrollMonthFilter}
        employees={employees}
        existingPayrolls={payrolls}
        onClose={() => setExcelModalOpen(false)}
        onSuccess={({ importedCount, newEmployeesCount, updatedSlipsCount }) => {
          showToast(
            `Berhasil mengimpor ${importedCount} slip gaji (${newEmployeesCount} guru baru, ${updatedSlipsCount} slip diperbarui).`
          );
        }}
      />

      {employeeModalOpen && (
        <EmployeeFormModal
          key={editingEmployee?.id || 'new-cashier-emp'}
          isOpen={employeeModalOpen}
          editingEmployee={editingEmployee}
          onClose={() => {
            setEmployeeModalOpen(false);
            setEditingEmployee(null);
          }}
          onSuccess={(msg) => showToast(msg)}
        />
      )}

      <SalarySlipModal payroll={selectedSlip} onClose={() => setSelectedSlip(null)} />

      {historyExportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="history-export-title"
        >
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
              <div>
                <h3
                  id="history-export-title"
                  className="text-base font-bold text-slate-900 flex items-center gap-2"
                >
                  <Download className="w-4 h-4 text-emerald-700" />
                  Download Riwayat Transaksi
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih periode harian, bulanan, atau tahunan lalu unduh sebagai CSV atau PDF.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryExportOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Tutup dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mode Periode
                </label>
                <div className="grid grid-cols-3 gap-2 p-1 bg-slate-100 rounded-xl">
                  {(
                    [
                      { id: 'harian', label: 'Harian' },
                      { id: 'bulanan', label: 'Bulanan' },
                      { id: 'tahunan', label: 'Tahunan' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setExportPeriodMode(item.id)}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                        exportPeriodMode === item.id
                          ? 'bg-white text-emerald-800 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                    {exportPeriodMode === 'harian'
                      ? 'Pilih Tanggal'
                      : exportPeriodMode === 'bulanan'
                        ? 'Pilih Bulan'
                        : 'Pilih Tahun'}
                  </label>
                  {exportPeriodMode === 'harian' && (
                    <input
                      type="date"
                      value={exportDate}
                      onChange={(e) => setExportDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  )}
                  {exportPeriodMode === 'bulanan' && (
                    <select
                      value={exportMonth}
                      onChange={(e) => setExportMonth(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      {monthOptions.map((m) => (
                        <option key={m} value={m}>
                          {formatMonthLabel(m)}
                        </option>
                      ))}
                    </select>
                  )}
                  {exportPeriodMode === 'tahunan' && (
                    <select
                      value={exportYear}
                      onChange={(e) => setExportYear(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      {exportYearOptions.map((y) => (
                        <option key={y} value={y}>
                          Tahun {y}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Status Transaksi
                  </label>
                  <select
                    value={exportStatus}
                    onChange={(e) =>
                      setExportStatus(e.target.value as 'Semua' | PaymentStatus)
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="Semua">Semua Status</option>
                    <option value="Lunas">Lunas</option>
                    <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                    <option value="Belum Lunas">Belum Lunas</option>
                  </select>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-700">
                    Pratinjau: {exportPeriodMeta.label}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {exportFilteredPayments.length} transaksi
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <div className="bg-white border border-slate-200 rounded-lg p-2">
                    <div className="text-[10px] text-slate-500">Total</div>
                    <div className="text-[11px] font-bold font-mono text-slate-900 tabular-nums">
                      {formatRupiah(exportSummary.totalAmount)}
                    </div>
                  </div>
                  <div className="bg-white border border-emerald-200 rounded-lg p-2">
                    <div className="text-[10px] text-emerald-700">Lunas</div>
                    <div className="text-[11px] font-bold font-mono text-emerald-800 tabular-nums">
                      {formatRupiah(exportSummary.totalCollected)}
                    </div>
                  </div>
                  <div className="bg-white border border-amber-200 rounded-lg p-2">
                    <div className="text-[10px] text-amber-700">Menunggu</div>
                    <div className="text-[11px] font-bold font-mono text-amber-800 tabular-nums">
                      {formatRupiah(exportSummary.totalPending)}
                    </div>
                  </div>
                  <div className="bg-white border border-red-200 rounded-lg p-2">
                    <div className="text-[10px] text-red-700">Belum Lunas</div>
                    <div className="text-[11px] font-bold font-mono text-red-800 tabular-nums">
                      {formatRupiah(exportSummary.totalUnpaid)}
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  Harian memfilter berdasarkan tanggal bayar/input; Bulanan berdasarkan periode tagihan; Tahunan mencakup periode tagihan maupun tanggal transaksi pada tahun tersebut.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3.5 bg-slate-50 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setHistoryExportOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handleDownloadHistoryCsv}
                disabled={exportFilteredPayments.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-300 rounded-lg hover:bg-emerald-100 disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Unduh CSV
              </button>
              <button
                type="button"
                onClick={handleDownloadHistoryPdf}
                disabled={exportFilteredPayments.length === 0 || exportingHistoryPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
              >
                <FileText className="w-3.5 h-3.5" />
                {exportingHistoryPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
