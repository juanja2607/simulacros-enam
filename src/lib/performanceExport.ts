import { ALL_AREA_CODES, AREAS_META, CLAVES, EXAMS, EXAMS_BY_ID, N } from '../data/exams';
import {
  AreaCode,
  ExamStore,
  OptionLetter,
  ThematicStatsStore,
} from '../types';
import { counts, day, dec, dur, gradeExam } from './grading';
import { buildUnifiedMasteryMap } from './mastery';
import { LoadedBanksMap } from './storage';

export interface PerformanceExportOptions {
  includeQuestionDetails: boolean;
  includePersonalNotes: boolean;
  targetExam?: string;
}

export interface PerformanceExportSummary {
  totalReviewed: number;
  masteredCount: number;
  reinforcingCount: number;
  doubtfulCorrectCount: number;
  errorsCount: number;
  blanksCount: number;
  doneExamsCount: number;
  thematicSessionsCount: number;
  notesCount: number;
  estimatedKb: number;
}

interface QuestionContext {
  uid: string;
  examId: string;
  examLabel: string;
  qNum: number;
  area: AreaCode;
  lastAnswer?: OptionLetter;
  correctKey?: OptionLetter;
  lastTs: number;
  everDoubtful: boolean;
  lastDoubtful: boolean;
  note?: string;
  wasBlankInExam: boolean;
  sourceLabel: string;
}

