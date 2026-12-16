import { archiveEntries, ymdOf } from '../lib/archive';
import { STAFF_STATUSES } from '../types/admin';
import { useCallback, useEffect, useState } from 'react';
import {
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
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
import {
  STAFF_CATEGORIES,
  type StaffTask,
  type StaffTaskBall,
  type StaffTaskPriority,
  type StaffTaskStatus,
} from '../types/admin';

const STATUSES: StaffTaskStatus[] = ['todo', 'doing', 'review', 'done'];
const PRIORITIES: StaffTaskPriority[] = ['normal', 'important', 'urgent'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface StaffTaskInput {
  title: string;
  category: string;
  priority: StaffTaskPriority;
  dueDate: string;
  note: string;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function clean(input: StaffTaskInput) {
  return {
    title: sanitizeBoundedString(input.title, 200),
    category: sanitizeBoundedString(input.category, 40) || STAFF_CATEGORIES[0].name,
    priority: PRIORITIES.includes(input.priority) ? input.priority : 'normal',
    dueDate: DATE_RE.test(input.dueDate) ? input.dueDate : '',
    note: sanitizeBoundedString(input.note, 1000),
  };
}

export function useStaffTasks() {
  const { user, authReady } = useAuth();
  const uid = user?.uid ?? null;
  const [tasks, setTasks] = useState<StaffTask[]>([]);

  useEffect(() => {
    if (!authReady || !uid) {
      setTasks([]);
      return;
    }
    const path = `users/${uid}/staffTasks`;
    return onSnapshot(
      query(collection(db, path), where('ownerId', '==', uid), limit(500)),
      (snap) => {
        const list: StaffTask[] = snap.docs
          .map((d) => {
            const data = d.data({ serverTimestamps: 'estimate' });
            const raw = STATUSES.includes(data.status) ? data.status : 'todo';
            const status = raw === 'review' ? 'doing' : raw; // 「確認・決裁待ち」は廃止 → 進行中に統合
            const priority = PRIORITIES.includes(data.priority) ? data.priority : 'normal';
            return {
              id: d.id,
              title: typeof data.title === 'string' ? data.title : '',
              category: typeof data.category === 'string' ? data.category : '',
              status,
              priority,
              dueDate: typeof data.dueDate === 'string' ? data.dueDate : '',
              note: typeof data.note === 'string' ? data.note : '',
              ball: data.ball === 'me' || data.ball === 'other' ? data.ball : '',
              order: typeof data.order === 'number' ? data.order : 0,
              completedAt: data.completedAt ? toMillis(data.completedAt) : undefined,
              createdAt: toMillis(data.createdAt),
            } as StaffTask;
          })
          .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
        setTasks(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
  }, [authReady, uid]);

  const addTask = useCallback(
    (input: StaffTaskInput) => {
      if (!uid) return;
      const c = clean(input);
      if (!c.title) return;
      const id = crypto.randomUUID();
      const maxOrder = tasks.reduce((m, t) => Math.max(m, t.order), -1);
      const path = `users/${uid}/staffTasks/${id}`;
      void setDoc(doc(db, 'users', uid, 'staffTasks', id), {
        ownerId: uid,
        ...c,
        status: 'todo',
        order: maxOrder + 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, path));
    },
    [uid, tasks]
  );

  const updateTask = useCallback(
    (id: string, input: StaffTaskInput) => {
      if (!uid) return;
      const c = clean(input);
      if (!c.title) return;
      const path = `users/${uid}/staffTasks/${id}`;
      void updateDoc(doc(db, 'users', uid, 'staffTasks', id), {
        ...c,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid]
  );

  const moveTask = useCallback(
    (id: string, status: StaffTaskStatus) => {
      if (!uid || !STATUSES.includes(status)) return;
      const path = `users/${uid}/staffTasks/${id}`;
      void updateDoc(doc(db, 'users', uid, 'staffTasks', id), {
        status,
        completedAt: status === 'done' ? serverTimestamp() : deleteField(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid]
  );

  const setBall = useCallback(
    (id: string, ball: StaffTaskBall) => {
      if (!uid || !['', 'me', 'other'].includes(ball)) return;
      const path = `users/${uid}/staffTasks/${id}`;
      void updateDoc(doc(db, 'users', uid, 'staffTasks', id), { ball, updatedAt: serverTimestamp() }).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, path)
      );
    },
    [uid]
  );

  const removeTask = useCallback(
    (id: string) => {
      if (!uid) return;
      const t = tasks.find((x) => x.id === id);
      if (t) {
        const st = STAFF_STATUSES.find((x) => x.id === t.status)?.label ?? t.status;
        archiveEntries(uid, [{
          kind: 'task',
          text: t.title,
          meta: [t.category, st, t.dueDate ? `期限${t.dueDate}` : '', t.priority !== 'normal' ? t.priority : '', t.note].filter(Boolean).join('｜'),
          done: t.status === 'done',
          itemAt: ymdOf(t.createdAt),
        }]);
      }
      const path = `users/${uid}/staffTasks/${id}`;
      void deleteDoc(doc(db, 'users', uid, 'staffTasks', id)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, path)
      );
    },
    [uid, tasks]
  );

  return { tasks, addTask, updateTask, moveTask, setBall, removeTask };
}
