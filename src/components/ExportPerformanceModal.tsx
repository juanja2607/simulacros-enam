import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, FileText, X } from 'lucide-react';
import {
  buildPerformanceReport,
  downloadMarkdownReport,
} from '../lib/performanceExport';
import { LoadedBanksMap } from '../lib/storage';
import { ExamStore, ThematicStatsStore } from '../types';

interface ExportPerformanceModalProps {
  examStore: ExamStore;
  thematicStore: ThematicStatsStore;
  banks: LoadedBanksMap;
  targetExam?: string;
  onClose: () => void;
}

export const ExportPerformanceModal: React.FC<ExportPerformanceModalProps> = ({
  examStore,
  thematicStore,
  banks,
  targetExam,
  onClose,
}) => {
  const [includeQuestionDetails, setIncludeQuestionDetails] = useState(true);
  const [includePersonalNotes, setIncludePersonalNotes] = useState(true);
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [copyFallback, setCopyFallback] = useState(false);

  const report = useMemo(
    () =>
      buildPerformanceReport(examStore, thematicStore, banks, {
        includeQuestionDetails,
        includePersonalNotes,
        targetExam,
      }),
    [examStore, thematicStore, banks, includeQuestionDetails, includePersonalNotes, targetExam],
  );

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleDownload = () => {
    downloadMarkdownReport(report.markdown, report.filename);
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 2600);
  };

  const handleCopy = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(report.markdown).then(
        () => {
          setCopyFallback(false);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2600);
        },
        () => {
          setCopyFallback(true);
        },
      );
    } else {
      setCopyFallback(true);
    }
  };

  const { summary } = report;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-ai-modal-title"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#141922]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1B3B5F]/10 text-[#1B3B5F] dark:bg-[#8AB4E8]/15 dark:text-[#8AB4E8]">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="export-ai-modal-title"
                className="font-editorial text-lg font-semibold text-slate-900 dark:text-slate-100"
              >
                Exportar desempeño para IA
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Documento ligero (.md) listo para adjuntar o pegar en Gemini
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Metrics Snapshot */}
        <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
          <div className="bg-slate-50/80 px-3 py-2.5 dark:bg-[#0D1117]">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Revisadas</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {summary.totalReviewed}
            </p>
          </div>
          <div className="bg-slate-50/80 px-3 py-2.5 dark:bg-[#0D1117]">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Errores</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-red-700 dark:text-red-400">
              {summary.errorsCount}
            </p>
          </div>
          <div className="bg-slate-50/80 px-3 py-2.5 dark:bg-[#0D1117]">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Aciertos en duda</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-amber-700 dark:text-amber-400">
              {summary.doubtfulCorrectCount}
            </p>
          </div>
          <div className="bg-slate-50/80 px-3 py-2.5 dark:bg-[#0D1117]">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Tamaño aprox.</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              ~{summary.estimatedKb} KB
            </p>
          </div>
        </div>

        {/* Included sections overview */}
        <div className="mt-4 rounded-lg border border-slate-200/80 bg-slate-50/60 px-3.5 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300">
          <p className="font-semibold text-slate-800 dark:text-slate-200">
            Qué incluye el informe:
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            <li>Prompt guía para que la IA detecte patrones de error y arme tu plan de estudio.</li>
            <li>Desempeño por macroáreas y las 10 especialidades ASPEFAM ordenadas por prioridad.</li>
            <li>
              Historial de {summary.doneExamsCount} simulacro{summary.doneExamsCount === 1 ? '' : 's'} (notas, calibración de dudas y cambios de clave)
              {summary.thematicSessionsCount > 0
                ? ` y ${summary.thematicSessionsCount} repaso${summary.thematicSessionsCount === 1 ? '' : 's'} por temas.`
                : '.'}
            </li>
          </ul>
        </div>

        {/* Options */}
        <div className="mt-4 space-y-2.5">
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 px-3.5 py-2.5 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40">
            <input
              type="checkbox"
              checked={includeQuestionDetails}
              onChange={(ev) => setIncludeQuestionDetails(ev.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1B3B5F] focus:ring-[#1B3B5F] dark:border-slate-700"
            />
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                Incluir detalle de preguntas débiles ({summary.errorsCount} errores, {summary.reinforcingCount} en refuerzo/duda
                {summary.blanksCount > 0 ? `, ${summary.blanksCount} en blanco` : ''})
              </span>
              <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
                Incluye enunciado resumido, tu alternativa marcada y la clave correcta para que la IA identifique subtemas exactos.
              </span>
            </span>
          </label>

          {summary.notesCount > 0 && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 px-3.5 py-2.5 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40">
              <input
                type="checkbox"
                checked={includePersonalNotes}
                onChange={(ev) => setIncludePersonalNotes(ev.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1B3B5F] focus:ring-[#1B3B5F] dark:border-slate-700"
              />
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Incluir mis notas personales ({summary.notesCount})
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
                  Agrega tus apuntes guardados en preguntas revisadas para dar más contexto.
                </span>
              </span>
            </label>
          )}
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#1B3B5F] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#142D4A] dark:bg-[#8AB4E8] dark:text-[#0D1117] dark:hover:bg-[#75A4E0]"
          >
            {downloaded ? <Check className="h-4 w-4" /> : <Download className="h-4 w-4" />}
            {downloaded ? 'Archivo descargado' : 'Descargar informe (.md)'}
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-transparent dark:text-slate-200 dark:hover:bg-slate-800/60"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copiado' : 'Copiar texto'}
          </button>
        </div>

        {copyFallback && (
          <div className="mt-3">
            <p className="mb-1 text-[11px] text-slate-500 dark:text-slate-400">
              Selecciona y copia el informe directamente desde aquí:
            </p>
            <textarea
              readOnly
              value={report.markdown}
              rows={5}
              onFocus={(ev) => ev.currentTarget.select()}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-[#0D1117] dark:text-slate-300"
            />
          </div>
        )}

        <p className="mt-4 text-[11px] text-slate-400 dark:text-slate-500">
          Privacidad: el archivo no incluye tu correo ni datos personales de tu cuenta.
        </p>
      </div>
    </div>
  );
};
