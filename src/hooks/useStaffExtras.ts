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
} from '../lib/firestore';
import { useAuth } from '../contexts/AuthContext';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import { sanitizeBoundedString } from '../lib/firestoreValidation';
import { STAFF_CATEGORIES, type StaffNote, type StaffNoteKind, type StaffRecurring, type RecurPeriod } from '../types/admin';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PERIODS: RecurPeriod[] = ['early', 'mid', 'late'];

const ms = (v: unknown): number =>
  v instanceof Timestamp ? v.toMillis() : typeof v === 'number' ? v : Date.now();

export interface StaffNoteInput { kind: StaffNoteKind; title: string; body: string; date: string }
export interface StaffRecurringInput { title: string; category: string; month: number; period: RecurPeriod; note: string }

const cleanNote = (i: StaffNoteInput) => ({
  kind: i.kind === 'handover' ? 'handover' : 'meeting',
  title: sanitizeBoundedString(i.title, 120),
  body: sanitizeBoundedString(i.body, 20000),
  date: DATE_RE.test(i.date) ? i.date : '',
});
const cleanRec = (i: StaffRecurringInput) => ({
  title: sanitizeBoundedString(i.title, 200),
  category: sanitizeBoundedString(i.category, 40) || STAFF_CATEGORIES[0].name,
  month: Math.min(12, Math.max(1, Math.round(i.month) || 1)),
  period: PERIODS.includes(i.period) ? i.period : 'early',
  note: sanitizeBoundedString(i.note, 500),
});

export function useStaffExtras() {
  const { user, authReady } = useAuth();
  const uid = user?.uid ?? null;
  const [notes, setNotes] = useState<StaffNote[]>([]);
  const [recurring, setRecurring] = useState<StaffRecurring[]>([]);

  useEffect(() => {
    if (!authReady || !uid) {
      setNotes([]);
      setRecurring([]);
      return;
    }
    const np = `users/${uid}/staffNotes`;
    const rp = `users/${uid}/staffRecurring`;
    const u1 = onSnapshot(
      query(collection(db, np), where('ownerId', '==', uid), limit(300)),
      (snap) =>
        setNotes(
          snap.docs
            .map((d) => {
              const x = d.data({ serverTimestamps: 'estimate' });
              return {
                id: d.id,
                kind: x.kind === 'handover' ? 'handover' : 'meeting',
                title: String(x.title ?? ''),
                body: String(x.body ?? ''),
                date: String(x.date ?? ''),
                createdAt: ms(x.createdAt),
                updatedAt: ms(x.updatedAt),
              } as StaffNote;
            })
            .sort((a, b) => b.updatedAt - a.updatedAt)
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, np)
    );
    const u2 = onSnapshot(
      query(collection(db, rp), where('ownerId', '==', uid), limit(200)),
      (snap) =>
        setRecurring(
          snap.docs
            .map((d) => {
              const x = d.data({ serverTimestamps: 'estimate' });
              return {
                id: d.id,
                title: String(x.title ?? ''),
                category: String(x.category ?? ''),
                month: Number(x.month) || 1,
                period: PERIODS.includes(x.period) ? x.period : 'early',
                note: String(x.note ?? ''),
                lastAddedYear: Number(x.lastAddedYear) || 0,
              } as StaffRecurring;
            })
            .sort((a, b) => a.month - b.month || PERIODS.indexOf(a.period) - PERIODS.indexOf(b.period))
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, rp)
    );
    return () => {
      u1();
      u2();
    };
  }, [authReady, uid]);

  const saveNote = useCallback(
    (id: string | null, input: StaffNoteInput): string | null => {
      if (!uid) return null;
      const c = cleanNote(input);
      if (!c.title) return null;
      const nid = id ?? crypto.randomUUID();
      const path = `users/${uid}/staffNotes/${nid}`;
      const ref = doc(db, 'users', uid, 'staffNotes', nid);
      const p = id
        ? updateDoc(ref, { ...c, updatedAt: serverTimestamp() })
        : setDoc(ref, { ownerId: uid, ...c, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      void p.catch((err) => handleFirestoreError(err, id ? OperationType.UPDATE : OperationType.CREATE, path));
      return nid;
    },
    [uid]
  );

  const removeNote = useCallback(
    (id: string) => {
      if (!uid) return;
      const path = `users/${uid}/staffNotes/${id}`;
      void deleteDoc(doc(db, 'users', uid, 'staffNotes', id)).catch((e) => handleFirestoreError(e, OperationType.DELETE, path));
    },
    [uid]
  );

  const saveRecurring = useCallback(
    (id: string | null, input: StaffRecurringInput) => {
      if (!uid) return;
      const c = cleanRec(input);
      if (!c.title) return;
      const rid = id ?? crypto.randomUUID();
      const path = `users/${uid}/staffRecurring/${rid}`;
      const ref = doc(db, 'users', uid, 'staffRecurring', rid);
      const p = id
        ? updateDoc(ref, { ...c, updatedAt: serverTimestamp() })
        : setDoc(ref, { ownerId: uid, ...c, lastAddedYear: 0, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      void p.catch((err) => handleFirestoreError(err, id ? OperationType.UPDATE : OperationType.CREATE, path));
    },
    [uid]
  );

  const markRecurringAdded = useCallback(
    (id: string, year: number) => {
      if (!uid) return;
      const path = `users/${uid}/staffRecurring/${id}`;
      void updateDoc(doc(db, 'users', uid, 'staffRecurring', id), { lastAddedYear: year, updatedAt: serverTimestamp() }).catch((e) =>
        handleFirestoreError(e, OperationType.UPDATE, path)
      );
    },
    [uid]
  );

  const removeRecurring = useCallback(
    (id: string) => {
      if (!uid) return;
      const path = `users/${uid}/staffRecurring/${id}`;
      void deleteDoc(doc(db, 'users', uid, 'staffRecurring', id)).catch((e) => handleFirestoreError(e, OperationType.DELETE, path));
    },
    [uid]
  );

  return { notes, recurring, saveNote, removeNote, saveRecurring, markRecurringAdded, removeRecurring };
}
