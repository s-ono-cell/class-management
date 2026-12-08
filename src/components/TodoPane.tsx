import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Plus, Star, Trash2 } from 'lucide-react';
import type { TodoItem } from '../types/workspace';

interface TodoPaneProps {
  todos: TodoItem[];
  expandAll?: boolean;
  onAdd: (text: string) => void;
  onToggleDone: (id: string) => void;
  onUpdateText: (id: string, text: string) => void;
  onTogglePin: (id: string) => void;
  onMove: (id: string, direction: 'up' | 'down', visibleIds: string[]) => void;
  onRemove: (id: string) => void;
  onClearCompleted: () => void;
}

/** 常に編集できるタスク文。Enter または フォーカスを外すと保存、Esc で取り消し */
function TodoText({
  text,
  done,
  onCommit,
}: {
  text: string;
  done: boolean;
  onCommit: (next: string) => void;
}) {
  const [draft, setDraft] = useState(text);

  useEffect(() => {
    setDraft(text);
  }, [text]);

  const commit = () => {
    const next = draft.trim();
    if (!next) {
      setDraft(text);
      return;
    }
    if (next !== text) onCommit(next);
  };

  return (
    <input
      type="text"
      value={draft}
      title={draft}
      maxLength={300}
      aria-label="タスクを編集"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setDraft(text);
          e.currentTarget.blur();
        }
      }}
      className={`flex-1 min-w-0 truncate text-xs bg-transparent rounded px-1 py-0.5 -mx-1 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-blue-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none ${
        done ? 'line-through text-slate-400 dark:text-slate-500' : 'text-slate-800 dark:text-slate-100'
      }`}
    />
  );
}

export const TodoPane = React.memo(function TodoPane({
  todos,
  expandAll = false,
  onAdd,
  onToggleDone,
  onUpdateText,
  onTogglePin,
  onMove,
  onRemove,
  onClearCompleted,
}: TodoPaneProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [text, setText] = useState('');
  const [hideCompleted, setHideCompleted] = useState(false);

  const visibleTodos = useMemo(
    () => (hideCompleted ? todos.filter((t) => !t.done) : todos),
    [todos, hideCompleted]
  );

  const visibleIds = useMemo(
    () => visibleTodos.map((t) => t.id),
    [visibleTodos]
  );

  const completedCount = useMemo(
    () => todos.filter((t) => t.done).length,
    [todos]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onAdd(text);
    setText('');
    setIsAdding(false);
  };

  return (
    <aside
      aria-label="やることリスト"
      className="flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden h-full"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#E6F4EA]/85 dark:bg-emerald-950/30 border-b border-[#CEEAD6]/80 dark:border-emerald-900/50">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-[#0D652D] dark:text-emerald-100">
            やることリスト
          </h2>
          <button
            type="button"
            onClick={() => setIsAdding((prev) => !prev)}
            aria-expanded={isAdding}
            aria-label="やることを追加"
            title="やることを追加"
            className="inline-flex items-center justify-center w-6 h-6 rounded-md border border-[#A8DAB5] dark:border-emerald-800 bg-white dark:bg-slate-800 text-[#137333] dark:text-emerald-200 hover:bg-[#E6F4EA] dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hideCompleted}
              onChange={(e) => setHideCompleted(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
            />
            <span>未完了のみ</span>
          </label>

          {completedCount > 0 && (
            <button
              type="button"
              onClick={onClearCompleted}
              className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-rose-600 hover:border-rose-300 dark:hover:text-rose-400 transition-colors whitespace-nowrap cursor-pointer"
            >
              完了を一括削除
            </button>
          )}
        </div>
      </div>

      {isAdding && (
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
        >
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="やることを入力してEnter..."
            autoFocus
            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1A73E8]"
          />
          <button
            type="submit"
            className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#1A73E8] text-white hover:bg-[#1765CC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            追加
          </button>
          <button
            type="button"
            onClick={() => {
              setIsAdding(false);
              setText('');
            }}
            className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            取消
          </button>
        </form>
      )}

      <div
        className={`flex-1 min-h-0 divide-y divide-slate-100 dark:divide-slate-800 ${
          'min-h-[160px] max-h-[360px] lg:max-h-none lg:min-h-0 overflow-y-auto'
        }`}
      >
        {visibleTodos.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-500 py-8 px-4 text-center">
            {hideCompleted ? '未完了のタスクはありません' : 'タスクがありません'}
          </p>
        ) : (
          visibleTodos.map((item, idx) => (
            <div
              key={item.id}
              className={`group flex items-center gap-2 px-4 py-2 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                item.pinned ? 'bg-amber-50/40 dark:bg-amber-950/15' : ''
              }`}
            >
              <button
                type="button"
                onClick={() => onToggleDone(item.id)}
                aria-label={item.done ? '未完了に戻す' : '完了にする'}
                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  item.done
                    ? 'bg-[#1A73E8] border-[#1A73E8] text-white'
                    : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:border-[#1A73E8]'
                }`}
              >
                {item.done && <Check className="w-3 h-3" />}
              </button>

              <TodoText
                text={item.text}
                done={item.done}
                onCommit={(next) => onUpdateText(item.id, next)}
              />

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onMove(item.id, 'up', visibleIds)}
                  disabled={idx === 0}
                  aria-label="上へ移動"
                  title="上へ移動"
                  className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onMove(item.id, 'down', visibleIds)}
                  disabled={idx === visibleTodos.length - 1}
                  aria-label="下へ移動"
                  title="下へ移動"
                  className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onTogglePin(item.id)}
                  aria-label={item.pinned ? 'ピン留め解除' : 'ピン留め'}
                  title={item.pinned ? 'ピン留め解除' : '最上部へ固定'}
                  className={`p-1 rounded transition-colors cursor-pointer ${
                    item.pinned
                      ? 'text-amber-500 hover:text-amber-600'
                      : 'text-slate-300 dark:text-slate-600 hover:text-amber-500 opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                  }`}
                >
                  <Star className="w-3.5 h-3.5" fill={item.pinned ? 'currentColor' : 'none'} />
                </button>
                <button
                  type="button"
                  onClick={() => onRemove(item.id)}
                  aria-label="タスクを削除"
                  title="削除"
                  className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
});
