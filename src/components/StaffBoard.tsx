import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Plus, Trash2, X } from 'lucide-react';
import type { StaffTaskInput } from '../hooks/useStaffTasks';
import {
  STAFF_PRIORITIES,
  STAFF_STATUSES,
  categoryColor,
  formatDue,
  type StaffCategory,
  type StaffTask,
  type StaffTaskBall,
  type StaffTaskStatus,
} from '../types/admin';

interface StaffBoardProps {
  isSettingsMode: boolean;
  tasks: StaffTask[];
  categories: StaffCategory[];
  category: string; // 'ALL' または カテゴリ名
  onAdd: (input: StaffTaskInput) => void;
  onUpdate: (id: string, input: StaffTaskInput) => void;
  onMove: (id: string, status: StaffTaskStatus) => void;
  onSetBall: (id: string, ball: StaffTaskBall) => void;
  onRemove: (id: string) => void;
}

type Filter = 'all' | 'soon' | 'important' | 'mine';

const inputCls =
  'w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-sm';

const emptyInput = (category: string, categories: StaffCategory[]): StaffTaskInput => ({
  title: '',
  category: category !== 'ALL' ? category : categories[0]?.name ?? '',
  priority: 'normal',
  dueDate: '',
  note: '',
});

function BallIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
      <circle cx="8" cy="8" r="7" fill="currentColor" />
      <path d="M2.2 5.2c3.2 1.2 8.4 1.2 11.6 0M2.2 10.8c3.2-1.2 8.4-1.2 11.6 0" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="1" />
    </svg>
  );
}

/**
 * ボールの所在: 左の枠にボール=自分が持っている / 右の枠=相手が持っている（返事・対応待ち）。
 * 左の矢印は、ボールを相手へ投げる（右にあるときは受け取る）。枠を直接押して置くこともできる。
 */
