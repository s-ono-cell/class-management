import { useCallback, useEffect, useRef, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from '../lib/firestore';
import { useAuth } from '../contexts/AuthContext';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';

export interface Goal {
  text: string;
  done: boolean;
}
export interface AnnounceTemplate {
  id: string;
  title: string;
  text: string;
}
/** 端末をまたいで共有する、利用者ごとの小さな状態（Firestore の1ドキュメント: users/{uid}/userState/main） */
export interface UserState {
  goalsDate: string;
  goals: Goal[];
  templates: AnnounceTemplate[];
  hiddenBlocks: string[];
}
const EMPTY: UserState = { goalsDate: '', goals: [], templates: [], hiddenBlocks: [] };

function parse(x: Record<string, unknown>): UserState {
  const goals = Array.isArray(x.goals)
    ? x.goals.slice(0, 3).map((g) => ({ text: String((g as Goal)?.text ?? '').slice(0, 120), done: Boolean((g as Goal)?.done) }))
    : [];
  const templates = Array.isArray(x.templates)
    ? x.templates
        .filter((t) => t && typeof (t as AnnounceTemplate).id === 'string' && typeof (t as AnnounceTemplate).text === 'string')
        .slice(0, 30)
        .map((t) => ({
          id: String((t as AnnounceTemplate).id).slice(0, 60),
          title: String((t as AnnounceTemplate).title ?? '').slice(0, 40),
          text: String((t as AnnounceTemplate).text).slice(0, 5000),
        }))
    : [];
  const hiddenBlocks = Array.isArray(x.hiddenBlocks) ? x.hiddenBlocks.filter((b): b is string => typeof b === 'string').slice(0, 10) : [];
  return { goalsDate: typeof x.goalsDate === 'string' ? x.goalsDate.slice(0, 10) : '', goals, templates, hiddenBlocks };
}

export function useUserState() {
  const { user, authReady } = useAuth();
  const uid = user?.uid ?? null;
  const [state, setState] = useState<UserState>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const pending = useRef<Partial<UserState>>({});
  const timer = useRef<number | null>(null);
  const uidRef = useRef(uid);
  uidRef.current = uid;

  const flush = useCallback(() => {
    timer.current = null;
    const u = uidRef.current;
    const data = pending.current;
    pending.current = {};
    if (!u || Object.keys(data).length === 0) return;
    const path = `users/${u}/userState/main`;
    void setDoc(doc(db, 'users', u, 'userState', 'main'), { ownerId: u, ...data, updatedAt: serverTimestamp() }, { merge: true }).catch((err) =>
      handleFirestoreError(err, OperationType.UPDATE, path)
    );
  }, []);

  useEffect(() => {
    if (!authReady || !uid) {
      setState(EMPTY);
      setLoaded(false);
      return;
    }
    const path = `users/${uid}/userState/main`;
    const unsub = onSnapshot(
      doc(db, 'users', uid, 'userState', 'main'),
      (snap) => {
        // 自分の入力が書き込み待ちの間は、受信した値で上書きしない（入力中の文字が戻るのを防ぐ）
        if (Object.keys(pending.current).length === 0) setState(snap.exists() ? parse(snap.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>) : EMPTY);
        setLoaded(true);
      },
      (err) => handleFirestoreError(err, OperationType.GET, path)
    );
    return () => {
      unsub();
      if (timer.current) window.clearTimeout(timer.current);
      flush();
    };
  }, [authReady, uid, flush]);

  /** 画面にはすぐ反映し、クラウドへは少し待ってまとめて書く */
  const update = useCallback(
    (patch: Partial<UserState>) => {
      setState((p) => ({ ...p, ...patch }));
      pending.current = { ...pending.current, ...patch };
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, 700);
    },
    [flush]
  );

  return { state, loaded, update };
}
