import { EXAMS, EXAMS_BY_ID, N } from '../data/exams';
import {
  BankFile,
  BankQuestion,
  ExamRecord,
  ExamStore,
  HighlightRange,
  ThematicStatsStore,
  UiPrefs,
} from '../types';

export const LS_PROGRESS = 'simulacros-enam-v1';
export const LS_UI = 'simulacros-enam-ui-v2';
export const LS_THEMATIC = 'simulacros-enam-thematic-v1';
const IDB_NAME = 'simulacros-enam-pdf-v1';

let idbPromise: Promise<IDBDatabase | null> | null = null;

export function getDB(): Promise<IDBDatabase | null> {
  if (idbPromise) return idbPromise;
  idbPromise = new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      resolve(null);
      return;
    }
    const req = indexedDB.open(IDB_NAME, 3);
    req.onupgradeneeded = (ev) => {
      const db = (ev.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains('pdfs')) db.createObjectStore('pdfs');
      if (!db.objectStoreNames.contains('annots')) db.createObjectStore('annots');
      if (!db.objectStoreNames.contains('state')) db.createObjectStore('state');
      if (!db.objectStoreNames.contains('banks')) db.createObjectStore('banks');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
  return idbPromise;
}

export async function dbGet<T = unknown>(storeName: string, key: string): Promise<T | null> {
  const db = await getDB();
  if (!db) return null;
  return new Promise((res) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => res((req.result as T) ?? null);
      req.onerror = () => res(null);
    } catch {
      res(null);
    }
  });
}

export async function dbPut(storeName: string, key: string, val: unknown): Promise<void> {
  const db = await getDB();
  if (!db) return;
  return new Promise((res) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(val, key);
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    } catch {
      res();
    }
  });
}

export async function dbDelete(storeName: string, key: string): Promise<void> {
  const db = await getDB();
  if (!db) return;
  return new Promise((res) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    } catch {
      res();
    }
  });
}

export async function dbKeys(storeName: string): Promise<string[]> {
  const db = await getDB();
  if (!db) return [];
  return new Promise((res) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAllKeys();
      req.onsuccess = () => res((req.result as string[]) || []);
      req.onerror = () => res([]);
    } catch {
      res([]);
    }
  });
}

/* ---------- Exam Records (compatible with simulacros-enam-v1) ---------- */
export const blankRec = (): ExamRecord => ({
  a: '-'.repeat(N),
  f: '0'.repeat(N),
  cur: 0,
  used: 0,
  since: 0,
  done: 0,
  key: '',
  pg: {},
  chg: [],
  exp: {},
  str: {},
  hl: {},
});

function fixHighlightsMap(raw: unknown): Record<string, HighlightRange[]> {
  const out: Record<string, HighlightRange[]> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || idx >= N || !Array.isArray(v)) continue;
    const ranges: HighlightRange[] = [];
    for (const item of v) {
      if (!item || typeof item !== 'object') continue;
      const start = Math.max(0, Math.floor(Number((item as HighlightRange).start)));
      const end = Math.min(10000, Math.floor(Number((item as HighlightRange).end)));
      if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
        ranges.push({ start, end });
      }
      if (ranges.length >= 60) break;
    }
    if (ranges.length > 0) out[String(idx)] = ranges;
  }
  return out;
}

function okStr(x: unknown, chars: string, len: number): string | null {
  if (typeof x !== 'string' || x.length !== len) return null;
  for (const c of x) {
    if (chars.indexOf(c) < 0) return null;
  }
  return x;
}

export function fixRec(r: unknown): ExamRecord {
  const b = blankRec();
  if (!r || typeof r !== 'object') return b;
  const o = r as Record<string, unknown>;
  return {
    a: okStr(o.a, 'ABCD-', N) || b.a,
    f: okStr(o.f, '01', N) || b.f,
    cur: Number.isInteger(o.cur) && (o.cur as number) >= 0 && (o.cur as number) < N ? (o.cur as number) : 0,
    used: Number(o.used) > 0 ? Number(o.used) : 0,
    since: Number(o.since) > 0 ? Number(o.since) : 0,
    done: Number(o.done) > 0 ? Number(o.done) : 0,
    key: okStr(o.key, 'ABCDX', N) || '',
    pg: o.pg && typeof o.pg === 'object' ? (o.pg as Record<number, number>) : {},
    chg: Array.isArray(o.chg) ? o.chg.slice(-600) : [],
    exp: o.exp && typeof o.exp === 'object' ? (o.exp as Record<number, string>) : {},
    str: o.str && typeof o.str === 'object' ? (o.str as Record<number, string>) : {},
    hl: fixHighlightsMap(o.hl),
  };
}

