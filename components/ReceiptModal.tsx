'use client';

import React from 'react';
import { Download, Printer, X, CheckCircle2 } from 'lucide-react';
import { PaymentRecord, SCHOOL_INFO, StudentRecord } from '@/lib/types';
import { formatDateId, formatRupiah, terbilangRupiah } from '@/lib/format';
import { downloadReceiptPdf } from '@/lib/pdf';

interface ReceiptModalProps {
  payment: PaymentRecord | null;
  student?: StudentRecord | null;
  onClose: () => void;
}

export function ReceiptModal({ payment, student, onClose }: ReceiptModalProps) {
  if (!payment) return null;

  const handleDownloadPdf = () => {
    downloadReceiptPdf(payment, student);
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full shadow-lg overflow-hidden my-auto">
        {/* Top Modal Controls */}
        <div className="no-print flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h2 id="receipt-modal-title" className="text-base font-semibold text-slate-900">
              Kwitansi Pembayaran Digital Resmi
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {payment.receiptNumber || 'Belum diterbitkan'} · {formatDateId(payment.paidAt)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup kwitansi"
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Official Printable Receipt Document */}
        <div className="p-6 sm:p-8 bg-white">
          <div className="border-2 border-slate-900 p-5 sm:p-6 relative">
            <div className="border border-slate-300 p-5 sm:p-6">
              {/* Kop Sekolah */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b-2 border-emerald-700">
                <div className="flex items-start gap-3.5">
                  <div className="w-12 h-12 rounded-lg bg-emerald-700 text-white flex items-center justify-center font-bold text-sm tracking-wide shrink-0">
                    SBG
                  </div>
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
                    KWITANSI PEMBAYARAN
                  </div>
                  <div className="text-xs font-mono font-semibold text-slate-900 mt-1 tabular-nums">
                    No: {payment.receiptNumber || '-'}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Tanggal: {formatDateId(payment.paidAt)}
                  </div>
                </div>
              </div>

              {/* Transaction Details */}
              <div className="mt-5 space-y-2.5 text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-1">
                  <span className="sm:col-span-4 text-slate-500">Sudah Terima Dari</span>
                  <span className="sm:col-span-8 font-medium text-slate-900">
                    {student?.parentName
                      ? `${student.parentName} (Orang Tua / Wali Siswa)`
                      : 'Orang Tua / Wali Siswa'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-1">
                  <span className="sm:col-span-4 text-slate-500">Nama Siswa / NIS</span>
                  <span className="sm:col-span-8 font-semibold text-slate-900">
                    {payment.studentName} · NIS <span className="font-mono">{payment.nis}</span> · Kelas {payment.className}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-1">
                  <span className="sm:col-span-4 text-slate-500">Jenis Pembayaran</span>
                  <span className="sm:col-span-8 text-slate-900">
                    {payment.paymentType} — Periode {payment.period}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-1">
                  <span className="sm:col-span-4 text-slate-500">Virtual Account</span>
                  <span className="sm:col-span-8 font-mono text-slate-900 tabular-nums">
                    {payment.virtualAccount} ({payment.paymentMethod || 'Virtual Account'})
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-1">
                  <span className="sm:col-span-4 text-slate-500">Terbilang</span>
                  <span className="sm:col-span-8 italic text-slate-800">
                    # {terbilangRupiah(payment.amount)} #
                  </span>
                </div>
              </div>

              {/* Amount & Official School Stamp */}
              <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="bg-emerald-50 border border-emerald-700/40 rounded-lg px-4 py-3 min-w-[230px]">
                  <div className="text-[11px] font-semibold text-emerald-800 tracking-wide">
                    JUMLAH DIBAYAR
                  </div>
                  <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-0.5">
                    {formatRupiah(payment.amount)}
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>LUNAS TERVERIFIKASI</span>
                  </div>

                  {/* Institutional School Seal / Stamp */}
                  <div
                    className="w-24 h-24 rounded-full border-2 border-emerald-700/80 flex items-center justify-center p-1 select-none shrink-0"
                    aria-label="Stempel Sah SD Bopkri Gondolayu Yogyakarta"
                  >
                    <div className="w-full h-full rounded-full border border-emerald-700/60 flex flex-col items-center justify-center text-center px-1 text-emerald-800">
                      <span className="text-[6.5px] font-bold leading-tight tracking-wider">
                        SD BOPKRI GONDOLAYU
                      </span>
                      <span className="my-1 px-1.5 py-0.5 border-y border-emerald-700/60 text-[8.5px] font-extrabold tracking-widest">
                        LUNAS
                      </span>
                      <span className="text-[6px] font-semibold leading-tight">
                        YOGYAKARTA · SAH
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3 Official Signatories */}
              <div className="mt-8 pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-6 text-center text-xs">
                <div>
                  <p className="text-slate-500">Mengetahui,</p>
                  <p className="font-medium text-slate-700 mt-0.5">
                    {SCHOOL_INFO.signatories.kepalaSekolah.role}
                  </p>
                  <div className="h-12" />
                  <p className="font-semibold text-slate-900 border-t border-slate-300 pt-1.5">
                    {SCHOOL_INFO.signatories.kepalaSekolah.name}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">&nbsp;</p>
                  <p className="font-medium text-slate-700 mt-0.5">
                    {SCHOOL_INFO.signatories.bendahara.role}
                  </p>
                  <div className="h-12" />
                  <p className="font-semibold text-slate-900 border-t border-slate-300 pt-1.5">
                    {SCHOOL_INFO.signatories.bendahara.name}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Yogyakarta, {formatDateId(payment.paidAt)}</p>
                  <p className="font-medium text-slate-700 mt-0.5">
                    {SCHOOL_INFO.signatories.kasir.role}
                  </p>
                  <div className="h-12" />
                  <p className="font-semibold text-slate-900 border-t border-slate-300 pt-1.5">
                    {SCHOOL_INFO.signatories.kasir.name}
                  </p>
                </div>
              </div>

              <p className="mt-5 text-[11px] text-center text-slate-500">
                Bukti pembayaran sah diterbitkan oleh {SCHOOL_INFO.portalName} · {SCHOOL_INFO.schoolName}.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
