import { CLAVES, EXAMS, N } from '../data/exams';
import {
  AreaCode,
  ExamStore,
  MasteryLevel,
  QuestionMasteryRecord,
  ThematicStatsStore,
} from '../types';
import { gradeExam } from './grading';
import { LoadedBanksMap } from './storage';

/**
 * Required consecutive correct answers on distinct calendar days to consolidate
 * a question that was previously missed.
 */
export const REQUIRED_RECOVERY_STREAK = 2;

export function localDayKey(ts: number): string {
  const d = new Date(ts || Date.now());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface NormalizedMastery {
  area: AreaCode;
  correct: boolean;
  ts: number;
  firstCorrect: boolean;
  attempts: number;
  misses: number;
  hadError: boolean;
  streak: number;
  lastCorrectDay: string;
  level: MasteryLevel;
  score: number; // 0 = error, 0.5 = reinforcing, 1 = mastered
}

export function normalizeMastery(rec: QuestionMasteryRecord): NormalizedMastery {
  const correct = !!rec.correct;
  const ts = Number(rec.ts) || 0;
  const firstCorrect = typeof rec.firstCorrect === 'boolean' ? rec.firstCorrect : correct;
  const hadError = typeof rec.hadError === 'boolean' ? rec.hadError : !correct || !firstCorrect;
  const attempts =
    typeof rec.attempts === 'number' && rec.attempts >= 1 ? Math.round(rec.attempts) : 1;
  const misses =
    typeof rec.misses === 'number' && rec.misses >= 0 ? Math.round(rec.misses) : hadError ? 1 : 0;
  const streak =
    typeof rec.streak === 'number' && rec.streak >= 0
      ? Math.round(rec.streak)
      : correct
        ? 1
        : 0;
  const lastCorrectDay =
    typeof rec.lastCorrectDay === 'string' && rec.lastCorrectDay
      ? rec.lastCorrectDay
      : correct && ts > 0
        ? localDayKey(ts)
        : '';

  let level: MasteryLevel;
  let score: number;
  if (!correct) {
    level = 'error';
    score = 0;
  } else if (hadError && streak < REQUIRED_RECOVERY_STREAK) {
    level = 'reinforcing';
    score = 0.5;
  } else {
    level = 'mastered';
    score = 1;
  }

  return {
    area: rec.area,
    correct,
    ts,
    firstCorrect,
    attempts,
    misses,
    hadError,
    streak,
    lastCorrectDay,
    level,
    score,
  };
}

/**
 * Updates a question's mastery curve record after an evaluated attempt.
 *
 * Rules:
 * - First attempt correct without doubt -> Mastered immediately (100%).
 * - Any miss (first time or relapse) -> Active Error (0%), hadError = true, streak = 0.
 * - Correct answer marked as doubtful -> Reinforcing (50%, hadError = true, streak = 1),
 *   requiring clean recovery on a distinct calendar day before mastering.
 * - Correct after an error/doubt -> Streak advances ONLY on distinct calendar days:
 *   - 1st recovery hit -> Reinforcing (50%, streak = 1).
 *   - Same-day repeat hit -> Keeps streak = 1 (still Reinforcing, avoids short-term inflation).
 *   - 2nd consecutive clean hit on a different calendar day -> Mastered (100%, streak = 2).
 */
export function recordQuestionAttempt(
  prev: QuestionMasteryRecord | undefined,
  area: AreaCode,
  isCorrect: boolean,
  ts: number = Date.now(),
  isDoubtful: boolean = false,
): QuestionMasteryRecord {
  const day = localDayKey(ts);

  if (!prev) {
    return {
      area,
      correct: isCorrect,
      ts,
      firstCorrect: isCorrect,
      attempts: 1,
      misses: isCorrect ? 0 : 1,
      hadError: !isCorrect || isDoubtful,
      streak: isCorrect ? 1 : 0,
      lastCorrectDay: isCorrect ? day : '',
    };
  }

  const base = normalizeMastery(prev);

  if (!isCorrect) {
    return {
      area,
      correct: false,
      ts,
      firstCorrect: base.firstCorrect,
      attempts: base.attempts + 1,
      misses: base.misses + 1,
      hadError: true,
      streak: 0,
      lastCorrectDay: '',
    };
  }

  // Correct attempt marked as doubtful: keep/move into Reinforcing until verified cleanly
  if (isDoubtful) {
    return {
      area,
      correct: true,
      ts,
      firstCorrect: base.firstCorrect,
      attempts: base.attempts + 1,
      misses: base.misses,
      hadError: true,
      streak: 1,
      lastCorrectDay: day,
    };
  }

  // Clean correct attempt
  let nextStreak = base.streak;
  let nextLastDay = base.lastCorrectDay;

  if (!base.hadError) {
    nextStreak = Math.max(1, base.streak);
    nextLastDay = day;
  } else if (base.streak === 0) {
    // First recovery hit after an error
    nextStreak = 1;
    nextLastDay = day;
  } else if (day !== base.lastCorrectDay) {
    // Subsequent hit on a DIFFERENT calendar day -> advances mastery curve
    nextStreak = base.streak + 1;
    nextLastDay = day;
  }
  // If base.hadError && base.streak >= 1 && day === base.lastCorrectDay:
  // same-day repetition does NOT advance streak past 1 (requires a different day).

  return {
    area,
    correct: true,
    ts,
    firstCorrect: base.firstCorrect,
    attempts: base.attempts + 1,
    misses: base.misses,
    hadError: base.hadError,
    streak: nextStreak,
    lastCorrectDay: nextLastDay,
  };
}

/**
 * Ensures a correctly answered record that was marked doubtful is classified
 * as 'reinforcing' (never 'mastered'), keeping existing error/attempt history.
 */
export function enforceDoubtfulReinforcing(
  prev: QuestionMasteryRecord | undefined,
  area: AreaCode,
  ts: number,
  bumpTs: boolean = false,
): QuestionMasteryRecord {
  if (!prev) {
    return recordQuestionAttempt(undefined, area, true, ts, true);
  }
  const norm = normalizeMastery(prev);
  if (!norm.correct) {
    return prev;
  }
  return {
    area: norm.area,
    correct: true,
    ts: bumpTs ? Math.max(norm.ts, ts) : norm.ts,
    firstCorrect: norm.firstCorrect,
    attempts: norm.attempts,
    misses: norm.misses,
    hadError: true,
    streak: 1,
    lastCorrectDay: norm.lastCorrectDay || localDayKey(ts),
  };
}

/**
 * Builds the unified mastery map across both thematicStore.questionOutcomes
 * and any previously finished Simulacros / thematic reviews.
 */
export function buildUnifiedMasteryMap(
  examStore: ExamStore,
  thematicStore: ThematicStatsStore,
  banks: LoadedBanksMap,
): Map<string, NormalizedMastery> {
  const map = new Map<string, NormalizedMastery>();

  // 1. Seed from persistent mastery records
  for (const [uid, rec] of Object.entries(thematicStore.questionOutcomes || {})) {
    if (!rec || !rec.area) continue;
    map.set(uid, normalizeMastery(rec));
  }

  // 2. Backfill from finished simulacros and ensure doubtful correct answers stay in reinforcement
  for (const e of EXAMS) {
    const r = examStore.ex[e.id];
    if (!r || !r.done) continue;
    const g = gradeExam(r, e.id);
    const bank = banks[e.id];
    if (!g || !bank) continue;

    for (let i = 0; i < N; i++) {
      if (g.key[i] === 'X') continue;
      const ans = r.a[i];
      if (ans === '-') continue;
      const qData = bank[String(i + 1)];
      if (!qData) continue;

      const uid = `${e.id}:${i + 1}`;
      const isCorrect = ans === g.key[i];
      const isDoubtful = r.f[i] === '1';
      const existing = map.get(uid);

      if (!existing) {
        const rec = recordQuestionAttempt(undefined, qData.a, isCorrect, r.done, isDoubtful);
        map.set(uid, normalizeMastery(rec));
      } else if (isDoubtful && existing.correct && existing.level === 'mastered' && existing.ts <= r.done) {
        map.set(uid, normalizeMastery(enforceDoubtfulReinforcing(existing, qData.a, r.done)));
      }
    }
  }

  // 3. Ensure previously finished thematic sessions with doubtful correct answers also show as reinforcing
  for (const h of thematicStore.history || []) {
    if (h.isDemo || !h.snapshot) continue;
    const flagged = h.snapshot.flagged || {};
    const answers = h.snapshot.answers || {};

    for (const [uid, isFlagged] of Object.entries(flagged)) {
      if (!isFlagged) continue;
      const existing = map.get(uid);
      if (existing) {
        if (existing.correct && existing.level === 'mastered' && existing.ts <= h.finishedAt) {
          map.set(
            uid,
            normalizeMastery(enforceDoubtfulReinforcing(existing, existing.area, h.finishedAt)),
          );
        }
      } else {
        const ans = answers[uid];
        const [exId, qStr] = uid.split(':');
        const qNum = Number(qStr);
        const qData = banks[exId]?.[qStr];
        const keyChar = qData?.k || (qNum >= 1 ? CLAVES[exId]?.k?.[qNum - 1] : undefined);
        if (ans && qData && keyChar && keyChar !== 'X') {
          const rec = recordQuestionAttempt(
            undefined,
            qData.a,
            ans === keyChar,
            h.finishedAt,
            true,
          );
          map.set(uid, normalizeMastery(rec));
        }
      }
    }
  }

  return map;
}

/**
 * Merges two questionOutcomes maps (e.g., local cache + cloud) preferring
 * the entry with more attempts or more recent timestamp.
 */
export function mergeQuestionOutcomes(
  localMap: Record<string, QuestionMasteryRecord>,
  cloudMap: Record<string, QuestionMasteryRecord>,
): Record<string, QuestionMasteryRecord> {
  const merged: Record<string, QuestionMasteryRecord> = { ...localMap };
  for (const [uid, cloudRec] of Object.entries(cloudMap)) {
    const localRec = merged[uid];
    if (!localRec) {
      merged[uid] = cloudRec;
      continue;
    }
    const localNorm = normalizeMastery(localRec);
    const cloudNorm = normalizeMastery(cloudRec);
    const sameVersion = cloudNorm.ts === localNorm.ts && cloudNorm.attempts === localNorm.attempts;
    const localHasStricterState =
      sameVersion && localNorm.level !== 'mastered' && cloudNorm.level === 'mastered';

    if (
      !localHasStricterState &&
      (cloudNorm.ts > localNorm.ts ||
        (cloudNorm.ts === localNorm.ts && cloudNorm.attempts >= localNorm.attempts))
    ) {
      merged[uid] = cloudRec;
    }
  }
  return merged;
}
