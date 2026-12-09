import { useCallback, useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from '../lib/firestore';
import { useAuth } from '../contexts/AuthContext';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import { sanitizeBoundedString } from '../lib/firestoreValidation';
import {
  CATEGORY_PALETTE,
  DEFAULT_STAFF_CATEGORIES,
  type StaffCategory,
  type StaffRecurring,
  type StaffTask,
} from '../types/admin';

const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

/** カテゴリの追加・改名・色変更・並べ替え・削除。未保存のうちは既定の5つを表示し、最初の編集時に保存する */
export function useStaffCategories(tasks: StaffTask[], recurring: StaffRecurring[]) {
  const { user, authReady } = useAuth();
  const uid = user?.uid ?? null;
  const [stored, setStored] = useState<(StaffCategory & { order: number })[] | null>(null);

  useEffect(() => {
    if (!authReady || !uid) {
      setStored(null);
      return;
    }
    const path = `users/${uid}/staffCategories`;
    return onSnapshot(
      query(collection(db, path), where('ownerId', '==', uid), limit(50)),
      (snap) =>
        setStored(
          snap.docs
            .map((d) => {
              const x = d.data({ serverTimestamps: 'estimate' });
              return {
                id: d.id,
                name: String(x.name ?? ''),
                color: COLOR_RE.test(x.color) ? x.color : '#64748B',
                order: typeof x.order === 'number' ? x.order : 0,
              };
            })
            .sort((a, b) => a.order - b.order)
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
  }, [authReady, uid]);

  const categories: StaffCategory[] = stored && stored.length > 0 ? stored : DEFAULT_STAFF_CATEGORIES;

  /** next: 変更後の一覧。renames: 旧名→新名（タスク・毎年の予定も付け替え）。removedIds: 削除するID */
  const commit = useCallback(
    (next: StaffCategory[], opts: { renames?: [string, string][]; removedIds?: string[] } = {}) => {
      if (!uid || next.length === 0) return;
      const storedMap = new Map((stored ?? []).map((c) => [c.id, c]));
      const batch = writeBatch(db);
      next.forEach((c, idx) => {
        const ref = doc(db, 'users', uid, 'staffCategories', c.id);
        const prev = storedMap.get(c.id);
        if (!prev) {
          batch.set(ref, {
            ownerId: uid, name: c.name, color: c.color, order: idx,
            createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
          });
        } else if (prev.name !== c.name || prev.color !== c.color || prev.order !== idx) {
          batch.update(ref, { name: c.name, color: c.color, order: idx, updatedAt: serverTimestamp() });
        }
      });
      (opts.removedIds ?? []).forEach((id) => {
        if (storedMap.has(id)) batch.delete(doc(db, 'users', uid, 'staffCategories', id));
      });
      (opts.renames ?? []).forEach(([from, to]) => {
        tasks.filter((t) => t.category === from).forEach((t) =>
          batch.update(doc(db, 'users', uid, 'staffTasks', t.id), { category: to, updatedAt: serverTimestamp() })
        );
        recurring.filter((r) => r.category === from).forEach((r) =>
          batch.update(doc(db, 'users', uid, 'staffRecurring', r.id), { category: to, updatedAt: serverTimestamp() })
        );
      });
      void batch.commit().catch((e) => handleFirestoreError(e, OperationType.UPDATE, `users/${uid}/staffCategories`));
    },
    [uid, stored, tasks, recurring]
  );

  const addCategory = useCallback(() => {
    let name = '新しいカテゴリ';
    for (let i = 2; categories.some((c) => c.name === name); i++) name = `新しいカテゴリ${i}`;
    const color = CATEGORY_PALETTE[categories.length % CATEGORY_PALETTE.length];
    commit([...categories, { id: crypto.randomUUID(), name, color }]);
  }, [categories, commit]);

  /** 改名・色変更。戻り値は実際に適用された新しい名前（重複・空は拒否して元の名前） */
  const updateCategory = useCallback(
    (id: string, patch: { name?: string; color?: string }): string | null => {
      const cur = categories.find((c) => c.id === id);
      if (!cur) return null;
      const name = patch.name !== undefined ? sanitizeBoundedString(patch.name, 40) : cur.name;
      const color = patch.color && COLOR_RE.test(patch.color) ? patch.color : cur.color;
      if (!name || categories.some((c) => c.id !== id && c.name === name)) return cur.name;
      if (name === cur.name && color === cur.color) return cur.name;
      commit(categories.map((c) => (c.id === id ? { ...c, name, color } : c)), {
        renames: name !== cur.name ? [[cur.name, name]] : [],
      });
      return name;
    },
    [categories, commit]
  );

  const moveCategory = useCallback(
    (id: string, dir: -1 | 1) => {
      const i = categories.findIndex((c) => c.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= categories.length) return;
      const next = [...categories];
      [next[i], next[j]] = [next[j], next[i]];
      commit(next);
    },
    [categories, commit]
  );

  /** 削除。所属タスクは先頭のカテゴリへ移す。戻り値: 移し先の名前（削除できなければ null） */
  const removeCategory = useCallback(
    (id: string): string | null => {
      const cur = categories.find((c) => c.id === id);
      if (!cur || categories.length <= 1) return null;
      const next = categories.filter((c) => c.id !== id);
      commit(next, { renames: [[cur.name, next[0].name]], removedIds: [id] });
      return next[0].name;
    },
    [categories, commit]
  );

  return { categories, addCategory, updateCategory, moveCategory, removeCategory };
}
