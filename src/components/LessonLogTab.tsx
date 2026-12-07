import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import type { LessonLog } from '../types/workspace';

interface LessonLogTabProps {
  logs: LessonLog[];
  onAddLog: (date: string, className: string, unit: string, note: string) => void;
  onRemoveLog: (id: string) => void;
}

export const LessonLogTab = React.memo(function LessonLogTab({
  logs,
  onAddLog,
  onRemoveLog,
}: LessonLogTabProps) {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [className, setClassName] = useState('');
  const [unit, setUnit] = useState('');
  const [note, setNote] = useState('');

  const [classFilter, setClassFilter] = useState('ALL');
  const [keyword, setKeyword] = useState('');

  const classOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const log of logs) {
      if (log.className) unique.add(log.className);
    }
    return Array.from(unique).sort();
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return logs.filter((log) => {
      if (classFilter !== 'ALL' && log.className !== classFilter) return false;
      if (!q) return true;
      return (
        log.className.toLowerCase().includes(q) ||
        log.unit.toLowerCase().includes(q) ||
        log.note.toLowerCase().includes(q) ||
        log.date.includes(q)
      );
    });
  }, [logs, classFilter, keyword]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim() && !unit.trim() && !note.trim()) return;
    onAddLog(date, className, unit, note);
    setUnit('');
    setNote('');
  };

  return (
    <div className="flex flex-col gap-4">
      {/* 投稿フォーム */}
      <form
        onSubmit={handleSubmit}
        className="p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-2.5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label="授業日"
            className="px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            placeholder="クラス名 (例: 高1-A, 高2理)"
            className="px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder="単元名 (例: 2進数・アルゴリズム)"
            className="px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="授業の進捗状況・生徒の反応・次回への申し送りメモ..."
            className="flex-1 px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 resize-y"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 self-end sm:self-stretch cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>ログを記録</span>
          </button>
        </div>
      </form>

      {/* 絞り込みバー */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          aria-label="クラス別絞り込み"
          className="px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="ALL">すべてのクラス</option>
          {classOptions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="単元名やメモでキーワード検索..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>

        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {filteredLogs.length}件
        </span>
      </div>

      {/* ログ一覧 */}
      <div className="space-y-2 max-h-[340px] overflow-y-auto pr-0.5">
        {filteredLogs.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-500 py-8 text-center">
            該当する授業ログがありません
          </p>
        ) : (
          filteredLogs.map((log) => (
            <article
              key={log.id}
              className="group p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {log.date}
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="font-semibold text-blue-600 dark:text-blue-400">
                    {log.className}
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {log.unit}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveLog(log.id)}
                  aria-label="ログを削除"
                  className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-opacity cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              {log.note && (
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                  {log.note}
                </p>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
});
