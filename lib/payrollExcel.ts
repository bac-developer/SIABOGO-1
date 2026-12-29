import * as XLSX from 'xlsx';
import {
  EMPLOYEE_CATEGORIES,
  EmployeeCategory,
  EmployeeRecord,
  MAX_LENGTHS,
  PayrollStatus,
} from './types';
import { clampString, formatMonthLabel, getCurrentMonthKey } from './format';

export interface ParsedExcelPayrollRow {
  rowNumber: number;
  nip: string;
  employeeName: string;
  category: EmployeeCategory;
  position: string;
  monthKey: string;
  period: string;
  status: PayrollStatus;
  bankName: string;
  bankAccount: string;
  baseSalary: number;
  positionAllowance: number;
  riceAllowance: number;
  overtimeAllowance: number;
  otherAllowance: number;
  grossSalary: number;
  bpjsHealthDeduction: number;
  bpjsEmploymentDeduction: number;
  socialFundDeduction: number;
  savingsDeduction: number;
  loanDeduction: number;
  otherDeduction: number;
  totalDeduction: number;
  netSalary: number;
  notes: string;
}

const MONTH_NAME_MAP: Record<string, string> = {
  januari: '01',
  january: '01',
  jan: '01',
  februari: '02',
  february: '02',
  feb: '02',
  maret: '03',
  march: '03',
  mar: '03',
  april: '04',
  apr: '04',
  mei: '05',
  may: '05',
  juni: '06',
  june: '06',
  jun: '06',
  juli: '07',
  july: '07',
  jul: '07',
  agustus: '08',
  august: '08',
  agu: '08',
  aug: '08',
  september: '09',
  sep: '09',
  sept: '09',
  oktober: '10',
  october: '10',
  okt: '10',
  oct: '10',
  november: '11',
  nov: '11',
  desember: '12',
  december: '12',
  des: '12',
  dec: '12',
};

function normalizeHeader(cell: unknown): string {
  return String(cell ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function parseAmountCell(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) && val > 0 ? Math.round(val) : 0;
  }
  const str = String(val ?? '').trim();
  if (!str) return 0;

  // Handle formatted IDR like "Rp 3.500.000", "3.500.000,00", or "3,500,000.00"
  const strippedCurrency = str.replace(/rp/gi, '').replace(/\s+/g, '');
  // If ends with decimal ",00" or ".00", strip trailing cents
  const withoutCents = strippedCurrency.replace(/([.,]00)$/, '');
  const digits = withoutCents.replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const parsed = Number(digits);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
}

