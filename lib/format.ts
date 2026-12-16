import {
  EmployeeRecord,
  MAX_LENGTHS,
  PaymentRecord,
  PaymentType,
  PayrollRecord,
  SCHOOL_INFO,
  StudentRecord,
  VA_PREFIXES,
} from './types';

export function clampString(value: string | undefined | null, max: number): string {
  if (!value) return '';
  return value.trim().slice(0, max);
}

export function sanitizeId(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, MAX_LENGTHS.id);
  return cleaned || `id_${Date.now()}`;
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatDateId(isoDate: string): string {
  if (!isoDate) return '-';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

export function formatDateTimeId(isoDate: string): string {
  if (!isoDate) return '-';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return monthKey;
  return `${MONTH_NAMES_ID[monthIdx]} ${year}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getRecentMonthKeys(count = 12): string[] {
  const keys: string[] = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    keys.push(`${y}-${m}`);
  }
  return keys;
}

export function generateStudentVas(nis: string): {
  vaSpp: string;
  vaKegiatan: string;
  vaEkskul: string;
} {
  const numericNis = nis.replace(/\D/g, '').padStart(6, '0').slice(-8);
  return {
    vaSpp: `${VA_PREFIXES['SPP Bulanan'].code}${numericNis}`,
    vaKegiatan: `${VA_PREFIXES['Uang Kegiatan Tahunan'].code}${numericNis}`,
    vaEkskul: `${VA_PREFIXES['Uang Ekskul Per Semester'].code}${numericNis}`,
  };
}

export function getVaForType(student: StudentRecord, paymentType: PaymentType): string {
  if (paymentType === 'SPP Bulanan') return student.vaSpp;
  if (paymentType === 'Uang Kegiatan Tahunan') return student.vaKegiatan;
  return student.vaEkskul;
}

export function generateReceiptNumber(monthKey: string, suffix?: string): string {
  const compactMonth = monthKey.replace('-', '') || '202612';
  const rand = suffix || String(Math.floor(1000 + Math.random() * 9000));
  return `KWT/SBG/${compactMonth}/${rand}`.slice(0, MAX_LENGTHS.receiptNumber);
}

export function normalizeWaNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function buildWaReminderMessage(payment: PaymentRecord, parentName?: string): string {
  const sapaan = parentName ? `Yth. Bapak/Ibu ${parentName}` : 'Yth. Bapak/Ibu Orang Tua/Wali';
  return [
    `${sapaan},`,
    ``,
    `Informasi Administrasi Keuangan *${SCHOOL_INFO.schoolName}* (${SCHOOL_INFO.portalName}):`,
    `• Nama Siswa : *${payment.studentName}* (NIS: ${payment.nis} · Kelas ${payment.className})`,
    `• Jenis Tagihan : ${payment.paymentType}`,
    `• Periode : ${payment.period}`,
    `• Nominal : *${formatRupiah(payment.amount)}*`,
    `• Nomor Virtual Account : *${payment.virtualAccount}*`,
    `• Status : ${payment.status}`,
    ``,
    `Mohon melakukan pembayaran melalui nomor Virtual Account di atas dan melakukan konfirmasi melalui portal SIABOGO.`,
    `Terima kasih atas kerja sama Bapak/Ibu.`,
    ``,
    `Salam hangat,`,
    `Tata Usaha & Keuangan ${SCHOOL_INFO.schoolName}`,
  ].join('\n');
}

export function buildWaReceiptMessage(payment: PaymentRecord, parentName?: string): string {
  const sapaan = parentName ? `Yth. Bapak/Ibu ${parentName}` : 'Yth. Bapak/Ibu Orang Tua/Wali';
  return [
    `${sapaan},`,
    ``,
    `Terima kasih. Pembayaran atas nama *${payment.studentName}* (NIS: ${payment.nis}) telah kami terima dan berstatus *LUNAS*.`,
    `• No. Kwitansi : ${payment.receiptNumber}`,
    `• Jenis Pembayaran : ${payment.paymentType} (${payment.period})`,
    `• Nominal : *${formatRupiah(payment.amount)}*`,
    `• Virtual Account : ${payment.virtualAccount}`,
    `• Tanggal Bayar : ${formatDateId(payment.paidAt)}`,
    ``,
    `Kwitansi digital resmi berstempel sekolah dapat diunduh langsung pada dashboard Orang Tua di portal SIABOGO.`,
  ].join('\n');
}

export function buildWaLink(waNumber: string, message: string): string {
  const normalized = normalizeWaNumber(waNumber);
  const encoded = encodeURIComponent(message);
  if (!normalized) return `https://wa.me/?text=${encoded}`;
  return `https://wa.me/${normalized}?text=${encoded}`;
}

export function buildMailtoLink(email: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// Indonesian Terbilang converter
const SATUAN = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];

function terbilangCore(n: number): string {
  if (n < 12) return SATUAN[n];
  if (n < 20) return `${terbilangCore(n - 10)} Belas`;
  if (n < 100) return `${terbilangCore(Math.floor(n / 10))} Puluh ${terbilangCore(n % 10)}`.trim();
  if (n < 200) return `Seratus ${terbilangCore(n - 100)}`.trim();
  if (n < 1000) return `${terbilangCore(Math.floor(n / 100))} Ratus ${terbilangCore(n % 100)}`.trim();
  if (n < 2000) return `Seribu ${terbilangCore(n - 1000)}`.trim();
  if (n < 1000000) return `${terbilangCore(Math.floor(n / 1000))} Ribu ${terbilangCore(n % 1000)}`.trim();
  if (n < 1000000000) return `${terbilangCore(Math.floor(n / 1000000))} Juta ${terbilangCore(n % 1000000)}`.trim();
  return `${terbilangCore(Math.floor(n / 1000000000))} Miliar ${terbilangCore(n % 1000000000)}`.trim();
}

export function terbilangRupiah(amount: number): string {
  const rounded = Math.max(0, Math.floor(amount || 0));
  if (rounded === 0) return 'Nol Rupiah';
  return `${terbilangCore(rounded)} Rupiah`;
}

export interface ParsedCsvStudent {
  nis: string;
  name: string;
  className: string;
  parentName: string;
  parentWa: string;
  parentEmail: string;
  vaSpp: string;
  vaKegiatan: string;
  vaEkskul: string;
  sppNominal: number;
  kegiatanNominal: number;
  ekskulNominal: number;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseStudentCsv(text: string): { rows: ParsedCsvStudent[]; errors: string[] } {
  const cleanText = text.replace(/^\uFEFF/, '');
  const lines = cleanText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { rows: [], errors: ['File CSV harus memiliki baris header dan minimal 1 baris data siswa.'] };
  }

  const headerLine = lines[0];
  let semicolonCount = 0;
  let commaCount = 0;
  let inHeaderQuotes = false;
  for (let i = 0; i < headerLine.length; i++) {
    const ch = headerLine[i];
    if (ch === '"') {
      inHeaderQuotes = !inHeaderQuotes;
    } else if (!inHeaderQuotes) {
      if (ch === ';') semicolonCount++;
      else if (ch === ',') commaCount++;
    }
  }
  const delimiter = semicolonCount > commaCount ? ';' : ',';
  const headers = splitCsvLine(headerLine, delimiter).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9]/g, '')
  );

  const findIndex = (candidates: string[]): number =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const idxName = findIndex(['namasiswa', 'nama', 'studentname', 'name']);
  const idxNis = findIndex(['nis', 'nisn']);
  const idxClass = findIndex(['kelas', 'class']);
  const idxParentName = findIndex(['namaorangtua', 'orangtua', 'wali', 'parentname']);
  const idxParentWa = findIndex(['nowa', 'wa', 'whatsapp', 'telepon', 'hp', 'parentwa']);
  const idxEmail = findIndex(['akungoogle', 'email', 'google', 'parentemail']);
  const idxVaSpp = findIndex(['vaspp']);
  const idxVaKegiatan = findIndex(['vakegiatan']);
  const idxVaEkskul = findIndex(['vaekskul']);
  const idxSppNom = findIndex(['nominalspp', 'spp']);
  const idxKegNom = findIndex(['nominalkegiatan', 'kegiatan']);
  const idxEksNom = findIndex(['nominalekskul', 'ekskul']);

  if (idxName === -1 || idxNis === -1) {
    return {
      rows: [],
      errors: ['Header CSV wajib memuat kolom "nama_siswa" dan "nis".'],
    };
  }

  const rows: ParsedCsvStudent[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    const name = clampString(cols[idxName], MAX_LENGTHS.name);
    const nis = clampString(cols[idxNis], MAX_LENGTHS.nis);

    if (!name || !nis) {
      errors.push(`Baris ${i + 1}: Nama siswa atau NIS kosong.`);
      continue;
    }

    const generated = generateStudentVas(nis);
    const parseNominal = (idx: number, fallback: number): number => {
      if (idx === -1) return fallback;
      const raw = (cols[idx] || '').trim();
      if (!raw) return fallback;
      const withoutCents = raw.replace(/rp/gi, '').replace(/\s+/g, '').replace(/([.,]00)$/, '');
      const digits = withoutCents.replace(/\D/g, '');
      if (!digits) return fallback;
      const num = Number(digits);
      return Number.isFinite(num) && num >= 0 ? num : fallback;
    };

    rows.push({
      name,
      nis,
      className: clampString(idxClass !== -1 ? cols[idxClass] : '1A', MAX_LENGTHS.className) || '1A',
      parentName: clampString(idxParentName !== -1 ? cols[idxParentName] : '', MAX_LENGTHS.name),
      parentWa: normalizeWaNumber(clampString(idxParentWa !== -1 ? cols[idxParentWa] : '', MAX_LENGTHS.waNumber)),
      parentEmail: clampString(idxEmail !== -1 ? cols[idxEmail] : '', MAX_LENGTHS.email).toLowerCase(),
      vaSpp: clampString(idxVaSpp !== -1 ? cols[idxVaSpp] : '', MAX_LENGTHS.va) || generated.vaSpp,
      vaKegiatan: clampString(idxVaKegiatan !== -1 ? cols[idxVaKegiatan] : '', MAX_LENGTHS.va) || generated.vaKegiatan,
      vaEkskul: clampString(idxVaEkskul !== -1 ? cols[idxVaEkskul] : '', MAX_LENGTHS.va) || generated.vaEkskul,
      sppNominal: parseNominal(idxSppNom, 350000),
      kegiatanNominal: parseNominal(idxKegNom, 1200000),
      ekskulNominal: parseNominal(idxEksNom, 250000),
    });
  }

  return { rows, errors };
}

