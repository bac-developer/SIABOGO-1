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
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  UserCog,
  X,
} from 'lucide-react';
import { db } from '@/lib/firebase';
import { useAuth } from './AuthContext';
import {
  PAYMENT_TYPES,
  PaymentRecord,
  PaymentType,
  SCHOOL_INFO,
  VA_PREFIXES,
} from '@/lib/types';
import {
  formatDateId,
  formatRupiah,
} from '@/lib/format';
import { parentConfirmPayment } from '@/lib/firestoreService';
import { downloadReceiptPdf } from '@/lib/pdf';
import { ReceiptModal } from './ReceiptModal';

type ParentTab = 'ringkasan' | 'va' | 'riwayat' | 'profil';

export function ParentDashboard() {
  const {
    firebaseUser,
    userProfile,
    linkedStudent,
    authReady,
    signOutUser,
    updateParentContact,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<ParentTab>('ringkasan');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(true);

  const [copiedVa, setCopiedVa] = useState<string | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<PaymentRecord | null>(null);

  // Confirm transfer modal state
  const [confirmTarget, setConfirmTarget] = useState<PaymentRecord | null>(null);
  const [confirmMethod, setConfirmMethod] = useState('Transfer Virtual Account');
  const [confirmNotes, setConfirmNotes] = useState('');
  const [submittingConfirm, setSubmittingConfirm] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // History filters
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'Semua' | PaymentType>('Semua');
  const [historySearch, setHistorySearch] = useState('');

  // Profile form draft state (falls back to live userProfile)
  const [draftParentName, setDraftParentName] = useState<string | null>(null);
  const [draftParentWa, setDraftParentWa] = useState<string | null>(null);
  const editParentName = draftParentName ?? userProfile?.name ?? '';
  const editParentWa = draftParentWa ?? userProfile?.waNumber ?? '';
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<{
    msg: string;
    type: 'success' | 'error';
  } | null>(null);

  const studentId = linkedStudent?.id || '';

  useEffect(() => {
    if (!authReady || !firebaseUser || !studentId) return;

    const q = query(
      collection(db, 'payments'),
      where('studentId', '==', studentId),
      limit(150)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: PaymentRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PaymentRecord, 'id'>),
        }));
        list.sort((a, b) => (b.monthKey || '').localeCompare(a.monthKey || ''));
        setPayments(list);
        setLoadingPayments(false);
      },
      (err) => {
        console.error('Parent payments snapshot error:', err);
        setLoadingPayments(false);
        setActionError('Gagal memuat data tagihan siswa. Silakan muat ulang halaman.');
      }
    );

    return unsubscribe;
  }, [authReady, firebaseUser, studentId]);

  const stats = useMemo(() => {
    const unpaid = payments.filter((p) => p.status === 'Belum Lunas');
    const pending = payments.filter((p) => p.status === 'Menunggu Verifikasi');
    const paid = payments.filter((p) => p.status === 'Lunas');

    return {
      unpaidCount: unpaid.length,
      unpaidAmount: unpaid.reduce((sum, p) => sum + p.amount, 0),
      pendingCount: pending.length,
      pendingAmount: pending.reduce((sum, p) => sum + p.amount, 0),
      paidCount: paid.length,
      paidAmount: paid.reduce((sum, p) => sum + p.amount, 0),
    };
  }, [payments]);

  const activeBills = useMemo(
    () => payments.filter((p) => p.status !== 'Lunas'),
    [payments]
  );

  const paidHistory = useMemo(() => {
    return payments.filter((p) => {
      if (p.status !== 'Lunas') return false;
      if (historyTypeFilter !== 'Semua' && p.paymentType !== historyTypeFilter) return false;
      if (historySearch.trim()) {
        const q = historySearch.toLowerCase();
        return (
          p.period.toLowerCase().includes(q) ||
          p.receiptNumber.toLowerCase().includes(q) ||
          p.paymentType.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [payments, historyTypeFilter, historySearch]);

  const handleCopyVa = (va: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(va).catch(console.error);
      setCopiedVa(va);
      setTimeout(() => setCopiedVa(null), 2000);
    }
  };

  const handleDownloadPdf = async (payment: PaymentRecord) => {
    setActionError(null);
    try {
      await downloadReceiptPdf(payment, linkedStudent);
    } catch (err) {
      console.error('Receipt PDF error:', err);
      setActionError(err instanceof Error ? err.message : 'Gagal mengunduh kwitansi PDF.');
    }
  };

  const handleConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTarget) return;
    setSubmittingConfirm(true);
    setConfirmError(null);
    try {
      await parentConfirmPayment({
        payment: confirmTarget,
        paymentMethod: confirmMethod,
        notes: confirmNotes,
      });
      setConfirmTarget(null);
      setConfirmNotes('');
    } catch (err) {
      console.error('Confirm payment error:', err);
      setConfirmError(
        err instanceof Error ? err.message : 'Gagal mengirim konfirmasi pembayaran.'
      );
    } finally {
      setSubmittingConfirm(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice(null);
    try {
      await updateParentContact({
        parentName: editParentName,
        parentWa: editParentWa,
      });
      setProfileNotice({
        msg: 'Data kontak orang tua berhasil diperbarui dan tersinkronisasi.',
        type: 'success',
      });
    } catch (err) {
      setProfileNotice({
        msg: err instanceof Error ? err.message : 'Gagal memperbarui profil.',
        type: 'error',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const navItems: Array<{ id: ParentTab; label: string; icon: React.ReactNode }> = [
    { id: 'ringkasan', label: 'Ringkasan & Tagihan', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'va', label: 'Virtual Account', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'riwayat', label: 'Riwayat & Kwitansi', icon: <History className="w-4 h-4" /> },
    { id: 'profil', label: 'Profil & Notifikasi', icon: <UserCog className="w-4 h-4" /> },
  ];

  const renderStatus = (status: PaymentRecord['status']) => {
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
            <div className="text-xs text-slate-500 mt-0.5 truncate">Portal Orang Tua Siswa</div>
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
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-600 space-y-2">
          <div>
            <div className="font-semibold text-slate-900 truncate">
              {linkedStudent?.name || userProfile?.studentName}
            </div>
            <div className="text-slate-500 mt-0.5 font-mono">
              NIS {linkedStudent?.nis || '-'} · Kelas {linkedStudent?.className || '-'}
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
                <span className="font-bold text-slate-900 truncate">{SCHOOL_INFO.portalName}</span>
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
                {SCHOOL_INFO.schoolName} / Orang Tua
              </div>
              <h1 className="text-base font-semibold text-slate-900 truncate">
                {navItems.find((n) => n.id === activeTab)?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-600 truncate max-w-[200px]">
              {userProfile?.name}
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

          {/* Student Identity Summary Banner */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500">Data Siswa Terhubung (Real-Time)</div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">
                {linkedStudent?.name || userProfile?.studentName || 'Memuat data siswa...'}
              </div>
              <div className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-2">
                <span className="font-mono">NIS: {linkedStudent?.nis || '-'}</span>
                <span aria-hidden="true">·</span>
                <span>Kelas {linkedStudent?.className || '-'}</span>
                <span aria-hidden="true">·</span>
                <span>Orang Tua: {linkedStudent?.parentName || userProfile?.name}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('va')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-700/30 rounded-lg hover:bg-emerald-100/70 transition-colors whitespace-nowrap shrink-0"
            >
              <CreditCard className="w-4 h-4" />
              Lihat Nomor Virtual Account
            </button>
          </div>

          {activeTab === 'ringkasan' && (
            <>
              {/* 4-column KPI strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Tagihan Belum Lunas</div>
                  <div className="text-2xl font-bold font-mono text-red-700 tabular-nums mt-1.5">
                    {formatRupiah(stats.unpaidAmount)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {stats.unpaidCount} item tagihan aktif
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Menunggu Verifikasi</div>
                  <div className="text-2xl font-bold font-mono text-amber-700 tabular-nums mt-1.5">
                    {formatRupiah(stats.pendingAmount)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {stats.pendingCount} konfirmasi diproses
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Total Sudah Dibayar</div>
                  <div className="text-2xl font-bold font-mono text-emerald-700 tabular-nums mt-1.5">
                    {formatRupiah(stats.paidAmount)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {stats.paidCount} kwitansi sah diterbitkan
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Sinkronisasi Kontak</div>
                  <div className="text-sm font-semibold font-mono text-slate-900 mt-2 truncate">
                    {linkedStudent?.parentWa || userProfile?.waNumber || '-'}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 truncate">
                    {firebaseUser?.email}
                  </div>
                </div>
              </div>

              {/* Active Bills Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Daftar Tagihan Aktif Siswa
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Bayar sesuai nomor Virtual Account masing-masing jenis pembayaran lalu klik
                      Konfirmasi Transfer.
                    </p>
                  </div>
                </div>

                {loadingPayments ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Memuat data tagihan...
                  </div>
                ) : activeBills.length === 0 ? (
                  <div className="p-10 text-center">
                    <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto mb-2" />
                    <div className="text-sm font-semibold text-slate-900">
                      Seluruh Tagihan Sudah Lunas
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Tidak ada tagihan tertunggak saat ini. Anda dapat melihat kwitansi resmi di
                      tab Riwayat &amp; Kwitansi.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                          <th className="py-3 px-4">Jenis Pembayaran</th>
                          <th className="py-3 px-4">Periode</th>
                          <th className="py-3 px-4">Virtual Account</th>
                          <th className="py-3 px-4 text-right">Nominal</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {activeBills.map((bill) => (
                          <tr key={bill.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 font-medium text-slate-900">
                              {bill.paymentType}
                            </td>
                            <td className="py-3 px-4 text-slate-600">{bill.period}</td>
                            <td className="py-3 px-4">
                              <div className="inline-flex items-center gap-2 font-mono text-xs text-slate-900 tabular-nums">
                                <span>{bill.virtualAccount}</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyVa(bill.virtualAccount)}
                                  title="Salin Nomor VA"
                                  className="p-1 text-slate-400 hover:text-emerald-700"
                                >
                                  {copiedVa === bill.virtualAccount ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                              {formatRupiah(bill.amount)}
                            </td>
                            <td className="py-3 px-4">{renderStatus(bill.status)}</td>
                            <td className="py-3 px-4 text-right">
                              {bill.status === 'Belum Lunas' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmError(null);
                                    setConfirmTarget(bill);
                                  }}
                                  className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                                >
                                  Konfirmasi Bayar
                                </button>
                              ) : (
                                <span className="text-xs text-slate-500">
                                  Menunggu Kasir
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Latest Paid Receipts preview */}
              {paidHistory.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Kwitansi Pembayaran Lunas Terbaru
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('riwayat')}
                      className="text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap"
                    >
                      Lihat Semua Riwayat
                    </button>
                  </div>
                  <div className="divide-y divide-slate-200">
                    {paidHistory.slice(0, 3).map((p) => (
                      <div
                        key={p.id}
                        className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-medium text-slate-900">
                            {p.paymentType} · {p.period}
                          </div>
                          <div className="text-xs text-slate-500 font-mono mt-0.5 tabular-nums">
                            {p.receiptNumber} · {formatDateId(p.paidAt)}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                            {formatRupiah(p.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setReceiptPayment(p)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Kwitansi
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownloadPdf(p)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            PDF
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'va' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Nomor Virtual Account Khusus Siswa
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Setiap jenis pembayaran memiliki kode Virtual Account yang berbeda. Pastikan Anda
                  mentransfer ke nomor VA yang sesuai dengan jenis tagihan.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    type: 'SPP Bulanan' as PaymentType,
                    va: linkedStudent?.vaSpp || '-',
                    nominal: linkedStudent?.sppNominal || 0,
                    cadence: 'Per Bulan',
                  },
                  {
                    type: 'Uang Kegiatan Tahunan' as PaymentType,
                    va: linkedStudent?.vaKegiatan || '-',
                    nominal: linkedStudent?.kegiatanNominal || 0,
                    cadence: 'Per Tahun Ajaran',
                  },
                  {
                    type: 'Uang Ekskul Per Semester' as PaymentType,
                    va: linkedStudent?.vaEkskul || '-',
                    nominal: linkedStudent?.ekskulNominal || 0,
                    cadence: 'Per Semester',
                  },
                ].map((item) => (
                  <div
                    key={item.type}
                    className="p-5 border border-slate-200 rounded-xl bg-slate-50/50 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="text-xs font-medium text-emerald-800">
                        {VA_PREFIXES[item.type].bank}
                      </div>
                      <div className="text-sm font-bold text-slate-900 mt-1">{item.type}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{item.cadence}</div>
                    </div>

                    <div className="p-3 bg-white border border-slate-200 rounded-lg">
                      <div className="text-[11px] text-slate-500">Nomor Virtual Account</div>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                          {item.va}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyVa(item.va)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded transition-colors"
                        >
                          {copiedVa === item.va ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Tersalin
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Salin
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200">
                      <span className="text-slate-500">Tarif Standar</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatRupiah(item.nominal)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'riwayat' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Riwayat Pembayaran &amp; Kwitansi Digital Sah
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Semua kwitansi mencantumkan stempel resmi sekolah serta tanda tangan Kasir,
                    Bendahara, dan Kepala Sekolah.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      placeholder="Cari no. kwitansi / periode..."
                      className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                  <select
                    value={historyTypeFilter}
                    onChange={(e) =>
                      setHistoryTypeFilter(e.target.value as 'Semua' | PaymentType)
                    }
                    className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  >
                    <option value="Semua">Semua Jenis</option>
                    {PAYMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {paidHistory.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Belum ada riwayat pembayaran berstatus Lunas yang cocok dengan filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                        <th className="py-3 px-4">No. Kwitansi</th>
                        <th className="py-3 px-4">Tanggal Bayar</th>
                        <th className="py-3 px-4">Jenis Pembayaran</th>
                        <th className="py-3 px-4">Periode</th>
                        <th className="py-3 px-4">Virtual Account</th>
                        <th className="py-3 px-4 text-right">Nominal</th>
                        <th className="py-3 px-4 text-right">Kwitansi Digital</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {paidHistory.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            {p.receiptNumber}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {formatDateId(p.paidAt)}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900">
                            {p.paymentType}
                          </td>
                          <td className="py-3 px-4 text-slate-600">{p.period}</td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">
                            {p.virtualAccount}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {formatRupiah(p.amount)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setReceiptPayment(p)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                Lihat
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDownloadPdf(p)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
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
          )}

          {activeTab === 'profil' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-xl">
              <h2 className="text-base font-semibold text-slate-900">
                Profil Orang Tua &amp; Sinkronisasi Notifikasi
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Perubahan data akan otomatis diperbarui pada catatan siswa untuk pengiriman
                pengingat WhatsApp dan notifikasi email Google.
              </p>

              {profileNotice && (
                <div
                  className={`mt-4 p-3 border rounded-lg text-xs ${
                    profileNotice.type === 'error'
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}
                >
                  {profileNotice.msg}
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Akun Google Tersinkronisasi
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={firebaseUser?.email || ''}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-parent-name"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Nama Orang Tua / Wali
                  </label>
                  <input
                    id="edit-parent-name"
                    type="text"
                    required
                    maxLength={120}
                    value={editParentName}
                    onChange={(e) => setDraftParentName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-parent-wa"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Nomor WhatsApp Orang Tua
                  </label>
                  <input
                    id="edit-parent-wa"
                    type="tel"
                    required
                    maxLength={30}
                    value={editParentWa}
                    onChange={(e) => setDraftParentWa(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors"
                >
                  {savingProfile ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* Confirm Transfer Modal */}
      {confirmTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                Konfirmasi Pembayaran Virtual Account
              </h3>
              <button
                type="button"
                onClick={() => {
                  setConfirmError(null);
                  setConfirmTarget(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmSubmit} className="mt-4 space-y-4">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
                <div className="font-semibold text-slate-900">
                  {confirmTarget.paymentType} · {confirmTarget.period}
                </div>
                <div className="text-slate-600 font-mono">
                  VA: {confirmTarget.virtualAccount} · {formatRupiah(confirmTarget.amount)}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Metode Transfer
                </label>
                <select
                  value={confirmMethod}
                  onChange={(e) => setConfirmMethod(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="Transfer Virtual Account">Transfer Virtual Account</option>
                  <option value="Mobile Banking">Mobile Banking</option>
                  <option value="ATM / Teller Bank">ATM / Teller Bank</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Catatan / Nomor Referensi (Opsional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={confirmNotes}
                  onChange={(e) => setConfirmNotes(e.target.value)}
                  placeholder="Contoh: Transfer BRI a.n. Hendra pukul 09.15"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {confirmError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {confirmError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmError(null);
                    setConfirmTarget(null);
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingConfirm}
                  className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
                >
                  {submittingConfirm ? 'Mengirim...' : 'Kirim Konfirmasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ReceiptModal
        payment={receiptPayment}
        student={linkedStudent}
        onClose={() => setReceiptPayment(null)}
      />
    </div>
  );
}
