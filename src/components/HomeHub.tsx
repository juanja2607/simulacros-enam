import React, { useMemo, useState } from 'react';
import { ArrowRight, BookOpenCheck, ClipboardCheck, Download, Play } from 'lucide-react';
import { ALL_AREA_CODES, AREAS_META, EXAMS, LIMIT, N } from '../data/exams';
import { clock, counts, day, dec, elapsed, gradeExam } from '../lib/grading';
import { buildUnifiedMasteryMap } from '../lib/mastery';
import { LoadedBanksMap } from '../lib/storage';
import { AppView, AreaCode, ExamStore, ThematicStatsStore } from '../types';
import { ExportPerformanceModal } from './ExportPerformanceModal';

interface HomeHubProps {
  examStore: ExamStore;
  thematicStore: ThematicStatsStore;
  banks: LoadedBanksMap;
  targetExam?: string;
  onNavigate: (view: AppView) => void;
  onSelectArea: (area: AreaCode) => void;
  onOpenExam: (id: string) => void;
  onResumeThematic: () => void;
  onOpenThematicHistory: (historyId: string) => void;
}

interface AreaPerf {
  code: AreaCode;
  name: string;
  mastered: number;
  reinforcing: number;
  errors: number;
  total: number;
  masteryPct: number | null;
}

interface RecentRevision {
  id: string;
  kind: 'simulacro' | 'tematico';
  ts: number;
  title: string;
  detail: string;
  scoreLabel: string;
  examId?: string;
  thematicHistoryId?: string;
  canReview?: boolean;
}

