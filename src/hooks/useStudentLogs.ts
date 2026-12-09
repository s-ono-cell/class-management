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
import type { StudentLog, StudentLogKind } from '../types/admin';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const KINDS: StudentLogKind[] = ['student', 'parent', 'other'];

export interface StudentLogInput {
  date: string;
  grade: string;
  className: string;
  initials: string;
  kind: StudentLogKind;
  tags: string[];
  body: string;
  followUp: boolean;
}

const ms = (v: unknown): number => (v instanceof Timestamp ? v.toMillis() : typeof v === 'number' ? v : Date.now());

function clean(i: StudentLogInput) {
  return {
    date: DATE_RE.test(i.date) ? i.date : new Date().toISOString().slice(0, 10),
    grade: sanitizeBoundedString(i.grade, 20),
    className: sanitizeBoundedString(i.className, 20),
    initials: sanitizeBoundedString(i.initials, 20),
    kind: KINDS.includes(i.kind) ? i.kind : 'student',
    tags: i.tags.slice(0, 6).map((t) => sanitizeBoundedString(t, 20)).filter(Boolean),
    body: sanitizeBoundedString(i.body, 2000),
    followUp: Boolean(i.followUp),
  };
}

export function useStudentLogs() {
  const { user, authReady } = useAuth();
  const uid = user?.uid ?? null;
  const [logs, setLogs] = useState<StudentLog[]>([]);

  useEffect(() => {
    if (!authReady || !uid) {
      setLogs([]);
      return;
    }
    const path = `users/${uid}/studentLogs`;
    return onSnapshot(
      query(collection(db, path), where('ownerId', '==', uid), limit(500)),
      (snap) =>
        setLogs(
          snap.docs
            .map((d) => {
              const x = d.data({ serverTimestamps: 'estimate' });
              return {
                id: d.id,
                date: String(x.date ?? ''),
                grade: String(x.grade ?? ''),
                className: String(x.className ?? ''),
                initials: String(x.initials ?? ''),
                kind: KINDS.includes(x.kind) ? x.kind : 'student',
                tags: Array.isArray(x.tags) ? x.tags.map(String) : [],
                body: String(x.body ?? ''),
                followUp: x.followUp === true,
                createdAt: ms(x.createdAt),
              } as StudentLog;
            })
            .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
  }, [authReady, uid]);

  const saveLog = useCallback(
    (id: string | null, input: StudentLogInput) => {
      if (!uid) return;
      const c = clean(input);
      if (!c.body && !c.initials) return;
      const lid = id ?? crypto.randomUUID();
      const path = `users/${uid}/studentLogs/${lid}`;
      const ref = doc(db, 'users', uid, 'studentLogs', lid);
      const p = id
        ? updateDoc(ref, { ...c, updatedAt: serverTimestamp() })
        : setDoc(ref, { ownerId: uid, ...c, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      void p.catch((e) => handleFirestoreError(e, id ? OperationType.UPDATE : OperationType.CREATE, path));
    },
    [uid]
  );

  const toggleFollowUp = useCallback(
    (id: string, followUp: boolean) => {
      if (!uid) return;
      const path = `users/${uid}/studentLogs/${id}`;
      void updateDoc(doc(db, 'users', uid, 'studentLogs', id), { followUp, updatedAt: serverTimestamp() }).catch((e) =>
        handleFirestoreError(e, OperationType.UPDATE, path)
      );
    },
    [uid]
  );

  const removeLog = useCallback(
    (id: string) => {
      if (!uid) return;
      const path = `users/${uid}/studentLogs/${id}`;
      void deleteDoc(doc(db, 'users', uid, 'studentLogs', id)).catch((e) => handleFirestoreError(e, OperationType.DELETE, path));
    },
    [uid]
  );

  return { logs, saveLog, toggleFollowUp, removeLog };
}
