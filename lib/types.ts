export type UserRole = 'admin' | 'parent' | 'staff' | 'principal' | 'treasurer' | 'cashier';

export type VerificationStatus = 'pending' | 'approved' | 'rejected';

export type EmployeeCategory =
  | 'Tenaga Pendidik'
  | 'Tenaga Kependidikan'
  | 'Kepala Sekolah';

export const EMPLOYEE_CATEGORIES: EmployeeCategory[] = [
  'Tenaga Pendidik',
  'Tenaga Kependidikan',
  'Kepala Sekolah',
];

export type PayrollStatus = 'Draft' | 'Disetujui Bendahara' | 'Dibayarkan';

export type PaymentType =
  | 'SPP Bulanan'
  | 'Uang Kegiatan Tahunan'
  | 'Uang Ekskul Per Semester';

export type PaymentStatus = 'Belum Lunas' | 'Menunggu Verifikasi' | 'Lunas';

export const PAYMENT_TYPES: PaymentType[] = [
  'SPP Bulanan',
  'Uang Kegiatan Tahunan',
  'Uang Ekskul Per Semester',
];

export const VA_PREFIXES: Record<PaymentType, { code: string; bank: string; label: string }> = {
  'SPP Bulanan': {
    code: '88101',
    bank: 'VA BRI / BNI EduPay',
    label: 'Kode VA 88101 (SPP)',
  },
  'Uang Kegiatan Tahunan': {
    code: '88102',
    bank: 'VA Mandiri Edu',
    label: 'Kode VA 88102 (Kegiatan)',
  },
  'Uang Ekskul Per Semester': {
    code: '88103',
    bank: 'VA BCA Virtual',
    label: 'Kode VA 88103 (Ekskul)',
  },
};

export const SCHOOL_INFO = {
  portalName: 'SIABOGO',
  portalFullName: 'Sistem Informasi, Administrasi dan Keuangan Sekolah',
  schoolName: 'SD BOPKRI Gondolayu',
  address: 'Jl. Jend. Sudirman No. 24, Gowongan, Jetis YK',
  phone: '(0274) 523134',
  logoUrl: '/logo-bogota.png',
  adminEmail: 'sdbopkri.gondolayu@gmail.com',
  superAdminEmails: [
    'sdbopkri.gondolayu@gmail.com',
    'bogotaacademiccenter@gmail.com',
  ] as readonly string[],
  treasurerEmails: ['eniutaminingsih83@guru.sd.belajar.id'] as readonly string[],
  cashierEmails: ['safira.naomi1@gmail.com'] as readonly string[],
  signatories: {
    kasir: {
      role: 'Kasir',
      name: 'Nastiti Ken Utami',
    },
    bendahara: {
      role: 'Bendahara',
      name: 'Eni Utaminingsih, S.Pd',
    },
    kepalaSekolah: {
      role: 'Kepala Sekolah',
      name: 'Fransiscus Xaverius Suhari Irawan, S.E',
    },
  },
} as const;

export const MAX_LENGTHS = {
  id: 128,
  email: 200,
  name: 120,
  nis: 32,
  nip: 40,
  position: 120,
  className: 32,
  waNumber: 30,
  va: 32,
  bankName: 60,
  bankAccount: 40,
  period: 60,
  monthKey: 16,
  paymentMethod: 60,
  receiptNumber: 60,
  isoDate: 40,
  notes: 300,
  academicYear: 32,
} as const;

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  verificationStatus: VerificationStatus;
  studentId: string;
  studentName: string;
  employeeId: string;
  requestedPosition: string;
  nip: string;
  waNumber: string;
}

export interface StudentDirectoryItem {
  id: string;
  studentId: string;
  nis: string;
  name: string;
  className: string;
  isLinked: boolean;
}

export interface StudentRecord {
  id: string;
  nis: string;
  name: string;
  className: string;
  parentName: string;
  parentWa: string;
  parentEmail: string;
  parentUid: string;
  vaSpp: string;
  vaKegiatan: string;
  vaEkskul: string;
  sppNominal: number;
  kegiatanNominal: number;
  ekskulNominal: number;
}

export interface StaffDirectoryItem {
  id: string;
  employeeId: string;
  nip: string;
  name: string;
  position: string;
  category: EmployeeCategory;
  isLinked: boolean;
}

export interface EmployeeRecord {
  id: string;
  nip: string;
  name: string;
  position: string;
  category: EmployeeCategory;
  email: string;
  waNumber: string;
  bankName: string;
  bankAccount: string;
  userUid: string;
  baseSalary: number;
  positionAllowance: number;
  riceAllowance: number;
  overtimeAllowance: number;
  otherAllowance: number;
  bpjsHealthDeduction: number;
  bpjsEmploymentDeduction: number;
  socialFundDeduction: number;
  savingsDeduction: number;
  loanDeduction: number;
  otherDeduction: number;
  status: 'Aktif' | 'Nonaktif';
}

export interface PayrollRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  nip: string;
  position: string;
  category: EmployeeCategory;
  monthKey: string;
  period: string;
  slipNumber: string;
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
  bankName: string;
  bankAccount: string;
  status: PayrollStatus;
  paidAt: string;
  notes: string;
}

export interface PaymentRecord {
  id: string;
  studentId: string;
  studentName: string;
  nis: string;
  className: string;
  paymentType: PaymentType;
  period: string;
  monthKey: string;
  amount: number;
  virtualAccount: string;
  status: PaymentStatus;
  paymentMethod: string;
  receiptNumber: string;
  paidAt: string;
  notes: string;
  lastReminderAt: string;
  cashierName?: string;
}

export interface SchoolSettingsRecord {
  id: string;
  autoReportEnabled: boolean;
  closingDay: number;
  reportRecipientEmail: string;
  autoWaReminderEnabled: boolean;
  reminderDayOfMonth: number;
  lastAutoReportSentAt: string;
  academicYear: string;
}

export interface MonthlyReportRecord {
  id: string;
  monthKey: string;
  monthLabel: string;
  totalTarget: number;
  totalCollected: number;
  totalPending: number;
  totalUnpaid: number;
  paidCount: number;
  unpaidCount: number;
  generatedByEmail: string;
  sentToEmail: string;
}
