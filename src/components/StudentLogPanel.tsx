import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import type { StudentLogInput } from '../hooks/useStudentLogs';
import { STUDENT_LOG_KINDS, STUDENT_LOG_TAGS, type StudentLog } from '../types/admin';

interface Props {
  logs: StudentLog[];
  onSave: (id: string | null, input: StudentLogInput) => void;
  onToggleFollowUp: (id: string, v: boolean) => void;
  onRemove: (id: string) => void;
}

const field =
  'rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400';
const today = () => new Date().toISOString().slice(0, 10);
const emptyDraft = (): StudentLogInput => ({ date: today(), grade: '', className: '', initials: '', kind: 'student', tags: [], body: '', followUp: false });
const toDraft = (l: StudentLog): StudentLogInput => ({ date: l.date, grade: l.grade, className: l.className, initials: l.initials, kind: l.kind, tags: l.tags, body: l.body, followUp: l.followUp });
const same = (a: StudentLogInput, b: StudentLogInput) =>
  a.date === b.date && a.grade === b.grade && a.className === b.className && a.initials === b.initials &&
  a.kind === b.kind && a.body === b.body && a.followUp === b.followUp && a.tags.join('\n') === b.tags.join('\n');

interface RowProps {
  log: StudentLog | null; // null = 新規
  onSave: (id: string | null, input: StudentLogInput) => void;
  onRemove?: (id: string) => void;
  onDone?: () => void;
}

/** 1件分。既存は直接編集（入力欄を離れると自動保存）、新規は「保存」で登録 */
const LogRow = React.memo(function LogRow({ log, onSave, onRemove, onDone }: RowProps) {
  const [draft, setDraft] = useState<StudentLogInput>(() => (log ? toDraft(log) : emptyDraft()));
  const areaRef = useRef<HTMLTextAreaElement | null>(null);

  // 外部（他端末・保存後）の更新を反映。編集中のものは上書きしない
  const logKey = log ? JSON.stringify(toDraft(log)) : '';
  useEffect(() => {
    if (log && document.activeElement?.closest?.(`[data-row="${log.id}"]`) == null) setDraft(toDraft(log));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logKey]);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 72)}px`;
  }, [draft.body]);

  const commit = (next: StudentLogInput) => {
    if (!log) return;
    if (!same(next, toDraft(log))) onSave(log.id, next);
  };
  const update = (patch: Partial<StudentLogInput>, saveNow = false) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    if (saveNow) commit(next);
  };
  const canSave = draft.body.trim() !== '' || draft.initials.trim() !== '';

  return (
    <div
      data-row={log?.id ?? 'new'}
      onBlur={() => commit(draft)}
      className={`rounded-lg border bg-white dark:bg-slate-900 p-2.5 ${
        log ? 'border-slate-200 dark:border-slate-800' : 'border-indigo-300 ring-1 ring-indigo-200'
      } ${log?.followUp ? 'border-l-4 border-l-amber-400' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <input type="date" aria-label="日付" className={field} value={draft.date} onChange={(e) => update({ date: e.target.value })} />
        <input aria-label="学年" placeholder="学年（高1）" className={`${field} w-24`} value={draft.grade} onChange={(e) => update({ grade: e.target.value })} />
        <input aria-label="クラス" placeholder="クラス（A組）" className={`${field} w-24`} value={draft.className} onChange={(e) => update({ className: e.target.value })} />
        <input aria-label="イニシャル等" placeholder="イニシャル / 番号" className={`${field} w-32`} value={draft.initials} onChange={(e) => update({ initials: e.target.value })} />
        <select aria-label="種別" className={field} value={draft.kind} onChange={(e) => update({ kind: e.target.value as StudentLogInput['kind'] }, true)}>
          {STUDENT_LOG_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
        </select>
        <label className="ml-1 inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
          <input type="checkbox" checked={draft.followUp} onChange={(e) => update({ followUp: e.target.checked }, true)} className="cursor-pointer" />
          <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />要フォロー
        </label>
        {log && onRemove && (
          <button type="button" aria-label="削除" onClick={() => { if (window.confirm('この記録を削除しますか？')) onRemove(log.id); }} className="ml-auto text-slate-300 hover:text-red-600 cursor-pointer">
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="mt-1.5 flex flex-wrap gap-1">
        {STUDENT_LOG_TAGS.map((t) => {
          const on = draft.tags.includes(t);
          return (
            <button key={t} type="button" onClick={() => update({ tags: on ? draft.tags.filter((x) => x !== t) : [...draft.tags, t] }, true)}
              className={`rounded-full border px-2 py-px text-[11px] cursor-pointer ${on ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400'}`}>{t}</button>
          );
        })}
      </div>

      <textarea
        ref={areaRef}
        aria-label="内容"
        placeholder="対応の内容を入力（入力欄を離れると自動保存）"
        value={draft.body}
        onChange={(e) => update({ body: e.target.value })}
        className={`${field} mt-1.5 block w-full resize-none leading-relaxed text-sm`}
      />

      {!log && (
        <div className="mt-2 flex justify-end gap-2">
          <button type="button" onClick={onDone} className="rounded border border-slate-300 dark:border-slate-700 px-3 py-1 text-xs cursor-pointer">取消</button>
          <button type="button" disabled={!canSave} onClick={() => { onSave(null, draft); onDone?.(); }} className="rounded bg-indigo-600 px-4 py-1 text-xs text-white disabled:opacity-40 cursor-pointer">保存</button>
        </div>
      )}
    </div>
  );
});

export const StudentLogPanel = React.memo(function StudentLogPanel({ logs, onSave, onRemove }: Props & { onToggleFollowUp?: unknown }) {
  const [onlyFollow, setOnlyFollow] = useState(false);
  const [tag, setTag] = useState('');
  const [adding, setAdding] = useState(false);

  const list = useMemo(() => logs.filter((l) => (!onlyFollow || l.followUp) && (!tag || l.tags.includes(tag))), [logs, onlyFollow, tag]);
  const followCount = logs.filter((l) => l.followUp).length;

  return (
    <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col">
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <h2 className="text-sm font-bold">生徒・保護者対応ログ</h2>
        <button type="button" onClick={() => setOnlyFollow((v) => !v)}
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs cursor-pointer border ${onlyFollow ? 'bg-amber-500 text-white border-amber-500' : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}>
          <AlertTriangle className="w-3.5 h-3.5" />要フォロー {followCount}
        </button>
        <select className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs" value={tag} onChange={(e) => setTag(e.target.value)}>
          <option value="">タグ: すべて</option>
          {STUDENT_LOG_TAGS.map((t) => <option key={t}>{t}</option>)}
        </select>
        <button type="button" onClick={() => setAdding(true)} disabled={adding}
          className="ml-auto inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-40 cursor-pointer">
          <Plus className="w-3.5 h-3.5" />対応を記録
        </button>
      </div>
      <p className="mb-2 flex items-start gap-1.5 rounded bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-px" />
        生徒の実名は入力せず、学年・クラス・イニシャル（または出席番号）で記録してください。
      </p>

      <div className="app-scroll lg:flex-1 lg:min-h-0 overflow-y-auto space-y-2 pr-1">
        {adding && <LogRow log={null} onSave={onSave} onDone={() => setAdding(false)} />}
        {list.length === 0 && !adding ? (
          <p className="py-8 text-center text-xs text-slate-400">記録がありません</p>
        ) : (
          list.map((l) => <LogRow key={l.id} log={l} onSave={onSave} onRemove={onRemove} />)
        )}
      </div>
    </section>
  );
});
