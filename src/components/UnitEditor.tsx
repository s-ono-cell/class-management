import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Edit2, Plus, Trash2, X } from 'lucide-react';
import type { UnitPlanItem } from '../types/workspace';

interface UnitEditorProps {
  subjectId: string;
  unitPlans: UnitPlanItem[];
  onAdd: (
    subjectId: string,
    lessonNo: string,
    unit: string,
    hours?: string,
    description?: string
  ) => void;
  onUpdate: (id: string, updates: Partial<UnitPlanItem>) => void;
  onRemove: (id: string) => void;
  onReorder: (subjectId: string, orderedIds: string[]) => void;
  onClose: () => void;
}

const inputCls =
  'rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 py-1 text-xs';

export function UnitEditor({
  subjectId,
  unitPlans,
  onAdd,
  onUpdate,
  onRemove,
  onReorder,
  onClose,
}: UnitEditorProps) {
  const [newNo, setNewNo] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newHours, setNewHours] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [eNo, setENo] = useState('');
  const [eTitle, setETitle] = useState('');
  const [eHours, setEHours] = useState('');
  const [eDesc, setEDesc] = useState('');

  const move = (index: number, dir: -1 | 1) => {
    const t = index + dir;
    if (t < 0 || t >= unitPlans.length) return;
    const ids = unitPlans.map((u) => u.id);
    [ids[index], ids[t]] = [ids[t], ids[index]];
    onReorder(subjectId, ids);
  };

  const startEdit = (u: UnitPlanItem) => {
    setEditId(u.id);
    setENo(u.lessonNo);
    setETitle(u.unit);
    setEHours(u.hours ?? '');
    setEDesc(u.description ?? '');
  };

  const saveEdit = () => {
    if (!editId || !eTitle.trim()) return;
    onUpdate(editId, { lessonNo: eNo.trim(), unit: eTitle.trim(), hours: eHours.trim(), description: eDesc.trim() });
    setEditId(null);
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAdd(subjectId, newNo.trim(), newTitle.trim(), newHours.trim(), newDesc.trim());
    setNewNo('');
    setNewTitle('');
    setNewHours('');
    setNewDesc('');
  };

  return (
    <section className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 bg-[#FEF7E0]/90 dark:bg-amber-950/30 border-b border-amber-200/70 dark:border-amber-900/50">
        <h3 className="text-sm font-semibold text-[#8F4E00] dark:text-amber-100">単元を編集</h3>
        <button type="button" onClick={onClose} aria-label="閉じる" className="cursor-pointer text-slate-500">
          <X className="w-4 h-4" />
        </button>
      </div>

      <form onSubmit={add} className="flex flex-wrap items-end gap-2 p-3 border-b border-slate-200 dark:border-slate-800">
        <label className="text-xs text-slate-500">
          番号
          <input className={`${inputCls} block w-20`} value={newNo} placeholder="単元1" onChange={(e) => setNewNo(e.target.value)} />
        </label>
        <label className="text-xs text-slate-500 flex-1 min-w-[12rem]">
          単元名
          <input className={`${inputCls} block w-full`} value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
        </label>
        <label className="text-xs text-slate-500">
          目安時間
          <input className={`${inputCls} block w-16`} value={newHours} onChange={(e) => setNewHours(e.target.value)} />
        </label>
        <label className="text-xs text-slate-500 basis-full">
          単元の内容
          <textarea className={`${inputCls} block w-full`} rows={2} value={newDesc} onChange={(e) => setNewDesc(e.target.value)} />
        </label>
        <button type="submit" className="inline-flex items-center gap-1 rounded bg-blue-600 px-3 py-1.5 text-xs text-white cursor-pointer">
          <Plus className="w-3.5 h-3.5" />
          追加
        </button>
      </form>

      <ul className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
        {unitPlans.map((u, i) => (
          <li key={u.id} className="flex flex-wrap items-center gap-2 px-3 py-1.5">
            {editId === u.id ? (
              <>
                <input className={`${inputCls} w-20`} value={eNo} onChange={(e) => setENo(e.target.value)} />
                <input className={`${inputCls} flex-1 min-w-[12rem]`} value={eTitle} onChange={(e) => setETitle(e.target.value)} />
                <input className={`${inputCls} w-16`} value={eHours} onChange={(e) => setEHours(e.target.value)} />
                <textarea className={`${inputCls} basis-full`} rows={2} value={eDesc} placeholder="単元の内容" onChange={(e) => setEDesc(e.target.value)} />
                <button type="button" onClick={saveEdit} className="rounded bg-blue-600 px-2 py-1 text-white cursor-pointer">保存</button>
                <button type="button" onClick={() => setEditId(null)} className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 cursor-pointer">取消</button>
              </>
            ) : (
              <>
                <span className="w-16 text-slate-400 tabular-nums">{u.lessonNo}</span>
                <span className="flex-1 text-slate-700 dark:text-slate-200">
                  {u.unit}
                  {u.description && <span className="block text-[10px] text-slate-400 whitespace-pre-wrap">{u.description}</span>}
                </span>
                {u.hours && <span className="text-slate-400 tabular-nums">目安{u.hours}時間</span>}
                <button type="button" aria-label="上へ" disabled={i === 0} onClick={() => move(i, -1)} className="text-slate-400 disabled:opacity-30 cursor-pointer"><ChevronUp className="w-4 h-4" /></button>
                <button type="button" aria-label="下へ" disabled={i === unitPlans.length - 1} onClick={() => move(i, 1)} className="text-slate-400 disabled:opacity-30 cursor-pointer"><ChevronDown className="w-4 h-4" /></button>
                <button type="button" aria-label="編集" onClick={() => startEdit(u)} className="text-slate-400 hover:text-blue-600 cursor-pointer"><Edit2 className="w-3.5 h-3.5" /></button>
                <button
                  type="button"
                  aria-label="削除"
                  onClick={() => {
                    if (window.confirm(`単元「${u.unit}」を削除しますか？（記録は残ります）`)) onRemove(u.id);
                  }}
                  className="text-slate-400 hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </li>
        ))}
        {unitPlans.length === 0 && <li className="px-3 py-3 text-slate-400">単元がありません。上のフォームから追加してください。</li>}
      </ul>
    </section>
  );
}
