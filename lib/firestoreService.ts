import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  EmployeeCategory,
  EmployeeRecord,
  MAX_LENGTHS,
  MonthlyReportRecord,
  PaymentRecord,
  PaymentStatus,
  PaymentType,
  PayrollRecord,
  PayrollStatus,
  SCHOOL_INFO,
  SchoolSettingsRecord,
  StaffDirectoryItem,
  StudentDirectoryItem,
  StudentRecord,
  UserProfile,
  VerificationStatus,
} from './types';
import {
  clampString,
  formatMonthLabel,
  generateReceiptNumber,
  generateSlipNumber,
  generateStudentVas,
  getCurrentMonthKey,
  getVaForType,
  normalizeEmployee,
  normalizePayroll,
  normalizeWaNumber,
  ParsedCsvStudent,
  sanitizeId,
} from './format';

export async function fetchStudentDirectory(): Promise<StudentDirectoryItem[]> {
  try {
    const q = query(collection(db, 'studentDirectory'), orderBy('name', 'asc'), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<StudentDirectoryItem, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'studentDirectory');
  }
}

export async function createOrUpdateStudent(
  payload: {
    id?: string;
    nis: string;
    name: string;
    className: string;
    parentName: string;
    parentWa: string;
    parentEmail: string;
    vaSpp?: string;
    vaKegiatan?: string;
    vaEkskul?: string;
    sppNominal: number;
    kegiatanNominal: number;
    ekskulNominal: number;
  },
  existingStudent?: StudentRecord
): Promise<string> {
  const nis = clampString(payload.nis, MAX_LENGTHS.nis);
  const name = clampString(payload.name, MAX_LENGTHS.name);
  const className = clampString(payload.className, MAX_LENGTHS.className);
  const generatedVas = generateStudentVas(nis);
  const studentId = payload.id ? sanitizeId(payload.id) : sanitizeId(`stu_${nis}`);

  const studentData = {
    nis,
    name,
    className,
    parentName: clampString(payload.parentName, MAX_LENGTHS.name),
    parentWa: clampString(normalizeWaNumber(payload.parentWa), MAX_LENGTHS.waNumber),
    parentEmail: clampString(payload.parentEmail, MAX_LENGTHS.email).toLowerCase(),
    parentUid: existingStudent ? existingStudent.parentUid : '',
    vaSpp: clampString(payload.vaSpp, MAX_LENGTHS.va) || generatedVas.vaSpp,
    vaKegiatan: clampString(payload.vaKegiatan, MAX_LENGTHS.va) || generatedVas.vaKegiatan,
    vaEkskul: clampString(payload.vaEkskul, MAX_LENGTHS.va) || generatedVas.vaEkskul,
    sppNominal: Math.max(0, Number(payload.sppNominal) || 0),
    kegiatanNominal: Math.max(0, Number(payload.kegiatanNominal) || 0),
    ekskulNominal: Math.max(0, Number(payload.ekskulNominal) || 0),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  const studentRef = doc(db, 'students', studentId);
  const dirRef = doc(db, 'studentDirectory', studentId);

  if (existingStudent) {
    batch.update(studentRef, studentData);
    batch.update(dirRef, {
      nis,
      name,
      className,
      isLinked: Boolean(existingStudent.parentUid),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(studentRef, {
      ...studentData,
      createdAt: serverTimestamp(),
    });
    batch.set(dirRef, {
      studentId,
      nis,
      name,
      className,
      isLinked: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return studentId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `students/${studentId}`);
  }
}

export async function importStudentsBatch(rows: ParsedCsvStudent[]): Promise<number> {
  const chunkSize = 150;
  let importedCount = 0;

  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const batch = writeBatch(db);

    for (const row of chunk) {
      const studentId = sanitizeId(`stu_${row.nis}`);
      batch.set(doc(db, 'students', studentId), {
        nis: clampString(row.nis, MAX_LENGTHS.nis),
        name: clampString(row.name, MAX_LENGTHS.name),
        className: clampString(row.className, MAX_LENGTHS.className),
        parentName: clampString(row.parentName, MAX_LENGTHS.name),
        parentWa: clampString(row.parentWa, MAX_LENGTHS.waNumber),
        parentEmail: clampString(row.parentEmail, MAX_LENGTHS.email),
        parentUid: '',
        vaSpp: clampString(row.vaSpp, MAX_LENGTHS.va),
        vaKegiatan: clampString(row.vaKegiatan, MAX_LENGTHS.va),
        vaEkskul: clampString(row.vaEkskul, MAX_LENGTHS.va),
        sppNominal: Math.max(0, row.sppNominal),
        kegiatanNominal: Math.max(0, row.kegiatanNominal),
        ekskulNominal: Math.max(0, row.ekskulNominal),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'studentDirectory', studentId), {
        studentId,
        nis: clampString(row.nis, MAX_LENGTHS.nis),
        name: clampString(row.name, MAX_LENGTHS.name),
        className: clampString(row.className, MAX_LENGTHS.className),
        isLinked: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      importedCount++;
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'students');
    }
  }

  return importedCount;
}

export async function deleteStudentRecord(studentId: string, parentUid?: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'students', studentId));
  batch.delete(doc(db, 'studentDirectory', studentId));
  if (parentUid) {
    try {
      const userSnap = await getDoc(doc(db, 'users', parentUid));
      if (userSnap.exists()) {
        batch.update(doc(db, 'users', parentUid), {
          studentId: '',
          studentName: '',
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Skip user unlink if parent profile cannot be read; student docs still get deleted
    }
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `students/${studentId}`);
  }
}

export async function deleteStudentsBatch(params: {
  students: StudentRecord[];
  relatedPayments?: PaymentRecord[];
  existingUserUids?: Set<string>;
}): Promise<{ deletedStudents: number; deletedPayments: number }> {
  const uniqueStudents = Array.from(
    new Map(params.students.map((s) => [s.id, s])).values()
  );
  if (uniqueStudents.length === 0) {
    return { deletedStudents: 0, deletedPayments: 0 };
  }

  const candidateParentUids = Array.from(
    new Set(
      uniqueStudents
        .map((s) => s.parentUid)
        .filter((uid): uid is string => Boolean(uid))
    )
  );

  // Verify user doc existence (avoiding NOT_FOUND errors or truncation skips from UI limits)
  const verifiedParentUids: string[] = [];
  if (candidateParentUids.length > 0) {
    const checks = await Promise.all(
      candidateParentUids.map(async (uid) => {
        if (params.existingUserUids?.has(uid)) {
          return uid;
        }
        try {
          const snap = await getDoc(doc(db, 'users', uid));
          return snap.exists() ? uid : null;
        } catch {
          return null;
        }
      })
    );
    for (const uid of checks) {
      if (uid) verifiedParentUids.push(uid);
    }
  }

  const uniquePayments = Array.from(
    new Map((params.relatedPayments || []).map((p) => [p.id, p])).values()
  );

  type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;
  const ops: BatchOp[] = [];

  for (const student of uniqueStudents) {
    ops.push((b) => b.delete(doc(db, 'students', student.id)));
    ops.push((b) => b.delete(doc(db, 'studentDirectory', student.id)));
  }

  for (const parentUid of verifiedParentUids) {
    ops.push((b) =>
      b.update(doc(db, 'users', parentUid), {
        studentId: '',
        studentName: '',
        updatedAt: serverTimestamp(),
      })
    );
  }

  for (const payment of uniquePayments) {
    ops.push((b) => b.delete(doc(db, 'payments', payment.id)));
  }

  const chunkSize = 400;
  for (let i = 0; i < ops.length; i += chunkSize) {
    const chunk = ops.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const op of chunk) {
      op(batch);
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'students');
    }
  }

  return {
    deletedStudents: uniqueStudents.length,
    deletedPayments: uniquePayments.length,
  };
}

export async function createPaymentRecord(params: {
  student: StudentRecord;
  paymentType: PaymentType;
  period: string;
  monthKey: string;
  amount: number;
  status: PaymentStatus;
  paymentMethod?: string;
  notes?: string;
  cashierName?: string;
}): Promise<string> {
  const paymentId = sanitizeId(
    `pay_${params.student.nis}_${params.paymentType.split(' ')[0].toLowerCase()}_${params.monthKey}_${Date.now().toString(36)}`
  );
  const nowIso = new Date().toISOString();
  const isPaid = params.status === 'Lunas';

  const docPayload = {
    studentId: params.student.id,
    studentName: clampString(params.student.name, MAX_LENGTHS.name),
    nis: clampString(params.student.nis, MAX_LENGTHS.nis),
    className: clampString(params.student.className, MAX_LENGTHS.className),
    paymentType: params.paymentType,
    period: clampString(params.period, MAX_LENGTHS.period),
    monthKey: clampString(params.monthKey, MAX_LENGTHS.monthKey),
    amount: Math.max(0, Number(params.amount) || 0),
    virtualAccount: clampString(getVaForType(params.student, params.paymentType), MAX_LENGTHS.va),
    status: params.status,
    paymentMethod: clampString(params.paymentMethod || (isPaid ? 'Virtual Account' : ''), MAX_LENGTHS.paymentMethod),
    receiptNumber: isPaid ? generateReceiptNumber(params.monthKey) : '',
    paidAt: isPaid ? nowIso : '',
    notes: clampString(params.notes || '', MAX_LENGTHS.notes),
    lastReminderAt: '',
    cashierName: clampString(params.cashierName || SCHOOL_INFO.signatories.kasir.name, MAX_LENGTHS.name),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'payments', paymentId), docPayload);
    return paymentId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `payments/${paymentId}`);
  }
}

