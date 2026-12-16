import React, { useState } from 'react';
import { ArrowRightCircle, Check, ChevronDown, ChevronUp, Inbox, Trash2 } from 'lucide-react';
import type { InboxItem } from '../hooks/useInbox';
import type { StaffTaskInput } from '../hooks/useStaffTasks';
import type { StaffCategory } from '../types/admin';

interface Props {
  items: InboxItem[];
  categories: StaffCategory[];
  onAdd: (text: string, from: string) => void;
  onSetDone: (id: string, done: boolean) => void;
  onClearDone: () => void;
  onPromote: (input: StaffTaskInput) => void;
}

const DAY = 86400000;

export const InboxBar = React.memo(function InboxBar({ items: all, categories, onAdd, onSetDone, onClearDone, onPromote }: Props) {
  const [text, setText] = useState('');
  const [from, setFrom] = useState('');
  const [open, setOpen] = useState(false);
  const [now] = useState(() => Date.now());
  const items = all.filter((i) => !i.done);
  const doneCount = all.length - items.length;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onAdd(text, from);
    setText('');
  };

  const age = (it: InboxItem) => Math.max(0, Math.floor((now - it.createdAt) / DAY));
  const stale = items.filter((i) => age(i) >= 3).length;

  const promote = (it: InboxItem) => {
    onPromote({
      title: it.text,
      category: categories[0]?.name ?? '',
      priority: 'normal',
      dueDate: '',
      note: it.from ? `依頼: ${it.from}` : '',
    });
    onSetDone(it.id, true);
  };

  return (
    <div className="px-3 sm:px-4 pt-1.5">
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <form onSubmit={submit} className="flex items-center gap-1.5 px-2 py-1">
          <Inbox className="w-4 h-4 text-slate-400 shrink-0" aria-hidden />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={300}
            placeholder="あとで対応すること（頼まれたことをメモ → Enter）"
            aria-label="あとでやることを追加"
            className="flex-1 min-w-0 bg-transparent text-sm outline-none placeholder:text-slate-400 text-slate-900 dark:text-slate-100"
          />
          <input
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            maxLength={40}
            placeholder="誰から"
            aria-label="頼まれた相手"
            className="w-20 sm:w-28 bg-transparent text-xs outline-none border-l border-slate-200 dark:border-slate-700 pl-2 placeholder:text-slate-400 text-slate-700 dark:text-slate-300"
          />
          <button type="submit" className="sr-only" tabIndex={-1}>
            追加
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label="あとで一覧"
            className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold cursor-pointer shrink-0 ${
              items.length === 0
                ? 'text-slate-400'
                : stale > 0
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
                  : 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200'
            }`}
          >
            {items.length}件
            {open ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </form>
        {open && (
          <ul className="border-t border-slate-100 dark:border-slate-800 max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {all.length === 0 && <li className="px-3 py-2 text-xs text-slate-400">空です</li>}
            {doneCount > 0 && (
              <li className="flex justify-end px-3 py-1">
                <button
                  type="button"
                  onClick={() => { if (window.confirm(`済みの${doneCount}件を削除しますか？`)) onClearDone(); }}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />済みを削除（{doneCount}）
                </button>
              </li>
            )}
            {all.map((it) => {
              const d = age(it);
              if (it.done) {
                return (
                  <li key={it.id} className="flex items-center gap-2 px-3 py-1 text-sm">
                    <span className="flex-1 min-w-0 truncate line-through text-slate-400" title={it.text}>{it.text}</span>
                    <button type="button" onClick={() => onSetDone(it.id, false)} title="未完了に戻す" aria-label={`${it.text}を未完了に戻す`} className="p-1 rounded text-green-600 hover:text-slate-500 cursor-pointer shrink-0">
                      <Check className="w-4 h-4" />
                    </button>
                  </li>
                );
              }
              return (
                <li key={it.id} className="flex items-center gap-2 px-3 py-1 text-sm">
                  <span className="flex-1 min-w-0 truncate text-slate-900 dark:text-slate-100" title={it.text}>
                    {it.text}
                    {it.from && <span className="ml-2 text-xs text-slate-400">— {it.from}</span>}
                  </span>
                  <span
                    className={`text-[11px] tabular-nums shrink-0 ${
                      d >= 3 ? 'font-bold text-amber-600 dark:text-amber-400' : 'text-slate-400'
                    }`}
                  >
                    {d === 0 ? '今日' : `${d}日前`}
                  </span>
                  <button
                    type="button"
                    onClick={() => promote(it)}
                    title="校務タスクにする"
                    aria-label={`${it.text}を校務タスクにする`}
                    className="p-1 rounded text-slate-400 hover:text-[#EA4335] cursor-pointer shrink-0"
                  >
                    <ArrowRightCircle className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetDone(it.id, true)}
                    title="済みにする"
                    aria-label={`${it.text}を完了`}
                    className="p-1 rounded text-slate-400 hover:text-green-600 cursor-pointer shrink-0"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
});
