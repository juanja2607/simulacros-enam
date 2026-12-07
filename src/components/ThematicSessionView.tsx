import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flag,
  Pause,
  Play,
  RotateCcw,
  StickyNote,
  XCircle,
} from 'lucide-react';
import { AREAS_META } from '../data/exams';
import { clock, dec, dur } from '../lib/grading';
import {
  AreaCode,
  OptionLetter,
  ThematicQuestionItem,
  ThematicSession,
} from '../types';
import { ClinicalJustificationCard } from './ClinicalJustificationCard';
import {
  HighlightableStem,
  HighlighterSwitch,
  HighlightRange,
  loadSessionHighlights,
  pruneOtherSessionHighlights,
  saveSessionHighlights,
  StemHighlightsMap,
} from './HighlightableStem';
import { QuestionImage } from './QuestionImage';

interface ThematicSessionViewProps {
  session: ThematicSession;
  onUpdateSession: (next: ThematicSession) => void;
  onFinishSession: (finalSession: ThematicSession) => void;
  onRetryMissed: (missedItems: ThematicQuestionItem[], baseSession: ThematicSession) => void;
  onExitToSetup: () => void;
  onExitHome: () => void;
}

const LETTERS: OptionLetter[] = ['A', 'B', 'C', 'D'];

export const ThematicSessionView: React.FC<ThematicSessionViewProps> = ({
  session,
  onUpdateSession,
  onFinishSession,
  onRetryMissed,
  onExitToSetup,
  onExitHome,
}) => {
  const [nowMs, setNowMs] = useState(Date.now());
  const [showNoteBox, setShowNoteBox] = useState(false);
  const [finishArm, setFinishArm] = useState(false);
  const [summaryFilter, setSummaryFilter] = useState<'all' | 'missed' | 'flagged'>('all');
  const [highlighterOn, setHighlighterOn] = useState(false);
  const [highlightsMap, setHighlightsMap] = useState<StemHighlightsMap>(() =>
    loadSessionHighlights(`enam_hl_th_${session.id}`),
  );

  useEffect(() => {
    const key = `enam_hl_th_${session.id}`;
    pruneOtherSessionHighlights('enam_hl_th_', key);
    setHighlightsMap(loadSessionHighlights(key));
  }, [session.id]);

  const isDone = session.finishedAt > 0;
  const total = session.items.length;
  const item = session.items[session.cur] || session.items[0];
  const answeredCount = Object.keys(session.answers).length;
  const limitMs = session.config.timed ? total * 60 * 1000 : 0;

  useEffect(() => {
    if (isDone || !session.since) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isDone, session.since]);

  const elapsedMs = session.usedMs + (session.since ? Math.max(0, nowMs - session.since) : 0);
  const remainingMs = limitMs > 0 ? limitMs - elapsedMs : 0;

  const isRevealed = isDone || (session.config.feedbackMode === 'instant' && !!session.revealed[item.uid]);
  const chosen = session.answers[item.uid];
  const isFlagged = !!session.flagged[item.uid];
  const struck = session.struck[item.uid] || '';
  const noteVal = session.notes[item.uid] || '';
  const curHighlights = highlightsMap[item.uid] || [];

  const updateCurHighlights = (nextRanges: HighlightRange[]) => {
    setHighlightsMap((prev) => {
      const next = { ...prev };
      if (nextRanges.length > 0) next[item.uid] = nextRanges;
      else delete next[item.uid];
      saveSessionHighlights(`enam_hl_th_${session.id}`, next);
      return next;
    });
  };

  const isOptionsLocked = isRevealed;

  const selectOption = (letter: OptionLetter) => {
    if (isOptionsLocked) return;

    const nextAnswers = { ...session.answers };
    if (session.config.feedbackMode === 'exam' && nextAnswers[item.uid] === letter) {
      delete nextAnswers[item.uid];
    } else {
      nextAnswers[item.uid] = letter;
    }

    const nextRevealed =
      session.config.feedbackMode === 'instant'
        ? { ...session.revealed, [item.uid]: true }
        : session.revealed;

    onUpdateSession({
      ...session,
      answers: nextAnswers,
      revealed: nextRevealed,
    });
  };

  const toggleStrike = (letter: OptionLetter) => {
    if (isOptionsLocked) return;
    const curStr = session.struck[item.uid] || '';
    const nextStr = curStr.includes(letter) ? curStr.replace(letter, '') : curStr + letter;
    const nextMap = { ...session.struck };
    if (nextStr) nextMap[item.uid] = nextStr;
    else delete nextMap[item.uid];
    onUpdateSession({ ...session, struck: nextMap });
  };

  const toggleFlag = () => {
    const nextMap = { ...session.flagged };
    if (nextMap[item.uid]) delete nextMap[item.uid];
    else nextMap[item.uid] = true;
    onUpdateSession({ ...session, flagged: nextMap });
  };

  const updateNote = (text: string) => {
    const nextNotes = { ...session.notes };
    if (text.trim()) nextNotes[item.uid] = text;
    else delete nextNotes[item.uid];
    onUpdateSession({ ...session, notes: nextNotes });
  };

  const goTo = (index: number) => {
    const clamped = Math.max(0, Math.min(total - 1, index));
    onUpdateSession({ ...session, cur: clamped });
  };

  const toggleTimer = () => {
    if (isDone) return;
    if (session.since) {
      onUpdateSession({
        ...session,
        usedMs: elapsedMs,
        since: 0,
      });
    } else {
      const t = Date.now();
      setNowMs(t);
      onUpdateSession({
        ...session,
        since: t,
      });
    }
  };

  const handleFinishClick = () => {
    if (!finishArm && answeredCount < total) {
      setFinishArm(true);
      window.setTimeout(() => setFinishArm(false), 4000);
      return;
    }
    setFinishArm(false);
    const finalSession: ThematicSession = {
      ...session,
      usedMs: elapsedMs,
      since: 0,
      finishedAt: Date.now(),
    };
    onFinishSession(finalSession);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const k = ev.key.toLowerCase();
      const map: Record<string, OptionLetter> = {
        a: 'A', b: 'B', c: 'C', d: 'D', '1': 'A', '2': 'B', '3': 'C', '4': 'D',
      };
      if (map[k]) {
        if (!isOptionsLocked) {
          ev.preventDefault();
          selectOption(map[k]);
        }
      } else if (ev.key === 'ArrowRight') {
        ev.preventDefault();
        goTo(session.cur + 1);
      } else if (ev.key === 'ArrowLeft') {
        ev.preventDefault();
        goTo(session.cur - 1);
      } else if (k === 'm') {
        ev.preventDefault();
        toggleFlag();
      } else if (k === 'h') {
        ev.preventDefault();
        setHighlighterOn((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Summary breakdown
  const summary = useMemo(() => {
    let ok = 0;
    const missedItems: ThematicQuestionItem[] = [];
    const flaggedItems: ThematicQuestionItem[] = [];
    const byArea: Partial<Record<AreaCode, { ok: number; total: number }>> = {};

    for (const it of session.items) {
      const ans = session.answers[it.uid];
      const isCorrect = ans === it.correctKey;
      if (!byArea[it.area]) byArea[it.area] = { ok: 0, total: 0 };
      byArea[it.area]!.total++;
      if (isCorrect) {
        ok++;
        byArea[it.area]!.ok++;
      } else {
        missedItems.push(it);
      }
      if (session.flagged[it.uid]) flaggedItems.push(it);
    }

    const pct = total > 0 ? (ok / total) * 100 : 0;
    const nota = total > 0 ? (ok / total) * 20 : 0;
    return { ok, pct, nota, missedItems, flaggedItems, byArea };
  }, [session, total]);

  const areaMeta = AREAS_META.rubros[item.area];

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0D1117]">
      {/* Compact Session Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0D1117]/95">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExitToSetup}
              className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-[#1B3B5F] hover:underline dark:text-[#8AB4E8]"
            >
              <ArrowLeft className="h-4 w-4" />
              Temático
            </button>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              /
            </span>
            <p className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">
              {session.config.isDemo
                ? 'Muestra demostrativa'
                : session.config.feedbackMode === 'instant'
                  ? 'Estudio guiado'
                  : 'Evaluación temática'}
            </p>
          </div>

          <div className="flex items-center gap-4">
            {/* Timer */}
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-slate-400" />
              <span
                className={`font-mono text-sm font-semibold tabular-nums ${
                  session.config.timed && remainingMs < 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-800 dark:text-slate-200'
                }`}
              >
                {session.config.timed
                  ? remainingMs >= 0
                    ? clock(remainingMs)
                    : `+${clock(-remainingMs)}`
                  : clock(elapsedMs)}
              </span>
              {!isDone && (
                <button
                  type="button"
                  onClick={toggleTimer}
                  title={session.since ? 'Pausar reloj' : 'Reanudar reloj'}
                  className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  {session.since ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
              )}
            </div>

            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {answeredCount}/{total}
            </span>

            {!isDone ? (
              <button
                type="button"
                onClick={handleFinishClick}
                className={`min-h-[34px] cursor-pointer whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  finishArm
                    ? 'bg-red-700 text-white hover:bg-red-800'
                    : 'bg-[#1B3B5F] text-white hover:bg-[#142D4A] dark:bg-[#8AB4E8] dark:text-[#0D1117]'
                }`}
              >
                {finishArm ? 'Confirmar cierre' : 'Finalizar repaso'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onExitToSetup}
                className="min-h-[34px] cursor-pointer whitespace-nowrap rounded-lg bg-[#1B3B5F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#142D4A] dark:bg-[#8AB4E8] dark:text-[#0D1117]"
              >
                Nuevo repaso
              </button>
            )}
          </div>
        </div>

        {/* Thin Progress Bar */}
        <div className="h-0.5 w-full bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full bg-[#1B3B5F] transition-all dark:bg-[#8AB4E8]"
            style={{ width: `${total ? (answeredCount / total) * 100 : 0}%` }}
          />
        </div>
      </header>

      <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:py-8">
        {/* Post-Session Summary Panel */}
        {isDone && (
          <section className="mb-8 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#141922]">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-start">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Resumen del repaso temático · {dur(elapsedMs)}
                </p>
                <div className="mt-2 flex items-baseline gap-3">
                  <span className="font-editorial text-4xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                    {summary.ok}/{total}
                  </span>
                  <span className="font-mono text-base font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                    {dec(summary.pct, 1)}% · Nota {dec(summary.nota, 2)}/20
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {summary.missedItems.length === 0
                    ? 'Acertaste todas las preguntas de esta sesión.'
                    : `Tienes ${summary.missedItems.length} ${summary.missedItems.length === 1 ? 'pregunta para reforzar' : 'preguntas para reforzar'}. Puedes revisarlas abajo o reintentarlas ahora.`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {summary.missedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onRetryMissed(summary.missedItems, session)}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg bg-[#1B3B5F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#142D4A] dark:bg-[#8AB4E8] dark:text-[#0D1117]"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reintentar falladas ({summary.missedItems.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={onExitToSetup}
                  className="inline-flex min-h-[40px] cursor-pointer items-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:border-[#1B3B5F] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Cambiar especialidades
                </button>
                <button
                  type="button"
                  onClick={onExitHome}
                  className="inline-flex min-h-[40px] cursor-pointer items-center whitespace-nowrap px-3 py-2 text-sm font-medium text-slate-500 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
                >
                  Inicio
                </button>
              </div>
            </div>

            {/* Area Breakdown Bars */}
            <div className="mt-6 grid grid-cols-1 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-3 dark:border-slate-800">
              {(Object.entries(summary.byArea) as [AreaCode, { ok: number; total: number }][]).map(
                ([code, st]) => {
                  const pct = st.total ? Math.round((st.ok / st.total) * 100) : 0;
                  return (
                    <div
                      key={code}
                      className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/40"
                    >
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-slate-800 dark:text-slate-200">
                          {AREAS_META.rubros[code]?.name || code}
                        </span>
                        <span className="shrink-0 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {st.ok}/{st.total} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            pct >= 70
                              ? 'bg-emerald-600 dark:bg-emerald-400'
                              : pct >= 55
                                ? 'bg-amber-500'
                                : 'bg-red-600 dark:bg-red-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                },
              )}
            </div>
          </section>
        )}

        {/* Main Active Question + Navigator Grid */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Question Column */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7 lg:col-span-8 dark:border-slate-800 dark:bg-[#141922]">
            {/* Unboxed Metadata Line */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  Pregunta {session.cur + 1} de {total}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#1B3B5F] dark:text-[#8AB4E8]">
                  {areaMeta ? areaMeta.name : item.area}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {item.examName} (#{item.qNum})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <HighlighterSwitch
                  enabled={highlighterOn}
                  onToggle={() => setHighlighterOn((v) => !v)}
                  hasHighlights={curHighlights.length > 0}
                  onClear={() => updateCurHighlights([])}
                />

                <button
                  type="button"
                  onClick={toggleFlag}
                  aria-pressed={isFlagged}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                    isFlagged
                      ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {isFlagged ? 'Marcada dudosa' : 'Marcar dudosa'}
                </button>
              </div>
            </div>

            {/* Stem */}
            <HighlightableStem
              text={item.stem}
              ranges={curHighlights}
              enabled={highlighterOn}
              onChange={updateCurHighlights}
              className="mt-5 whitespace-pre-wrap text-base leading-relaxed text-slate-900 dark:text-slate-100"
            />
            {item.img && (
              <QuestionImage
                src={item.img}
                alt={`Imagen de la pregunta ${item.qNum}`}
              />
            )}

            {/* Options */}
            <div className="mt-6 space-y-2.5">
              {LETTERS.map((L) => {
                const isSelected = chosen === L;
                const isCorrectKey = item.correctKey === L;
                const isStruck = struck.includes(L);

                let optStyle =
                  'border-slate-200 bg-white hover:border-[#1B3B5F] hover:bg-slate-50 dark:border-slate-700 dark:bg-[#141922] dark:hover:border-[#8AB4E8] dark:hover:bg-slate-800/60';
                let circleStyle =
                  'border-[#1B3B5F]/60 text-[#1B3B5F] dark:border-[#8AB4E8]/60 dark:text-[#8AB4E8]';

                if (isRevealed) {
                  if (isCorrectKey) {
                    optStyle =
                      'border-emerald-600 bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/35';
                    circleStyle =
                      'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-[#0D1117]';
                  } else if (isSelected) {
                    optStyle =
                      'border-red-600 bg-red-50/70 dark:border-red-500 dark:bg-red-950/35';
                    circleStyle =
                      'border-red-600 bg-red-600 text-white dark:border-red-500 dark:bg-red-500 dark:text-[#0D1117]';
                  } else {
                    optStyle = 'border-slate-200 bg-white opacity-75 dark:border-slate-800 dark:bg-[#141922]';
                  }
                } else if (isSelected) {
                  optStyle =
                    'border-[#1B3B5F] bg-[#1B3B5F]/[0.06] dark:border-[#8AB4E8] dark:bg-[#8AB4E8]/15';
                  circleStyle =
                    'border-[#1B3B5F] bg-[#1B3B5F] text-white dark:border-[#8AB4E8] dark:bg-[#8AB4E8] dark:text-[#0D1117]';
                }

                return (
                  <div key={L} className="grid grid-cols-[minmax(0,1fr)_36px] gap-2">
                    <button
                      type="button"
                      disabled={isOptionsLocked}
                      onClick={() => selectOption(L)}
                      onContextMenu={(ev) => {
                        ev.preventDefault();
                        if (!isOptionsLocked) toggleStrike(L);
                      }}
                      aria-pressed={isSelected}
                      className={`flex min-h-[48px] w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                        isOptionsLocked ? 'cursor-default' : 'cursor-pointer'
                      } ${optStyle}`}
                    >
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-semibold ${circleStyle}`}
                      >
                        {L}
                      </span>
                      <span
                        className={`text-sm leading-relaxed text-slate-800 dark:text-slate-100 ${
                          isStruck ? 'line-through opacity-45' : ''
                        }`}
                      >
                        {item.options[L]}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={isOptionsLocked}
                      onClick={() => toggleStrike(L)}
                      aria-pressed={isStruck}
                      title={
                        isOptionsLocked
                          ? `Alternativa ${L}`
                          : `Tachar / descartar alternativa ${L}`
                      }
                      className={`flex items-center justify-center rounded-lg border font-mono text-sm transition-colors ${
                        isOptionsLocked
                          ? 'cursor-default opacity-60'
                          : 'cursor-pointer'
                      } ${
                        isStruck
                          ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-400'
                          : isOptionsLocked
                            ? 'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500'
                            : 'border-slate-200 bg-slate-50 text-slate-400 hover:border-slate-300 hover:text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500'
                      }`}
                    >
                      ⊘
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Revealed Feedback + Clinical Explanation */}
            {isRevealed && (
              <div className="mt-6 space-y-3">
                <div
                  className={`flex items-center gap-2 text-sm font-semibold ${
                    chosen === item.correctKey
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {chosen === item.correctKey ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>Correcta · Clave oficial: {item.correctKey}</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4 shrink-0" />
                      <span>
                        {chosen ? `Marcaste ${chosen}. ` : 'Sin responder. '}
                        Clave oficial: {item.correctKey}
                      </span>
                    </>
                  )}
                  {item.disputed !== null && item.disputed !== undefined && (
                    <span className="font-normal text-amber-700 dark:text-amber-400">
                      † Discutible{item.disputed ? ` (también defendible ${item.disputed})` : ''}
                    </span>
                  )}
                </div>

                {item.explanation && (
                  <ClinicalJustificationCard
                    explanation={item.explanation}
                    bibliography={item.bibliography}
                    isCorrect={chosen === item.correctKey}
                  />
                )}
              </div>
            )}

            {/* Personal note toggle + Navigation bar */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowNoteBox((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#1B3B5F] dark:text-slate-400 dark:hover:text-[#8AB4E8]"
              >
                <StickyNote className="h-3.5 w-3.5" />
                {noteVal ? 'Editar nota personal' : 'Agregar nota de estudio'}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={session.cur === 0}
                  onClick={() => goTo(session.cur - 1)}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:border-[#1B3B5F] disabled:cursor-default disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={session.cur === total - 1}
                  onClick={() => goTo(session.cur + 1)}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-lg bg-[#1B3B5F] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#142D4A] disabled:cursor-default disabled:opacity-40 dark:bg-[#8AB4E8] dark:text-[#0D1117]"
                >
                  Siguiente
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {showNoteBox && (
              <div className="mt-4">
                <label
                  htmlFor="them-note"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Apunte personal para esta pregunta
                </label>
                <textarea
                  id="them-note"
                  rows={3}
                  value={noteVal}
                  onChange={(ev) => updateNote(ev.target.value)}
                  placeholder="Anota perlas clínicas, criterios diagnósticos o errores de lectura…"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 focus:border-[#1B3B5F] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            <p className="mt-4 hidden text-xs text-slate-400 sm:block dark:text-slate-500">
              {isOptionsLocked
                ? 'Atajos: ← → navegan · M marca dudosa · H resaltador'
                : 'Atajos: A–D / 1–4 responden · ← → navegan · M marca dudosa · H resaltador · Clic derecho tacha alternativa'}
            </p>
          </section>

          {/* Right Navigator Sidebar */}
          <aside className="rounded-xl border border-slate-200 bg-white p-5 lg:sticky lg:top-20 lg:col-span-4 dark:border-slate-800 dark:bg-[#141922]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                Navegador de preguntas
              </h2>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {answeredCount}/{total}
              </span>
            </div>

            {isDone && (
              <div className="mt-3 flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/70">
                {(
                  [
                    { id: 'all', label: `Todas (${total})` },
                    { id: 'missed', label: `Falladas (${summary.missedItems.length})` },
                    { id: 'flagged', label: `Dudosas (${summary.flaggedItems.length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSummaryFilter(tab.id)}
                    className={`flex-1 cursor-pointer whitespace-nowrap rounded-md py-1 text-[11px] font-medium transition-colors ${
                      summaryFilter === tab.id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#141922] dark:text-slate-100'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-3 grid max-h-[360px] grid-cols-6 gap-1.5 overflow-y-auto p-0.5 sm:grid-cols-8 lg:grid-cols-6">
              {session.items.map((it, idx) => {
                const ans = session.answers[it.uid];
                const rev = isDone || (session.config.feedbackMode === 'instant' && !!session.revealed[it.uid]);
                const fl = !!session.flagged[it.uid];
                const isCur = idx === session.cur;

                if (isDone && summaryFilter === 'missed' && ans === it.correctKey) return null;
                if (isDone && summaryFilter === 'flagged' && !fl) return null;

                let cls =
                  'border-slate-200 bg-white text-slate-700 hover:border-[#1B3B5F] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300';
                if (rev) {
                  if (ans === it.correctKey) {
                    cls =
                      'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-[#0D1117]';
                  } else if (ans) {
                    cls =
                      'border-red-600 bg-red-600 text-white dark:border-red-500 dark:bg-red-500 dark:text-[#0D1117]';
                  } else {
                    cls =
                      'border-red-400 bg-white text-red-700 dark:border-red-700 dark:bg-slate-900 dark:text-red-400';
                  }
                } else if (ans) {
                  cls =
                    'border-[#1B3B5F] bg-[#1B3B5F] text-white dark:border-[#8AB4E8] dark:bg-[#8AB4E8] dark:text-[#0D1117]';
                }

                return (
                  <button
                    key={it.uid}
                    type="button"
                    onClick={() => goTo(idx)}
                    aria-current={isCur ? 'true' : undefined}
                    title={`Pregunta ${idx + 1} · ${AREAS_META.rubros[it.area]?.name || it.area}`}
                    className={`relative flex h-9 cursor-pointer items-center justify-center rounded-md border font-mono text-xs font-semibold tabular-nums transition-colors ${cls} ${
                      isCur ? 'ring-2 ring-[#2F64A3] ring-offset-1 dark:ring-[#8AB4E8] dark:ring-offset-[#141922]' : ''
                    }`}
                  >
                    {idx + 1}
                    {fl && (
                      <span
                        className="absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-amber-500"
                        aria-label="Dudosa"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <span>Azul: marcada</span>
              <span>Verde: acierto</span>
              <span>Rojo: error</span>
              <span>Ámbar: dudosa</span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
