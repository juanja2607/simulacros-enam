import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarRange,
  Check,
  Clock,
  FolderOpen,
  Play,
  RotateCcw,
} from 'lucide-react';
import { ALL_AREA_CODES, AREAS_META, EXAMS, EXAMS_BY_ID } from '../data/exams';
import { collectAllCatalogedQuestions, filterThematicPool } from '../lib/grading';
import { buildUnifiedMasteryMap } from '../lib/mastery';
import {
  LoadedBanksMap,
  matchFilenameToExamId,
  saveUploadedBank,
  validateBankObject,
} from '../lib/storage';
import {
  AreaCode,
  ExamStore,
  ThematicConfig,
  ThematicFeedbackMode,
  ThematicFilterStatus,
  ThematicOrder,
  ThematicQuestionItem,
  ThematicStatsStore,
} from '../types';

interface ThematicSetupProps {
  banks: LoadedBanksMap;
  examStore: ExamStore;
  thematicStore: ThematicStatsStore;
  initialArea?: AreaCode | null;
  onStartSession: (config: ThematicConfig, items: ThematicQuestionItem[]) => void;
  onResumeActive: () => void;
  onDiscardActive: () => void;
  onBanksUploaded: () => Promise<void>;
}

export const ThematicSetup: React.FC<ThematicSetupProps> = ({
  banks,
  examStore,
  thematicStore,
  initialArea = null,
  onStartSession,
  onResumeActive,
  onDiscardActive,
  onBanksUploaded,
}) => {
  const [selectedAreas, setSelectedAreas] = useState<AreaCode[]>(() =>
    initialArea ? [initialArea] : ['MED'],
  );

  useEffect(() => {
    if (initialArea) {
      setSelectedAreas([initialArea]);
    }
  }, [initialArea]);
  const [selectedExamIds, setSelectedExamIds] = useState<string[]>([]);
  const [yearFrom, setYearFrom] = useState<number | null>(null);
  const [yearTo, setYearTo] = useState<number | null>(null);
  const [status, setStatus] = useState<ThematicFilterStatus>('all');
  const [count, setCount] = useState<number>(20);
  const [order, setOrder] = useState<ThematicOrder>('random');
  const [feedbackMode, setFeedbackMode] = useState<ThematicFeedbackMode>('instant');
  const [timed, setTimed] = useState<boolean>(false);
  const [showExamPicker, setShowExamPicker] = useState<boolean>(false);
  const [uploadMsg, setUploadMsg] = useState<string>('');
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const loadedExamList = useMemo(() => EXAMS.filter((e) => !!banks[e.id]), [banks]);
  const hasRealBanks = loadedExamList.length > 0;

  const availableYears = useMemo(
    () => Array.from(new Set(loadedExamList.map((e) => e.year))).sort((a, b) => a - b),
    [loadedExamList],
  );
  const minAvailableYear = availableYears[0];
  const maxAvailableYear = availableYears[availableYears.length - 1];

  const effectiveYearFrom =
    yearFrom !== null && availableYears.includes(yearFrom) ? yearFrom : minAvailableYear;
  const effectiveYearTo =
    yearTo !== null && availableYears.includes(yearTo) ? yearTo : maxAvailableYear;

  const isYearFiltered =
    availableYears.length > 1 &&
    (effectiveYearFrom !== minAvailableYear || effectiveYearTo !== maxAvailableYear);

  const examsInYearRange = useMemo(
    () =>
      loadedExamList.filter((ex) => {
        if (effectiveYearFrom !== undefined && ex.year < effectiveYearFrom) return false;
        if (effectiveYearTo !== undefined && ex.year > effectiveYearTo) return false;
        return true;
      }),
    [loadedExamList, effectiveYearFrom, effectiveYearTo],
  );

  const handleChangeYearFrom = (nextFrom: number) => {
    const nextTo = effectiveYearTo !== undefined && nextFrom > effectiveYearTo ? nextFrom : effectiveYearTo;
    setYearFrom(nextFrom);
    if (nextTo !== undefined && nextTo !== yearTo && nextFrom > (effectiveYearTo ?? nextFrom)) {
      setYearTo(nextTo);
    }
    setSelectedExamIds((prev) =>
      prev.filter((id) => {
        const y = EXAMS_BY_ID[id]?.year;
        return y !== undefined && y >= nextFrom && (nextTo === undefined || y <= nextTo);
      }),
    );
  };

  const handleChangeYearTo = (nextTo: number) => {
    const nextFrom =
      effectiveYearFrom !== undefined && nextTo < effectiveYearFrom ? nextTo : effectiveYearFrom;
    setYearTo(nextTo);
    if (nextFrom !== undefined && nextFrom !== yearFrom && nextTo < (effectiveYearFrom ?? nextTo)) {
      setYearFrom(nextFrom);
    }
    setSelectedExamIds((prev) =>
      prev.filter((id) => {
        const y = EXAMS_BY_ID[id]?.year;
        return y !== undefined && y <= nextTo && (nextFrom === undefined || y >= nextFrom);
      }),
    );
  };

  const resetYearRange = () => {
    setYearFrom(null);
    setYearTo(null);
  };

  const allRealItems = useMemo(() => collectAllCatalogedQuestions(banks, false), [banks]);

  const masteryMap = useMemo(
    () => buildUnifiedMasteryMap(examStore, thematicStore, banks),
    [examStore, thematicStore, banks],
  );

  const areaMetrics = useMemo(() => {
    const map: Record<
      AreaCode,
      { total: number; missed: number; reinforcing: number; scoreSum: number; evaluated: number }
    > = {
      MED: { total: 0, missed: 0, reinforcing: 0, scoreSum: 0, evaluated: 0 },
      PED: { total: 0, missed: 0, reinforcing: 0, scoreSum: 0, evaluated: 0 },
      EME: { total: 0, missed: 0, reinforcing: 0, scoreSum: 0, evaluated: 0 },
      GYO: { total: 0, missed: 0, reinforcing: 0, scoreSum: 0, evaluated: 0 },
      CIR: { total: 0, missed: 0, reinforcing: 0, scoreSum: 0, evaluated: 0 },
      SP: { total: 0, missed: 0, reinforcing: 0, scoreSum: 0, evaluated: 0 },
      CB: { total: 0, missed: 0, reinforcing: 0, scoreSum: 0, evaluated: 0 },
      ETI: { total: 0, missed: 0, reinforcing: 0, scoreSum: 0, evaluated: 0 },
      INV: { total: 0, missed: 0, reinforcing: 0, scoreSum: 0, evaluated: 0 },
      GES: { total: 0, missed: 0, reinforcing: 0, scoreSum: 0, evaluated: 0 },
    };

    for (const item of allRealItems) {
      if (!(item.area in map)) continue;
      if (selectedExamIds.length > 0 && !selectedExamIds.includes(item.examId)) continue;
      const exYear = EXAMS_BY_ID[item.examId]?.year;
      if (exYear !== undefined) {
        if (effectiveYearFrom !== undefined && exYear < effectiveYearFrom) continue;
        if (effectiveYearTo !== undefined && exYear > effectiveYearTo) continue;
      }
      map[item.area].total++;

      const m = masteryMap.get(item.uid);
      if (m) {
        map[item.area].evaluated++;
        map[item.area].scoreSum += m.score;
        if (m.level === 'error') map[item.area].missed++;
        else if (m.level === 'reinforcing') map[item.area].reinforcing++;
      }
    }

    return map;
  }, [allRealItems, selectedExamIds, effectiveYearFrom, effectiveYearTo, masteryMap]);

  const currentConfig: ThematicConfig = useMemo(
    () => ({
      areas: selectedAreas,
      examIds: selectedExamIds,
      ...(isYearFiltered
        ? { yearFrom: effectiveYearFrom, yearTo: effectiveYearTo }
        : {}),
      status,
      count,
      order,
      feedbackMode,
      timed,
      isDemo: false,
    }),
    [
      selectedAreas,
      selectedExamIds,
      isYearFiltered,
      effectiveYearFrom,
      effectiveYearTo,
      status,
      count,
      order,
      feedbackMode,
      timed,
    ],
  );

  const matchingTotal = useMemo(() => {
    if (!hasRealBanks || selectedAreas.length === 0) return 0;
    const pool = filterThematicPool(
      allRealItems,
      { ...currentConfig, count: 0, order: 'chronological' },
      examStore,
      thematicStore,
      banks,
    );
    return pool.length;
  }, [hasRealBanks, selectedAreas, allRealItems, currentConfig, examStore, thematicStore, banks]);

  const effectiveSessionSize = count === 0 ? matchingTotal : Math.min(count, matchingTotal);

  const toggleArea = (code: AreaCode) => {
    setSelectedAreas((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const toggleMacro = (rubros: AreaCode[]) => {
    const allIn = rubros.every((r) => selectedAreas.includes(r));
    if (allIn) {
      setSelectedAreas((prev) => prev.filter((c) => !rubros.includes(c)));
    } else {
      setSelectedAreas((prev) => Array.from(new Set([...prev, ...rubros])));
    }
  };

  const toggleExamSource = (id: string) => {
    setSelectedExamIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleLaunchReal = () => {
    if (!hasRealBanks || matchingTotal === 0) return;
    const pool = filterThematicPool(allRealItems, currentConfig, examStore, thematicStore, banks);
    if (pool.length === 0) return;
    onStartSession(currentConfig, pool);
  };

  const handleLaunchDemo = () => {
    const demoAll = collectAllCatalogedQuestions({}, true);
    const chosen = selectedAreas.length > 0 ? selectedAreas : ALL_AREA_CODES;
    let pool = demoAll.filter((it) => chosen.includes(it.area));
    if (pool.length === 0) pool = demoAll;
    const demoConfig: ThematicConfig = {
      ...currentConfig,
      areas: Array.from(new Set(pool.map((p) => p.area))),
      examIds: [],
      status: 'all',
      count: pool.length,
      isDemo: true,
    };
    onStartSession(demoConfig, pool);
  };

  const handleQuickJsonUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    let okCount = 0;
    for (const f of Array.from(files)) {
      const id = matchFilenameToExamId(f.name);
      if (!id) continue;
      try {
        const obj = JSON.parse(await f.text());
        const valid = validateBankObject(obj);
        if (valid) {
          await saveUploadedBank(id, valid);
          okCount++;
        }
      } catch {
        // ignore invalid file
      }
    }
    await onBanksUploaded();
    setUploadMsg(
      okCount > 0
        ? `Se cargaron ${okCount} ${okCount === 1 ? 'banco' : 'bancos'}.`
        : 'No se reconoció ningún archivo válido.',
    );
    if (jsonInputRef.current) jsonInputRef.current.value = '';
  };

  return (
    <div className="mx-auto max-w-[1040px] px-4 py-7 sm:px-6 lg:py-9">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-50">
          Repaso por temas
        </h1>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedAreas([...ALL_AREA_CODES])}
            className="cursor-pointer whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-[#1B3B5F] hover:text-[#1B3B5F] dark:border-slate-700 dark:bg-[#141922] dark:text-slate-300"
          >
            Todas (10)
          </button>
          <button
            type="button"
            onClick={() => setSelectedAreas([])}
            className="cursor-pointer whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-[#141922] dark:text-slate-400"
          >
            Limpiar
          </button>
        </div>
      </div>

      {/* Resume paused thematic session */}
      {thematicStore.activeSession && thematicStore.activeSession.finishedAt === 0 && (
        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-[#1B3B5F]/25 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-[#8AB4E8]/30 dark:bg-[#141922]">
          <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
            Sesión en pausa:{' '}
            <span className="font-mono tabular-nums">
              {Object.keys(thematicStore.activeSession.answers).length}/
              {thematicStore.activeSession.items.length}
            </span>{' '}
            respondidas
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onResumeActive}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1B3B5F] px-3.5 text-xs font-semibold text-white hover:bg-[#142D4A] dark:bg-[#8AB4E8] dark:text-[#0D1117]"
            >
              <Play className="h-3 w-3" />
              Retomar
            </button>
            <button
              type="button"
              onClick={onDiscardActive}
              className="inline-flex h-8 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:text-red-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
            >
              <RotateCcw className="h-3 w-3" />
              Descartar
            </button>
          </div>
        </div>
      )}

      {/* Main 2-column layout */}
      <div className="mt-5 grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols): Compact ASPEFAM Specialty Picker */}
        <div className="space-y-4 lg:col-span-7">
          {AREAS_META.macros.map((macro) => {
            const selectedInMacro = macro.rubros.filter((r) => selectedAreas.includes(r)).length;
            const allInMacro = selectedInMacro === macro.rubros.length;

            return (
              <section
                key={macro.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#141922]"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {macro.name}
                  </h2>
                  <button
                    type="button"
                    onClick={() => toggleMacro(macro.rubros)}
                    className="cursor-pointer whitespace-nowrap text-xs font-medium text-[#1B3B5F] hover:underline dark:text-[#8AB4E8]"
                  >
                    {allInMacro ? 'Quitar bloque' : 'Todo el bloque'}
                  </button>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {macro.rubros.map((code) => {
                    const meta = AREAS_META.rubros[code];
                    const stat = areaMetrics[code];
                    const checked = selectedAreas.includes(code);
                    const masteryPct =
                      stat.evaluated > 0
                        ? Math.round((stat.scoreSum / stat.evaluated) * 100)
                        : null;

                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => toggleArea(code)}
                        aria-pressed={checked}
                        className={`flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                          checked
                            ? 'bg-[#1B3B5F]/[0.05] dark:bg-[#8AB4E8]/[0.09]'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                            checked
                              ? 'border-[#1B3B5F] bg-[#1B3B5F] text-white dark:border-[#8AB4E8] dark:bg-[#8AB4E8] dark:text-[#0D1117]'
                              : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'
                          }`}
                        >
                          {checked && <Check className="h-3 w-3 stroke-[2.75]" />}
                        </span>

                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {meta.name}
                        </span>

                        <span className="shrink-0 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {hasRealBanks ? `${stat.total}` : code}
                          {stat.missed > 0 && (
                            <span className="text-red-700 dark:text-red-400">
                              {' '}
                              · {stat.missed} err.
                            </span>
                          )}
                          {stat.reinforcing > 0 && (
                            <span className="text-amber-600 dark:text-amber-400">
                              {' '}
                              · {stat.reinforcing} ref.
                            </span>
                          )}
                          {masteryPct !== null && (
                            <span className="text-slate-400 dark:text-slate-500">
                              {' '}
                              · {masteryPct}%
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        {/* RIGHT COLUMN (5 cols): Sticky Session Configurator */}
        <aside className="lg:sticky lg:top-20 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#141922]">
            {/* Modality */}
            <div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Modalidad</p>
              <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/70">
                <button
                  type="button"
                  onClick={() => setFeedbackMode('instant')}
                  className={`cursor-pointer rounded-md py-1.5 text-xs font-medium transition-colors ${
                    feedbackMode === 'instant'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-[#141922] dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  Clave inmediata
                </button>
                <button
                  type="button"
                  onClick={() => setFeedbackMode('exam')}
                  className={`cursor-pointer rounded-md py-1.5 text-xs font-medium transition-colors ${
                    feedbackMode === 'exam'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-[#141922] dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  Evaluar al final
                </button>
              </div>
            </div>

            {/* Question Status Filter */}
            <div className="mt-4">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Incluir</p>
              <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/70">
                {(
                  [
                    { id: 'all', label: 'Todas' },
                    { id: 'missed', label: 'Errores activos' },
                    { id: 'reinforcing', label: 'En refuerzo' },
                    { id: 'unseen', label: 'Sin responder' },
                    { id: 'doubtful', label: 'Dudosas' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatus(opt.id)}
                    className={`cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      opt.id === 'all' ? 'col-span-2' : ''
                    } ${
                      status === opt.id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#141922] dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quantity */}
            <div className="mt-4">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Cantidad</p>
              <div className="mt-2 flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/70">
                {[10, 20, 30, 50, 0].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCount(n)}
                    className={`flex-1 cursor-pointer whitespace-nowrap rounded-md py-1.5 font-mono text-xs font-medium transition-colors ${
                      count === n
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#141922] dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {n === 0 ? 'Todas' : n}
                  </button>
                ))}
              </div>
            </div>

            {/* Order & Timer row */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Orden</p>
                <div className="mt-1.5 flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800/70">
                  {(
                    [
                      { id: 'random', label: 'Aleatorio' },
                      { id: 'chronological', label: 'Por año' },
                    ] as const
                  ).map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setOrder(o.id)}
                      className={`flex-1 cursor-pointer whitespace-nowrap rounded-md py-1 text-xs font-medium transition-colors ${
                        order === o.id
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-[#141922] dark:text-slate-100'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Reloj</p>
                <button
                  type="button"
                  onClick={() => setTimed((t) => !t)}
                  aria-pressed={timed}
                  className={`mt-1.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                    timed
                      ? 'border-[#1B3B5F] bg-[#1B3B5F]/[0.06] text-[#1B3B5F] dark:border-[#8AB4E8] dark:bg-[#8AB4E8]/10 dark:text-[#8AB4E8]'
                      : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {timed ? '1 min / preg.' : 'Sin límite'}
                </button>
              </div>
            </div>

            {/* Exam Year Range Filter */}
            {hasRealBanks && availableYears.length > 1 && (
              <div className="mt-4 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <CalendarRange className="h-3.5 w-3.5 text-slate-400" />
                    Rango de años
                  </p>
                  {isYearFiltered ? (
                    <button
                      type="button"
                      onClick={resetYearRange}
                      className="cursor-pointer text-[11px] font-medium text-[#1B3B5F] hover:underline dark:text-[#8AB4E8]"
                    >
                      Todos ({minAvailableYear}–{maxAvailableYear})
                    </button>
                  ) : (
                    <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                      {minAvailableYear}–{maxAvailableYear}
                    </span>
                  )}
                </div>

                <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                  <label className="block">
                    <span className="sr-only">Año desde</span>
                    <select
                      aria-label="Año desde"
                      value={effectiveYearFrom ?? ''}
                      onChange={(ev) => handleChangeYearFrom(Number(ev.target.value))}
                      className="w-full cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-medium text-slate-800 focus:border-[#1B3B5F] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-[#8AB4E8]"
                    >
                      {availableYears.map((y) => (
                        <option key={y} value={y}>
                          Desde {y}
                        </option>
                      ))}
                    </select>
                  </label>

                  <span className="text-xs text-slate-400" aria-hidden="true">
                    —
                  </span>

                  <label className="block">
                    <span className="sr-only">Año hasta</span>
                    <select
                      aria-label="Año hasta"
                      value={effectiveYearTo ?? ''}
                      onChange={(ev) => handleChangeYearTo(Number(ev.target.value))}
                      className="w-full cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-medium text-slate-800 focus:border-[#1B3B5F] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-[#8AB4E8]"
                    >
                      {availableYears.map((y) => (
                        <option key={y} value={y}>
                          Hasta {y}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            )}

            {/* Source Exams selector */}
            {hasRealBanks && (
              <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowExamPicker((v) => !v)}
                  className="flex w-full cursor-pointer items-center justify-between text-xs font-medium text-slate-600 hover:text-[#1B3B5F] dark:text-slate-300 dark:hover:text-[#8AB4E8]"
                >
                  <span>
                    Exámenes (
                    {selectedExamIds.length === 0
                      ? `todos · ${examsInYearRange.length}`
                      : `${selectedExamIds.length} seleccionados`}
                    )
                  </span>
                  <span className="text-slate-400">{showExamPicker ? 'Ocultar' : 'Filtrar'}</span>
                </button>

                {showExamPicker && (
                  <div className="mt-2.5 max-h-44 space-y-1 overflow-y-auto pr-1">
                    {examsInYearRange.map((ex) => {
                      const on = selectedExamIds.includes(ex.id);
                      return (
                        <label
                          key={ex.id}
                          className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        >
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() => toggleExamSource(ex.id)}
                            className="h-3.5 w-3.5 accent-[#1B3B5F]"
                          />
                          <span className="font-mono text-slate-500">{ex.fecha}</span>
                          <span className="truncate text-slate-700 dark:text-slate-300">
                            {ex.tipo}
                          </span>
                        </label>
                      );
                    })}
                    {selectedExamIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedExamIds([])}
                        className="cursor-pointer text-xs font-medium text-[#1B3B5F] hover:underline dark:text-[#8AB4E8]"
                      >
                        Usar todos
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Launch Area */}
            <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
              {hasRealBanks ? (
                <>
                  <div className="mb-3 flex items-baseline justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Disponibles</span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {matchingTotal}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={effectiveSessionSize === 0}
                    onClick={handleLaunchReal}
                    className="inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#1B3B5F] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#142D4A] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[#8AB4E8] dark:text-[#0D1117] dark:hover:bg-[#A5C6EE]"
                  >
                    {effectiveSessionSize > 0
                      ? `Iniciar (${effectiveSessionSize} preguntas)`
                      : 'Sin preguntas con este filtro'}
                    {effectiveSessionSize > 0 && <ArrowRight className="h-4 w-4" />}
                  </button>
                </>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => jsonInputRef.current?.click()}
                    className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#1B3B5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142D4A] dark:bg-[#8AB4E8] dark:text-[#0D1117]"
                  >
                    <FolderOpen className="h-4 w-4" />
                    Cargar bancos JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleLaunchDemo}
                    className="inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:border-[#1B3B5F] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    Probar muestra
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {uploadMsg && (
                <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400">{uploadMsg}</p>
              )}

              <input
                ref={jsonInputRef}
                type="file"
                multiple
                accept=".json,application/json"
                className="hidden"
                onChange={(ev) => handleQuickJsonUpload(ev.target.files)}
              />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
