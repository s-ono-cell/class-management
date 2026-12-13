/**
 * Firestore 読み取り回数の概算カウンタ（この端末・この操作のみ）。
 * 課金対象の読み取りに近づけるため、初回スナップショットは件数、以降は変更件数を数える。
 * 端末内（localStorage）にだけ保存し、サーバーには送らない。
 */
const KEY = 'infodesk_read_count_v1';
const KEEP_DAYS = 14;

interface Stats {
  /** YYYY-MM-DD → { total, by: コレクション名 → 件数 } */
  days: Record<string, { total: number; by: Record<string, number> }>;
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function load(): Stats {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object' && raw.days && typeof raw.days === 'object') return raw as Stats;
  } catch {
    /* ignore */
  }
  return { days: {} };
}

let stats: Stats = load();
const subs = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  timer = null;
  try {
    const keys = Object.keys(stats.days).sort();
    for (const k of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete stats.days[k];
    localStorage.setItem(KEY, JSON.stringify(stats));
  } catch {
    /* ignore */
  }
}

export function countReads(label: string, n: number) {
  if (!(n > 0)) return;
  const k = today();
  const day = (stats.days[k] ??= { total: 0, by: {} });
  day.total += n;
  day.by[label] = (day.by[label] ?? 0) + n;
  subs.forEach((f) => f());
  if (!timer) timer = setTimeout(flush, 1000);
}

export const getReadStats = (): Stats => stats;
export const subscribeReadStats = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export function resetReadStats() {
  stats = { days: {} };
  flush();
  subs.forEach((f) => f());
}
export const todayKey = today;

/** Firestore の参照／クエリからコレクション名（末尾の名前）を取り出す。取れなければ 'other' */
export function labelOf(target: unknown): string {
  try {
    const t = target as { path?: string; _query?: { path?: { canonicalString?: () => string } } };
    const p = t.path ?? t._query?.path?.canonicalString?.() ?? '';
    const segs = p.split('/').filter(Boolean);
    if (segs.length === 0) return 'other';
    // ドキュメント参照は偶数個のセグメント → 親コレクション名
    return segs.length % 2 === 0 ? segs[segs.length - 2] : segs[segs.length - 1];
  } catch {
    return 'other';
  }
}
