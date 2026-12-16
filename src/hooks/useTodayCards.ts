import { archiveEntries } from '../lib/archive';
import { useCallback, useEffect, useState } from 'react';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from '../lib/firestore';
import { useAuth } from '../contexts/AuthContext';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import { sanitizeBoundedString, sanitizeUrl } from '../lib/firestoreValidation';

export interface CardLink {
  label: string;
  /** {date}=YYYY-MM-DD / {date8}=YYYYMMDD を、開くときに今日の日付へ置き換える */
  url: string;
}

export interface TodayCard {
  id: string;
  title: string;
  links: CardLink[];
  /** 0=日〜6=土。空なら毎日 */
  weekdays: number[];
  /** YYYY-MM-DD。空なら制限なし */
  startDate: string;
  endDate: string;
  /** true: 一度完了したら、期間中は再表示しない。false: 毎日リセット */
  once: boolean;
  doneDate: string;
  order: number;
  createdAt: number;
}
export type TodayCardInput = Pick<TodayCard, 'title' | 'links' | 'weekdays' | 'startDate' | 'endDate' | 'once'>;

export const MAX_CARD_LINKS = 12;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function fillDate(url: string, d: Date): string {
  const k = ymd(d);
  return url.replaceAll('{date8}', k.replaceAll('-', '')).replaceAll('{date}', k);
}

/** 今日このカードを出すか（完了済みなら出さない） */
export function isCardVisible(c: TodayCard, today: Date): boolean {
  const k = ymd(today);
  if (c.startDate && k < c.startDate) return false;
  if (c.endDate && k > c.endDate) return false;
  if (c.weekdays.length > 0 && !c.weekdays.includes(today.getDay())) return false;
  if (c.once ? Boolean(c.doneDate) : c.doneDate === k) return false;
  return true;
}

function clean(i: TodayCardInput) {
  return {
    title: sanitizeBoundedString(i.title, 80),
    links: i.links
      .map((l) => ({ label: sanitizeBoundedString(l.label, 40), url: sanitizeUrl(l.url) }))
      .filter((l) => l.label && l.url !== 'https://')
      .slice(0, MAX_CARD_LINKS),
    weekdays: [...new Set(i.weekdays.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort(),
    startDate: DATE_RE.test(i.startDate) ? i.startDate : '',
    endDate: DATE_RE.test(i.endDate) ? i.endDate : '',
    once: Boolean(i.once),
  };
}

export function useTodayCards() {
  const { user, authReady } = useAuth();
  const uid = user?.uid ?? null;
  const [cards, setCards] = useState<TodayCard[]>([]);

  useEffect(() => {
    if (!authReady || !uid) {
      setCards([]);
      return;
    }
    const path = `users/${uid}/todayCards`;
    return onSnapshot(
      query(collection(db, path), where('ownerId', '==', uid), limit(100)),
      (snap) =>
        setCards(
          snap.docs
            .map((d) => {
              const x = d.data({ serverTimestamps: 'estimate' });
              const created = x.createdAt instanceof Timestamp ? x.createdAt.toMillis() : Number(x.createdAt) || Date.now();
              return {
                id: d.id,
                title: String(x.title ?? ''),
                links: Array.isArray(x.links)
                  ? x.links.map((l: { label?: unknown; url?: unknown }) => ({ label: String(l?.label ?? ''), url: String(l?.url ?? '') }))
                  : [],
                weekdays: Array.isArray(x.weekdays) ? x.weekdays.filter((n: unknown): n is number => typeof n === 'number') : [],
                startDate: String(x.startDate ?? ''),
                endDate: String(x.endDate ?? ''),
                once: Boolean(x.once),
                doneDate: String(x.doneDate ?? ''),
                order: typeof x.order === 'number' ? x.order : created,
                createdAt: created,
              } as TodayCard;
            })
            .sort((a, b) => a.order - b.order)
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
  }, [authReady, uid]);

  const saveCard = useCallback(
    (id: string | null, input: TodayCardInput) => {
      if (!uid) return;
      const c = clean(input);
      if (!c.title) return;
      const cid = id ?? crypto.randomUUID();
      const path = `users/${uid}/todayCards/${cid}`;
      const ref = doc(db, 'users', uid, 'todayCards', cid);
      const p = id
        ? updateDoc(ref, { ...c, updatedAt: serverTimestamp() })
        : setDoc(ref, {
            ownerId: uid,
            ...c,
            doneDate: '',
            order: Date.now(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
      void p.catch((err) => handleFirestoreError(err, id ? OperationType.UPDATE : OperationType.CREATE, path));
    },
    [uid]
  );

  /** done=true で今日付けの完了、false で再表示 */
  const setDone = useCallback(
    (id: string, done: boolean) => {
      if (!uid) return;
      const c = cards.find((x) => x.id === id);
      if (done && c) {
        const day = ymd(new Date());
        // 完了の履歴を残す（同じ日に付け外しても1件）
        archiveEntries(uid, [{ kind: 'card', text: c.title, meta: c.once ? '期間内1回' : '毎日', done: true, itemAt: day, id: `card-${id}-${day}` }]);
      }
      void updateDoc(doc(db, 'users', uid, 'todayCards', id), {
        doneDate: done ? ymd(new Date()) : '',
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/todayCards/${id}`));
    },
    [uid, cards]
  );

  const removeCard = useCallback(
    (id: string) => {
      if (!uid) return;
      void deleteDoc(doc(db, 'users', uid, 'todayCards', id)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/todayCards/${id}`)
      );
    },
    [uid]
  );

  const moveCard = useCallback(
    (id: string, dir: -1 | 1) => {
      if (!uid) return;
      const i = cards.findIndex((c) => c.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= cards.length) return;
      const list = [...cards];
      [list[i], list[j]] = [list[j], list[i]];
      const batch = writeBatch(db);
      list.forEach((c, idx) => {
        if (c.order !== idx + 1) batch.update(doc(db, 'users', uid, 'todayCards', c.id), { order: idx + 1, updatedAt: serverTimestamp() });
      });
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/todayCards`));
    },
    [uid, cards]
  );

  return { cards, saveCard, setDone, removeCard, moveCard };
}
