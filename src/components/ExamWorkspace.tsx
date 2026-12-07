import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Flag,
  FolderOpen,
  Pause,
  Play,
  RotateCcw,
  StickyNote,
} from 'lucide-react';
import { AREAS_META, EXAMS_BY_ID, LIMIT, N } from '../data/exams';
import {
  answersText,
  clock,
  counts,
  day,
  dec,
  discOf,
  dur,
  elapsed,
  gradeExam,
  hasAutoKey,
  plural,
  putChar,
} from '../lib/grading';
import {
  blankRec,
  LoadedBanksMap,
  saveUploadedBank,
  validateBankObject,
} from '../lib/storage';
import {
  AreaCode,
  ExamRecord,
  OptionLetter,
} from '../types';
import { ClinicalJustificationCard } from './ClinicalJustificationCard';
import {
  clearSessionHighlights,
  HighlightableStem,
  HighlighterSwitch,
  HighlightRange,
  loadSessionHighlights,
  saveSessionHighlights,
  StemHighlightsMap,
} from './HighlightableStem';
import { QuestionImage } from './QuestionImage';

interface ExamWorkspaceProps {
  examId: string;
  record: ExamRecord;
  banks: LoadedBanksMap;
  onUpdateRecord: (
    examId: string,
    updater: (prev: ExamRecord) => ExamRecord,
    opts?: { forceSync?: boolean },
  ) => void;
  onFlushExam?: (examId: string) => void;
  onPauseOthers: (examId: string) => void;
  onBankUploaded: () => Promise<void>;
  onBack: () => void;
}

const LETTERS: OptionLetter[] = ['A', 'B', 'C', 'D'];

