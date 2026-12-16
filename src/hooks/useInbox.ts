import { useCallback, useEffect, useState } from 'react';
import {
  Timestamp,
  collection,
  deleteDoc,
  updateDoc,
  writeBatch,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from '../lib/firestore';
import { useAuth } from '../contexts/AuthContext';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import { sanitizeBoundedString } from '../lib/firestoreValidation';

export interface InboxItem {
  id: string;
  text: string;
  from: string;
  createdAt: number;
  done: boolean;
}

export function useInbox() {
  const { user, authReady } = useAuth();
  const uid = user?.uid ?? null;
  const [items, setItems] = useState<InboxItem[]>([]);

  useEffect(() => {
    if (!authReady || !uid) {
      setItems([]);
      return;
    }
    const path = `users/${uid}/inboxItems`;
    return onSnapshot(
      query(collection(db, path), where('ownerId', '==', uid), limit(200)),
      (snap) =>
        setItems(
          snap.docs
            .map((d) => {
              const x = d.data({ serverTimestamps: 'estimate' });
              return {
                id: d.id,
                text: String(x.text ?? ''),
                from: String(x.from ?? ''),
                done: x.done === true,
                createdAt: x.createdAt instanceof Timestamp ? x.createdAt.toMillis() : Number(x.createdAt) || Date.now(),
              } as InboxItem;
            })
            .sort((a, b) => a.createdAt - b.createdAt)
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
  }, [authReady, uid]);

  const addItem = useCallback(
    (text: string, from: string) => {
      if (!uid) return;
      const t = sanitizeBoundedString(text, 300);
      if (!t) return;
      const id = crypto.randomUUID();
      const path = `users/${uid}/inboxItems/${id}`;
      void setDoc(doc(db, 'users', uid, 'inboxItems', id), {
        ownerId: uid,
        text: t,
        from: sanitizeBoundedString(from, 40),
        createdAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, path));
    },
    [uid]
  );

  const removeItem = useCallback(
    (id: string) => {
      if (!uid) return;
      const path = `users/${uid}/inboxItems/${id}`;
      void deleteDoc(doc(db, 'users', uid, 'inboxItems', id)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, path)
      );
    },
    [uid]
  );

  const setDone = useCallback(
    (id: string, done: boolean) => {
      if (!uid) return;
      const path = `users/${uid}/inboxItems/${id}`;
      void updateDoc(doc(db, 'users', uid, 'inboxItems', id), { done }).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, path)
      );
    },
    [uid]
  );

  const clearDone = useCallback(() => {
    if (!uid) return;
    const targets = items.filter((i) => i.done);
    if (targets.length === 0) return;
    const batch = writeBatch(db);
    targets.forEach((i) => batch.delete(doc(db, 'users', uid, 'inboxItems', i.id)));
    void batch.commit().catch((err) =>
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/inboxItems`)
    );
  }, [uid, items]);

  return { items, addItem, removeItem, setDone, clearDone };
}
