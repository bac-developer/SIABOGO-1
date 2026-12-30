import { jsPDF } from 'jspdf';
import { PaymentRecord, PayrollRecord, SCHOOL_INFO, StudentRecord } from './types';
import { formatDateId, formatMonthLabel, formatRupiah, terbilangRupiah } from './format';

let cachedLogoDataUrl: string | null | undefined;

async function loadSchoolLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl !== undefined) return cachedLogoDataUrl;
  if (typeof window === 'undefined') return null;
  try {
    const res = await fetch(SCHOOL_INFO.logoUrl);
    if (!res.ok) {
      cachedLogoDataUrl = null;
      return null;
    }
    const blob = await res.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    cachedLogoDataUrl = dataUrl;
    return dataUrl;
  } catch {
    cachedLogoDataUrl = null;
    return null;
  }
}

function drawSchoolLogoInPdf(
  doc: jsPDF,
  logoDataUrl: string | null,
  x: number,
  y: number,
  size: number
) {
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', x, y, size, size);
      return;
    } catch {
      // Fallback below if PNG embedding fails
    }
  }
  doc.setFillColor(21, 128, 61);
  doc.roundedRect(x, y, size, size, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('SBG', x + size / 2, y + size / 2 + 2.5, { align: 'center' });
}

function drawOfficialSchoolStamp(doc: jsPDF, cx: number, cy: number) {
  doc.saveGraphicsState();
  // Deep institutional ink stamp
  doc.setDrawColor(21, 128, 61);
  doc.setTextColor(21, 128, 61);

  // Outer double circle
  doc.setLineWidth(0.9);
  doc.circle(cx, cy, 18, 'S');
  doc.setLineWidth(0.35);
  doc.circle(cx, cy, 16, 'S');

  // Inner circle
  doc.setLineWidth(0.35);
  doc.circle(cx, cy, 10.5, 'S');

  // Stamp text
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.8);
  doc.text('SD BOPKRI GONDOLAYU', cx, cy - 12.2, { align: 'center' });
  doc.text('JETIS · YOGYAKARTA', cx, cy + 14.3, { align: 'center' });

  doc.setFontSize(8.2);
  doc.text('LUNAS', cx, cy - 0.8, { align: 'center' });
  doc.setFontSize(5.2);
  doc.text('BUKTI SAH', cx, cy + 3.8, { align: 'center' });
  doc.text('SIABOGO', cx, cy + 7.2, { align: 'center' });

  doc.restoreGraphicsState();
}