export const HomeHub: React.FC<HomeHubProps> = ({
  examStore,
  thematicStore,
  banks,
  targetExam,
  onNavigate,
  onSelectArea,
  onOpenExam,
  onResumeThematic,
  onOpenThematicHistory,
}) => {
  const [sortByWeakest, setSortByWeakest] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);

  const stats = useMemo(() => {
    const exams = examStore.ex;
    let doneExams = 0;
    let activeExamId: string | null = null;
    let pausedExamId: string | null = null;

    const recentList: RecentRevision[] = [];

    for (const e of EXAMS) {
      const r = exams[e.id];
      if (!r) continue;
      if (r.done) {
        doneExams++;
        const g = gradeExam(r, e.id);
        if (g) {
          recentList.push({
            id: `sim-${e.id}`,
            kind: 'simulacro',
            ts: r.done,
            title: `${e.fecha} · ${e.tipo}`,
            detail: `${g.ok}/${g.valid} aciertos`,
            scoreLabel: `Nota ${dec(g.nota, 2)}`,
            examId: e.id,
          });
        } else {
          recentList.push({
            id: `sim-${e.id}`,
            kind: 'simulacro',
            ts: r.done,
            title: `${e.fecha} · ${e.tipo}`,
            detail: `${counts(r).ans} respondidas`,
            scoreLabel: 'Sin clave',
            examId: e.id,
          });
        }
      } else if (r.since && !activeExamId) {
        activeExamId = e.id;
      } else if ((r.used > 0 || counts(r).ans > 0) && !pausedExamId) {
        pausedExamId = e.id;
      }
    }

    for (const h of thematicStore.history) {
      if (h.isDemo) continue;
      const areaNames = h.areas
        .slice(0, 2)
        .map((a) => AREAS_META.rubros[a]?.name || a)
        .join(', ');
      const extra = h.areas.length > 2 ? ` +${h.areas.length - 2}` : '';
      const pct = h.total > 0 ? Math.round((h.correct / h.total) * 100) : 0;
      const hasResolvableSnapshot =
        thematicStore.activeSession?.id === h.id ||
        (!!h.snapshot &&
          h.snapshot.itemUids.some((uid) => {
            const [exId, qStr] = uid.split(':');
            return !!banks[exId]?.[qStr];
          }));
      recentList.push({
        id: `th-${h.id}`,
        kind: 'tematico',
        ts: h.finishedAt,
        title: `${areaNames}${extra}`,
        detail: `${h.correct}/${h.total} aciertos`,
        scoreLabel: `${pct}%`,
        thematicHistoryId: h.id,
        canReview: hasResolvableSnapshot,
      });
    }

    recentList.sort((a, b) => b.ts - a.ts);

    // Unified spaced mastery map (2 consecutive correct answers on different days after an error)
    const masteryMap = buildUnifiedMasteryMap(examStore, thematicStore, banks);

    const areaMap: Record<
      AreaCode,
      { mastered: number; reinforcing: number; errors: number; scoreSum: number; total: number }
    > = {
      MED: { mastered: 0, reinforcing: 0, errors: 0, scoreSum: 0, total: 0 },
      PED: { mastered: 0, reinforcing: 0, errors: 0, scoreSum: 0, total: 0 },
      EME: { mastered: 0, reinforcing: 0, errors: 0, scoreSum: 0, total: 0 },
      GYO: { mastered: 0, reinforcing: 0, errors: 0, scoreSum: 0, total: 0 },
      CIR: { mastered: 0, reinforcing: 0, errors: 0, scoreSum: 0, total: 0 },
      SP: { mastered: 0, reinforcing: 0, errors: 0, scoreSum: 0, total: 0 },
      CB: { mastered: 0, reinforcing: 0, errors: 0, scoreSum: 0, total: 0 },
      ETI: { mastered: 0, reinforcing: 0, errors: 0, scoreSum: 0, total: 0 },
      INV: { mastered: 0, reinforcing: 0, errors: 0, scoreSum: 0, total: 0 },
      GES: { mastered: 0, reinforcing: 0, errors: 0, scoreSum: 0, total: 0 },
    };

    let totalAnswered = 0;
    let totalMastered = 0;
    let totalReinforcing = 0;
    let totalErrors = 0;

    for (const m of masteryMap.values()) {
      if (!(m.area in areaMap)) continue;
      const bucket = areaMap[m.area];
      bucket.total++;
      bucket.scoreSum += m.score;
      totalAnswered++;

      if (m.level === 'mastered') {
        bucket.mastered++;
        totalMastered++;
      } else if (m.level === 'reinforcing') {
        bucket.reinforcing++;
        totalReinforcing++;
      } else {
        bucket.errors++;
        totalErrors++;
      }
    }

    const byArea: AreaPerf[] = ALL_AREA_CODES.map((code) => {
      const a = areaMap[code];
      return {
        code,
        name: AREAS_META.rubros[code].name,
        mastered: a.mastered,
        reinforcing: a.reinforcing,
        errors: a.errors,
        total: a.total,
        masteryPct: a.total > 0 ? Math.round((a.scoreSum / a.total) * 100) : null,
      };
    });

    return {
      doneExams,
      totalAnswered,
      totalMastered,
      totalReinforcing,
      totalErrors,
      byArea,
      recent: recentList.slice(0, 3),
      resumeExamId: activeExamId || pausedExamId,
    };
  }, [examStore, thematicStore, banks]);

  const displayedAreas = useMemo(() => {
    if (!sortByWeakest) return stats.byArea;
    return [...stats.byArea].sort((a, b) => {
      if (a.masteryPct === null && b.masteryPct === null) return 0;
      if (a.masteryPct === null) return 1;
      if (b.masteryPct === null) return -1;
      return a.masteryPct - b.masteryPct;
    });
  }, [stats.byArea, sortByWeakest]);

  const resumeExam = stats.resumeExamId ? EXAMS.find((e) => e.id === stats.resumeExamId) : null;
  const resumeExamRec = stats.resumeExamId ? examStore.ex[stats.resumeExamId] : null;
  const activeThematic =
    thematicStore.activeSession && thematicStore.activeSession.finishedAt === 0
      ? thematicStore.activeSession
      : null;

  return (
    <div className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6 lg:py-10">
      {/* Compact Resume Strip (only when an exam or thematic review is in progress) */}
      {(resumeExam && resumeExamRec) || activeThematic ? (
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-[#1B3B5F]/25 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-[#8AB4E8]/30 dark:bg-[#141922]">
          {resumeExam && resumeExamRec ? (
            <>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {resumeExam.fecha} · {resumeExam.tipo}
                </p>
                <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {counts(resumeExamRec).ans}/{N} respondidas
                  {resumeExamRec.since
                    ? ` · ${clock(Math.max(0, LIMIT - elapsed(resumeExamRec)))} restantes`
                    : ' · en pausa'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenExam(resumeExam.id)}
                className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1B3B5F] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#142D4A] dark:bg-[#8AB4E8] dark:text-[#0D1117]"
              >
                <Play className="h-3.5 w-3.5" />
                Continuar simulacro
              </button>
            </>
          ) : activeThematic ? (
            <>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Repaso en curso
                </p>
                <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {Object.keys(activeThematic.answers).length}/{activeThematic.items.length} respondidas
                </p>
              </div>
              <button
                type="button"
                onClick={onResumeThematic}
                className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1B3B5F] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#142D4A] dark:bg-[#8AB4E8] dark:text-[#0D1117]"
              >
                <Play className="h-3.5 w-3.5" />
                Continuar repaso
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      {/* Direct Action Launchers */}
      <section aria-label="Modos de práctica" className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onNavigate('simulacros')}
          className="group flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-[#1B3B5F] dark:border-slate-800 dark:bg-[#141922] dark:hover:border-[#8AB4E8]"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1B3B5F]/10 text-[#1B3B5F] dark:bg-[#8AB4E8]/15 dark:text-[#8AB4E8]">
              <ClipboardCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-sans text-base font-semibold text-slate-900 dark:text-slate-50">
                Iniciar simulacro
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Exámenes completos · 180 preguntas · 3 h
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#1B3B5F] dark:group-hover:text-[#8AB4E8]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tematico')}
          className="group flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-[#1B3B5F] dark:border-slate-800 dark:bg-[#141922] dark:hover:border-[#8AB4E8]"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1B3B5F]/10 text-[#1B3B5F] dark:bg-[#8AB4E8]/15 dark:text-[#8AB4E8]">
              <BookOpenCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-sans text-base font-semibold text-slate-900 dark:text-slate-50">
                Repaso por temas
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Por especialidad, falladas o en refuerzo
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#1B3B5F] dark:group-hover:text-[#8AB4E8]" />
        </button>
      </section>

      {/* General Performance Stats (Mastery Curve) */}
      <section aria-label="Estadísticas generales" className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Resumen de desempeño
          </h1>
          <button
            type="button"
            onClick={() => setShowExportModal(true)}
            disabled={stats.totalAnswered === 0 && stats.doneExams === 0}
            title={
              stats.totalAnswered === 0 && stats.doneExams === 0
                ? 'Completa un simulacro o repaso para exportar tu desempeño'
                : 'Exportar informe ligero de desempeño para analizar con IA'
            }
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#1B3B5F] transition-colors hover:border-[#1B3B5F]/40 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-[#141922] dark:text-[#8AB4E8] dark:hover:border-[#8AB4E8]/50 dark:hover:bg-slate-800/60"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar para IA
          </button>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-[minmax(0,1fr)_180px] dark:border-slate-800 dark:bg-slate-800">
          <div className="flex flex-col justify-between gap-5 bg-white p-5 sm:flex-row sm:items-center dark:bg-[#141922]">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Tarjetas revisadas</p>
              <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {stats.totalAnswered}
              </p>
            </div>

            {(() => {
              const r = 36;
              const circ = 2 * Math.PI * r;
              const total = stats.totalAnswered;
              const masteredLen = total > 0 ? (stats.totalMastered / total) * circ : 0;
              const reinforcingLen = total > 0 ? (stats.totalReinforcing / total) * circ : 0;
              const errorsLen = total > 0 ? (stats.totalErrors / total) * circ : 0;
              const masteredPct = total > 0 ? Math.round((stats.totalMastered / total) * 100) : 0;
              const reinforcingPct =
                total > 0 ? Math.round((stats.totalReinforcing / total) * 100) : 0;
              const errorsPct = total > 0 ? Math.round((stats.totalErrors / total) * 100) : 0;

              return (
                <div className="flex items-center gap-5">
                  <div className="h-22 w-22 shrink-0">
                    <svg
                      viewBox="0 0 100 100"
                      className="h-full w-full -rotate-90"
                      role="img"
                      aria-label={`Distribución de tarjetas: Dominada ${masteredPct}% (${stats.totalMastered}), En refuerzo ${reinforcingPct}% (${stats.totalReinforcing}), Errores ${errorsPct}% (${stats.totalErrors})`}
                    >
                      <circle
                        cx="50"
                        cy="50"
                        r={r}
                        fill="none"
                        strokeWidth="14"
                        className="stroke-slate-100 dark:stroke-slate-800"
                      />
                      {total > 0 && stats.totalMastered > 0 && (
                        <circle
                          cx="50"
                          cy="50"
                          r={r}
                          fill="none"
                          strokeWidth="14"
                          strokeLinecap="butt"
                          strokeDasharray={`${masteredLen} ${circ}`}
                          strokeDashoffset={0}
                          className="stroke-emerald-600 dark:stroke-emerald-400"
                        />
                      )}
                      {total > 0 && stats.totalReinforcing > 0 && (
                        <circle
                          cx="50"
                          cy="50"
                          r={r}
                          fill="none"
                          strokeWidth="14"
                          strokeLinecap="butt"
                          strokeDasharray={`${reinforcingLen} ${circ}`}
                          strokeDashoffset={-masteredLen}
                          className="stroke-amber-500 dark:stroke-amber-400"
                        />
                      )}
                      {total > 0 && stats.totalErrors > 0 && (
                        <circle
                          cx="50"
                          cy="50"
                          r={r}
                          fill="none"
                          strokeWidth="14"
                          strokeLinecap="butt"
                          strokeDasharray={`${errorsLen} ${circ}`}
                          strokeDashoffset={-(masteredLen + reinforcingLen)}
                          className="stroke-red-600 dark:stroke-red-400"
                        />
                      )}
                    </svg>
                  </div>

                  <dl className="min-w-[170px] space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-4">
                      <dt className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                        Dominada
                      </dt>
                      <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {stats.totalMastered}{' '}
                        <span className="font-normal text-slate-400 dark:text-slate-500">
                          ({masteredPct}%)
                        </span>
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <dt className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <span className="h-2 w-2 rounded-full bg-amber-500 dark:bg-amber-400" />
                        En refuerzo
                      </dt>
                      <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {stats.totalReinforcing}{' '}
                        <span className="font-normal text-slate-400 dark:text-slate-500">
                          ({reinforcingPct}%)
                        </span>
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <dt className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <span className="h-2 w-2 rounded-full bg-red-600 dark:bg-red-400" />
                        Errores
                      </dt>
                      <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {stats.totalErrors}{' '}
                        <span className="font-normal text-slate-400 dark:text-slate-500">
                          ({errorsPct}%)
                        </span>
                      </dd>
                    </div>
                  </dl>
                </div>
              );
            })()}
          </div>

          <div className="flex flex-col justify-center bg-white p-5 dark:bg-[#141922]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Simulacros</p>
            <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
              {stats.doneExams}
            </p>
          </div>
        </div>
      </section>

      {/* Performance by ASPEFAM Area (Segmented Mastery Bar) */}
      <section aria-label="Desempeño por área" className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Desempeño por área
            </h2>
            <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                Dominadas
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-500 dark:bg-amber-400" />
                En refuerzo
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-red-600 dark:bg-red-400" />
                Errores
              </span>
            </div>
          </div>
          {stats.totalAnswered > 0 && (
            <button
              type="button"
              onClick={() => setSortByWeakest((v) => !v)}
              className="cursor-pointer text-xs font-medium text-[#1B3B5F] hover:underline dark:text-[#8AB4E8]"
            >
              {sortByWeakest ? 'Orden oficial' : 'Ordenar por menor dominio'}
            </button>
          )}
        </div>

        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#141922]">
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {displayedAreas.map((area) => {
              const masteredW = area.total > 0 ? (area.mastered / area.total) * 100 : 0;
              const reinforcingW = area.total > 0 ? (area.reinforcing / area.total) * 100 : 0;
              const errorsW = area.total > 0 ? (area.errors / area.total) * 100 : 0;

              return (
                <button
                  key={area.code}
                  type="button"
                  onClick={() => onSelectArea(area.code)}
                  title={`Configurar repaso de ${area.name}`}
                  className="group grid w-full cursor-pointer grid-cols-12 items-center gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-slate-50 sm:px-5 dark:hover:bg-slate-800/40"
                >
                  <div className="col-span-6 flex min-w-0 items-center gap-1.5 sm:col-span-4">
                    <span className="truncate font-medium text-slate-900 transition-colors group-hover:text-[#1B3B5F] group-hover:underline dark:text-slate-100 dark:group-hover:text-[#8AB4E8]">
                      {area.name}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-[#1B3B5F] dark:text-slate-600 dark:group-hover:text-[#8AB4E8]" />
                  </div>

                  {/* 3-segment mastery bar */}
                  <div className="col-span-3 hidden sm:col-span-5 sm:block">
                    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      {masteredW > 0 && (
                        <div
                          className="h-full bg-emerald-600 transition-all dark:bg-emerald-400"
                          style={{ width: `${masteredW}%` }}
                        />
                      )}
                      {reinforcingW > 0 && (
                        <div
                          className="h-full bg-amber-500 transition-all dark:bg-amber-400"
                          style={{ width: `${reinforcingW}%` }}
                        />
                      )}
                      {errorsW > 0 && (
                        <div
                          className="h-full bg-red-600 transition-all dark:bg-red-400"
                          style={{ width: `${errorsW}%` }}
                        />
                      )}
                    </div>
                  </div>

                  <div className="col-span-6 flex items-baseline justify-end gap-3 font-mono text-xs tabular-nums sm:col-span-3">
                    <span className="text-slate-500 dark:text-slate-400">
                      {area.total > 0 ? `${area.mastered}/${area.total}` : '0'}
                      {area.reinforcing > 0 && (
                        <span className="text-amber-600 dark:text-amber-400">
                          {' '}
                          +{area.reinforcing}
                        </span>
                      )}
                    </span>
                    <span
                      className={`w-10 text-right font-semibold ${
                        area.masteryPct === null
                          ? 'text-slate-400 dark:text-slate-600'
                          : area.masteryPct >= 70
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : area.masteryPct >= 55
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {area.masteryPct !== null ? `${area.masteryPct}%` : '—'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
          Un error o un acierto marcado como dudoso pasa a Dominada tras 2 aciertos consecutivos sin duda en días distintos (mientras tanto cuenta como En refuerzo).
        </p>
      </section>

      {/* Recent Revisions */}
      {stats.recent.length > 0 && (
        <section aria-label="Revisiones recientes" className="mt-8">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Revisiones recientes
          </h2>
          <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#141922]">
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {stats.recent.map((item) => {
                const isReviewable =
                  !!item.examId || (!!item.thematicHistoryId && !!item.canReview);

                const handleOpen = () => {
                  if (item.examId) onOpenExam(item.examId);
                  else if (item.thematicHistoryId && item.canReview) {
                    onOpenThematicHistory(item.thematicHistoryId);
                  }
                };

                const rowContent = (
                  <>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900 transition-colors group-hover:text-[#1B3B5F] dark:text-slate-100 dark:group-hover:text-[#8AB4E8]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {item.kind === 'simulacro' ? 'Simulacro' : 'Repaso'} · {day(item.ts)} ·{' '}
                        {item.detail}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                        {item.scoreLabel}
                      </span>
                      {isReviewable ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B3B5F] group-hover:underline dark:text-[#8AB4E8]">
                          Revisar
                          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">
                          Solo resumen
                        </span>
                      )}
                    </div>
                  </>
                );

                return isReviewable ? (
                  <button
                    key={item.id}
                    type="button"
                    onClick={handleOpen}
                    className="group flex w-full cursor-pointer items-center justify-between gap-4 px-4 py-3 text-left text-sm transition-colors hover:bg-slate-50 sm:px-5 dark:hover:bg-slate-800/40"
                  >
                    {rowContent}
                  </button>
                ) : (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-4 px-4 py-3 text-sm sm:px-5"
                  >
                    {rowContent}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {showExportModal && (
        <ExportPerformanceModal
          examStore={examStore}
          thematicStore={thematicStore}
          banks={banks}
          targetExam={targetExam}
          onClose={() => setShowExportModal(false)}
        />
      )}
    </div>
  );
};
