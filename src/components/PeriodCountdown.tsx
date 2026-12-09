import React, { useEffect, useMemo, useState } from 'react';
import type { BellSchedule } from '../types/workspace';

interface PeriodCountdownProps {
  bellSchedules: BellSchedule[];
  activeScheduleId: string;
}

function toSec(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 : null;
}

function fmtLong(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  if (s >= 3600) return `${Math.floor(s / 3600)}時間${Math.floor((s % 3600) / 60)}分`;
  return fmt(s);
}

function fmt(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// 残り時間ごとの色（10分刻み）: 40分以上 / 30分台 / 20分台 / 10分台 / 10分未満
const BANDS = ['#EF4444', '#F97316', '#EAB308', '#84CC16', '#22C55E'];

function bandIndex(remainingMin: number): number {
  return Math.min(BANDS.length - 1, Math.max(0, Math.floor(remainingMin / 10)));
}

export const PeriodCountdown = React.memo(function PeriodCountdown({
  bellSchedules,
  activeScheduleId,
}: PeriodCountdownProps) {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const schedule = useMemo(
    () => bellSchedules.find((s) => s.id === activeScheduleId) ?? bellSchedules[0] ?? null,
    [bellSchedules, activeScheduleId]
  );

  const day = now.getDay();
  if (!schedule || day === 0 || day === 6) return null;

  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  let next: { period: number; start: string; startSec: number } | null = null;

  for (const p of schedule.periods) {
    const startSec = toSec(p.start);
    const endSec = toSec(p.end);
    if (startSec === null || endSec === null) continue;
    if (nowSec >= startSec && nowSec < endSec) {
      const total = endSec - startSec;
      const remaining = endSec - nowSec;
      const color = BANDS[bandIndex(remaining / 60)];
      const elapsedPct = ((total - remaining) / total) * 100;
      const totalMin = total / 60;
      // 終了から数えて10分ごとに色分け（左端が授業開始、右端が終了）
      const stops: string[] = [];
      for (let i = 0; i * 10 < totalMin; i++) {
        const fromEndStart = Math.max(0, totalMin - (i + 1) * 10);
        const fromEndEnd = totalMin - i * 10;
        const c = BANDS[Math.min(BANDS.length - 1, i)];
        // i=0 が最後の10分（赤）。右端から並べる
        stops.push(`${c} ${(fromEndStart / totalMin) * 100}% ${(fromEndEnd / totalMin) * 100}%`);
      }
      const gradient = `linear-gradient(to right, ${stops.reverse().join(', ')})`;
      const ticks: number[] = [];
      for (let m = 10; m < totalMin; m += 10) ticks.push(m);

      return (
        <div
          className="flex items-center gap-3 min-w-0"
          role="timer"
          aria-label={`${p.period}限 残り ${fmt(remaining)}`}
        >
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            {p.period}限
            <span className="ml-1 font-normal text-slate-400">〜{p.end}</span>
          </div>
          <div className="flex items-baseline gap-1 whitespace-nowrap">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">残り</span>
            <span className="font-mono text-2xl font-bold leading-none tabular-nums" style={{ color }}>
              {fmt(remaining)}
            </span>
          </div>
          <div
            className="relative h-3.5 w-48 lg:w-72 rounded-full overflow-hidden border border-slate-300 dark:border-slate-600"
            style={{ background: gradient }}
          >
            <div
              className="absolute inset-y-0 left-0 bg-slate-200/90 dark:bg-slate-700/90"
              style={{ width: `${elapsedPct}%` }}
            />
            {ticks.map((m) => (
              <span
                key={m}
                className="absolute inset-y-0 w-px bg-white/80 dark:bg-slate-900/70"
                style={{ left: `${(m / totalMin) * 100}%` }}
              />
            ))}
          </div>
        </div>
      );
    }
    if (startSec > nowSec && (!next || startSec < next.startSec)) {
      next = { period: p.period, start: p.start, startSec };
    }
  }

  if (next) {
    return (
      <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
        次: {next.period}限 {next.start}〜（あと{' '}
        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
          {fmtLong(next.startSec - nowSec)}
        </span>
        ）
      </div>
    );
  }
  return null;
});
