/**
 * Firestore ラッパー。通常は firebase/firestore をそのまま使い、
 * 体験版（localStorage フラグ ON）のときだけ localStorage 上のストアで動作する。
 */
import {
  Timestamp,
  collection as fCollection,
  deleteDoc as fDeleteDoc,
  deleteField as fDeleteField,
  doc as fDoc,
  getDoc as fGetDoc,
  limit as fLimit,
  onSnapshot as fOnSnapshot,
  query as fQuery,
  serverTimestamp as fServerTimestamp,
  setDoc as fSetDoc,
  updateDoc as fUpdateDoc,
  where as fWhere,
  writeBatch as fWriteBatch,
  type DocumentData,
} from 'firebase/firestore';
import { seedDemoStore } from './demoSeed';
import { countReads, labelOf } from './readCounter';

export { Timestamp };
export type { DocumentData };

export const DEMO_FLAG = 'infodesk_demo_mode';
export const DEMO_STORE_KEY = 'infodesk_demo_store_v1';
export const DEMO_UID = 'demo-user';

export const isDemoMode = (): boolean => {
  try {
    return localStorage.getItem(DEMO_FLAG) === '1';
  } catch {
    return false;
  }
};

/* eslint-disable @typescript-eslint/no-explicit-any */
type Rec = Record<string, any>;
const TS = '__ts';
const SENT = '__sentinel';

// ---- 永続化ストア ----
let store: Map<string, Rec> | null = null;

const encode = (v: any): any => {
  if (v instanceof Timestamp) return { [TS]: v.toMillis() };
  if (Array.isArray(v)) return v.map(encode);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)]));
  return v;
};
const decode = (v: any): any => {
  if (Array.isArray(v)) return v.map(decode);
  if (v && typeof v === 'object') {
    if (typeof v[TS] === 'number') return Timestamp.fromMillis(v[TS]);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decode(x)]));
  }
  return v;
};

function getStore(): Map<string, Rec> {
  if (store) return store;
  store = new Map();
  try {
    const raw = localStorage.getItem(DEMO_STORE_KEY);
    if (raw) {
      for (const [k, v] of Object.entries(JSON.parse(raw) as Rec)) store.set(k, decode(v));
    } else {
      seedDemoStore((path, data) => store!.set(path, data));
      persist();
    }
  } catch {
    /* ignore */
  }
  return store;
}
function persist() {
  try {
    const obj: Rec = {};
    store!.forEach((v, k) => (obj[k] = encode(v)));
    localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(obj));
  } catch {
    /* quota 等は無視 */
  }
}
export function resetDemoStore() {
  localStorage.removeItem(DEMO_STORE_KEY);
  store = null;
}

// ---- 参照 ----
interface DRef { __demo: true; path: string; id: string; parent: string }
interface DQuery { __demo: true; coll: string; filters: { f: string; op: string; v: any }[]; max: number }
const mkRef = (segs: string[]): DRef => {
  const path = segs.join('/');
  return { __demo: true, path, id: segs[segs.length - 1], parent: segs.slice(0, -1).join('/') };
};
const isD = (x: any): boolean => !!x && x.__demo === true;

const resolve = (v: any): any => {
  if (v && typeof v === 'object' && v[SENT] === 'ts') return Timestamp.now();
  return v;
};
function applyWrite(path: string, data: Rec, mode: 'set' | 'merge' | 'update') {
  const s = getStore();
  const cur = mode === 'set' ? {} : { ...(s.get(path) ?? {}) };
  if (mode === 'update' && !s.has(path)) throw new Error('not-found');
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === 'object' && (v as Rec)[SENT] === 'del') delete cur[k];
    else cur[k] = resolve(v);
  }
  s.set(path, cur);
}
function applyDelete(path: string) {
  getStore().delete(path);
}

// ---- リスナー ----
const listeners = new Set<() => void>();
let notifyQueued = false;
function afterWrite() {
  persist();
  if (notifyQueued) return;
  notifyQueued = true;
  queueMicrotask(() => {
    notifyQueued = false;
    listeners.forEach((l) => l());
  });
}

const mkDocSnap = (id: string, data: Rec | undefined) => ({
  id,
  exists: () => data !== undefined,
  data: (_opts?: unknown) => (data ? decode(encode(data)) : undefined),
});

function runQuery(q: DQuery) {
  const out: { id: string; data: Rec }[] = [];
  getStore().forEach((data, path) => {
    const i = path.lastIndexOf('/');
    if (path.slice(0, i) !== q.coll) return;
    if (!q.filters.every((f) => (f.op === '==' ? data[f.f] === f.v : true))) return;
    out.push({ id: path.slice(i + 1), data });
  });
  out.sort((a, b) => a.id.localeCompare(b.id));
  return out.slice(0, q.max);
}

