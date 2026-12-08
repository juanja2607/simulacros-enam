export type OptionLetter = 'A' | 'B' | 'C' | 'D';
export type AnswerChar = OptionLetter | '-';
export type AreaCode = 'MED' | 'PED' | 'EME' | 'GYO' | 'CIR' | 'SP' | 'CB' | 'ETI' | 'INV' | 'GES';
export type MacroId = 'A' | 'B' | 'C';

export interface ExamMeta {
  id: string;
  fecha: string;
  year: number;
  tipo: string;
  nombre: string;
  corto?: string;
  bank?: string;
  nota?: string;
}

export interface ExamKey {
  est: 'rev' | 'pre' | 'pre3' | 'asp';
  k: string; // 180 chars of A/B/C/D/X
  d: Record<number, string>; // 1-indexed disputed questions
}

export interface BankQuestion {
  q: string; // Stem
  o: Record<OptionLetter, string>; // Options A-D
  a: AreaCode; // ASPEFAM area code
  e: string; // Clinical explanation (Sustento clínico)
  b?: string[]; // Structured bibliography (MINSA Perú, GPC, Harrison, Nelson, etc.)
  img?: string; // Optional clinical image URL (e.g. /assets/aistudio/...)
  k?: OptionLetter; // Optional override key (used for demo questions)
}

export interface BankFile {
  q: Record<string, BankQuestion>;
}

export interface AnswerChange {
  i: number;
  from: string;
  to: string;
}

export interface HighlightRange {
  start: number;
  end: number;
}

export interface ExamRecord {
  a: string; // 180 chars of A/B/C/D/-
  f: string; // 180 chars of 0/1 (doubtful)
  cur: number; // 0..179
  used: number; // ms
  since: number; // timestamp or 0
  done: number; // timestamp or 0
  key: string; // optional manual key
  pg: Record<number, number>; // legacy field preserved for stored record compatibility
  chg: AnswerChange[];
  exp: Record<number, string>; // user personal notes per question index
  str: Record<number, string>; // struck options e.g. "AC"
  hl?: Record<string, HighlightRange[]>; // persisted simulacro stem highlights per question index
}

export interface ExamStore {
  v: number;
  ts: number;
  ex: Record<string, ExamRecord>;
}

export interface UiPrefs {
  theme: 'light' | 'dark' | 'system';
}

export interface GradeResult {
  key: string;
  auto: boolean;
  disc: Record<number, string>;
  est: string;
  ok: number;
  valid: number;
  bad: number[];
  blank: number[];
  alt: number[];
  dudOk: number;
  dudN: number;
  anul: number;
  nota: number;
  pct: number;
  chg: {
    w2r: number;
    r2w: number;
    w2w: number;
    tot: number;
  };
}

/* ---------- Thematic Review Mode ---------- */
export type ThematicFilterStatus = 'all' | 'missed' | 'reinforcing' | 'unseen' | 'doubtful';
export type ThematicFeedbackMode = 'instant' | 'exam';
export type ThematicOrder = 'random' | 'chronological';

export interface ThematicConfig {
  areas: AreaCode[];
  examIds: string[]; // empty = all available
  yearFrom?: number;
  yearTo?: number;
  status: ThematicFilterStatus;
  count: number; // 0 = all matching
  order: ThematicOrder;
  feedbackMode: ThematicFeedbackMode;
  timed: boolean; // 1 min per question when true
  isDemo?: boolean;
}

export interface ThematicQuestionItem {
  uid: string; // `${examId}:${qNum}`
  examId: string;
  examName: string;
  examFecha: string;
  qNum: number; // 1..180
  qIdx: number; // 0..179
  stem: string;
  options: Record<OptionLetter, string>;
  area: AreaCode;
  explanation: string;
  bibliography?: string[];
  img?: string;
  correctKey: OptionLetter | 'X';
  disputed?: string | null;
}

export interface ThematicSession {
  id: string;
  startedAt: number;
  finishedAt: number;
  config: ThematicConfig;
  items: ThematicQuestionItem[];
  answers: Record<string, OptionLetter>;
  flagged: Record<string, boolean>;
  struck: Record<string, string>;
  notes: Record<string, string>;
  revealed: Record<string, boolean>; // for instant feedback mode
  cur: number;
  usedMs: number;
  since: number;
}

export interface ThematicHistoryEntry {
  id: string;
  finishedAt: number;
  areas: AreaCode[];
  total: number;
  correct: number;
  usedMs: number;
  feedbackMode: ThematicFeedbackMode;
  byArea: Partial<Record<AreaCode, { ok: number; total: number }>>;
  isDemo?: boolean;
  snapshot?: CompactThematicSession;
}

export type MasteryLevel = 'error' | 'reinforcing' | 'mastered';

export interface QuestionMasteryRecord {
  area: AreaCode;
  correct: boolean; // latest attempt outcome
  ts: number; // latest attempt timestamp
  firstCorrect?: boolean; // whether the first evaluated attempt was correct
  attempts?: number; // total evaluated attempts
  misses?: number; // total incorrect attempts
  hadError?: boolean; // whether this question was ever missed
  streak?: number; // consecutive correct attempts on distinct calendar days
  lastCorrectDay?: string; // local YYYY-MM-DD of the attempt that last advanced streak
}

export interface ThematicStatsStore {
  history: ThematicHistoryEntry[];
  // Cumulative per-question mastery curve across simulacros & thematic reviews
  questionOutcomes: Record<string, QuestionMasteryRecord>;
  activeSession: ThematicSession | null;
}

export type AppView = 'home' | 'simulacros' | 'tematico' | 'exam' | 'tematico-run';

/* ---------- User Profiles & Cloud Sync ---------- */
export type StudyModePreference = 'simulacro' | 'tematico' | 'mixto';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  targetExam: string;
  preferredStudyMode: StudyModePreference;
}

export interface AllowedUserEntry {
  email: string;
  active: boolean;
  note: string;
}

/**
 * Compact thematic session representation stored in Firestore (uses itemUids
 * instead of duplicating full question stems/explanations across the wire).
 */
export interface CompactThematicSession {
  id: string;
  startedAt: number;
  finishedAt: number;
  config: ThematicConfig;
  itemUids: string[];
  answers: Record<string, OptionLetter>;
  flagged: Record<string, boolean>;
  struck: Record<string, string>;
  notes: Record<string, string>;
  revealed: Record<string, boolean>;
  cur: number;
  usedMs: number;
  since: number;
}

