import React, { useMemo } from 'react';
import { Clock } from 'lucide-react';
import { formatDue, type StaffTask } from '../types/admin';

/** 校務モードのヘッダー: 未完了タスクのうち、期限がいちばん近いもの */
export const UpcomingDeadline = React.memo(function UpcomingDeadline({ tasks }: { tasks: StaffTask[] }) {
  const next = useMemo(
    () =>
      tasks
        .filter((t) => t.status !== 'done' && t.dueDate)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0],
    [tasks]
  );
  if (!next) return <span className="text-xs text-slate-400">期限が設定された未完了タスクはありません</span>;
  const { days, label } = formatDue(next.dueDate);
  const urgent = days !== null && days <= 1;
  return (
    <div
      className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1 text-xs ${
        urgent
          ? 'border-red-200 bg-red-50 text-red-600'
          : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
      }`}
    >
      <Clock className="w-3.5 h-3.5" />
      <span className="max-w-[12rem] truncate font-medium">{next.title}</span>
      <span className="font-bold tabular-nums">
        {days !== null && days < 0 ? `${-days}日超過` : days === 0 ? '本日締切' : `あと${days}日`}
      </span>
      <span className="text-[11px] opacity-70">({label})</span>
    </div>
  );
});
