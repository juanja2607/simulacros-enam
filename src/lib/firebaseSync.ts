import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { CLAVES, EXAMS_BY_ID, N } from '../data/exams';
import {
  AllowedUserEntry,
  AreaCode,
  CompactThematicSession,
  ExamRecord,
  ExamStore,
  HighlightRange,
  OptionLetter,
  QuestionMasteryRecord,
  StudyModePreference,
  ThematicHistoryEntry,
  ThematicQuestionItem,
  ThematicSession,
  ThematicStatsStore,
  UserProfile,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import { normalizeMastery } from './mastery';
import { blankRec, fixRec, LoadedBanksMap } from './storage';

const VALID_AREAS = new Set<AreaCode>([
  'MED',
  'PED',
  'EME',
  'GYO',
  'CIR',
  'SP',
  'CB',
  'ETI',
  'INV',
  'GES',
]);

// Primary administrator bootstrapped into Firestore rules
export const ADMIN_EMAIL = 'juan.quintanilla@upch.pe';
export const ADMIN_EMAILS = [ADMIN_EMAIL] as const;
const EMAIL_REGEX = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;

export function normalizeEmail(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidAllowedEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return email.length >= 3 && email.length <= 254 && EMAIL_REGEX.test(email);
}

export function isAdminEmail(email?: string | null): boolean {
  return !!email && (ADMIN_EMAILS as readonly string[]).includes(normalizeEmail(email));
}

// Tracks which cloud documents already exist so updates preserve immutable createdAt
const knownExamDocs = new Set<string>(); // `${uid}:${examId}`
const knownExamHasHl = new Set<string>(); // `${uid}:${examId}`
const knownThematicStateDocs = new Set<string>(); // `${uid}`

function clampStr(val: unknown, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

function toSafeInt(val: unknown, min = 0, max = 8640000000000): number {
  const n = Math.round(Number(val) || 0);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function sanitizeStruckMap(raw: Record<number, string> | Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (count >= 180) break;
    if (typeof v !== 'string') continue;
    const cleaned = v.replace(/[^ABCD]/g, '').slice(0, 4);
    if (cleaned) {
      out[String(k).slice(0, 40)] = cleaned;
      count++;
    }
  }
  return out;
}

function sanitizeNotesMap(raw: Record<number, string> | Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (count >= 180) break;
    if (typeof v !== 'string') continue;
    const cleaned = v.trim().slice(0, 2000);
    if (cleaned) {
      out[String(k).slice(0, 40)] = cleaned;
      count++;
    }
  }
  return out;
}

function sanitizeHighlightsMap(raw: Record<string, HighlightRange[]> | undefined): Record<string, HighlightRange[]> {
  const out: Record<string, HighlightRange[]> = {};
  if (!raw || typeof raw !== 'object') return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (count >= 180) break;
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || idx >= N || !Array.isArray(v)) continue;
    const cleaned = v
      .filter((r) => r && typeof r === 'object')
      .map((r) => ({
        start: toSafeInt(r.start, 0, 10000),
        end: toSafeInt(r.end, 0, 10000),
      }))
      .filter((r) => r.end > r.start)
      .sort((a, b) => a.start - b.start || a.end - b.end);

    const merged: HighlightRange[] = [];
    for (const r of cleaned) {
      const prev = merged[merged.length - 1];
      if (prev && r.start <= prev.end) prev.end = Math.max(prev.end, r.end);
      else if (merged.length < 50) merged.push(r);
    }

    if (merged.length > 0) {
      out[String(idx)] = merged;
      count++;
    }
  }
  return out;
}

function sanitizeExamPayload(uid: string, examId: string, rec: ExamRecord) {
  const fixed = fixRec(rec);
  const chg = (Array.isArray(fixed.chg) ? fixed.chg : []).slice(-300).map((item) => ({
    i: toSafeInt(item.i, 0, N - 1),
    from: String(item.from || '-').slice(0, 1),
    to: String(item.to || '-').slice(0, 1),
  }));

  return {
    userId: uid,
    examId,
    a: fixed.a,
    f: fixed.f,
    cur: toSafeInt(fixed.cur, 0, N - 1),
    used: toSafeInt(fixed.used, 0, 864000000),
    since: toSafeInt(fixed.since, 0),
    done: toSafeInt(fixed.done, 0),
    key: fixed.key.slice(0, 180),
    str: sanitizeStruckMap(fixed.str),
    exp: sanitizeNotesMap(fixed.exp),
    hl: sanitizeHighlightsMap(fixed.hl),
    chg,
  };
}

