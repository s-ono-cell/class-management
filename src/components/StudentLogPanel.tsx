import React, { useMemo, useState } from 'react';
import { AlertTriangle, Plus, ShieldAlert, Trash2, X } from 'lucide-react';
import type { StudentLogInput } from '../hooks/useStudentLogs';
import { STUDENT_LOG_KINDS, STUDENT_LOG_TAGS, type StudentLog } from '../types/admin';

interface Props {
  logs: StudentLog[];
  onSave: (id: string | null, input: StudentLogInput) => void;
  onToggleFollowUp: (id: string, v: boolean) => void;
  onRemove: (id: string) => void;
}

const cls = 'w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-sm';
const today = () => new Date().toISOString().slice(0, 10);
const empty = (): StudentLogInput => ({ date: today(), grade: '', className: '', initials: '', kind: 'student', tags: [], body: '', followUp: false });

export const StudentLogPanel = React.memo(function StudentLogPanel({ logs, onSave, onToggleFollowUp, onRemove }: Props) {
  const [onlyFollow, setOnlyFollow] = useState(false);
  const [tag, setTag] = useState('');
  const [editing, setEditing] = useState<{ id: string | null; input: StudentLogInput } | null>(null);

  const list = useMemo(() => logs.filter((l) => (!onlyFollow || l.followUp) && (!tag || l.tags.includes(tag))), [logs, onlyFollow, tag]);
  const followCount = logs.filter((l) => l.followUp).length;
  const kindLabel = (k: string) => STUDENT_LOG_KINDS.find((x) => x.id === k)?.label ?? k;

  const submit = () => {
    if (!editing) return;
    onSave(editing.id, editing.input);
    setEditing(null);
  };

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
        <button type="button" onClick={() => setEditing({ id: null, input: empty() })}
          className="ml-auto inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 cursor-pointer">
          <Plus className="w-3.5 h-3.5" />対応を記録
        </button>
      </div>
      <p className="mb-2 flex items-start gap-1.5 rounded bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-px" />
        生徒の実名は入力せず、学年・クラス・イニシャル（または出席番号）で記録してください。ヘッダーの「名前を伏せる」で画面上の個人情報をぼかせます。
      </p>

      <div className="app-scroll lg:flex-1 lg:min-h-0 overflow-y-auto">
        {list.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">記録がありません</p>
        ) : (
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-white dark:bg-slate-900 text-left text-slate-500">
              <tr className="border-b border-slate-200 dark:border-slate-700">
                <th className="py-1.5 pr-2 w-20">日付</th><th className="pr-2 w-28">学年・クラス</th><th className="pr-2 w-20">対象</th>
                <th className="pr-2 w-24">種別</th><th className="pr-2">内容・タグ</th><th className="w-20 text-center">フォロー</th><th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {list.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 dark:border-slate-800 align-top hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <td className="py-2 pr-2 tabular-nums text-slate-500">{l.date.slice(5).replace('-', '/')}</td>
                  <td className="pr-2" data-private>{[l.grade, l.className].filter(Boolean).join(' ')}</td>
                  <td className="pr-2 font-semibold" data-private>{l.initials}</td>
                  <td className="pr-2">{kindLabel(l.kind)}</td>
                  <td className="pr-2">
                    <button type="button" onClick={() => setEditing({ id: l.id, input: { date: l.date, grade: l.grade, className: l.className, initials: l.initials, kind: l.kind, tags: l.tags, body: l.body, followUp: l.followUp } })}
                      className="block w-full text-left whitespace-pre-wrap cursor-pointer hover:text-indigo-600" data-private>{l.body || '（内容なし）'}</button>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {l.tags.map((t) => <span key={t} className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-px text-[10px] text-slate-600 dark:text-slate-300">{t}</span>)}
                    </div>
                  </td>
                  <td className="text-center">
                    <input type="checkbox" checked={l.followUp} onChange={(e) => onToggleFollowUp(l.id, e.target.checked)} aria-label="要フォロー" className="cursor-pointer" />
                  </td>
                  <td>
                    <button type="button" aria-label="削除" onClick={() => { if (window.confirm('この記録を削除しますか？')) onRemove(l.id); }} className="text-slate-300 hover:text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onClick={() => setEditing(null)} role="presentation">
          <div role="dialog" aria-label="対応記録" className="my-8 w-full max-w-lg rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold">{editing.id ? '対応記録を編集' : '対応を記録'}</h3>
              <button type="button" onClick={() => setEditing(null)} aria-label="閉じる" className="cursor-pointer text-slate-400"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2.5 text-xs text-slate-500">
              <div className="grid grid-cols-2 gap-2">
                <label>日付<input type="date" className={cls} value={editing.input.date} onChange={(e) => setEditing({ ...editing, input: { ...editing.input, date: e.target.value } })} /></label>
                <label>種別
                  <select className={cls} value={editing.input.kind} onChange={(e) => setEditing({ ...editing, input: { ...editing.input, kind: e.target.value as StudentLogInput['kind'] } })}>
                    {STUDENT_LOG_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label>学年<input className={cls} placeholder="高1" value={editing.input.grade} onChange={(e) => setEditing({ ...editing, input: { ...editing.input, grade: e.target.value } })} /></label>
                <label>クラス<input className={cls} placeholder="A組" value={editing.input.className} onChange={(e) => setEditing({ ...editing, input: { ...editing.input, className: e.target.value } })} /></label>
                <label>イニシャル等<input className={cls} placeholder="T.S / 12番" value={editing.input.initials} onChange={(e) => setEditing({ ...editing, input: { ...editing.input, initials: e.target.value } })} /></label>
              </div>
              <div>
                タグ
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {STUDENT_LOG_TAGS.map((t) => {
                    const on = editing.input.tags.includes(t);
                    return (
                      <button key={t} type="button" onClick={() => setEditing({ ...editing, input: { ...editing.input, tags: on ? editing.input.tags.filter((x) => x !== t) : [...editing.input.tags, t] } })}
                        className={`rounded-full border px-2.5 py-0.5 cursor-pointer ${on ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'}`}>{t}</button>
                    );
                  })}
                </div>
              </div>
              <label className="block">内容
                <textarea rows={5} className={cls} value={editing.input.body} onChange={(e) => setEditing({ ...editing, input: { ...editing.input, body: e.target.value } })} />
              </label>
              <label className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                <input type="checkbox" checked={editing.input.followUp} onChange={(e) => setEditing({ ...editing, input: { ...editing.input, followUp: e.target.checked } })} />要フォロー
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="rounded border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs cursor-pointer">取消</button>
              <button type="button" onClick={submit} disabled={!editing.input.body.trim() && !editing.input.initials.trim()} className="rounded bg-indigo-600 px-3 py-1.5 text-xs text-white disabled:opacity-40 cursor-pointer">保存</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
});