function cleanInlineText(raw: string, maxLen: number): string {
  const normalized = raw.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

function formatDateIso(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function priorityTag(masteryPct: number | null, total: number): string {
  if (total === 0 || masteryPct === null) return 'Sin datos';
  if (masteryPct < 55) return 'Crítica';
  if (masteryPct < 70) return 'Prioritaria';
  if (masteryPct < 85) return 'En consolidación';
  return 'Sólida';
}

/**
 * Collects per-question latest context (chosen option, doubt flag, personal note, blank status)
 * across finished Simulacros and finished Thematic sessions (excluding demo sessions).
 */
function collectQuestionContexts(
  examStore: ExamStore,
  thematicStore: ThematicStatsStore,
  banks: LoadedBanksMap,
): Map<string, QuestionContext> {
  const ctxMap = new Map<string, QuestionContext>();

  const ensureCtx = (
    uid: string,
    examId: string,
    qNum: number,
    area: AreaCode,
    correctKey?: OptionLetter,
  ): QuestionContext => {
    const existing = ctxMap.get(uid);
    if (existing) {
      if (!existing.correctKey && correctKey) existing.correctKey = correctKey;
      return existing;
    }
    const meta = EXAMS_BY_ID[examId];
    const created: QuestionContext = {
      uid,
      examId,
      examLabel: meta ? `${meta.fecha} (${meta.tipo})` : examId,
      qNum,
      area,
      correctKey,
      lastTs: 0,
      everDoubtful: false,
      lastDoubtful: false,
      wasBlankInExam: false,
      sourceLabel: 'Simulacro',
    };
    ctxMap.set(uid, created);
    return created;
  };

  // 1. Finished Simulacros (sorted oldest -> newest so latest context wins)
  const finishedExams = EXAMS.map((meta) => ({ meta, rec: examStore.ex[meta.id] }))
    .filter((entry) => !!entry.rec && entry.rec.done > 0)
    .sort((a, b) => (a.rec!.done || 0) - (b.rec!.done || 0));

  for (const { meta, rec } of finishedExams) {
    if (!rec) continue;
    const g = gradeExam(rec, meta.id);
    const bank = banks[meta.id];
    if (!g || !bank) continue;

    for (let i = 0; i < N; i++) {
      const keyChar = g.key[i];
      if (keyChar === 'X') continue;
      const qData = bank[String(i + 1)];
      if (!qData) continue;

      const ans = rec.a[i];
      const isDoubtful = rec.f[i] === '1';
      const note = (rec.exp?.[i] || '').trim();
      const uid = `${meta.id}:${i + 1}`;

      if (ans === '-' && !isDoubtful && !note) {
        // Still track blank questions in finished exams
        const ctx = ensureCtx(uid, meta.id, i + 1, qData.a, keyChar as OptionLetter);
        ctx.wasBlankInExam = true;
        if (rec.done >= ctx.lastTs) {
          ctx.lastTs = rec.done;
          ctx.sourceLabel = `Simulacro ${meta.fecha}`;
        }
        continue;
      }

      const ctx = ensureCtx(uid, meta.id, i + 1, qData.a, keyChar as OptionLetter);
      if (isDoubtful) ctx.everDoubtful = true;
      if (ans === '-') ctx.wasBlankInExam = true;

      if (rec.done >= ctx.lastTs) {
        ctx.lastTs = rec.done;
        if (ans === 'A' || ans === 'B' || ans === 'C' || ans === 'D') {
          ctx.lastAnswer = ans;
        }
        ctx.lastDoubtful = isDoubtful;
        ctx.sourceLabel = `Simulacro ${meta.fecha}`;
      }
      if (note) ctx.note = note;
    }
  }

  // 2. Finished Thematic sessions with snapshots (oldest -> newest)
  const finishedThematics = (thematicStore.history || [])
    .filter((h) => !h.isDemo && !!h.snapshot)
    .sort((a, b) => a.finishedAt - b.finishedAt);

  for (const h of finishedThematics) {
    const snap = h.snapshot!;
    for (const uid of snap.itemUids) {
      const [examId, qStr] = uid.split(':');
      const qNum = Number(qStr);
      const qData = banks[examId]?.[qStr];
      if (!qData || !Number.isInteger(qNum)) continue;
      const rawKey = qData.k || (qNum >= 1 ? CLAVES[examId]?.k?.[qNum - 1] : undefined);
      const validKey =
        rawKey === 'A' || rawKey === 'B' || rawKey === 'C' || rawKey === 'D' ? rawKey : undefined;
      if (!validKey) continue;

      const ans = snap.answers?.[uid];
      const isDoubtful = !!snap.flagged?.[uid];
      const note = (snap.notes?.[uid] || '').trim();
      if (!ans && !isDoubtful && !note) continue;

      const ctx = ensureCtx(uid, examId, qNum, qData.a, validKey);
      if (isDoubtful) ctx.everDoubtful = true;

      if (h.finishedAt >= ctx.lastTs) {
        ctx.lastTs = h.finishedAt;
        if (ans) ctx.lastAnswer = ans;
        ctx.lastDoubtful = isDoubtful;
        ctx.sourceLabel = `Repaso temático (${day(h.finishedAt)})`;
      }
      if (note) ctx.note = note;
    }
  }

  return ctxMap;
}

export function buildPerformanceReport(
  examStore: ExamStore,
  thematicStore: ThematicStatsStore,
  banks: LoadedBanksMap,
  options: PerformanceExportOptions,
): { markdown: string; filename: string; summary: PerformanceExportSummary } {
  const now = Date.now();
  const dateStr = formatDateIso(now);
  const masteryMap = buildUnifiedMasteryMap(examStore, thematicStore, banks);
  const ctxMap = collectQuestionContexts(examStore, thematicStore, banks);

  // Aggregate global & per-area mastery
  const areaBuckets: Record<
    AreaCode,
    {
      mastered: number;
      reinforcing: number;
      doubtfulCorrect: number;
      errors: number;
      blanks: number;
      scoreSum: number;
      total: number;
    }
  > = {
    MED: { mastered: 0, reinforcing: 0, doubtfulCorrect: 0, errors: 0, blanks: 0, scoreSum: 0, total: 0 },
    PED: { mastered: 0, reinforcing: 0, doubtfulCorrect: 0, errors: 0, blanks: 0, scoreSum: 0, total: 0 },
    EME: { mastered: 0, reinforcing: 0, doubtfulCorrect: 0, errors: 0, blanks: 0, scoreSum: 0, total: 0 },
    GYO: { mastered: 0, reinforcing: 0, doubtfulCorrect: 0, errors: 0, blanks: 0, scoreSum: 0, total: 0 },
    CIR: { mastered: 0, reinforcing: 0, doubtfulCorrect: 0, errors: 0, blanks: 0, scoreSum: 0, total: 0 },
    SP: { mastered: 0, reinforcing: 0, doubtfulCorrect: 0, errors: 0, blanks: 0, scoreSum: 0, total: 0 },
    CB: { mastered: 0, reinforcing: 0, doubtfulCorrect: 0, errors: 0, blanks: 0, scoreSum: 0, total: 0 },
    ETI: { mastered: 0, reinforcing: 0, doubtfulCorrect: 0, errors: 0, blanks: 0, scoreSum: 0, total: 0 },
    INV: { mastered: 0, reinforcing: 0, doubtfulCorrect: 0, errors: 0, blanks: 0, scoreSum: 0, total: 0 },
    GES: { mastered: 0, reinforcing: 0, doubtfulCorrect: 0, errors: 0, blanks: 0, scoreSum: 0, total: 0 },
  };

  interface WeakItem {
    uid: string;
    area: AreaCode;
    category: 'error' | 'doubtful_correct' | 'reinforcing_recovery' | 'blank';
    attempts: number;
    misses: number;
    streak: number;
    lastTs: number;
    ctx?: QuestionContext;
  }

  const weakItems: WeakItem[] = [];
  let totalReviewed = 0;
  let masteredCount = 0;
  let reinforcingCount = 0;
  let doubtfulCorrectCount = 0;
  let errorsCount = 0;
  let totalScoreSum = 0;

  for (const [uid, m] of masteryMap.entries()) {
    if (!(m.area in areaBuckets)) continue;
    const b = areaBuckets[m.area];
    const ctx = ctxMap.get(uid);

    b.total++;
    b.scoreSum += m.score;
    totalReviewed++;
    totalScoreSum += m.score;

    if (m.level === 'mastered') {
      b.mastered++;
      masteredCount++;
    } else if (m.level === 'reinforcing') {
      b.reinforcing++;
      reinforcingCount++;
      const isDoubtfulCorrect =
        m.correct && (m.misses === 0 || !!ctx?.lastDoubtful);
      if (isDoubtfulCorrect) {
        b.doubtfulCorrect++;
        doubtfulCorrectCount++;
      }
      weakItems.push({
        uid,
        area: m.area,
        category: isDoubtfulCorrect ? 'doubtful_correct' : 'reinforcing_recovery',
        attempts: m.attempts,
        misses: m.misses,
        streak: m.streak,
        lastTs: m.ts,
        ctx,
      });
    } else {
      b.errors++;
      errorsCount++;
      weakItems.push({
        uid,
        area: m.area,
        category: 'error',
        attempts: m.attempts,
        misses: m.misses,
        streak: m.streak,
        lastTs: m.ts,
        ctx,
      });
    }
  }

  // Track questions left blank in finished simulacros that have never been answered afterwards
  let blanksCount = 0;
  for (const [uid, ctx] of ctxMap.entries()) {
    if (ctx.wasBlankInExam && !masteryMap.has(uid)) {
      blanksCount++;
      if (ctx.area in areaBuckets) {
        areaBuckets[ctx.area].blanks++;
      }
      weakItems.push({
        uid,
        area: ctx.area,
        category: 'blank',
        attempts: 0,
        misses: 0,
        streak: 0,
        lastTs: ctx.lastTs,
        ctx,
      });
    }
  }

  // Count personal notes
  let notesCount = 0;
  for (const ctx of ctxMap.values()) {
    if (ctx.note) notesCount++;
  }

  // Finished Simulacros stats
  const finishedExams = EXAMS.map((meta) => ({ meta, rec: examStore.ex[meta.id] }))
    .filter((entry) => !!entry.rec && entry.rec.done > 0)
    .sort((a, b) => (b.rec!.done || 0) - (a.rec!.done || 0));

  const realThematicHistory = (thematicStore.history || [])
    .filter((h) => !h.isDemo)
    .sort((a, b) => b.finishedAt - a.finishedAt);

  // Build Markdown document
  const lines: string[] = [];

  lines.push(`# Informe de Desempeño ENAM (Listo para Análisis con IA)`);
  lines.push('');
  lines.push(`- **Fecha de exportación:** ${dateStr}`);
  if (options.targetExam) {
    lines.push(`- **Examen objetivo:** ${options.targetExam}`);
  }
  lines.push(`- **Simulacros completos rendidos:** ${finishedExams.length}`);
  lines.push(`- **Sesiones de repaso por temas:** ${realThematicHistory.length}`);
  lines.push('');

  lines.push(`## Prompt sugerido para la IA`);
  lines.push(
    `> Actúa como un tutor experto en preparación para el ENAM (ASPEFAM Perú). Analiza mi desempeño adjunto y entrégame: (1) diagnóstico claro de mis áreas y subtemas más débiles agrupando mis errores, preguntas en blanco y aciertos en duda por patología/tema específico; (2) patrones de error que detectes (por ejemplo, confusión entre diagnósticos diferenciales, manejo terapéutico, guías MINSA o inseguridad al cambiar claves); y (3) un plan de repaso priorizado de alto rendimiento antes del examen.`,
  );
  lines.push('');

  // Section 1: Global Summary
  const globalDominioPct = totalReviewed > 0 ? Math.round((totalScoreSum / totalReviewed) * 100) : 0;
  const pctOf = (n: number) => (totalReviewed > 0 ? `${Math.round((n / totalReviewed) * 100)}%` : '0%');

  lines.push(`## 1. Resumen Global de Dominio`);
  lines.push('');
  lines.push(`| Indicador | Cantidad | % del total revisado |`);
  lines.push(`| --- | ---: | ---: |`);
  lines.push(`| Tarjetas / preguntas revisadas | ${totalReviewed} | 100% |`);
  lines.push(`| Dominadas (sin error o recuperadas en 2 días distintos) | ${masteredCount} | ${pctOf(masteredCount)} |`);
  lines.push(`| En refuerzo (total) | ${reinforcingCount} | ${pctOf(reinforcingCount)} |`);
  lines.push(`| └─ Correctas marcadas como dudosas | ${doubtfulCorrectCount} | ${pctOf(doubtfulCorrectCount)} |`);
  lines.push(`| └─ En recuperación tras error previo | ${Math.max(0, reinforcingCount - doubtfulCorrectCount)} | ${pctOf(Math.max(0, reinforcingCount - doubtfulCorrectCount))} |`);
  lines.push(`| Errores activos (último intento incorrecto) | ${errorsCount} | ${pctOf(errorsCount)} |`);
  lines.push(`| Preguntas dejadas en blanco (aún sin responder) | ${blanksCount} | — |`);
  lines.push(`| **Índice de dominio ponderado global** | **${globalDominioPct}%** | *(Dominada=1, Refuerzo=0.5, Error=0)* |`);
  lines.push('');

  // Section 2: Macroareas & Areas
  lines.push(`## 2. Desempeño por Macroáreas y Especialidades ASPEFAM`);
  lines.push('');

  lines.push(`### Por Macroárea`);
  lines.push(`| Macroárea | Revisadas | Dominadas | En refuerzo | Errores | Dominio |`);
  lines.push(`| --- | ---: | ---: | ---: | ---: | ---: |`);
  for (const macro of AREAS_META.macros) {
    let mTot = 0;
    let mMas = 0;
    let mRef = 0;
    let mErr = 0;
    let mScore = 0;
    for (const code of macro.rubros) {
      const b = areaBuckets[code];
      mTot += b.total;
      mMas += b.mastered;
      mRef += b.reinforcing;
      mErr += b.errors;
      mScore += b.scoreSum;
    }
    const pct = mTot > 0 ? `${Math.round((mScore / mTot) * 100)}%` : '—';
    lines.push(`| ${macro.name} | ${mTot} | ${mMas} | ${mRef} | ${mErr} | ${pct} |`);
  }
  lines.push('');

  lines.push(`### Por Especialidad (ordenadas de menor a mayor dominio)`);
  lines.push(`| Área | Revisadas | Dominadas | En refuerzo (dudosas) | Errores | En blanco | Dominio | Prioridad |`);
  lines.push(`| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |`);

  const sortedAreas = ALL_AREA_CODES.map((code) => {
    const b = areaBuckets[code];
    const masteryPct = b.total > 0 ? Math.round((b.scoreSum / b.total) * 100) : null;
    return { code, name: AREAS_META.rubros[code].name, ...b, masteryPct };
  }).sort((a, b) => {
    if (a.masteryPct === null && b.masteryPct === null) return 0;
    if (a.masteryPct === null) return 1;
    if (b.masteryPct === null) return -1;
    return a.masteryPct - b.masteryPct;
  });

  for (const a of sortedAreas) {
    const pctStr = a.masteryPct !== null ? `${a.masteryPct}%` : '—';
    const refStr = a.doubtfulCorrect > 0 ? `${a.reinforcing} (${a.doubtfulCorrect} dud.)` : `${a.reinforcing}`;
    lines.push(
      `| ${a.name} (${a.code}) | ${a.total} | ${a.mastered} | ${refStr} | ${a.errors} | ${a.blanks} | ${pctStr} | ${priorityTag(a.masteryPct, a.total)} |`,
    );
  }
  lines.push('');

  // Section 3: Simulacros History & Exam-taking behavior
  lines.push(`## 3. Historial de Simulacros Completos y Conducta de Examen`);
  lines.push('');
  if (finishedExams.length === 0) {
    lines.push(`_Aún no hay simulacros completos finalizados._`);
    lines.push('');
  } else {
    lines.push(`| Simulacro | Fecha rendido | Nota (/20) | Aciertos | Blanco | Tiempo | Dudosas (acert./tot.) | Cambios clave (M→B / B→M / M→M) | Áreas más bajas |`);
    lines.push(`| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |`);

    let totalW2R = 0;
    let totalR2W = 0;
    let totalW2W = 0;
    let totalDudOk = 0;
    let totalDudN = 0;

    for (const { meta, rec } of finishedExams) {
      if (!rec) continue;
      const g = gradeExam(rec, meta.id);
      const bank = banks[meta.id];
      const c = counts(rec);

      if (!g) {
        lines.push(
          `| ${meta.fecha} · ${meta.tipo} | ${day(rec.done)} | Sin clave | ${c.ans}/${N} resp. | ${N - c.ans} | ${dur(rec.used)} | — | — | — |`,
        );
        continue;
      }

      totalW2R += g.chg.w2r;
      totalR2W += g.chg.r2w;
      totalW2W += g.chg.w2w;
      totalDudOk += g.dudOk;
      totalDudN += g.dudN;

      // Compute top 3 weakest areas in this specific exam
      let weakestStr = '—';
      if (bank) {
        const exAreas: Partial<Record<AreaCode, { ok: number; tot: number }>> = {};
        for (let i = 0; i < N; i++) {
          if (g.key[i] === 'X') continue;
          const q = bank[String(i + 1)];
          if (!q) continue;
          if (!exAreas[q.a]) exAreas[q.a] = { ok: 0, tot: 0 };
          exAreas[q.a]!.tot++;
          if (rec.a[i] === g.key[i]) exAreas[q.a]!.ok++;
        }
        const ranked = Object.entries(exAreas)
          .filter(([, v]) => (v?.tot || 0) >= 3)
          .map(([code, v]) => ({
            code,
            pct: Math.round(((v!.ok || 0) / v!.tot) * 100),
            ok: v!.ok,
            tot: v!.tot,
          }))
          .sort((a, b) => a.pct - b.pct)
          .slice(0, 3);
        if (ranked.length > 0) {
          weakestStr = ranked.map((x) => `${x.code} ${x.pct}% (${x.ok}/${x.tot})`).join(', ');
        }
      }

      const chgStr = g.chg.tot > 0 ? `+${g.chg.w2r} / -${g.chg.r2w} / =${g.chg.w2w}` : '0';
      const dudStr = g.dudN > 0 ? `${g.dudOk}/${g.dudN} (${Math.round((g.dudOk / g.dudN) * 100)}%)` : '0';

      lines.push(
        `| ${meta.fecha} · ${meta.tipo} | ${day(rec.done)} | **${dec(g.nota, 2)}** | ${g.ok}/${g.valid} (${dec(g.pct, 1)}%) | ${g.blank.length} | ${dur(rec.used)} | ${dudStr} | ${chgStr} | ${weakestStr} |`,
      );
    }

    lines.push('');
    if (totalDudN > 0 || totalW2R + totalR2W + totalW2W > 0) {
      lines.push(`**Patrones globales en simulacros:**`);
      if (totalDudN > 0) {
        lines.push(
          `- **Calibración en preguntas dudosas:** ${totalDudOk}/${totalDudN} acertadas (${Math.round((totalDudOk / totalDudN) * 100)}% de acierto cuando marcaste duda).`,
        );
      }
      if (totalW2R + totalR2W + totalW2W > 0) {
        lines.push(
          `- **Cambios de respuesta acumulados:** Mal→Bien: ${totalW2R} | Bien→Mal: ${totalR2W} | Mal→Mal: ${totalW2W}.`,
        );
      }
      lines.push('');
    }
  }

  // Section 4: Thematic Reviews History
  if (realThematicHistory.length > 0) {
    lines.push(`## 4. Sesiones de Repaso por Temas (últimas ${Math.min(15, realThematicHistory.length)} de ${realThematicHistory.length})`);
    lines.push('');
    lines.push(`| Fecha | Áreas practicadas | Resultado | Duración | Modalidad |`);
    lines.push(`| --- | --- | ---: | ---: | --- |`);
    for (const h of realThematicHistory.slice(0, 15)) {
      const areasStr = h.areas.map((a) => AREAS_META.rubros[a]?.name || a).join(', ');
      const pct = h.total > 0 ? Math.round((h.correct / h.total) * 100) : 0;
      const modeStr = h.feedbackMode === 'instant' ? 'Feedback inmediato' : 'Modo examen';
      lines.push(
        `| ${day(h.finishedAt)} | ${areasStr} | ${h.correct}/${h.total} (${pct}%) | ${dur(h.usedMs)} | ${modeStr} |`,
      );
    }
    lines.push('');
  }

  // Section 5: Detailed Weak Questions Breakdown (for topic/subtopic clustering by AI)
  if (options.includeQuestionDetails) {
    const errorsList = weakItems.filter((w) => w.category === 'error');
    const doubtfulList = weakItems.filter((w) => w.category === 'doubtful_correct');
    const recoveryList = weakItems.filter((w) => w.category === 'reinforcing_recovery');
    const blanksList = weakItems.filter((w) => w.category === 'blank');

    const formatItemLine = (w: WeakItem): string => {
      const [examId, qStr] = w.uid.split(':');
      const qData = banks[examId]?.[qStr];
      const meta = EXAMS_BY_ID[examId];
      const examShort = meta ? meta.fecha : examId;
      const ctx = w.ctx;

      const tags: string[] = [];
      if (w.category === 'error') {
        tags.push(w.misses >= 2 ? `ERROR RECURRENTE (${w.misses} fallos/${w.attempts} int.)` : 'ERROR');
        if (ctx?.lastDoubtful) tags.push('con duda');
      } else if (w.category === 'doubtful_correct') {
        tags.push('ACIERTO EN DUDA');
      } else if (w.category === 'reinforcing_recovery') {
        tags.push(`EN REFUERZO (${w.misses} fallo previo, racha ${w.streak}/2)`);
      } else {
        tags.push('EN BLANCO');
      }

      const keyChar =
        ctx?.correctKey ||
        qData?.k ||
        (Number(qStr) >= 1 ? (CLAVES[examId]?.k?.[Number(qStr) - 1] as OptionLetter | undefined) : undefined);

      const parts: string[] = [`- **[${w.area}] ${examShort} P${qStr}** · ${tags.join(' · ')}`];

      if (qData) {
        parts.push(`  - *Enunciado:* ${cleanInlineText(qData.q, 230)}`);
        if (w.category === 'error' && ctx?.lastAnswer && qData.o[ctx.lastAnswer]) {
          parts.push(
            `  - *Tu respuesta:* ${ctx.lastAnswer} (${cleanInlineText(qData.o[ctx.lastAnswer], 100)})`,
          );
        }
        if (keyChar && qData.o[keyChar]) {
          parts.push(
            `  - *Clave correcta:* ${keyChar} (${cleanInlineText(qData.o[keyChar], 110)})`,
          );
        }
      } else if (keyChar) {
        parts.push(
          `  - *Clave:* ${keyChar}${ctx?.lastAnswer ? ` · *Marcada:* ${ctx.lastAnswer}` : ''}`,
        );
      }

      if (options.includePersonalNotes && ctx?.note) {
        parts.push(`  - *Nota personal:* ${cleanInlineText(ctx.note, 180)}`);
      }

      return parts.join('\n');
    };

    const appendGroupedSection = (title: string, subtitle: string, list: WeakItem[]) => {
      lines.push(`### ${title} (${list.length})`);
      lines.push(subtitle);
      lines.push('');
      if (list.length === 0) {
        lines.push(`_Sin registros en esta categoría._`);
        lines.push('');
        return;
      }

      // Group by Area in priority order (weakest areas first)
      const areaOrder = sortedAreas.map((a) => a.code);
      for (const areaCode of areaOrder) {
        const sub = list
          .filter((item) => item.area === areaCode)
          .sort((a, b) => b.misses - a.misses || b.lastTs - a.lastTs);
        if (sub.length === 0) continue;
        lines.push(`#### ${AREAS_META.rubros[areaCode].name} (${sub.length})`);
        for (const item of sub) {
          lines.push(formatItemLine(item));
        }
        lines.push('');
      }
    };

    lines.push(`## 5. Detalle de Puntos Débiles por Área (para identificar subtemas)`);
    lines.push('');
    appendGroupedSection(
      '5.1 Errores activos',
      'Preguntas cuyo último intento fue incorrecto (priorizando errores recurrentes).',
      errorsList,
    );
    appendGroupedSection(
      '5.2 Preguntas acertadas con duda',
      'Preguntas respondidas correctamente pero marcadas como dudosas (requieren afianzar criterio clínico).',
      doubtfulList,
    );
    if (recoveryList.length > 0) {
      appendGroupedSection(
        '5.3 Preguntas en refuerzo tras error previo',
        'Errores previos ya acertados una vez que aún requieren una confirmación en un día distinto.',
        recoveryList,
      );
    }
    if (blanksList.length > 0) {
      appendGroupedSection(
        '5.4 Preguntas dejadas en blanco en simulacros',
        'Preguntas omitidas en simulacros finalizados y aún no resueltas en repasos.',
        blanksList,
      );
    }
  } else if (options.includePersonalNotes && notesCount > 0) {
    // Include standalone personal notes section when question details are disabled
    lines.push(`## 5. Notas Personales Registradas (${notesCount})`);
    lines.push('');
    for (const ctx of ctxMap.values()) {
      if (!ctx.note) continue;
      lines.push(
        `- **[${ctx.area}] ${ctx.examLabel} P${ctx.qNum}:** ${cleanInlineText(ctx.note, 220)}`,
      );
    }
    lines.push('');
  }

  const markdown = lines.join('\n').trim() + '\n';
  const byteSize = new TextEncoder().encode(markdown).length;
  const estimatedKb = Math.max(1, Math.round(byteSize / 1024));

  return {
    markdown,
    filename: `desempeno-enam-${dateStr}.md`,
    summary: {
      totalReviewed,
      masteredCount,
      reinforcingCount,
      doubtfulCorrectCount,
      errorsCount,
      blanksCount,
      doneExamsCount: finishedExams.length,
      thematicSessionsCount: realThematicHistory.length,
      notesCount,
      estimatedKb,
    },
  };
}

export function downloadMarkdownReport(markdown: string, filename: string): void {
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
