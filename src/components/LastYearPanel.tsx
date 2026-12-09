import React, { useMemo, useState } from 'react';
import { History, Plus, Repeat, Trash2 } from 'lucide-react';
import type { StaffRecurringInput } from '../hooks/useStaffExtras';
import type { StaffTaskInput } from '../hooks/useStaffTasks';
import {
  RECUR_PERIODS,
  categoryColor,
  recurDueDate,
  type RecurPeriod,
  type StaffCategory,
  type StaffRecurring,
  type StaffTask,
} from '../types/admin';

interface Props {
  tasks: StaffTask[];
  categories: StaffCategory[];
  recurring: StaffRecurring[];
  onAddTask: (input: StaffTaskInput) => void;
  onSaveRecurring: (id: string | null, input: StaffRecurringInput) => void;
  onMarkAdded: (id: string, year: number) => void;
  onRemoveRecurring: (id: string) => void;
}

const cls = 'rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs';
const DAY = 86400000;

export const LastYearPanel = React.memo(function LastYearPanel({ tasks, categories, recurring, onAddTask, onSaveRecurring, onMarkAdded, onRemoveRecurring }: Props) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const [form, setForm] = useState<StaffRecurringInput>({ title: '', category: categories[0]?.name ?? '', month, period: 'early', note: '' });

  // 去年の今頃（前後30日）に完了したタスク
  const lastYear = useMemo(() => {
    const center = new Date(year - 1, now.getMonth(), now.getDate()).getTime();
    return tasks
      .filter((t) => t.completedAt && Math.abs(t.completedAt - center) <= 30 * DAY)
      .sort((a, b) => (a.completedAt ?? 0) - (b.completedAt ?? 0));
  }, [tasks, year, now]);

  const isNear = (r: StaffRecurring) => r.month === month || r.month === (month % 12) + 1;
  const near = recurring.filter(isNear);

  const addThisYear = (r: StaffRecurring) => {
    onAddTask({ title: r.title, category: r.category, priority: 'normal', dueDate: recurDueDate(r.month, r.period, year), note: r.note });
    onMarkAdded(r.id, year);
  };
  const registerFromDone = (t: StaffTask) => {
    const d = new Date(t.completedAt ?? Date.now());
    const day = d.getDate();
    onSaveRecurring(null, { title: t.title, category: t.category, month: d.getMonth() + 1, period: day <= 10 ? 'early' : day <= 20 ? 'mid' : 'late', note: t.note });
  };

  return (
    <section className="app-scroll rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 lg:flex-1 lg:min-h-0 lg:overflow-y-auto space-y-5">
      <div>
        <h2 className="flex items-center gap-1.5 text-sm font-bold"><History className="w-4 h-4 text-indigo-500" />去年の今頃（{year - 1}年 {month}月前後に完了）</h2>
        {lastYear.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">該当する完了タスクはありません。タスクを「完了」にすると、来年ここに表示されます。</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {lastYear.map((t) => (
              <li key={t.id} className="flex items-center gap-2 rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs" style={{ borderLeft: `4px solid ${categoryColor(t.category, categories)}` }}>
                <span className="tabular-nums text-slate-400">{new Date(t.completedAt!).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' })}</span>
                <span className="flex-1 font-semibold">{t.title}</span>
                <button type="button" onClick={() => onAddTask({ title: t.title, category: t.category, priority: 'normal', dueDate: '', note: t.note })}
                  className="rounded border border-slate-300 dark:border-slate-600 px-2 py-0.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">今年も追加</button>
                <button type="button" onClick={() => registerFromDone(t)}
                  className="rounded border border-indigo-300 text-indigo-600 px-2 py-0.5 cursor-pointer hover:bg-indigo-50">毎年の予定に登録</button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h2 className="flex items-center gap-1.5 text-sm font-bold"><Repeat className="w-4 h-4 text-indigo-500" />毎年の予定（今月・来月）</h2>
        {near.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">今月・来月の毎年の予定はありません。</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {near.map((r) => (
              <li key={r.id} className="flex items-center gap-2 rounded border border-amber-200 bg-amber-50/60 dark:bg-amber-950/20 px-2.5 py-1.5 text-xs">
                <span className="font-semibold tabular-nums">{r.month}月{RECUR_PERIODS.find((p) => p.id === r.period)?.label}</span>
                <span className="flex-1">{r.title}</span>
                {r.lastAddedYear === year ? (
                  <span className="text-emerald-600">{year}年分 追加済み</span>
                ) : (
                  <button type="button" onClick={() => addThisYear(r)} className="rounded bg-indigo-600 px-2.5 py-0.5 text-white cursor-pointer">今年分をタスクに追加</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h2 className="text-sm font-bold">毎年の予定 一覧・登録</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input className={`${cls} flex-1 min-w-[12rem]`} placeholder="予定名（例: 学校説明会 資料作成）" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <select className={cls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {categories.map((c) => <option key={c.name}>{c.name}</option>)}
          </select>
          <select className={cls} value={form.month} onChange={(e) => setForm({ ...form, month: Number(e.target.value) })}>
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}月</option>)}
          </select>
          <select className={cls} value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value as RecurPeriod })}>
            {RECUR_PERIODS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <button type="button" disabled={!form.title.trim()} onClick={() => { onSaveRecurring(null, form); setForm({ ...form, title: '', note: '' }); }}
            className="inline-flex items-center gap-1 rounded bg-indigo-600 px-3 py-1 text-xs text-white disabled:opacity-40 cursor-pointer"><Plus className="w-3.5 h-3.5" />登録</button>
        </div>
        <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {recurring.length === 0 && <li className="py-3 text-slate-400">未登録</li>}
          {recurring.map((r) => (
            <li key={r.id} className="flex items-center gap-2 py-1.5">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: categoryColor(r.category, categories) }} />
              <span className="w-16 tabular-nums text-slate-500">{r.month}月{RECUR_PERIODS.find((p) => p.id === r.period)?.label}</span>
              <span className="flex-1">{r.title}</span>
              <span className="text-slate-400">{r.lastAddedYear ? `${r.lastAddedYear}年に追加` : ''}</span>
              <button type="button" aria-label="削除" onClick={() => { if (window.confirm(`「${r.title}」を削除しますか？`)) onRemoveRecurring(r.id); }} className="text-slate-400 hover:text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
});
