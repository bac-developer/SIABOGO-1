'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Download, Upload, X, AlertCircle, CheckCircle2, FileSpreadsheet, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import {
  EMPLOYEE_CATEGORIES,
  EmployeeCategory,
  EmployeeRecord,
  PAYMENT_TYPES,
  PaymentRecord,
  PaymentStatus,
  PaymentType,
  PayrollRecord,
  PayrollStatus,
  SCHOOL_INFO,
  StudentRecord,
  UserProfile,
} from '@/lib/types';
import {
  formatMonthLabel,
  formatRupiah,
  generateCsvTemplate,
  generateStudentVas,
  getCurrentMonthKey,
  getRecentMonthKeys,
  getVaForType,
  normalizeEmployee,
  normalizePayroll,
  ParsedCsvStudent,
  parseStudentCsv,
} from '@/lib/format';
import {
  createOrUpdateEmployee,
  createOrUpdatePayroll,
  createOrUpdateStudent,
  createPaymentRecord,
  deleteStudentsBatch,
  generateBulkMonthlyBills,
  importPayrollsBatch,
  importStudentsBatch,
} from '@/lib/firestoreService';
import {
  downloadPayrollExcelTemplate,
  ParsedExcelPayrollRow,
  parsePayrollExcelFile,
} from '@/lib/payrollExcel';

interface StudentFormModalProps {
  isOpen: boolean;
  editingStudent: StudentRecord | null;
  onClose: () => void;
  onSuccess?: (msg: string) => void;
}