export function generateCsvTemplate(): string {
  return [
    'nama_siswa,nis,kelas,nama_orangtua,no_wa_orangtua,akun_google,va_spp,va_kegiatan,va_ekskul,nominal_spp,nominal_kegiatan,nominal_ekskul',
    'Clara Wijaya,2026001,4A,Bapak Hendra Wijaya,081234567890,hendra.wijaya@gmail.com,881012026001,881022026001,881032026001,350000,1200000,250000',
    'Bagas Pratama,2026002,5B,Ibu Sari Pratama,081398765432,sari.pratama@gmail.com,881012026002,881022026002,881032026002,350000,1200000,250000',
  ].join('\n');
}

export function generateSlipNumber(monthKey: string, suffix?: string): string {
  const compactMonth = monthKey.replace('-', '') || '202612';
  const rand = suffix || String(Math.floor(100 + Math.random() * 900));
  return `SLIP/SBG/${compactMonth}/${rand}`.slice(0, MAX_LENGTHS.receiptNumber);
}

function nonNeg(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function normalizeEmployee(raw: Record<string, unknown> & { id: string }): EmployeeRecord {
  const baseSalary = nonNeg(raw.baseSalary);
  const positionAllowance =
    raw.positionAllowance !== undefined ? nonNeg(raw.positionAllowance) : nonNeg(raw.functionalAllowance);
  const riceAllowance = nonNeg(raw.riceAllowance);
  const overtimeAllowance = nonNeg(raw.overtimeAllowance);
  const otherAllowance =
    raw.otherAllowance !== undefined ? nonNeg(raw.otherAllowance) : nonNeg(raw.transportAllowance);

  const bpjsHealthDeduction =
    raw.bpjsHealthDeduction !== undefined
      ? nonNeg(raw.bpjsHealthDeduction)
      : nonNeg(raw.bpjsDeduction);
  const bpjsEmploymentDeduction = nonNeg(raw.bpjsEmploymentDeduction);
  const socialFundDeduction = nonNeg(raw.socialFundDeduction);
  const savingsDeduction = nonNeg(raw.savingsDeduction);
  const loanDeduction = nonNeg(raw.loanDeduction);
  const otherDeduction = nonNeg(raw.otherDeduction);

  return {
    id: raw.id,
    nip: String(raw.nip || ''),
    name: String(raw.name || ''),
    position: String(raw.position || ''),
    category: (raw.category as EmployeeRecord['category']) || 'Tenaga Pendidik',
    email: String(raw.email || ''),
    waNumber: String(raw.waNumber || ''),
    bankName: String(raw.bankName || ''),
    bankAccount: String(raw.bankAccount || ''),
    userUid: String(raw.userUid || ''),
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
    status: (raw.status as EmployeeRecord['status']) || 'Aktif',
  };
}

export function getEmployeeGrossEstimate(emp: EmployeeRecord): number {
  return (
    nonNeg(emp.baseSalary) +
    nonNeg(emp.positionAllowance) +
    nonNeg(emp.riceAllowance) +
    nonNeg(emp.overtimeAllowance) +
    nonNeg(emp.otherAllowance)
  );
}

export function getEmployeeDeductionEstimate(emp: EmployeeRecord): number {
  return (
    nonNeg(emp.bpjsHealthDeduction) +
    nonNeg(emp.bpjsEmploymentDeduction) +
    nonNeg(emp.socialFundDeduction) +
    nonNeg(emp.savingsDeduction) +
    nonNeg(emp.loanDeduction) +
    nonNeg(emp.otherDeduction)
  );
}

export function getEmployeeNetEstimate(emp: EmployeeRecord): number {
  return Math.max(0, getEmployeeGrossEstimate(emp) - getEmployeeDeductionEstimate(emp));
}

export function normalizePayroll(raw: Record<string, unknown> & { id: string }): PayrollRecord {
  const baseSalary = nonNeg(raw.baseSalary);
  const positionAllowance =
    raw.positionAllowance !== undefined ? nonNeg(raw.positionAllowance) : nonNeg(raw.functionalAllowance);
  const riceAllowance = nonNeg(raw.riceAllowance);
  const overtimeAllowance = nonNeg(raw.overtimeAllowance);
  const otherAllowance =
    raw.otherAllowance !== undefined
      ? nonNeg(raw.otherAllowance)
      : nonNeg(raw.transportAllowance) + nonNeg(raw.bonus);

  const grossSalary =
    baseSalary + positionAllowance + riceAllowance + overtimeAllowance + otherAllowance;

  const bpjsHealthDeduction =
    raw.bpjsHealthDeduction !== undefined
      ? nonNeg(raw.bpjsHealthDeduction)
      : nonNeg(raw.bpjsDeduction);
  const bpjsEmploymentDeduction = nonNeg(raw.bpjsEmploymentDeduction);
  const socialFundDeduction = nonNeg(raw.socialFundDeduction);
  const savingsDeduction = nonNeg(raw.savingsDeduction);
  const loanDeduction = nonNeg(raw.loanDeduction);
  const otherDeduction = nonNeg(raw.otherDeduction);

  const totalDeduction =
    bpjsHealthDeduction +
    bpjsEmploymentDeduction +
    socialFundDeduction +
    savingsDeduction +
    loanDeduction +
    otherDeduction;

  const netSalary = Math.max(0, grossSalary - totalDeduction);

  return {
    id: raw.id,
    employeeId: String(raw.employeeId || ''),
    employeeName: String(raw.employeeName || ''),
    nip: String(raw.nip || ''),
    position: String(raw.position || ''),
    category: (raw.category as PayrollRecord['category']) || 'Tenaga Pendidik',
    monthKey: String(raw.monthKey || ''),
    period: String(raw.period || ''),
    slipNumber: String(raw.slipNumber || ''),
    baseSalary,
    positionAllowance,
    riceAllowance,
    overtimeAllowance,
    otherAllowance,
    grossSalary,
    bpjsHealthDeduction,
    bpjsEmploymentDeduction,
    socialFundDeduction,
    savingsDeduction,
    loanDeduction,
    otherDeduction,
    totalDeduction,
    netSalary,
    bankName: String(raw.bankName || ''),
    bankAccount: String(raw.bankAccount || ''),
    status: (raw.status as PayrollRecord['status']) || 'Draft',
    paidAt: String(raw.paidAt || ''),
    notes: String(raw.notes || ''),
  };
}

export function buildWaSalarySlipMessage(payroll: PayrollRecord): string {
  return [
    `Yth. Bapak/Ibu *${payroll.employeeName}* (${payroll.position}),`,
    ``,
    `Informasi Penggajian *${SCHOOL_INFO.schoolName}* (${SCHOOL_INFO.portalName}):`,
    `• Periode : ${payroll.period}`,
    `• Nomor Slip : ${payroll.slipNumber}`,
    `• Gaji Kotor : ${formatRupiah(payroll.grossSalary)}`,
    `• Total Potongan : ${formatRupiah(payroll.totalDeduction)}`,
    `• *Gaji Bersih Diterima* : *${formatRupiah(payroll.netSalary)}*`,
    `• Rekening Tujuan : ${payroll.bankName || '-'} (${payroll.bankAccount || '-'})`,
    `• Status : ${payroll.status}`,
    ``,
    `Rincian komponen penerimaan & potongan serta Slip Gaji digital berstempel resmi dapat diunduh dalam format PDF melalui portal SIABOGO.`,
    ``,
    `Hormat kami,`,
    `Tata Usaha & Bendahara ${SCHOOL_INFO.schoolName}`,
  ].join('\n');
}

