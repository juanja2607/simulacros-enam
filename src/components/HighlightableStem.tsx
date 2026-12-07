import React, { useCallback, useMemo, useRef } from 'react';
import { Eraser, Highlighter } from 'lucide-react';

export interface HighlightRange {
  start: number;
  end: number;
}

export type StemHighlightsMap = Record<string, HighlightRange[]>;

interface CaretPositionLike {
  offsetNode: Node;
  offset: number;
}

interface CaretLookupDoc {
  caretPositionFromPoint?: (x: number, y: number) => CaretPositionLike | null;
  caretRangeFromPoint?: (x: number, y: number) => Range | null;
}

/* ---------- Pure range helpers ---------- */

export function normalizeRanges(ranges: HighlightRange[], maxLen?: number): HighlightRange[] {
  const cleaned = ranges
    .map((r) => ({
      start: Math.max(0, Math.floor(r.start)),
      end: maxLen !== undefined ? Math.min(maxLen, Math.floor(r.end)) : Math.floor(r.end),
    }))
    .filter((r) => r.end > r.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: HighlightRange[] = [];
  for (const r of cleaned) {
    const prev = merged[merged.length - 1];
    if (prev && r.start <= prev.end) {
      prev.end = Math.max(prev.end, r.end);
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}

export function addHighlightRange(
  ranges: HighlightRange[],
  added: HighlightRange,
  maxLen: number,
): HighlightRange[] {
  return normalizeRanges([...ranges, added], maxLen);
}

export function removeHighlightRange(
  ranges: HighlightRange[],
  cut: HighlightRange,
): HighlightRange[] {
  const out: HighlightRange[] = [];
  for (const r of ranges) {
    if (r.end <= cut.start || r.start >= cut.end) {
      out.push(r);
    } else {
      if (r.start < cut.start) out.push({ start: r.start, end: cut.start });
      if (r.end > cut.end) out.push({ start: cut.end, end: r.end });
    }
  }
  return out;
}

export function isRangeFullyHighlighted(
  ranges: HighlightRange[],
  target: HighlightRange,
): boolean {
  return ranges.some((r) => r.start <= target.start && r.end >= target.end);
}

/* ---------- Session-only local storage helpers (never synced to cloud) ---------- */

export function loadSessionHighlights(storageKey: string): StemHighlightsMap {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as StemHighlightsMap;
  } catch {
    return {};
  }
}

export function saveSessionHighlights(storageKey: string, map: StemHighlightsMap): void {
  try {
    if (Object.keys(map).length === 0) {
      window.sessionStorage.removeItem(storageKey);
    } else {
      window.sessionStorage.setItem(storageKey, JSON.stringify(map));
    }
  } catch {
    // Ignore sessionStorage quota/privacy errors; highlights remain in memory for the session
  }
}

export function clearSessionHighlights(storageKey: string): void {
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch {
    // ignore
  }
}

export function pruneOtherSessionHighlights(prefix: string, keepKey: string): void {
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(prefix) && k !== keepKey) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      window.sessionStorage.removeItem(k);
    }
  } catch {
    // ignore
  }
}

/* ---------- Word boundary detection for clinical Spanish stems ---------- */