export async function downloadReceiptPdf(
  payment: PaymentRecord,
  student?: StudentRecord | null
): Promise<void> {
  const logoDataUrl = await loadSchoolLogoDataUrl();
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a5',
  });

  const pageWidth = 210;
  const margin = 14;

  // Outer frame border
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.rect(8, 8, pageWidth - 16, 132);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.rect(10, 10, pageWidth - 20, 128);

  // Header Kop Sekolah
  doc.setFillColor(248, 250, 252);
  doc.rect(10.5, 10.5, pageWidth - 21, 24, 'F');

  // Official school logo on left
  drawSchoolLogoInPdf(doc, logoDataUrl, margin, 13, 16);

  // School Name & Address
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(SCHOOL_INFO.schoolName.toUpperCase(), margin + 19, 18.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text(`${SCHOOL_INFO.portalFullName} (${SCHOOL_INFO.portalName})`, margin + 19, 23.2);
  doc.text(`${SCHOOL_INFO.address} · Telp. ${SCHOOL_INFO.phone}`, margin + 19, 27.5);

  // Receipt Title on top right
  doc.setTextColor(21, 128, 61);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('KWITANSI PEMBAYARAN', pageWidth - margin, 18.5, { align: 'right' });

  doc.setTextColor(51, 65, 85);
  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.text(`No: ${payment.receiptNumber || '-'}`, pageWidth - margin, 24, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Tanggal: ${formatDateId(payment.paidAt)}`, pageWidth - margin, 28.5, { align: 'right' });

  // Divider line
  doc.setDrawColor(21, 128, 61);
  doc.setLineWidth(0.7);
  doc.line(margin, 35, pageWidth - margin, 35);

  // Body Details Grid
  let y = 43;
  const labelX = margin;
  const colonX = margin + 42;
  const valueX = margin + 45;

  const rows: Array<[string, string, boolean?]> = [
    ['Sudah Terima Dari', `${student?.parentName ? `${student.parentName} (Orang Tua/Wali)` : 'Orang Tua / Wali Siswa'}`],
    ['Nama Siswa / NIS', `${payment.studentName}  ·  NIS: ${payment.nis}  ·  Kelas ${payment.className}`, true],
    ['Jenis Pembayaran', `${payment.paymentType}  —  Periode ${payment.period}`],
    ['Nomor Virtual Account', `${payment.virtualAccount} (${payment.paymentMethod || 'Virtual Account'})`],
    ['Terbilang', `# ${terbilangRupiah(payment.amount)} #`],
  ];

  for (const [label, val, bold] of rows) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(label, labelX, y);
    doc.text(':', colonX, y);

    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(val, valueX, y);
    y += 7;
  }

  // Nominal Box
  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(21, 128, 61);
  doc.setLineWidth(0.4);
  doc.roundedRect(margin, y + 1, 78, 12, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(21, 128, 61);
  doc.text('JUMLAH DIBAYAR', margin + 4, y + 5.5);
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(formatRupiah(payment.amount), margin + 4, y + 10.5);

  // Status badge text on right of Nominal Box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(21, 128, 61);
  doc.text('STATUS: LUNAS TERVERIFIKASI', margin + 84, y + 8.5);

  // Official Stamp placed cleanly beside Kasir signature area
  drawOfficialSchoolStamp(doc, pageWidth - 68, y + 18);

  // Signatory Block (Kasir Only)
  const sigY = 104;
  const col3X = pageWidth - margin - 28;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);

  doc.text(`Yogyakarta, ${formatDateId(payment.paidAt)}`, col3X, sigY - 4, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.kasir.role, col3X, sigY, { align: 'center' });

  // Signature line & cashier name
  const nameY = sigY + 21;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);

  doc.text(
    payment.cashierName?.trim() || SCHOOL_INFO.signatories.kasir.name,
    col3X,
    nameY,
    { align: 'center', maxWidth: 58 }
  );

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.25);
  doc.line(col3X - 28, nameY - 3.5, col3X + 28, nameY - 3.5);

  // Footer note
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Dokumen ini diterbitkan secara elektronik oleh sistem ${SCHOOL_INFO.portalName} ${SCHOOL_INFO.schoolName} dan merupakan bukti pembayaran sah.`,
    pageWidth / 2,
    134.5,
    { align: 'center' }
  );

  const safeFilename = `Kwitansi_${payment.nis}_${payment.receiptNumber.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
  doc.save(safeFilename);
}