export const ExamWorkspace: React.FC<ExamWorkspaceProps> = ({
  examId,
  record,
  banks,
  onUpdateRecord,
  onFlushExam,
  onPauseOthers,
  onBankUploaded,
  onBack,
}) => {
  const exam = EXAMS_BY_ID[examId];
  const bank = banks[examId];

  const [nowMs, setNowMs] = useState(Date.now());
  const [showExpBox, setShowExpBox] = useState(false);
  const [endArm, setEndArm] = useState(false);
  const [resetArm, setResetArm] = useState(false);
  const [copyMsg, setCopyMsg] = useState('');
  const [copyFallbackText, setCopyFallbackText] = useState('');
  const [revArea, setRevArea] = useState<string>('ALL');
  const [revAreaTab, setRevAreaTab] = useState<'ALL' | 'BAD' | 'BLANK' | 'OK'>('ALL');
  const [highlighterOn, setHighlighterOn] = useState(false);
  const [highlightsMap, setHighlightsMap] = useState<StemHighlightsMap>(() =>
    loadSessionHighlights(`enam_hl_ex_${examId}`),
  );

  const sheetPaneRef = useRef<HTMLElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const qCardRef = useRef<HTMLElement>(null);
  const bankInputRef = useRef<HTMLInputElement>(null);

  // Tick timer while running
  useEffect(() => {
    if (!record.since) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [record.since]);

  // Reset area review state when switching exams
  useEffect(() => {
    setRevArea('ALL');
    setRevAreaTab('ALL');
    setShowExpBox(false);
    setCopyMsg('');
    setCopyFallbackText('');
    setHighlightsMap(loadSessionHighlights(`enam_hl_ex_${examId}`));
  }, [examId]);

  const c = useMemo(() => counts(record), [record]);
  const g = useMemo(() => gradeExam(record, examId), [record, examId]);
  const isReviewLocked = !!record.done || !!g;
  const el = record.used + (record.since ? Math.max(0, nowMs - record.since) : 0);
  const rem = LIMIT - el;
  const paceDiff = el >= 60000 && !record.done ? c.ans - Math.min(N, Math.floor(el / 60000)) : null;

  const curIdx = record.cur;
  const curAns = record.a[curIdx];
  const curFlag = record.f[curIdx] === '1';
  const curKey = g ? g.key[curIdx] : '';
  const curDisc = discOf(g, curIdx);
  const bankItem = bank?.[String(curIdx + 1)];
  const personalNote = record.exp?.[curIdx] || '';
  const curStemKey = String(curIdx);
  const curStemHighlights = highlightsMap[curStemKey] || [];

  const updateCurStemHighlights = useCallback(
    (nextRanges: HighlightRange[]) => {
      setHighlightsMap((prev) => {
        const next = { ...prev };
        if (nextRanges.length > 0) next[curStemKey] = nextRanges;
        else delete next[curStemKey];
        saveSessionHighlights(`enam_hl_ex_${examId}`, next);
        return next;
      });
    },
    [curStemKey, examId],
  );

  const answer = useCallback(
    (L: OptionLetter | '-', src: 'click' | 'key') => {
      if (isReviewLocked) return;
      onUpdateRecord(examId, (r) => {
        if (r.done) return r;
        const i = r.cur;
        const prev = r.a[i];
        let next: string = L;
        if (src === 'click' && prev === L) next = '-';

        const chg = Array.isArray(r.chg) ? [...r.chg] : [];
        if (prev !== '-' && next !== '-' && prev !== next) {
          chg.push({ i, from: prev, to: next });
        }

        return {
          ...r,
          a: putChar(r.a, i, next),
          cur: i,
          chg: chg.slice(-600),
        };
      });
    },
    [examId, isReviewLocked, onUpdateRecord],
  );

  const toggleStrike = useCallback(
    (L: OptionLetter) => {
      if (isReviewLocked) return;
      onUpdateRecord(examId, (r) => {
        if (r.done) return r;
        const i = r.cur;
        const str = { ...(r.str || {}) };
        const cur = str[i] || '';
        const next = cur.includes(L) ? cur.replace(L, '') : cur + L;
        if (next) str[i] = next;
        else delete str[i];
        return { ...r, str };
      });
    },
    [examId, isReviewLocked, onUpdateRecord],
  );

  const jump = useCallback(
    (idx: number, scrollToCard = false) => {
      const clamped = Math.max(0, Math.min(N - 1, idx));
      onUpdateRecord(examId, (r) => ({ ...r, cur: clamped }));
      if (scrollToCard && qCardRef.current) {
        qCardRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    },
    [examId, onUpdateRecord],
  );

  const toggleFlag = useCallback(() => {
    onUpdateRecord(examId, (r) => ({
      ...r,
      f: putChar(r.f, r.cur, r.f[r.cur] === '1' ? '0' : '1'),
    }));
  }, [examId, onUpdateRecord]);

  const nextBlank = () => {
    for (let s = 1; s <= N; s++) {
      const i = (record.cur + s) % N;
      if (record.a[i] === '-') {
        jump(i, false);
        return;
      }
    }
  };

  const toggleTimer = () => {
    if (isReviewLocked) return;
    if (record.since) {
      onUpdateRecord(examId, (r) => ({ ...r, used: elapsed(r), since: 0 }));
    } else {
      onPauseOthers(examId);
      const t = Date.now();
      setNowMs(t);
      onUpdateRecord(examId, (r) => ({ ...r, since: t, done: 0 }));
    }
  };

  const handleFinish = () => {
    if (!endArm) {
      setEndArm(true);
      window.setTimeout(() => setEndArm(false), 4000);
      return;
    }
    setEndArm(false);
    onUpdateRecord(
      examId,
      (r) => ({
        ...r,
        used: elapsed(r),
        since: 0,
        done: Date.now(),
      }),
      { forceSync: true },
    );
    window.setTimeout(() => {
      resultsRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 60);
  };

  const handleReset = () => {
    if (!resetArm) {
      setResetArm(true);
      window.setTimeout(() => setResetArm(false), 5000);
      return;
    }
    setResetArm(false);
    setRevArea('ALL');
    setCopyMsg('');
    setCopyFallbackText('');
    setHighlightsMap({});
    clearSessionHighlights(`enam_hl_ex_${examId}`);
    onUpdateRecord(examId, (r) => ({ ...blankRec(), key: r.key }), { forceSync: true });
  };

  const handleCopy = (onlyBad: boolean) => {
    const text = answersText(examId, record, onlyBad);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => {
          setCopyFallbackText('');
          setCopyMsg(onlyBad ? 'Falladas copiadas al portapapeles.' : 'Respuestas copiadas al portapapeles.');
        },
        () => {
          setCopyFallbackText(text);
          setCopyMsg('Selecciona y copia el texto de abajo.');
        },
      );
    } else {
      setCopyFallbackText(text);
      setCopyMsg('Selecciona y copia el texto de abajo.');
    }
  };

  const handlePickBankFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const obj = JSON.parse(await f.text());
      const valid = validateBankObject(obj);
      if (valid) {
        await saveUploadedBank(examId, valid);
        await onBankUploaded();
      }
    } catch {
      // ignore invalid file
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === 'TEXTAREA' ||
          t.tagName === 'INPUT' ||
          t.tagName === 'SELECT' ||
          t.isContentEditable)
      ) {
        return;
      }
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const low = (ev.key || '').toLowerCase();

      const keyMap: Record<string, OptionLetter> = {
        a: 'A', b: 'B', c: 'C', d: 'D', '1': 'A', '2': 'B', '3': 'C', '4': 'D',
      };

      if (keyMap[low]) {
        if (!isReviewLocked) {
          ev.preventDefault();
          answer(keyMap[low], 'key');
        }
      } else if (low === 'h') {
        ev.preventDefault();
        setHighlighterOn((v) => !v);
      } else if (ev.key === 'ArrowRight') {
        ev.preventDefault();
        jump(record.cur + 1);
      } else if (ev.key === 'ArrowLeft') {
        ev.preventDefault();
        jump(record.cur - 1);
      } else if (ev.key === 'Backspace' || ev.key === 'Delete') {
        if (!isReviewLocked) {
          ev.preventDefault();
          answer('-', 'key');
        }
      } else if (low === 'm') {
        ev.preventDefault();
        toggleFlag();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answer, isReviewLocked, jump, record.cur, toggleFlag]);

  // Area breakdown calculations (when graded & bank loaded)
  const areaAnalysis = useMemo(() => {
    if (!g || !bank) return null;
    const byR: Record<AreaCode, { ok: number; tot: number; bad: number; qs: number[] }> = {
      MED: { ok: 0, tot: 0, bad: 0, qs: [] },
      PED: { ok: 0, tot: 0, bad: 0, qs: [] },
      EME: { ok: 0, tot: 0, bad: 0, qs: [] },
      GYO: { ok: 0, tot: 0, bad: 0, qs: [] },
      CIR: { ok: 0, tot: 0, bad: 0, qs: [] },
      SP: { ok: 0, tot: 0, bad: 0, qs: [] },
      CB: { ok: 0, tot: 0, bad: 0, qs: [] },
      ETI: { ok: 0, tot: 0, bad: 0, qs: [] },
      INV: { ok: 0, tot: 0, bad: 0, qs: [] },
      GES: { ok: 0, tot: 0, bad: 0, qs: [] },
    };
    const byM: Record<'A' | 'B' | 'C', { ok: number; tot: number; qs: number[] }> = {
      A: { ok: 0, tot: 0, qs: [] },
      B: { ok: 0, tot: 0, qs: [] },
      C: { ok: 0, tot: 0, qs: [] },
    };

    for (let i = 0; i < N; i++) {
      const it = bank[String(i + 1)];
      if (!it || !byR[it.a]) continue;
      byR[it.a].qs.push(i);
      const mid = AREAS_META.rubros[it.a].macro;
      byM[mid].qs.push(i);
      const k = g.key[i];
      if (k === 'X') continue;
      const ok = record.a[i] === k;
      byR[it.a].tot++;
      if (ok) byR[it.a].ok++;
      else if (record.a[i] !== '-') byR[it.a].bad++;
      byM[mid].tot++;
      if (ok) byM[mid].ok++;
    }
    return { byR, byM };
  }, [g, bank, record.a]);

  const inAreaFocus = !!(g && areaAnalysis && revArea !== 'ALL');

  const areaFocusData = useMemo(() => {
    if (!inAreaFocus || !areaAnalysis || !g) return null;
    const isMacro = revArea.startsWith('M:');
    const key = isMacro ? revArea.slice(2) : revArea;
    const stObj = isMacro
      ? areaAnalysis.byM[key as 'A' | 'B' | 'C']
      : areaAnalysis.byR[key as AreaCode];
    const title = isMacro
      ? AREAS_META.macros.find((m) => m.id === key)?.name || revArea
      : AREAS_META.rubros[key as AreaCode]?.name || revArea;
    const allQs = stObj?.qs || [];
    const qOk: number[] = [];
    const qBad: number[] = [];
    const qBlank: number[] = [];
    for (const qi of allQs) {
      const k = g.key[qi];
      const a = record.a[qi];
      if (k === 'X') continue;
      if (a === k) qOk.push(qi);
      else if (a === '-') qBlank.push(qi);
      else qBad.push(qi);
    }
    const pool =
      revAreaTab === 'BAD'
        ? qBad
        : revAreaTab === 'OK'
          ? qOk
          : revAreaTab === 'BLANK'
            ? qBlank
            : allQs;
    const pct = stObj && stObj.tot ? (stObj.ok / stObj.tot) * 100 : 0;
    return { title, stObj, allQs, qOk, qBad, qBlank, pool, pct };
  }, [areaAnalysis, g, inAreaFocus, record.a, revArea, revAreaTab]);

  const openAreaFocus = (areaKey: string, tab: 'ALL' | 'BAD' | 'BLANK' | 'OK' = 'ALL') => {
    setRevArea(areaKey);
    setRevAreaTab(tab);
    if (areaAnalysis && g && areaKey !== 'ALL') {
      const isMacro = areaKey.startsWith('M:');
      const key = isMacro ? areaKey.slice(2) : areaKey;
      const allQs = isMacro
        ? areaAnalysis.byM[key as 'A' | 'B' | 'C']?.qs || []
        : areaAnalysis.byR[key as AreaCode]?.qs || [];
      const filtered =
        tab === 'BAD'
          ? allQs.filter((qi) => g.key[qi] !== 'X' && record.a[qi] !== '-' && record.a[qi] !== g.key[qi])
          : allQs;
      if (filtered.length > 0 && !filtered.includes(record.cur)) {
        jump(filtered[0], false);
      }
    }
    if (sheetPaneRef.current) sheetPaneRef.current.scrollTop = 0;
  };

  const lvlColor = (p: number) =>
    p >= 70
      ? 'text-emerald-700 dark:text-emerald-400'
      : p >= 55
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-red-700 dark:text-red-400';
  const lvlBar = (p: number) =>
    p >= 70
      ? 'bg-emerald-600 dark:bg-emerald-400'
      : p >= 55
        ? 'bg-amber-500'
        : 'bg-red-600 dark:bg-red-400';

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] dark:bg-[#0D1117]">
      {/* Exam Topbar */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0D1117]">
        <div className="mx-auto flex max-w-[1220px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-5">
          <button
            type="button"
            onClick={() => {
              onFlushExam?.(examId);
              onBack();
            }}
            className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap text-sm font-semibold text-[#1B3B5F] hover:underline dark:text-[#8AB4E8]"
          >
            <ArrowLeft className="h-4 w-4" />
            Simulacros
          </button>

          <div className="mr-auto min-w-[140px]">
            <h1 className="truncate font-editorial text-base font-semibold leading-tight text-slate-900 dark:text-slate-100">
              {exam.nombre}
            </h1>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {N} preguntas{exam.nota ? ` · ${exam.nota}` : ''}
            </p>
          </div>

          {/* Clock */}
          <div className="flex items-center gap-3">
            <div className="leading-tight">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {record.done
                  ? 'Terminado'
                  : rem < 0
                    ? 'Tiempo extra'
                    : record.since
                      ? 'Restante'
                      : record.used
                        ? 'En pausa'
                        : '3 horas'}
              </p>
              <p
                className={`font-mono text-lg font-semibold tabular-nums ${
                  rem < 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {rem >= 0 ? clock(rem) : `+${clock(-rem)}`}
              </p>
            </div>

            {!isReviewLocked && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleTimer}
                  className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    record.since
                      ? 'border border-slate-300 bg-white text-slate-700 hover:border-[#1B3B5F] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      : 'bg-[#1B3B5F] text-white hover:bg-[#142D4A] dark:bg-[#8AB4E8] dark:text-[#0D1117]'
                  }`}
                >
                  {record.since ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {record.since ? 'Pausar' : record.used ? 'Seguir' : 'Empezar'}
                </button>

                <button
                  type="button"
                  onClick={handleFinish}
                  className={`min-h-[34px] cursor-pointer whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    endArm
                      ? 'border-red-600 bg-red-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-[#1B3B5F] hover:text-[#1B3B5F] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  {endArm ? '¿Terminar? Toca otra vez' : 'Terminar'}
                </button>
              </div>
            )}
          </div>

          {/* Progress & Pace */}
          <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              <strong className="text-slate-900 dark:text-slate-100">{c.ans}</strong>/{N}
            </span>
            {c.dud > 0 && <span>{plural(c.dud, 'dudosa', 'dudosas')}</span>}
            {paceDiff !== null && (
              <span className={paceDiff < 0 ? 'font-medium text-red-600 dark:text-red-400' : ''}>
                {paceDiff > 0 ? `+${paceDiff} ritmo` : paceDiff < 0 ? `${paceDiff} ritmo` : 'al día'}
              </span>
            )}
          </div>

        </div>

        {rem < 0 && !record.done && (
          <div className="border-t border-red-200 bg-red-50 px-4 py-1.5 text-xs font-medium text-red-800 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-300">
            Se cumplieron las 3 horas. Termina para corregir; si sigues, el tiempo extra se cuenta aparte.
          </div>
        )}

        <div className="h-0.5 w-full bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full bg-[#1B3B5F] transition-all dark:bg-[#8AB4E8]"
            style={{ width: `${(c.ans / N) * 100}%` }}
          />
        </div>
      </header>

      {/* Main 1x1 Workspace */}
      <main
        ref={sheetPaneRef}
        aria-label="Simulacro 1×1 y resultados"
        className="mx-auto w-full max-w-[1220px] flex-1 p-4 pb-12 sm:p-5"
      >
        {/* Focused Area Review Submenu (when user selects a specialty after grading) */}
        {inAreaFocus && areaFocusData && g && (
          <div className="mb-4 rounded-xl border border-[#1B3B5F]/40 bg-white p-4 dark:border-[#8AB4E8]/40 dark:bg-[#141922]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setRevArea('ALL')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#1B3B5F] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Volver al análisis
              </button>
              {areaFocusData.pool.length > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const idx = areaFocusData.pool.indexOf(record.cur);
                      const prev =
                        idx > 0
                          ? areaFocusData.pool[idx - 1]
                          : areaFocusData.pool[areaFocusData.pool.length - 1];
                      if (prev !== undefined) jump(prev, false);
                    }}
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-[#1B3B5F] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    ← Ant.
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const idx = areaFocusData.pool.indexOf(record.cur);
                      const next =
                        idx >= 0 && idx < areaFocusData.pool.length - 1
                          ? areaFocusData.pool[idx + 1]
                          : areaFocusData.pool[0];
                      if (next !== undefined) jump(next, false);
                    }}
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-[#1B3B5F] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Sig. →
                  </button>
                </div>
              )}
                </div>

                <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
                  <strong className="font-editorial text-base text-[#1B3B5F] dark:text-[#8AB4E8]">
                    {areaFocusData.title}
                  </strong>
                  {areaFocusData.stObj && (
                    <span className={`font-mono text-xs font-semibold tabular-nums ${lvlColor(areaFocusData.pct)}`}>
                      {areaFocusData.stObj.ok}/{areaFocusData.stObj.tot} ({dec(areaFocusData.pct, 0)}%)
                    </span>
                  )}
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'ALL', label: `Todas (${areaFocusData.allQs.length})` },
                      { id: 'BAD', label: `Falladas (${areaFocusData.qBad.length})` },
                      { id: 'BLANK', label: `En blanco (${areaFocusData.qBlank.length})` },
                      { id: 'OK', label: `Acertadas (${areaFocusData.qOk.length})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setRevAreaTab(t.id);
                      }}
                      className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                        revAreaTab === t.id
                          ? 'bg-[#1B3B5F] text-white dark:bg-[#8AB4E8] dark:text-[#0D1117]'
                          : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="mt-3 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto p-0.5">
                  {areaFocusData.pool.length === 0 ? (
                    <p className="text-xs text-slate-500">No hay preguntas en esta categoría.</p>
                  ) : (
                    areaFocusData.pool.map((qi) => {
                      const k = g.key[qi];
                      const a = record.a[qi];
                      const dz = !!g.disc[qi + 1];
                      let cls =
                        'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';
                      if (k === 'X') cls += ' opacity-50';
                      else if (a === k)
                        cls = 'border-emerald-600 bg-emerald-600 text-white dark:bg-emerald-500 dark:text-[#0D1117]';
                      else if (a === '-')
                        cls = 'border-red-500 bg-white text-red-700 dark:bg-slate-900 dark:text-red-400';
                      else cls = 'border-red-600 bg-red-600 text-white dark:bg-red-500 dark:text-[#0D1117]';

                      return (
                        <button
                          key={qi}
                          type="button"
                          onClick={() => jump(qi, false)}
                          className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded border px-2 font-mono text-xs font-semibold ${cls} ${
                            qi === record.cur ? 'ring-2 ring-[#2F64A3] ring-offset-1' : ''
                          }`}
                        >
                          {qi + 1}
                          <small className="font-normal opacity-90">
                            {k === 'X' ? 'anul.' : a === k ? '✓' : `${a === '-' ? '–' : a}→${k}${dz ? '†' : ''}`}
                          </small>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Question + 180-Question Navigator */}
            <div
              className={
                inAreaFocus
                  ? 'mx-auto max-w-[820px]'
                  : 'grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_330px]'
              }
            >
              {/* Current Question Card */}
              <section
                ref={qCardRef}
                aria-label="Pregunta actual"
                className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#141922]"
              >
                <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span>Pregunta</span>
                    <span className="font-editorial text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                      {curIdx + 1}
                    </span>
                    <span>de {N}</span>

                    {g && bankItem && (
                      <span className="text-xs font-semibold text-[#1B3B5F] dark:text-[#8AB4E8]">
                        · {AREAS_META.rubros[bankItem.a]?.name || bankItem.a}
                      </span>
                    )}
                  </div>

                  {bankItem && (
                    <div className="ml-auto">
                      <HighlighterSwitch
                        enabled={highlighterOn}
                        onToggle={() => setHighlighterOn((v) => !v)}
                        hasHighlights={curStemHighlights.length > 0}
                        onClear={() => updateCurStemHighlights([])}
                      />
                    </div>
                  )}
                </div>

                {/* 1x1 Stem & Options */}
                {bankItem ? (
                  <>
                    <HighlightableStem
                      text={bankItem.q}
                      ranges={curStemHighlights}
                      enabled={highlighterOn}
                      onChange={updateCurStemHighlights}
                      className="mt-4 whitespace-pre-wrap text-[15px] leading-relaxed text-slate-900 dark:text-slate-100"
                    />
                    {bankItem.img && (
                      <QuestionImage
                        src={bankItem.img}
                        alt={`Imagen de la pregunta ${curIdx + 1}`}
                      />
                    )}
                    <div className="mt-4 space-y-2">
                      {LETTERS.map((L) => {
                        const isSelected = curAns === L;
                        const isStruck = (record.str?.[curIdx] || '').includes(L);
                        let optCls = isReviewLocked
                          ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#141922]'
                          : 'border-slate-200 bg-white hover:border-[#1B3B5F] dark:border-slate-700 dark:bg-[#141922] dark:hover:border-[#8AB4E8]';
                        let circleCls =
                          'border-[#1B3B5F] text-[#1B3B5F] dark:border-[#8AB4E8] dark:text-[#8AB4E8]';

                        if (g && curKey !== 'X') {
                          if (L === curKey) {
                            optCls =
                              'border-emerald-600 bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/35';
                            circleCls =
                              'border-emerald-600 bg-emerald-600 text-white dark:bg-emerald-500 dark:text-[#0D1117]';
                          } else if (isSelected) {
                            optCls = 'border-red-600 bg-red-50/70 dark:border-red-500 dark:bg-red-950/35';
                            circleCls =
                              'border-red-600 bg-red-600 text-white dark:bg-red-500 dark:text-[#0D1117]';
                          } else {
                            optCls =
                              'border-slate-200 bg-white opacity-75 dark:border-slate-800 dark:bg-[#141922]';
                          }
                        } else if (isSelected) {
                          optCls =
                            'border-[#1B3B5F] bg-[#1B3B5F]/[0.06] dark:border-[#8AB4E8] dark:bg-[#8AB4E8]/15';
                          circleCls =
                            'border-[#1B3B5F] bg-[#1B3B5F] text-white dark:bg-[#8AB4E8] dark:text-[#0D1117]';
                        }

                        return (
                          <div key={L} className="grid grid-cols-[minmax(0,1fr)_34px] gap-1.5">
                            <button
                              type="button"
                              disabled={isReviewLocked}
                              onClick={() => answer(L, 'click')}
                              onContextMenu={(ev) => {
                                ev.preventDefault();
                                if (!isReviewLocked) toggleStrike(L);
                              }}
                              aria-pressed={isSelected}
                              className={`flex min-h-[44px] w-full items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors ${
                                isReviewLocked ? 'cursor-default' : 'cursor-pointer'
                              } ${optCls}`}
                            >
                              <span
                                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-semibold ${circleCls}`}
                              >
                                {L}
                              </span>
                              <span
                                className={`text-sm leading-relaxed text-slate-800 dark:text-slate-100 ${
                                  isStruck ? 'line-through opacity-45' : ''
                                }`}
                              >
                                {bankItem.o?.[L] || ''}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={isReviewLocked}
                              onClick={() => toggleStrike(L)}
                              aria-pressed={isStruck}
                              title={
                                isReviewLocked
                                  ? `Alternativa ${L}`
                                  : `Tachar alternativa ${L}`
                              }
                              className={`flex items-center justify-center rounded-lg border font-mono text-sm ${
                                isReviewLocked
                                  ? 'cursor-default opacity-60'
                                  : 'cursor-pointer'
                              } ${
                                isStruck
                                  ? 'border-red-400 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-400'
                                  : isReviewLocked
                                    ? 'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900'
                                    : 'border-slate-200 bg-slate-50 text-slate-400 hover:text-slate-700 dark:border-slate-800 dark:bg-slate-900'
                              }`}
                            >
                              ⊘
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
                    <p>
                      Aún no se ha cargado el banco de preguntas 1×1 (<code className="font-mono text-xs">{exam.bank || `banco/${exam.id}.json`}</code>).
                    </p>
                    <div className="mt-3 flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => bankInputRef.current?.click()}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1B3B5F] px-3.5 py-2 text-xs font-semibold text-white dark:bg-[#8AB4E8] dark:text-[#0D1117]"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        Cargar JSON local
                      </button>
                    </div>
                    <input
                      ref={bankInputRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={(ev) => {
                        handlePickBankFile(ev.target.files?.[0]);
                        ev.target.value = '';
                      }}
                    />
                  </div>
                )}

                {/* Navigation + Flag */}
                <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2">
                  <button
                    type="button"
                    disabled={curIdx === 0}
                    onClick={() => jump(curIdx - 1)}
                    aria-label="Pregunta anterior"
                    className="inline-flex min-h-[38px] min-w-[42px] cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:border-[#1B3B5F] disabled:opacity-35 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={toggleFlag}
                    aria-pressed={curFlag}
                    className={`inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                      curFlag
                        ? 'border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-500/70 dark:bg-amber-950/40 dark:text-amber-300'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-[#1B3B5F] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    {curFlag ? 'Dudosa' : 'Marcar dudosa'}
                  </button>
                  <button
                    type="button"
                    disabled={curIdx === N - 1}
                    onClick={() => jump(curIdx + 1)}
                    aria-label="Pregunta siguiente"
                    className="inline-flex min-h-[38px] min-w-[42px] cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:border-[#1B3B5F] disabled:opacity-35 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Key feedback when graded */}
                {g && (
                  <p
                    className={`mt-3 text-sm font-semibold ${
                      curKey === 'X'
                        ? 'text-slate-500'
                        : curAns === curKey
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {curKey === 'X'
                      ? 'Anulada en la clave.'
                      : curAns === curKey
                        ? 'Correcta.'
                        : curAns === '-'
                          ? `En blanco. Clave: ${curKey}.`
                          : `Marcaste ${curAns}. Clave: ${curKey}.`}
                    {curDisc !== null && curKey !== 'X'
                      ? ` † Discutible${curDisc ? `: también defendible ${curDisc.split('').join(' o ')}.` : '.'}`
                      : ''}
                  </p>
                )}

                {/* Official Clinical Explanation + Bibliography (when graded & bank loaded) */}
                {g && bankItem?.e && (
                  <ClinicalJustificationCard
                    className="mt-3.5"
                    explanation={bankItem.e}
                    bibliography={bankItem.b}
                    isCorrect={curAns === curKey}
                  />
                )}

                {/* Quick Actions: Next Blank & Personal Note */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={nextBlank}
                    className="cursor-pointer font-semibold text-[#1B3B5F] underline underline-offset-4 dark:text-[#8AB4E8]"
                  >
                    Siguiente en blanco
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowExpBox((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#1B3B5F] underline underline-offset-4 dark:text-[#8AB4E8]"
                  >
                    <StickyNote className="h-3.5 w-3.5" />
                    {personalNote ? 'Editar nota personal' : 'Nota / explicación'}
                  </button>
                </div>

                {(showExpBox || (g && personalNote)) && (
                  <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <label
                      htmlFor="q-exp-in"
                      className="block text-xs font-medium text-slate-500 dark:text-slate-400"
                    >
                      Apunte de revisión (Pregunta {curIdx + 1})
                    </label>
                    <textarea
                      id="q-exp-in"
                      rows={3}
                      value={personalNote}
                      onChange={(ev) => {
                        const val = ev.target.value;
                        onUpdateRecord(examId, (r) => {
                          const exp = { ...(r.exp || {}) };
                          if (val.trim()) exp[r.cur] = val;
                          else delete exp[r.cur];
                          return { ...r, exp };
                        });
                      }}
                      placeholder="Anota aquí el fundamento médico, trampa de lectura o corrección…"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900 focus:border-[#1B3B5F] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                )}

                <p className="mt-3 hidden text-[11px] text-slate-400 sm:block dark:text-slate-500">
                  {isReviewLocked
                    ? 'Teclado: ← → navegan · M dudosa · H resaltador'
                    : 'Teclado: A–D / 1–4 marcan · ← → navegan · M dudosa · H resaltador · Clic derecho tacha alternativa'}
                </p>
              </section>

              {/* 180-question Navigator */}
              {!inAreaFocus && (
                <section
                  aria-label="Hoja de respuestas"
                  className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#141922]"
                >
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="font-editorial text-base font-semibold text-slate-900 dark:text-slate-100">
                      Hoja de respuestas
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {g ? 'Verde: acierto · Rojo: fallo · Borde rojo: blanco' : 'Azul: marcada · Ámbar: dudosa'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5">
                    {Array.from({ length: N / 10 }, (_, b) => (
                      <div key={b} className="grid grid-cols-[2.1em_minmax(0,1fr)] items-center gap-1.5">
                        <span className="text-right font-mono text-[11px] tabular-nums text-slate-400">
                          {b * 10 + 1}
                        </span>
                        <div className="grid grid-cols-10 gap-0.5">
                          {Array.from({ length: 10 }, (_, j) => {
                            const i = b * 10 + j;
                            const a = record.a[i];
                            const k = g ? g.key[i] : '';
                            const isDud = record.f[i] === '1';
                            const hasNote = !!record.exp?.[i];
                            const isCur = i === record.cur;

                            let txt = a === '-' ? '' : a;
                            let cls =
                              'border-slate-200 bg-white text-slate-800 hover:border-[#1B3B5F] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';
                            if (g) {
                              if (k === 'X') {
                                cls = 'border-slate-200 bg-slate-100 text-slate-400 opacity-50 dark:border-slate-800 dark:bg-slate-800';
                              } else if (a === k) {
                                cls = 'border-emerald-600 bg-emerald-600 text-white dark:bg-emerald-500 dark:text-[#0D1117]';
                              } else if (a === '-') {
                                txt = k;
                                cls = 'border-red-500 bg-white text-red-700 dark:bg-slate-900 dark:text-red-400';
                              } else {
                                cls = 'border-red-600 bg-red-600 text-white dark:bg-red-500 dark:text-[#0D1117]';
                              }
                            } else if (a !== '-') {
                              cls =
                                'border-[#1B3B5F] bg-[#1B3B5F] text-white dark:border-[#8AB4E8] dark:bg-[#8AB4E8] dark:text-[#0D1117]';
                            }

                            return (
                              <button
                                key={i}
                                type="button"
                                onClick={() => jump(i, true)}
                                aria-label={`Pregunta ${i + 1}: ${a === '-' ? 'en blanco' : a}`}
                                aria-current={isCur ? 'true' : undefined}
                                className={`relative h-7 cursor-pointer rounded border p-0 font-mono text-[11px] font-medium transition-colors ${cls} ${
                                  isCur ? 'z-10 ring-2 ring-[#2F64A3] ring-offset-1 dark:ring-[#8AB4E8]' : ''
                                }`}
                              >
                                {txt}
                                {isDud && (
                                  <span className="absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-amber-500" />
                                )}
                                {hasNote && (
                                  <span className="absolute bottom-0.5 left-0.5 h-1 w-1 rounded-full bg-sky-500" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Results & Area Analysis Dashboard */}
            {!inAreaFocus && (
              <div
                ref={resultsRef}
                className="mt-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#141922]"
              >
                <h2 className="font-editorial text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Resultado y análisis
                </h2>

                {g ? (
                  <div className="mt-3 space-y-3">
                    <div className="flex flex-wrap items-baseline gap-3">
                      <p className="font-editorial text-4xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                        {g.ok}
                        <span className="text-xl font-normal text-slate-400">/{g.valid}</span>
                      </p>
                      <p className="text-sm text-slate-700 dark:text-slate-300">
                        Nota aproximada <strong className="font-semibold">{dec(g.nota, 2)}</strong> sobre 20 (
                        {dec(g.pct, 1)}%), {g.nota >= 11 ? 'aprobatoria.' : 'por debajo de 11.'}
                      </p>
                    </div>

                    {g.anul > 0 && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {g.anul === 1 ? '1 anulada no cuenta.' : `${g.anul} anuladas no cuentan.`}
                      </p>
                    )}

                    {g.dudN > 0 && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        De tus {g.dudN} dudosas acertaste {g.dudOk} ({dec((g.dudOk / g.dudN) * 100, 0)}%).
                      </p>
                    )}

                    {g.alt.length > 0 && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        En {g.alt.length} discutible{g.alt.length === 1 ? '' : 's'} marcaste la otra alternativa
                        defendible: contándola{g.alt.length === 1 ? '' : 's'} serían {g.ok + g.alt.length}/{g.valid}.
                      </p>
                    )}

                    {g.chg.tot > 0 && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/50">
                        <strong className="font-semibold text-slate-800 dark:text-slate-200">
                          Auditoría de cambios ({g.chg.tot}):
                        </strong>{' '}
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          {g.chg.w2r} mal→bien
                        </span>{' '}
                        ·{' '}
                        <span className="font-medium text-red-700 dark:text-red-400">
                          {g.chg.r2w} bien→mal
                        </span>{' '}
                        · {g.chg.w2w} mal→mal.
                      </div>
                    )}

                    {/* ASPEFAM Area Performance Breakdown */}
                    {areaAnalysis && (
                      <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Rendimiento por áreas ASPEFAM
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Toca cualquier especialidad o macro-área para revisarla en modo enfocado.
                        </p>

                        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                          {AREAS_META.macros.map((mc) => {
                            const ms = areaAnalysis.byM[mc.id];
                            if (!ms.tot) return null;
                            const mp = (ms.ok / ms.tot) * 100;
                            return (
                              <div
                                key={mc.id}
                                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/40"
                              >
                                <button
                                  type="button"
                                  onClick={() => openAreaFocus(`M:${mc.id}`, 'ALL')}
                                  className="flex w-full cursor-pointer items-baseline justify-between gap-2 rounded px-1 py-0.5 text-left text-xs font-semibold hover:bg-white dark:hover:bg-slate-800"
                                >
                                  <span className="text-slate-900 dark:text-slate-100">{mc.name}</span>
                                  <span className={`font-mono tabular-nums ${lvlColor(mp)}`}>
                                    {ms.ok}/{ms.tot} ({dec(mp, 0)}%)
                                  </span>
                                </button>

                                <div className="mt-2 space-y-1.5">
                                  {mc.rubros.map((rk) => {
                                    const rs = areaAnalysis.byR[rk];
                                    if (!rs.tot) return null;
                                    const rp = (rs.ok / rs.tot) * 100;
                                    return (
                                      <button
                                        key={rk}
                                        type="button"
                                        onClick={() => openAreaFocus(rk, 'ALL')}
                                        className="block w-full cursor-pointer rounded px-1.5 py-1 text-left transition-colors hover:bg-white dark:hover:bg-slate-800"
                                      >
                                        <div className="flex items-baseline justify-between gap-2 text-xs">
                                          <span className="truncate text-slate-700 dark:text-slate-300">
                                            {AREAS_META.rubros[rk].name}
                                          </span>
                                          <span className="shrink-0 font-mono tabular-nums">
                                            <span className="text-slate-500">
                                              {rs.ok}/{rs.tot}
                                            </span>{' '}
                                            <span className={`font-semibold ${lvlColor(rp)}`}>
                                              {dec(rp, 0)}%
                                            </span>
                                          </span>
                                        </div>
                                        <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                                          <div
                                            className={`h-full rounded-full ${lvlBar(rp)}`}
                                            style={{ width: `${rp.toFixed(1)}%` }}
                                          />
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Missed & Blank Chips */}
                    {g.bad.length > 0 && (
                      <div className="pt-2">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            Falladas ({g.bad.length})
                          </h4>
                          <button
                            type="button"
                            onClick={() => {
                              const next = g.bad.find((x) => x > record.cur) ?? g.bad[0];
                              if (next !== undefined) jump(next, true);
                            }}
                            className="cursor-pointer text-xs font-semibold text-[#1B3B5F] hover:underline dark:text-[#8AB4E8]"
                          >
                            Siguiente fallada →
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {g.bad.map((i) => {
                            const dz = discOf(g, i) !== null;
                            return (
                              <button
                                key={i}
                                type="button"
                                onClick={() => jump(i, true)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 font-mono text-xs font-medium text-slate-800 hover:border-red-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                              >
                                {i + 1}
                                <small className="text-slate-500">
                                  {record.a[i]}→{g.key[i]}
                                  {dz ? '†' : ''}
                                </small>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {g.blank.length > 0 && (
                      <div className="pt-1">
                        <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          En blanco ({g.blank.length})
                        </h4>
                        {g.blank.length > 24 ? (
                          <p className="mt-1 text-xs text-slate-500">
                            Cuentan como falladas. Recórrelas con «Siguiente en blanco».
                          </p>
                        ) : (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {g.blank.map((i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => jump(i, true)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 font-mono text-xs font-medium text-slate-800 hover:border-red-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                              >
                                {i + 1}
                                <small className="text-slate-500">–→{g.key[i]}</small>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    <p className="font-editorial text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                      {c.ans}
                      <span className="text-lg font-normal text-slate-400">/{N}</span>
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      respondidas{c.dud ? `, ${plural(c.dud, 'dudosa', 'dudosas')}` : ''}.
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {hasAutoKey(examId)
                        ? 'Este simulacro trae clave automática: al tocar «Terminar» verás tu nota, análisis por áreas ASPEFAM y explicaciones.'
                        : 'Este simulacro no incluye clave automática.'}
                    </p>
                  </div>
                )}

                {el >= 1000 && (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    Tiempo usado: {dur(el)}
                    {record.done ? `, terminado el ${day(record.done)}` : ''}.
                  </p>
                )}

                {/* Footer Actions */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleCopy(false)}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#1B3B5F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#142D4A] dark:bg-[#8AB4E8] dark:text-[#0D1117]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copiar respuestas
                  </button>

                  {g && g.bad.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleCopy(true)}
                      className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#1B3B5F] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      Copiar solo falladas
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleReset}
                    className={`ml-auto inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      resetArm
                        ? 'border-red-600 bg-red-600 text-white'
                        : 'border-slate-300 bg-white text-red-700 hover:border-red-400 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-900 dark:text-red-400'
                    }`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {resetArm ? '¿Borrar todo? Toca otra vez' : 'Borrar este intento'}
                  </button>
                </div>

                {copyMsg && <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{copyMsg}</p>}
                {copyFallbackText && (
                  <textarea
                    rows={5}
                    readOnly
                    value={copyFallbackText}
                    className="mt-2 w-full rounded-lg border border-slate-300 bg-slate-50 p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                )}
              </div>
            )}
      </main>
    </div>
  );
};
