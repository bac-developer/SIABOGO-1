# Security Specification — SIABOGO

## 1. Data Invariants
1. Every document ID across all collections must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
2. Only verified Google accounts (`request.auth.token.email_verified == true`) may perform write operations.
3. Users cannot self-assign `role: "admin"` unless their verified Google email matches the bootstrapped school administrator (`sdbopkri.gondolayu@gmail.com`).
4. Student PII (`parentName`, `parentWa`, `parentEmail`, `parentUid`, Virtual Accounts) resides exclusively in `/students/{studentId}` and is readable only by Admins or the linked parent (`resource.data.parentUid == request.auth.uid`).
5. Non-PII student listing (`/studentDirectory/{studentId}`) exposes only `studentId`, `nis`, `name`, `className`, and `isLinked` for the parent registration dropdown.
6. Parent registration linking is atomic: updating `students/{studentId}` (`parentUid` from `""` to `request.auth.uid`), `studentDirectory/{studentId}` (`isLinked` from `false` to `true`), and `users/{uid}` (`studentId`) must happen in the same batch (`getAfter()`). Once `parentUid` is set, another user cannot claim that student.
7. Payments (`Belum Lunas`, `Menunggu Verifikasi`, `Lunas`) are readable only by Admins or the parent whose `users/{uid}.studentId` matches `resource.data.studentId`. Parents may only transition their own payment from `Belum Lunas` to `Menunggu Verifikasi`. Once `Lunas`, only Admins can modify it (Terminal State Locking).
8. Server timestamps (`request.time`) are enforced on `createdAt` and `updatedAt`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on User Create**: Non-admin user attempts to create `/users/{uid}` with `role: "admin"`. Expected: `PERMISSION_DENIED`.
2. **Role Mutation on User Update**: Existing parent attempts to update `/users/{uid}` changing `role` to `"admin"`. Expected: `PERMISSION_DENIED`.
3. **Ghost Field Injection (Shadow Update)**: User attempts to create `/users/{uid}` with an extra undocumented field `isSuperUser: true`. Expected: `PERMISSION_DENIED`.
4. **Unverified Email Spoofing**: Request with `email: "sdbopkri.gondolayu@gmail.com"` and `email_verified: false` attempts admin write. Expected: `PERMISSION_DENIED`.
5. **PII Blanket Scrape**: Parent A attempts `get` or `list` on `/students` without matching `parentUid == uid`. Expected: `PERMISSION_DENIED`.
6. **Hijack Already-Linked Student**: Parent B attempts to update `/students/{studentId}` where `parentUid` is already set to Parent A. Expected: `PERMISSION_DENIED`.
7. **Orphaned Directory Link**: Parent attempts to set `studentDirectory/{studentId}.isLinked = true` without atomically updating `students/{studentId}.parentUid`. Expected: `PERMISSION_DENIED`.
8. **Parent Marking Own Payment Lunas**: Parent attempts to update `/payments/{paymentId}` setting `status: "Lunas"` or forging `receiptNumber`. Expected: `PERMISSION_DENIED`.
9. **Terminal State Bypass**: Parent attempts to modify a payment whose `status` is already `"Lunas"`. Expected: `PERMISSION_DENIED`.
10. **Cross-Student Payment Read**: Parent A attempts to read `/payments/{paymentId}` belonging to Student B. Expected: `PERMISSION_DENIED`.
11. **ID Poisoning**: Attempt to write `/students/invalid$id*over*limit` or oversized string (> maxLength). Expected: `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Write attempt with backdated `createdAt` or `updatedAt` != `request.time`. Expected: `PERMISSION_DENIED`.
