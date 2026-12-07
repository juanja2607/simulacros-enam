import { CLAVES, DEMO_QUESTIONS, EXAMS, EXAMS_BY_ID, N } from '../data/exams';
import {
  AreaCode,
  ExamRecord,
  ExamStore,
  GradeResult,
  OptionLetter,
  ThematicConfig,
  ThematicQuestionItem,
  ThematicStatsStore,
} from '../types';
import { LoadedBanksMap } from './storage';
import { buildUnifiedMasteryMap } from './mastery';

export const pad = (n: number) => String(n).padStart(2, '0');

export function elapsed(r: ExamRecord): number {
  return r.used + (r.since ? Math.max(0, Date.now() - r.since) : 0);
}

export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(s / 3600) + ':' + pad(Math.floor((s % 3600) / 60)) + ':' + pad(s % 60);
}

export function dur(ms: number): string {
  const m = Math.round(ms / 60000);
  const h = Math.floor(m / 60);
  return h ? `${h} h ${m % 60} min` : `${m} min`;
}

export const dec = (x: number, d: number) => x.toFixed(d).replace('.', ',');

export function day(ts: number): string {
  const d = new Date(ts);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export const putChar = (s: string, i: number, c: string) => s.slice(0, i) + c + s.slice(i + 1);
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function counts(r: ExamRecord) {
  let ans = 0;
  let dud = 0;
  for (let i = 0; i < N; i++) {
    if (r.a[i] !== '-') ans++;
    if (r.f[i] === '1') dud++;
  }
  return { ans, dud, blank: N - ans };
}

export const hasAutoKey = (id: string) => !!CLAVES[id];

export function gradeExam(r: ExamRecord, id: string): GradeResult | null {
  const auto = !r.key && !!r.done && hasAutoKey(id);
  const key = r.key || (auto ? CLAVES[id].k : '');
  if (!key) return null;
  const disc = auto ? CLAVES[id].d || {} : {};
  let ok = 0;
  let valid = 0;
  let dudOk = 0;
  let dudN = 0;
  const bad: number[] = [];
  const blank: number[] = [];
  const alt: number[] = [];

  for (let i = 0; i < N; i++) {
    const k = key[i];
    if (k === 'X') continue;
    valid++;
    const a = r.a[i];
    if (r.f[i] === '1') {
      dudN++;
      if (a === k) dudOk++;
    }
    if (a === k) {
      ok++;
    } else if (a === '-') {
      blank.push(i);
    } else {
      bad.push(i);
      if (disc[i + 1] && disc[i + 1].indexOf(a) >= 0) alt.push(i);
    }
  }

  let w2r = 0;
  let r2w = 0;
  let w2w = 0;
  if (Array.isArray(r.chg) && r.chg.length) {
    for (const ch of r.chg) {
      const k = key[ch.i];
      if (!k || k === 'X') continue;
      if (ch.from !== k && ch.to === k) w2r++;
      else if (ch.from === k && ch.to !== k) r2w++;
      else if (ch.from !== k && ch.to !== k) w2w++;
    }
  }

  return {
    key,
    auto,
    disc,
    est: auto ? CLAVES[id].est : '',
    ok,
    valid,
    bad,
    blank,
    alt,
    dudOk,
    dudN,
    anul: N - valid,
    nota: valid ? (ok / valid) * 20 : 0,
    pct: valid ? (ok / valid) * 100 : 0,
    chg: { w2r, r2w, w2w, tot: w2r + r2w + w2w },
  };
}

export function discOf(g: GradeResult | null, i: number): string | null {
  return g && g.auto && i + 1 in g.disc ? g.disc[i + 1] : null;
}

export function answersText(examId: string, r: ExamRecord, onlyBad: boolean): string {
  const e = EXAMS_BY_ID[examId];
  const g = gradeExam(r, examId);
  const el = elapsed(r);
  if (onlyBad && g) {
    const lines = [`${e.nombre} — Preguntas falladas (${g.bad.length}):`];
    for (const i of g.bad) {
      const dz = discOf(g, i) !== null ? ' († discutible)' : '';
      const ex = r.exp && r.exp[i] ? ` | Nota: ${r.exp[i]}` : '';
      lines.push(`P${i + 1}: marqué ${r.a[i]} → clave ${g.key[i]}${dz}${ex}`);
    }
    return lines.join('\n');
  }
  const grp = r.a.replace(/-/g, '?').match(/.{10}/g) || [];
  const lines = [e.nombre, 'Respuestas (? = en blanco):'];
  for (let j = 0; j < grp.length; j += 6) lines.push(grp.slice(j, j + 6).join(' '));
  const d: number[] = [];
  for (let i = 0; i < N; i++) if (r.f[i] === '1') d.push(i + 1);
  if (d.length) lines.push('Dudosas: ' + d.join(', '));
  if (el >= 1000) lines.push('Tiempo: ' + dur(el));
  if (g) lines.push(`Aciertos: ${g.ok}/${g.valid} (nota aprox. ${dec(g.nota, 2)})`);
  return lines.join('\n');
}

/* ---------- Thematic Review Pool Builder ---------- */

export function collectAllCatalogedQuestions(
  banks: LoadedBanksMap,
  useDemo = false,
): ThematicQuestionItem[] {
  if (useDemo) {
    return Object.entries(DEMO_QUESTIONS).map(([qKey, q]) => {
      const qNum = Number(qKey);
      return {
        uid: `demo:${qNum}`,
        examId: 'demo',
        examName: 'Banco de muestra ENAM',
        examFecha: 'Demo',
        qNum,
        qIdx: qNum - 1,
        stem: q.q,
        options: q.o,
        area: q.a,
        explanation: q.e,
        bibliography: q.b,
        img: q.img,
        correctKey: (q.k || 'A') as OptionLetter,
        disputed: null,
      };
    });
  }

  const items: ThematicQuestionItem[] = [];
  for (const exam of EXAMS) {
    const bank = banks[exam.id];
    if (!bank) continue;
    const clave = CLAVES[exam.id];
    for (let qNum = 1; qNum <= N; qNum++) {
      const q = bank[String(qNum)];
      if (!q || !q.a || !q.q) continue;
      const qIdx = qNum - 1;
      const keyChar = (q.k || clave?.k?.[qIdx] || 'X') as OptionLetter | 'X';
      const disputed = clave?.d && qNum in clave.d ? clave.d[qNum] : null;
      items.push({
        uid: `${exam.id}:${qNum}`,
        examId: exam.id,
        examName: exam.nombre,
        examFecha: exam.fecha,
        qNum,
        qIdx,
        stem: q.q,
        options: q.o,
        area: q.a,
        explanation: q.e || '',
        bibliography: q.b,
        img: q.img,
        correctKey: keyChar,
        disputed,
      });
    }
  }
  return items;
}

export function filterThematicPool(
  allItems: ThematicQuestionItem[],
  config: ThematicConfig,
  examStore: ExamStore,
  thematicStore: ThematicStatsStore,
  banks: LoadedBanksMap = {},
): ThematicQuestionItem[] {
  const areaSet = new Set<AreaCode>(config.areas);
  const examSet = config.examIds.length > 0 ? new Set<string>(config.examIds) : null;
  const masteryMap =
    config.status !== 'all' && !config.isDemo
      ? buildUnifiedMasteryMap(examStore, thematicStore, banks)
      : null;

  let filtered = allItems.filter((item) => {
    if (areaSet.size > 0 && !areaSet.has(item.area)) return false;
    if (examSet && !examSet.has(item.examId)) return false;
    if (config.yearFrom !== undefined || config.yearTo !== undefined) {
      const exYear = EXAMS_BY_ID[item.examId]?.year;
      if (exYear !== undefined) {
        if (config.yearFrom !== undefined && exYear < config.yearFrom) return false;
        if (config.yearTo !== undefined && exYear > config.yearTo) return false;
      }
    }
    if (item.correctKey === 'X') return false;

    if (config.status !== 'all' && !config.isDemo) {
      const rec = examStore.ex[item.examId];
      const examAns = rec ? rec.a[item.qIdx] : '-';
      const examFlag = rec ? rec.f[item.qIdx] === '1' : false;
      const m = masteryMap?.get(item.uid);

      if (config.status === 'missed') {
        if (m) {
          if (m.level !== 'error') return false;
        } else {
          const missedInExam = rec?.done && examAns !== '-' && examAns !== item.correctKey;
          if (!missedInExam) return false;
        }
      } else if (config.status === 'reinforcing') {
        if (!m || m.level !== 'reinforcing') return false;
      } else if (config.status === 'unseen') {
        const seenInExam = rec && examAns !== '-';
        if (seenInExam || !!m) return false;
      } else if (config.status === 'doubtful') {
        if (!examFlag) return false;
      }
    }

    return true;
  });

  if (config.order === 'random') {
    filtered = [...filtered];
    for (let i = filtered.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [filtered[i], filtered[j]] = [filtered[j], filtered[i]];
    }
  }

  if (config.count > 0 && filtered.length > config.count) {
    filtered = filtered.slice(0, config.count);
  }

  return filtered;
}
