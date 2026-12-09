import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Plus, Trash2, X } from 'lucide-react';
import type { StaffTaskInput } from '../hooks/useStaffTasks';
import {
  STAFF_PRIORITIES,
  STAFF_STATUSES,
  categoryColor,
  formatDue,
  type StaffCategory,
  type StaffTask,
  type StaffTaskStatus,
} from '../types/admin';

interface StaffBoardProps {
  tasks: StaffTask[];
  categories: StaffCategory[];
  category: string; // 'ALL' または カテゴリ名
  onAdd: (input: StaffTaskInput) => void;
  onUpdate: (id: string, input: StaffTaskInput) => void;
  onMove: (id: string, status: StaffTaskStatus) => void;
  onRemove: (id: string) => void;
}

type Filter = 'all' | 'soon' | 'important';

const inputCls =
  'w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-sm';

const emptyInput = (category: string, categories: StaffCategory[]): StaffTaskInput => ({
  title: '',
  category: category !== 'ALL' ? category : categories[0]?.name ?? '',
  priority: 'normal',
  dueDate: '',
  note: '',
});

export const StaffBoard = React.memo(function StaffBoard({
  tasks,
  categories,
  category,
  onAdd,
  onUpdate,
  onMove,
  onRemove,
}: StaffBoardProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<{ id: string | null; input: StaffTaskInput } | null>(null);

  const visible = useMemo(
    () =>
      tasks.filter((t) => {
        if (category !== 'ALL' && t.category !== category) return false;
        if (filter === 'important') return t.priority !== 'normal';
        if (filter === 'soon') {
          const d = formatDue(t.dueDate).days;
          return t.status !== 'done' && (t.priority === 'urgent' || (d !== null && d <= 7));
        }
        return true;
      }),
    [tasks, category, filter]
  );

  const submit = () => {
    if (!editing || !editing.input.title.trim()) return;
    if (editing.id) onUpdate(editing.id, editing.input);
    else onAdd(editing.input);
    setEditing(null);
  };

  return (
    <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          校務・行事タスク進行
          <span className="ml-2 text-xs font-normal text-slate-400">
            {category === 'ALL' ? '全' : category} {visible.length}件
          </span>
        </h2>
        <div className="flex rounded-md bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
          {(
            [
              ['all', 'すべて'],
              ['soon', '今週期限・急ぎ'],
              ['important', '重要案件'],
            ] as [Filter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-2.5 py-1 rounded cursor-pointer ${
                filter === id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setEditing({ id: null, input: emptyInput(category, categories) })}
          className="ml-auto inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          校務タスク追加
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2 lg:flex-1 lg:min-h-0">
        {STAFF_STATUSES.map((col, colIdx) => {
          const items = visible.filter((t) => t.status === col.id);
          return (
            <div
              key={col.id}
              className="flex flex-col min-h-[8rem] rounded-md bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 lg:min-h-0"
              style={{ borderTop: `3px solid ${col.color}` }}
            >
              <div className="flex items-center justify-between px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: col.color }} />
                  {col.label}
                </span>
                <span className="rounded-full bg-white dark:bg-slate-800 px-1.5 text-[11px] tabular-nums text-slate-500">
                  {items.length}
                </span>
              </div>
              <div className="app-scroll flex-1 min-h-0 overflow-y-auto space-y-2 p-2">
                {items.map((t) => {
                  const due = formatDue(t.dueDate);
                  const overdue = t.status !== 'done' && due.days !== null && due.days < 0;
                  const near = t.status !== 'done' && due.days !== null && due.days <= 1;
                  const color = categoryColor(t.category, categories);
                  return (
                    <div
                      key={t.id}
                      className="rounded-md border bg-white dark:bg-slate-900 p-2 text-xs shadow-2xs"
                      style={{ borderColor: `${color}66`, borderLeft: `4px solid ${color}` }}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="truncate rounded px-1.5 py-px text-[10px] font-semibold"
                          style={{ backgroundColor: `${color}22`, color }}
                        >
                          {t.category}
                        </span>
                        {t.priority !== 'normal' && (
                          <span
                            className={`shrink-0 rounded px-1.5 py-px text-[10px] font-semibold ${
                              t.priority === 'urgent'
                                ? 'bg-red-100 text-red-600'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {t.priority === 'urgent' ? '急ぎ' : '重要'}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            id: t.id,
                            input: {
                              title: t.title,
                              category: t.category,
                              priority: t.priority,
                              dueDate: t.dueDate,
                              note: t.note,
                            },
                          })
                        }
                        className="mt-1 block w-full text-left font-semibold text-slate-800 dark:text-slate-100 hover:text-indigo-600 cursor-pointer"
                      >
                        {t.title}
                      </button>
                      {t.note && (
                        <p className="mt-1 rounded bg-slate-50 dark:bg-slate-800/60 px-1.5 py-1 text-[11px] text-slate-500 dark:text-slate-400 whitespace-pre-wrap line-clamp-2">
                          {t.note}
                        </p>
                      )}
                      <div className="mt-1.5 flex items-center justify-between">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] tabular-nums ${
                            overdue
                              ? 'font-bold text-red-600'
                              : near
                              ? 'font-semibold text-orange-600'
                              : 'text-slate-400'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          {t.status === 'done' ? '完了' : due.label}
                        </span>
                        <span className="flex gap-1">
                          <button
                            type="button"
                            disabled={colIdx === 0}
                            onClick={() => onMove(t.id, STAFF_STATUSES[colIdx - 1].id)}
                            aria-label="前の列へ"
                            className="rounded border border-slate-200 dark:border-slate-700 p-0.5 text-slate-500 disabled:opacity-30 cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={colIdx === STAFF_STATUSES.length - 1}
                            onClick={() => onMove(t.id, STAFF_STATUSES[colIdx + 1].id)}
                            aria-label="次の列へ"
                            className="rounded border border-slate-200 dark:border-slate-700 p-0.5 text-slate-500 disabled:opacity-30 cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      </div>
                    </div>
                  );
                })}
                {items.length === 0 && (
                  <p className="py-4 text-center text-[11px] text-slate-400">タスクなし</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
          onClick={() => setEditing(null)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-label="校務タスク"
            className="my-8 w-full max-w-md rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold">{editing.id ? '校務タスクを編集' : '校務タスクを追加'}</h3>
              <button type="button" onClick={() => setEditing(null)} aria-label="閉じる" className="cursor-pointer text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              <label className="block text-xs text-slate-500">
                タイトル
                <input
                  autoFocus
                  className={inputCls}
                  value={editing.input.title}
                  onChange={(e) => setEditing({ ...editing, input: { ...editing.input, title: e.target.value } })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      submit();
                    }
                  }}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block text-xs text-slate-500">
                  カテゴリ
                  <select
                    className={inputCls}
                    value={editing.input.category}
                    onChange={(e) => setEditing({ ...editing, input: { ...editing.input, category: e.target.value } })}
                  >
                    {categories.map((c) => (
                      <option key={c.name} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs text-slate-500">
                  優先度
                  <select
                    className={inputCls}
                    value={editing.input.priority}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        input: { ...editing.input, priority: e.target.value as StaffTaskInput['priority'] },
                      })
                    }
                  >
                    {STAFF_PRIORITIES.map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block text-xs text-slate-500">
                期限
                <input
                  type="date"
                  className={inputCls}
                  value={editing.input.dueDate}
                  onChange={(e) => setEditing({ ...editing, input: { ...editing.input, dueDate: e.target.value } })}
                />
              </label>
              <label className="block text-xs text-slate-500">
                メモ
                <textarea
                  rows={3}
                  className={inputCls}
                  value={editing.input.note}
                  onChange={(e) => setEditing({ ...editing, input: { ...editing.input, note: e.target.value } })}
                />
              </label>
            </div>
            <div className="mt-4 flex items-center gap-2">
              {editing.id && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('このタスクを削除しますか？')) {
                      onRemove(editing.id!);
                      setEditing(null);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1.5 text-xs text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  削除
                </button>
              )}
              <button type="button" onClick={() => setEditing(null)} className="ml-auto rounded border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs cursor-pointer">
                取消
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={!editing.input.title.trim()}
                className="rounded bg-indigo-600 px-3 py-1.5 text-xs text-white disabled:opacity-40 cursor-pointer"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
});