export async function downloadMonthlyReportPdf(params: {
  monthLabel: string;
  monthKey: string;
  payments: PaymentRecord[];
  totalTarget: number;
  totalCollected: number;
  totalPending: number;
  totalUnpaid: number;
}): Promise<void> {
  const logoDataUrl = await loadSchoolLogoDataUrl();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const margin = 15;

  // Kop Sekolah
  drawSchoolLogoInPdf(doc, logoDataUrl, margin, 13, 14);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(SCHOOL_INFO.schoolName.toUpperCase(), margin + 17, 18.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(`${SCHOOL_INFO.portalFullName} · ${SCHOOL_INFO.address} · Telp. ${SCHOOL_INFO.phone}`, margin + 17, 24);

  doc.setDrawColor(21, 128, 61);
  doc.setLineWidth(0.7);
  doc.line(margin, 29, pageWidth - margin, 29);

  // Title
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`LAPORAN REALISASI PEMBAYARAN BULANAN — ${params.monthLabel.toUpperCase()}`, margin, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Dicetak otomatis melalui SIABOGO pada ${formatDateId(new Date().toISOString())}`, margin, 43);

  // Summary Metrics Row
  const boxW = (pageWidth - margin * 2 - 9) / 4;
  const summaryBoxes = [
    { label: 'Total Tagihan', value: formatRupiah(params.totalTarget) },
    { label: 'Terkumpul (Lunas)', value: formatRupiah(params.totalCollected) },
    { label: 'Menunggu Verifikasi', value: formatRupiah(params.totalPending) },
    { label: 'Tunggakan', value: formatRupiah(params.totalUnpaid) },
  ];

  summaryBoxes.forEach((box, idx) => {
    const x = margin + idx * (boxW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, 48, boxW, 18, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(box.label, x + 3, 54);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(box.value, x + 3, 61.5);
  });

  // Table Header
  let y = 75;
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, pageWidth - margin * 2, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text('NIS', margin + 2, y + 5.3);
  doc.text('Nama Siswa', margin + 22, y + 5.3);
  doc.text('Kelas', margin + 68, y + 5.3);
  doc.text('Jenis Pembayaran', margin + 82, y + 5.3);
  doc.text('Nominal', margin + 135, y + 5.3);
  doc.text('Status', margin + 164, y + 5.3);
  y += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);

  const maxRowsPerPage = 24;
  params.payments.slice(0, maxRowsPerPage).forEach((p, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, pageWidth - margin * 2, 7, 'F');
    }
    doc.setTextColor(15, 23, 42);
    doc.text(p.nis.slice(0, 10), margin + 2, y + 4.8);
    doc.text(p.studentName.slice(0, 24), margin + 22, y + 4.8);
    doc.text(p.className.slice(0, 6), margin + 68, y + 4.8);
    doc.text(p.paymentType.slice(0, 26), margin + 82, y + 4.8);
    doc.text(formatRupiah(p.amount), margin + 135, y + 4.8);
    doc.text(p.status, margin + 164, y + 4.8);
    y += 7;
  });

  if (params.payments.length > maxRowsPerPage) {
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(100, 116, 139);
    doc.text(
      `... dan ${params.payments.length - maxRowsPerPage} transaksi lainnya (ekspor CSV untuk rincian lengkap).`,
      margin,
      y + 6
    );
    y += 10;
  }

  // Signatories
  const sigY = Math.max(y + 18, 242);
  const col1X = margin + 28;
  const col2X = pageWidth / 2;
  const col3X = pageWidth - margin - 28;

  drawOfficialSchoolStamp(doc, pageWidth - 42, sigY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Mengetahui,', col1X, sigY - 4, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.kepalaSekolah.role, col1X, sigY, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.bendahara.role, col2X, sigY, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.kasir.role, col3X, sigY, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(SCHOOL_INFO.signatories.kepalaSekolah.name, col1X, sigY + 20, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.bendahara.name, col2X, sigY + 20, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.kasir.name, col3X, sigY + 20, { align: 'center' });

  doc.save(`Laporan_Bulanan_SIABOGO_${params.monthKey}.pdf`);
}

export async function downloadSalarySlipPdf(payroll: PayrollRecord): Promise<void> {
  const logoDataUrl = await loadSchoolLogoDataUrl();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const margin = 16;

  // Outer Border (fits comfortably on 210x297mm A4)
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.rect(10, 10, pageWidth - 20, 232);

  // Kop Sekolah
  drawSchoolLogoInPdf(doc, logoDataUrl, margin, 14.5, 14);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(SCHOOL_INFO.schoolName.toUpperCase(), margin + 17, 19.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text(`${SCHOOL_INFO.portalFullName} (${SCHOOL_INFO.portalName})`, margin + 17, 24);
  doc.text(`${SCHOOL_INFO.address} · Telp. ${SCHOOL_INFO.phone}`, margin + 17, 28);

  doc.setTextColor(21, 128, 61);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('SLIP GAJI PEGAWAI', pageWidth - margin, 20, { align: 'right' });
  doc.setTextColor(51, 65, 85);
  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.text(`No: ${payroll.slipNumber}`, pageWidth - margin, 25, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Periode: ${payroll.period}`, pageWidth - margin, 29, { align: 'right' });

  doc.setDrawColor(21, 128, 61);
  doc.setLineWidth(0.7);
  doc.line(margin, 33, pageWidth - margin, 33);

  // Employee Identity Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, 37, pageWidth - margin * 2, 21, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text('Nama Pegawai', margin + 4, 43);
  doc.text('NIP / NUPTK', margin + 96, 43);
  doc.text('Jabatan / Kategori', margin + 4, 51.5);
  doc.text('Rekening Bank', margin + 96, 51.5);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(payroll.employeeName, margin + 35, 43);
  doc.text(payroll.nip || '-', margin + 123, 43);
  doc.text(`${payroll.position} (${payroll.category})`, margin + 35, 51.5);
  doc.text(`${payroll.bankName || '-'} · ${payroll.bankAccount || '-'}`, margin + 123, 51.5);

  // Earnings & Deductions Table
  let y = 64;
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, pageWidth - margin * 2, 7.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text('RINCIAN PENERIMAAN & POTONGAN', margin + 4, y + 5.1);
  doc.text('JUMLAH (IDR)', pageWidth - margin - 4, y + 5.1, { align: 'right' });
  y += 11.5;

  const lineItems: Array<[string, string, 'normal' | 'gross' | 'deduction' | 'totalDeduction']> = [
    ['Gaji Pokok', formatRupiah(payroll.baseSalary), 'normal'],
    ['Tunjangan Jabatan', formatRupiah(payroll.positionAllowance), 'normal'],
    ['Tunjangan Beras', formatRupiah(payroll.riceAllowance), 'normal'],
    ['Tunjangan Jam Tambahan', formatRupiah(payroll.overtimeAllowance), 'normal'],
    ['Tunjangan Lainnya', formatRupiah(payroll.otherAllowance), 'normal'],
    ['Total Penerimaan Kotor (Gross)', formatRupiah(payroll.grossSalary), 'gross'],
    ['Potongan BPJS Kesehatan', `- ${formatRupiah(payroll.bpjsHealthDeduction)}`, 'deduction'],
    ['Potongan BPJS Ketenagakerjaan', `- ${formatRupiah(payroll.bpjsEmploymentDeduction)}`, 'deduction'],
    ['Potongan Dana Sosial', `- ${formatRupiah(payroll.socialFundDeduction)}`, 'deduction'],
    ['Potongan Tabungan', `- ${formatRupiah(payroll.savingsDeduction)}`, 'deduction'],
    ['Potongan Kasbon', `- ${formatRupiah(payroll.loanDeduction)}`, 'deduction'],
    ['Potongan Lainnya', `- ${formatRupiah(payroll.otherDeduction)}`, 'deduction'],
    ['Total Potongan', `- ${formatRupiah(payroll.totalDeduction)}`, 'totalDeduction'],
  ];

  for (const [label, value, kind] of lineItems) {
    const isBold = kind === 'gross' || kind === 'totalDeduction';
    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setFontSize(8.4);
    if (kind === 'totalDeduction') {
      doc.setTextColor(185, 28, 28);
    } else if (kind === 'gross') {
      doc.setTextColor(15, 23, 42);
    } else {
      doc.setTextColor(51, 65, 85);
    }
    doc.text(label, margin + 4, y);
    doc.text(value, pageWidth - margin - 4, y, { align: 'right' });
    doc.setDrawColor(isBold ? 203 : 241, isBold ? 213 : 245, isBold ? 225 : 249);
    doc.line(margin, y + 2.1, pageWidth - margin, y + 2.1);
    y += 6.7;
  }

  // Net Salary Box
  y += 3;
  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(21, 128, 61);
  doc.setLineWidth(0.5);
  doc.roundedRect(margin, y, 112, 18, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(21, 128, 61);
  doc.text('GAJI BERSIH DITERIMA (TAKE-HOME PAY)', margin + 4, y + 5.5);
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(formatRupiah(payroll.netSalary), margin + 4, y + 12);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`# ${terbilangRupiah(payroll.netSalary)} #`, margin + 4, y + 16.2);

  // Stamp
  drawOfficialSchoolStamp(doc, pageWidth - 36, y + 10);

  // Signatories
  const sigY = y + 34;
  const col1X = margin + 28;
  const col2X = pageWidth / 2;
  const col3X = pageWidth - margin - 28;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Mengetahui,', col1X, sigY - 4, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.kepalaSekolah.role, col1X, sigY, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.bendahara.role, col2X, sigY, { align: 'center' });
  doc.text(`Yogyakarta, ${formatDateId(payroll.paidAt || new Date().toISOString())}`, col3X, sigY - 4, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.kasir.role, col3X, sigY, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(SCHOOL_INFO.signatories.kepalaSekolah.name, col1X, sigY + 18, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.bendahara.name, col2X, sigY + 18, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.kasir.name, col3X, sigY + 18, { align: 'center' });

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.25);
  doc.line(col1X - 28, sigY + 14.5, col1X + 28, sigY + 14.5);
  doc.line(col2X - 24, sigY + 14.5, col2X + 24, sigY + 14.5);
  doc.line(col3X - 24, sigY + 14.5, col3X + 24, sigY + 14.5);

  doc.save(`Slip_Gaji_${payroll.employeeName.replace(/[^a-zA-Z0-9]/g, '_')}_${payroll.monthKey}.pdf`);
}

