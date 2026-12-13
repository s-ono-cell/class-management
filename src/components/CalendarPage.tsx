import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { useGoogleCalendar } from '../hooks/useGoogleCalendar';
import type { CalendarEvent } from '../lib/googleCalendar';

type View = 'month' | 'week' | 'day';

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
const MAX_MONTH_LINES = 6; // セルに表示する予定の最大数（先頭の予定は日付と同じ行）

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const key = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const sameDay = (a: Date, b: Date) => key(a) === key(b);
const hm = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;

function monthGridStart(d: Date): Date {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  return addDays(first, -first.getDay());
}
/** その月が占める週の数（5〜6）。翌月だけの週は表示しない */
function monthWeeks(d: Date): number {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return Math.ceil((first.getDay() + days) / 7);
}
function weekStart(d: Date): Date {
  return addDays(startOfDay(d), -d.getDay());
}

/** 黄色系のカレンダーは、指定の色（#F9DA78）に統一する */
const YELLOW = '#F9DA78';
function tune(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return hex;
  const d = max - min;
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const sat = d / max;
  return h >= 40 && h <= 62 && sat > 0.4 && max > 180 ? YELLOW : hex;
}
/** 明るい背景には濃い文字を使う */
const textOn = (hex: string) => (hex === YELLOW ? '#3D2F00' : '#fff');

function Chip({ e, showTime = true, compact = false }: { e: CalendarEvent; showTime?: boolean; compact?: boolean }) {
  const text = `${showTime && !e.allDay ? `${hm(e.start)} ` : ''}${e.title}`;
  const cls = `block min-w-0 truncate rounded px-1 text-[11px] leading-[18px] ${compact ? '' : 'w-full'}`;
  const style: React.CSSProperties = e.allDay
    ? { backgroundColor: tune(e.color), color: textOn(tune(e.color)) }
    : { color: 'inherit', borderLeft: `3px solid ${tune(e.color)}`, backgroundColor: `${tune(e.color)}33` };
  const body = (
    <span className={cls} style={style} title={`${e.allDay ? '終日' : `${hm(e.start)}〜${hm(e.end)}`} ${e.title}`}>
      {text}
    </span>
  );
  return e.link ? (
    <a href={e.link} target="_blank" rel="noopener noreferrer" className="min-w-0 block hover:opacity-80">
      {body}
    </a>
  ) : (
    body
  );
}

