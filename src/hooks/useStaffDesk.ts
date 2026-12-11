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
import { sanitizeBoundedString, sanitizeIconKey, sanitizeUrl } from '../lib/firestoreValidation';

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
  /** 'favicon'（自動）または アイコンキー。空は文字なし */
  icon: string;
  order?: number;
  createdAt: number;
}
export interface StaffLinkInput {
  group: string;
  label: string;
  url: string;
  icon: string;
}

export interface StaffLinkGroup {
  id: string;
  name: string;
  order: number;
}

export const DEFAULT_LINK_GROUPS = ['ネットワーク管理', '生徒端末・アカウント'];

const ms = (v: unknown): number =>
  v instanceof Timestamp ? v.toMillis() : typeof v === 'number' ? v : Date.now();

function cleanLink(i: StaffLinkInput) {
  return {
    group: sanitizeBoundedString(i.group, 40),
    label: sanitizeBoundedString(i.label, 80),
    url: sanitizeUrl(i.url),
    icon: sanitizeIconKey(i.icon),
  };
}

/** 校務ワークスペース下部: やること（校務）と、よく使うファイルのリンク集 */
export function useStaffDesk() {
  const { user, authReady } = useAuth();
  const uid = user?.uid ?? null;
  const [todos, setTodos] = useState<StaffTodo[]>([]);
  const [links, setLinks] = useState<StaffLink[]>([]);
  const [groups, setGroups] = useState<StaffLinkGroup[]>([]);
  const [groupsLoaded, setGroupsLoaded] = useState(false);
  const [linksLoaded, setLinksLoaded] = useState(false);

  useEffect(() => {
    if (!authReady || !uid) {
      setTodos([]);
      setLinks([]);
      setGroups([]);
      setGroupsLoaded(false);
      setLinksLoaded(false);
      return;
    }
    const tp = `users/${uid}/staffTodos`;
    const lp = `users/${uid}/staffLinks`;
    const gp = `users/${uid}/staffLinkGroups`;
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
      (snap) => {
        setLinksLoaded(true);
        setLinks(
          snap.docs
            .map((d) => {
              const x = d.data({ serverTimestamps: 'estimate' });
              return {
                id: d.id,
                group: String(x.group ?? ''),
                label: String(x.label ?? ''),
                url: String(x.url ?? ''),
                icon: typeof x.icon === 'string' ? x.icon : 'favicon',
                order: typeof x.order === 'number' ? x.order : undefined,
                createdAt: ms(x.createdAt),
              } as StaffLink;
            })
            .sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, lp)
    );
    const u3 = onSnapshot(
      query(collection(db, gp), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        setGroups(
          snap.docs
            .map((d) => {
              const x = d.data({ serverTimestamps: 'estimate' });
              return { id: d.id, name: String(x.name ?? ''), order: Number(x.order) || 0 };
            })
            .sort((a, b) => a.order - b.order)
        );
        setGroupsLoaded(true);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, gp)
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, [authReady, uid]);

  // 初回: 既定グループ（と、すでにあるリンクのグループ）をグループ一覧として保存
  useEffect(() => {
    if (!uid || !groupsLoaded || !linksLoaded || groups.length > 0) return;
    const names = [...DEFAULT_LINK_GROUPS];
    links.forEach((l) => {
      if (!names.includes(l.group)) names.push(l.group);
    });
    names.forEach((name, i) => {
      const id = `g-${i + 1}`;
      void setDoc(doc(db, 'users', uid, 'staffLinkGroups', id), {
        ownerId: uid,
        name,
        order: i + 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `users/${uid}/staffLinkGroups/${id}`));
    });
  }, [uid, groupsLoaded, linksLoaded, groups.length, links]);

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

  /** 同じグループ内でリンクを前後に移動（全件に連番を振り直す） */
  const moveLink = useCallback(
    (id: string, dir: -1 | 1) => {
      if (!uid) return;
      const target = links.find((l) => l.id === id);
      if (!target) return;
      const list = links.filter((l) => l.group === target.group);
      const i = list.findIndex((l) => l.id === id);
      const j = i + dir;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      const batch = writeBatch(db);
      list.forEach((l, idx) => {
        if (l.order !== idx + 1) {
          batch.update(doc(db, 'users', uid, 'staffLinks', l.id), { order: idx + 1, updatedAt: serverTimestamp() });
        }
      });
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/staffLinks`));
    },
    [uid, links]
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

  const addGroup = useCallback(
    (name: string) => {
      if (!uid) return;
      const n = sanitizeBoundedString(name, 40);
      if (!n || groups.some((g) => g.name === n)) return;
      const id = crypto.randomUUID();
      const order = groups.reduce((m, g) => Math.max(m, g.order), 0) + 1;
      void setDoc(doc(db, 'users', uid, 'staffLinkGroups', id), {
        ownerId: uid,
        name: n,
        order,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `users/${uid}/staffLinkGroups/${id}`));
    },
    [uid, groups]
  );

  const renameGroup = useCallback(
    (id: string, name: string) => {
      if (!uid) return;
      const n = sanitizeBoundedString(name, 40);
      const g = groups.find((x) => x.id === id);
      if (!g || !n || n === g.name || groups.some((x) => x.name === n)) return;
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid, 'staffLinkGroups', id), { name: n, updatedAt: serverTimestamp() });
      links
        .filter((l) => l.group === g.name)
        .forEach((l) => batch.update(doc(db, 'users', uid, 'staffLinks', l.id), { group: n, updatedAt: serverTimestamp() }));
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/staffLinkGroups/${id}`));
    },
    [uid, groups, links]
  );

  const moveGroup = useCallback(
    (id: string, dir: -1 | 1) => {
      if (!uid) return;
      const i = groups.findIndex((g) => g.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= groups.length) return;
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid, 'staffLinkGroups', groups[i].id), { order: groups[j].order, updatedAt: serverTimestamp() });
      batch.update(doc(db, 'users', uid, 'staffLinkGroups', groups[j].id), { order: groups[i].order, updatedAt: serverTimestamp() });
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/staffLinkGroups`));
    },
    [uid, groups]
  );

  /** グループとその中のリンクを削除 */
  const removeGroup = useCallback(
    (id: string) => {
      if (!uid) return;
      const g = groups.find((x) => x.id === id);
      if (!g) return;
      const batch = writeBatch(db);
      batch.delete(doc(db, 'users', uid, 'staffLinkGroups', id));
      links.filter((l) => l.group === g.name).forEach((l) => batch.delete(doc(db, 'users', uid, 'staffLinks', l.id)));
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.DELETE, `users/${uid}/staffLinkGroups/${id}`));
    },
    [uid, groups, links]
  );

  return { groups, addGroup, renameGroup, moveGroup, removeGroup, todos, links, addTodo, updateTodo, removeTodo, clearDoneTodos, saveLink, removeLink, moveLink };
}