export function StudentFormModal({
  isOpen,
  editingStudent,
  onClose,
  onSuccess,
}: StudentFormModalProps) {
  const [nis, setNis] = useState(editingStudent?.nis || '');
  const [name, setName] = useState(editingStudent?.name || '');
  const [className, setClassName] = useState(editingStudent?.className || '1A');
  const [parentName, setParentName] = useState(editingStudent?.parentName || '');
  const [parentWa, setParentWa] = useState(editingStudent?.parentWa || '');
  const [parentEmail, setParentEmail] = useState(editingStudent?.parentEmail || '');
  const [vaSpp, setVaSpp] = useState(editingStudent?.vaSpp || '');
  const [vaKegiatan, setVaKegiatan] = useState(editingStudent?.vaKegiatan || '');
  const [vaEkskul, setVaEkskul] = useState(editingStudent?.vaEkskul || '');
  const [sppNominal, setSppNominal] = useState(editingStudent?.sppNominal ?? 350000);
  const [kegiatanNominal, setKegiatanNominal] = useState(editingStudent?.kegiatanNominal ?? 1200000);
  const [ekskulNominal, setEkskulNominal] = useState(editingStudent?.ekskulNominal ?? 250000);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleNisChange = (val: string) => {
    setNis(val);
    if (!editingStudent && val.trim().length >= 3) {
      const vas = generateStudentVas(val);
      setVaSpp(vas.vaSpp);
      setVaKegiatan(vas.vaKegiatan);
      setVaEkskul(vas.vaEkskul);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!nis.trim() || !name.trim()) {
      setError('Nama siswa dan NIS wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      await createOrUpdateStudent(
        {
          id: editingStudent?.id,
          nis,
          name,
          className,
          parentName,
          parentWa,
          parentEmail,
          vaSpp,
          vaKegiatan,
          vaEkskul,
          sppNominal,
          kegiatanNominal,
          ekskulNominal,
        },
        editingStudent || undefined
      );
      onSuccess?.(
        editingStudent
          ? `Data siswa ${name} berhasil diperbarui.`
          : `Data siswa ${name} berhasil ditambahkan.`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data siswa.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 my-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">
            {editingStudent ? 'Edit Data Siswa & Virtual Account' : 'Tambah Data Siswa Baru'}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Siswa *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama lengkap siswa"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">NIS *</label>
              <input
                type="text"
                required
                maxLength={32}
                value={nis}
                onChange={(e) => handleNisChange(e.target.value)}
                placeholder="2026001"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kelas *</label>
              <input
                type="text"
                required
                maxLength={32}
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="4A"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Orang Tua</label>
              <input
                type="text"
                maxLength={120}
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                placeholder="Opsional (diisi saat daftar)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">No. WA Orang Tua</label>
              <input
                type="tel"
                maxLength={30}
                value={parentWa}
                onChange={(e) => setParentWa(e.target.value)}
                placeholder="081234567890"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Akun Google Orang Tua (Opsional — untuk sinkronisasi email)
            </label>
            <input
              type="email"
              maxLength={200}
              value={parentEmail}
              onChange={(e) => setParentEmail(e.target.value)}
              placeholder="orangtua@gmail.com"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div className="pt-2 border-t border-slate-200">
            <div className="text-xs font-semibold text-slate-900 mb-2">
              Nomor Virtual Account &amp; Tarif per Jenis Pembayaran
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">VA SPP Bulanan</label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={vaSpp}
                  onChange={(e) => setVaSpp(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
                <label className="block text-[11px] text-slate-600 mt-2 mb-1">Nominal SPP (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={sppNominal}
                  onChange={(e) => setSppNominal(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-600 mb-1">VA Kegiatan Tahunan</label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={vaKegiatan}
                  onChange={(e) => setVaKegiatan(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
                <label className="block text-[11px] text-slate-600 mt-2 mb-1">Nominal Kegiatan (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={kegiatanNominal}
                  onChange={(e) => setKegiatanNominal(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-600 mb-1">VA Ekskul Semester</label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={vaEkskul}
                  onChange={(e) => setVaEkskul(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
                <label className="block text-[11px] text-slate-600 mt-2 mb-1">Nominal Ekskul (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={ekskulNominal}
                  onChange={(e) => setEkskulNominal(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {saving ? 'Menyimpan...' : 'Simpan Data Siswa'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface CsvUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (count: number) => void;
}

export function CsvUploadModal({ isOpen, onClose, onSuccess }: CsvUploadModalProps) {
  const [parsedRows, setParsedRows] = useState<ParsedCsvStudent[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  if (!isOpen) return null;

  const handleDownloadTemplate = () => {
    const csvContent = generateCsvTemplate();
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Template_Data_Siswa_SIABOGO.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      const res = parseStudentCsv(text);
      setParsedRows(res.rows);
      setParseErrors(res.errors);
    };
    reader.onerror = () => {
      setParsedRows([]);
      setParseErrors(['Gagal membaca file CSV yang dipilih.']);
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (parsedRows.length === 0) return;
    setImporting(true);
    setImportError(null);
    try {
      const count = await importStudentsBatch(parsedRows);
      setParsedRows([]);
      setParseErrors([]);
      onSuccess(count);
      onClose();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal mengimpor data siswa ke database.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full p-6 my-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Upload Data Siswa (CSV)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Unggah file CSV berisi nama siswa, NIS, kelas, nama orang tua, No. WA, akun Google,
              dan kode Virtual Account (otomatis dibuat jika dikosongkan).
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-lg">
          <div className="text-xs text-slate-600">
            Belum memiliki format kolom? Unduh template resmi CSV SIABOGO terlebih dahulu.
          </div>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-white border border-emerald-700/40 rounded-lg hover:bg-emerald-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh Template CSV
          </button>
        </div>

        <div className="mt-4">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:border-emerald-700 transition-colors bg-white">
            <Upload className="w-6 h-6 text-slate-400 mb-2" />
            <span className="text-sm font-medium text-slate-700">
              Pilih file CSV dari komputer Anda
            </span>
            <span className="text-xs text-slate-500 mt-1">
              Mendukung pemisah koma (,) atau titik koma (;)
            </span>
            <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
          </label>
        </div>

        {(importError || parseErrors.length > 0) && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 space-y-1">
            {importError && (
              <div className="flex items-center gap-1.5 font-medium">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{importError}</span>
              </div>
            )}
            {parseErrors.map((err, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{err}</span>
              </div>
            ))}
          </div>
        )}

        {parsedRows.length > 0 && (
          <div className="mt-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 mb-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{parsedRows.length} data siswa siap diimpor</span>
            </div>
            <div className="max-h-56 overflow-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                  <tr>
                    <th className="py-2 px-3">NIS</th>
                    <th className="py-2 px-3">Nama Siswa</th>
                    <th className="py-2 px-3">Kelas</th>
                    <th className="py-2 px-3">Orang Tua &amp; WA</th>
                    <th className="py-2 px-3">VA SPP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {parsedRows.map((r, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-3 font-mono">{r.nis}</td>
                      <td className="py-2 px-3 font-medium text-slate-900">{r.name}</td>
                      <td className="py-2 px-3">{r.className}</td>
                      <td className="py-2 px-3">
                        {r.parentName || '-'} · {r.parentWa || '-'}
                      </td>
                      <td className="py-2 px-3 font-mono">{r.vaSpp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 mt-6 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={parsedRows.length === 0 || importing}
            onClick={handleImport}
            className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg"
          >
            {importing ? 'Mengimpor...' : `Impor ${parsedRows.length} Siswa`}
          </button>
        </div>
      </div>
    </div>
  );
}

function getDefaultPeriod(type: PaymentType, monthKey: string): string {
  if (type === 'SPP Bulanan') return formatMonthLabel(monthKey);
  if (type === 'Uang Kegiatan Tahunan') return 'TA 2026/2027';
  return 'Semester Ganjil 2026/2027';
}

function getNominalForStudent(student: StudentRecord | null, type: PaymentType): number {
  if (!student) return 0;
  if (type === 'SPP Bulanan') return student.sppNominal;
  if (type === 'Uang Kegiatan Tahunan') return student.kegiatanNominal;
  return student.ekskulNominal;
}

interface PaymentFormModalProps {
  isOpen: boolean;
  students: StudentRecord[];
  employees?: EmployeeRecord[];
  cashierUsers?: UserProfile[];
  currentCashierName?: string;
  onClose: () => void;
  onSuccess?: (msg: string) => void;
}

const EMPTY_EMPLOYEES: EmployeeRecord[] = [];
const EMPTY_USERS: UserProfile[] = [];
const CASHIER_POSITION_REGEX = /kasir|tata\s*usaha|\btu\b|administrasi|bendahara/i;

export function PaymentFormModal({
  isOpen,
  students,
  employees = EMPTY_EMPLOYEES,
  cashierUsers = EMPTY_USERS,
  currentCashierName = '',
  onClose,
  onSuccess,
}: PaymentFormModalProps) {
  const monthKeys = getRecentMonthKeys(12);
  const initialStudent = students[0] || null;
  const initialMonth = getCurrentMonthKey();

  const cashierGroups = useMemo(() => {
    const seen = new Set<string>();
    const primary: Array<{ name: string; label: string }> = [];
    const others: Array<{ name: string; label: string }> = [];

    const addOption = (
      target: Array<{ name: string; label: string }>,
      rawName: string,
      label: string
    ) => {
      const name = (rawName || '').trim();
      if (!name) return;
      const key = name.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      target.push({ name, label });
    };

    const trimmedCurrent = (currentCashierName || '').trim();
    if (trimmedCurrent) {
      addOption(primary, trimmedCurrent, `${trimmedCurrent} (Akun Anda)`);
    }

    const approvedCashiers = [...cashierUsers]
      .filter((u) => u.role === 'cashier' && u.verificationStatus === 'approved')
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'id'));
    for (const u of approvedCashiers) {
      addOption(primary, u.name, `${u.name.trim()} (Akun TU / Kasir)`);
    }

    const activeEmployees = [...employees]
      .filter((emp) => emp.status === 'Aktif')
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'id'));

    for (const emp of activeEmployees) {
      if (CASHIER_POSITION_REGEX.test(emp.position || '')) {
        addOption(primary, emp.name, `${emp.name.trim()} — ${emp.position}`);
      }
    }

    addOption(
      primary,
      SCHOOL_INFO.signatories.kasir.name,
      `${SCHOOL_INFO.signatories.kasir.name} — ${SCHOOL_INFO.signatories.kasir.role}`
    );

    for (const emp of activeEmployees) {
      addOption(others, emp.name, `${emp.name.trim()} — ${emp.position}`);
    }

    return { primary, others, all: [...primary, ...others] };
  }, [cashierUsers, currentCashierName, employees]);

  const [studentId, setStudentId] = useState(initialStudent?.id || '');
  const [paymentType, setPaymentType] = useState<PaymentType>('SPP Bulanan');
  const [monthKey, setMonthKey] = useState(initialMonth);
  const [period, setPeriod] = useState(getDefaultPeriod('SPP Bulanan', initialMonth));
  const [amount, setAmount] = useState(initialStudent?.sppNominal ?? 350000);
  const [status, setStatus] = useState<PaymentStatus>('Lunas');
  const [paymentMethod, setPaymentMethod] = useState('Virtual Account Sekolah');
  const [notes, setNotes] = useState('');
  const [cashierName, setCashierName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const selectedStudent = students.find((s) => s.id === studentId) || students[0] || null;
  const trimmedCurrent = (currentCashierName || '').trim();
  const defaultCashierName =
    (trimmedCurrent && cashierGroups.all.some((o) => o.name === trimmedCurrent)
      ? trimmedCurrent
      : cashierGroups.primary[0]?.name) || SCHOOL_INFO.signatories.kasir.name;
  const selectedCashierName = cashierGroups.all.some((o) => o.name === cashierName)
    ? cashierName
    : defaultCashierName;

  const handleStudentChange = (nextId: string) => {
    setStudentId(nextId);
    const nextStu = students.find((s) => s.id === nextId) || null;
    if (nextStu) {
      setAmount(getNominalForStudent(nextStu, paymentType));
    }
  };

  const handleTypeChange = (nextType: PaymentType) => {
    setPaymentType(nextType);
    setPeriod(getDefaultPeriod(nextType, monthKey));
    if (selectedStudent) {
      setAmount(getNominalForStudent(selectedStudent, nextType));
    }
  };

  const handleMonthChange = (nextMonth: string) => {
    setMonthKey(nextMonth);
    if (paymentType === 'SPP Bulanan') {
      setPeriod(formatMonthLabel(nextMonth));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent) return;
    setError(null);
    setSaving(true);
    try {
      await createPaymentRecord({
        student: selectedStudent,
        paymentType,
        period,
        monthKey,
        amount,
        status,
        paymentMethod,
        notes,
        cashierName: selectedCashierName,
      });
      onSuccess?.(`Transaksi ${paymentType} untuk ${selectedStudent.name} berhasil disimpan.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi pembayaran.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 my-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">
            Catat Pembayaran / Tagihan Siswa
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Pilih Siswa *</label>
            <select
              value={selectedStudent?.id || ''}
              onChange={(e) => handleStudentChange(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (NIS {s.nis} · Kelas {s.className})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Jenis Pembayaran *
              </label>
              <select
                value={paymentType}
                onChange={(e) => handleTypeChange(e.target.value as PaymentType)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                {PAYMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Bulan Pelaporan *
              </label>
              <select
                value={monthKey}
                onChange={(e) => handleMonthChange(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                {monthKeys.map((mk) => (
                  <option key={mk} value={mk}>
                    {formatMonthLabel(mk)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedStudent && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs flex items-center justify-between">
              <span className="text-slate-600">Virtual Account Terkait:</span>
              <span className="font-mono font-semibold text-emerald-800">
                {getVaForType(selectedStudent, paymentType)}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Periode *</label>
              <input
                type="text"
                required
                maxLength={60}
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nominal (Rp) *</label>
              <input
                type="number"
                required
                min={0}
                value={amount}
                onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status *</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PaymentStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="Lunas">Lunas (Langsung Terbit Kwitansi)</option>
                <option value="Belum Lunas">Belum Lunas (Tagihan)</option>
                <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Metode Pembayaran
              </label>
              <input
                type="text"
                maxLength={60}
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Catatan</label>
            <input
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Opsional"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nama Kasir (Tercantum di Kwitansi) *
            </label>
            <select
              value={selectedCashierName}
              onChange={(e) => setCashierName(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {cashierGroups.primary.length > 0 && (
                <optgroup label="Kasir / Staf TU Terdaftar">
                  {cashierGroups.primary.map((opt) => (
                    <option key={opt.name} value={opt.name}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              )}
              {cashierGroups.others.length > 0 && (
                <optgroup label="Pegawai Lainnya">
                  {cashierGroups.others.map((opt) => (
                    <option key={opt.name} value={opt.name}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              Nama kasir yang dipilih akan tampil pada kwitansi pembayaran digital &amp; PDF.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || !selectedStudent}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {saving ? 'Menyimpan...' : 'Simpan Transaksi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface BulkBillModalProps {
  isOpen: boolean;
  students: StudentRecord[];
  existingPayments: { studentId: string; paymentType: PaymentType; monthKey: string }[];
  onClose: () => void;
  onSuccess: (createdCount: number) => void;
}

export function BulkBillModal({
  isOpen,
  students,
  existingPayments,
  onClose,
  onSuccess,
}: BulkBillModalProps) {
  const monthKeys = getRecentMonthKeys(12);
  const initialMonth = getCurrentMonthKey();
  const [paymentType, setPaymentType] = useState<PaymentType>('SPP Bulanan');
  const [monthKey, setMonthKey] = useState(initialMonth);
  const [period, setPeriod] = useState(getDefaultPeriod('SPP Bulanan', initialMonth));
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const existingSet = new Set(
    existingPayments
      .filter((p) => p.paymentType === paymentType && p.monthKey === monthKey)
      .map((p) => p.studentId)
  );
  const pendingTargets = students.filter((s) => !existingSet.has(s.id));

  const handleTypeChange = (nextType: PaymentType) => {
    setPaymentType(nextType);
    setPeriod(getDefaultPeriod(nextType, monthKey));
  };

  const handleMonthChange = (nextMonth: string) => {
    setMonthKey(nextMonth);
    if (paymentType === 'SPP Bulanan') {
      setPeriod(formatMonthLabel(nextMonth));
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const created = await generateBulkMonthlyBills({
        students,
        existingPayments: existingPayments as never[],
        paymentType,
        monthKey,
        period,
      });
      onSuccess(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menerbitkan tagihan massal.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">
            Terbitkan Tagihan Massal Siswa
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleGenerate} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Jenis Pembayaran
            </label>
            <select
              value={paymentType}
              onChange={(e) => handleTypeChange(e.target.value as PaymentType)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {PAYMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Bulan</label>
            <select
              value={monthKey}
              onChange={(e) => handleMonthChange(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {monthKeys.map((mk) => (
                <option key={mk} value={mk}>
                  {formatMonthLabel(mk)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Label Periode</label>
            <input
              type="text"
              required
              maxLength={60}
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
            Akan menerbitkan tagihan baru untuk{' '}
            <span className="font-bold text-slate-900">{pendingTargets.length} siswa</span> yang
            belum memiliki tagihan {paymentType} pada {formatMonthLabel(monthKey)}. Total nominal
            estimasi:{' '}
            <span className="font-mono font-semibold text-emerald-800">
              {formatRupiah(
                pendingTargets.reduce((sum, s) => {
                  const nom =
                    paymentType === 'SPP Bulanan'
                      ? s.sppNominal
                      : paymentType === 'Uang Kegiatan Tahunan'
                      ? s.kegiatanNominal
                      : s.ekskulNominal;
                  return sum + nom;
                }, 0)
              )}
            </span>
            .
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={creating || pendingTargets.length === 0}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg"
            >
              {creating ? 'Menerbitkan...' : `Terbitkan ${pendingTargets.length} Tagihan`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface EmployeeFormModalProps {
  isOpen: boolean;
  editingEmployee: EmployeeRecord | null;
  onClose: () => void;
  onSuccess?: (msg: string) => void;
}

export function EmployeeFormModal({
  isOpen,
  editingEmployee,
  onClose,
  onSuccess,
}: EmployeeFormModalProps) {
  const normalizedEditing = editingEmployee
    ? normalizeEmployee(editingEmployee as EmployeeRecord & Record<string, unknown>)
    : null;

  const [name, setName] = useState(normalizedEditing?.name || '');
  const [nip, setNip] = useState(normalizedEditing?.nip || '');
  const [position, setPosition] = useState(normalizedEditing?.position || '');
  const [category, setCategory] = useState<EmployeeCategory>(
    normalizedEditing?.category || 'Tenaga Pendidik'
  );
  const [email, setEmail] = useState(normalizedEditing?.email || '');
  const [waNumber, setWaNumber] = useState(normalizedEditing?.waNumber || '');
  const [bankName, setBankName] = useState(normalizedEditing?.bankName || 'Bank BPD DIY');
  const [bankAccount, setBankAccount] = useState(normalizedEditing?.bankAccount || '');

  // 5 Komponen Penerimaan
  const [baseSalary, setBaseSalary] = useState(normalizedEditing?.baseSalary ?? 3500000);
  const [positionAllowance, setPositionAllowance] = useState(
    normalizedEditing?.positionAllowance ?? 550000
  );
  const [riceAllowance, setRiceAllowance] = useState(normalizedEditing?.riceAllowance ?? 250000);
  const [overtimeAllowance, setOvertimeAllowance] = useState(
    normalizedEditing?.overtimeAllowance ?? 0
  );
  const [otherAllowance, setOtherAllowance] = useState(normalizedEditing?.otherAllowance ?? 100000);

  // 6 Komponen Pengurang / Potongan
  const [bpjsHealthDeduction, setBpjsHealthDeduction] = useState(
    normalizedEditing?.bpjsHealthDeduction ?? 75000
  );
  const [bpjsEmploymentDeduction, setBpjsEmploymentDeduction] = useState(
    normalizedEditing?.bpjsEmploymentDeduction ?? 65000
  );
  const [socialFundDeduction, setSocialFundDeduction] = useState(
    normalizedEditing?.socialFundDeduction ?? 30000
  );
  const [savingsDeduction, setSavingsDeduction] = useState(
    normalizedEditing?.savingsDeduction ?? 100000
  );
  const [loanDeduction, setLoanDeduction] = useState(normalizedEditing?.loanDeduction ?? 0);
  const [otherDeduction, setOtherDeduction] = useState(normalizedEditing?.otherDeduction ?? 0);

  const [status, setStatus] = useState<'Aktif' | 'Nonaktif'>(normalizedEditing?.status || 'Aktif');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const estimatedGross =
    Math.max(0, baseSalary) +
    Math.max(0, positionAllowance) +
    Math.max(0, riceAllowance) +
    Math.max(0, overtimeAllowance) +
    Math.max(0, otherAllowance);

  const estimatedDeductions =
    Math.max(0, bpjsHealthDeduction) +
    Math.max(0, bpjsEmploymentDeduction) +
    Math.max(0, socialFundDeduction) +
    Math.max(0, savingsDeduction) +
    Math.max(0, loanDeduction) +
    Math.max(0, otherDeduction);

  const estimatedNet = Math.max(0, estimatedGross - estimatedDeductions);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !position.trim()) {
      setError('Nama pegawai dan jabatan wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      await createOrUpdateEmployee(
        {
          id: editingEmployee?.id,
          nip,
          name,
          position,
          category,
          email,
          waNumber,
          bankName,
          bankAccount,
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
          status,
        },
        editingEmployee || undefined
      );
      onSuccess?.(
        editingEmployee
          ? `Data pegawai ${name} berhasil diperbarui.`
          : `Data pegawai ${name} berhasil ditambahkan.`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data pegawai.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full p-6 my-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">
            {editingEmployee
              ? 'Edit Data Tenaga Pendidik / Kependidikan'
              : 'Tambah Data GTK / Karyawan / Kepala Sekolah'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Lengkap &amp; Gelar *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Yohanes Krisna Wibowo, S.Pd"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">NIP / NUPTK</label>
              <input
                type="text"
                maxLength={40}
                value={nip}
                onChange={(e) => setNip(e.target.value)}
                placeholder="19870910201104"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kategori *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as EmployeeCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                {EMPLOYEE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jabatan *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="Guru Kelas 4A / Staf TU"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'Aktif' | 'Nonaktif')}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="Aktif">Aktif</option>
                <option value="Nonaktif">Nonaktif</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">No. WhatsApp</label>
              <input
                type="tel"
                maxLength={30}
                value={waNumber}
                onChange={(e) => setWaNumber(e.target.value)}
                placeholder="081234567890"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Email Google Pegawai
              </label>
              <input
                type="email"
                maxLength={200}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="pegawai@gmail.com"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Bank</label>
              <input
                type="text"
                maxLength={60}
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Bank BPD DIY / BRI / Mandiri"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nomor Rekening Transfer
              </label>
              <input
                type="text"
                maxLength={40}
                value={bankAccount}
                onChange={(e) => setBankAccount(e.target.value)}
                placeholder="001221009914"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-4">
            <div>
              <div className="text-xs font-semibold text-slate-900 mb-2">
                Komponen Penerimaan Tetap (IDR)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Gaji Pokok</label>
                  <input
                    type="number"
                    min={0}
                    value={baseSalary}
                    onChange={(e) => setBaseSalary(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Tunj. Jabatan</label>
                  <input
                    type="number"
                    min={0}
                    value={positionAllowance}
                    onChange={(e) => setPositionAllowance(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Tunj. Beras</label>
                  <input
                    type="number"
                    min={0}
                    value={riceAllowance}
                    onChange={(e) => setRiceAllowance(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Tunj. Jam Tambahan</label>
                  <input
                    type="number"
                    min={0}
                    value={overtimeAllowance}
                    onChange={(e) => setOvertimeAllowance(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Tunj. Lainnya</label>
                  <input
                    type="number"
                    min={0}
                    value={otherAllowance}
                    onChange={(e) => setOtherAllowance(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-red-700 mb-2">
                Komponen Pengurang / Potongan Tetap (IDR)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">
                    Potongan BPJS Kesehatan
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={bpjsHealthDeduction}
                    onChange={(e) => setBpjsHealthDeduction(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">
                    BPJS Ketenagakerjaan
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={bpjsEmploymentDeduction}
                    onChange={(e) => setBpjsEmploymentDeduction(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Dana Sosial</label>
                  <input
                    type="number"
                    min={0}
                    value={socialFundDeduction}
                    onChange={(e) => setSocialFundDeduction(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Tabungan</label>
                  <input
                    type="number"
                    min={0}
                    value={savingsDeduction}
                    onChange={(e) => setSavingsDeduction(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Kasbon</label>
                  <input
                    type="number"
                    min={0}
                    value={loanDeduction}
                    onChange={(e) => setLoanDeduction(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Potongan Lainnya</label>
                  <input
                    type="number"
                    min={0}
                    value={otherDeduction}
                    onChange={(e) => setOtherDeduction(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <span className="text-slate-600">Total Penerimaan Kotor:</span>
                <div className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatRupiah(estimatedGross)}
                </div>
              </div>
              <div>
                <span className="text-slate-600">Total Potongan:</span>
                <div className="font-mono font-semibold text-red-700 tabular-nums">
                  - {formatRupiah(estimatedDeductions)}
                </div>
              </div>
              <div>
                <span className="text-slate-700">Estimasi Take-Home Pay:</span>
                <div className="font-mono font-bold text-emerald-800 tabular-nums">
                  {formatRupiah(estimatedNet)}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {saving ? 'Menyimpan...' : 'Simpan Data Pegawai'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface PayrollFormModalProps {
  isOpen: boolean;
  employees: EmployeeRecord[];
  editingPayroll: PayrollRecord | null;
  isCashierMode?: boolean;
  onClose: () => void;
  onSuccess?: (msg: string) => void;
}

export function PayrollFormModal({
  isOpen,
  employees,
  editingPayroll,
  isCashierMode = false,
  onClose,
  onSuccess,
}: PayrollFormModalProps) {
  const monthKeys = getRecentMonthKeys(12);
  const initialMonth = editingPayroll?.monthKey || getCurrentMonthKey();
  const initialEmployee =
    employees.find((e) => e.id === editingPayroll?.employeeId) || employees[0] || null;
  const initialEmpNorm = initialEmployee
    ? normalizeEmployee(initialEmployee as EmployeeRecord & Record<string, unknown>)
    : null;
  const initialPayrollNorm = editingPayroll
    ? normalizePayroll(editingPayroll as PayrollRecord & Record<string, unknown>)
    : null;

  const [createNewTeacher, setCreateNewTeacher] = useState(
    !editingPayroll && employees.length === 0
  );
  const [employeeId, setEmployeeId] = useState(initialEmployee?.id || '');
  const [slipEmployeeName, setSlipEmployeeName] = useState(
    initialPayrollNorm?.employeeName || initialEmpNorm?.name || ''
  );
  const [slipNip, setSlipNip] = useState(initialPayrollNorm?.nip || initialEmpNorm?.nip || '');
  const [slipPosition, setSlipPosition] = useState(
    initialPayrollNorm?.position || initialEmpNorm?.position || 'Guru / Karyawan'
  );
  const [newTeacherCategory, setNewTeacherCategory] = useState<EmployeeCategory>('Tenaga Pendidik');
  const [newTeacherBankName, setNewTeacherBankName] = useState('Bank BPD DIY');
  const [newTeacherBankAccount, setNewTeacherBankAccount] = useState('');
  const [syncEmployeeName, setSyncEmployeeName] = useState(false);

  const [monthKey, setMonthKey] = useState(initialMonth);
  const [period, setPeriod] = useState(
    initialPayrollNorm?.period || formatMonthLabel(initialMonth)
  );

  // 5 Komponen Penerimaan
  const [baseSalary, setBaseSalary] = useState(
    initialPayrollNorm?.baseSalary ?? initialEmpNorm?.baseSalary ?? 0
  );
  const [positionAllowance, setPositionAllowance] = useState(
    initialPayrollNorm?.positionAllowance ?? initialEmpNorm?.positionAllowance ?? 0
  );
  const [riceAllowance, setRiceAllowance] = useState(
    initialPayrollNorm?.riceAllowance ?? initialEmpNorm?.riceAllowance ?? 0
  );
  const [overtimeAllowance, setOvertimeAllowance] = useState(
    initialPayrollNorm?.overtimeAllowance ?? initialEmpNorm?.overtimeAllowance ?? 0
  );
  const [otherAllowance, setOtherAllowance] = useState(
    initialPayrollNorm?.otherAllowance ?? initialEmpNorm?.otherAllowance ?? 0
  );

  // 6 Komponen Pengurang / Potongan
  const [bpjsHealthDeduction, setBpjsHealthDeduction] = useState(
    initialPayrollNorm?.bpjsHealthDeduction ?? initialEmpNorm?.bpjsHealthDeduction ?? 0
  );
  const [bpjsEmploymentDeduction, setBpjsEmploymentDeduction] = useState(
    initialPayrollNorm?.bpjsEmploymentDeduction ?? initialEmpNorm?.bpjsEmploymentDeduction ?? 0
  );
  const [socialFundDeduction, setSocialFundDeduction] = useState(
    initialPayrollNorm?.socialFundDeduction ?? initialEmpNorm?.socialFundDeduction ?? 0
  );
  const [savingsDeduction, setSavingsDeduction] = useState(
    initialPayrollNorm?.savingsDeduction ?? initialEmpNorm?.savingsDeduction ?? 0
  );
  const [loanDeduction, setLoanDeduction] = useState(
    initialPayrollNorm?.loanDeduction ?? initialEmpNorm?.loanDeduction ?? 0
  );
  const [otherDeduction, setOtherDeduction] = useState(
    initialPayrollNorm?.otherDeduction ?? initialEmpNorm?.otherDeduction ?? 0
  );

  const [status, setStatus] = useState<PayrollStatus>(
    initialPayrollNorm?.status || 'Draft'
  );
  const [notes, setNotes] = useState(initialPayrollNorm?.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const selectedEmployee = employees.find((e) => e.id === employeeId) || employees[0] || null;

  const gross =
    Math.max(0, baseSalary) +
    Math.max(0, positionAllowance) +
    Math.max(0, riceAllowance) +
    Math.max(0, overtimeAllowance) +
    Math.max(0, otherAllowance);

  const totalDeduction =
    Math.max(0, bpjsHealthDeduction) +
    Math.max(0, bpjsEmploymentDeduction) +
    Math.max(0, socialFundDeduction) +
    Math.max(0, savingsDeduction) +
    Math.max(0, loanDeduction) +
    Math.max(0, otherDeduction);

  const net = Math.max(0, gross - totalDeduction);

  const handleEmployeeChange = (nextId: string) => {
    setEmployeeId(nextId);
    const nextEmpRaw = employees.find((e) => e.id === nextId);
    if (nextEmpRaw && !editingPayroll) {
      const nextEmp = normalizeEmployee(nextEmpRaw as EmployeeRecord & Record<string, unknown>);
      setSlipEmployeeName(nextEmp.name);
      setSlipNip(nextEmp.nip);
      setSlipPosition(nextEmp.position);
      setBaseSalary(nextEmp.baseSalary);
      setPositionAllowance(nextEmp.positionAllowance);
      setRiceAllowance(nextEmp.riceAllowance);
      setOvertimeAllowance(nextEmp.overtimeAllowance);
      setOtherAllowance(nextEmp.otherAllowance);
      setBpjsHealthDeduction(nextEmp.bpjsHealthDeduction);
      setBpjsEmploymentDeduction(nextEmp.bpjsEmploymentDeduction);
      setSocialFundDeduction(nextEmp.socialFundDeduction);
      setSavingsDeduction(nextEmp.savingsDeduction);
      setLoanDeduction(nextEmp.loanDeduction);
      setOtherDeduction(nextEmp.otherDeduction);
    }
  };

  const handleToggleCreateNewTeacher = () => {
    if (createNewTeacher) {
      setCreateNewTeacher(false);
      if (selectedEmployee) {
        setSlipEmployeeName(selectedEmployee.name);
        setSlipNip(selectedEmployee.nip);
        setSlipPosition(selectedEmployee.position);
      }
    } else {
      setCreateNewTeacher(true);
      setSlipEmployeeName('');
      setSlipNip('');
      setSlipPosition('Guru Kelas');
    }
  };

  const handleMonthChange = (nextMonth: string) => {
    setMonthKey(nextMonth);
    setPeriod(formatMonthLabel(nextMonth));
  };

  const effectiveStatus: PayrollStatus = isCashierMode
    ? !editingPayroll
      ? 'Draft'
      : editingPayroll.status === 'Draft'
      ? 'Draft'
      : editingPayroll.status === 'Dibayarkan'
      ? 'Dibayarkan'
      : status === 'Dibayarkan'
      ? 'Dibayarkan'
      : 'Disetujui Bendahara'
    : status;

  const canSubmit = createNewTeacher
    ? slipEmployeeName.trim().length > 0 && slipPosition.trim().length > 0
    : Boolean(selectedEmployee) &&
      slipEmployeeName.trim().length > 0 &&
      slipPosition.trim().length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null);
    setSaving(true);
    try {
      const cleanName = slipEmployeeName.trim();
      const cleanNip = slipNip.trim();
      const cleanPosition = slipPosition.trim() || 'Guru / Karyawan';

      let targetEmployee = selectedEmployee;

      if (!editingPayroll && createNewTeacher) {
        const newEmpId = await createOrUpdateEmployee({
          nip: cleanNip,
          name: cleanName,
          position: cleanPosition,
          category: newTeacherCategory,
          email: '',
          waNumber: '',
          bankName: newTeacherBankName.trim() || 'Bank BPD DIY',
          bankAccount: newTeacherBankAccount.trim(),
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
        targetEmployee = {
          id: newEmpId,
          nip: cleanNip,
          name: cleanName,
          position: cleanPosition,
          category: newTeacherCategory,
          email: '',
          waNumber: '',
          bankName: newTeacherBankName.trim() || 'Bank BPD DIY',
          bankAccount: newTeacherBankAccount.trim(),
          userUid: '',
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

      if (!targetEmployee) {
        throw new Error('Silakan pilih pegawai atau tambahkan data guru baru.');
      }

      await createOrUpdatePayroll(
        {
          id: editingPayroll?.id,
          employee: targetEmployee,
          employeeName: cleanName,
          nip: cleanNip,
          position: cleanPosition,
          syncEmployeeName: Boolean(editingPayroll && syncEmployeeName),
          monthKey,
          period,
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
          status: effectiveStatus,
          notes,
        },
        editingPayroll || undefined
      );
      onSuccess?.(
        !editingPayroll && createNewTeacher
          ? `Guru baru ${cleanName} ditambahkan dan slip gaji (${period}) berhasil dibuat.`
          : `Slip gaji ${cleanName} (${period}) berhasil disimpan.`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan slip gaji pegawai.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full p-6 my-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">
            {editingPayroll ? 'Edit Slip Gaji & Nama Guru' : 'Buat Slip Gaji Pegawai'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-700">
                    {createNewTeacher ? 'Mode Guru Baru' : 'Pilih Pegawai *'}
                  </label>
                  {!editingPayroll && employees.length > 0 && (
                    <button
                      type="button"
                      onClick={handleToggleCreateNewTeacher}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-900"
                    >
                      <UserPlus className="w-3 h-3" />
                      {createNewTeacher ? 'Pilih dari daftar' : '+ Guru Baru'}
                    </button>
                  )}
                </div>
                {createNewTeacher ? (
                  <div className="px-3 py-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
                    Data guru baru otomatis ditambahkan ke Master GTK &amp; slip gaji.
                  </div>
                ) : (
                  <select
                    value={selectedEmployee?.id || ''}
                    onChange={(e) => handleEmployeeChange(e.target.value)}
                    disabled={Boolean(editingPayroll)}
                    required
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg disabled:bg-slate-50"
                  >
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} · {emp.position}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Bulan Gaji *</label>
                <select
                  value={monthKey}
                  onChange={(e) => handleMonthChange(e.target.value)}
                  disabled={Boolean(editingPayroll)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg disabled:bg-slate-50"
                >
                  {monthKeys.map((mk) => (
                    <option key={mk} value={mk}>
                      {formatMonthLabel(mk)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Label Periode *</label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
              <div className="text-[11px] font-semibold text-slate-800">
                Identitas Guru / Pegawai pada Slip Gaji
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Nama Guru / Pegawai *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={slipEmployeeName}
                    onChange={(e) => setSlipEmployeeName(e.target.value)}
                    placeholder="Contoh: Budi Santoso, S.Pd"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    NIP / NUPTK
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={slipNip}
                    onChange={(e) => setSlipNip(e.target.value)}
                    placeholder="Opsional"
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Jabatan *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={slipPosition}
                    onChange={(e) => setSlipPosition(e.target.value)}
                    placeholder="Guru Kelas / Tendik"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {createNewTeacher && !editingPayroll && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Kategori Pegawai
                    </label>
                    <select
                      value={newTeacherCategory}
                      onChange={(e) => setNewTeacherCategory(e.target.value as EmployeeCategory)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      {EMPLOYEE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Nama Bank
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={newTeacherBankName}
                      onChange={(e) => setNewTeacherBankName(e.target.value)}
                      placeholder="Bank BPD DIY"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      No. Rekening
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={newTeacherBankAccount}
                      onChange={(e) => setNewTeacherBankAccount(e.target.value)}
                      placeholder="Opsional"
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {editingPayroll && (
                <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncEmployeeName}
                    onChange={(e) => setSyncEmployeeName(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
                  />
                  <span>Perbarui juga nama, NIP, dan jabatan ini pada Master Data Pegawai</span>
                </label>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 space-y-3">
            <div>
              <div className="text-xs font-semibold text-slate-900 mb-2">
                Komponen Penerimaan (IDR)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Gaji Pokok</label>
                  <input
                    type="number"
                    min={0}
                    value={baseSalary}
                    onChange={(e) => setBaseSalary(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Tunj. Jabatan</label>
                  <input
                    type="number"
                    min={0}
                    value={positionAllowance}
                    onChange={(e) => setPositionAllowance(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Tunj. Beras</label>
                  <input
                    type="number"
                    min={0}
                    value={riceAllowance}
                    onChange={(e) => setRiceAllowance(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Tunj. Jam Tambahan</label>
                  <input
                    type="number"
                    min={0}
                    value={overtimeAllowance}
                    onChange={(e) => setOvertimeAllowance(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Tunj. Lainnya</label>
                  <input
                    type="number"
                    min={0}
                    value={otherAllowance}
                    onChange={(e) => setOtherAllowance(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-red-700 mb-2">
                Komponen Pengurang / Potongan (IDR)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">
                    Potongan BPJS Kesehatan
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={bpjsHealthDeduction}
                    onChange={(e) => setBpjsHealthDeduction(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">
                    BPJS Ketenagakerjaan
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={bpjsEmploymentDeduction}
                    onChange={(e) => setBpjsEmploymentDeduction(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Dana Sosial</label>
                  <input
                    type="number"
                    min={0}
                    value={socialFundDeduction}
                    onChange={(e) => setSocialFundDeduction(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Tabungan</label>
                  <input
                    type="number"
                    min={0}
                    value={savingsDeduction}
                    onChange={(e) => setSavingsDeduction(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Kasbon</label>
                  <input
                    type="number"
                    min={0}
                    value={loanDeduction}
                    onChange={(e) => setLoanDeduction(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Potongan Lainnya</label>
                  <input
                    type="number"
                    min={0}
                    value={otherDeduction}
                    onChange={(e) => setOtherDeduction(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status Pencairan</label>
              {isCashierMode ? (
                !editingPayroll || editingPayroll.status === 'Draft' ? (
                  <div className="px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg">
                    Draft — menunggu persetujuan Bendahara sebelum dibayarkan
                  </div>
                ) : editingPayroll.status === 'Dibayarkan' ? (
                  <div className="px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
                    Dibayarkan (Sudah Transfer &amp; Terbit Sah)
                  </div>
                ) : (
                  <select
                    value={effectiveStatus}
                    onChange={(e) => setStatus(e.target.value as PayrollStatus)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="Disetujui Bendahara">Disetujui Bendahara (Siap Bayar)</option>
                    <option value="Dibayarkan">Dibayarkan (Sudah Transfer &amp; Terbit Sah)</option>
                  </select>
                )
              ) : (
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as PayrollStatus)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="Draft">Draft (Menunggu Persetujuan Bendahara)</option>
                  <option value="Disetujui Bendahara">Disetujui Bendahara (Siap Terbit)</option>
                  <option value="Dibayarkan">Dibayarkan (Sudah Transfer &amp; Terbit Sah)</option>
                </select>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Catatan</label>
              <input
                type="text"
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Opsional"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {(selectedEmployee || createNewTeacher) && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <span className="text-slate-600">Total Gaji Kotor:</span>
                <div className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatRupiah(gross)}
                </div>
              </div>
              <div>
                <span className="text-slate-600">Total Potongan:</span>
                <div className="font-mono font-semibold text-red-700 tabular-nums">
                  - {formatRupiah(totalDeduction)}
                </div>
              </div>
              <div>
                <span className="text-slate-700">Gaji Bersih Diterima:</span>
                <div className="font-mono font-bold text-emerald-800 tabular-nums">
                  {formatRupiah(net)}
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || !canSubmit}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {saving ? 'Menyimpan...' : 'Simpan Slip Gaji'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface PayrollExcelUploadModalProps {
  isOpen: boolean;
  canAccess: boolean;
  isSuperAdmin: boolean;
  isCashierMode?: boolean;
  defaultMonthKey: string;
  employees: EmployeeRecord[];
  existingPayrolls: PayrollRecord[];
  onClose: () => void;
  onSuccess: (summary: {
    importedCount: number;
    newEmployeesCount: number;
    updatedSlipsCount: number;
  }) => void;
}

export function PayrollExcelUploadModal({
  isOpen,
  canAccess,
  isSuperAdmin,
  isCashierMode = false,
  defaultMonthKey,
  employees,
  existingPayrolls,
  onClose,
  onSuccess,
}: PayrollExcelUploadModalProps) {
  const monthKeys = getRecentMonthKeys(12);
  const [selectedMonth, setSelectedMonth] = useState(defaultMonthKey || getCurrentMonthKey());
  const [fileName, setFileName] = useState('');
  const [sheetName, setSheetName] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedExcelPayrollRow[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const lastFileBufferRef = useRef<ArrayBuffer | null>(null);

  if (!isOpen) return null;

  const empNipSet = new Set(
    employees.filter((e) => e.nip.trim()).map((e) => e.nip.trim().toLowerCase())
  );
  const empNameSet = new Set(
    employees.filter((e) => e.name.trim()).map((e) => e.name.trim().toLowerCase())
  );

  const handleMonthChange = (nextMonth: string) => {
    setSelectedMonth(nextMonth);
    if (lastFileBufferRef.current) {
      const res = parsePayrollExcelFile(lastFileBufferRef.current, nextMonth);
      setParsedRows(res.rows);
      setParseErrors(res.errors);
      setSheetName(res.sheetName);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canAccess) return;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileName(file.name);
    try {
      const buffer = await file.arrayBuffer();
      lastFileBufferRef.current = buffer;
      const res = parsePayrollExcelFile(buffer, selectedMonth);
      setParsedRows(res.rows);
      setParseErrors(res.errors);
      setSheetName(res.sheetName);
    } catch {
      lastFileBufferRef.current = null;
      setParsedRows([]);
      setParseErrors(['Gagal membaca file Excel yang dipilih.']);
    }
  };

  const handleImport = async () => {
    if (!canAccess || parsedRows.length === 0) return;
    setImporting(true);
    try {
      const summary = await importPayrollsBatch({
        rows: parsedRows,
        existingEmployees: employees,
        existingPayrolls,
        forceDraftStatus: isCashierMode,
      });
      lastFileBufferRef.current = null;
      setParsedRows([]);
      setParseErrors([]);
      setFileName('');
      onSuccess(summary);
      onClose();
    } catch (err) {
      setParseErrors([
        err instanceof Error ? err.message : 'Gagal mengimpor data penggajian ke database.',
      ]);
    } finally {
      setImporting(false);
    }
  };

  const totalGrossPreview = parsedRows.reduce((s, r) => s + r.grossSalary, 0);
  const totalDeductionPreview = parsedRows.reduce((s, r) => s + r.totalDeduction, 0);
  const totalNetPreview = parsedRows.reduce((s, r) => s + r.netSalary, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full p-6 my-auto">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                Upload Data Penggajian (Excel)
              </h3>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                <ShieldCheck className="w-3 h-3" />
                {isSuperAdmin
                  ? 'Khusus Superadmin'
                  : isCashierMode
                  ? 'TU / Kasir (Slip Baru: Draft)'
                  : 'Khusus Admin Tata Usaha (TU)'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Unggah file Excel (.xlsx / .xls / .csv) berisi 5 komponen penerimaan dan 6 komponen
              potongan.{' '}
              {isCashierMode
                ? 'Slip baru otomatis berstatus Draft menunggu persetujuan Bendahara.'
                : 'Fitur ini dibatasi hanya untuk akun Tata Usaha (TU), Kasir, dan Superadmin.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!canAccess ? (
          <div className="mt-5 p-4 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Akses Ditolak</div>
              <div className="mt-0.5">
                Fitur upload data penggajian Excel hanya dapat dilakukan oleh akun Tata Usaha (TU)
                atau Superadmin yang terverifikasi.
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Bulan Default (bila kolom Bulan kosong)
                  </label>
                  <select
                    value={selectedMonth}
                    onChange={(e) => handleMonthChange(e.target.value)}
                    className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    {monthKeys.map((mk) => (
                      <option key={mk} value={mk}>
                        {formatMonthLabel(mk)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col items-start sm:items-end gap-1">
                <button
                  type="button"
                  onClick={() =>
                    downloadPayrollExcelTemplate(selectedMonth, employees, {
                      defaultStatus: 'Draft',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-800 bg-white border border-emerald-700/40 rounded-lg hover:bg-emerald-50 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh Template Excel (.xlsx)
                </button>
                <span className="text-[11px] text-slate-500">
                  {employees.length > 0
                    ? `Otomatis memuat ${employees.length} pegawai (nama, jabatan & no. rekening)`
                    : 'Belum ada data di Master Data Guru & Pegawai'}
                </span>
              </div>
            </div>

            <div className="mt-4">
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:border-emerald-700 transition-colors bg-white">
                <FileSpreadsheet className="w-7 h-7 text-emerald-700 mb-2" />
                <span className="text-sm font-medium text-slate-700 text-center">
                  {fileName ? `File dipilih: ${fileName}` : 'Pilih file Excel Penggajian (.xlsx / .xls / .csv)'}
                </span>
                <span className="text-xs text-slate-500 mt-1 text-center">
                  Sistem akan mencocokkan pegawai berdasarkan NIP atau Nama, atau membuat profil GTK
                  baru secara otomatis.
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {parseErrors.length > 0 && (
              <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 space-y-1 max-h-32 overflow-auto">
                {parseErrors.map((err, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{err}</span>
                  </div>
                ))}
              </div>
            )}

            {parsedRows.length > 0 && (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {parsedRows.length} baris penggajian siap diimpor
                      {sheetName ? ` (Sheet: ${sheetName})` : ''}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-slate-600 tabular-nums">
                    Kotor: {formatRupiah(totalGrossPreview)} · Potongan:{' '}
                    <span className="text-red-700">- {formatRupiah(totalDeductionPreview)}</span> ·
                    Bersih:{' '}
                    <span className="font-bold text-emerald-800">
                      {formatRupiah(totalNetPreview)}
                    </span>
                  </div>
                </div>

                <div className="max-h-64 overflow-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Pegawai</th>
                        <th className="py-2 px-3">Keterangan Data</th>
                        <th className="py-2 px-3">Periode</th>
                        <th className="py-2 px-3 text-right">Gaji Kotor</th>
                        <th className="py-2 px-3 text-right">Potongan</th>
                        <th className="py-2 px-3 text-right">Gaji Bersih</th>
                        <th className="py-2 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {parsedRows.map((r) => {
                        const isMatched =
                          (r.nip.trim() && empNipSet.has(r.nip.trim().toLowerCase())) ||
                          empNameSet.has(r.employeeName.trim().toLowerCase());
                        return (
                          <tr key={`${r.rowNumber}_${r.employeeName}`}>
                            <td className="py-2 px-3">
                              <div className="font-medium text-slate-900">{r.employeeName}</div>
                              <div className="text-[11px] font-mono text-slate-500">
                                NIP {r.nip || '-'} · {r.position}
                              </div>
                            </td>
                            <td className="py-2 px-3">
                              {isMatched ? (
                                <span className="text-[11px] font-medium text-emerald-700">
                                  Pegawai Terdaftar
                                </span>
                              ) : (
                                <span className="text-[11px] font-medium text-amber-700">
                                  Buat Profil GTK Baru
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">{r.period}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {formatRupiah(r.grossSalary)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-red-700 tabular-nums">
                              - {formatRupiah(r.totalDeduction)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                              {formatRupiah(r.netSalary)}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap font-medium">
                              {r.status}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        <div className="flex items-center justify-end gap-2 mt-6 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Batal
          </button>
          {canAccess && (
            <button
              type="button"
              disabled={parsedRows.length === 0 || importing}
              onClick={handleImport}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg"
            >
              <Upload className="w-3.5 h-3.5" />
              {importing ? 'Mengimpor...' : `Impor ${parsedRows.length} Data Gaji`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

type BulkDeleteScope = 'selected' | 'class' | 'all';

interface BulkDeleteStudentsModalProps {
  isOpen: boolean;
  isSuperAdmin: boolean;
  students: StudentRecord[];
  selectedStudents: StudentRecord[];
  payments: PaymentRecord[];
  existingUserUids: Set<string>;
  onClose: () => void;
  onSuccess: (result: { deletedStudents: number; deletedPayments: number }) => void;
}

export function BulkDeleteStudentsModal({
  isOpen,
  isSuperAdmin,
  students,
  selectedStudents,
  payments,
  existingUserUids,
  onClose,
  onSuccess,
}: BulkDeleteStudentsModalProps) {
  const availableClasses = Array.from(
    new Set(students.map((s) => s.className).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  const [scope, setScope] = useState<BulkDeleteScope>(() =>
    selectedStudents.length > 0 ? 'selected' : availableClasses.length > 0 ? 'class' : 'all'
  );
  const [targetClass, setTargetClass] = useState<string>(() => availableClasses[0] || '');
  const [includePayments, setIncludePayments] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen || !isSuperAdmin) return null;

  const resolvedTargetClass = availableClasses.includes(targetClass)
    ? targetClass
    : availableClasses[0] || '';

  const targetStudents =
    scope === 'selected'
      ? selectedStudents
      : scope === 'class'
      ? students.filter((s) => s.className === resolvedTargetClass)
      : students;

  const targetIds = new Set(targetStudents.map((s) => s.id));
  const relatedPayments = payments.filter((p) => targetIds.has(p.studentId));
  const linkedParentCount = targetStudents.filter((s) => Boolean(s.parentUid)).length;
  const isConfirmed = confirmText.trim().toUpperCase() === 'HAPUS';

  const handleBulkDelete = async () => {
    if (!isSuperAdmin) {
      setErrorMsg('Hanya Superadmin yang memiliki akses untuk menghapus data siswa secara masal.');
      return;
    }
    if (targetStudents.length === 0) {
      setErrorMsg('Tidak ada data siswa yang dipilih untuk dihapus.');
      return;
    }
    if (!isConfirmed) {
      setErrorMsg('Ketik kata HAPUS untuk mengonfirmasi penghapusan masal.');
      return;
    }

    setDeleting(true);
    setErrorMsg(null);
    try {
      const result = await deleteStudentsBatch({
        students: targetStudents,
        relatedPayments: includePayments ? relatedPayments : [],
        existingUserUids,
      });
      onSuccess(result);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus data siswa secara masal.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 my-8">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-red-700" />
            <h3 className="text-base font-semibold text-slate-900">
              Hapus Masal Data Siswa (Superadmin)
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
            <p className="leading-relaxed">
              Tindakan ini menghapus data siswa dari direktori sekolah secara permanen dan
              melepaskan tautan akun Google orang tua yang terhubung.
            </p>
          </div>

          <div>
            <div className="font-medium text-slate-700 mb-2">Pilih Cakupan Penghapusan</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                disabled={selectedStudents.length === 0}
                onClick={() => setScope('selected')}
                className={`p-2.5 rounded-lg border text-left transition-colors disabled:opacity-45 ${
                  scope === 'selected'
                    ? 'bg-red-50 border-red-600 text-red-900 font-semibold'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div>Siswa Terpilih</div>
                <div className="text-[11px] opacity-80 mt-0.5">{selectedStudents.length} siswa</div>
              </button>

              <button
                type="button"
                disabled={availableClasses.length === 0}
                onClick={() => setScope('class')}
                className={`p-2.5 rounded-lg border text-left transition-colors disabled:opacity-45 ${
                  scope === 'class'
                    ? 'bg-red-50 border-red-600 text-red-900 font-semibold'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div>Per Kelas</div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  {availableClasses.length} kelas
                </div>
              </button>

              <button
                type="button"
                disabled={students.length === 0}
                onClick={() => setScope('all')}
                className={`p-2.5 rounded-lg border text-left transition-colors disabled:opacity-45 ${
                  scope === 'all'
                    ? 'bg-red-50 border-red-600 text-red-900 font-semibold'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div>Semua Siswa</div>
                <div className="text-[11px] opacity-80 mt-0.5">{students.length} siswa</div>
              </button>
            </div>
          </div>

          {scope === 'class' && availableClasses.length > 0 && (
            <div>
              <label className="block font-medium text-slate-700 mb-1">Pilih Kelas</label>
              <select
                value={resolvedTargetClass}
                onChange={(e) => setTargetClass(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls} ({students.filter((s) => s.className === cls).length} siswa)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <div className="flex items-center justify-between font-semibold text-slate-900">
              <span>Target Dihapus</span>
              <span className="font-mono text-red-700">{targetStudents.length} siswa</span>
            </div>
            {linkedParentCount > 0 && (
              <div className="text-[11px] text-slate-600">
                • {linkedParentCount} akun orang tua terhubung akan direset tautannya.
              </div>
            )}
            {targetStudents.length > 0 && (
              <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                {targetStudents
                  .slice(0, 5)
                  .map((s) => `${s.name} (${s.nis})`)
                  .join(', ')}
                {targetStudents.length > 5 ? ` dan ${targetStudents.length - 5} lainnya` : ''}
              </div>
            )}
          </div>

          <label className="flex items-start gap-2.5 p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              checked={includePayments}
              onChange={(e) => setIncludePayments(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-red-700 focus:ring-red-700"
            />
            <div>
              <div className="font-medium text-slate-900">
                Hapus juga tagihan &amp; riwayat pembayaran terkait ({relatedPayments.length} data)
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Biarkan tidak dicentang jika ingin tetap menyimpan arsip histori pembayaran.
              </div>
            </div>
          </label>

          <div>
            <label
              htmlFor="confirm-bulk-delete-students"
              className="block font-medium text-slate-700 mb-1"
            >
              Ketik <span className="font-mono font-bold text-red-700">HAPUS</span> untuk konfirmasi
            </label>
            <input
              id="confirm-bulk-delete-students"
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="Ketik HAPUS"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
            />
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 mt-6 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!isConfirmed || targetStudents.length === 0 || deleting}
            onClick={handleBulkDelete}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 rounded-lg transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {deleting ? 'Menghapus...' : `Hapus Masal (${targetStudents.length} Siswa)`}
          </button>
        </div>
      </div>
    </div>
  );
}