export async function generateBulkMonthlyBills(params: {
  students: StudentRecord[];
  existingPayments: PaymentRecord[];
  paymentType: PaymentType;
  monthKey: string;
  period: string;
}): Promise<number> {
  const existingSet = new Set(
    params.existingPayments
      .filter((p) => p.paymentType === params.paymentType && p.monthKey === params.monthKey)
      .map((p) => p.studentId)
  );

  const targets = params.students.filter((s) => !existingSet.has(s.id));
  if (targets.length === 0) return 0;

  let createdCount = 0;
  // Firestore Security Rules cap total exists()/get() calls at 20 per batch write.
  const chunkSize = 10;

  for (let i = 0; i < targets.length; i += chunkSize) {
    const chunk = targets.slice(i, i + chunkSize);
    const batch = writeBatch(db);

    for (const student of chunk) {
      const amount =
        params.paymentType === 'SPP Bulanan'
          ? student.sppNominal
          : params.paymentType === 'Uang Kegiatan Tahunan'
          ? student.kegiatanNominal
          : student.ekskulNominal;

      const paymentId = sanitizeId(
        `pay_${student.nis}_${params.paymentType.split(' ')[0].toLowerCase()}_${params.monthKey}`
      );

      batch.set(doc(db, 'payments', paymentId), {
        studentId: student.id,
        studentName: clampString(student.name, MAX_LENGTHS.name),
        nis: clampString(student.nis, MAX_LENGTHS.nis),
        className: clampString(student.className, MAX_LENGTHS.className),
        paymentType: params.paymentType,
        period: clampString(params.period, MAX_LENGTHS.period),
        monthKey: clampString(params.monthKey, MAX_LENGTHS.monthKey),
        amount: Math.max(0, amount),
        virtualAccount: clampString(getVaForType(student, params.paymentType), MAX_LENGTHS.va),
        status: 'Belum Lunas',
        paymentMethod: '',
        receiptNumber: '',
        paidAt: '',
        notes: '',
        lastReminderAt: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      createdCount++;
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'payments');
    }
  }

  return createdCount;
}

export async function adminUpdatePaymentStatus(params: {
  payment: PaymentRecord;
  status: PaymentStatus;
  paymentMethod?: string;
  notes?: string;
}): Promise<void> {
  const isPaid = params.status === 'Lunas';
  const nowIso = new Date().toISOString();

  try {
    await updateDoc(doc(db, 'payments', params.payment.id), {
      status: params.status,
      paymentMethod: clampString(
        params.paymentMethod || params.payment.paymentMethod || (isPaid ? 'Virtual Account Sekolah' : ''),
        MAX_LENGTHS.paymentMethod
      ),
      receiptNumber: isPaid
        ? params.payment.receiptNumber || generateReceiptNumber(params.payment.monthKey)
        : '',
      paidAt: isPaid ? params.payment.paidAt || nowIso : '',
      notes: clampString(params.notes ?? params.payment.notes, MAX_LENGTHS.notes),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payments/${params.payment.id}`);
  }
}

export async function parentConfirmPayment(params: {
  payment: PaymentRecord;
  paymentMethod: string;
  notes: string;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'payments', params.payment.id), {
      status: 'Menunggu Verifikasi',
      paymentMethod: clampString(params.paymentMethod || 'Transfer Virtual Account', MAX_LENGTHS.paymentMethod),
      paidAt: nowIso,
      notes: clampString(params.notes, MAX_LENGTHS.notes),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payments/${params.payment.id}`);
  }
}

export async function markReminderSent(paymentId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'payments', paymentId), {
      lastReminderAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payments/${paymentId}`);
  }
}

export async function deletePaymentRecord(paymentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'payments', paymentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `payments/${paymentId}`);
  }
}

export async function saveSchoolSettings(settings: Omit<SchoolSettingsRecord, 'id'>): Promise<void> {
  try {
    await setDoc(doc(db, 'schoolSettings', 'default'), {
      autoReportEnabled: Boolean(settings.autoReportEnabled),
      closingDay: Math.min(31, Math.max(1, Number(settings.closingDay) || 25)),
      reportRecipientEmail: clampString(settings.reportRecipientEmail, MAX_LENGTHS.email),
      autoWaReminderEnabled: Boolean(settings.autoWaReminderEnabled),
      reminderDayOfMonth: Math.min(31, Math.max(1, Number(settings.reminderDayOfMonth) || 10)),
      lastAutoReportSentAt: clampString(settings.lastAutoReportSentAt, MAX_LENGTHS.isoDate),
      academicYear: clampString(settings.academicYear || '2026/2027', MAX_LENGTHS.academicYear),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'schoolSettings/default');
  }
}

export async function archiveMonthlyReport(report: Omit<MonthlyReportRecord, 'id'>): Promise<string> {
  const reportId = sanitizeId(`rep_${report.monthKey}_${Date.now().toString(36)}`);
  try {
    await setDoc(doc(db, 'monthlyReports', reportId), {
      monthKey: clampString(report.monthKey, MAX_LENGTHS.monthKey),
      monthLabel: clampString(report.monthLabel, 40),
      totalTarget: Math.max(0, report.totalTarget),
      totalCollected: Math.max(0, report.totalCollected),
      totalPending: Math.max(0, report.totalPending),
      totalUnpaid: Math.max(0, report.totalUnpaid),
      paidCount: Math.max(0, report.paidCount),
      unpaidCount: Math.max(0, report.unpaidCount),
      generatedByEmail: clampString(report.generatedByEmail, MAX_LENGTHS.email),
      sentToEmail: clampString(report.sentToEmail, MAX_LENGTHS.email),
      createdAt: serverTimestamp(),
    });
    return reportId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `monthlyReports/${reportId}`);
  }
}

export async function seedSampleSchoolData(): Promise<void> {
  const currentMonth = getCurrentMonthKey();
  const currentLabel = formatMonthLabel(currentMonth);
  const prevDate = new Date();
  prevDate.setMonth(prevDate.getMonth() - 1);
  const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const prevLabel = formatMonthLabel(prevMonth);

  const sampleStudents = [
    {
      nis: '2026001',
      name: 'Clara Anindita Wijaya',
      className: '4A',
      parentName: 'Hendra Wijaya',
      parentWa: '6281227100401',
      parentEmail: '',
      sppNominal: 350000,
      kegiatanNominal: 1200000,
      ekskulNominal: 250000,
    },
    {
      nis: '2026002',
      name: 'Bagas Aditya Pratama',
      className: '5B',
      parentName: 'Sari Dewi Pratama',
      parentWa: '6281392880502',
      parentEmail: '',
      sppNominal: 350000,
      kegiatanNominal: 1200000,
      ekskulNominal: 250000,
    },
    {
      nis: '2026003',
      name: 'Mikhael Damar Kusuma',
      className: '3A',
      parentName: 'Yohanes Kusuma',
      parentWa: '6285643210303',
      parentEmail: '',
      sppNominal: 350000,
      kegiatanNominal: 1150000,
      ekskulNominal: 200000,
    },
    {
      nis: '2026004',
      name: 'Nadine Sekar Larasati',
      className: '6A',
      parentName: 'Maria Larasati',
      parentWa: '6281125670604',
      parentEmail: '',
      sppNominal: 375000,
      kegiatanNominal: 1350000,
      ekskulNominal: 250000,
    },
    {
      nis: '2026005',
      name: 'Rafael Bintang Nugroho',
      className: '2B',
      parentName: 'Andreas Nugroho',
      parentWa: '6282133440205',
      parentEmail: '',
      sppNominal: 350000,
      kegiatanNominal: 1150000,
      ekskulNominal: 200000,
    },
  ];

  const batch = writeBatch(db);

  for (const s of sampleStudents) {
    const studentId = sanitizeId(`stu_${s.nis}`);
    const vas = generateStudentVas(s.nis);

    batch.set(doc(db, 'students', studentId), {
      ...s,
      parentUid: '',
      ...vas,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'studentDirectory', studentId), {
      studentId,
      nis: s.nis,
      name: s.name,
      className: s.className,
      isLinked: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Create sample bills/payments (paid & unpaid across the 3 payment types)
  const sampleBills: Array<{
    id: string;
    nis: string;
    name: string;
    className: string;
    paymentType: PaymentType;
    period: string;
    monthKey: string;
    amount: number;
    va: string;
    status: PaymentStatus;
    method: string;
    receipt: string;
    paidAt: string;
  }> = [
    {
      id: `pay_2026001_spp_${prevMonth}`,
      nis: '2026001',
      name: 'Clara Anindita Wijaya',
      className: '4A',
      paymentType: 'SPP Bulanan',
      period: prevLabel,
      monthKey: prevMonth,
      amount: 350000,
      va: generateStudentVas('2026001').vaSpp,
      status: 'Lunas',
      method: 'VA BRI / BNI EduPay',
      receipt: generateReceiptNumber(prevMonth, '0101'),
      paidAt: new Date(Date.now() - 86400000 * 18).toISOString(),
    },
    {
      id: `pay_2026001_spp_${currentMonth}`,
      nis: '2026001',
      name: 'Clara Anindita Wijaya',
      className: '4A',
      paymentType: 'SPP Bulanan',
      period: currentLabel,
      monthKey: currentMonth,
      amount: 350000,
      va: generateStudentVas('2026001').vaSpp,
      status: 'Lunas',
      method: 'VA BRI / BNI EduPay',
      receipt: generateReceiptNumber(currentMonth, '0201'),
      paidAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
    {
      id: `pay_2026001_keg_${currentMonth}`,
      nis: '2026001',
      name: 'Clara Anindita Wijaya',
      className: '4A',
      paymentType: 'Uang Kegiatan Tahunan',
      period: 'TA 2026/2027',
      monthKey: currentMonth,
      amount: 1200000,
      va: generateStudentVas('2026001').vaKegiatan,
      status: 'Belum Lunas',
      method: '',
      receipt: '',
      paidAt: '',
    },
    {
      id: `pay_2026002_spp_${currentMonth}`,
      nis: '2026002',
      name: 'Bagas Aditya Pratama',
      className: '5B',
      paymentType: 'SPP Bulanan',
      period: currentLabel,
      monthKey: currentMonth,
      amount: 350000,
      va: generateStudentVas('2026002').vaSpp,
      status: 'Belum Lunas',
      method: '',
      receipt: '',
      paidAt: '',
    },
    {
      id: `pay_2026002_eks_${currentMonth}`,
      nis: '2026002',
      name: 'Bagas Aditya Pratama',
      className: '5B',
      paymentType: 'Uang Ekskul Per Semester',
      period: 'Semester Ganjil 2026/2027',
      monthKey: currentMonth,
      amount: 250000,
      va: generateStudentVas('2026002').vaEkskul,
      status: 'Menunggu Verifikasi',
      method: 'VA BCA Virtual',
      receipt: '',
      paidAt: new Date().toISOString(),
    },
    {
      id: `pay_2026003_spp_${currentMonth}`,
      nis: '2026003',
      name: 'Mikhael Damar Kusuma',
      className: '3A',
      paymentType: 'SPP Bulanan',
      period: currentLabel,
      monthKey: currentMonth,
      amount: 350000,
      va: generateStudentVas('2026003').vaSpp,
      status: 'Lunas',
      method: 'VA BRI / BNI EduPay',
      receipt: generateReceiptNumber(currentMonth, '0203'),
      paidAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    },
    {
      id: `pay_2026004_keg_${currentMonth}`,
      nis: '2026004',
      name: 'Nadine Sekar Larasati',
      className: '6A',
      paymentType: 'Uang Kegiatan Tahunan',
      period: 'TA 2026/2027',
      monthKey: currentMonth,
      amount: 1350000,
      va: generateStudentVas('2026004').vaKegiatan,
      status: 'Lunas',
      method: 'VA Mandiri Edu',
      receipt: generateReceiptNumber(currentMonth, '0204'),
      paidAt: new Date(Date.now() - 86400000 * 4).toISOString(),
    },
    {
      id: `pay_2026005_eks_${currentMonth}`,
      nis: '2026005',
      name: 'Rafael Bintang Nugroho',
      className: '2B',
      paymentType: 'Uang Ekskul Per Semester',
      period: 'Semester Ganjil 2026/2027',
      monthKey: currentMonth,
      amount: 200000,
      va: generateStudentVas('2026005').vaEkskul,
      status: 'Belum Lunas',
      method: '',
      receipt: '',
      paidAt: '',
    },
  ];

  for (const b of sampleBills) {
    batch.set(doc(db, 'payments', sanitizeId(b.id)), {
      studentId: sanitizeId(`stu_${b.nis}`),
      studentName: b.name,
      nis: b.nis,
      className: b.className,
      paymentType: b.paymentType,
      period: b.period,
      monthKey: b.monthKey,
      amount: b.amount,
      virtualAccount: b.va,
      status: b.status,
      paymentMethod: b.method,
      receiptNumber: b.receipt,
      paidAt: b.paidAt,
      notes: '',
      lastReminderAt: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'schoolSettings', 'default'), {
    autoReportEnabled: true,
    closingDay: 25,
    reportRecipientEmail: SCHOOL_INFO.adminEmail,
    autoWaReminderEnabled: true,
    reminderDayOfMonth: 10,
    lastAutoReportSentAt: '',
    academicYear: '2026/2027',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'students');
  }
}

export async function fetchStaffDirectory(): Promise<StaffDirectoryItem[]> {
  try {
    const q = query(collection(db, 'staffDirectory'), orderBy('name', 'asc'), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<StaffDirectoryItem, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffDirectory');
  }
}

export async function createOrUpdateEmployee(
  payload: {
    id?: string;
    nip: string;
    name: string;
    position: string;
    category: EmployeeCategory;
    email: string;
    waNumber: string;
    bankName: string;
    bankAccount: string;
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
  },
  existingEmployee?: EmployeeRecord
): Promise<string> {
  const nip = clampString(payload.nip, MAX_LENGTHS.nip);
  const name = clampString(payload.name, MAX_LENGTHS.name);
  const position = clampString(payload.position, MAX_LENGTHS.position);
  const employeeId = payload.id
    ? sanitizeId(payload.id)
    : sanitizeId(`emp_${nip || name.toLowerCase().replace(/\s+/g, '_')}`);

  const empData = {
    nip,
    name,
    position,
    category: payload.category,
    email: clampString(payload.email, MAX_LENGTHS.email).toLowerCase(),
    waNumber: clampString(normalizeWaNumber(payload.waNumber), MAX_LENGTHS.waNumber),
    bankName: clampString(payload.bankName, MAX_LENGTHS.bankName),
    bankAccount: clampString(payload.bankAccount, MAX_LENGTHS.bankAccount),
    userUid: existingEmployee ? existingEmployee.userUid : '',
    baseSalary: Math.max(0, Number(payload.baseSalary) || 0),
    positionAllowance: Math.max(0, Number(payload.positionAllowance) || 0),
    riceAllowance: Math.max(0, Number(payload.riceAllowance) || 0),
    overtimeAllowance: Math.max(0, Number(payload.overtimeAllowance) || 0),
    otherAllowance: Math.max(0, Number(payload.otherAllowance) || 0),
    bpjsHealthDeduction: Math.max(0, Number(payload.bpjsHealthDeduction) || 0),
    bpjsEmploymentDeduction: Math.max(0, Number(payload.bpjsEmploymentDeduction) || 0),
    socialFundDeduction: Math.max(0, Number(payload.socialFundDeduction) || 0),
    savingsDeduction: Math.max(0, Number(payload.savingsDeduction) || 0),
    loanDeduction: Math.max(0, Number(payload.loanDeduction) || 0),
    otherDeduction: Math.max(0, Number(payload.otherDeduction) || 0),
    status: payload.status,
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  const empRef = doc(db, 'employees', employeeId);
  const dirRef = doc(db, 'staffDirectory', employeeId);

  if (existingEmployee) {
    batch.update(empRef, {
      ...empData,
      functionalAllowance: deleteField(),
      transportAllowance: deleteField(),
      bpjsDeduction: deleteField(),
    });
    batch.update(dirRef, {
      nip,
      name,
      position,
      category: payload.category,
      isLinked: Boolean(existingEmployee.userUid),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(empRef, {
      ...empData,
      createdAt: serverTimestamp(),
    });
    batch.set(dirRef, {
      employeeId,
      nip,
      name,
      position,
      category: payload.category,
      isLinked: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return employeeId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `employees/${employeeId}`);
  }
}

export async function deleteEmployeeRecord(employeeId: string, userUid?: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'employees', employeeId));
  batch.delete(doc(db, 'staffDirectory', employeeId));
  if (userUid) {
    try {
      const userSnap = await getDoc(doc(db, 'users', userUid));
      if (userSnap.exists()) {
        batch.update(doc(db, 'users', userUid), {
          employeeId: '',
          verificationStatus: 'pending',
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Ignore user doc read errors so employee deletion still commits
    }
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `employees/${employeeId}`);
  }
}

export async function createOrUpdatePayroll(
  params: {
    id?: string;
    employee: EmployeeRecord;
    employeeName?: string;
    nip?: string;
    position?: string;
    syncEmployeeName?: boolean;
    monthKey: string;
    period: string;
    baseSalary?: number;
    positionAllowance?: number;
    riceAllowance?: number;
    overtimeAllowance?: number;
    otherAllowance?: number;
    bpjsHealthDeduction?: number;
    bpjsEmploymentDeduction?: number;
    socialFundDeduction?: number;
    savingsDeduction?: number;
    loanDeduction?: number;
    otherDeduction?: number;
    status: PayrollStatus;
    notes: string;
  },
  existingPayroll?: PayrollRecord
): Promise<string> {
  const emp = normalizeEmployee(params.employee as EmployeeRecord & Record<string, unknown>);
  const resolvedName = clampString(
    (params.employeeName ?? emp.name).trim() || emp.name,
    MAX_LENGTHS.name
  );
  const resolvedNip = clampString(
    (params.nip !== undefined ? params.nip : emp.nip).trim(),
    MAX_LENGTHS.nip
  );
  const resolvedPosition = clampString(
    (params.position ?? emp.position).trim() || emp.position,
    MAX_LENGTHS.position
  );
  const baseSalary = Math.max(0, Number(params.baseSalary ?? emp.baseSalary) || 0);
  const positionAllowance = Math.max(0, Number(params.positionAllowance ?? emp.positionAllowance) || 0);
  const riceAllowance = Math.max(0, Number(params.riceAllowance ?? emp.riceAllowance) || 0);
  const overtimeAllowance = Math.max(0, Number(params.overtimeAllowance ?? emp.overtimeAllowance) || 0);
  const otherAllowance = Math.max(0, Number(params.otherAllowance ?? emp.otherAllowance) || 0);

  const grossSalary =
    baseSalary + positionAllowance + riceAllowance + overtimeAllowance + otherAllowance;

  const bpjsHealthDeduction = Math.max(
    0,
    Number(params.bpjsHealthDeduction ?? emp.bpjsHealthDeduction) || 0
  );
  const bpjsEmploymentDeduction = Math.max(
    0,
    Number(params.bpjsEmploymentDeduction ?? emp.bpjsEmploymentDeduction) || 0
  );
  const socialFundDeduction = Math.max(
    0,
    Number(params.socialFundDeduction ?? emp.socialFundDeduction) || 0
  );
  const savingsDeduction = Math.max(
    0,
    Number(params.savingsDeduction ?? emp.savingsDeduction) || 0
  );
  const loanDeduction = Math.max(0, Number(params.loanDeduction ?? emp.loanDeduction) || 0);
  const otherDeduction = Math.max(0, Number(params.otherDeduction ?? emp.otherDeduction) || 0);

  const totalDeduction =
    bpjsHealthDeduction +
    bpjsEmploymentDeduction +
    socialFundDeduction +
    savingsDeduction +
    loanDeduction +
    otherDeduction;

  const netSalary = Math.max(0, grossSalary - totalDeduction);

  const payrollId = params.id
    ? sanitizeId(params.id)
    : sanitizeId(`slip_${emp.id}_${params.monthKey}`);

  const isPaid = params.status === 'Dibayarkan';
  const nowIso = new Date().toISOString();

  const payload = {
    employeeId: emp.id,
    employeeName: resolvedName,
    nip: resolvedNip,
    position: resolvedPosition,
    category: emp.category,
    monthKey: clampString(params.monthKey, MAX_LENGTHS.monthKey),
    period: clampString(params.period, MAX_LENGTHS.period),
    slipNumber: existingPayroll?.slipNumber || generateSlipNumber(params.monthKey),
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
    bankName: clampString(emp.bankName, MAX_LENGTHS.bankName),
    bankAccount: clampString(emp.bankAccount, MAX_LENGTHS.bankAccount),
    status: params.status,
    paidAt: isPaid ? existingPayroll?.paidAt || nowIso : '',
    notes: clampString(params.notes, MAX_LENGTHS.notes),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingPayroll) {
      if (params.syncEmployeeName) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'payrolls', payrollId), {
          ...payload,
          functionalAllowance: deleteField(),
          transportAllowance: deleteField(),
          bonus: deleteField(),
          bpjsDeduction: deleteField(),
        });
        batch.update(doc(db, 'employees', emp.id), {
          name: resolvedName,
          nip: resolvedNip,
          position: resolvedPosition,
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'staffDirectory', emp.id), {
          name: resolvedName,
          nip: resolvedNip,
          position: resolvedPosition,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } else {
        await updateDoc(doc(db, 'payrolls', payrollId), {
          ...payload,
          functionalAllowance: deleteField(),
          transportAllowance: deleteField(),
          bonus: deleteField(),
          bpjsDeduction: deleteField(),
        });
      }
    } else {
      await setDoc(doc(db, 'payrolls', payrollId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return payrollId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payrolls/${payrollId}`);
  }
}

