# Security Specification — Simulacros ENAM (Firestore)

## 1. Data Invariants & Relationship Mapping
- **Master Source of Truth**: `/users/{userId}` is the root profile owned strictly by `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
- **PII Isolation**: `/users/{userId}` contains `email` and is strictly readable only by `isVerifiedOwner(userId)`. `allow list` on `/users` is permanently denied (`false`).
- **Master Gate on Subcollections**: Every subcollection (`/users/{userId}/exams/{examId}`, `/users/{userId}/thematicState/{stateId}`, `/users/{userId}/thematicHistory/{sessionId}`) verifies `exists(/databases/$(database)/documents/users/$(userId))` on create/update so no orphaned progress records can be written without a valid parent profile.
- **Immutability**: `uid`, `userId`, `examId`, `stateId`, `sessionId`, and `createdAt` are strictly immutable after creation.
- **Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
- **Terminal Immutability**: `/users/{userId}/thematicHistory/{sessionId}` represents finished sessions and permanently forbids `update`.
- **Device-Local PDF Boundary**: PDF files and PDF annotations (highlights, strokes, PDF notes) are never stored in Firestore and have no Firestore collection.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read/write** on `/users/u1` or `/users/u1/exams/e20260705`.
2. **Unverified email spoofing**: Authenticated token with `email_verified: false` writing `/users/u1`.
3. **Cross-user PII read**: User `u2` attempting `get` on `/users/u1`.
4. **Blanket collection scrape**: User `u1` attempting `list` on `/users`.
5. **Shadow field injection on profile create**: Adding `isAdmin: true` or `role: 'admin'` to `/users/u1`.
6. **Immutable field mutation**: Updating `createdAt` or `uid` on `/users/u1`.
7. **Client-forged timestamp**: Writing a client timestamp instead of `request.time` (`serverTimestamp()`) on `updatedAt`.
8. **ID Poisoning**: Creating `/users/u1/exams/bad..id!with$chars` or >128-char document ID.
9. **Orphaned subcollection write**: Creating `/users/u1/exams/e20260705` before `/users/u1` exists.
10. **Answer string corruption / resource poisoning**: Writing `a` with length != 180 or invalid chars (e.g. `"Z".repeat(180)` or 1MB string) to `/users/u1/exams/e20260705`.
11. **Unbounded array injection**: Writing `chg` list with >300 items or non-map first element on `/users/u1/exams/e20260705`.
12. **Terminal history tampering**: Attempting `update` on an existing `/users/u1/thematicHistory/th-123` document.