export function progressLsKey(uid?: string): string {
  return uid ? `${LS_PROGRESS}:${uid}` : LS_PROGRESS;
}

export function thematicLsKey(uid?: string): string {
  return uid ? `${LS_THEMATIC}:${uid}` : LS_THEMATIC;
}

export async function loadExamStore(uid?: string): Promise<ExamStore> {
  const lsKey = progressLsKey(uid);
  const idbKey = uid ? `progress:${uid}` : 'progress';
  let lsSaved: ExamStore | null = null;
  try {
    const raw = localStorage.getItem(lsKey);
    if (raw) lsSaved = JSON.parse(raw);
  } catch {
    lsSaved = null;
  }
  const idbSaved = await dbGet<ExamStore>('state', idbKey);
  let src: ExamStore | null = null;
  if (lsSaved && lsSaved.ex && idbSaved && idbSaved.ex) {
    src = (+idbSaved.ts || 0) > (+lsSaved.ts || 0) ? idbSaved : lsSaved;
  } else {
    src = lsSaved && lsSaved.ex ? lsSaved : idbSaved && idbSaved.ex ? idbSaved : null;
  }
  const out: ExamStore = { v: 1, ts: src ? +src.ts || 0 : 0, ex: {} };
  if (src?.ex) {
    for (const id of Object.keys(src.ex)) {
      if (EXAMS_BY_ID[id]) out.ex[id] = fixRec(src.ex[id]);
    }
  }
  return out;
}

export function saveExamStore(store: ExamStore, uid?: string): boolean {
  const lsKey = progressLsKey(uid);
  const idbKey = uid ? `progress:${uid}` : 'progress';
  const next = { ...store, ts: Date.now() };
  let ok = false;
  try {
    localStorage.setItem(lsKey, JSON.stringify(next));
    ok = true;
  } catch {
    ok = false;
  }
  dbPut('state', idbKey, next);
  return ok;
}

/* ---------- UI Prefs (device-local theme preference) ---------- */
export const defaultUiPrefs = (): UiPrefs => ({
  theme: 'light',
});

export async function loadUiPrefs(): Promise<UiPrefs> {
  let theme: UiPrefs['theme'] = 'light';
  try {
    const raw = localStorage.getItem(LS_UI);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.theme === 'light' || parsed?.theme === 'dark' || parsed?.theme === 'system') {
        theme = parsed.theme;
      }
    }
  } catch {
    // ignore
  }
  if (!localStorage.getItem(LS_UI)) {
    const idbUi = await dbGet<Partial<UiPrefs>>('state', 'ui');
    if (idbUi?.theme === 'light' || idbUi?.theme === 'dark' || idbUi?.theme === 'system') {
      theme = idbUi.theme;
    }
  }
  return { theme };
}

export function saveUiPrefs(prefs: UiPrefs): void {
  try {
    localStorage.setItem(LS_UI, JSON.stringify(prefs));
  } catch {
    // ignore
  }
  dbPut('state', 'ui', prefs);
}

/* ---------- Thematic Stats Store (scoped per profile) ---------- */
export const defaultThematicStore = (): ThematicStatsStore => ({
  history: [],
  questionOutcomes: {},
  activeSession: null,
});

export async function loadThematicStore(uid?: string): Promise<ThematicStatsStore> {
  const lsKey = thematicLsKey(uid);
  const idbKey = uid ? `thematic:${uid}` : 'thematic';
  let saved: ThematicStatsStore | null = null;
  try {
    const raw = localStorage.getItem(lsKey);
    if (raw) saved = JSON.parse(raw);
  } catch {
    saved = null;
  }
  const idbSaved = await dbGet<ThematicStatsStore>('state', idbKey);
  const src = saved || idbSaved;
  if (!src || typeof src !== 'object') return defaultThematicStore();
  return {
    history: Array.isArray(src.history) ? src.history : [],
    questionOutcomes: src.questionOutcomes && typeof src.questionOutcomes === 'object' ? src.questionOutcomes : {},
    activeSession: src.activeSession || null,
  };
}