export function CalendarPage({ isSettingsMode }: { isSettingsMode: boolean }) {
  const [view, setView] = useState<View>('month');
  const [cursor, setCursor] = useState(() => startOfDay(new Date()));
  const today = startOfDay(new Date());
  const [pop, setPop] = useState<{ x: number; y: number; flip: boolean; list: CalendarEvent[] } | null>(null);

  const range = useMemo(() => {
    if (view === 'month') {
      const s = monthGridStart(cursor);
      return { start: s, end: addDays(s, monthWeeks(cursor) * 7) };
    }
    if (view === 'week') {
      const s = weekStart(cursor);
      return { start: s, end: addDays(s, 7) };
    }
    return { start: cursor, end: addDays(cursor, 1) };
  }, [view, cursor]);

  const { connected, calendars, events, loading, error, notice, lastUpdated, connect, refresh, toggleCalendar, setAllCalendars } = useGoogleCalendar(
    range.start,
    range.end
  );

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of events) {
      // 終了が 0:00 ちょうど（または終日の排他的終了）の日には含めない
      const last = e.end > e.start ? addDays(startOfDay(new Date(e.end.getTime() - 1)), 0) : startOfDay(e.start);
      for (let d = startOfDay(e.start); d <= last; d = addDays(d, 1)) {
        const k = key(d);
        const arr = map.get(k);
        if (arr) arr.push(e);
        else map.set(k, [e]);
      }
    }
    map.forEach((arr) => arr.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime()));
    return map;
  }, [events]);

  const move = (dir: -1 | 1) => {
    if (view === 'month') setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + dir, 1));
    else setCursor(addDays(cursor, dir * (view === 'week' ? 7 : 1)));
  };

  const title =
    view === 'month'
      ? `${cursor.getFullYear()}年${cursor.getMonth() + 1}月`
      : view === 'week'
        ? `${range.start.getFullYear()}年${range.start.getMonth() + 1}月${range.start.getDate()}日の週`
        : `${cursor.getFullYear()}年${cursor.getMonth() + 1}月${cursor.getDate()}日（${WEEKDAYS[cursor.getDay()]}）`;

  const dayNumCls = (d: Date) =>
    d.getDay() === 0 ? 'text-[#EA4335]' : d.getDay() === 6 ? 'text-[#1A73E8]' : 'text-slate-700 dark:text-slate-200';

  const btn =
    'px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer';

  return (
    <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 lg:flex-1 lg:min-h-0 flex flex-col">
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <CalendarDays className="w-4 h-4 text-slate-500" aria-hidden />
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 mr-1">カレンダー</h2>
        {connected && (
          <>
            <button type="button" onClick={() => setCursor(today)} className={btn}>
              今日
            </button>
            <button type="button" onClick={() => move(-1)} aria-label="前へ" className={`${btn} !px-1.5`}>
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button type="button" onClick={() => move(1)} aria-label="次へ" className={`${btn} !px-1.5`}>
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</span>
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={loading}
              title="Googleカレンダーから最新の予定を取得"
              className={`${btn} inline-flex items-center gap-1 disabled:opacity-60`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden />
              更新
            </button>
            {lastUpdated && (
              <span className="text-[10px] text-slate-400 tabular-nums" title="この端末に保存された予定の取得時刻">
                {new Date(lastUpdated).getMonth() + 1}/{new Date(lastUpdated).getDate()} {hm(new Date(lastUpdated))} 時点
              </span>
            )}
            <div className="ml-auto flex items-center rounded border border-slate-300 dark:border-slate-600 overflow-hidden text-xs" role="tablist">
              {(['month', 'week', 'day'] as View[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  onClick={() => setView(v)}
                  className={`px-3 py-1 cursor-pointer ${
                    view === v ? 'bg-[#E8F0FE] text-[#1967D2] dark:bg-blue-950/70 dark:text-blue-300 font-semibold' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {v === 'month' ? '月' : v === 'week' ? '週' : '日'}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {connected && isSettingsMode && calendars.length > 0 && (
        <div className="mb-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/40 p-2">
          <div className="flex items-center gap-3 mb-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">表示するカレンダー</span>
            <button type="button" onClick={() => setAllCalendars(true)} className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer">
              すべて選択
            </button>
            <button type="button" onClick={() => setAllCalendars(false)} className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer">
              すべて解除
            </button>
            <span className="text-[10px] text-slate-400">この端末に保存されます</span>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 max-h-32 overflow-y-auto">
            {calendars.map((c) => (
              <label key={c.id} className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                <input type="checkbox" checked={c.selected} onChange={() => toggleCalendar(c.id)} style={{ accentColor: tune(c.color) }} />
                <span className="inline-block w-2 h-2 rounded-sm" style={{ backgroundColor: tune(c.color) }} />
                <span className="truncate max-w-[12rem]">{c.name}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {connected && !isSettingsMode && calendars.length > 0 && !calendars.some((c) => c.selected) && (
        <p className="text-xs text-slate-500 mb-2">表示するカレンダーがありません。設定モードで選んでください。</p>
      )}
      {notice && <p className="text-xs text-amber-700 dark:text-amber-400 mb-2">{notice}</p>}
      {error && <p className="text-xs text-rose-600 dark:text-rose-400 mb-2">{error}</p>}

      {!connected ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 py-12 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Googleカレンダーの予定を読み込みます（読み取り専用）。
          </p>
          <button
            type="button"
            onClick={() => void connect()}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium rounded-md bg-[#1A73E8] text-white hover:bg-[#1765CC] disabled:opacity-60 cursor-pointer"
          >
            {loading ? '接続中…' : 'Googleカレンダーを読み込む'}
          </button>
          <p className="text-[11px] text-slate-400 max-w-md">
            取得した予定は、この端末のブラウザに保存し、次回からは保存分を表示します。最新にしたいときは「更新」を押してください。ログアウトすると、保存分は削除されます。
          </p>
        </div>
      ) : view === 'month' ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="grid grid-cols-7 text-center text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
            {WEEKDAYS.map((w, i) => (
              <div key={w} className={`py-1 ${i === 0 ? 'text-[#EA4335]' : i === 6 ? 'text-[#1A73E8]' : ''}`}>
                {w}
              </div>
            ))}
          </div>
          <div
            className="flex-1 min-h-[420px] grid grid-cols-7 border-l border-slate-200 dark:border-slate-800"
            style={{ gridTemplateRows: `repeat(${monthWeeks(cursor)}, minmax(124px, 1fr))` }}
          >
            {Array.from({ length: monthWeeks(cursor) * 7 }, (_, i) => {
              const d = addDays(range.start, i);
              const list = byDay.get(key(d)) ?? [];
              const isToday = sameDay(d, today);
              const inMonth = d.getMonth() === cursor.getMonth();
              const shown = list.slice(0, MAX_MONTH_LINES);
              const hiddenList = list.slice(MAX_MONTH_LINES);
              const lastIdx = shown.length - 1;
              const plus = hiddenList.length > 0 && (
                <span
                  onMouseEnter={(ev) => {
                    const r = ev.currentTarget.getBoundingClientRect();
                    setPop({ x: Math.min(r.left, window.innerWidth - 280), y: r.bottom + 4, flip: r.bottom > window.innerHeight - 220, list: hiddenList });
                  }}
                  onMouseLeave={() => setPop(null)}
                  className="shrink-0 px-1 text-[11px] leading-[18px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 cursor-default"
                >
                  +{hiddenList.length}
                </span>
              );
              const openDay = () => {
                setCursor(d);
                setView('day');
              };
              return (
                <div
                  key={i}
                  onDoubleClick={openDay}
                  className={`min-w-0 border-r border-b border-slate-200 dark:border-slate-800 p-0.5 ${
                    inMonth ? '' : 'bg-slate-50 dark:bg-slate-950/40'
                  }`}
                >
                  {/* 左: 日付の列 / 右: 予定を縦一列に（左端が揃う）。最後の行の右に +N */}
                  <div className="flex items-start gap-0.5 min-w-0">
                    <button
                      type="button"
                      onClick={openDay}
                      aria-label={`${d.getMonth() + 1}月${d.getDate()}日を開く`}
                      className={`shrink-0 w-[22px] h-[22px] flex items-center justify-center rounded-full text-xs cursor-pointer ${
                        isToday ? 'bg-[#1A73E8] text-white font-bold' : `${dayNumCls(d)} ${inMonth ? '' : 'opacity-50'} hover:bg-slate-100 dark:hover:bg-slate-800`
                      }`}
                    >
                      {d.getDate() === 1 && !isToday ? <span className="text-[10px] font-semibold">{d.getMonth() + 1}/1</span> : d.getDate()}
                    </button>
                    <div className="flex-1 min-w-0 space-y-px pt-[2px]">
                      {shown.map((e, idx) => (
                        <div key={e.id} className="flex items-start gap-0.5 min-w-0">
                          <div className="flex-1 min-w-0">
                            <Chip e={e} />
                          </div>
                          {idx === lastIdx && plus}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div
          className={`flex-1 min-h-0 overflow-y-auto grid gap-px bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 ${
            view === 'week' ? 'grid-cols-7' : 'grid-cols-1'
          }`}
        >
          {Array.from({ length: view === 'week' ? 7 : 1 }, (_, i) => {
            const d = addDays(range.start, i);
            const list = byDay.get(key(d)) ?? [];
            const isToday = sameDay(d, today);
            return (
              <div key={i} className="bg-white dark:bg-slate-900 min-w-0 p-1.5 min-h-[280px]">
                <div className={`text-xs font-semibold mb-1.5 ${dayNumCls(d)}`}>
                  <span className={`inline-flex items-center justify-center min-w-[22px] h-[22px] px-1 rounded-full ${isToday ? 'bg-[#1A73E8] text-white' : ''}`}>
                    {d.getDate()}
                  </span>
                  <span className="ml-1 text-[11px] font-normal">{WEEKDAYS[d.getDay()]}</span>
                </div>
                <div className="space-y-1">
                  {list.length === 0 && view === 'day' && <p className="text-xs text-slate-400">予定はありません</p>}
                  {list.map((e) =>
                    view === 'day' ? (
                      <div key={e.id} className="flex items-center gap-2 text-sm">
                        <span className="w-28 shrink-0 text-xs text-slate-500 tabular-nums">
                          {e.allDay ? '終日' : `${hm(e.start)}〜${hm(e.end)}`}
                        </span>
                        <div className="flex-1 min-w-0">
                          <Chip e={e} showTime={false} />
                        </div>
                      </div>
                    ) : (
                      <Chip key={e.id} e={e} />
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {pop && (
        <div
          className="fixed z-50 w-[270px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-lg p-1.5 space-y-px pointer-events-none"
          style={{ left: pop.x, top: pop.flip ? undefined : pop.y, bottom: pop.flip ? window.innerHeight - pop.y + 24 : undefined }}
        >
          {pop.list.map((e) => (
            <Chip key={e.id} e={e} />
          ))}
        </div>
      )}
    </section>
  );
}
