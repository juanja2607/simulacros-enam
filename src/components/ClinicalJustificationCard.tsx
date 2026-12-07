import React from 'react';
import { BookMarked, BookOpenText } from 'lucide-react';

interface ClinicalJustificationCardProps {
  explanation: string;
  bibliography?: string[];
  isCorrect?: boolean;
  className?: string;
}

const LEAD_PREFIXES = [
  'Clave correcta',
  'Fundamento clínico',
  'Enfoque normativo y práctico',
  'Descarte de alternativas',
  'Nota sobre pregunta discutible',
  'Nota (†)',
];

function splitParagraphs(text: string): string[] {
  return String(text || '')
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

function renderFormattedParagraph(paragraph: string, idx: number) {
  const isDisputedNote =
    paragraph.startsWith('Nota (†)') || paragraph.startsWith('Nota sobre pregunta discutible');

  if (isDisputedNote) {
    const colonIdx = paragraph.indexOf(':');
    const head = colonIdx > 0 ? paragraph.slice(0, colonIdx) : 'Nota (†)';
    const rest = colonIdx > 0 ? paragraph.slice(colonIdx + 1).trim() : paragraph;
    return (
      <div
        key={idx}
        className="rounded-lg border border-amber-200/90 bg-amber-50/70 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200"
      >
        <strong className="font-semibold">{head}:</strong> {rest}
      </div>
    );
  }

  for (const prefix of LEAD_PREFIXES) {
    if (paragraph.startsWith(prefix)) {
      const colonIdx = paragraph.indexOf(':');
      if (colonIdx > 0 && colonIdx <= 65) {
        const label = paragraph.slice(0, colonIdx);
        const body = paragraph.slice(colonIdx + 1).trim();
        return (
          <p key={idx} className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
            <strong className="font-semibold text-slate-900 dark:text-slate-100">{label}:</strong>{' '}
            {body}
          </p>
        );
      }
    }
  }

  return (
    <p key={idx} className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
      {paragraph}
    </p>
  );
}

export const ClinicalJustificationCard: React.FC<ClinicalJustificationCardProps> = ({
  explanation,
  bibliography,
  className = '',
}) => {
  const paragraphs = splitParagraphs(explanation);
  const refs = (bibliography || []).map((r) => r.trim()).filter(Boolean);

  if (paragraphs.length === 0 && refs.length === 0) return null;

  return (
    <div
      className={`overflow-hidden rounded-xl border border-slate-200 bg-slate-50/80 dark:border-slate-700/90 dark:bg-slate-900/55 ${className}`}
    >
      {/* Division 1: Sustento clínico */}
      <div className="p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#1B3B5F] dark:text-[#8AB4E8]">
          <BookOpenText className="h-4 w-4 shrink-0" />
          <span>Sustento clínico</span>
        </div>

        <div className="mt-2.5 space-y-2.5">
          {paragraphs.map((p, idx) => renderFormattedParagraph(p, idx))}
        </div>
      </div>

      {/* Division 2: Bibliografía */}
      <div className="border-t border-slate-200 bg-white/80 px-4 py-3.5 dark:border-slate-800 dark:bg-[#141922]/85">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
          <BookMarked className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
          <span>Bibliografía de sustento</span>
        </div>

        {refs.length > 0 ? (
          <ul className="mt-2 space-y-1.5 pl-4 text-xs leading-relaxed text-slate-600 list-disc marker:text-slate-400 dark:text-slate-300 dark:marker:text-slate-600">
            {refs.map((ref, idx) => (
              <li key={idx}>{ref}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Normativa técnica vigente del MINSA Perú, guías de práctica clínica hospitalarias y textos médicos de referencia.
          </p>
        )}
      </div>
    </div>
  );
};
