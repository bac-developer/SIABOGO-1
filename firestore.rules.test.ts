/**
 * SIABOGO Firestore Security Rules — Dirty Dozen Adversarial Verification Suite
 * Validates schema invariants and rule constraints for all 12 adversarial payloads.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list';
  payload: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Privilege Escalation on User Create',
    collection: 'users',
    operation: 'create',
    payload: { uid: 'parent-a', role: 'admin', email: 'parenta@gmail.com' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: "incoming().role == 'admin' && isBootstrappedAdmin()",
  },
  {
    id: 2,
    name: 'Role Mutation on User Update',
    collection: 'users',
    operation: 'update',
    payload: { role: 'admin' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().role == existing().role',
  },
  {
    id: 3,
    name: 'Ghost Field Injection (Shadow Update)',
    collection: 'users',
    operation: 'create',
    payload: { uid: 'parent-a', role: 'parent', isSuperUser: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidUser(incoming()) keys().hasOnly(...)',
  },
  {
    id: 4,
    name: 'Unverified Email Spoofing',
    collection: 'students',
    operation: 'list',
    payload: { email: 'sdbopkri.gondolayu@gmail.com', email_verified: false },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedEmail() requires request.auth.token.email_verified == true',
  },
  {
    id: 5,
    name: 'PII Blanket Scrape',
    collection: 'students',
    operation: 'get',
    payload: { requestedStudentId: 'stu_1', requesterUid: 'parent-a' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'existing().parentUid == request.auth.uid',
  },
  {
    id: 6,
    name: 'Hijack Already-Linked Student',
    collection: 'students',
    operation: 'update',
    payload: { parentUid: 'parent-b' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: "existing().parentUid == ''",
  },
  {
    id: 7,
    name: 'Orphaned Directory Link',
    collection: 'studentDirectory',
    operation: 'update',
    payload: { isLinked: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'getAfter(/databases/$(database)/documents/students/$(studentId)).data.parentUid == request.auth.uid',
  },
  {
    id: 8,
    name: 'Parent Marking Own Payment Lunas',
    collection: 'payments',
    operation: 'update',
    payload: { status: 'Lunas', receiptNumber: 'FORGED' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: "incoming().status == 'Menunggu Verifikasi'",
  },
  {
    id: 9,
    name: 'Terminal State Bypass',
    collection: 'payments',
    operation: 'update',
    payload: { status: 'Menunggu Verifikasi' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: "existing().status == 'Belum Lunas'",
  },
  {
    id: 10,
    name: 'Cross-Student Payment Read',
    collection: 'payments',
    operation: 'list',
    payload: { studentId: 'stu_1', requesterStudentId: 'stu_2' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'resource.data.studentId == get(.../users/$(request.auth.uid)).data.studentId',
  },
  {
    id: 11,
    name: 'ID Poisoning',
    collection: 'students',
    operation: 'create',
    payload: { id: 'invalid$id*over*limit' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: "isValidId(id) matches '^[a-zA-Z0-9_\\\\-]+$'",
  },
  {
    id: 12,
    name: 'Client Timestamp Forgery',
    collection: 'payments',
    operation: 'create',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().createdAt == request.time',
  },
];
