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

export interface StaffTodo {
  id: string;
  text: string;
  done: boolean;
  createdAt: number;
}
export interface StaffLink {
  id: string;
  group: string;
  label: string;
  url: string;
  createdAt: number;
}
export interface StaffLinkInput {
  group: string;
  label: string;
  url: string;
}

export const DEFAULT_LINK_GROUPS = ['ネットワーク管理', '生徒端末・アカウント'];

const ms = (v: unknown): number =>
  v instanceof Timestamp ? v.toMillis() : typeof v === 'number' ? v : Date.now();

function cleanLink(i: StaffLinkInput) {
  return {
    group: sanitizeBoundedString(i.group, 40),
    label: sanitizeBoundedString(i.label, 80),
    url: sanitizeUrl(i.url),
  };
}

/** 校務ワークスペース下部: やること（校務）と、よく使うファイルのリンク集 */
export function useStaffDesk() {
  const { user, authReady } = useAuth();
  const uid = user?.uid ?? null;
  const [todos, setTodos] = useState<StaffTodo[]>([]);
  const [links, setLinks] = useState<StaffLink[]>([]);

  useEffect(() => {
    if (!authReady || !uid) {
      setTodos([]);
      setLinks([]);
      return;
    }
    const tp = `users/${uid}/staffTodos`;
    const lp = `users/${uid}/staffLinks`;
    const u1 = onSnapshot(
      query(collection(db, tp), where('ownerId', '==', uid), limit(300)),
      (snap) =>
        setTodos(
          snap.docs
            .map((d) => {
              const x = d.data({ serverTimestamps: 'estimate' });
              return { id: d.id, text: String(x.text ?? ''), done: x.done === true, createdAt: ms(x.createdAt) };
            })
            .sort((a, b) => a.createdAt - b.createdAt)
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, tp)
    );
    const u2 = onSnapshot(
      query(collection(db, lp), where('ownerId', '==', uid), limit(300)),
      (snap) =>
        setLinks(
          snap.docs
            .map((d) => {
              const x = d.data({ serverTimestamps: 'estimate' });
              return {
                id: d.id,
                group: String(x.group ?? ''),
                label: String(x.label ?? ''),
                url: String(x.url ?? ''),
                createdAt: ms(x.createdAt),
              };
            })
            .sort((a, b) => a.createdAt - b.createdAt)
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, lp)
    );
    return () => {
      u1();
      u2();
    };
  }, [authReady, uid]);

  const addTodo = useCallback(
    (text: string) => {
      if (!uid) return;
      const t = sanitizeBoundedString(text, 300);
      if (!t) return;
      const id = crypto.randomUUID();
      const path = `users/${uid}/staffTodos/${id}`;
      void setDoc(doc(db, 'users', uid, 'staffTodos', id), {
        ownerId: uid,
        text: t,
        done: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, path));
    },
    [uid]
  );

  const updateTodo = useCallback(
    (id: string, patch: { text?: string; done?: boolean }) => {
      if (!uid) return;
      const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.text !== undefined) {
        const t = sanitizeBoundedString(patch.text, 300);
        if (!t) return;
        data.text = t;
      }
      if (patch.done !== undefined) data.done = patch.done;
      const path = `users/${uid}/staffTodos/${id}`;
      void updateDoc(doc(db, 'users', uid, 'staffTodos', id), data).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, path)
      );
    },
    [uid]
  );

  const removeTodo = useCallback(
    (id: string) => {
      if (!uid) return;
      const path = `users/${uid}/staffTodos/${id}`;
      void deleteDoc(doc(db, 'users', uid, 'staffTodos', id)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, path)
      );
    },
    [uid]
  );

  const clearDoneTodos = useCallback(() => {
    if (!uid) return;
    const done = todos.filter((t) => t.done);
    if (done.length === 0) return;
    const batch = writeBatch(db);
    done.forEach((t) => batch.delete(doc(db, 'users', uid, 'staffTodos', t.id)));
    void batch.commit().catch((err) => handleFirestoreError(err, OperationType.DELETE, `users/${uid}/staffTodos`));
  }, [uid, todos]);

  const saveLink = useCallback(
    (id: string | null, input: StaffLinkInput) => {
      if (!uid) return;
      const c = cleanLink(input);
      if (!c.group || !c.label || c.url === 'https://') return;
      const lid = id ?? crypto.randomUUID();
      const path = `users/${uid}/staffLinks/${lid}`;
      const ref = doc(db, 'users', uid, 'staffLinks', lid);
      const p = id
        ? updateDoc(ref, { ...c, updatedAt: serverTimestamp() })
        : setDoc(ref, { ownerId: uid, ...c, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      void p.catch((err) => handleFirestoreError(err, id ? OperationType.UPDATE : OperationType.CREATE, path));
    },
    [uid]
  );

  const removeLink = useCallback(
    (id: string) => {
      if (!uid) return;
      const path = `users/${uid}/staffLinks/${id}`;
      void deleteDoc(doc(db, 'users', uid, 'staffLinks', id)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, path)
      );
    },
    [uid]
  );

  return { todos, links, addTodo, updateTodo, removeTodo, clearDoneTodos, saveLink, removeLink };
}
