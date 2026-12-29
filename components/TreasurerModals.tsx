'use client';

import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { PaymentRecord, PaymentStatus, PayrollRecord, PayrollStatus } from '@/lib/types';
import { formatRupiah } from '@/lib/format';
import { adminUpdatePaymentStatus, treasurerUpdatePayroll } from '@/lib/firestoreService';

interface TreasurerPayrollEditModalProps {
  payroll: PayrollRecord | null;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

export function TreasurerPayrollEditModal({
  payroll,
  onClose,
  onSuccess,
}: TreasurerPayrollEditModalProps) {
  const [employeeName, setEmployeeName] = useState(payroll?.employeeName || '');
  const [nip, setNip] = useState(payroll?.nip || '');
  const [position, setPosition] = useState(payroll?.position || '');

  const [baseSalary, setBaseSalary] = useState(payroll?.baseSalary || 0);
  const [positionAllowance, setPositionAllowance] = useState(payroll?.positionAllowance || 0);
  const [riceAllowance, setRiceAllowance] = useState(payroll?.riceAllowance || 0);
  const [overtimeAllowance, setOvertimeAllowance] = useState(payroll?.overtimeAllowance || 0);
  const [otherAllowance, setOtherAllowance] = useState(payroll?.otherAllowance || 0);

  const [bpjsHealthDeduction, setBpjsHealthDeduction] = useState(payroll?.bpjsHealthDeduction || 0);
  const [bpjsEmploymentDeduction, setBpjsEmploymentDeduction] = useState(
    payroll?.bpjsEmploymentDeduction || 0
  );
  const [socialFundDeduction, setSocialFundDeduction] = useState(payroll?.socialFundDeduction || 0);
  const [savingsDeduction, setSavingsDeduction] = useState(payroll?.savingsDeduction || 0);
  const [loanDeduction, setLoanDeduction] = useState(payroll?.loanDeduction || 0);
  const [otherDeduction, setOtherDeduction] = useState(payroll?.otherDeduction || 0);

  const [status, setStatus] = useState<PayrollStatus>(payroll?.status || 'Draft');
  const [notes, setNotes] = useState(payroll?.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!payroll) return null;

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

  const parseNum = (val: string) => Math.max(0, Math.round(Number(val) || 0));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeName.trim() || !position.trim()) {
      setError('Nama pegawai dan jabatan wajib diisi.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await treasurerUpdatePayroll({
        payroll,
        employeeName,
        nip,
        position,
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
        notes,
      });
      onSuccess(
        `Slip gaji ${employeeName.trim()} (${payroll.period}) berhasil diperbarui (${status}).`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui slip gaji.');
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
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 my-auto shadow-lg">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Edit &amp; Persetujuan Slip Gaji (Bendahara)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 font-mono">
              {payroll.slipNumber} · {payroll.period}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal edit slip gaji"
            className="p-1 text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Pegawai (pada Slip) *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={employeeName}
                onChange={(e) => setEmployeeName(e.target.value)}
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
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Jabatan (pada Slip) *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Status Penerbitan / Persetujuan *
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PayrollStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="Draft">Draft (Menunggu Persetujuan)</option>
                <option value="Disetujui Bendahara">Disetujui Bendahara</option>
                <option value="Dibayarkan">Dibayarkan (Sudah Cair)</option>
              </select>
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/60">
            <div className="text-xs font-semibold text-emerald-800 uppercase tracking-wide">
              Komponen Penerimaan (Rp)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Gaji Pokok</label>
                <input
                  type="number"
                  min={0}
                  value={baseSalary}
                  onChange={(e) => setBaseSalary(parseNum(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Tunjangan Jabatan
                </label>
                <input
                  type="number"
                  min={0}
                  value={positionAllowance}
                  onChange={(e) => setPositionAllowance(parseNum(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Tunjangan Beras
                </label>
                <input
                  type="number"
                  min={0}
                  value={riceAllowance}
                  onChange={(e) => setRiceAllowance(parseNum(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Tunj. Jam Tambahan
                </label>
                <input
                  type="number"
                  min={0}
                  value={overtimeAllowance}
                  onChange={(e) => setOvertimeAllowance(parseNum(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Tunjangan Lainnya
                </label>
                <input
                  type="number"
                  min={0}
                  value={otherAllowance}
                  onChange={(e) => setOtherAllowance(parseNum(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/60">
            <div className="text-xs font-semibold text-red-800 uppercase tracking-wide">
              Komponen Pengurang / Potongan (Rp)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  BPJS Kesehatan
                </label>
                <input
                  type="number"
                  min={0}
                  value={bpjsHealthDeduction}
                  onChange={(e) => setBpjsHealthDeduction(parseNum(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  BPJS Ketenagakerjaan
                </label>
                <input
                  type="number"
                  min={0}
                  value={bpjsEmploymentDeduction}
                  onChange={(e) => setBpjsEmploymentDeduction(parseNum(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Dana Sosial
                </label>
                <input
                  type="number"
                  min={0}
                  value={socialFundDeduction}
                  onChange={(e) => setSocialFundDeduction(parseNum(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Tabungan</label>
                <input
                  type="number"
                  min={0}
                  value={savingsDeduction}
                  onChange={(e) => setSavingsDeduction(parseNum(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Kasbon</label>
                <input
                  type="number"
                  min={0}
                  value={loanDeduction}
                  onChange={(e) => setLoanDeduction(parseNum(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Potongan Lainnya
                </label>
                <input
                  type="number"
                  min={0}
                  value={otherDeduction}
                  onChange={(e) => setOtherDeduction(parseNum(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-x-3 font-mono tabular-nums text-slate-700">
              <span>Kotor: {formatRupiah(gross)}</span>
              <span className="text-red-700">Potongan: - {formatRupiah(totalDeduction)}</span>
            </div>
            <div className="font-mono font-bold text-sm text-emerald-800 tabular-nums">
              Gaji Bersih: {formatRupiah(net)}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Catatan Bendahara
            </label>
            <input
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan koreksi atau persetujuan (opsional)"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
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
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface TreasurerPaymentEditModalProps {
  payment: PaymentRecord | null;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

export function TreasurerPaymentEditModal({
  payment,
  onClose,
  onSuccess,
}: TreasurerPaymentEditModalProps) {
  const [status, setStatus] = useState<PaymentStatus>(payment?.status || 'Menunggu Verifikasi');
  const [paymentMethod, setPaymentMethod] = useState(
    payment?.paymentMethod || 'Virtual Account Sekolah'
  );
  const [notes, setNotes] = useState(payment?.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!payment) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await adminUpdatePaymentStatus({
        payment,
        status,
        paymentMethod,
        notes,
      });
      onSuccess(
        `Status pembayaran ${payment.studentName} (${payment.period}) diperbarui menjadi ${status}.`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status pembayaran.');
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
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 my-auto shadow-lg">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Verifikasi / Edit Status Pembayaran
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {payment.studentName} · {payment.paymentType} ({payment.period})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal verifikasi pembayaran"
            className="p-1 text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">NIS / Kelas</span>
            <span className="font-mono text-slate-900">
              {payment.nis} · {payment.className}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Virtual Account</span>
            <span className="font-mono text-slate-900">{payment.virtualAccount}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Nominal Tagihan</span>
            <span className="font-mono font-bold text-slate-900">
              {formatRupiah(payment.amount)}
            </span>
          </div>
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Status Verifikasi *
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as PaymentStatus)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              <option value="Lunas">Lunas (Terbitkan Kwitansi Sah)</option>
              <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
              <option value="Belum Lunas">Belum Lunas</option>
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

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Catatan Bendahara
            </label>
            <input
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan verifikasi (opsional)"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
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
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Verifikasi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
