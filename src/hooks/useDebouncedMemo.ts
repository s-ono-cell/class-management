import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { LIMITS } from '../lib/firestoreValidation';
import type { MemoNote } from '../types/workspace';

export type MemoSaveStatus = 'saved' | 'saving';

interface OrderedMemoNote extends MemoNote {
  order: number;
}

function toMillis(val: unknown, fallback = Date.now()): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return fallback;
}

/** collectionName: 'memos'（授業）/ 'staffMemos'（校務） */
export function useDebouncedMemo(col: 'memos' | 'staffMemos' = 'memos') {
  const { user, authReady } = useAuth();
  const uid = user?.uid ?? null;

  const [memos, setMemos] = useState<OrderedMemoNote[]>([]);
  const [activeMemoId, setActiveMemoId] = useState<string | null>(null);
  const [draftContent, setDraftContent] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<MemoSaveStatus>('saved');

  const timerRef = useRef<number | null>(null);
  const pendingWriteRef = useRef<{ id: string; content: string } | null>(null);

  useEffect(() => {
    if (!authReady || !uid) {
      setMemos([]);
      setActiveMemoId(null);
      setDraftContent(null);
      setSaveStatus('saved');
      return;
    }

    const memosPath = `users/${uid}/${col}`;
    const unsubscribe = onSnapshot(
      query(collection(db, memosPath), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const list: OrderedMemoNote[] = snap.docs
          .map((d) => {
            const data = d.data({ serverTimestamps: 'estimate' });
            return {
              id: d.id,
              content: typeof data.content === 'string' ? data.content : '',
              order: typeof data.order === 'number' ? data.order : 0,
              createdAt: toMillis(data.createdAt),
              updatedAt: toMillis(data.updatedAt),
            };
          })
          .sort((a, b) => a.order - b.order);
        setMemos(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, memosPath)
    );
    return unsubscribe;
  }, [authReady, uid]);

  const activeMemo = useMemo(() => {
    if (!activeMemoId) return null;
    const found = memos.find((m) => m.id === activeMemoId);
    if (!found) return null;
    if (draftContent !== null) {
      return { ...found, content: draftContent };
    }
    return found;
  }, [memos, activeMemoId, draftContent]);

  const persistMemoContent = useCallback(
    async (memoId: string, content: string) => {
      if (!uid) return;
      const bounded = content.slice(0, LIMITS.MEMO_CONTENT_MAX);
      const path = `users/${uid}/${col}/${memoId}`;
      try {
        await updateDoc(doc(db, 'users', uid, col, memoId), {
          content: bounded,
          updatedAt: serverTimestamp(),
        });
        pendingWriteRef.current = null;
        setSaveStatus('saved');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const updateContent = useCallback(
    (nextContent: string) => {
      if (!activeMemoId || !uid) return;
      const bounded = nextContent.slice(0, LIMITS.MEMO_CONTENT_MAX);
      setDraftContent(bounded);

      const saved = memos.find((m) => m.id === activeMemoId)?.content ?? '';
      if (bounded === saved && pendingWriteRef.current === null) {
        setSaveStatus('saved');
        return;
      }

      pendingWriteRef.current = { id: activeMemoId, content: bounded };
      setSaveStatus('saving');
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      const targetId = activeMemoId;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        void persistMemoContent(targetId, bounded);
      }, 1000);
    },
    [activeMemoId, memos, persistMemoContent, uid]
  );

  const openMemo = useCallback(
    (id: string) => {
      const target = memos.find((m) => m.id === id);
      setActiveMemoId(id);
      setDraftContent(target ? target.content : '');
      setSaveStatus('saved');
    },
    [memos]
  );

  const addMemo = useCallback(() => {
    if (!uid) return null;
    const id = crypto.randomUUID();
    const minOrder = memos.reduce((m, item) => Math.min(m, item.order), 0);
    const path = `users/${uid}/${col}/${id}`;
    setActiveMemoId(id);
    setDraftContent('');
    setSaveStatus('saved');

    void setDoc(doc(db, 'users', uid, col, id), {
      ownerId: uid,
      content: '',
      order: minOrder - 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((err) => handleFirestoreError(err, OperationType.CREATE, path));

    return id;
  }, [uid, memos]);

  const removeMemo = useCallback(
    (id: string) => {
      if (!uid) return;
      if (timerRef.current !== null && pendingWriteRef.current?.id === id) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
        pendingWriteRef.current = null;
      }
      if (activeMemoId === id) {
        setActiveMemoId(null);
        setDraftContent(null);
        setSaveStatus('saved');
      }
      const path = `users/${uid}/${col}/${id}`;
      void deleteDoc(doc(db, 'users', uid, col, id)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, path)
      );
    },
    [uid, activeMemoId]
  );

  const moveMemo = useCallback(
    (id: string, direction: 'up' | 'down') => {
      if (!uid) return;
      const idx = memos.findIndex((m) => m.id === id);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= memos.length) return;

      const fromMemo = memos[idx];
      const toMemo = memos[targetIdx];
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid, col, fromMemo.id), {
        order: toMemo.order,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', uid, col, toMemo.id), {
        order: fromMemo.order,
        updatedAt: serverTimestamp(),
      });
      void batch.commit().catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/${col}`)
      );
    },
    [uid, memos]
  );

  const closeMemo = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const currentId = activeMemoId;
    const currentText =
      draftContent !== null
        ? draftContent
        : (memos.find((m) => m.id === currentId)?.content ?? '');

    if (currentId && uid) {
      if (!currentText.trim()) {
        pendingWriteRef.current = null;
        const path = `users/${uid}/${col}/${currentId}`;
        void deleteDoc(doc(db, 'users', uid, col, currentId)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, path)
        );
      } else if (pendingWriteRef.current && pendingWriteRef.current.id === currentId) {
        void persistMemoContent(currentId, currentText);
      }
    }

    setActiveMemoId(null);
    setDraftContent(null);
    setSaveStatus('saved');
  }, [activeMemoId, draftContent, memos, persistMemoContent, uid]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      if (pendingWriteRef.current && uid) {
        const { id, content } = pendingWriteRef.current;
        void updateDoc(doc(db, 'users', uid, col, id), {
          content: content.slice(0, LIMITS.MEMO_CONTENT_MAX),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    };
  }, [uid]);

  return {
    memos,
    activeMemo,
    saveStatus,
    openMemo,
    closeMemo,
    addMemo,
    removeMemo,
    moveMemo,
    updateContent,
  };
}