function parseMonthKeyCell(raw: unknown, fallbackMonthKey: string): string {
  const fallback = /^\d{4}-\d{2}$/.test(fallbackMonthKey)
    ? fallbackMonthKey
    : getCurrentMonthKey();

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}`;
    }
  }

  const text = String(raw ?? '').trim();
  if (!text) return fallback;

  // YYYY-MM or YYYY/MM
  const ymMatch = /^(\d{4})[-/](\d{1,2})(?:[-/]\d{1,2})?$/.exec(text);
  if (ymMatch) {
    const m = Number(ymMatch[2]);
    if (m >= 1 && m <= 12) {
      return `${ymMatch[1]}-${String(m).padStart(2, '0')}`;
    }
  }

  // MM/YYYY or MM-YYYY
  const myMatch = /^(\d{1,2})[-/](\d{4})$/.exec(text);
  if (myMatch) {
    const m = Number(myMatch[1]);
    if (m >= 1 && m <= 12) {
      return `${myMatch[2]}-${String(m).padStart(2, '0')}`;
    }
  }

  // "Desember 2026" or "Dec 2026"
  const lower = text.toLowerCase();
  const wordYearMatch = /([a-z]+)\s+(\d{4})/.exec(lower);
  if (wordYearMatch) {
    const monthCode = MONTH_NAME_MAP[wordYearMatch[1]];
    if (monthCode) {
      return `${wordYearMatch[2]}-${monthCode}`;
    }
  }

  return fallback;
}

function parseCategoryCell(raw: unknown, position: string): EmployeeCategory {
  const val = String(raw ?? '').trim().toLowerCase();
  if (val.includes('kepala')) return 'Kepala Sekolah';
  if (val.includes('kependidikan') || val.includes('tu') || val.includes('kasir') || val.includes('staf')) {
    return 'Tenaga Kependidikan';
  }
  if (val.includes('pendidik') || val.includes('guru')) {
    return 'Tenaga Pendidik';
  }

  const posLower = position.toLowerCase();
  if (posLower.includes('kepala sekolah')) return 'Kepala Sekolah';
  if (
    posLower.includes('tu') ||
    posLower.includes('tata usaha') ||
    posLower.includes('kasir') ||
    posLower.includes('operator') ||
    posLower.includes('administrasi') ||
    posLower.includes('pustakawan')
  ) {
    return 'Tenaga Kependidikan';
  }
  return EMPLOYEE_CATEGORIES[0];
}

function parseStatusCell(raw: unknown): PayrollStatus {
  const val = String(raw ?? '').trim().toLowerCase();
  if (
    val.includes('bayar') ||
    val.includes('lunas') ||
    val.includes('cair') ||
    val === 'paid' ||
    val === 'selesai'
  ) {
    return 'Dibayarkan';
  }
  if (val.includes('setuju') || val.includes('approve')) {
    return 'Disetujui Bendahara';
  }
  return 'Draft';
}

export function parsePayrollExcelFile(
  buffer: ArrayBuffer,
  defaultMonthKey: string
): { rows: ParsedExcelPayrollRow[]; errors: string[]; sheetName: string } {
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array' });
  } catch {
    return {
      rows: [],
      errors: ['File tidak dapat dibaca. Pastikan format file adalah Excel (.xlsx / .xls) atau CSV yang valid.'],
      sheetName: '',
    };
  }

  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    return {
      rows: [],
      errors: ['Workbook Excel tidak memiliki lembar kerja (sheet).'],
      sheetName: '',
    };
  }

  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });

  if (matrix.length < 2) {
    return {
      rows: [],
      errors: ['File Excel harus memuat baris header dan minimal 1 baris data penggajian.'],
      sheetName,
    };
  }

  // Locate header row within first 6 rows
  let headerRowIdx = -1;
  let headers: string[] = [];

  for (let r = 0; r < Math.min(6, matrix.length); r++) {
    const candidate = (matrix[r] || []).map(normalizeHeader);
    const hasName = candidate.some(
      (h) =>
        h.includes('namapegawai') ||
        h.includes('namagtk') ||
        h === 'nama' ||
        h === 'pegawai' ||
        h.includes('employeename')
    );
    const hasSalary = candidate.some(
      (h) => h.includes('gajipokok') || h.includes('basesalary') || h === 'gaji'
    );
    if (hasName && (hasSalary || candidate.some((h) => h.includes('tunjangan') || h.includes('nip')))) {
      headerRowIdx = r;
      headers = candidate;
      break;
    }
  }

  if (headerRowIdx === -1) {
    return {
      rows: [],
      errors: [
        'Header kolom Excel tidak dikenali. Wajib memuat minimal kolom "Nama Pegawai" dan "Gaji Pokok". Gunakan template resmi Excel SIABOGO.',
      ],
      sheetName,
    };
  }

  const findExactOrPartial = (exactList: string[], partialList: string[]): number => {
    const exactIdx = headers.findIndex((h) => exactList.includes(h));
    if (exactIdx !== -1) return exactIdx;
    return headers.findIndex((h) => partialList.some((p) => h.includes(p)));
  };

  const idxNip = findExactOrPartial(['nip', 'nuptk', 'nipnuptk'], ['nip', 'nuptk']);
  const idxName = findExactOrPartial(
    ['namapegawai', 'nama', 'namagtk', 'pegawai', 'employeename'],
    ['namapegawai', 'namagtk', 'employeename']
  );
  const idxCategory = findExactOrPartial(['kategori', 'category', 'jenjang'], ['kategori', 'category']);
  const idxPosition = findExactOrPartial(['jabatan', 'position'], ['jabatan']);
  const idxMonth = findExactOrPartial(['bulanyyyymm', 'bulan', 'monthkey', 'periode'], ['bulan', 'month', 'periode']);
  const idxStatus = findExactOrPartial(['status', 'statuspencairan'], ['status']);
  const idxBankName = findExactOrPartial(['namabank', 'bank', 'bankname'], ['namabank', 'bank']);
  const idxBankAccount = findExactOrPartial(
    ['norekening', 'rekening', 'bankaccount', 'norek'],
    ['rekening', 'bankaccount', 'norek']
  );

  // 5 Komponen Penerimaan
  const idxBaseSalary = findExactOrPartial(['gajipokok', 'pokok', 'basesalary'], ['gajipokok', 'basesalary']);
  const idxPosAllowance = findExactOrPartial(
    ['tunjanganjabatan', 'tunjjabatan', 'positionallowance'],
    ['tunjanganjabatan', 'tunjjabatan', 'positionallowance']
  );
  const idxRiceAllowance = findExactOrPartial(
    ['tunjanganberas', 'tunjberas', 'riceallowance', 'beras'],
    ['tunjanganberas', 'tunjberas', 'beras', 'rice']
  );
  const idxOvertimeAllowance = findExactOrPartial(
    ['tunjanganjamtambahan', 'tunjjamtambahan', 'jamtambahan', 'overtimeallowance'],
    ['jamtambahan', 'overtime']
  );
  const idxOtherAllowance = findExactOrPartial(
    ['tunjanganlainnya', 'tunjlainnya', 'tunjanganlain', 'otherallowance'],
    ['tunjanganlain', 'tunjlain', 'otherallowance']
  );

  // 6 Komponen Pengurang
  const idxBpjsHealth = findExactOrPartial(
    ['potonganbpjskesehatan', 'bpjskesehatan', 'bpjshealth', 'bpjshealthdeduction'],
    ['bpjskesehatan', 'bpjshealth']
  );
  const idxBpjsEmployment = findExactOrPartial(
    ['potonganbpjsketenagakerjaan', 'bpjsketenagakerjaan', 'bpjstk', 'bpjsemploymentdeduction'],
    ['bpjsketenagakerjaan', 'bpjstk', 'bpjsemployment']
  );
  const idxSocialFund = findExactOrPartial(
    ['potongandanasosial', 'danasosial', 'dansos', 'socialfunddeduction'],
    ['danasosial', 'dansos', 'socialfund']
  );
  const idxSavings = findExactOrPartial(
    ['potongantabungan', 'tabungan', 'savingsdeduction'],
    ['tabungan', 'savings']
  );
  const idxLoan = findExactOrPartial(
    ['potongankasbon', 'kasbon', 'pinjaman', 'loandeduction'],
    ['kasbon', 'pinjaman', 'loan']
  );
  const idxOtherDeduction = findExactOrPartial(
    ['potonganlainnya', 'potonganlain', 'otherdeduction'],
    ['potonganlain', 'otherdeduction']
  );

  const idxNotes = findExactOrPartial(['catatan', 'keterangan', 'notes'], ['catatan', 'keterangan', 'notes']);

  if (idxName === -1) {
    return {
      rows: [],
      errors: ['Kolom "Nama Pegawai" tidak ditemukan pada file Excel.'],
      sheetName,
    };
  }

  const rows: ParsedExcelPayrollRow[] = [];
  const errors: string[] = [];

  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const rowArr = matrix[r] || [];
    const hasAnyValue = rowArr.some((cell) => String(cell ?? '').trim() !== '');
    if (!hasAnyValue) continue;

    const employeeName = clampString(String(rowArr[idxName] ?? ''), MAX_LENGTHS.name);
    if (!employeeName) {
      errors.push(`Baris ${r + 1}: Nama pegawai kosong, baris dilewati.`);
      continue;
    }

    const nip = clampString(idxNip !== -1 ? String(rowArr[idxNip] ?? '') : '', MAX_LENGTHS.nip);
    const position =
      clampString(idxPosition !== -1 ? String(rowArr[idxPosition] ?? '') : '', MAX_LENGTHS.position) ||
      'Guru / Karyawan';
    const category = parseCategoryCell(idxCategory !== -1 ? rowArr[idxCategory] : '', position);
    const monthKey = parseMonthKeyCell(idxMonth !== -1 ? rowArr[idxMonth] : '', defaultMonthKey);
    const period = formatMonthLabel(monthKey);
    const status = parseStatusCell(idxStatus !== -1 ? rowArr[idxStatus] : '');
    const bankName = clampString(
      idxBankName !== -1 ? String(rowArr[idxBankName] ?? '') : '',
      MAX_LENGTHS.bankName
    );
    const bankAccount = clampString(
      idxBankAccount !== -1 ? String(rowArr[idxBankAccount] ?? '') : '',
      MAX_LENGTHS.bankAccount
    );

    const baseSalary = idxBaseSalary !== -1 ? parseAmountCell(rowArr[idxBaseSalary]) : 0;
    const positionAllowance = idxPosAllowance !== -1 ? parseAmountCell(rowArr[idxPosAllowance]) : 0;
    const riceAllowance = idxRiceAllowance !== -1 ? parseAmountCell(rowArr[idxRiceAllowance]) : 0;
    const overtimeAllowance =
      idxOvertimeAllowance !== -1 ? parseAmountCell(rowArr[idxOvertimeAllowance]) : 0;
    const otherAllowance = idxOtherAllowance !== -1 ? parseAmountCell(rowArr[idxOtherAllowance]) : 0;

    const grossSalary =
      baseSalary + positionAllowance + riceAllowance + overtimeAllowance + otherAllowance;

    const bpjsHealthDeduction = idxBpjsHealth !== -1 ? parseAmountCell(rowArr[idxBpjsHealth]) : 0;
    const bpjsEmploymentDeduction =
      idxBpjsEmployment !== -1 ? parseAmountCell(rowArr[idxBpjsEmployment]) : 0;
    const socialFundDeduction = idxSocialFund !== -1 ? parseAmountCell(rowArr[idxSocialFund]) : 0;
    const savingsDeduction = idxSavings !== -1 ? parseAmountCell(rowArr[idxSavings]) : 0;
    const loanDeduction = idxLoan !== -1 ? parseAmountCell(rowArr[idxLoan]) : 0;
    const otherDeduction = idxOtherDeduction !== -1 ? parseAmountCell(rowArr[idxOtherDeduction]) : 0;

    const totalDeduction =
      bpjsHealthDeduction +
      bpjsEmploymentDeduction +
      socialFundDeduction +
      savingsDeduction +
      loanDeduction +
      otherDeduction;

    const netSalary = Math.max(0, grossSalary - totalDeduction);
    const notes = clampString(idxNotes !== -1 ? String(rowArr[idxNotes] ?? '') : '', MAX_LENGTHS.notes);

    rows.push({
      rowNumber: r + 1,
      nip,
      employeeName,
      category,
      position,
      monthKey,
      period,
      status,
      bankName,
      bankAccount,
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
      notes,
    });
  }

  return { rows, errors, sheetName };
}

export function downloadPayrollExcelTemplate(
  defaultMonthKey: string,
  employees: EmployeeRecord[] = [],
  options?: { defaultStatus?: PayrollStatus }
): void {
  const monthKey = /^\d{4}-\d{2}$/.test(defaultMonthKey)
    ? defaultMonthKey
    : getCurrentMonthKey();
  const defaultStatus: PayrollStatus = options?.defaultStatus || 'Draft';

  const headers = [
    'NIP / NUPTK',
    'Nama Pegawai',
    'Kategori',
    'Jabatan',
    'Bulan (YYYY-MM)',
    'Status',
    'Nama Bank',
    'No. Rekening',
    'Gaji Pokok',
    'Tunjangan Jabatan',
    'Tunjangan Beras',
    'Tunjangan Jam Tambahan',
    'Tunjangan Lainnya',
    'Potongan BPJS Kesehatan',
    'Potongan BPJS Ketenagakerjaan',
    'Potongan Dana Sosial',
    'Potongan Tabungan',
    'Potongan Kasbon',
    'Potongan Lainnya',
    'Catatan',
  ];

  const sortedEmployees = [...employees].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '', 'id')
  );

  const dataRows: (string | number)[][] =
    sortedEmployees.length > 0
      ? sortedEmployees.map((emp) => [
          String(emp.nip || ''),
          String(emp.name || ''),
          emp.category || 'Tenaga Pendidik',
          String(emp.position || ''),
          monthKey,
          defaultStatus,
          String(emp.bankName || ''),
          String(emp.bankAccount || ''),
          Math.max(0, Math.round(Number(emp.baseSalary) || 0)),
          Math.max(0, Math.round(Number(emp.positionAllowance) || 0)),
          Math.max(0, Math.round(Number(emp.riceAllowance) || 0)),
          Math.max(0, Math.round(Number(emp.overtimeAllowance) || 0)),
          Math.max(0, Math.round(Number(emp.otherAllowance) || 0)),
          Math.max(0, Math.round(Number(emp.bpjsHealthDeduction) || 0)),
          Math.max(0, Math.round(Number(emp.bpjsEmploymentDeduction) || 0)),
          Math.max(0, Math.round(Number(emp.socialFundDeduction) || 0)),
          Math.max(0, Math.round(Number(emp.savingsDeduction) || 0)),
          Math.max(0, Math.round(Number(emp.loanDeduction) || 0)),
          Math.max(0, Math.round(Number(emp.otherDeduction) || 0)),
          '',
        ])
      : [
          [
            '',
            'Contoh Nama Pegawai',
            'Tenaga Pendidik',
            'Guru Kelas',
            monthKey,
            defaultStatus,
            'Bank BPD DIY',
            '001221000000',
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            'Belum ada data di Master Data Guru & Pegawai — silakan isi sesuai kebutuhan',
          ],
        ];

  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);

  // Preserve leading zeros for text identifier columns (NIP, Bulan, No. Rekening)
  // and format nominal salary columns as plain grouped integers.
  const textColIndices = [0, 4, 7];
  const numberColIndices = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
  for (let r = 1; r <= dataRows.length; r++) {
    for (const c of textColIndices) {
      const ref = XLSX.utils.encode_cell({ r, c });
      const cell = wsData[ref];
      if (cell) {
        cell.t = 's';
        cell.z = '@';
      }
    }
    for (const c of numberColIndices) {
      const ref = XLSX.utils.encode_cell({ r, c });
      const cell = wsData[ref];
      if (cell && cell.t === 'n') {
        cell.z = '#,##0';
      }
    }
  }

  wsData['!cols'] = [
    { wch: 18 },
    { wch: 36 },
    { wch: 22 },
    { wch: 28 },
    { wch: 16 },
    { wch: 14 },
    { wch: 18 },
    { wch: 20 },
    { wch: 15 },
    { wch: 18 },
    { wch: 16 },
    { wch: 22 },
    { wch: 18 },
    { wch: 22 },
    { wch: 26 },
    { wch: 20 },
    { wch: 18 },
    { wch: 16 },
    { wch: 18 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsData, 'Data Penggajian');

  const guideRows = [
    ['PANDUAN PENGISIAN EXCEL PENGGAJIAN SIABOGO'],
    [''],
    [
      'Sumber Data Otomatis',
      sortedEmployees.length > 0
        ? `Daftar ${sortedEmployees.length} pegawai (Nama Pegawai, Jabatan, Nama Bank, No. Rekening, NIP/NUPTK, Kategori, dan komponen gaji tetap) telah terisi otomatis dari Master Data Guru & Pegawai SIABOGO.`
        : 'Master Data Guru & Pegawai belum berisi data. Silakan isi baris contoh atau tambahkan pegawai terlebih dahulu.',
    ],
    [''],
    ['Kolom', 'Keterangan'],
    ['NIP / NUPTK', 'Nomor induk pegawai (format Teks agar angka 0 di depan tidak hilang). Digunakan untuk mencocokkan profil pegawai secara otomatis.'],
    ['Nama Pegawai', 'Wajib diisi. Bila belum terdaftar di Master Pegawai, sistem otomatis membuat profil baru.'],
    ['Kategori', 'Isi salah satu: Tenaga Pendidik | Tenaga Kependidikan | Kepala Sekolah'],
    ['Jabatan', 'Otomatis terisi dari Master Data Guru & Pegawai. Contoh: Guru Kelas 4A, Staf Tata Usaha, Kepala Sekolah.'],
    ['Bulan (YYYY-MM)', `Format tahun-bulan, contoh: ${monthKey}. Jika kosong akan mengikuti bulan default di modal.`],
    ['Status', 'Isi: Draft, Disetujui Bendahara, atau Dibayarkan (khusus akun TU / Kasir, slip baru otomatis disimpan sebagai Draft).'],
    ['Nama Bank & No. Rekening', 'Otomatis terisi dari Master Data Guru & Pegawai (format Teks agar angka 0 di depan tetap utuh).'],
    ['Komponen Penerimaan', 'Gaji Pokok, Tunjangan Jabatan, Tunjangan Beras, Tunjangan Jam Tambahan, Tunjangan Lainnya (angka rupiah tanpa Rp lebih disarankan).'],
    ['Komponen Pengurang', 'Potongan BPJS Kesehatan, BPJS Ketenagakerjaan, Dana Sosial, Tabungan, Kasbon, Potongan Lainnya.'],
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 28 }, { wch: 90 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan Pengisian');

  XLSX.writeFile(wb, `Template_Penggajian_SIABOGO_${monthKey}.xlsx`);
}