export async function generateBulkMonthlyPayrolls(params: {
  employees: EmployeeRecord[];
  existingPayrolls: PayrollRecord[];
  monthKey: string;
  period: string;
}): Promise<number> {
  const existingSet = new Set(
    params.existingPayrolls
      .filter((p) => p.monthKey === params.monthKey)
      .map((p) => p.employeeId)
  );

  const targets = params.employees.filter(
    (e) => e.status === 'Aktif' && !existingSet.has(e.id)
  );
  if (targets.length === 0) return 0;

  // Firestore Security Rules cap total exists()/get() calls at 20 per batch write.
  const batchSize = 10;
  let count = 0;
  const limitedTargets = targets.slice(0, 200);

  for (let i = 0; i < limitedTargets.length; i += batchSize) {
    const chunk = limitedTargets.slice(i, i + batchSize);
    const batch = writeBatch(db);

    for (const rawEmp of chunk) {
      const emp = normalizeEmployee(rawEmp as EmployeeRecord & Record<string, unknown>);
      const grossSalary =
        emp.baseSalary +
        emp.positionAllowance +
        emp.riceAllowance +
        emp.overtimeAllowance +
        emp.otherAllowance;
      const totalDeduction =
        emp.bpjsHealthDeduction +
        emp.bpjsEmploymentDeduction +
        emp.socialFundDeduction +
        emp.savingsDeduction +
        emp.loanDeduction +
        emp.otherDeduction;
      const netSalary = Math.max(0, grossSalary - totalDeduction);
      const payrollId = sanitizeId(`slip_${emp.id}_${params.monthKey}`);

      batch.set(doc(db, 'payrolls', payrollId), {
        employeeId: emp.id,
        employeeName: clampString(emp.name, MAX_LENGTHS.name),
        nip: clampString(emp.nip, MAX_LENGTHS.nip),
        position: clampString(emp.position, MAX_LENGTHS.position),
        category: emp.category,
        monthKey: clampString(params.monthKey, MAX_LENGTHS.monthKey),
        period: clampString(params.period, MAX_LENGTHS.period),
        slipNumber: generateSlipNumber(params.monthKey, String(101 + count)),
        baseSalary: emp.baseSalary,
        positionAllowance: emp.positionAllowance,
        riceAllowance: emp.riceAllowance,
        overtimeAllowance: emp.overtimeAllowance,
        otherAllowance: emp.otherAllowance,
        grossSalary,
        bpjsHealthDeduction: emp.bpjsHealthDeduction,
        bpjsEmploymentDeduction: emp.bpjsEmploymentDeduction,
        socialFundDeduction: emp.socialFundDeduction,
        savingsDeduction: emp.savingsDeduction,
        loanDeduction: emp.loanDeduction,
        otherDeduction: emp.otherDeduction,
        totalDeduction,
        netSalary,
        bankName: clampString(emp.bankName, MAX_LENGTHS.bankName),
        bankAccount: clampString(emp.bankAccount, MAX_LENGTHS.bankAccount),
        status: 'Draft',
        paidAt: '',
        notes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'payrolls');
    }
  }

  return count;
}

export interface ExcelPayrollImportItem {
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

export async function importPayrollsBatch(params: {
  rows: ExcelPayrollImportItem[];
  existingEmployees: EmployeeRecord[];
  existingPayrolls: PayrollRecord[];
  forceDraftStatus?: boolean;
}): Promise<{
  importedCount: number;
  newEmployeesCount: number;
  updatedSlipsCount: number;
}> {
  if (params.rows.length === 0) {
    return { importedCount: 0, newEmployeesCount: 0, updatedSlipsCount: 0 };
  }

  const empByNip = new Map<string, EmployeeRecord>();
  const empByName = new Map<string, EmployeeRecord>();
  for (const rawEmp of params.existingEmployees) {
    const emp = normalizeEmployee(rawEmp as EmployeeRecord & Record<string, unknown>);
    if (emp.nip.trim()) {
      empByNip.set(emp.nip.trim().toLowerCase(), emp);
    }
    if (emp.name.trim()) {
      empByName.set(emp.name.trim().toLowerCase(), emp);
    }
  }

  const existingPayrollMap = new Map<string, PayrollRecord>();
  const existingPayrollByEmpMonth = new Map<string, PayrollRecord>();
  for (const p of params.existingPayrolls) {
    existingPayrollMap.set(p.id, p);
    if (p.employeeId && p.monthKey) {
      existingPayrollByEmpMonth.set(`${p.employeeId}__${p.monthKey}`, p);
    }
  }

  // Step 1: Identify & create any missing employees FIRST so Firestore rules `exists(/employees/{id})` passes
  const newEmployeesToCreate: EmployeeRecord[] = [];
  const resolvedEmployeeForRow: EmployeeRecord[] = [];

  for (const row of params.rows) {
    const nipKey = row.nip.trim().toLowerCase();
    const nameKey = row.employeeName.trim().toLowerCase();

    let matched =
      (nipKey ? empByNip.get(nipKey) : undefined) || empByName.get(nameKey);

    if (!matched) {
      const empId = sanitizeId(
        `emp_${row.nip || row.employeeName.toLowerCase().replace(/\s+/g, '_')}`
      );
      matched = {
        id: empId,
        nip: clampString(row.nip, MAX_LENGTHS.nip),
        name: clampString(row.employeeName, MAX_LENGTHS.name),
        position: clampString(row.position || 'Guru / Karyawan', MAX_LENGTHS.position),
        category: row.category,
        email: '',
        waNumber: '',
        bankName: clampString(row.bankName || 'Bank BPD DIY', MAX_LENGTHS.bankName),
        bankAccount: clampString(row.bankAccount, MAX_LENGTHS.bankAccount),
        userUid: '',
        baseSalary: Math.max(0, row.baseSalary),
        positionAllowance: Math.max(0, row.positionAllowance),
        riceAllowance: Math.max(0, row.riceAllowance),
        overtimeAllowance: Math.max(0, row.overtimeAllowance),
        otherAllowance: Math.max(0, row.otherAllowance),
        bpjsHealthDeduction: Math.max(0, row.bpjsHealthDeduction),
        bpjsEmploymentDeduction: Math.max(0, row.bpjsEmploymentDeduction),
        socialFundDeduction: Math.max(0, row.socialFundDeduction),
        savingsDeduction: Math.max(0, row.savingsDeduction),
        loanDeduction: Math.max(0, row.loanDeduction),
        otherDeduction: Math.max(0, row.otherDeduction),
        status: 'Aktif',
      };
      newEmployeesToCreate.push(matched);
      if (nipKey) empByNip.set(nipKey, matched);
      if (nameKey) empByName.set(nameKey, matched);
    }

    resolvedEmployeeForRow.push(matched);
  }

  if (newEmployeesToCreate.length > 0) {
    const empChunkSize = 150;
    for (let i = 0; i < newEmployeesToCreate.length; i += empChunkSize) {
      const chunk = newEmployeesToCreate.slice(i, i + empChunkSize);
      const empBatch = writeBatch(db);

      for (const emp of chunk) {
        empBatch.set(doc(db, 'employees', emp.id), {
          nip: emp.nip,
          name: emp.name,
          position: emp.position,
          category: emp.category,
          email: '',
          waNumber: '',
          bankName: emp.bankName,
          bankAccount: emp.bankAccount,
          userUid: '',
          baseSalary: emp.baseSalary,
          positionAllowance: emp.positionAllowance,
          riceAllowance: emp.riceAllowance,
          overtimeAllowance: emp.overtimeAllowance,
          otherAllowance: emp.otherAllowance,
          bpjsHealthDeduction: emp.bpjsHealthDeduction,
          bpjsEmploymentDeduction: emp.bpjsEmploymentDeduction,
          socialFundDeduction: emp.socialFundDeduction,
          savingsDeduction: emp.savingsDeduction,
          loanDeduction: emp.loanDeduction,
          otherDeduction: emp.otherDeduction,
          status: 'Aktif',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        empBatch.set(doc(db, 'staffDirectory', emp.id), {
          employeeId: emp.id,
          nip: emp.nip,
          name: emp.name,
          position: emp.position,
          category: emp.category,
          isLinked: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await empBatch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'employees');
      }
    }
  }

  // Step 2: Upsert payroll slips in chunks (deduplicating same employeeId + monthKey within the upload)
  const dedupedPayrolls = new Map<
    string,
    { row: ExcelPayrollImportItem; emp: EmployeeRecord; existingSlip?: PayrollRecord }
  >();
  params.rows.forEach((row, idx) => {
    const emp = resolvedEmployeeForRow[idx];
    const fallbackId = sanitizeId(`slip_${emp.id}_${row.monthKey}`);
    const existingSlip =
      existingPayrollMap.get(fallbackId) ||
      existingPayrollByEmpMonth.get(`${emp.id}__${row.monthKey}`);
    const payrollId = existingSlip?.id || fallbackId;
    dedupedPayrolls.set(payrollId, { row, emp, existingSlip });
  });

  const entries = Array.from(dedupedPayrolls.entries());
  // Firestore Security Rules cap total exists()/get() calls at 20 per batch write.
  // Each payroll create checks exists(/employees/{id}) plus up to 3 cached RBAC reads.
  const payrollChunkSize = 10;
  let importedCount = 0;
  let updatedSlipsCount = 0;
  const nowIso = new Date().toISOString();

  for (let i = 0; i < entries.length; i += payrollChunkSize) {
    const chunk = entries.slice(i, i + payrollChunkSize);
    const batch = writeBatch(db);

    chunk.forEach(([payrollId, { row, emp, existingSlip }], localIdx) => {
      const effectiveStatus: PayrollStatus = params.forceDraftStatus
        ? existingSlip
          ? existingSlip.status
          : 'Draft'
        : row.status;
      const isPaid = effectiveStatus === 'Dibayarkan';
      const slipPayload = {
        employeeId: emp.id,
        employeeName: clampString(row.employeeName || emp.name, MAX_LENGTHS.name),
        nip: clampString(row.nip || emp.nip, MAX_LENGTHS.nip),
        position: clampString(row.position || emp.position, MAX_LENGTHS.position),
        category: row.category || emp.category,
        monthKey: clampString(row.monthKey, MAX_LENGTHS.monthKey),
        period: clampString(row.period || formatMonthLabel(row.monthKey), MAX_LENGTHS.period),
        slipNumber:
          existingSlip?.slipNumber ||
          generateSlipNumber(row.monthKey, String(201 + i + localIdx)),
        baseSalary: Math.max(0, row.baseSalary),
        positionAllowance: Math.max(0, row.positionAllowance),
        riceAllowance: Math.max(0, row.riceAllowance),
        overtimeAllowance: Math.max(0, row.overtimeAllowance),
        otherAllowance: Math.max(0, row.otherAllowance),
        grossSalary: Math.max(0, row.grossSalary),
        bpjsHealthDeduction: Math.max(0, row.bpjsHealthDeduction),
        bpjsEmploymentDeduction: Math.max(0, row.bpjsEmploymentDeduction),
        socialFundDeduction: Math.max(0, row.socialFundDeduction),
        savingsDeduction: Math.max(0, row.savingsDeduction),
        loanDeduction: Math.max(0, row.loanDeduction),
        otherDeduction: Math.max(0, row.otherDeduction),
        totalDeduction: Math.max(0, row.totalDeduction),
        netSalary: Math.max(0, row.netSalary),
        bankName: clampString(row.bankName || emp.bankName, MAX_LENGTHS.bankName),
        bankAccount: clampString(row.bankAccount || emp.bankAccount, MAX_LENGTHS.bankAccount),
        status: effectiveStatus,
        paidAt: isPaid ? existingSlip?.paidAt || nowIso : '',
        notes: clampString(row.notes, MAX_LENGTHS.notes),
        updatedAt: serverTimestamp(),
      };

      if (existingSlip) {
        batch.update(doc(db, 'payrolls', payrollId), {
          ...slipPayload,
          functionalAllowance: deleteField(),
          transportAllowance: deleteField(),
          bonus: deleteField(),
          bpjsDeduction: deleteField(),
        });
        updatedSlipsCount++;
      } else {
        batch.set(doc(db, 'payrolls', payrollId), {
          ...slipPayload,
          createdAt: serverTimestamp(),
        });
      }
      importedCount++;
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'payrolls');
    }
  }

  return {
    importedCount,
    newEmployeesCount: newEmployeesToCreate.length,
    updatedSlipsCount,
  };
}

export async function markPayrollPaid(payroll: PayrollRecord): Promise<void> {
  const norm = normalizePayroll(payroll as PayrollRecord & Record<string, unknown>);
  try {
    await updateDoc(doc(db, 'payrolls', payroll.id), {
      baseSalary: norm.baseSalary,
      positionAllowance: norm.positionAllowance,
      riceAllowance: norm.riceAllowance,
      overtimeAllowance: norm.overtimeAllowance,
      otherAllowance: norm.otherAllowance,
      grossSalary: norm.grossSalary,
      bpjsHealthDeduction: norm.bpjsHealthDeduction,
      bpjsEmploymentDeduction: norm.bpjsEmploymentDeduction,
      socialFundDeduction: norm.socialFundDeduction,
      savingsDeduction: norm.savingsDeduction,
      loanDeduction: norm.loanDeduction,
      otherDeduction: norm.otherDeduction,
      totalDeduction: norm.totalDeduction,
      netSalary: norm.netSalary,
      status: 'Dibayarkan',
      paidAt: payroll.paidAt || new Date().toISOString(),
      updatedAt: serverTimestamp(),
      functionalAllowance: deleteField(),
      transportAllowance: deleteField(),
      bonus: deleteField(),
      bpjsDeduction: deleteField(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payrolls/${payroll.id}`);
  }
}

export async function treasurerApprovePayroll(params: {
  payroll: PayrollRecord;
  nextStatus: 'Disetujui Bendahara' | 'Draft';
  notes?: string;
}): Promise<void> {
  if (params.payroll.status === 'Dibayarkan') {
    throw new Error('Slip gaji yang sudah dibayarkan tidak dapat diubah kembali oleh Bendahara.');
  }
  const updatePayload: Record<string, unknown> = {
    status: params.nextStatus,
    updatedAt: serverTimestamp(),
  };
  if (params.notes !== undefined) {
    updatePayload.notes = clampString(params.notes, MAX_LENGTHS.notes);
  }
  try {
    await updateDoc(doc(db, 'payrolls', params.payroll.id), updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payrolls/${params.payroll.id}`);
  }
}

export async function treasurerApprovePayrollsBatch(payrolls: PayrollRecord[]): Promise<number> {
  const targets = payrolls.filter((p) => p.status === 'Draft');
  if (targets.length === 0) return 0;

  let approvedCount = 0;
  const chunkSize = 200;
  for (let i = 0; i < targets.length; i += chunkSize) {
    const chunk = targets.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    chunk.forEach((p) => {
      batch.update(doc(db, 'payrolls', p.id), {
        status: 'Disetujui Bendahara',
        updatedAt: serverTimestamp(),
      });
      approvedCount++;
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'payrolls');
    }
  }
  return approvedCount;
}

export async function treasurerUpdatePayroll(params: {
  payroll: PayrollRecord;
  employeeName: string;
  nip: string;
  position: string;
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
  status: PayrollStatus;
  notes: string;
}): Promise<void> {
  const cleanName = clampString(params.employeeName, MAX_LENGTHS.name) || params.payroll.employeeName;
  const cleanNip = clampString(params.nip, MAX_LENGTHS.nip);
  const cleanPosition = clampString(params.position, MAX_LENGTHS.position) || params.payroll.position;

  const baseSalary = Math.max(0, Math.round(Number(params.baseSalary) || 0));
  const positionAllowance = Math.max(0, Math.round(Number(params.positionAllowance) || 0));
  const riceAllowance = Math.max(0, Math.round(Number(params.riceAllowance) || 0));
  const overtimeAllowance = Math.max(0, Math.round(Number(params.overtimeAllowance) || 0));
  const otherAllowance = Math.max(0, Math.round(Number(params.otherAllowance) || 0));
  const grossSalary =
    baseSalary + positionAllowance + riceAllowance + overtimeAllowance + otherAllowance;

  const bpjsHealthDeduction = Math.max(0, Math.round(Number(params.bpjsHealthDeduction) || 0));
  const bpjsEmploymentDeduction = Math.max(
    0,
    Math.round(Number(params.bpjsEmploymentDeduction) || 0)
  );
  const socialFundDeduction = Math.max(0, Math.round(Number(params.socialFundDeduction) || 0));
  const savingsDeduction = Math.max(0, Math.round(Number(params.savingsDeduction) || 0));
  const loanDeduction = Math.max(0, Math.round(Number(params.loanDeduction) || 0));
  const otherDeduction = Math.max(0, Math.round(Number(params.otherDeduction) || 0));
  const totalDeduction =
    bpjsHealthDeduction +
    bpjsEmploymentDeduction +
    socialFundDeduction +
    savingsDeduction +
    loanDeduction +
    otherDeduction;
  const netSalary = Math.max(0, grossSalary - totalDeduction);

  const isPaid = params.status === 'Dibayarkan';
  const nowIso = new Date().toISOString();

  try {
    await updateDoc(doc(db, 'payrolls', params.payroll.id), {
      employeeName: cleanName,
      nip: cleanNip,
      position: cleanPosition,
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
      status: params.status,
      paidAt: isPaid ? params.payroll.paidAt || nowIso : '',
      notes: clampString(params.notes, MAX_LENGTHS.notes),
      updatedAt: serverTimestamp(),
      functionalAllowance: deleteField(),
      transportAllowance: deleteField(),
      bonus: deleteField(),
      bpjsDeduction: deleteField(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payrolls/${params.payroll.id}`);
  }
}

export async function deletePayrollRecord(payrollId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'payrolls', payrollId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `payrolls/${payrollId}`);
  }
}

export async function verifyStaffAccount(params: {
  targetUser: UserProfile;
  status: VerificationStatus;
  role?: 'staff' | 'principal' | 'cashier';
  employee?: EmployeeRecord | null;
}): Promise<void> {
  const batch = writeBatch(db);
  const userRef = doc(db, 'users', params.targetUser.uid);

  if (params.status === 'approved' && params.employee) {
    const emp = normalizeEmployee(params.employee as EmployeeRecord & Record<string, unknown>);
    batch.update(userRef, {
      ...(params.role ? { role: params.role } : {}),
      verificationStatus: 'approved',
      employeeId: emp.id,
      requestedPosition: emp.position,
      nip: emp.nip || params.targetUser.nip,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'employees', emp.id), {
      userUid: params.targetUser.uid,
      email: clampString(params.targetUser.email, MAX_LENGTHS.email).toLowerCase(),
      waNumber: params.targetUser.waNumber || emp.waNumber,
      baseSalary: emp.baseSalary,
      positionAllowance: emp.positionAllowance,
      riceAllowance: emp.riceAllowance,
      overtimeAllowance: emp.overtimeAllowance,
      otherAllowance: emp.otherAllowance,
      bpjsHealthDeduction: emp.bpjsHealthDeduction,
      bpjsEmploymentDeduction: emp.bpjsEmploymentDeduction,
      socialFundDeduction: emp.socialFundDeduction,
      savingsDeduction: emp.savingsDeduction,
      loanDeduction: emp.loanDeduction,
      otherDeduction: emp.otherDeduction,
      functionalAllowance: deleteField(),
      transportAllowance: deleteField(),
      bpjsDeduction: deleteField(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'staffDirectory', emp.id), {
      isLinked: true,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(userRef, {
      ...(params.role ? { role: params.role } : {}),
      verificationStatus: params.status,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${params.targetUser.uid}`);
  }
}

export async function seedSamplePayrollData(): Promise<void> {
  const currentMonth = getCurrentMonthKey();
  const currentLabel = formatMonthLabel(currentMonth);

  const sampleEmployees: Array<{
    id: string;
    nip: string;
    name: string;
    position: string;
    category: EmployeeCategory;
    waNumber: string;
    bankName: string;
    bankAccount: string;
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
  }> = [
    {
      id: 'emp_19780101',
      nip: '19780101200501',
      name: SCHOOL_INFO.signatories.kepalaSekolah.name,
      position: 'Kepala Sekolah',
      category: 'Kepala Sekolah',
      waNumber: '628112500101',
      bankName: 'Bank BPD DIY',
      bankAccount: '001221004512',
      baseSalary: 5200000,
      positionAllowance: 1850000,
      riceAllowance: 300000,
      overtimeAllowance: 0,
      otherAllowance: 350000,
      bpjsHealthDeduction: 120000,
      bpjsEmploymentDeduction: 110000,
      socialFundDeduction: 50000,
      savingsDeduction: 200000,
      loanDeduction: 0,
      otherDeduction: 0,
    },
    {
      id: 'emp_19820415',
      nip: '19820415200802',
      name: SCHOOL_INFO.signatories.bendahara.name,
      position: 'Bendahara & Guru Wali Kelas',
      category: 'Tenaga Pendidik',
      waNumber: '628122700202',
      bankName: 'Bank BPD DIY',
      bankAccount: '001221007823',
      baseSalary: 4100000,
      positionAllowance: 950000,
      riceAllowance: 250000,
      overtimeAllowance: 200000,
      otherAllowance: 150000,
      bpjsHealthDeduction: 95000,
      bpjsEmploymentDeduction: 80000,
      socialFundDeduction: 40000,
      savingsDeduction: 150000,
      loanDeduction: 0,
      otherDeduction: 0,
    },
    {
      id: 'emp_19900622',
      nip: '19900622201403',
      name: SCHOOL_INFO.signatories.kasir.name,
      position: 'Kasir & Administrasi Keuangan',
      category: 'Tenaga Kependidikan',
      waNumber: '628139200303',
      bankName: 'BRI',
      bankAccount: '024501019881',
      baseSalary: 3250000,
      positionAllowance: 600000,
      riceAllowance: 250000,
      overtimeAllowance: 150000,
      otherAllowance: 100000,
      bpjsHealthDeduction: 75000,
      bpjsEmploymentDeduction: 65000,
      socialFundDeduction: 30000,
      savingsDeduction: 100000,
      loanDeduction: 0,
      otherDeduction: 0,
    },
    {
      id: 'emp_19870910',
      nip: '19870910201104',
      name: 'Yohanes Krisna Wibowo, S.Pd',
      position: 'Guru Kelas 4A',
      category: 'Tenaga Pendidik',
      waNumber: '628564300404',
      bankName: 'Bank BPD DIY',
      bankAccount: '001221009914',
      baseSalary: 3850000,
      positionAllowance: 700000,
      riceAllowance: 250000,
      overtimeAllowance: 225000,
      otherAllowance: 100000,
      bpjsHealthDeduction: 85000,
      bpjsEmploymentDeduction: 70000,
      socialFundDeduction: 35000,
      savingsDeduction: 100000,
      loanDeduction: 250000,
      otherDeduction: 0,
    },
    {
      id: 'emp_19941103',
      nip: '19941103201905',
      name: 'Theresia Ratna Sari, S.Pd',
      position: 'Guru Bahasa Inggris & Ekskul',
      category: 'Tenaga Pendidik',
      waNumber: '628213300505',
      bankName: 'Mandiri',
      bankAccount: '137001928374',
      baseSalary: 3500000,
      positionAllowance: 550000,
      riceAllowance: 200000,
      overtimeAllowance: 250000,
      otherAllowance: 100000,
      bpjsHealthDeduction: 75000,
      bpjsEmploymentDeduction: 65000,
      socialFundDeduction: 30000,
      savingsDeduction: 100000,
      loanDeduction: 0,
      otherDeduction: 0,
    },
  ];

  const batch = writeBatch(db);

  sampleEmployees.forEach((emp, idx) => {
    batch.set(doc(db, 'employees', emp.id), {
      nip: emp.nip,
      name: emp.name,
      position: emp.position,
      category: emp.category,
      email: '',
      waNumber: emp.waNumber,
      bankName: emp.bankName,
      bankAccount: emp.bankAccount,
      userUid: '',
      baseSalary: emp.baseSalary,
      positionAllowance: emp.positionAllowance,
      riceAllowance: emp.riceAllowance,
      overtimeAllowance: emp.overtimeAllowance,
      otherAllowance: emp.otherAllowance,
      bpjsHealthDeduction: emp.bpjsHealthDeduction,
      bpjsEmploymentDeduction: emp.bpjsEmploymentDeduction,
      socialFundDeduction: emp.socialFundDeduction,
      savingsDeduction: emp.savingsDeduction,
      loanDeduction: emp.loanDeduction,
      otherDeduction: emp.otherDeduction,
      status: 'Aktif',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'staffDirectory', emp.id), {
      employeeId: emp.id,
      nip: emp.nip,
      name: emp.name,
      position: emp.position,
      category: emp.category,
      isLinked: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const gross =
      emp.baseSalary +
      emp.positionAllowance +
      emp.riceAllowance +
      emp.overtimeAllowance +
      emp.otherAllowance;
    const totalDeduction =
      emp.bpjsHealthDeduction +
      emp.bpjsEmploymentDeduction +
      emp.socialFundDeduction +
      emp.savingsDeduction +
      emp.loanDeduction +
      emp.otherDeduction;
    const net = Math.max(0, gross - totalDeduction);
    const slipId = sanitizeId(`slip_${emp.id}_${currentMonth}`);

    batch.set(doc(db, 'payrolls', slipId), {
      employeeId: emp.id,
      employeeName: emp.name,
      nip: emp.nip,
      position: emp.position,
      category: emp.category,
      monthKey: currentMonth,
      period: currentLabel,
      slipNumber: generateSlipNumber(currentMonth, String(101 + idx)),
      baseSalary: emp.baseSalary,
      positionAllowance: emp.positionAllowance,
      riceAllowance: emp.riceAllowance,
      overtimeAllowance: emp.overtimeAllowance,
      otherAllowance: emp.otherAllowance,
      grossSalary: gross,
      bpjsHealthDeduction: emp.bpjsHealthDeduction,
      bpjsEmploymentDeduction: emp.bpjsEmploymentDeduction,
      socialFundDeduction: emp.socialFundDeduction,
      savingsDeduction: emp.savingsDeduction,
      loanDeduction: emp.loanDeduction,
      otherDeduction: emp.otherDeduction,
      totalDeduction,
      netSalary: net,
      bankName: emp.bankName,
      bankAccount: emp.bankAccount,
      status: idx < 3 ? 'Dibayarkan' : 'Draft',
      paidAt: idx < 3 ? new Date().toISOString() : '',
      notes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'employees');
  }
}

