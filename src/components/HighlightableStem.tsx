import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eraser, Highlighter } from 'lucide-react';
import type { HighlightRange } from '../types';

export type { HighlightRange };

export type StemHighlightsMap = Record<string, HighlightRange[]>;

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

/* ---------- Word boundary & geometric hit-testing helpers ---------- */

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

function distToRect(x: number, y: number, r: DOMRect): number {
  const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
  const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
  return dy * 1000 + dx;
}

function getCharRect(rng: Range, textNode: Text, idx: number): DOMRect | null {
  rng.setStart(textNode, idx);
  rng.setEnd(textNode, idx + 1);
  const rects = rng.getClientRects();
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (r.width > 0 || r.height > 0) return r;
  }
  return null;
}

/**
 * Resolves the character offset inside `container` at viewport coordinates `(clientX, clientY)`
 * purely via DOM Range client rects so it works identically on iOS Safari, Android Chrome,
 * and desktop browsers even when `user-select: none` is active.
 */
function findCharHitAtPoint(
  container: HTMLElement,
  clientX: number,
  clientY: number,
  clampToContainer: boolean,
): { offset: number; caret: number; minDistancePx: number } | null {
  const containerRect = container.getBoundingClientRect();
  if (containerRect.width === 0 || containerRect.height === 0) return null;

  const lookupX = clampToContainer
    ? Math.min(containerRect.right - 2, Math.max(containerRect.left + 2, clientX))
    : clientX;
  const lookupY = clampToContainer
    ? Math.min(containerRect.bottom - 4, Math.max(containerRect.top + 4, clientY))
    : clientY;

  const rng = document.createRange();
  let bestNode: Text | null = null;
  let bestSegStart = 0;
  let bestNodeScore = Infinity;

  const children = container.children;
  for (let i = 0; i < children.length; i++) {
    const el = children[i] as HTMLElement;
    const segStartRaw = el.dataset?.segStart;
    if (segStartRaw === undefined) continue;
    const textNode = el.firstChild;
    if (!textNode || textNode.nodeType !== Node.TEXT_NODE) continue;
    const len = textNode.textContent?.length || 0;
    if (len === 0) continue;

    rng.selectNodeContents(textNode);
    const rects = rng.getClientRects();
    for (let j = 0; j < rects.length; j++) {
      const r = rects[j];
      if (r.width === 0 && r.height === 0) continue;
      const score = distToRect(lookupX, lookupY, r);
      if (score < bestNodeScore) {
        bestNodeScore = score;
        bestNode = textNode as Text;
        bestSegStart = Number(segStartRaw);
      }
    }
  }

  if (!bestNode) return null;
  const len = bestNode.textContent?.length || 0;
  if (len === 0) return null;

  // Binary search in reading order (top-to-bottom, left-to-right) inside the matched text node
  let lo = 0;
  let hi = len - 1;
  while (hi - lo > 4) {
    let mid = (lo + hi) >> 1;
    let r = getCharRect(rng, bestNode, mid);
    if (!r) {
      // Skip collapsed/newline chars to find a measurable character within [lo, hi]
      let probe = mid + 1;
      while (probe <= hi && !r) {
        r = getCharRect(rng, bestNode, probe);
        if (r) mid = probe;
        probe++;
      }
      if (!r) {
        probe = mid - 1;
        while (probe >= lo && !r) {
          r = getCharRect(rng, bestNode, probe);
          if (r) mid = probe;
          probe--;
        }
      }
      if (!r) break;
    }

    if (lookupY < r.top - 2) {
      hi = Math.max(lo, mid - 1);
    } else if (lookupY > r.bottom + 2) {
      lo = Math.min(hi, mid + 1);
    } else if (lookupX < r.left) {
      hi = Math.max(lo, mid - 1);
    } else if (lookupX > r.right) {
      lo = Math.min(hi, mid + 1);
    } else {
      lo = mid;
      hi = mid;
      break;
    }
  }

  const scanStart = Math.max(0, lo - 3);
  const scanEnd = Math.min(len - 1, hi + 3);
  let bestLocal = lo;
  let bestScore = Infinity;
  let bestEuclidean = Infinity;
  let bestRect: DOMRect | null = null;

  for (let idx = scanStart; idx <= scanEnd; idx++) {
    const r = getCharRect(rng, bestNode, idx);
    if (!r) continue;
    const score = distToRect(lookupX, lookupY, r);
    const dx = lookupX < r.left ? r.left - lookupX : lookupX > r.right ? lookupX - r.right : 0;
    const dy = lookupY < r.top ? r.top - lookupY : lookupY > r.bottom ? lookupY - r.bottom : 0;
    const euclid = Math.hypot(dx, dy);
    if (score < bestScore) {
      bestScore = score;
      bestLocal = idx;
      bestEuclidean = euclid;
      bestRect = r;
    }
  }

  const offset = bestSegStart + bestLocal;
  const afterHalf = bestRect ? lookupX >= bestRect.left + bestRect.width * 0.45 : false;
  return {
    offset,
    caret: afterHalf ? offset + 1 : offset,
    minDistancePx: bestEuclidean,
  };
}