export function compactThematicSession(session: ThematicSession | null): CompactThematicSession | null {
  if (!session || session.config.isDemo) return null;
  const uids = session.items.map((it) => it.uid).slice(0, 300);
  const cleanAnswers: Record<string, OptionLetter> = {};
  for (const [k, v] of Object.entries(session.answers || {})) {
    if (v === 'A' || v === 'B' || v === 'C' || v === 'D') cleanAnswers[k.slice(0, 40)] = v;
  }
  const cleanFlagged: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(session.flagged || {})) {
    if (v) cleanFlagged[k.slice(0, 40)] = true;
  }
  const cleanRevealed: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(session.revealed || {})) {
    if (v) cleanRevealed[k.slice(0, 40)] = true;
  }

  return {
    id: clampStr(session.id, 64),
    startedAt: toSafeInt(session.startedAt, 0),
    finishedAt: toSafeInt(session.finishedAt, 0),
    config: {
      areas: session.config.areas.filter((a) => VALID_AREAS.has(a)).slice(0, 10),
      examIds: (session.config.examIds || []).slice(0, 20),
      ...(Number.isFinite(session.config.yearFrom) ? { yearFrom: session.config.yearFrom } : {}),
      ...(Number.isFinite(session.config.yearTo) ? { yearTo: session.config.yearTo } : {}),
      status: session.config.status,
      count: toSafeInt(session.config.count, 0, 500),
      order: session.config.order,
      feedbackMode: session.config.feedbackMode,
      timed: !!session.config.timed,
    },
    itemUids: uids,
    answers: cleanAnswers,
    flagged: cleanFlagged,
    struck: sanitizeStruckMap(session.struck),
    notes: sanitizeNotesMap(session.notes),
    revealed: cleanRevealed,
    cur: toSafeInt(session.cur, 0, Math.max(0, uids.length - 1)),
    usedMs: toSafeInt(session.usedMs, 0, 864000000),
    since: toSafeInt(session.since, 0),
  };
}

export function rehydrateThematicSession(
  compact: CompactThematicSession | null,
  banks: LoadedBanksMap,
): ThematicSession | null {
  if (!compact || !Array.isArray(compact.itemUids) || compact.itemUids.length === 0) return null;
  const items: ThematicQuestionItem[] = [];
  for (const uid of compact.itemUids) {
    const [examId, qNumStr] = uid.split(':');
    const qNum = Number(qNumStr);
    const exam = EXAMS_BY_ID[examId];
    const q = banks[examId]?.[String(qNum)];
    const clave = CLAVES[examId];
    if (!exam || !q || !clave || !Number.isInteger(qNum) || qNum < 1 || qNum > N) continue;
    const correctKey = (clave.k[qNum - 1] || 'X') as OptionLetter | 'X';
    items.push({
      uid,
      examId,
      examName: exam.corto || exam.nombre,
      examFecha: exam.fecha,
      qNum,
      qIdx: qNum - 1,
      stem: q.q,
      options: q.o,
      area: q.a,
      explanation: q.e,
      bibliography: q.b,
      img: q.img,
      correctKey,
      disputed: qNum in clave.d ? clave.d[qNum] : null,
    });
  }
  if (items.length === 0) return null;
  return {
    id: compact.id,
    startedAt: compact.startedAt,
    finishedAt: compact.finishedAt,
    config: compact.config,
    items,
    answers: compact.answers || {},
    flagged: compact.flagged || {},
    struck: compact.struck || {},
    notes: compact.notes || {},
    revealed: compact.revealed || {},
    cur: Math.max(0, Math.min(items.length - 1, compact.cur || 0)),
    usedMs: compact.usedMs || 0,
    since: compact.since || 0,
  };
}

export function clearSyncDocCache(): void {
  knownExamDocs.clear();
  knownExamHasHl.clear();
  knownThematicStateDocs.clear();
}

