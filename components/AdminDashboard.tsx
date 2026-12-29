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
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Pencil,
  Plus,
  Receipt,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
  XCircle,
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
  UserProfile,
} from '@/lib/types';
import {
  buildMailtoLink,
  buildWaLink,
  buildWaReceiptMessage,
  buildWaReminderMessage,
  buildWaSalarySlipMessage,
  formatDateId,
  formatDateTimeId,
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
  archiveMonthlyReport,
  createOrUpdateEmployee,
  deleteEmployeeRecord,
  deletePaymentRecord,
  deletePayrollRecord,
  deleteStudentRecord,
  generateBulkMonthlyPayrolls,
  markPayrollPaid,
  markReminderSent,
  saveSchoolSettings,
  seedSamplePayrollData,
  seedSampleSchoolData,
  verifyStaffAccount,
} from '@/lib/firestoreService';
import {
  downloadMonthlyPayrollReportPdf,
  downloadMonthlyReportPdf,
  downloadReceiptPdf,
  downloadSalarySlipPdf,
} from '@/lib/pdf';
import { ReceiptModal } from './ReceiptModal';
import { SalarySlipModal } from './SalarySlipModal';
import {
  BulkBillModal,
  BulkDeleteStudentsModal,
  CsvUploadModal,
  EmployeeFormModal,
  PaymentFormModal,
  PayrollExcelUploadModal,
  PayrollFormModal,
  StudentFormModal,
} from './AdminModals';

type AdminTab =
  | 'ringkasan'
  | 'pembayaran'
  | 'siswa'
  | 'laporan'
  | 'pengingat'
  | 'penggajian'
  | 'verifikasi';