export async function downloadMonthlyPayrollReportPdf(params: {
  monthLabel: string;
  monthKey: string;
  payrolls: PayrollRecord[];
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
}): Promise<void> {
  const logoDataUrl = await loadSchoolLogoDataUrl();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const margin = 15;

  drawSchoolLogoInPdf(doc, logoDataUrl, margin, 13, 14);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(SCHOOL_INFO.schoolName.toUpperCase(), margin + 17, 18.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Rekapitulasi Penggajian GTK & Karyawan · ${SCHOOL_INFO.address} · Telp. ${SCHOOL_INFO.phone}`,
    margin + 17,
    24
  );

  doc.setDrawColor(21, 128, 61);
  doc.setLineWidth(0.7);
  doc.line(margin, 29, pageWidth - margin, 29);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`LAPORAN PENGGAJIAN BULANAN — ${params.monthLabel.toUpperCase()}`, margin, 38);

  const boxW = (pageWidth - margin * 2 - 6) / 3;
  const boxes = [
    { label: 'Total Gaji Kotor', value: formatRupiah(params.totalGross) },
    { label: 'Total Potongan', value: formatRupiah(params.totalDeductions) },
    { label: 'Total Gaji Bersih Dibayarkan', value: formatRupiah(params.totalNet) },
  ];

  boxes.forEach((b, idx) => {
    const x = margin + idx * (boxW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, 44, boxW, 17, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(b.label, x + 3, 50);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(b.value, x + 3, 57);
  });

  let y = 69;
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, pageWidth - margin * 2, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text('Nama Pegawai', margin + 2, y + 5.3);
  doc.text('Jabatan', margin + 56, y + 5.3);
  doc.text('Gaji Kotor', margin + 104, y + 5.3);
  doc.text('Potongan', margin + 132, y + 5.3);
  doc.text('Gaji Bersih', margin + 158, y + 5.3);
  y += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  params.payrolls.slice(0, 24).forEach((p, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, pageWidth - margin * 2, 7, 'F');
    }
    doc.setTextColor(15, 23, 42);
    doc.text(p.employeeName.slice(0, 26), margin + 2, y + 4.8);
    doc.text(p.position.slice(0, 22), margin + 56, y + 4.8);
    doc.text(formatRupiah(p.grossSalary), margin + 104, y + 4.8);
    doc.text(formatRupiah(p.totalDeduction), margin + 132, y + 4.8);
    doc.text(formatRupiah(p.netSalary), margin + 158, y + 4.8);
    y += 7;
  });

  const sigY = Math.max(y + 18, 242);
  const col1X = margin + 28;
  const col2X = pageWidth / 2;
  const col3X = pageWidth - margin - 28;

  drawOfficialSchoolStamp(doc, pageWidth - 42, sigY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Mengetahui,', col1X, sigY - 4, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.kepalaSekolah.role, col1X, sigY, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.bendahara.role, col2X, sigY, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.kasir.role, col3X, sigY, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(SCHOOL_INFO.signatories.kepalaSekolah.name, col1X, sigY + 20, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.bendahara.name, col2X, sigY + 20, { align: 'center' });
  doc.text(SCHOOL_INFO.signatories.kasir.name, col3X, sigY + 20, { align: 'center' });

  doc.save(`Rekap_Penggajian_SIABOGO_${params.monthKey}.pdf`);
}

export type HistoryExportPeriodMode = 'harian' | 'bulanan' | 'tahunan';

export async function downloadTransactionHistoryPdf(params: {
  periodMode: HistoryExportPeriodMode;
  periodLabel: string;
  fileSuffix: string;
  statusFilterLabel: string;
  cashierName?: string;
  payments: PaymentRecord[];
  dateLabelByPaymentId?: Record<string, string>;
  totalAmount: number;
  totalCollected: number;
  totalPending: number;
  totalUnpaid: number;
}) {
  const logoDataUrl = await loadSchoolLogoDataUrl();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const drawHeader = () => {
    drawSchoolLogoInPdf(doc, logoDataUrl, margin, 9, 17);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(SCHOOL_INFO.schoolName.toUpperCase(), margin + 21, 15);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `${SCHOOL_INFO.address}  •  Telp. ${SCHOOL_INFO.phone}`,
      margin + 21,
      20.5
    );
    doc.text(
      `SIABOGO — Riwayat Transaksi Kasir`,
      margin + 21,
      25
    );

    doc.setDrawColor(21, 128, 61);
    doc.setLineWidth(0.7);
    doc.line(margin, 29, pageWidth - margin, 29);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(margin, 30.2, pageWidth - margin, 30.2);
  };

  // Column X offsets & max widths (total = 269 mm on A4 landscape with 14 mm margins)
  const cols = {
    no: { x: margin, w: 9 },
    tanggal: { x: margin + 9, w: 23 },
    receipt: { x: margin + 32, w: 31 },
    student: { x: margin + 63, w: 58 },
    type: { x: margin + 121, w: 38 },
    amount: { x: margin + 159, w: 25 },
    status: { x: margin + 184, w: 29 },
    method: { x: margin + 213, w: 22 },
    cashier: { x: margin + 235, w: 34 },
  };

  const drawTableHeader = (yPos: number) => {
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, yPos, contentWidth, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.text('No', cols.no.x + 1.8, yPos + 5.3);
    doc.text('Tanggal', cols.tanggal.x + 1.5, yPos + 5.3);
    doc.text('No. Kwitansi', cols.receipt.x + 1.5, yPos + 5.3);
    doc.text('NIS / Nama Siswa / Kelas', cols.student.x + 1.5, yPos + 5.3);
    doc.text('Jenis & Periode', cols.type.x + 1.5, yPos + 5.3);
    doc.text('Nominal', cols.amount.x + cols.amount.w - 1.5, yPos + 5.3, {
      align: 'right',
    });
    doc.text('Status', cols.status.x + 1.5, yPos + 5.3);
    doc.text('Metode', cols.method.x + 1.5, yPos + 5.3);
    doc.text('Kasir', cols.cashier.x + 1.5, yPos + 5.3);
    return yPos + 8;
  };

  drawHeader();

  const modeLabel =
    params.periodMode === 'harian'
      ? 'HARIAN'
      : params.periodMode === 'bulanan'
        ? 'BULANAN'
        : 'TAHUNAN';

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(
    `RIWAYAT TRANSAKSI PEMBAYARAN SISWA (${modeLabel}) — ${params.periodLabel.toUpperCase()}`,
    margin,
    37
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Filter Status: ${params.statusFilterLabel}  •  Jumlah Transaksi: ${params.payments.length}`,
    margin,
    42
  );

  // 4 Summary KPI Boxes
  const gap = 3;
  const boxW = (contentWidth - gap * 3) / 4;
  const boxes = [
    {
      label: 'Total Nominal Transaksi',
      value: formatRupiah(params.totalAmount),
      sub: `${params.payments.length} transaksi`,
      color: [15, 23, 42] as [number, number, number],
    },
    {
      label: 'Terkumpul (Lunas)',
      value: formatRupiah(params.totalCollected),
      sub: `${params.payments.filter((p) => p.status === 'Lunas').length} transaksi`,
      color: [21, 128, 61] as [number, number, number],
    },
    {
      label: 'Menunggu Verifikasi',
      value: formatRupiah(params.totalPending),
      sub: `${params.payments.filter((p) => p.status === 'Menunggu Verifikasi').length} transaksi`,
      color: [180, 83, 9] as [number, number, number],
    },
    {
      label: 'Belum Lunas / Tunggakan',
      value: formatRupiah(params.totalUnpaid),
      sub: `${params.payments.filter((p) => p.status === 'Belum Lunas').length} transaksi`,
      color: [185, 28, 28] as [number, number, number],
    },
  ];

  boxes.forEach((b, idx) => {
    const x = margin + idx * (boxW + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, 46, boxW, 17, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(b.label, x + 3, 51);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(b.color[0], b.color[1], b.color[2]);
    doc.text(b.value, x + 3, 56.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(b.sub, x + 3, 60.8);
  });

  let y = drawTableHeader(68);
  const rowH = 7.4;

  params.payments.forEach((p, idx) => {
    if (y + rowH > pageHeight - 18) {
      doc.addPage();
      drawHeader();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `RIWAYAT TRANSAKSI (${modeLabel}) — ${params.periodLabel.toUpperCase()} (Lanjutan)`,
        margin,
        36
      );
      y = drawTableHeader(40);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowH, 'F');
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.15);
    doc.line(margin, y + rowH, pageWidth - margin, y + rowH);

    const dateLabel =
      params.dateLabelByPaymentId?.[p.id] ||
      (p.paidAt ? formatDateId(p.paidAt) : '-');
    const studentText = `${p.nis} • ${p.studentName} (${p.className})`.slice(0, 38);
    const typeText = `${p.paymentType} • ${p.monthKey ? formatMonthLabel(p.monthKey) : '-'}`.slice(0, 26);
    const receiptText = (p.receiptNumber || '-').slice(0, 20);
    const methodText = (p.paymentMethod || '-').slice(0, 14);
    const cashierText = (p.cashierName || '-').slice(0, 21);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(15, 23, 42);
    doc.text(String(idx + 1), cols.no.x + 1.8, y + 4.9);
    doc.text(dateLabel.slice(0, 15), cols.tanggal.x + 1.5, y + 4.9);
    doc.text(receiptText, cols.receipt.x + 1.5, y + 4.9);
    doc.text(studentText, cols.student.x + 1.5, y + 4.9);
    doc.text(typeText, cols.type.x + 1.5, y + 4.9);

    doc.setFont('helvetica', 'bold');
    doc.text(formatRupiah(p.amount), cols.amount.x + cols.amount.w - 1.5, y + 4.9, {
      align: 'right',
    });

    if (p.status === 'Lunas') doc.setTextColor(21, 128, 61);
    else if (p.status === 'Menunggu Verifikasi') doc.setTextColor(180, 83, 9);
    else doc.setTextColor(185, 28, 28);
    doc.text(p.status, cols.status.x + 1.5, y + 4.9);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(methodText, cols.method.x + 1.5, y + 4.9);
    doc.text(cashierText, cols.cashier.x + 1.5, y + 4.9);

    y += rowH;
  });

  // Total row
  if (y + 9 > pageHeight - 18) {
    doc.addPage();
    drawHeader();
    y = 38;
  }
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, contentWidth, 8.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text(`TOTAL (${params.payments.length} transaksi)`, cols.type.x + 1.5, y + 5.3);
  doc.text(
    formatRupiah(params.totalAmount),
    cols.amount.x + cols.amount.w - 1.5,
    y + 5.3,
    { align: 'right' }
  );
  y += 8.2;

  // Kasir-only signatory block on the last page
  if (y + 42 > pageHeight - 14) {
    doc.addPage();
    drawHeader();
    y = 42;
  } else {
    y = Math.max(y + 12, pageHeight - 50);
  }

  const sigCenterX = pageWidth - margin - 34;
  drawOfficialSchoolStamp(doc, sigCenterX - 18, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Yogyakarta, ${formatDateId(new Date().toISOString())}`,
    sigCenterX,
    y,
    { align: 'center' }
  );
  doc.text(SCHOOL_INFO.signatories.kasir.role, sigCenterX, y + 4.5, {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(15, 23, 42);
  doc.text(
    params.cashierName?.trim() || SCHOOL_INFO.signatories.kasir.name,
    sigCenterX,
    y + 23.5,
    { align: 'center' }
  );
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.25);
  doc.line(sigCenterX - 24, y + 24.5, sigCenterX + 24, y + 24.5);

  // Page numbers & footer on every page
  const totalPages = doc.getNumberOfPages();
  const printedAt = new Date().toLocaleString('id-ID');
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Dicetak melalui SIABOGO ${SCHOOL_INFO.schoolName}  •  ${printedAt}`,
      margin,
      pageHeight - 7
    );
    doc.text(
      `Halaman ${i} dari ${totalPages}`,
      pageWidth - margin,
      pageHeight - 7,
      { align: 'right' }
    );
  }

  doc.save(`Riwayat_Transaksi_SIABOGO_${params.fileSuffix}.pdf`);
}