export interface EmailAccessResult {
  allowed: boolean;
  isAdmin: boolean;
  email: string;
  reason?: 'unverified' | 'not-allowed' | 'firestore-error';
  errorCode?: string;
}

/**
 * Verifies whether the authenticated Google user is authorized via ADMIN_EMAIL
 * or an active document at /allowedUsers/{email}.
 */
export async function checkEmailAccess(user: User): Promise<EmailAccessResult> {
  const email = normalizeEmail(user.email || '');
  if (!email || !user.emailVerified) {
    return { allowed: false, isAdmin: false, email, reason: 'unverified' };
  }
  if (email === ADMIN_EMAIL) {
    return { allowed: true, isAdmin: true, email };
  }

  try {
    const snap = await getDoc(doc(db, 'allowedUsers', email));
    if (!snap.exists()) {
      return { allowed: false, isAdmin: false, email, reason: 'not-allowed' };
    }
    const data = snap.data();
    const active = data && 'active' in data ? data.active === true : true;
    if (!active) {
      return { allowed: false, isAdmin: false, email, reason: 'not-allowed' };
    }
    return { allowed: true, isAdmin: false, email };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    console.error('checkEmailAccess error:', code, err);
    return { allowed: false, isAdmin: false, email, reason: 'firestore-error', errorCode: code };
  }
}

/**
 * Admin-only: fetches authorized email list (bounded to 200 entries).
 */
