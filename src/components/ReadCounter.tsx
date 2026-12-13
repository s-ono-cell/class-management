import { useEffect, useState, useSyncExternalStore } from 'react';
import { Activity } from 'lucide-react';
import { getReadStats, resetReadStats, subscribeReadStats, todayKey } from '../lib/readCounter';

const LIMIT = 50000;

export function ReadCounter() {
  const stats = useSyncExternalStore(subscribeReadStats, getReadStats);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open]);

  const k = todayKey();
  const today = stats.days[k];
  const total = today?.total ?? 0;
  const days = Object.keys(stats.days).sort().reverse();
  const by = Object.entries(today?.by ?? {}).sort((a, b) => b[1] - a[1]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="今日のFirestore読み取り回数（この端末・概算）"
        aria-label="読み取り回数"
        className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] tabular-nums text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
      >
        <Activity className="w-3.5 h-3.5" />
        {total.toLocaleString()}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-1 z-50 w-72 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-3 text-xs space-y-2">
            <p className="font-bold text-slate-700 dark:text-slate-200">Firestore 読み取り（この端末・概算）</p>
            <p className="text-slate-600 dark:text-slate-300">
              今日 <b className="tabular-nums">{total.toLocaleString()}</b> 回（無料枠 {LIMIT.toLocaleString()}回/日の {((total / LIMIT) * 100).toFixed(1)}%）
            </p>
            {by.length > 0 && (
              <ul className="space-y-0.5">
                {by.map(([name, n]) => (
                  <li key={name} className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span className="truncate">{name}</span>
                    <span className="tabular-nums">{n.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            )}
            {days.length > 1 && (
              <div className="border-t border-slate-200 dark:border-slate-700 pt-1.5">
                <p className="text-slate-500 mb-0.5">日別</p>
                <ul className="space-y-0.5">
                  {days.map((d) => (
                    <li key={d} className="flex justify-between text-slate-600 dark:text-slate-300">
                      <span>{d.slice(5).replace('-', '/')}</span>
                      <span className="tabular-nums">{stats.days[d].total.toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-[10px] text-slate-400 leading-snug">
              初回の読み込み=取得件数、以降=変更された件数で数えています。端末内にのみ保存。体験版では数えません。実際の請求対象とは多少ずれます。
            </p>
            <button
              type="button"
              onClick={() => resetReadStats()}
              className="text-[11px] text-slate-500 hover:text-red-600 cursor-pointer"
            >
              カウントをリセット
            </button>
          </div>
        </>
      )}
    </div>
  );
}