export function AdminDashboard() {
  const {
    firebaseUser,
    userProfile,
    authReady,
    isAdmin,
    isSuperAdmin,
    canUploadPayrollExcel,
    signOutUser,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>('ringkasan');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [reports, setReports] = useState<MonthlyReportRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [userAccounts, setUserAccounts] = useState<UserProfile[]>([]);
  const [settings, setSettings] = useState<SchoolSettingsRecord>({
    id: 'default',
    autoReportEnabled: true,
    closingDay: 25,
    reportRecipientEmail: SCHOOL_INFO.adminEmail,
    autoWaReminderEnabled: true,
    reminderDayOfMonth: 10,
    lastAutoReportSentAt: '',
    academicYear: '2026/2027',
  });
  const [loadingData, setLoadingData] = useState(true);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Filters
  const [paySearch, setPaySearch] = useState('');
  const [payStatusFilter, setPayStatusFilter] = useState<'Semua' | PaymentStatus>('Semua');
  const [payTypeFilter, setPayTypeFilter] = useState<'Semua' | PaymentType>('Semua');
  const [payMonthFilter, setPayMonthFilter] = useState<'Semua' | string>('Semua');
  const [studentSearch, setStudentSearch] = useState('');
  const [reportMonth, setReportMonth] = useState(getCurrentMonthKey());
  const [payrollMonthFilter, setPayrollMonthFilter] = useState(getCurrentMonthKey());
  const [employeeSearch, setEmployeeSearch] = useState('');

  // Modals & Delete Confirmations
  const [receiptPayment, setReceiptPayment] = useState<PaymentRecord | null>(null);
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [bulkBillOpen, setBulkBillOpen] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [bulkDeleteStudentsOpen, setBulkDeleteStudentsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'payment' | 'student' | 'payroll' | 'employee';
    id: string;
    label: string;
    parentUid?: string;
    userUid?: string;
  } | null>(null);
  const [deletingSingle, setDeletingSingle] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedingPayroll, setSeedingPayroll] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  // Payroll & Verification Modals / State
  const [employeeModalOpen, setEmployeeModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeRecord | null>(null);
  const [payrollModalOpen, setPayrollModalOpen] = useState(false);
  const [editingPayroll, setEditingPayroll] = useState<PayrollRecord | null>(null);
  const [payrollExcelModalOpen, setPayrollExcelModalOpen] = useState(false);
  const [selectedSlip, setSelectedSlip] = useState<PayrollRecord | null>(null);
  const [generatingBulkPayroll, setGeneratingBulkPayroll] = useState(false);
  const [selectedEmpForUser, setSelectedEmpForUser] = useState<Record<string, string>>({});
  const [selectedRoleForUser, setSelectedRoleForUser] = useState<
    Record<string, 'staff' | 'principal' | 'cashier'>
  >({});
  const [verifyingUid, setVerifyingUid] = useState<string | null>(null);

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
    if (!authReady || !firebaseUser || !isAdmin) return;

    const unsubStudents = onSnapshot(
      query(collection(db, 'students'), limit(1000)),
      (snap) => {
        const list: StudentRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StudentRecord, 'id'>),
        }));
        list.sort((a, b) => a.name.localeCompare(b.name));
        setStudents(list);
        setLoadingData(false);
      },
      (err) => {
        console.error('Students snapshot error:', err);
        setLoadingData(false);
        showToast('Gagal memuat data siswa. Periksa koneksi atau hak akses Anda.', 'error');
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
        console.error('Payments snapshot error:', err);
        showToast('Gagal memuat data pembayaran.', 'error');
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
        console.error('SchoolSettings snapshot error:', err);
        showToast('Gagal memuat pengaturan sekolah.', 'error');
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
        console.error('MonthlyReports snapshot error:', err);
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
        console.error('Employees snapshot error:', err);
        showToast('Gagal memuat data pegawai.', 'error');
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
        list.sort((a, b) => a.employeeName.localeCompare(b.employeeName));
        setPayrolls(list);
      },
      (err) => {
        console.error('Payrolls snapshot error:', err);
        showToast('Gagal memuat data penggajian.', 'error');
      }
    );

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(500)),
      (snap) => {
        const list: UserProfile[] = snap.docs.map((d) => ({
          uid: d.id,
          ...(d.data() as Omit<UserProfile, 'uid'>),
        }));
        setUserAccounts(list);
      },
      (err) => {
        console.error('Users snapshot error:', err);
        showToast('Gagal memuat daftar akun pengguna.', 'error');
      }
    );

    return () => {
      unsubStudents();
      unsubPayments();
      unsubSettings();
      unsubReports();
      unsubEmployees();
      unsubPayrolls();
      unsubUsers();
    };
  }, [authReady, firebaseUser, isAdmin, showToast]);

  const studentMap = useMemo(() => {
    const map = new Map<string, StudentRecord>();
    students.forEach((s) => map.set(s.id, s));
    return map;
  }, [students]);

  const overallStats = useMemo(() => {
    const paid = payments.filter((p) => p.status === 'Lunas');
    const pending = payments.filter((p) => p.status === 'Menunggu Verifikasi');
    const unpaid = payments.filter((p) => p.status === 'Belum Lunas');
    const linkedParents = students.filter((s) => Boolean(s.parentUid)).length;

    return {
      totalCollected: paid.reduce((s, p) => s + p.amount, 0),
      paidCount: paid.length,
      totalPending: pending.reduce((s, p) => s + p.amount, 0),
      pendingCount: pending.length,
      totalUnpaid: unpaid.reduce((s, p) => s + p.amount, 0),
      unpaidCount: unpaid.length,
      linkedParents,
    };
  }, [payments, students]);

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

  const filteredStudents = useMemo(() => {
    if (!studentSearch.trim()) return students;
    const q = studentSearch.toLowerCase();
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q)
    );
  }, [students, studentSearch]);

  const validStudentIdSet = useMemo(() => new Set(students.map((s) => s.id)), [students]);
  const activeSelectedStudentIds = useMemo(
    () => selectedStudentIds.filter((id) => validStudentIdSet.has(id)),
    [selectedStudentIds, validStudentIdSet]
  );
  const selectedStudentObjects = useMemo(() => {
    const selSet = new Set(activeSelectedStudentIds);
    return students.filter((s) => selSet.has(s.id));
  }, [students, activeSelectedStudentIds]);
  const existingUserUids = useMemo(
    () => new Set(userAccounts.map((u) => u.uid)),
    [userAccounts]
  );

  const allFilteredSelected =
    filteredStudents.length > 0 &&
    filteredStudents.every((s) => activeSelectedStudentIds.includes(s.id));

  const toggleStudentSelection = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFilteredStudents = () => {
    const visibleIds = filteredStudents.map((s) => s.id);
    if (visibleIds.length === 0) return;
    if (allFilteredSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedStudentIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedStudentIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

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

  const handleConfirmSingleDelete = async () => {
    if (!confirmDelete) return;
    setDeletingSingle(true);
    try {
      if (confirmDelete.kind === 'payment') {
        await deletePaymentRecord(confirmDelete.id);
        showToast('Catatan pembayaran berhasil dihapus.');
      } else if (confirmDelete.kind === 'student') {
        await deleteStudentRecord(confirmDelete.id, confirmDelete.parentUid);
        setSelectedStudentIds((prev) => prev.filter((id) => id !== confirmDelete.id));
        showToast('Data siswa berhasil dihapus.');
      } else if (confirmDelete.kind === 'payroll') {
        await deletePayrollRecord(confirmDelete.id);
        showToast('Slip gaji berhasil dihapus.');
      } else if (confirmDelete.kind === 'employee') {
        await deleteEmployeeRecord(confirmDelete.id, confirmDelete.userUid);
        showToast('Data pegawai berhasil dihapus.');
      }
      setConfirmDelete(null);
    } catch (err) {
      console.error('Delete record error:', err);
      showToast(err instanceof Error ? err.message : 'Gagal menghapus data.', 'error');
    } finally {
      setDeletingSingle(false);
    }
  };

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

    return {
      items,
      totalTarget,
      totalCollected,
      totalPending,
      totalUnpaid,
      paidCount: paid.length,
      unpaidCount: unpaid.length,
      unpaidItems: unpaid,
      rate,
      byCategory,
    };
  }, [payments, reportMonth]);

  const unpaidQueue = useMemo(
    () => payments.filter((p) => p.status === 'Belum Lunas'),
    [payments]
  );

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      await seedSampleSchoolData();
      showToast('Data contoh 5 siswa dan tagihan berhasil dimuat.');
    } catch (err) {
      console.error('Seed demo error:', err);
      showToast(err instanceof Error ? err.message : 'Gagal memuat data contoh siswa.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleMarkPaid = async (payment: PaymentRecord) => {
    try {
      await adminUpdatePaymentStatus({
        payment,
        status: 'Lunas',
        paymentMethod: payment.paymentMethod || 'Virtual Account Sekolah',
      });
      showToast(`Pembayaran ${payment.studentName} berhasil diverifikasi LUNAS.`);
    } catch (err) {
      console.error('Mark paid error:', err);
      showToast(err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran.', 'error');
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
    a.download = `Laporan_SIABOGO_${reportMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleArchiveAndSendReport = async () => {
    const monthLabel = formatMonthLabel(reportMonth);
    try {
      await archiveMonthlyReport({
        monthKey: reportMonth,
        monthLabel,
        totalTarget: reportStats.totalTarget,
        totalCollected: reportStats.totalCollected,
        totalPending: reportStats.totalPending,
        totalUnpaid: reportStats.totalUnpaid,
        paidCount: reportStats.paidCount,
        unpaidCount: reportStats.unpaidCount,
        generatedByEmail: firebaseUser?.email || SCHOOL_INFO.adminEmail,
        sentToEmail: settings.reportRecipientEmail || SCHOOL_INFO.adminEmail,
      });
      await saveSchoolSettings({
        ...settings,
        lastAutoReportSentAt: new Date().toISOString(),
      });
      showToast(`Arsip laporan bulanan ${monthLabel} tersimpan.`);
    } catch (err) {
      console.error('Archive report error:', err);
      showToast(err instanceof Error ? err.message : 'Gagal mengarsipkan laporan bulanan.', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await saveSchoolSettings(settings);
      showToast('Pengaturan pelaporan bulanan otomatis berhasil disimpan.');
    } catch (err) {
      console.error('Save settings error:', err);
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCopyMessage = (id: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(console.error);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const renderStatus = (status: PaymentStatus) => {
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

  const employeeMap = useMemo(() => {
    const map = new Map<string, EmployeeRecord>();
    employees.forEach((e) => map.set(e.id, e));
    return map;
  }, [employees]);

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

  const monthlyPayrolls = useMemo(
    () => payrolls.filter((p) => p.monthKey === payrollMonthFilter),
    [payrolls, payrollMonthFilter]
  );

  const payrollStats = useMemo(() => {
    const totalGross = monthlyPayrolls.reduce((sum, p) => sum + p.grossSalary, 0);
    const totalDeductions = monthlyPayrolls.reduce(
      (sum, p) => sum + p.totalDeduction,
      0
    );
    const totalNet = monthlyPayrolls.reduce((sum, p) => sum + p.netSalary, 0);
    const paidCount = monthlyPayrolls.filter((p) => p.status === 'Dibayarkan').length;
    const activeEmployees = employees.filter((e) => e.status === 'Aktif').length;
    return { totalGross, totalDeductions, totalNet, paidCount, activeEmployees };
  }, [monthlyPayrolls, employees]);

  const staffUsers = useMemo(() => {
    const list = userAccounts.filter(
      (u) =>
        u.role === 'staff' ||
        u.role === 'principal' ||
        u.role === 'treasurer' ||
        u.role === 'cashier'
    );
    const order: Record<string, number> = { pending: 0, approved: 1, rejected: 2 };
    return list.sort(
      (a, b) =>
        (order[a.verificationStatus] ?? 9) - (order[b.verificationStatus] ?? 9) ||
        a.name.localeCompare(b.name)
    );
  }, [userAccounts]);

  const pendingUserCount = useMemo(
    () => staffUsers.filter((u) => u.verificationStatus === 'pending').length,
    [staffUsers]
  );

  const handleSeedPayrollDemo = async () => {
    setSeedingPayroll(true);
    try {
      await seedSamplePayrollData();
      showToast('Data contoh 5 pegawai GTK/Kepala Sekolah & slip gaji berhasil dimuat.');
    } catch (err) {
      console.error('Seed payroll error:', err);
      showToast(err instanceof Error ? err.message : 'Gagal memuat data contoh pegawai.', 'error');
    } finally {
      setSeedingPayroll(false);
    }
  };

  const handleGenerateBulkPayrolls = async () => {
    setGeneratingBulkPayroll(true);
    try {
      const created = await generateBulkMonthlyPayrolls({
        employees,
        existingPayrolls: payrolls,
        monthKey: payrollMonthFilter,
        period: formatMonthLabel(payrollMonthFilter),
      });
      if (created === 0) {
        showToast('Seluruh pegawai aktif sudah memiliki slip gaji untuk bulan ini.');
      } else {
        showToast(
          `${created} slip gaji baru diterbitkan untuk periode ${formatMonthLabel(payrollMonthFilter)}.`
        );
      }
    } catch (err) {
      console.error('Bulk payroll error:', err);
      showToast(err instanceof Error ? err.message : 'Gagal menerbitkan slip gaji massal.', 'error');
    } finally {
      setGeneratingBulkPayroll(false);
    }
  };

  const handleApproveStaff = async (targetUser: UserProfile) => {
    const chosenRole: 'staff' | 'principal' | 'cashier' =
      selectedRoleForUser[targetUser.uid] ||
      (targetUser.role === 'principal' || targetUser.role === 'cashier'
        ? targetUser.role
        : 'staff');

    const chosenId =
      selectedEmpForUser[targetUser.uid] ||
      targetUser.employeeId ||
      employees.find(
        (e) =>
          (targetUser.nip && e.nip === targetUser.nip) ||
          e.name.toLowerCase() === targetUser.name.toLowerCase()
      )?.id ||
      '';

    let employee = chosenId ? employeeMap.get(chosenId) || null : null;

    setVerifyingUid(targetUser.uid);
    try {
      // Auto-create employee profile if none matched yet so Admin can approve seamlessly
      if (!employee) {
        const baseSalary = chosenRole === 'principal' ? 5200000 : 3500000;
        const positionAllowance = chosenRole === 'principal' ? 1850000 : 550000;
        const riceAllowance = 250000;
        const overtimeAllowance = 0;
        const otherAllowance = 100000;
        const bpjsHealthDeduction = 75000;
        const bpjsEmploymentDeduction = 65000;
        const socialFundDeduction = 30000;
        const savingsDeduction = 100000;
        const loanDeduction = 0;
        const otherDeduction = 0;

        const defaultPosition =
          chosenRole === 'principal'
            ? 'Kepala Sekolah'
            : chosenRole === 'cashier'
            ? 'Staf TU / Kasir'
            : 'Guru / Karyawan';
        const defaultCategory =
          chosenRole === 'principal'
            ? 'Kepala Sekolah'
            : chosenRole === 'cashier'
            ? 'Tenaga Kependidikan'
            : 'Tenaga Pendidik';

        const newEmpId = await createOrUpdateEmployee({
          nip: targetUser.nip || `GTK-${targetUser.uid.slice(0, 6).toUpperCase()}`,
          name: targetUser.name,
          position: targetUser.requestedPosition || defaultPosition,
          category: defaultCategory,
          email: targetUser.email,
          waNumber: targetUser.waNumber,
          bankName: 'Bank BPD DIY',
          bankAccount: '',
          baseSalary,
          positionAllowance,
          riceAllowance,
          overtimeAllowance,
          otherAllowance,
          bpjsHealthDeduction,
          bpjsEmploymentDeduction,
          socialFundDeduction,
          savingsDeduction,
          loanDeduction,
          otherDeduction,
          status: 'Aktif',
        });
        employee = {
          id: newEmpId,
          nip: targetUser.nip || `GTK-${targetUser.uid.slice(0, 6).toUpperCase()}`,
          name: targetUser.name,
          position: targetUser.requestedPosition || defaultPosition,
          category: defaultCategory,
          email: targetUser.email,
          waNumber: targetUser.waNumber,
          bankName: 'Bank BPD DIY',
          bankAccount: '',
          userUid: targetUser.uid,
          baseSalary,
          positionAllowance,
          riceAllowance,
          overtimeAllowance,
          otherAllowance,
          bpjsHealthDeduction,
          bpjsEmploymentDeduction,
          socialFundDeduction,
          savingsDeduction,
          loanDeduction,
          otherDeduction,
          status: 'Aktif',
        };
      }

      await verifyStaffAccount({
        targetUser,
        status: 'approved',
        role: chosenRole,
        employee,
      });
      const roleLabel =
        chosenRole === 'principal'
          ? 'Kepala Sekolah'
          : chosenRole === 'cashier'
          ? 'TU / Kasir'
          : 'Guru / Karyawan';
      showToast(
        `Akun ${targetUser.name} disetujui sebagai ${roleLabel} dan dihubungkan ke ${employee.name}.`
      );
    } catch (err) {
      console.error('Approve staff error:', err);
      showToast(err instanceof Error ? err.message : 'Gagal menyetujui akun GTK.', 'error');
    } finally {
      setVerifyingUid(null);
    }
  };

  const handleUpdateStaffRole = async (targetUser: UserProfile) => {
    const nextRole: 'staff' | 'principal' | 'cashier' =
      selectedRoleForUser[targetUser.uid] ||
      (targetUser.role === 'principal' || targetUser.role === 'cashier'
        ? targetUser.role
        : 'staff');
    const chosenId = selectedEmpForUser[targetUser.uid] || targetUser.employeeId || '';
    const employee = chosenId ? employeeMap.get(chosenId) || null : null;

    setVerifyingUid(targetUser.uid);
    try {
      await verifyStaffAccount({
        targetUser,
        status: 'approved',
        role: nextRole,
        employee: employee || undefined,
      });
      const roleLabel =
        nextRole === 'principal'
          ? 'Kepala Sekolah'
          : nextRole === 'cashier'
          ? 'TU / Kasir'
          : 'Guru / Karyawan';
      showToast(`Hak akses ${targetUser.name} diperbarui menjadi ${roleLabel}.`);
    } catch (err) {
      console.error('Update staff role error:', err);
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui peran akun.', 'error');
    } finally {
      setVerifyingUid(null);
    }
  };

  const handleRejectStaff = async (targetUser: UserProfile) => {
    setVerifyingUid(targetUser.uid);
    try {
      await verifyStaffAccount({
        targetUser,
        status: 'rejected',
      });
      showToast(`Permintaan verifikasi ${targetUser.name} ditolak.`);
    } catch (err) {
      console.error('Reject staff error:', err);
      showToast(err instanceof Error ? err.message : 'Gagal menolak akun GTK.', 'error');
    } finally {
      setVerifyingUid(null);
    }
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'ringkasan', label: 'Ringkasan Real-Time', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'pembayaran', label: 'Pencatatan Pembayaran', icon: <Receipt className="w-4 h-4" /> },
    { id: 'siswa', label: 'Data Siswa & CSV', icon: <Users className="w-4 h-4" /> },
    { id: 'penggajian', label: 'Penggajian GTK', icon: <Briefcase className="w-4 h-4" /> },
    { id: 'verifikasi', label: 'Verifikasi Akun', icon: <UserCheck className="w-4 h-4" /> },
    { id: 'laporan', label: 'Laporan Bulanan', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'pengingat', label: 'Pengingat WhatsApp', icon: <MessageSquare className="w-4 h-4" /> },
  ];

  const reportEmailBody = [
    `Rekapitulasi Laporan Bulanan Otomatis ${SCHOOL_INFO.portalName} (${SCHOOL_INFO.schoolName})`,
    `Periode: ${formatMonthLabel(reportMonth)}`,
    ``,
    `• Total Tagihan: ${formatRupiah(reportStats.totalTarget)}`,
    `• Terkumpul (Lunas): ${formatRupiah(reportStats.totalCollected)} (${reportStats.paidCount} transaksi)`,
    `• Menunggu Verifikasi: ${formatRupiah(reportStats.totalPending)}`,
    `• Tunggakan (Belum Lunas): ${formatRupiah(reportStats.totalUnpaid)} (${reportStats.unpaidCount} tagihan)`,
    `• Tingkat Kolektibilitas: ${reportStats.rate}%`,
    ``,
    `Diketahui oleh: Kasir (${SCHOOL_INFO.signatories.kasir.name}), Bendahara (${SCHOOL_INFO.signatories.bendahara.name}), Kepala Sekolah (${SCHOOL_INFO.signatories.kepalaSekolah.name}).`,
  ].join('\n');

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
            <div className="text-xs text-slate-500 mt-0.5 truncate">Panel Admin Tata Usaha</div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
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
                {item.id === 'pembayaran' && overallStats.pendingCount > 0 && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      active ? 'text-emerald-100' : 'text-amber-700'
                    }`}
                  >
                    {overallStats.pendingCount}
                  </span>
                )}
                {item.id === 'verifikasi' && pendingUserCount > 0 && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      active ? 'text-emerald-100' : 'text-amber-700'
                    }`}
                  >
                    {pendingUserCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <div className="font-semibold text-slate-900">{SCHOOL_INFO.schoolName}</div>
          <div className="text-[11px] leading-relaxed text-slate-500">{SCHOOL_INFO.address}</div>
          <div className="text-[11px] font-mono text-slate-500">Telp. {SCHOOL_INFO.phone}</div>
          <div className="truncate pt-1 border-t border-slate-100">{firebaseUser?.email}</div>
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
                <span className="font-bold text-slate-900 truncate">{SCHOOL_INFO.portalName} Admin</span>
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

      {/* Main Content Area */}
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
                SIABOGO / Admin Keuangan Sekolah
              </div>
              <h1 className="text-base font-semibold text-slate-900 truncate">
                {navItems.find((n) => n.id === activeTab)?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-slate-600">
              {userProfile?.name || 'Admin'}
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
                <X
                  className={`w-4 h-4 ${
                    toast.type === 'error' ? 'text-red-700' : 'text-emerald-700'
                  }`}
                />
              </button>
            </div>
          )}

          {/* TAB 1: RINGKASAN REAL-TIME */}
          {activeTab === 'ringkasan' && (
            <>
              {!loadingData && students.length === 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Mulai Kelola Administrasi SIABOGO
                    </h2>
                    <p className="text-xs text-slate-600 mt-1 max-w-2xl">
                      Database masih kosong. Anda dapat mengunggah file CSV data siswa, menambah
                      siswa secara manual, atau memuat data contoh untuk melihat simulasi tagihan,
                      Virtual Account, dan kwitansi PDF.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setCsvModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload CSV Siswa
                    </button>
                    <button
                      type="button"
                      onClick={handleSeedDemo}
                      disabled={seeding}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                    >
                      <Database className="w-3.5 h-3.5" />
                      {seeding ? 'Memuat...' : 'Muat Data Contoh'}
                    </button>
                  </div>
                </div>
              )}

              {/* 4 KPI Strip */}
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
                  <div className="text-xs text-slate-500">Siswa &amp; Akun Tersinkron</div>
                  <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
                    {students.length} Siswa
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {overallStats.linkedParents} akun orang tua terhubung
                  </div>
                </div>
              </div>

              {/* Trend Chart + Category Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
                  <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        Tren Realisasi Pembayaran 6 Bulan Terakhir
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Perbandingan total tagihan (abu-abu) terhadap penerimaan lunas (hijau)
                      </p>
                    </div>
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
                      Pemantauan langsung berdasarkan kode Virtual Account
                    </p>
                  </div>

                  <div className="space-y-4">
                    {categoryBreakdown.map((cat) => (
                      <div key={cat.type} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900">{cat.type}</span>
                          <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                            {cat.pct}%
                          </span>
                        </div>
                        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${cat.pct}%` }}
                            className="h-full bg-emerald-700 rounded-full"
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                          <span>Terkumpul: {formatRupiah(cat.collected)}</span>
                          <span>{cat.unpaidCount} belum lunas</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Pending Verification Quick Table */}
              {overallStats.pendingCount > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Konfirmasi Pembayaran Menunggu Verifikasi
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setPayStatusFilter('Menunggu Verifikasi');
                        setActiveTab('pembayaran');
                      }}
                      className="text-xs font-medium text-emerald-700 hover:underline"
                    >
                      Lihat Semua
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                        <tr>
                          <th className="py-2.5 px-4">Siswa</th>
                          <th className="py-2.5 px-4">Jenis &amp; Periode</th>
                          <th className="py-2.5 px-4">VA / Metode</th>
                          <th className="py-2.5 px-4 text-right">Nominal</th>
                          <th className="py-2.5 px-4 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {payments
                          .filter((p) => p.status === 'Menunggu Verifikasi')
                          .slice(0, 5)
                          .map((p) => (
                            <tr key={p.id}>
                              <td className="py-2.5 px-4 font-medium text-slate-900">
                                {p.studentName} · <span className="font-mono text-xs">{p.nis}</span>
                              </td>
                              <td className="py-2.5 px-4 text-xs text-slate-600">
                                {p.paymentType} · {p.period}
                              </td>
                              <td className="py-2.5 px-4 text-xs font-mono text-slate-600">
                                {p.virtualAccount}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                                {formatRupiah(p.amount)}
                              </td>
                              <td className="py-2.5 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleMarkPaid(p)}
                                  className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                                >
                                  Verifikasi Lunas
                                </button>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}

          {/* TAB 2: PENCATATAN PEMBAYARAN */}
          {activeTab === 'pembayaran' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={paySearch}
                      onChange={(e) => setPaySearch(e.target.value)}
                      placeholder="Cari siswa, NIS, VA, kwitansi..."
                      className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-56"
                    />
                  </div>
                  <select
                    value={payStatusFilter}
                    onChange={(e) =>
                      setPayStatusFilter(e.target.value as 'Semua' | PaymentStatus)
                    }
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="Semua">Semua Status</option>
                    <option value="Belum Lunas">Belum Lunas</option>
                    <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                    <option value="Lunas">Lunas</option>
                  </select>
                  <select
                    value={payTypeFilter}
                    onChange={(e) =>
                      setPayTypeFilter(e.target.value as 'Semua' | PaymentType)
                    }
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="Semua">Semua Jenis</option>
                    {PAYMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <select
                    value={payMonthFilter}
                    onChange={(e) => setPayMonthFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="Semua">Semua Bulan</option>
                    {getRecentMonthKeys(12).map((mk) => (
                      <option key={mk} value={mk}>
                        {formatMonthLabel(mk)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setBulkBillOpen(true)}
                    disabled={students.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Tagihan Massal
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentModalOpen(true)}
                    disabled={students.length === 0}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Catat Pembayaran
                  </button>
                </div>
              </div>

              {filteredPayments.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Tidak ada catatan pembayaran yang sesuai dengan filter saat ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                        <th className="py-3 px-4">Siswa</th>
                        <th className="py-3 px-4">Jenis &amp; Periode</th>
                        <th className="py-3 px-4">Virtual Account</th>
                        <th className="py-3 px-4 text-right">Nominal</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {filteredPayments.map((p) => {
                        const student = studentMap.get(p.studentId);
                        const parentWa = student?.parentWa || '';
                        const parentEmail = student?.parentEmail || '';
                        const waUrl =
                          p.status === 'Lunas'
                            ? buildWaLink(parentWa, buildWaReceiptMessage(p, student?.parentName))
                            : buildWaLink(parentWa, buildWaReminderMessage(p, student?.parentName));

                        return (
                          <tr key={p.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900 text-sm">
                                {p.studentName}
                              </div>
                              <div className="text-slate-500 font-mono mt-0.5">
                                NIS {p.nis} · Kelas {p.className}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-900">{p.paymentType}</div>
                              <div className="text-slate-500 mt-0.5">{p.period}</div>
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-700 tabular-nums">
                              {p.virtualAccount}
                              {p.receiptNumber && (
                                <div className="text-[11px] text-emerald-700 mt-0.5">
                                  {p.receiptNumber}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 text-sm tabular-nums">
                              {formatRupiah(p.amount)}
                            </td>
                            <td className="py-3 px-4">{renderStatus(p.status)}</td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {p.status !== 'Lunas' && (
                                  <button
                                    type="button"
                                    onClick={() => handleMarkPaid(p)}
                                    className="px-2.5 py-1.5 font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                                  >
                                    Verifikasi Lunas
                                  </button>
                                )}

                                {p.status === 'Lunas' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => setReceiptPayment(p)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      Kwitansi
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void runPdfDownload(() => downloadReceiptPdf(p, student))}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-emerald-800 bg-emerald-50 border border-emerald-700/30 rounded-lg hover:bg-emerald-100/70 whitespace-nowrap"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      PDF
                                    </button>
                                  </>
                                )}

                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => void markReminderSent(p.id).catch(console.error)}
                                  title={
                                    parentWa
                                      ? `Kirim WhatsApp ke ${parentWa}`
                                      : 'Kirim via WhatsApp'
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                                >
                                  <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
                                  WA
                                </a>

                                {parentEmail && (
                                  <a
                                    href={buildMailtoLink(
                                      parentEmail,
                                      `[${SCHOOL_INFO.portalName}] Info Pembayaran ${p.studentName} - ${p.paymentType}`,
                                      p.status === 'Lunas'
                                        ? buildWaReceiptMessage(p, student?.parentName)
                                        : buildWaReminderMessage(p, student?.parentName)
                                    )}
                                    title={`Kirim Email ke ${parentEmail}`}
                                    className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-300 rounded-lg"
                                  >
                                    <Mail className="w-3.5 h-3.5" />
                                  </a>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDelete({
                                      kind: 'payment',
                                      id: p.id,
                                      label: `${p.paymentType} · ${p.studentName} (${p.period})`,
                                    })
                                  }
                                  title="Hapus Transaksi"
                                  className="p-1.5 text-slate-400 hover:text-red-700 rounded-lg"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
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
          )}

          {/* TAB 3: DATA SISWA & UPLOAD CSV */}
          {activeTab === 'siswa' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Cari nama siswa, NIS, kelas, orang tua..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-64"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isSuperAdmin && (
                    <button
                      type="button"
                      disabled={students.length === 0}
                      onClick={() => setBulkDeleteStudentsOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100/70 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus Masal
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCsvModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload CSV Siswa
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingStudent(null);
                      setStudentModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Siswa
                  </button>
                </div>
              </div>

              {isSuperAdmin && activeSelectedStudentIds.length > 0 && (
                <div className="px-5 py-3 bg-red-50/70 border-b border-red-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="font-semibold text-red-900">
                    {activeSelectedStudentIds.length} siswa dipilih untuk tindakan masal
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedStudentIds([])}
                      className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      Batal Pilih
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkDeleteStudentsOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus Terpilih ({activeSelectedStudentIds.length})
                    </button>
                  </div>
                </div>
              )}

              {filteredStudents.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <div className="text-sm font-semibold text-slate-900">
                    Belum ada data siswa
                  </div>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Tambahkan data siswa beserta nomor Virtual Account masing-masing jenis
                    pembayaran melalui unggah CSV atau tambah manual.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                        {isSuperAdmin && (
                          <th className="py-3 px-4 w-10">
                            <input
                              type="checkbox"
                              checked={allFilteredSelected}
                              onChange={toggleSelectAllFilteredStudents}
                              aria-label="Pilih semua siswa tampil"
                              className="rounded border-slate-300 text-emerald-700"
                            />
                          </th>
                        )}
                        <th className="py-3 px-4">Siswa</th>
                        <th className="py-3 px-4">Virtual Account (SPP / Kegiatan / Ekskul)</th>
                        <th className="py-3 px-4">Orang Tua &amp; Kontak WA</th>
                        <th className="py-3 px-4">Sinkronisasi Akun Google</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {filteredStudents.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          {isSuperAdmin && (
                            <td className="py-3 px-4">
                              <input
                                type="checkbox"
                                checked={activeSelectedStudentIds.includes(s.id)}
                                onChange={() => toggleStudentSelection(s.id)}
                                aria-label={`Pilih ${s.name}`}
                                className="rounded border-slate-300 text-emerald-700"
                              />
                            </td>
                          )}
                          <td className="py-3 px-4">
                            <div className="font-semibold text-sm text-slate-900">{s.name}</div>
                            <div className="text-slate-500 font-mono mt-0.5">
                              NIS {s.nis} · Kelas {s.className}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums space-y-0.5 text-[11px]">
                            <div>
                              <span className="text-slate-500">SPP:</span> {s.vaSpp}
                            </div>
                            <div>
                              <span className="text-slate-500">KEG:</span> {s.vaKegiatan}
                            </div>
                            <div>
                              <span className="text-slate-500">EKS:</span> {s.vaEkskul}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">
                              {s.parentName || 'Belum diisi'}
                            </div>
                            <div className="font-mono text-slate-500 mt-0.5">
                              {s.parentWa || '-'}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            {s.parentUid ? (
                              <div>
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Terhubung Otomatis
                                </span>
                                <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                                  {s.parentEmail}
                                </div>
                              </div>
                            ) : (
                              <div>
                                <span className="text-amber-700 font-medium">
                                  Menunggu Registrasi Orang Tua
                                </span>
                                {s.parentEmail && (
                                  <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                                    Pra-daftar: {s.parentEmail}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStudent(s);
                                  setStudentModalOpen(true);
                                }}
                                title="Edit Siswa"
                                className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-300 rounded-lg"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDelete({
                                    kind: 'student',
                                    id: s.id,
                                    label: `${s.name} (NIS ${s.nis})`,
                                    parentUid: s.parentUid,
                                  })
                                }
                                title="Hapus Siswa"
                                className="p-1.5 text-slate-400 hover:text-red-700 border border-slate-300 rounded-lg"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
          )}

          {/* TAB 4: LAPORAN BULANAN OTOMATIS */}
          {activeTab === 'laporan' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Sistem Pelaporan Bulanan Otomatis (Real-Time)
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Rekonsiliasi pemasukan, tunggakan, dan tingkat kolektibilitas per bulan untuk
                      evaluasi Bendahara dan Kepala Sekolah.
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

                {/* Monthly Metrics */}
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

                {/* Breakdown table */}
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

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
                  <div className="text-xs text-slate-500">
                    Arsipkan hasil rekonsiliasi bulan ini atau kirim ringkasan via email ke
                    Bendahara ({settings.reportRecipientEmail}).
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleArchiveAndSendReport}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                      Arsipkan Snapshot Bulan Ini
                    </button>
                    <a
                      href={buildMailtoLink(
                        settings.reportRecipientEmail || SCHOOL_INFO.adminEmail,
                        `Laporan Bulanan Otomatis SIABOGO — ${formatMonthLabel(reportMonth)}`,
                        reportEmailBody
                      )}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Kirim Rekap via Email
                    </a>
                  </div>
                </div>
              </div>

              {/* Automation Settings & Archived Snapshots */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleSaveSettings}
                  className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Jadwal Pelaporan &amp; Pengingat Otomatis
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Konfigurasi tanggal tutup buku laporan bulanan dan jadwal pengingat WA.
                    </p>
                  </div>

                  <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.autoReportEnabled}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, autoReportEnabled: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-emerald-700"
                    />
                    <span>Aktifkan rekap laporan bulanan otomatis</span>
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Tanggal Tutup Buku
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        value={settings.closingDay}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            closingDay: Math.min(31, Math.max(1, Number(e.target.value) || 1)),
                          }))
                        }
                        className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Tanggal Pengingat WA
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        value={settings.reminderDayOfMonth}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            reminderDayOfMonth: Math.min(
                              31,
                              Math.max(1, Number(e.target.value) || 1)
                            ),
                          }))
                        }
                        className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Email Penerima Laporan
                    </label>
                    <input
                      type="email"
                      value={settings.reportRecipientEmail}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, reportRecipientEmail: e.target.value }))
                      }
                      className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Tahun Ajaran Aktif
                    </label>
                    <input
                      type="text"
                      value={settings.academicYear}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, academicYear: e.target.value }))
                      }
                      className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                  >
                    {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}
                  </button>
                </form>

                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Riwayat Arsip Laporan Bulanan
                    </h3>
                  </div>
                  {reports.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Belum ada snapshot laporan bulanan yang diarsipkan.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <tr>
                            <th className="py-2.5 px-4">Periode</th>
                            <th className="py-2.5 px-4 text-right">Terkumpul</th>
                            <th className="py-2.5 px-4 text-right">Tunggakan</th>
                            <th className="py-2.5 px-4">Penerima Email</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {reports.map((r) => (
                            <tr key={r.id}>
                              <td className="py-2.5 px-4 font-semibold text-slate-900">
                                {r.monthLabel}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono text-emerald-700 tabular-nums">
                                {formatRupiah(r.totalCollected)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono text-red-700 tabular-nums">
                                {formatRupiah(r.totalUnpaid)}
                              </td>
                              <td className="py-2.5 px-4 font-mono text-slate-500">
                                {r.sentToEmail}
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

          {/* TAB 5: PENGINGAT WHATSAPP */}
          {activeTab === 'pengingat' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Antrean Pengingat Tagihan via WhatsApp &amp; Email
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Daftar seluruh tagihan berstatus Belum Lunas. Klik Kirim WhatsApp untuk
                    membuka pesan otomatis lengkap dengan nomor Virtual Account masing-masing siswa.
                  </p>
                </div>
                <div className="text-xs font-mono font-semibold text-red-700 tabular-nums shrink-0">
                  {unpaidQueue.length} Tagihan Belum Lunas
                </div>
              </div>

              {unpaidQueue.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Seluruh tagihan siswa sudah lunas atau sedang dalam verifikasi.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {unpaidQueue.map((p) => {
                    const student = studentMap.get(p.studentId);
                    const waNum = student?.parentWa || '';
                    const email = student?.parentEmail || '';
                    const msg = buildWaReminderMessage(p, student?.parentName);
                    const waUrl = buildWaLink(waNum, msg);

                    return (
                      <div
                        key={p.id}
                        className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/50"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">
                              {p.studentName}
                            </span>
                            <span className="text-xs text-slate-500 font-mono">
                              NIS {p.nis} · Kelas {p.className}
                            </span>
                          </div>
                          <div className="text-xs text-slate-700">
                            {p.paymentType} ({p.period}) ·{' '}
                            <span className="font-mono font-semibold text-slate-900">
                              {formatRupiah(p.amount)}
                            </span>{' '}
                            · VA <span className="font-mono">{p.virtualAccount}</span>
                          </div>
                          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-3">
                            <span>
                              Orang Tua: {student?.parentName || 'Belum terhubung'} · WA:{' '}
                              <span className="font-mono">{waNum || '-'}</span>
                            </span>
                            {p.lastReminderAt && (
                              <span className="text-emerald-700">
                                Terakhir diingatkan: {formatDateTimeId(p.lastReminderAt)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(p.id, msg)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                          >
                            {copiedId === p.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                                Tersalin
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Salin Pesan
                              </>
                            )}
                          </button>

                          {email && (
                            <a
                              href={buildMailtoLink(
                                email,
                                `[${SCHOOL_INFO.portalName}] Pengingat Tagihan ${p.paymentType} - ${p.studentName}`,
                                msg
                              )}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                            >
                              <Mail className="w-3.5 h-3.5" />
                              Email
                            </a>
                          )}

                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => void markReminderSent(p.id).catch(console.error)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Kirim WhatsApp
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 6: PENGGAJIAN GTK & KEPALA SEKOLAH */}
          {activeTab === 'penggajian' && (
            <div className="space-y-6">
              {employees.length === 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Mulai Kelola Penggajian Tenaga Pendidik &amp; Kependidikan
                    </h2>
                    <p className="text-xs text-slate-600 mt-1 max-w-2xl">
                      Belum ada data pegawai GTK / Karyawan / Kepala Sekolah. Anda dapat menambah
                      pegawai secara manual atau memuat 5 data contoh pegawai beserta slip gaji
                      bulan berjalan.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canUploadPayrollExcel && (
                      <button
                        type="button"
                        onClick={() => setPayrollExcelModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-700/30 rounded-lg hover:bg-emerald-100/70 whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Upload Excel Gaji
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingEmployee(null);
                        setEmployeeModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Pegawai
                    </button>
                    <button
                      type="button"
                      onClick={handleSeedPayrollDemo}
                      disabled={seedingPayroll}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                    >
                      <Database className="w-3.5 h-3.5" />
                      {seedingPayroll ? 'Memuat...' : 'Muat Data Contoh Pegawai'}
                    </button>
                  </div>
                </div>
              )}

              {/* 4 KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">
                    Total Gaji Bersih ({formatMonthLabel(payrollMonthFilter)})
                  </div>
                  <div className="text-xl font-bold font-mono text-emerald-700 tabular-nums mt-1.5">
                    {formatRupiah(payrollStats.totalNet)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {payrollStats.paidCount}/{monthlyPayrolls.length} slip dibayarkan
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Total Gaji Kotor</div>
                  <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
                    {formatRupiah(payrollStats.totalGross)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">Gaji pokok + seluruh tunjangan</div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Total Potongan Pengurang</div>
                  <div className="text-xl font-bold font-mono text-red-700 tabular-nums mt-1.5">
                    {formatRupiah(payrollStats.totalDeductions)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">BPJS, dansos, tabungan, kasbon</div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Pegawai GTK Terdaftar</div>
                  <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
                    {payrollStats.activeEmployees} Aktif
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {employees.filter((e) => Boolean(e.userUid)).length} akun portal terhubung
                  </div>
                </div>
              </div>

              {/* Monthly Payroll Slips Card */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Daftar Slip Gaji Bulanan GTK &amp; Kepala Sekolah
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Terbitkan slip gaji massal, verifikasi pencairan, unduh PDF, atau kirim
                      notifikasi slip gaji via WhatsApp.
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
                      onClick={handleGenerateBulkPayrolls}
                      disabled={employees.length === 0 || generatingBulkPayroll}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      {generatingBulkPayroll ? 'Menerbitkan...' : 'Terbitkan Slip Massal'}
                    </button>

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
                      Rekap PDF
                    </button>

                    {canUploadPayrollExcel && (
                      <button
                        type="button"
                        onClick={() => setPayrollExcelModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-700/30 rounded-lg hover:bg-emerald-100/70 whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Upload Excel Gaji
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setEditingPayroll(null);
                        setPayrollModalOpen(true);
                      }}
                      disabled={employees.length === 0}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Buat Slip Gaji
                    </button>
                  </div>
                </div>

                {monthlyPayrolls.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Belum ada slip gaji untuk periode {formatMonthLabel(payrollMonthFilter)}. Klik
                    &ldquo;Terbitkan Slip Massal&rdquo; untuk membuat slip bagi seluruh pegawai
                    aktif.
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
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {monthlyPayrolls.map((pr) => {
                          const emp = employeeMap.get(pr.employeeId);
                          const waUrl = buildWaLink(
                            emp?.waNumber || '',
                            buildWaSalarySlipMessage(pr)
                          );
                          const totalDeduction = pr.totalDeduction;
                          return (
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
                                - {formatRupiah(totalDeduction)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-sm text-slate-900 tabular-nums">
                                {formatRupiah(pr.netSalary)}
                              </td>
                              <td className="py-3 px-4">
                                {pr.status === 'Dibayarkan' ? (
                                  <div>
                                    <span className="inline-flex items-center gap-1 font-medium text-emerald-700 whitespace-nowrap">
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      Dibayarkan
                                    </span>
                                    {pr.paidAt && (
                                      <div className="text-[11px] text-slate-500 mt-0.5">
                                        {formatDateId(pr.paidAt)}
                                      </div>
                                    )}
                                  </div>
                                ) : pr.status === 'Disetujui Bendahara' ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-sky-700 whitespace-nowrap">
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    Disetujui Bendahara
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-medium text-amber-700 whitespace-nowrap">
                                    <Clock className="w-3.5 h-3.5" />
                                    Draft (Menunggu Bendahara)
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  {pr.status !== 'Dibayarkan' && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await markPayrollPaid(pr);
                                          showToast(
                                            `Gaji ${pr.employeeName} ditandai sudah dibayarkan.`
                                          );
                                        } catch (err) {
                                          console.error('Mark payroll paid error:', err);
                                          showToast(
                                            err instanceof Error
                                              ? err.message
                                              : 'Gagal menandai slip gaji dibayarkan.',
                                            'error'
                                          );
                                        }
                                      }}
                                      className="px-2.5 py-1.5 font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                                    >
                                      Tandai Dibayarkan
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setSelectedSlip(pr)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    Slip
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void runPdfDownload(() => downloadSalarySlipPdf(pr))}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-emerald-800 bg-emerald-50 border border-emerald-700/30 rounded-lg hover:bg-emerald-100/70 whitespace-nowrap"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    PDF
                                  </button>
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
                                    WA
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingPayroll(pr);
                                      setPayrollModalOpen(true);
                                    }}
                                    title="Edit Slip Gaji"
                                    className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-300 rounded-lg"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmDelete({
                                        kind: 'payroll',
                                        id: pr.id,
                                        label: `Slip gaji ${pr.employeeName} (${pr.period})`,
                                      })
                                    }
                                    title="Hapus Slip Gaji"
                                    className="p-1.5 text-slate-400 hover:text-red-700 rounded-lg"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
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

              {/* Directory of Employees */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Master Data Tenaga Pendidik, Tenaga Kependidikan &amp; Kepala Sekolah
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Kelola komponen gaji tetap, nomor rekening transfer, dan tautan akun portal.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={employeeSearch}
                        onChange={(e) => setEmployeeSearch(e.target.value)}
                        placeholder="Cari nama, NIP, jabatan..."
                        className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-56"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingEmployee(null);
                        setEmployeeModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Pegawai
                    </button>
                  </div>
                </div>

                {filteredEmployees.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Belum ada data pegawai yang sesuai.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-3 px-4">Pegawai</th>
                          <th className="py-3 px-4">Kategori &amp; Jabatan</th>
                          <th className="py-3 px-4">Rekening &amp; Kontak</th>
                          <th className="py-3 px-4 text-right">Take-Home Pay Tetap</th>
                          <th className="py-3 px-4">Akun Portal</th>
                          <th className="py-3 px-4 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredEmployees.map((emp) => {
                          const netEst = getEmployeeNetEstimate(emp);
                          return (
                            <tr key={emp.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-4">
                                <div className="font-semibold text-sm text-slate-900">
                                  {emp.name}
                                </div>
                                <div className="font-mono text-slate-500 mt-0.5">
                                  NIP {emp.nip || '-'} · {emp.status}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-medium text-slate-900">{emp.position}</div>
                                <div className="text-slate-500 mt-0.5">{emp.category}</div>
                              </td>
                              <td className="py-3 px-4 font-mono">
                                <div className="text-slate-800">
                                  {emp.bankName || '-'} · {emp.bankAccount || '-'}
                                </div>
                                <div className="text-slate-500 mt-0.5">{emp.waNumber || '-'}</div>
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-800 tabular-nums">
                                {formatRupiah(netEst)}
                              </td>
                              <td className="py-3 px-4">
                                {emp.userUid ? (
                                  <div>
                                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      Terhubung
                                    </span>
                                    <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                                      {emp.email}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-slate-500">Belum terhubung akun</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingEmployee(emp);
                                      setEmployeeModalOpen(true);
                                    }}
                                    title="Edit Pegawai"
                                    className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-300 rounded-lg"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmDelete({
                                        kind: 'employee',
                                        id: emp.id,
                                        label: `${emp.name} (${emp.position})`,
                                        userUid: emp.userUid,
                                      })
                                    }
                                    title="Hapus Pegawai"
                                    className="p-1.5 text-slate-400 hover:text-red-700 border border-slate-300 rounded-lg"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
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

          {/* TAB 7: VERIFIKASI AKUN GTK & KEPALA SEKOLAH */}
          {activeTab === 'verifikasi' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Verifikasi Akun Guru / Karyawan &amp; Kepala Sekolah
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pendaftar dengan peran Guru / Karyawan atau Kepala Sekolah hanya dapat melihat
                    Slip Gaji setelah diverifikasi dan dihubungkan ke profil pegawainya oleh Admin.
                  </p>
                </div>
                <div className="text-xs font-mono font-semibold text-amber-700 tabular-nums shrink-0">
                  {pendingUserCount} Menunggu Persetujuan
                </div>
              </div>

              {staffUsers.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Belum ada pendaftar akun Guru / Karyawan atau Kepala Sekolah.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {staffUsers.map((u) => {
                    const matchedEmp =
                      selectedEmpForUser[u.uid] ||
                      u.employeeId ||
                      employees.find(
                        (e) =>
                          (u.nip && e.nip === u.nip) ||
                          e.name.toLowerCase() === u.name.toLowerCase()
                      )?.id ||
                      '';
                    const roleText =
                      u.role === 'principal'
                        ? 'Kepala Sekolah'
                        : u.role === 'treasurer'
                        ? 'Bendahara & Guru'
                        : u.role === 'cashier'
                        ? 'TU / Kasir'
                        : 'Guru / Karyawan';
                    const chosenRole: 'staff' | 'principal' | 'cashier' =
                      selectedRoleForUser[u.uid] ||
                      (u.role === 'principal' || u.role === 'cashier' ? u.role : 'staff');

                    return (
                      <div
                        key={u.uid}
                        className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/50"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">{u.name}</span>
                            <span className="text-xs text-slate-500">
                              · {roleText} ({u.requestedPosition || '-'})
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 font-mono">
                            {u.email} · WA {u.waNumber || '-'} · NIP {u.nip || '-'}
                          </div>
                          <div className="pt-1">
                            {u.verificationStatus === 'approved' ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                Terverifikasi &amp; Aktif (
                                {employeeMap.get(u.employeeId)?.name || u.employeeId || 'Terhubung'})
                              </span>
                            ) : u.verificationStatus === 'rejected' ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
                                <XCircle className="w-3.5 h-3.5" />
                                Ditolak
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                                <Clock className="w-3.5 h-3.5" />
                                Menunggu Verifikasi Admin
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {u.role !== 'treasurer' && (
                            <select
                              aria-label={`Pilih peran untuk ${u.name}`}
                              value={chosenRole}
                              onChange={(e) =>
                                setSelectedRoleForUser((prev) => ({
                                  ...prev,
                                  [u.uid]: e.target.value as 'staff' | 'principal' | 'cashier',
                                }))
                              }
                              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                            >
                              <option value="staff">Guru / Karyawan</option>
                              <option value="cashier">TU / Kasir (Ganda)</option>
                              <option value="principal">Kepala Sekolah</option>
                            </select>
                          )}

                          {u.verificationStatus === 'approved' && u.role !== 'treasurer' && (
                            <>
                              <select
                                value={matchedEmp}
                                onChange={(e) =>
                                  setSelectedEmpForUser((prev) => ({
                                    ...prev,
                                    [u.uid]: e.target.value,
                                  }))
                                }
                                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg max-w-[200px]"
                              >
                                <option value="">-- Pegawai Tertaut --</option>
                                {employees.map((emp) => (
                                  <option key={emp.id} value={emp.id}>
                                    {emp.name}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={
                                  verifyingUid === u.uid ||
                                  (chosenRole === u.role &&
                                    (selectedEmpForUser[u.uid] || u.employeeId) === u.employeeId)
                                }
                                onClick={() => handleUpdateStaffRole(u)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-50 rounded-lg whitespace-nowrap"
                              >
                                Simpan Peran
                              </button>
                            </>
                          )}

                          {u.verificationStatus !== 'approved' && (
                            <>
                              <select
                                value={matchedEmp}
                                onChange={(e) =>
                                  setSelectedEmpForUser((prev) => ({
                                    ...prev,
                                    [u.uid]: e.target.value,
                                  }))
                                }
                                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg max-w-xs"
                              >
                                <option value="">
                                  + Buat Profil Pegawai Baru dari Data Pendaftar
                                </option>
                                {employees.map((emp) => (
                                  <option key={emp.id} value={emp.id}>
                                    {emp.name} · {emp.position}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                disabled={verifyingUid === u.uid}
                                onClick={() => handleApproveStaff(u)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {verifyingUid === u.uid
                                  ? 'Memproses...'
                                  : matchedEmp
                                  ? 'Setujui & Hubungkan'
                                  : 'Buat Profil & Setujui'}
                              </button>

                              {u.verificationStatus === 'pending' && (
                                <button
                                  type="button"
                                  disabled={verifyingUid === u.uid}
                                  onClick={() => handleRejectStaff(u)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 border border-red-300 rounded-lg hover:bg-red-50 disabled:opacity-50 whitespace-nowrap"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Tolak
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      <ReceiptModal
        payment={receiptPayment}
        student={receiptPayment ? studentMap.get(receiptPayment.studentId) || null : null}
        onClose={() => setReceiptPayment(null)}
      />

      <SalarySlipModal payroll={selectedSlip} onClose={() => setSelectedSlip(null)} />

      {studentModalOpen && (
        <StudentFormModal
          key={editingStudent?.id || 'new-student'}
          isOpen={studentModalOpen}
          editingStudent={editingStudent}
          onClose={() => {
            setStudentModalOpen(false);
            setEditingStudent(null);
          }}
          onSuccess={(msg) => showToast(msg)}
        />
      )}

      {csvModalOpen && (
        <CsvUploadModal
          isOpen={csvModalOpen}
          onClose={() => setCsvModalOpen(false)}
          onSuccess={(count) => showToast(`${count} data siswa berhasil diimpor dari CSV.`)}
        />
      )}

      {paymentModalOpen && (
        <PaymentFormModal
          isOpen={paymentModalOpen}
          students={students}
          employees={employees}
          cashierUsers={userAccounts}
          onClose={() => setPaymentModalOpen(false)}
          onSuccess={(msg) => showToast(msg)}
        />
      )}

      {bulkBillOpen && (
        <BulkBillModal
          isOpen={bulkBillOpen}
          students={students}
          existingPayments={payments}
          onClose={() => setBulkBillOpen(false)}
          onSuccess={(count) => showToast(`${count} tagihan baru berhasil diterbitkan.`)}
        />
      )}

      {bulkDeleteStudentsOpen && isSuperAdmin && (
        <BulkDeleteStudentsModal
          key={`bulk-del-${activeSelectedStudentIds.length}-${students.length}`}
          isOpen={bulkDeleteStudentsOpen}
          isSuperAdmin={isSuperAdmin}
          students={students}
          selectedStudents={selectedStudentObjects}
          payments={payments}
          existingUserUids={existingUserUids}
          onClose={() => setBulkDeleteStudentsOpen(false)}
          onSuccess={({ deletedStudents, deletedPayments }) => {
            setSelectedStudentIds([]);
            const paymentText =
              deletedPayments > 0 ? ` dan ${deletedPayments} tagihan terkait` : '';
            showToast(`${deletedStudents} data siswa${paymentText} berhasil dihapus.`);
          }}
        />
      )}

      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-700" />
                <h3 className="text-base font-semibold text-slate-900">Konfirmasi Hapus Data</h3>
              </div>
              <button
                type="button"
                disabled={deletingSingle}
                onClick={() => setConfirmDelete(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 text-xs text-slate-600 space-y-2">
              <p>Apakah Anda yakin ingin menghapus data berikut secara permanen?</p>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-900">
                {confirmDelete.label}
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingSingle}
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingSingle}
                onClick={handleConfirmSingleDelete}
                className="px-4 py-2 text-xs font-medium text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg"
              >
                {deletingSingle ? 'Menghapus...' : 'Ya, Hapus Data'}
              </button>
            </div>
          </div>
        </div>
      )}

      {employeeModalOpen && (
        <EmployeeFormModal
          key={editingEmployee?.id || 'new-employee'}
          isOpen={employeeModalOpen}
          editingEmployee={editingEmployee}
          onClose={() => {
            setEmployeeModalOpen(false);
            setEditingEmployee(null);
          }}
          onSuccess={(msg) => showToast(msg)}
        />
      )}

      {payrollModalOpen && (
        <PayrollFormModal
          key={editingPayroll?.id || 'new-payroll'}
          isOpen={payrollModalOpen}
          employees={employees}
          editingPayroll={editingPayroll}
          onClose={() => {
            setPayrollModalOpen(false);
            setEditingPayroll(null);
          }}
          onSuccess={(msg) => showToast(msg)}
        />
      )}

      {payrollExcelModalOpen && canUploadPayrollExcel && (
        <PayrollExcelUploadModal
          isOpen={payrollExcelModalOpen}
          canAccess={canUploadPayrollExcel}
          isSuperAdmin={isSuperAdmin}
          defaultMonthKey={payrollMonthFilter}
          employees={employees}
          existingPayrolls={payrolls}
          onClose={() => setPayrollExcelModalOpen(false)}
          onSuccess={({ importedCount, newEmployeesCount, updatedSlipsCount }) => {
            const parts: string[] = [`${importedCount} slip gaji berhasil diimpor dari Excel`];
            if (newEmployeesCount > 0) {
              parts.push(`${newEmployeesCount} profil pegawai baru dibuat otomatis`);
            }
            if (updatedSlipsCount > 0) {
              parts.push(`${updatedSlipsCount} slip diperbarui`);
            }
            showToast(`${parts.join(' · ')}.`);
          }}
        />
      )}
    </div>
  );
}