function buildPreviewRange(
  text: string,
  anchorOffset: number,
  curOffset: number,
  anchorCaret: number,
  curCaret: number,
  snapToWords: boolean,
): HighlightRange | null {
  if (snapToWords) {
    let s = Math.min(anchorOffset, curOffset);
    let e = Math.min(text.length, Math.max(anchorOffset, curOffset) + 1);
    while (s < e && /\s/.test(text[s])) s++;
    while (e > s && /\s/.test(text[e - 1])) e--;
    if (e <= s) {
      return findWordBoundsAt(text, anchorOffset);
    }
    const wStart = findWordBoundsAt(text, s);
    const wEnd = findWordBoundsAt(text, Math.max(s, e - 1));
    const snappedStart = wStart ? Math.min(s, wStart.start) : s;
    const snappedEnd = wEnd ? Math.max(e, wEnd.end) : e;
    return snappedEnd > snappedStart ? { start: snappedStart, end: snappedEnd } : null;
  }

  // Exact caret drag for mouse, trimming accidental outer whitespace
  let start = Math.min(anchorCaret, curCaret);
  let end = Math.max(anchorCaret, curCaret);
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  return end > start ? { start, end } : null;
}

function getGlobalOffsetFromNode(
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

function extractSelectionRangeFromWindow(
  container: HTMLElement,
  text: string,
): HighlightRange | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;

  const range = sel.getRangeAt(0);
  if (
    !container.contains(range.startContainer) &&
    !container.contains(range.endContainer) &&
    !range.intersectsNode(container)
  ) {
    return null;
  }

  const rawStart = container.contains(range.startContainer)
    ? getGlobalOffsetFromNode(container, range.startContainer, range.startOffset, text.length)
    : (container.compareDocumentPosition(range.startContainer) & Node.DOCUMENT_POSITION_PRECEDING)
      ? 0
      : null;

  const rawEnd = container.contains(range.endContainer)
    ? getGlobalOffsetFromNode(container, range.endContainer, range.endOffset, text.length)
    : (container.compareDocumentPosition(range.endContainer) & Node.DOCUMENT_POSITION_FOLLOWING)
      ? text.length
      : null;

  sel.removeAllRanges();
  if (rawStart === null || rawEnd === null || rawEnd <= rawStart) return null;

  let start = rawStart;
  let end = rawEnd;
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  return end > start ? { start, end } : null;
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
            ? 'Resaltador activo: toca una palabra o desliza sobre el enunciado para resaltar (tecla H)'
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

interface ActiveGesture {
  kind: 'touch' | 'pointer';
  id: number;
  isTouchLike: boolean;
  startX: number;
  startY: number;
  anchorOffset: number;
  anchorCaret: number;
  anchorDistancePx: number;
  moved: boolean;
  preview: HighlightRange | null;
}

export const HighlightableStem: React.FC<HighlightableStemProps> = ({
  text,
  ranges,
  enabled,
  onChange,
  className = '',
}) => {
  const containerRef = useRef<HTMLParagraphElement>(null);
  const gestureRef = useRef<ActiveGesture | null>(null);
  const [previewRange, setPreviewRange] = useState<HighlightRange | null>(null);

  useEffect(() => {
    gestureRef.current = null;
    setPreviewRange(null);
  }, [enabled, text]);

  const normalized = useMemo(() => normalizeRanges(ranges, text.length), [ranges, text.length]);

  const displayRanges = useMemo(() => {
    if (!previewRange || previewRange.end <= previewRange.start) return normalized;
    return isRangeFullyHighlighted(normalized, previewRange)
      ? removeHighlightRange(normalized, previewRange)
      : addHighlightRange(normalized, previewRange, text.length);
  }, [normalized, previewRange, text.length]);

  const segments = useMemo<TextSegment[]>(() => {
    if (!text) return [];
    const out: TextSegment[] = [];
    let cursor = 0;
    for (const r of displayRanges) {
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
  }, [text, displayRanges]);

  const commitRange = useCallback(
    (target: HighlightRange) => {
      if (target.end <= target.start) return;
      if (isRangeFullyHighlighted(normalized, target)) {
        onChange(removeHighlightRange(normalized, target));
      } else {
        onChange(addHighlightRange(normalized, target, text.length));
      }
    },
    [normalized, onChange, text.length],
  );

  const finalizeTapOrDrag = useCallback(
    (
      gesture: ActiveGesture,
      clientX: number,
      clientY: number,
      isCancel: boolean,
    ) => {
      const container = containerRef.current;
      if (!enabled || !container) return;

      // Also support any native Selection range if present (extract & clear immediately)
      const windowRange = extractSelectionRangeFromWindow(container, text);
      if (windowRange) {
        commitRange(windowRange);
        return;
      }

      if (gesture.moved && gesture.preview && gesture.preview.end > gesture.preview.start) {
        commitRange(gesture.preview);
        return;
      }

      if (isCancel) return;

      // Single tap / click: toggle clicked existing highlighted span or highlight tapped word
      if (gesture.anchorDistancePx > 16) return;

      const hitEl = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
      const highlightEl = hitEl?.closest('span[data-highlighted="true"]') as HTMLElement | null;
      if (highlightEl && container.contains(highlightEl)) {
        const segStart = Number(highlightEl.dataset.segStart);
        const hit = normalized.find((r) => r.start === segStart);
        if (hit) {
          onChange(removeHighlightRange(normalized, hit));
          return;
        }
      }

      const existing = normalized.find(
        (r) => r.start <= gesture.anchorOffset && gesture.anchorOffset < r.end,
      );
      if (existing) {
        onChange(removeHighlightRange(normalized, existing));
        return;
      }

      const wordRange = findWordBoundsAt(text, gesture.anchorOffset);
      if (wordRange) {
        commitRange(wordRange);
      }
    },
    [commitRange, enabled, normalized, onChange, text],
  );

  /* ---------- Mobile Touch Handlers (onTouchStart / onTouchMove / onTouchEnd) ---------- */

  const handleTouchStart = useCallback(
    (ev: React.TouchEvent<HTMLParagraphElement>) => {
      if (!enabled) return;
      const touch = ev.touches[0];
      const container = containerRef.current;
      if (!touch || !container) return;

      const hit = findCharHitAtPoint(container, touch.clientX, touch.clientY, true);
      if (!hit) return;

      gestureRef.current = {
        kind: 'touch',
        id: touch.identifier,
        isTouchLike: true,
        startX: touch.clientX,
        startY: touch.clientY,
        anchorOffset: hit.offset,
        anchorCaret: hit.caret,
        anchorDistancePx: hit.minDistancePx,
        moved: false,
        preview: null,
      };
    },
    [enabled],
  );

  const handleTouchMove = useCallback(
    (ev: React.TouchEvent<HTMLParagraphElement>) => {
      const gesture = gestureRef.current;
      if (!enabled || !gesture || gesture.kind !== 'touch') return;
      const container = containerRef.current;
      if (!container) return;

      let touch: React.Touch | null = null;
      for (let i = 0; i < ev.touches.length; i++) {
        if (ev.touches[i].identifier === gesture.id) {
          touch = ev.touches[i];
          break;
        }
      }
      if (!touch) return;

      const dist = Math.hypot(touch.clientX - gesture.startX, touch.clientY - gesture.startY);
      if (!gesture.moved && dist < 7) return;
      gesture.moved = true;

      const hit = findCharHitAtPoint(container, touch.clientX, touch.clientY, true);
      if (!hit) return;

      const nextPreview = buildPreviewRange(
        text,
        gesture.anchorOffset,
        hit.offset,
        gesture.anchorCaret,
        hit.caret,
        true,
      );
      const prev = gesture.preview;
      if (prev?.start !== nextPreview?.start || prev?.end !== nextPreview?.end) {
        gesture.preview = nextPreview;
        setPreviewRange(nextPreview);
      }
    },
    [enabled, text],
  );

  const finishTouchInteraction = useCallback(
    (ev: React.TouchEvent<HTMLParagraphElement>, isCancel: boolean) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.kind !== 'touch') return;

      let touch: React.Touch | null = null;
      for (let i = 0; i < ev.changedTouches.length; i++) {
        if (ev.changedTouches[i].identifier === gesture.id) {
          touch = ev.changedTouches[i];
          break;
        }
      }
      if (!touch) return;

      gestureRef.current = null;
      setPreviewRange(null);
      finalizeTapOrDrag(gesture, touch.clientX, touch.clientY, isCancel);
    },
    [finalizeTapOrDrag],
  );

  /* ---------- Desktop Mouse / Pen Handlers ---------- */

  const handlePointerDown = useCallback(
    (ev: React.PointerEvent<HTMLParagraphElement>) => {
      if (!enabled || !ev.isPrimary || ev.pointerType === 'touch') return;
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      const container = containerRef.current;
      if (!container) return;

      const hit = findCharHitAtPoint(container, ev.clientX, ev.clientY, true);
      if (!hit) return;

      try {
        container.setPointerCapture(ev.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }

      gestureRef.current = {
        kind: 'pointer',
        id: ev.pointerId,
        isTouchLike: ev.pointerType !== 'mouse',
        startX: ev.clientX,
        startY: ev.clientY,
        anchorOffset: hit.offset,
        anchorCaret: hit.caret,
        anchorDistancePx: hit.minDistancePx,
        moved: false,
        preview: null,
      };
    },
    [enabled],
  );

  const handlePointerMove = useCallback(
    (ev: React.PointerEvent<HTMLParagraphElement>) => {
      const gesture = gestureRef.current;
      if (
        !enabled ||
        !gesture ||
        gesture.kind !== 'pointer' ||
        gesture.id !== ev.pointerId ||
        ev.pointerType === 'touch'
      ) {
        return;
      }
      const container = containerRef.current;
      if (!container) return;

      const dist = Math.hypot(ev.clientX - gesture.startX, ev.clientY - gesture.startY);
      const threshold = gesture.isTouchLike ? 7 : 4;
      if (!gesture.moved && dist < threshold) return;
      gesture.moved = true;

      const hit = findCharHitAtPoint(container, ev.clientX, ev.clientY, true);
      if (!hit) return;

      const nextPreview = buildPreviewRange(
        text,
        gesture.anchorOffset,
        hit.offset,
        gesture.anchorCaret,
        hit.caret,
        gesture.isTouchLike,
      );
      const prev = gesture.preview;
      if (prev?.start !== nextPreview?.start || prev?.end !== nextPreview?.end) {
        gesture.preview = nextPreview;
        setPreviewRange(nextPreview);
      }
    },
    [enabled, text],
  );

  const finishPointerInteraction = useCallback(
    (ev: React.PointerEvent<HTMLParagraphElement>, isCancel: boolean) => {
      const gesture = gestureRef.current;
      if (
        !gesture ||
        gesture.kind !== 'pointer' ||
        gesture.id !== ev.pointerId ||
        ev.pointerType === 'touch'
      ) {
        return;
      }
      gestureRef.current = null;
      setPreviewRange(null);

      const container = containerRef.current;
      if (container) {
        try {
          if (container.hasPointerCapture(ev.pointerId)) {
            container.releasePointerCapture(ev.pointerId);
          }
        } catch {
          // ignore
        }
      }

      finalizeTapOrDrag(gesture, ev.clientX, ev.clientY, isCancel);
    },
    [finalizeTapOrDrag],
  );

  return (
    <p
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={(ev) => finishTouchInteraction(ev, false)}
      onTouchCancel={(ev) => finishTouchInteraction(ev, true)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(ev) => finishPointerInteraction(ev, false)}
      onPointerCancel={(ev) => finishPointerInteraction(ev, true)}
      onContextMenu={enabled ? (ev) => ev.preventDefault() : undefined}
      className={`${className} ${
        enabled
          ? 'cursor-text touch-none select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] [-webkit-user-select:none]'
          : ''
      }`}
    >
      {segments.map((seg) =>
        seg.highlighted ? (
          <span
            key={seg.start}
            data-seg-start={seg.start}
            data-highlighted="true"
            title={enabled ? 'Toca o haz clic para quitar resaltado' : undefined}
            className={`box-decoration-clone rounded-[3px] bg-yellow-200 px-[1px] text-slate-900 dark:bg-yellow-400/90 dark:text-slate-950 ${
              enabled ? 'cursor-pointer transition-colors hover:bg-yellow-300 dark:hover:bg-yellow-300' : ''
            }`}
          >
            {seg.text}
          </span>
        ) : (
          <span key={seg.start} data-seg-start={seg.start}>
            {seg.text}
          </span>
        ),
      )}
    </p>
  );
};
