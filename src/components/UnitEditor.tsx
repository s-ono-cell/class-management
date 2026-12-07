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
  const [newText, setNewText] = useState('');
  const [newHours, setNewHours] = useState('');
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

  // 1行目=単元番号 / 2行目=単元名 / 3行目以降=単元の内容。空行で区切ると複数単元をまとめて追加
  const parsed = newText
    .split(/\n\s*\n/)
    .map((block) => block.split('\n').map((l) => l.trim()))
    .filter((lines) => lines.some(Boolean))
    .map((lines) => {
      const [first = '', second, ...rest] = lines;
      if (second === undefined) return { no: '', title: first, desc: '' };
      return { no: first, title: second, desc: rest.join('\n').trim() };
    })
    .filter((u) => u.title);

  const add = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (parsed.length === 0) return;
    for (const u of parsed) onAdd(subjectId, u.no, u.title, newHours.trim(), u.desc);
    setNewText('');
    setNewHours('');
  };

  return (
    <section className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 bg-[#FEF7E0]/90 dark:bg-amber-950/30 border-b border-amber-200/70 dark:border-amber-900/50">
        <h3 className="text-sm font-semibold text-[#8F4E00] dark:text-amber-100">単元を編集</h3>
        <button type="button" onClick={onClose} aria-label="閉じる" className="cursor-pointer text-slate-500">
          <X className="w-4 h-4" />
        </button>
      </div>

      <form onSubmit={add} className="space-y-2 p-3 border-b border-slate-200 dark:border-slate-800">
        <label className="block text-xs text-slate-500">
          1行目: 単元番号 / 2行目: 単元名 / 3行目以降: 単元の内容（空行で区切ると複数の単元をまとめて追加）
          <textarea
            className={`${inputCls} mt-1 block w-full`}
            rows={4}
            value={newText}
            placeholder={'単元1\n情報社会の特徴\n情報の特性、メディアの特徴など'}
            onChange={(e) => setNewText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
                e.preventDefault();
                add();
              }
            }}
          />
        </label>
        <div className="flex items-center gap-3">
          <label className="text-xs text-slate-500">
            目安時間（任意・全単元共通）
            <input className={`${inputCls} ml-2 w-16`} value={newHours} onChange={(e) => setNewHours(e.target.value)} />
          </label>
          <span className="text-xs text-slate-400">{parsed.length > 0 ? `${parsed.length}件を追加` : ''}</span>
          <button type="submit" disabled={parsed.length === 0} className="ml-auto inline-flex items-center gap-1 rounded bg-blue-600 px-3 py-1.5 text-xs text-white disabled:opacity-40 cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            追加（Ctrl+Enter）
          </button>
        </div>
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
