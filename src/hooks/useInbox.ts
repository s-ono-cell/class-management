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

  return { items, addItem, removeItem };
}