function BallTrack({ ball, onChange }: { ball: StaffTaskBall; onChange: (b: StaffTaskBall) => void }) {
  const slot = (side: 'me' | 'other') => {
    const has = ball === side;
    return (
      <button
        type="button"
        onClick={() => onChange(has ? '' : side)}
        title={has ? (side === 'me' ? 'ボールは自分にあります（クリックで解除）' : 'ボールは相手にあります＝返事待ち（クリックで解除）') : side === 'me' ? 'ボールを自分に置く' : 'ボールを相手に置く'}
        aria-label={side === 'me' ? 'ボールを自分に' : 'ボールを相手に'}
        className={`flex h-4 w-4 items-center justify-center rounded-full cursor-pointer ${
          has ? (side === 'me' ? 'text-indigo-600' : 'text-amber-500') : 'text-transparent hover:text-slate-300 dark:hover:text-slate-600'
        }`}
      >
        <BallIcon className="h-3.5 w-3.5" />
      </button>
    );
  };
  const toOther = ball !== 'other';
  return (
    <span className="mt-1.5 flex shrink-0 items-center gap-1">
      <button
        type="button"
        onClick={() => onChange(toOther ? 'other' : 'me')}
        title={toOther ? 'ボールを相手に投げる' : 'ボールを受け取る（自分へ）'}
        aria-label={toOther ? 'ボールを相手に投げる' : 'ボールを受け取る'}
        className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-indigo-600 cursor-pointer"
      >
        {toOther ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
      </button>
      <span className="flex items-center rounded-full bg-slate-100 dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700 px-0.5">
        {slot('me')}
        <span className="mx-px h-3 w-px bg-slate-300 dark:bg-slate-600" aria-hidden="true" />
        {slot('other')}
      </span>
    </span>
  );
}

export const StaffBoard = React.memo(function StaffBoard({
  isSettingsMode,
  tasks,
  categories,
  category,
  onAdd,
  onUpdate,
  onMove,
  onSetBall,
  onRemove,
}: StaffBoardProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<StaffTaskStatus | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; input: StaffTaskInput } | null>(null);

  const visible = useMemo(
    () =>
      tasks.filter((t) => {
        if (category !== 'ALL' && t.category !== category) return false;
        if (filter === 'important') return t.priority !== 'normal';
        if (filter === 'mine') return t.status !== 'done' && t.ball === 'me';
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
          タスク
          <span className="ml-2 text-xs font-normal text-slate-400">
            {category === 'ALL' ? '全' : category} {visible.length}件
          </span>
        </h2>
        {isSettingsMode && (
          <button
            type="button"
            onClick={() => setEditing({ id: null, input: emptyInput(category, categories) })}
            title="タスクを追加"
            aria-label="タスクを追加"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        )}
        <div className="flex rounded-md bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
          {(
            [
              ['all', 'すべて'],
              ['soon', '今週期限・急ぎ'],
              ['important', '重要案件'],
              ['mine', '自分の番'],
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
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2 lg:flex-1 lg:min-h-0">
        {STAFF_STATUSES.map((col, colIdx) => {
          const items = visible.filter((t) => t.status === col.id);
          return (
            <div
              key={col.id}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOver !== col.id) setDragOver(col.id);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData('text/plain');
                setDragOver(null);
                const t = tasks.find((x) => x.id === id);
                if (t && t.status !== col.id) onMove(id, col.id);
              }}
              className={`flex flex-col min-h-[8rem] rounded-md border transition-colors lg:min-h-0 ${
                dragOver === col.id
                  ? 'border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40'
              }`}
            >
              {/* 左から右へ流れる矢羽根ヘッダー */}
              <div
                className="flex items-center justify-between gap-2 py-1.5 text-xs font-bold text-white"
                style={{
                  backgroundColor: col.color,
                  paddingLeft: colIdx === 0 ? 10 : 20,
                  paddingRight: 20,
                  clipPath:
                    colIdx === 0
                      ? 'polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%)'
                      : 'polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%, 12px 50%)',
                  marginLeft: colIdx === 0 ? 0 : -4,
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="grid h-4 w-4 place-items-center rounded-full bg-white/90 text-[10px] font-bold" style={{ color: col.color }}>
                    {colIdx + 1}
                  </span>
                  {col.label}
                </span>
                <span className="rounded-full bg-white/90 px-1.5 text-[11px] tabular-nums" style={{ color: col.color }}>
                  {items.length}
                </span>
              </div>
              <div className="app-scroll flex-1 min-h-0 overflow-y-auto space-y-1.5 p-1.5">
                {items.map((t) => {
                  const due = formatDue(t.dueDate);
                  const overdue = t.status !== 'done' && due.days !== null && due.days < 0;
                  const near = t.status !== 'done' && due.days !== null && due.days <= 1;
                  const color = categoryColor(t.category, categories);
                  return (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', t.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      className={`group/card relative flex min-h-[3.4rem] cursor-grab active:cursor-grabbing overflow-hidden rounded-md border bg-white dark:bg-slate-900 text-xs transition-opacity ${
                        t.status === 'done' ? 'opacity-60' : ''
                      }`}
                      style={{ borderColor: `${color}66` }}
                    >
                      <span
                        title={t.category}
                        className="shrink-0 w-4 flex items-center justify-center overflow-hidden whitespace-nowrap py-1 text-[10px] font-semibold leading-[11px]"
                        style={{ writingMode: 'vertical-rl', textOrientation: 'upright', backgroundColor: `${color}22`, color, borderRight: `2px solid ${color}` }}
                      >
                        {t.category.replace(/\s*[（(].*$/, '').slice(0, 4)}
                      </span>
                      <div className="flex min-w-0 flex-1 items-start gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          isSettingsMode
                            ? setEditing({
                                id: t.id,
                                input: {
                                  title: t.title,
                                  category: t.category,
                                  priority: t.priority,
                                  dueDate: t.dueDate,
                                  note: t.note,
                                },
                              })
                            : setViewingId(t.id)
                        }
                        className="min-w-0 flex-1 px-2 py-1.5 text-left cursor-pointer"
                      >
                        <span className={`font-semibold text-slate-800 dark:text-slate-100 hover:text-indigo-600 ${t.status === 'done' ? 'line-through decoration-slate-400' : ''}`}>
                          {t.priority !== 'normal' && (
                            <span
                              className={`mr-1 rounded px-1 py-px align-middle text-[10px] font-semibold ${
                                t.priority === 'urgent' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-700'
                              }`}
                            >
                              {t.priority === 'urgent' ? '急ぎ' : '重要'}
                            </span>
                          )}
                          {t.title}
                        </span>
                        {t.note && (
                          <span className="mt-0.5 block truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {t.note.replace(/\s*\n\s*/g, ' / ')}
                          </span>
                        )}
                      </button>
                        {t.status !== 'done' && <BallTrack ball={t.ball ?? ''} onChange={(b) => onSetBall(t.id, b)} />}
                      </div>
                      <div className="shrink-0 flex flex-col items-end justify-between gap-1 py-1.5 pr-1.5">
                        <span
                          className={`text-[11px] tabular-nums whitespace-nowrap ${
                            overdue ? 'font-bold text-red-600' : near ? 'font-semibold text-orange-600' : 'text-slate-400'
                          }`}
                        >
                          {t.status === 'done' ? '完了' : due.label}
                        </span>
                        <span className="flex gap-0.5">
                          <button
                            type="button"
                            disabled={colIdx === 0}
                            onClick={() => onMove(t.id, STAFF_STATUSES[colIdx - 1].id)}
                            aria-label="前の列へ"
                            className="rounded border border-slate-200 dark:border-slate-700 text-slate-500 disabled:opacity-30 cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={colIdx === STAFF_STATUSES.length - 1}
                            onClick={() => onMove(t.id, STAFF_STATUSES[colIdx + 1].id)}
                            aria-label="次の列へ"
                            className="rounded border border-slate-200 dark:border-slate-700 text-slate-500 disabled:opacity-30 cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      </div>
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-0 h-[3px]"
                        style={{ width: `${((colIdx + 1) / STAFF_STATUSES.length) * 100}%`, backgroundColor: col.color }}
                      />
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

      {(() => {
        const vt = viewingId ? tasks.find((x) => x.id === viewingId) : null;
        if (!vt) return null;
        const due = formatDue(vt.dueDate);
        const color = categoryColor(vt.category, categories);
        const status = STAFF_STATUSES.find((x) => x.id === vt.status);
        return (
          <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onClick={() => setViewingId(null)} role="presentation">
            <div role="dialog" aria-label="タスクの内容" className="my-8 w-full max-w-md rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xl" style={{ borderTop: `4px solid ${color}` }} onClick={(e) => e.stopPropagation()}>
              <div className="mb-3 flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold whitespace-pre-wrap break-words">{vt.title}</h3>
                <button type="button" onClick={() => setViewingId(null)} aria-label="閉じる" className="cursor-pointer text-slate-400"><X className="w-4 h-4" /></button>
              </div>
              <dl className="grid grid-cols-[5rem_1fr] gap-x-2 gap-y-2 text-xs">
                <dt className="text-slate-400">カテゴリ</dt>
                <dd><span className="rounded px-1.5 py-px font-semibold" style={{ backgroundColor: `${color}22`, color }}>{vt.category}</span></dd>
                <dt className="text-slate-400">状態</dt>
                <dd>{status?.label}</dd>
                <dt className="text-slate-400">優先度</dt>
                <dd>{STAFF_PRIORITIES.find((p) => p.id === vt.priority)?.label}</dd>
                <dt className="text-slate-400">期限</dt>
                <dd>{vt.dueDate ? `${vt.dueDate}（${due.label}）` : '期限なし'}</dd>
                <dt className="text-slate-400">メモ</dt>
                <dd className="whitespace-pre-wrap break-words">{vt.note || '—'}</dd>
              </dl>
              <div className="mt-4 flex items-center justify-between">
                <span className="text-[11px] text-slate-400">編集は「設定」モードで行えます</span>
                <button type="button" onClick={() => setViewingId(null)} className="rounded border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs cursor-pointer">閉じる</button>
              </div>
            </div>
          </div>
        );
      })()}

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
