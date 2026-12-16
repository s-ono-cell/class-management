import React, { useEffect, useMemo, useState } from 'react';
import { periodLabel, type BellSchedule } from '../types/workspace';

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
      // 縦棒: 1本=2分。終了から10分（5本）ごとに色分け。左から消えていき、今の1本は下から減っていく
      const BAR_SEC = 120;
      const barCount = Math.ceil(total / BAR_SEC);
      const elapsed = total - remaining;
      const bars = Array.from({ length: barCount }, (_, k) => {
        const barStart = k * BAR_SEC;
        const barEnd = Math.min((k + 1) * BAR_SEC, total);
        const left = Math.min(1, Math.max(0, (barEnd - elapsed) / (barEnd - barStart)));
        // 色の切り替わりは「終了の10分前・20分前…」。バーの中央で判定する
        const band = BANDS[Math.min(BANDS.length - 1, Math.max(0, Math.floor((total - (barStart + barEnd) / 2) / 600)))];
        return { k, left, band };
      });

      return (
        <div
          className="flex items-center gap-3 min-w-0"
          role="timer"
          aria-label={`${periodLabel(p.period)} 残り ${fmt(remaining)}`}
        >
          {/* 文字の下端（ベースライン）をそろえて表示 */}
          <div className="flex items-baseline gap-3">
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            {periodLabel(p.period)}
            <span className="ml-1 font-normal text-slate-400">〜{p.end}</span>
          </div>
          <div className="flex items-baseline gap-1 whitespace-nowrap">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">経過</span>
            <span className="font-mono text-lg font-bold leading-none tabular-nums text-slate-700 dark:text-slate-200">
              {fmt(elapsed)}
            </span>
          </div>
          <div className="flex items-baseline gap-1 whitespace-nowrap">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">残り</span>
            <span className="font-mono text-2xl font-bold leading-none tabular-nums" style={{ color }}>
              {fmt(remaining)}
            </span>
          </div>
          </div>
          <div className="flex flex-col" aria-hidden="true">
          <div className="flex items-end gap-[3px]">
            {bars.map((bar) => (
              <span
                key={bar.k}
                className="relative block h-8 w-[7px] rounded-[3px] overflow-hidden bg-slate-200 dark:bg-slate-700"
              >
                <span
                  className="absolute inset-x-0 bottom-0 block"
                  style={{ height: `${bar.left * 100}%`, backgroundColor: bar.band }}
                />
              </span>
            ))}
          </div>
          {/* 色の切り替わり（終了の10分前ごと）に、授業開始からの経過分を表示。45分・50分など、授業の長さが違っても色と目盛りがそろう */}
          <div className="relative h-3 mt-0.5 text-[10px] leading-3 tabular-nums text-slate-500 dark:text-slate-400">
            {Array.from({ length: Math.floor((total - 1) / 600) }, (_, n) => total - (n + 1) * 600).map((sec) => (
              <span
                key={sec}
                className="absolute -translate-x-1/2"
                style={{ left: `${(sec / BAR_SEC) * 10 - 1.5}px` }}
              >
                {Math.round(sec / 60)}
              </span>
            ))}
            <span className="absolute right-0 text-slate-400">分</span>
          </div>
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
        次: {periodLabel(next.period)} {next.start}〜（あと{' '}
        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
          {fmtLong(next.startSec - nowSec)}
        </span>
        ）
      </div>
    );
  }
  return null;
});