export async function fetchAllowedUsers(): Promise<AllowedUserEntry[]> {
  const path = 'allowedUsers';
  try {
    const snap = await getDocs(query(collection(db, 'allowedUsers'), limit(200)));
    const list: AllowedUserEntry[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const email = normalizeEmail(d.email || docSnap.id);
      if (!email) return;
      list.push({
        email,
        active: 'active' in d ? d.active === true : true,
        note: clampStr(d.note || '', 120),
      });
    });
    list.sort((a, b) => a.email.localeCompare(b.email));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Admin-only: authorizes a Google email address in /allowedUsers/{email}.
 */
export async function addAllowedUser(
  adminUid: string,
  rawEmail: string,
  rawNote = '',
): Promise<AllowedUserEntry> {
  const email = normalizeEmail(rawEmail);
  if (!isValidAllowedEmail(email)) {
    throw new Error('Ingresa un correo electrónico válido.');
  }
  const note = clampStr(rawNote, 120);
  const path = `allowedUsers/${email}`;
  const ref = doc(db, 'allowedUsers', email);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      try {
        await updateDoc(ref, {
          active: true,
          note,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Fallback for docs created manually in Firebase Console without full schema fields
        await deleteDoc(ref);
        await setDoc(ref, {
          email,
          active: true,
          note,
          addedBy: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(ref, {
        email,
        active: true,
        note,
        addedBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { email, active: true, note };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Admin-only: toggles active status of an allowed email.
 */
export async function setAllowedUserActive(
  adminUid: string,
  rawEmail: string,
  active: boolean,
  note = '',
): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (!isValidAllowedEmail(email)) return;
  const cleanNote = clampStr(note, 120);
  const path = `allowedUsers/${email}`;
  const ref = doc(db, 'allowedUsers', email);

  try {
    try {
      await updateDoc(ref, {
        active,
        note: cleanNote,
        updatedAt: serverTimestamp(),
      });
    } catch {
      await deleteDoc(ref);
      await setDoc(ref, {
        email,
        active,
        note: cleanNote,
        addedBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Admin-only: permanently removes an email from /allowedUsers/{email}.
 */
export async function removeAllowedUser(rawEmail: string): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (!isValidAllowedEmail(email)) return;
  const path = `allowedUsers/${email}`;
  try {
    await deleteDoc(doc(db, 'allowedUsers', email));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Ensures the signed-in user has a profile document at /users/{uid}.
 */
export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      const profile: UserProfile = {
        uid: user.uid,
        displayName: clampStr(data.displayName || user.displayName || 'Estudiante ENAM', 100),
        email: clampStr(data.email || user.email || '', 254),
        photoURL: clampStr(data.photoURL || user.photoURL || '', 500),
        targetExam: clampStr(data.targetExam || 'ENAM 2026', 100),
        preferredStudyMode:
          data.preferredStudyMode === 'simulacro' ||
          data.preferredStudyMode === 'tematico' ||
          data.preferredStudyMode === 'mixto'
            ? data.preferredStudyMode
            : 'mixto',
      };
      return profile;
    }

    const initialProfile: UserProfile = {
      uid: user.uid,
      displayName: clampStr(user.displayName || user.email?.split('@')[0] || 'Estudiante ENAM', 100),
      email: clampStr(user.email || '', 254),
      photoURL: clampStr(user.photoURL || '', 500),
      targetExam: 'ENAM 2026',
      preferredStudyMode: 'mixto',
    };

    await setDoc(ref, {
      ...initialProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return initialProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileCloud(
  uid: string,
  patch: {
    displayName: string;
    photoURL: string;
    targetExam: string;
    preferredStudyMode: StudyModePreference;
  },
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      displayName: clampStr(patch.displayName || 'Estudiante ENAM', 100),
      photoURL: clampStr(patch.photoURL, 500),
      targetExam: clampStr(patch.targetExam, 100),
      preferredStudyMode: patch.preferredStudyMode,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface HydratedCloudData {
  exams: Record<string, ExamRecord>;
  compactActiveSession: CompactThematicSession | null;
  questionOutcomes: ThematicStatsStore['questionOutcomes'];
  history: ThematicHistoryEntry[];
  hasCloudData: boolean;
}

/**
 * One-time cloud hydration on sign-in (bounded queries, zero polling).
 */
export async function fetchUserCloudData(uid: string): Promise<HydratedCloudData> {
  const examsPath = `users/${uid}/exams`;
  const statePath = `users/${uid}/thematicState/current`;
  const historyPath = `users/${uid}/thematicHistory`;

  const [examsSnap, stateSnap, historySnap] = await Promise.all([
    getDocs(
      query(collection(db, 'users', uid, 'exams'), where('userId', '==', uid), limit(20)),
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, examsPath)),
    getDoc(doc(db, 'users', uid, 'thematicState', 'current')).catch((err) =>
      handleFirestoreError(err, OperationType.GET, statePath),
    ),
    getDocs(
      query(collection(db, 'users', uid, 'thematicHistory'), where('userId', '==', uid), limit(40)),
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, historyPath)),
  ]);

  const exams: Record<string, ExamRecord> = {};
  examsSnap.forEach((docSnap) => {
    const id = docSnap.id;
    if (!EXAMS_BY_ID[id]) return;
    const cacheKey = `${uid}:${id}`;
    knownExamDocs.add(cacheKey);
    const d = docSnap.data();
    if (d.hl && typeof d.hl === 'object') {
      knownExamHasHl.add(cacheKey);
    }
    exams[id] = fixRec({
      a: d.a,
      f: d.f,
      cur: d.cur,
      used: d.used,
      since: d.since,
      done: d.done,
      key: d.key,
      str: d.str,
      exp: d.exp,
      hl: d.hl,
      chg: d.chg,
      pg: {}, // PDF page mappings stay device-local
    });
  });

  let compactActiveSession: CompactThematicSession | null = null;
  let questionOutcomes: ThematicStatsStore['questionOutcomes'] = {};
  if (stateSnap.exists()) {
    knownThematicStateDocs.add(uid);
    const sd = stateSnap.data();
    if (sd.hasActiveSession && sd.activeSession && typeof sd.activeSession === 'object') {
      compactActiveSession = sd.activeSession as CompactThematicSession;
    }
    if (sd.questionOutcomes && typeof sd.questionOutcomes === 'object') {
      questionOutcomes = sd.questionOutcomes as ThematicStatsStore['questionOutcomes'];
    }
  }

  const history: ThematicHistoryEntry[] = [];
  historySnap.forEach((docSnap) => {
    const d = docSnap.data();
    history.push({
      id: String(d.sessionId || docSnap.id),
      finishedAt: Number(d.finishedAt) || 0,
      areas: Array.isArray(d.areas) ? (d.areas as AreaCode[]) : [],
      total: Number(d.total) || 0,
      correct: Number(d.correct) || 0,
      usedMs: Number(d.usedMs) || 0,
      feedbackMode: d.feedbackMode === 'exam' ? 'exam' : 'instant',
      byArea: (d.byArea || {}) as ThematicHistoryEntry['byArea'],
    });
  });
  history.sort((a, b) => b.finishedAt - a.finishedAt);

  const hasCloudData =
    Object.keys(exams).length > 0 || stateSnap.exists() || history.length > 0;

  return {
    exams,
    compactActiveSession,
    questionOutcomes,
    history: history.slice(0, 40),
    hasCloudData,
  };
}

export function hasCloudExamHl(uid: string, examId: string): boolean {
  return knownExamHasHl.has(`${uid}:${examId}`);
}

/**
 * Merges cloud exams with local per-user exams (preserving device-local PDF page links `pg`,
 * and preserving un-synced local highlights if the cloud document predates `hl`).
 */
export function mergeExamStores(
  localStore: ExamStore,
  cloudExams: Record<string, ExamRecord>,
  uid?: string,
): ExamStore {
  const merged: Record<string, ExamRecord> = { ...localStore.ex };
  for (const [id, cloudRec] of Object.entries(cloudExams)) {
    const localRec = merged[id];
    const cloudTracksHl = uid ? knownExamHasHl.has(`${uid}:${id}`) : Object.keys(cloudRec.hl || {}).length > 0;
    const preservedHl =
      !cloudTracksHl && localRec?.hl && Object.keys(localRec.hl).length > 0
        ? localRec.hl
        : cloudRec.hl || {};
    merged[id] = {
      ...cloudRec,
      hl: preservedHl,
      // Keep device-local PDF page mappings intact
      pg: localRec?.pg || {},
    };
  }
  return {
    v: 1,
    ts: Date.now(),
    ex: merged,
  };
}

/**
 * Syncs a single Simulacro ENAM exam document to Firestore (called every 2 questions passed,
 * or on finish/reset/exit). Never uploads PDF annotations.
 */
export async function syncExamToCloud(
  uid: string,
  examId: string,
  record: ExamRecord,
): Promise<void> {
  if (!uid || !EXAMS_BY_ID[examId]) return;
  const path = `users/${uid}/exams/${examId}`;
  const ref = doc(db, 'users', uid, 'exams', examId);
  const cacheKey = `${uid}:${examId}`;
  const payload = sanitizeExamPayload(uid, examId, record || blankRec());
  const includeHl = Object.keys(payload.hl).length > 0 || knownExamHasHl.has(cacheKey);

  const buildCreateBody = () => {
    const body: Record<string, unknown> = {
      userId: payload.userId,
      examId: payload.examId,
      a: payload.a,
      f: payload.f,
      cur: payload.cur,
      used: payload.used,
      since: payload.since,
      done: payload.done,
      key: payload.key,
      str: payload.str,
      exp: payload.exp,
      chg: payload.chg,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (includeHl) body.hl = payload.hl;
    return body;
  };

  const buildUpdateBody = () => {
    const body: Record<string, unknown> = {
      a: payload.a,
      f: payload.f,
      cur: payload.cur,
      used: payload.used,
      since: payload.since,
      done: payload.done,
      key: payload.key,
      str: payload.str,
      exp: payload.exp,
      chg: payload.chg,
      updatedAt: serverTimestamp(),
    };
    if (includeHl) body.hl = payload.hl;
    return body;
  };

  const createDoc = async () => {
    await setDoc(ref, buildCreateBody());
    knownExamDocs.add(cacheKey);
    if (includeHl) knownExamHasHl.add(cacheKey);
  };

  try {
    if (knownExamDocs.has(cacheKey)) {
      try {
        await updateDoc(ref, buildUpdateBody());
        if (includeHl) knownExamHasHl.add(cacheKey);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('No document to update') || msg.includes('not-found')) {
          await createDoc();
        } else {
          throw err;
        }
      }
    } else {
      // Check if doc exists on another device before creating so we never fail createdAt immutability
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        knownExamDocs.add(cacheKey);
        const existingData = existingSnap.data();
        const hadCloudHl = !!(existingData?.hl && typeof existingData.hl === 'object');
        if (hadCloudHl) knownExamHasHl.add(cacheKey);
        const updateBody = buildUpdateBody();
        if (hadCloudHl) updateBody.hl = payload.hl;
        await updateDoc(ref, updateBody);
        if (includeHl || hadCloudHl) knownExamHasHl.add(cacheKey);
      } else {
        await createDoc();
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Syncs compact thematic session state + outcomes to Firestore (called every 2 questions passed,
 * or on session start/finish/exit). Skips demo sessions completely.
 */
export async function syncThematicStateToCloud(
  uid: string,
  store: ThematicStatsStore,
): Promise<void> {
  if (!uid) return;
  if (store.activeSession?.config.isDemo) return;

  const path = `users/${uid}/thematicState/current`;
  const ref = doc(db, 'users', uid, 'thematicState', 'current');
  const compact = compactThematicSession(store.activeSession);
  const hasActiveSession = compact !== null;
  const activeSessionMap = compact ?? {};

  // Cap outcomes map to 2500 entries matching blueprint rules
  const outcomesEntries = Object.entries(store.questionOutcomes || {}).slice(-2500);
  const questionOutcomes: Record<string, QuestionMasteryRecord> = {};
  for (const [k, v] of outcomesEntries) {
    if (v && VALID_AREAS.has(v.area)) {
      const norm = normalizeMastery(v);
      questionOutcomes[k.slice(0, 40)] = {
        area: norm.area,
        correct: norm.correct,
        ts: toSafeInt(norm.ts, 0),
        firstCorrect: norm.firstCorrect,
        attempts: toSafeInt(norm.attempts, 1, 10000),
        misses: toSafeInt(norm.misses, 0, 10000),
        hadError: norm.hadError,
        streak: toSafeInt(norm.streak, 0, 1000),
        lastCorrectDay: clampStr(norm.lastCorrectDay, 10),
      };
    }
  }

  const createDoc = async () => {
    await setDoc(ref, {
      userId: uid,
      stateId: 'current',
      hasActiveSession,
      activeSession: activeSessionMap,
      questionOutcomes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    knownThematicStateDocs.add(uid);
  };

  try {
    if (knownThematicStateDocs.has(uid)) {
      try {
        await updateDoc(ref, {
          hasActiveSession,
          activeSession: activeSessionMap,
          questionOutcomes,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('No document to update') || msg.includes('not-found')) {
          await createDoc();
        } else {
          throw err;
        }
      }
    } else {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        knownThematicStateDocs.add(uid);
        await updateDoc(ref, {
          hasActiveSession,
          activeSession: activeSessionMap,
          questionOutcomes,
          updatedAt: serverTimestamp(),
        });
      } else {
        await createDoc();
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Persists a finished thematic review session as an immutable history record.
 */
export async function saveThematicHistoryToCloud(
  uid: string,
  entry: ThematicHistoryEntry,
): Promise<void> {
  if (!uid || entry.isDemo || entry.total < 1) return;
  const sessionId = clampStr(entry.id.replace(/[^a-zA-Z0-9_-]/g, '-'), 64);
  const path = `users/${uid}/thematicHistory/${sessionId}`;
  const ref = doc(db, 'users', uid, 'thematicHistory', sessionId);

  const areas = entry.areas.filter((a) => VALID_AREAS.has(a)).slice(0, 10);
  if (areas.length === 0) return;

  const byArea: Record<string, { ok: number; total: number }> = {};
  for (const [k, v] of Object.entries(entry.byArea || {})) {
    if (VALID_AREAS.has(k as AreaCode) && v) {
      byArea[k] = {
        ok: toSafeInt(v.ok, 0, 500),
        total: toSafeInt(v.total, 0, 500),
      };
    }
  }

  const total = toSafeInt(entry.total, 1, 500);
  const correct = toSafeInt(entry.correct, 0, total);

  try {
    await setDoc(ref, {
      userId: uid,
      sessionId,
      finishedAt: toSafeInt(entry.finishedAt, 1),
      areas,
      total,
      correct,
      usedMs: toSafeInt(entry.usedMs, 0, 864000000),
      feedbackMode: entry.feedbackMode === 'exam' ? 'exam' : 'instant',
      byArea,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
