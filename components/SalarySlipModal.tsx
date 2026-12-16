'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { AlertCircle, CheckCircle2, Clock, Download, Printer, ShieldCheck, X } from 'lucide-react';
import { PayrollRecord, SCHOOL_INFO } from '@/lib/types';
import { formatDateId, formatRupiah, terbilangRupiah } from '@/lib/format';
import { downloadSalarySlipPdf } from '@/lib/pdf';

interface SalarySlipModalProps {
  payroll: PayrollRecord | null;
  onClose: () => void;
}

export function SalarySlipModal({ payroll, onClose }: SalarySlipModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  if (!payroll) return null;

  const totalDeduction = payroll.totalDeduction;

  const handleDownloadPdf = async () => {
    setDownloading(true);
    setPdfError(null);
    try {
      await downloadSalarySlipPdf(payroll);
    } catch (err) {
      console.error('Salary slip PDF error:', err);
      setPdfError(err instanceof Error ? err.message : 'Gagal mengunduh slip gaji PDF.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="slip-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full shadow-lg overflow-hidden my-auto">
        <div className="no-print flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h2 id="slip-modal-title" className="text-base font-semibold text-slate-900">
              Slip Gaji Digital Resmi
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {payroll.slipNumber} · Periode {payroll.period}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => typeof window !== 'undefined' && window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading ? 'Menyiapkan...' : 'Unduh PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup slip gaji"
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {pdfError && (
          <div className="no-print px-6 py-2.5 bg-red-50 border-b border-red-200 flex items-center justify-between gap-2 text-xs text-red-700">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {pdfError}
            </span>
            <button type="button" onClick={() => setPdfError(null)}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="p-6 sm:p-8 bg-white">
          <div className="border-2 border-slate-900 p-5 sm:p-6">
            <div className="border border-slate-300 p-5 sm:p-6">
              {/* Kop Sekolah */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b-2 border-emerald-700">
                <div className="flex items-start gap-3.5">
                  <Image
                    src={SCHOOL_INFO.logoUrl}
                    alt={`Logo ${SCHOOL_INFO.schoolName}`}
                    width={52}
                    height={52}
                    referrerPolicy="no-referrer"
                    className="w-13 h-13 object-contain shrink-0"
                  />
                  <div>
                    <h3 className="text-base font-bold text-slate-900 tracking-tight">
                      {SCHOOL_INFO.schoolName.toUpperCase()}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {SCHOOL_INFO.portalFullName} ({SCHOOL_INFO.portalName})
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {SCHOOL_INFO.address} · Telp. {SCHOOL_INFO.phone}
                    </p>
                  </div>
                </div>
                <div className="sm:text-right shrink-0">
                  <div className="text-sm font-bold text-emerald-700 tracking-wide">
                    SLIP GAJI PEGAWAI
                  </div>
                  <div className="text-xs font-mono font-semibold text-slate-900 mt-1 tabular-nums">
                    No: {payroll.slipNumber}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Periode: {payroll.period}
                  </div>
                </div>
              </div>

              {/* Employee Info */}
              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-lg p-4">
                <div>
                  <span className="text-slate-500">Nama Lengkap</span>
                  <div className="font-semibold text-sm text-slate-900 mt-0.5">
                    {payroll.employeeName}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">NIP / NUPTK</span>
                  <div className="font-mono font-semibold text-slate-900 mt-0.5">
                    {payroll.nip || '-'}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Jabatan / Kategori</span>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {payroll.position} · {payroll.category}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Rekening Transfer</span>
                  <div className="font-mono text-slate-900 mt-0.5">
                    {payroll.bankName || '-'} · {payroll.bankAccount || '-'}
                  </div>
                </div>
              </div>

              {/* Earnings & Deductions Table */}
              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
                <div className="border border-slate-200 rounded-lg overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-semibold text-slate-900">
                      Rincian Penerimaan
                    </div>
                    <div className="p-4 space-y-2.5">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Gaji Pokok</span>
                        <span className="font-mono font-medium tabular-nums">
                          {formatRupiah(payroll.baseSalary)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Tunjangan Jabatan</span>
                        <span className="font-mono font-medium tabular-nums">
                          {formatRupiah(payroll.positionAllowance)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Tunjangan Beras</span>
                        <span className="font-mono font-medium tabular-nums">
                          {formatRupiah(payroll.riceAllowance)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Tunjangan Jam Tambahan</span>
                        <span className="font-mono font-medium tabular-nums">
                          {formatRupiah(payroll.overtimeAllowance)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Tunjangan Lainnya</span>
                        <span className="font-mono font-medium tabular-nums">
                          {formatRupiah(payroll.otherAllowance)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-200 flex justify-between font-semibold text-slate-900">
                    <span>Total Penerimaan Kotor</span>
                    <span className="font-mono tabular-nums">
                      {formatRupiah(payroll.grossSalary)}
                    </span>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-semibold text-slate-900">
                      Rincian Potongan (Pengurang)
                    </div>
                    <div className="p-4 space-y-2.5">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Potongan BPJS Kesehatan</span>
                        <span className="font-mono font-medium text-red-700 tabular-nums">
                          - {formatRupiah(payroll.bpjsHealthDeduction)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Potongan BPJS Ketenagakerjaan</span>
                        <span className="font-mono font-medium text-red-700 tabular-nums">
                          - {formatRupiah(payroll.bpjsEmploymentDeduction)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Dana Sosial</span>
                        <span className="font-mono font-medium text-red-700 tabular-nums">
                          - {formatRupiah(payroll.socialFundDeduction)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Tabungan</span>
                        <span className="font-mono font-medium text-red-700 tabular-nums">
                          - {formatRupiah(payroll.savingsDeduction)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Kasbon</span>
                        <span className="font-mono font-medium text-red-700 tabular-nums">
                          - {formatRupiah(payroll.loanDeduction)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Potongan Lainnya</span>
                        <span className="font-mono font-medium text-red-700 tabular-nums">
                          - {formatRupiah(payroll.otherDeduction)}
                        </span>
                      </div>
                      {payroll.notes && (
                        <div className="text-[11px] text-slate-500 pt-1">
                          Catatan: {payroll.notes}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="px-4 py-3 bg-red-50/40 border-t border-slate-200 flex justify-between font-semibold text-red-700">
                    <span>Total Potongan</span>
                    <span className="font-mono tabular-nums">
                      - {formatRupiah(totalDeduction)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Net Pay & Stamp */}
              <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="bg-emerald-50 border border-emerald-700/40 rounded-lg px-4 py-3 flex-1">
                  <div className="text-[11px] font-semibold text-emerald-800 tracking-wide">
                    GAJI BERSIH DITERIMA (TAKE-HOME PAY)
                  </div>
                  <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-0.5">
                    {formatRupiah(payroll.netSalary)}
                  </div>
                  <div className="text-xs italic text-slate-700 mt-1">
                    # {terbilangRupiah(payroll.netSalary)} #
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  {payroll.status === 'Dibayarkan' ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      DIBAYARKAN
                    </span>
                  ) : payroll.status === 'Disetujui Bendahara' ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700">
                      <ShieldCheck className="w-4 h-4" />
                      DISETUJUI BENDAHARA
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                      <Clock className="w-4 h-4" />
                      DRAFT
                    </span>
                  )}

                  <div
                    className="w-24 h-24 rounded-full border-2 border-emerald-700/80 flex items-center justify-center p-1 select-none"
                    aria-label={`Stempel Sah ${SCHOOL_INFO.schoolName}`}
                  >
                    <div className="w-full h-full rounded-full border border-emerald-700/60 flex flex-col items-center justify-center text-center px-1 text-emerald-800">
                      <span className="text-[6.5px] font-bold leading-tight tracking-wider">
                        SD BOPKRI GONDOLAYU
                      </span>
                      <span className="my-1 px-1.5 py-0.5 border-y border-emerald-700/60 text-[7.5px] font-extrabold tracking-widest">
                        SLIP SAH
                      </span>
                      <span className="text-[6px] font-semibold leading-tight">
                        JETIS · YOGYAKARTA
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3 Official Signatories */}
              <div className="mt-7 pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-6 text-center text-xs">
                <div>
                  <p className="text-slate-500">Mengetahui,</p>
                  <p className="font-medium text-slate-700 mt-0.5">
                    {SCHOOL_INFO.signatories.kepalaSekolah.role}
                  </p>
                  <div className="h-10" />
                  <p className="font-semibold text-slate-900 border-t border-slate-300 pt-1.5">
                    {SCHOOL_INFO.signatories.kepalaSekolah.name}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">&nbsp;</p>
                  <p className="font-medium text-slate-700 mt-0.5">
                    {SCHOOL_INFO.signatories.bendahara.role}
                  </p>
                  <div className="h-10" />
                  <p className="font-semibold text-slate-900 border-t border-slate-300 pt-1.5">
                    {SCHOOL_INFO.signatories.bendahara.name}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">
                    Yogyakarta, {formatDateId(payroll.paidAt || new Date().toISOString())}
                  </p>
                  <p className="font-medium text-slate-700 mt-0.5">
                    {SCHOOL_INFO.signatories.kasir.role}
                  </p>
                  <div className="h-10" />
                  <p className="font-semibold text-slate-900 border-t border-slate-300 pt-1.5">
                    {SCHOOL_INFO.signatories.kasir.name}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
