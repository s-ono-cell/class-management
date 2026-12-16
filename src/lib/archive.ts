import { doc, serverTimestamp, writeBatch } from './firestore';
import { OperationType, db, handleFirestoreError } from './firebase';

export type ArchiveKind = 'inbox' | 'task' | 'todo' | 'card';
export const ARCHIVE_KIND_LABEL: Record<ArchiveKind, string> = {
  inbox: 'あとで受信箱',
  task: '校務タスク',
  todo: 'やることリスト',
  card: '定型作業',
};

export interface ArchiveEntry {
  kind: ArchiveKind;
  text: string;
  /** 依頼元・カテゴリ・期限など補足（1行） */
  meta?: string;
  done: boolean;
  /** 元の作成日（定型作業は完了日）。YYYY-MM-DD */
  itemAt?: string;
  /** 同じ内容の二重保存を避けたいときの固定ID */
  id?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const ymdOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** 年度（4月始まり）。例: 2026-12-16 → 2026、2027-02-01 → 2026 */
export function fiscalYear(ymd: string): number {
  const y = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(5, 7));
  return m >= 4 ? y : y - 1;
}

/** 削除・完了の前に呼ぶ。内容を users/{uid}/archive に残す（失敗しても本体の削除は止めない） */
export function archiveEntries(uid: string, entries: ArchiveEntry[]) {
  if (entries.length === 0) return;
  const today = ymdOf(Date.now());
  for (let i = 0; i < entries.length; i += 400) {
    const batch = writeBatch(db);
    for (const e of entries.slice(i, i + 400)) {
      const text = e.text.trim().slice(0, 300);
      if (!text) continue;
      const itemAt = e.itemAt && /^\d{4}-\d{2}-\d{2}$/.test(e.itemAt) ? e.itemAt : today;
      const id = e.id ?? crypto.randomUUID();
      batch.set(doc(db, 'users', uid, 'archive', id), {
        ownerId: uid,
        kind: e.kind,
        text,
        meta: (e.meta ?? '').slice(0, 400),
        done: e.done,
        itemAt,
        fy: fiscalYear(itemAt),
        archivedAt: serverTimestamp(),
      });
    }
    void batch.commit().catch((err) => handleFirestoreError(err, OperationType.CREATE, `users/${uid}/archive`));
  }
}
