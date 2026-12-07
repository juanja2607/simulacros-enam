/**
 * Payload-First Security TDD Spec for Simulacros ENAM Firestore Rules.
 * Verifies all "Dirty Dozen" payloads against the Eight Pillars of Hardened Rules.
 * Intended for execution with @firebase/rules-unit-testing against the Firestore Emulator.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actor: { uid: string; emailVerified: boolean } | null;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated profile read',
    actor: null,
    operation: 'get',
    path: 'users/userA',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email write attempt',
    actor: { uid: 'userA', emailVerified: false },
    operation: 'create',
    path: 'users/userA',
    payload: {
      uid: 'userA',
      displayName: 'Spoofed',
      email: 'spoof@example.com',
      photoURL: '',
      targetExam: 'ENAM 2026',
      preferredStudyMode: 'mixto',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-user PII read on /users/{userId}',
    actor: { uid: 'userB', emailVerified: true },
    operation: 'get',
    path: 'users/userA',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Blanket list query on /users collection',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'list',
    path: 'users',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow field privilege escalation on profile create',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'create',
    path: 'users/userA',
    payload: {
      uid: 'userA',
      displayName: 'User A',
      email: 'a@example.com',
      photoURL: '',
      targetExam: 'ENAM 2026',
      preferredStudyMode: 'mixto',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Immutable uid/createdAt mutation on profile update',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'update',
    path: 'users/userA',
    payload: {
      uid: 'userB',
      displayName: 'Hijacked',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Client-forged timestamp on updatedAt',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'update',
    path: 'users/userA',
    payload: {
      displayName: 'User A',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'ID Poisoning on examId path variable',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'create',
    path: 'users/userA/exams/bad..id$poison',
    payload: {
      userId: 'userA',
      examId: 'bad..id$poison',
      a: '-'.repeat(180),
      f: '0'.repeat(180),
      cur: 0,
      used: 0,
      since: 0,
      done: 0,
      key: '',
      str: {},
      exp: {},
      chg: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Orphaned exam write without parent /users/{userId}',
    actor: { uid: 'ghostUser', emailVerified: true },
    operation: 'create',
    path: 'users/ghostUser/exams/e20260705',
    payload: {
      userId: 'ghostUser',
      examId: 'e20260705',
      a: '-'.repeat(180),
      f: '0'.repeat(180),
      cur: 0,
      used: 0,
      since: 0,
      done: 0,
      key: '',
      str: {},
      exp: {},
      chg: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Resource poisoning with invalid 180-char answer string',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'update',
    path: 'users/userA/exams/e20260705',
    payload: {
      a: 'Z'.repeat(500),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unbounded chg array >300 entries on ExamProgress',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'update',
    path: 'users/userA/exams/e20260705',
    payload: {
      chg: Array.from({ length: 305 }, (_, i) => ({ i, from: 'A', to: 'B' })),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Terminal state tampering on immutable ThematicHistoryEntry',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'update',
    path: 'users/userA/thematicHistory/th-1700000000',
    payload: {
      correct: 100,
    },
    expected: 'PERMISSION_DENIED',
  },
];
