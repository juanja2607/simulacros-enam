import React, { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { EXAMS, LIMIT, N } from '../data/exams';
import { clock, counts, dec, elapsed, gradeExam, hasAutoKey } from '../lib/grading';
import { LoadedBanksMap } from '../lib/storage';
import { ExamMeta, ExamStore } from '../types';

interface SimulacrosListProps {
  examStore: ExamStore;
  banks: LoadedBanksMap;
  onOpenExam: (id: string) => void;
}

type PeriodFilter = 'all' | '2025-2026' | '2023-2024' | '2020-2022' | 'active';

export const SimulacrosList: React.FC<SimulacrosListProps> = ({
  examStore,
  banks,
  onOpenExam,
}) => {
  const [filter, setFilter] = useState<PeriodFilter>('all');
  const [query, setQuery] = useState('');

  const filteredExams = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXAMS.filter((e) => {
      if (filter === '2025-2026' && e.year < 2025) return false;
      if (filter === '2023-2024' && (e.year < 2023 || e.year > 2024)) return false;
      if (filter === '2020-2022' && e.year > 2022) return false;
      if (filter === 'active') {
        const r = examStore.ex[e.id];
        if (!r || (!r.done && !r.since && !r.used && counts(r).ans === 0)) return false;
      }
      if (q) {
        const hay = `${e.fecha} ${e.tipo} ${e.nombre}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filter, query, examStore]);

  const getRowSummary = (e: ExamMeta) => {
    const r = examStore.ex[e.id];
    if (!r) return { txt: 'Sin empezar', pct: 0, state: 'idle' as const, btn: 'Rendir' };
    const c = counts(r);
    const g = gradeExam(r, e.id);
    if (r.done) {
      return g
        ? {
            txt: `${g.ok}/${g.valid} · Nota ${dec(g.nota, 2)}`,
            pct: g.pct,
            state: 'done' as const,
            btn: 'Revisar',
          }
        : {
            txt: `${c.ans} respondidas`,
            pct: (c.ans / N) * 100,
            state: 'done' as const,
            btn: 'Ver hoja',
          };
    }
    if (c.ans || r.used || r.since) {
      const rem = LIMIT - elapsed(r);
      const t = r.since
        ? rem > 0
          ? clock(rem)
          : 'tiempo cumplido'
        : r.used
          ? 'pausado'
          : '';
      return {
        txt: `${c.ans}/${N}${t ? ` · ${t}` : ''}`,
        pct: (c.ans / N) * 100,
        state: 'run' as const,
        btn: 'Seguir',
      };
    }
    return { txt: 'Sin empezar', pct: 0, state: 'idle' as const, btn: 'Rendir' };
  };

  const tabs: { id: PeriodFilter; label: string }[] = [
    { id: 'all', label: `Todos (${EXAMS.length})` },
    { id: '2025-2026', label: '2025–2026' },
    { id: '2023-2024', label: '2023–2024' },
    { id: '2020-2022', label: '2020–2022' },
    { id: 'active', label: 'Mi avance' },
  ];

  return (
    <div className="mx-auto max-w-[1040px] px-4 py-7 sm:px-6 lg:py-9">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-50">
            Simulacros ENAM
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            180 preguntas · 3 horas
          </p>
        </div>

        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(ev) => setQuery(ev.target.value)}
            placeholder="Buscar año o tipo…"
            aria-label="Buscar simulacro"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1B3B5F] focus:outline-none dark:border-slate-700 dark:bg-[#141922] dark:text-slate-100 dark:focus:border-[#8AB4E8]"
          />
        </div>
      </div>

      {/* Period Filter */}
      <div className="mt-5 flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/70">
        {tabs.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#141922] dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Exam List */}
      <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#141922]">
        {filteredExams.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No se encontraron simulacros.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredExams.map((e) => {
              const s = getRowSummary(e);
              const hasLoadedBank = !!banks[e.id];

              const metaParts: string[] = [];
              if (hasLoadedBank) metaParts.push('Modo 1×1 y explicación');
              else if (hasAutoKey(e.id)) metaParts.push('Banco 1×1 pendiente · Clave automática');
              else metaParts.push('Banco 1×1 pendiente');

              return (
                <div
                  key={e.id}
                  className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50/70 sm:px-5 md:flex-row md:items-center md:justify-between md:gap-6 dark:hover:bg-slate-800/30"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <span className="font-mono text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                        {e.fecha}
                      </span>
                      <h2 className="font-sans text-sm font-semibold text-slate-900 sm:text-base dark:text-slate-100">
                        {e.tipo}
                      </h2>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {metaParts.join(' · ')}
                    </p>
                  </div>

                  {/* Progress */}
                  <div className="w-full md:w-48">
                    <p
                      className={`font-mono text-xs tabular-nums ${
                        s.state === 'idle'
                          ? 'text-slate-400 dark:text-slate-500'
                          : 'font-medium text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {s.txt}
                    </p>
                    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all ${
                          s.state === 'done'
                            ? 'bg-emerald-600 dark:bg-emerald-400'
                            : 'bg-[#1B3B5F] dark:bg-[#8AB4E8]'
                        }`}
                        style={{ width: `${Math.min(100, s.pct).toFixed(1)}%` }}
                      />
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex shrink-0 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenExam(e.id)}
                      className={`inline-flex h-9 min-w-[96px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                        s.state === 'done'
                          ? 'border border-slate-300 bg-white text-slate-800 hover:border-[#1B3B5F] hover:text-[#1B3B5F] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                          : 'bg-[#1B3B5F] text-white hover:bg-[#142D4A] dark:bg-[#8AB4E8] dark:text-[#0D1117]'
                      }`}
                    >
                      {s.btn}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