export function saveThematicStore(store: ThematicStatsStore, uid?: string): void {
  const lsKey = thematicLsKey(uid);
  const idbKey = uid ? `thematic:${uid}` : 'thematic';
  try {
    localStorage.setItem(lsKey, JSON.stringify(store));
  } catch {
    // ignore
  }
  dbPut('state', idbKey, store);
}

/* ---------- JSON Banks Discovery ---------- */
export type LoadedBanksMap = Record<string, Record<string, BankQuestion>>;
export type BankSourceMap = Record<string, 'folder' | 'cache'>;

export function validateBankObject(obj: unknown): BankFile | null {
  if (!obj || typeof obj !== 'object') return null;
  const o = obj as Record<string, unknown>;
  if (!o.q || typeof o.q !== 'object') return null;
  const keys = Object.keys(o.q as Record<string, unknown>);
  if (keys.length === 0) return null;
  return o as unknown as BankFile;
}

/**
 * Loads all JSON banks from IndexedDB cache and attempts fetching from public/banco/*.json.
 */
export async function loadAllBanks(): Promise<{
  banks: LoadedBanksMap;
  sources: BankSourceMap;
}> {
  const banks: LoadedBanksMap = {};
  const sources: BankSourceMap = {};

  // 1. Check IndexedDB cached banks (for ANY exam, including those that originally didn't have a bank field)
  const cachedBankKeys = await dbKeys('banks');
  await Promise.all(
    cachedBankKeys.map(async (id) => {
      const data = await dbGet<BankFile>('banks', id);
      const valid = validateBankObject(data);
      if (valid) {
        banks[id] = valid.q;
        sources[id] = 'cache';
      }
    }),
  );

  // 2. Try fetching from server folders (`banco/<id>.json`) for every exam with a bank path
  // (or matching `banco/${e.id}.json` if user added new ones later!)
  await Promise.all(
    EXAMS.map(async (e) => {
      const path = (e.bank || `banco/${e.id}.json`).replace(/^\/+/, '');
      const base = import.meta.env.BASE_URL || './';
      const url = `${base.endsWith('/') ? base : `${base}/`}${encodeURI(path)}`;
      try {
        const resp = await fetch(url, {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        if (!resp.ok) return;
        const ct = resp.headers.get('content-type') || '';
        // Vite SPA fallback returns text/html for missing files — guard against parsing HTML as JSON
        if (ct.includes('text/html')) return;
        const jsonObj = await resp.json();
        const valid = validateBankObject(jsonObj);
        if (valid) {
          banks[e.id] = valid.q;
          sources[e.id] = 'folder';
          await dbPut('banks', e.id, valid);
        }
      } catch {
        // File not uploaded yet in public/banco/
      }
    }),
  );

  return { banks, sources };
}

export async function saveUploadedBank(examId: string, obj: BankFile): Promise<boolean> {
  const valid = validateBankObject(obj);
  if (!valid) return false;
  await dbPut('banks', examId, valid);
  return true;
}

/**
 * Matches an uploaded JSON filename to one of the 16 EXAMS automatically.
 */
export function matchFilenameToExamId(filename: string): string | null {
  const lower = filename.toLowerCase();
  // Direct ID match (e.g., e20260705.json)
  for (const e of EXAMS) {
    if (lower.includes(e.id.toLowerCase())) return e.id;
  }
  // Exact basename match against e.bank
  for (const e of EXAMS) {
    const bankBase = e.bank ? e.bank.split('/').pop()?.toLowerCase() : '';
    if (bankBase && lower === bankBase) return e.id;
  }
  // Date pattern match YYYY.MM.DD or YYYYMMDD or DD.MM.YYYY
  for (const e of EXAMS) {
    const [dd, mm, yyyy] = e.fecha.split('.');
    const patterns = [`${yyyy}.${mm}.${dd}`, `${yyyy}-${mm}-${dd}`, `${yyyy}${mm}${dd}`, `${dd}.${mm}.${yyyy}`];
    if (patterns.some((p) => lower.includes(p))) {
      // Disambiguate 12.10.2025 internos vs preinternos
      if (e.id === 'e20251012i' && lower.includes('pre')) continue;
      if (e.id === 'e20251012p' && !lower.includes('pre')) continue;
      return e.id;
    }
  }
  return null;
}