// ---- 公開API（実Firestoreと同名）----
export const doc = ((db: any, ...segs: string[]) => (isDemoMode() ? mkRef(segs) : (fDoc as any)(db, ...segs))) as typeof fDoc;
export const collection = ((db: any, ...segs: string[]) =>
  isDemoMode() ? { __demo: true, path: segs.join('/') } : (fCollection as any)(db, ...segs)) as typeof fCollection;
export const where = ((f: string, op: string, v: unknown) =>
  isDemoMode() ? { __where: true, f, op, v } : (fWhere as any)(f, op, v)) as typeof fWhere;
export const limit = ((n: number) => (isDemoMode() ? { __limit: n } : fLimit(n))) as typeof fLimit;
export const query = ((c: any, ...cs: any[]) => {
  if (!isDemoMode()) return (fQuery as any)(c, ...cs);
  const q: DQuery = { __demo: true, coll: c.path, filters: [], max: Infinity };
  cs.forEach((x) => {
    if (x.__where) q.filters.push({ f: x.f, op: x.op, v: x.v });
    if (x.__limit) q.max = x.__limit;
  });
  return q;
}) as typeof fQuery;
export const serverTimestamp = (() => (isDemoMode() ? { [SENT]: 'ts' } : fServerTimestamp())) as typeof fServerTimestamp;
export const deleteField = (() => (isDemoMode() ? { [SENT]: 'del' } : fDeleteField())) as typeof fDeleteField;

export const getDoc = ((ref: any) => {
  if (!isD(ref)) {
    countReads(labelOf(ref), 1);
    return (fGetDoc as any)(ref);
  }
  return Promise.resolve(mkDocSnap(ref.id, getStore().get(ref.path)));
}) as typeof fGetDoc;

export const setDoc = ((ref: any, data: Rec, opts?: { merge?: boolean }) => {
  if (!isD(ref)) return (fSetDoc as any)(ref, data, opts);
  applyWrite(ref.path, data, opts?.merge ? 'merge' : 'set');
  afterWrite();
  return Promise.resolve();
}) as typeof fSetDoc;

export const updateDoc = ((ref: any, data: Rec) => {
  if (!isD(ref)) return (fUpdateDoc as any)(ref, data);
  try {
    applyWrite(ref.path, data, 'update');
  } catch (e) {
    return Promise.reject(e);
  }
  afterWrite();
  return Promise.resolve();
}) as typeof fUpdateDoc;

export const deleteDoc = ((ref: any) => {
  if (!isD(ref)) return (fDeleteDoc as any)(ref);
  applyDelete(ref.path);
  afterWrite();
  return Promise.resolve();
}) as typeof fDeleteDoc;

export const writeBatch = ((db: any) => {
  if (!isDemoMode()) return (fWriteBatch as any)(db);
  const ops: (() => void)[] = [];
  const b = {
    set: (ref: DRef, data: Rec, opts?: { merge?: boolean }) => (ops.push(() => applyWrite(ref.path, data, opts?.merge ? 'merge' : 'set')), b),
    update: (ref: DRef, data: Rec) => (ops.push(() => applyWrite(ref.path, data, 'update')), b),
    delete: (ref: DRef) => (ops.push(() => applyDelete(ref.path)), b),
    commit: () => {
      ops.forEach((o) => o());
      afterWrite();
      return Promise.resolve();
    },
  };
  return b;
}) as unknown as typeof fWriteBatch;

export const onSnapshot = ((target: any, onNext: any, onError?: any) => {
  if (!isD(target)) {
    // 実データ: 読み取り回数を概算（初回=件数、以降=変更件数。端末キャッシュ・自分の書き込みは数えない）
    const label = labelOf(target);
    let first = true;
    return (fOnSnapshot as any)(
      target,
      (snap: any) => {
        try {
          const meta = snap?.metadata;
          if (!meta?.fromCache && !meta?.hasPendingWrites) {
            if (typeof snap.docChanges === 'function') countReads(label, first ? snap.size : snap.docChanges().length);
            else countReads(label, 1);
            first = false;
          }
        } catch {
          /* カウント失敗は無視 */
        }
        onNext(snap);
      },
      onError
    );
  }
  const emit = () => {
    if (target.coll !== undefined) {
      const docs = runQuery(target).map((r) => mkDocSnap(r.id, r.data));
      onNext({ docs, empty: docs.length === 0, size: docs.length });
    } else {
      onNext(mkDocSnap(target.id, getStore().get(target.path)));
    }
  };
  listeners.add(emit);
  queueMicrotask(emit);
  return () => {
    listeners.delete(emit);
  };
}) as typeof fOnSnapshot;