const LEADING_TRIM_RE = /^[([{"'«¿¡\s]+/;
const TRAILING_TRIM_RE = /[.,;:!?)\]}"'»\s]+$/;

function findWordBoundsAt(text: string, rawOffset: number): HighlightRange | null {
  if (!text.length) return null;
  let idx = Math.max(0, Math.min(text.length - 1, rawOffset));

  // If the caret landed right after a word (e.g. clicking the right edge of a word or trailing comma)
  if (/\s/.test(text[idx])) {
    if (idx > 0 && !/\s/.test(text[idx - 1])) {
      idx = idx - 1;
    } else {
      return null;
    }
  }

  let start = idx;
  let end = idx + 1;
  while (start > 0 && !/\s/.test(text[start - 1])) start--;
  while (end < text.length && !/\s/.test(text[end])) end++;

  const token = text.slice(start, end);
  const leadMatch = token.match(LEADING_TRIM_RE);
  if (leadMatch) start += leadMatch[0].length;
  const trailMatch = token.match(TRAILING_TRIM_RE);
  if (trailMatch) end -= trailMatch[0].length;

  if (end <= start) return null;
  return { start, end };
}

function getGlobalOffset(
  container: HTMLElement,
  node: Node,
  offset: number,
  textLen: number,
): number | null {
  if (node === container) {
    if (offset >= container.childNodes.length) return textLen;
    const child = container.childNodes[offset] as HTMLElement | undefined;
    const segStart = child?.dataset?.segStart;
    return segStart !== undefined ? Number(segStart) : 0;
  }

  if (node.nodeType === Node.TEXT_NODE) {
    const parent = node.parentElement;
    if (!parent || !container.contains(parent)) return null;
    const segStart = parent.dataset.segStart;
    if (segStart === undefined) return null;
    return Math.min(textLen, Number(segStart) + offset);
  }

  if (node.nodeType === Node.ELEMENT_NODE) {
    const el = node as HTMLElement;
    if (!container.contains(el)) return null;
    const segStart = el.dataset.segStart;
    if (segStart !== undefined) {
      const base = Number(segStart);
      return offset > 0 ? Math.min(textLen, base + (el.textContent?.length || 0)) : base;
    }
  }

  return null;
}

function resolveBoundaryOffset(
  container: HTMLElement,
  node: Node,
  offset: number,
  textLen: number,
  edge: 'start' | 'end',
): number | null {
  if (container.contains(node)) {
    return getGlobalOffset(container, node, offset, textLen);
  }
  const pos = container.compareDocumentPosition(node);
  if (edge === 'start') {
    if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 0;
    return null;
  } else {
    if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return textLen;
    return null;
  }
}

/* ---------- Highlighter Toggle Switch ---------- */

interface HighlighterSwitchProps {
  enabled: boolean;
  onToggle: () => void;
  hasHighlights: boolean;
  onClear: () => void;
}

export const HighlighterSwitch: React.FC<HighlighterSwitchProps> = ({
  enabled,
  onToggle,
  hasHighlights,
  onClear,
}) => {
  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        onClick={onToggle}
        title={
          enabled
            ? 'Resaltador activo: haz clic en una palabra o arrastra sobre el enunciado (tecla H)'
            : 'Activar resaltador amarillo para el enunciado (tecla H)'
        }
        className={`inline-flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
          enabled
            ? 'border-amber-300 bg-[#FEF9C3] text-amber-950 dark:border-yellow-500/60 dark:bg-yellow-500/20 dark:text-yellow-200'
            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600'
        }`}
      >
        <Highlighter
          className={`h-3.5 w-3.5 shrink-0 ${
            enabled ? 'text-amber-600 dark:text-yellow-300' : 'text-slate-400 dark:text-slate-500'
          }`}
        />
        <span>Resaltador</span>
        <span
          aria-hidden="true"
          className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
            enabled ? 'bg-[#FACC15]' : 'bg-slate-200 dark:bg-slate-700'
          }`}
        >
          <span
            className={`inline-block h-3 w-3 rounded-full bg-white shadow-xs transition-transform ${
              enabled ? 'translate-x-3.5' : 'translate-x-0.5'
            }`}
          />
        </span>
      </button>

      {hasHighlights && (
        <button
          type="button"
          onClick={onClear}
          title="Borrar resaltado de esta pregunta"
          className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <Eraser className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Limpiar</span>
        </button>
      )}
    </div>
  );
};

/* ---------- Interactive Highlightable Stem ---------- */

interface HighlightableStemProps {
  text: string;
  ranges: HighlightRange[];
  enabled: boolean;
  onChange: (nextRanges: HighlightRange[]) => void;
  className?: string;
}

interface TextSegment {
  start: number;
  end: number;
  text: string;
  highlighted: boolean;
}

export const HighlightableStem: React.FC<HighlightableStemProps> = ({
  text,
  ranges,
  enabled,
  onChange,
  className = '',
}) => {
  const containerRef = useRef<HTMLParagraphElement>(null);
  const lastDragAtRef = useRef<number>(0);

  const normalized = useMemo(() => normalizeRanges(ranges, text.length), [ranges, text.length]);

  const segments = useMemo<TextSegment[]>(() => {
    if (!text) return [];
    const out: TextSegment[] = [];
    let cursor = 0;
    for (const r of normalized) {
      if (r.start > cursor) {
        out.push({
          start: cursor,
          end: r.start,
          text: text.slice(cursor, r.start),
          highlighted: false,
        });
      }
      out.push({
        start: r.start,
        end: r.end,
        text: text.slice(r.start, r.end),
        highlighted: true,
      });
      cursor = r.end;
    }
    if (cursor < text.length) {
      out.push({
        start: cursor,
        end: text.length,
        text: text.slice(cursor),
        highlighted: false,
      });
    }
    return out;
  }, [text, normalized]);

  const applySelectionIfAny = useCallback(() => {
    if (!enabled) return false;
    const container = containerRef.current;
    if (!container) return false;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return false;

    const range = sel.getRangeAt(0);
    // Ensure selection intersects the stem container
    if (
      !container.contains(range.startContainer) &&
      !container.contains(range.endContainer) &&
      !range.intersectsNode(container)
    ) {
      return false;
    }

    const rawStart = resolveBoundaryOffset(
      container,
      range.startContainer,
      range.startOffset,
      text.length,
      'start',
    );
    const rawEnd = resolveBoundaryOffset(
      container,
      range.endContainer,
      range.endOffset,
      text.length,
      'end',
    );

    if (rawStart === null || rawEnd === null || rawEnd <= rawStart) return false;

    // Trim accidental leading/trailing whitespace from drag selection
    let start = rawStart;
    let end = rawEnd;
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;

    sel.removeAllRanges();
    lastDragAtRef.current = Date.now();

    if (end <= start) return true;

    const target: HighlightRange = { start, end };
    if (isRangeFullyHighlighted(normalized, target)) {
      onChange(removeHighlightRange(normalized, target));
    } else {
      onChange(addHighlightRange(normalized, target, text.length));
    }
    return true;
  }, [enabled, normalized, onChange, text]);

  const handleMouseUp = useCallback(() => {
    applySelectionIfAny();
  }, [applySelectionIfAny]);

  const handleTouchEnd = useCallback(() => {
    if (!enabled) return;
    window.setTimeout(() => {
      applySelectionIfAny();
    }, 0);
  }, [applySelectionIfAny, enabled]);

  const handleClick = useCallback(
    (ev: React.MouseEvent<HTMLParagraphElement>) => {
      if (!enabled) return;
      if (Date.now() - lastDragAtRef.current < 260) return;

      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;

      const container = containerRef.current;
      if (!container) return;

      // 1. If the user clicked directly on an existing yellow highlight, remove that span
      const targetEl = ev.target as HTMLElement | null;
      const markEl = targetEl?.closest('mark[data-seg-start]') as HTMLElement | null;
      if (markEl && container.contains(markEl)) {
        const segStart = Number(markEl.dataset.segStart);
        const hit = normalized.find((r) => r.start === segStart);
        if (hit) {
          onChange(removeHighlightRange(normalized, hit));
          return;
        }
      }

      // 2. Otherwise determine exact clicked character offset and highlight that word
      const doc = document as unknown as CaretLookupDoc;
      let caretNode: Node | null = null;
      let caretOffset = 0;

      if (typeof doc.caretPositionFromPoint === 'function') {
        const pos = doc.caretPositionFromPoint(ev.clientX, ev.clientY);
        if (pos) {
          caretNode = pos.offsetNode;
          caretOffset = pos.offset;
        }
      } else if (typeof doc.caretRangeFromPoint === 'function') {
        const rng = doc.caretRangeFromPoint(ev.clientX, ev.clientY);
        if (rng) {
          caretNode = rng.startContainer;
          caretOffset = rng.startOffset;
        }
      }

      if (!caretNode || !container.contains(caretNode)) return;
      const charIdx = getGlobalOffset(container, caretNode, caretOffset, text.length);
      if (charIdx === null) return;

      const existing = normalized.find((r) => r.start <= charIdx && charIdx < r.end);
      if (existing) {
        onChange(removeHighlightRange(normalized, existing));
        return;
      }

      const wordRange = findWordBoundsAt(text, charIdx);
      if (!wordRange) return;

      if (isRangeFullyHighlighted(normalized, wordRange)) {
        onChange(removeHighlightRange(normalized, wordRange));
      } else {
        onChange(addHighlightRange(normalized, wordRange, text.length));
      }
    },
    [enabled, normalized, onChange, text],
  );

  return (
    <p
      ref={containerRef}
      onMouseUp={handleMouseUp}
      onTouchEnd={handleTouchEnd}
      onClick={handleClick}
      className={`${className} ${
        enabled
          ? 'cursor-text selection:bg-[#FFE838] selection:text-[#141A22] dark:selection:bg-[#FDE047] dark:selection:text-[#111827]'
          : ''
      }`}
    >
      {segments.map((seg) =>
        seg.highlighted ? (
          <mark
            key={seg.start}
            data-seg-start={seg.start}
            title={enabled ? 'Clic para quitar resaltado' : undefined}
            className={`box-decoration-clone rounded-[3px] bg-[#FFE838] px-[1px] text-[#141A22] dark:bg-[#FDE047] dark:text-[#111827] ${
              enabled ? 'cursor-pointer transition-colors hover:bg-[#FFD000] dark:hover:bg-[#FACC15]' : ''
            }`}
          >
            {seg.text}
          </mark>
        ) : (
          <span key={seg.start} data-seg-start={seg.start}>
            {seg.text}
          </span>
        ),
      )}
    </p>
  );
};
