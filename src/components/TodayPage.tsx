import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarDays, Check, ExternalLink, Eye, EyeOff, Inbox, ListChecks, Sun, Target } from 'lucide-react';
import { useGoogleCalendar } from '../hooks/useGoogleCalendar';
import type { InboxItem } from '../hooks/useInbox';
import type { StaffTask } from '../types/admin';
import { periodLabel, type BellSchedule, type SubjectConfig, type SubjectProgressRecord, type TimetableSlot, type UnitPlanItem, type Weekday } from '../types/workspace';
import { FaviconImg } from './SidebarMenu';
import { SecretaryCard } from './SecretaryCard';
import type { SecretaryInput } from '../lib/secretary';
import { TodayCardsManager } from './TodayCardsManager';
import { fillDate, isCardVisible, type TodayCard, type TodayCardInput } from '../hooks/useTodayCards';

type BlockId = 'secretary' | 'goals' | 'cards' | 'schedule' | 'lessons' | 'tasks' | 'inbox';
interface BlockPref {
  id: BlockId;
  hidden: boolean;
}

const BLOCK_LABEL: Record<BlockId, string> = {
  secretary: '秘書（今日のブリーフ）',
  goals: '今日のゴール',
  cards: '定型カード（やること＋直リンク）',
  schedule: '一日の予定',
  lessons: '今日の授業',
  tasks: '校務（期限が近いもの）',
  inbox: 'あとで受信箱',
};
const DEFAULT_BLOCKS: BlockPref[] = (['secretary', 'goals', 'cards', 'schedule', 'lessons', 'tasks', 'inbox'] as BlockId[]).map((id) => ({ id, hidden: false }));
const BLOCKS_KEY = 'infodesk_today_blocks';
const GOALS_PREFIX = 'infodesk_today_goals_';
const WEEKDAY_BY_JS: Record<number, Weekday> = { 1: '月', 2: '火', 3: '水', 4: '木', 5: '金' };

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

function loadBlocks(): BlockPref[] {
  try {
    const raw = JSON.parse(localStorage.getItem(BLOCKS_KEY) || 'null');
    if (Array.isArray(raw)) {
      const seen = new Set<string>();
      const out: BlockPref[] = [];
      for (const x of raw) {
        if (x && typeof x.id === 'string' && x.id in BLOCK_LABEL && !seen.has(x.id)) {
          seen.add(x.id);
          out.push({ id: x.id as BlockId, hidden: Boolean(x.hidden) });
        }
      }
      for (const b of DEFAULT_BLOCKS) {
        if (seen.has(b.id)) continue;
        const gi = out.findIndex((x) => x.id === 'goals');
        if (b.id === 'secretary') out.unshift(b);
        else if (b.id === 'cards' && gi >= 0) out.splice(gi + 1, 0, b);
        else out.push(b);
      }
      return out;
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_BLOCKS;
}

interface Goal {
  text: string;
  done: boolean;
}
const emptyGoals = (): Goal[] => [0, 1, 2].map(() => ({ text: '', done: false }));

function loadGoals(day: string): Goal[] {
  try {
    const raw = JSON.parse(localStorage.getItem(GOALS_PREFIX + day) || 'null');
    if (Array.isArray(raw)) {
      const g = raw.slice(0, 3).map((x) => ({ text: String(x?.text ?? '').slice(0, 120), done: Boolean(x?.done) }));
      while (g.length < 3) g.push({ text: '', done: false });
      return g;
    }
  } catch {
    /* ignore */
  }
  return emptyGoals();
}

/** 見出し（小さく、色つきアイコン付き） */
function Label({ icon, children, right, empty }: { icon: React.ReactNode; children: React.ReactNode; right?: React.ReactNode; empty?: string }) {
  return (
    <h3 className={`flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-500 dark:text-slate-400 ${empty ? '' : 'mb-2'}`}>
      {icon}
      {children}
      {empty && <span className="ml-2 font-normal text-sm text-slate-400 dark:text-slate-500">{empty}</span>}
      <span className="flex-1" />
      {right}
    </h3>
  );
}

/** 何もないときは、箱にせず1行の薄い表示にする */
function Quiet({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-1.5 text-sm text-slate-400 dark:text-slate-500">
      {icon}
      {children}
    </p>
  );
}

const LEFT_BLOCKS: BlockId[] = ['secretary', 'goals', 'cards'];

interface Props {
  isSettingsMode: boolean;
  timetable: TimetableSlot[];
  bellSchedules: BellSchedule[];
  activeScheduleId: string;
  staffTasks: StaffTask[];
  inboxItems: InboxItem[];
  subjects: SubjectConfig[];
  unitPlans: UnitPlanItem[];
  progressRecords: SubjectProgressRecord[];
  cards: TodayCard[];
  onSaveCard: (id: string | null, v: TodayCardInput) => void;
  onRemoveCard: (id: string) => void;
  onMoveCard: (id: string, dir: -1 | 1) => void;
  onSetCardDone: (id: string, done: boolean) => void;
  onOpenCalendar: () => void;
  onOpenSubjectByName: (name: string) => void;
}

export function TodayPage({ isSettingsMode, timetable, bellSchedules, activeScheduleId, staffTasks, inboxItems, subjects, unitPlans, progressRecords, cards, onSaveCard, onRemoveCard, onMoveCard, onSetCardDone, onOpenCalendar, onOpenSubjectByName }: Props) {
  const now = new Date();
  const todayKey = ymd(now);
  const [blocks, setBlocks] = useState<BlockPref[]>(loadBlocks);
  const [goals, setGoals] = useState<Goal[]>(() => loadGoals(todayKey));

  useEffect(() => {
    try {
      localStorage.setItem(BLOCKS_KEY, JSON.stringify(blocks));
    } catch {
      /* ignore */
    }
  }, [blocks]);

  useEffect(() => {
    try {
      localStorage.setItem(GOALS_PREFIX + todayKey, JSON.stringify(goals));
      // 古い日のゴールは残さない
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith(GOALS_PREFIX) && k !== GOALS_PREFIX + todayKey) localStorage.removeItem(k);
      }
    } catch {
      /* ignore */
    }
  }, [goals, todayKey]);

  const range = useMemo(() => {
    const s = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return { s, e: new Date(s.getFullYear(), s.getMonth(), s.getDate() + 1) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayKey]);
  const cal = useGoogleCalendar(range.s, range.e);
  const todaysEvents = useMemo(
    () =>
      cal.events
        .filter((e) => e.start < range.e && e.end > range.s)
        .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime()),
    [cal.events, range]
  );

  const weekday = WEEKDAY_BY_JS[now.getDay()];
  const bell = bellSchedules.find((b) => b.id === activeScheduleId) ?? bellSchedules[0];
  const lessons = useMemo(
    () => (weekday ? timetable.filter((s) => s.day === weekday).sort((a, b) => a.period - b.period) : []),
    [timetable, weekday]
  );

  const dueTasks = useMemo(() => {
    const limit = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3));
    return staffTasks
      .filter((t) => t.status !== 'done' && t.dueDate && t.dueDate <= limit)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staffTasks, todayKey]);

  const visibleCards = useMemo(() => cards.filter((c) => isCardVisible(c, now)), [cards, todayKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const secretaryInput: SecretaryInput = {
    now,
    slots: lessons,
    bell,
    subjects,
    unitPlans,
    progressRecords,
    cards: visibleCards.map((c) => ({ title: c.title, linkLabels: c.links.map((l) => l.label) })),
    events: todaysEvents.map((e) => ({ allDay: e.allDay, start: e.start, end: e.end, title: e.title })),
    tasks: dueTasks,
    todayKey,
    inboxCount: inboxItems.length,
  };

  // ゴールの候補: 期限が近い校務（期限切れ・今日・明日…の順）→ 今日の定型作業。アプリ内のデータから、その場で作る
  const goalCandidates = useMemo(() => {
    const taken = new Set(goals.map((g) => g.text.trim()));
    const out: { text: string; hint: string }[] = [];
    for (const t of dueTasks) {
      const hint = t.dueDate < todayKey ? '期限切れ' : t.dueDate === todayKey ? '今日まで' : `${t.dueDate.slice(5).replace('-', '/')}まで`;
      out.push({ text: t.title, hint });
    }
    for (const c of visibleCards) out.push({ text: c.title, hint: '定型' });
    const seen = new Set<string>();
    return out.filter((c) => !taken.has(c.text) && !seen.has(c.text) && seen.add(c.text)).slice(0, 4);
  }, [goals, dueTasks, visibleCards, todayKey]);
  const adoptGoal = (text: string) =>
    setGoals((p) => {
      const i = p.findIndex((g) => !g.text.trim());
      return i < 0 ? p : p.map((g, j) => (j === i ? { text: text.slice(0, 120), done: false } : g));
    });

  const move = (idx: number, dir: -1 | 1) =>
    setBlocks((prev) => {
      const j = idx + dir;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[j]] = [next[j], next[idx]];
      return next;
    });
  const toggleHidden = (idx: number) => setBlocks((prev) => prev.map((b, i) => (i === idx ? { ...b, hidden: !b.hidden } : b)));

  const dateLabel = `${now.getMonth() + 1}月${now.getDate()}日（${'日月火水木金土'[now.getDay()]}）`;
  const nextEventId = todaysEvents.find((e) => !e.allDay && e.end > now)?.id;

  const render = (id: BlockId) => {
    switch (id) {
      case 'secretary':
        return <SecretaryCard key={id} input={secretaryInput} ready={!cal.loading} isSettingsMode={isSettingsMode} />;
      case 'goals':
        return (
          <section key={id} className="rounded-2xl bg-white dark:bg-slate-900 shadow-sm ring-1 ring-slate-200 dark:ring-slate-800 p-5">
            <Label icon={<Target className="w-4 h-4 text-rose-500" />}>今日のゴール</Label>
            <ul className="space-y-3">
              {goals.map((g, i) => (
                <li key={i} className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label={g.done ? '未完了に戻す' : '完了にする'}
                    disabled={!g.text.trim()}
                    onClick={() => setGoals((p) => p.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}
                    className={`w-7 h-7 shrink-0 rounded-full border-2 flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-default ${
                      g.done ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 dark:border-slate-600 text-transparent hover:border-emerald-400'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <input
                    value={g.text}
                    maxLength={120}
                    placeholder={i === 0 ? '最優先の1つ' : i === 1 ? '2つ目（任意）' : '3つ目（任意）'}
                    onChange={(e) => setGoals((p) => p.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                    className={`flex-1 min-w-0 bg-transparent outline-none border-b border-slate-200 dark:border-slate-700 focus:border-rose-400 py-1 ${
                      i === 0 ? 'text-2xl font-bold' : 'text-lg font-medium'
                    } ${g.done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-50'}`}
                  />
                </li>
              ))}
            </ul>
            {goalCandidates.length > 0 && goals.some((g) => !g.text.trim()) && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-400">候補</span>
                {goalCandidates.map((c) => (
                  <button
                    key={c.text}
                    type="button"
                    onClick={() => adoptGoal(c.text)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/60 ring-1 ring-rose-200 dark:ring-rose-900/60 px-3 py-1 text-sm text-slate-800 dark:text-slate-100 cursor-pointer"
                  >
                    <span className="text-rose-500 font-bold">＋</span>
                    <span className="max-w-[16rem] truncate">{c.text}</span>
                    <span className="text-[10px] text-slate-500">{c.hint}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        );
      case 'cards':
        return (
          <section key={id}>
            <Label icon={<ListChecks className="w-4 h-4 text-emerald-600" />}>今日の定型作業</Label>
            {visibleCards.length === 0 ? (
              <Quiet icon={<Check className="w-4 h-4" />}>今日の定型作業は、ありません（すべて完了）</Quiet>
            ) : (
              <ul className="space-y-3">
                {visibleCards.map((c) => (
                  <li key={c.id} className="flex items-center gap-4 rounded-2xl bg-white dark:bg-slate-900 shadow-md ring-1 ring-emerald-200 dark:ring-emerald-900/60 border-l-4 border-emerald-500 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <div className="text-lg font-bold text-slate-900 dark:text-slate-50">{c.title}</div>
                      {c.links.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {c.links.map((l, i) => {
                            const href = fillDate(l.url, now);
                            return (
                              <a
                                key={i}
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 px-3 py-1.5 text-sm font-medium text-slate-800 dark:text-slate-100"
                              >
                                <FaviconImg url={href} className="w-4 h-4" />
                                {l.label}
                                <ExternalLink className="w-3.5 h-3.5 opacity-50" />
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSetCardDone(c.id, true)}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-5 py-3 cursor-pointer shadow-sm"
                    >
                      <Check className="w-4 h-4" />
                      完了
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      case 'schedule':
        return (
          <section key={id} className="py-3 first:pt-0">
            <Label icon={<CalendarDays className="w-4 h-4 text-blue-500" />} empty={cal.connected && todaysEvents.length === 0 ? 'なし' : undefined}>一日の予定</Label>
            {!cal.connected ? (
              <button type="button" onClick={onOpenCalendar} className="text-sm text-[#1967D2] dark:text-blue-300 hover:underline cursor-pointer">
                カレンダーを開いてGoogleカレンダーに接続する
              </button>
            ) : todaysEvents.length === 0 ? (
              null
            ) : (
              <ul className="space-y-1.5">
                {todaysEvents.map((e) => (
                  <li
                    key={e.id}
                    className={`flex items-center gap-3 rounded-lg pl-0 pr-2 py-1 border-l-4 ${
                      e.id === nextEventId ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500' : 'border-transparent'
                    }`}
                    style={e.id === nextEventId ? undefined : { borderLeftColor: e.color }}
                  >
                    <span className="w-24 shrink-0 pl-2">
                      {e.allDay ? (
                        <span className="inline-block rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-bold text-slate-600 dark:text-slate-300">終日</span>
                      ) : (
                        <span className="text-base font-bold tabular-nums text-slate-700 dark:text-slate-200">{`${hhmm(e.start)}–${hhmm(e.end)}`}</span>
                      )}
                    </span>
                    <span className={`min-w-0 truncate text-base ${e.id === nextEventId ? 'font-bold' : ''} text-slate-900 dark:text-slate-100`}>{e.title}</span>
                    {e.id === nextEventId && <span className="shrink-0 rounded bg-blue-600 text-white text-[10px] font-bold px-1.5 py-0.5">次</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      case 'lessons':
        return (
          <section key={id} className="py-3">
            <Label icon={<Sun className="w-4 h-4 text-amber-500" />} empty={lessons.length === 0 ? 'なし' : undefined}>今日の授業</Label>
            {lessons.length === 0 ? (
              null
            ) : (
              <ul className="space-y-2.5">
                {lessons.map((s) => {
                  const t = bell?.periods.find((p) => p.period === s.period);
                  return (
                    <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <span className="w-14 shrink-0 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-center text-sm font-bold py-1">
                        {periodLabel(s.period)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenSubjectByName(s.subject)}
                        className="text-lg font-bold text-slate-900 dark:text-slate-50 hover:underline cursor-pointer"
                      >
                        {s.subject}
                      </button>
                      <span className="text-sm tabular-nums text-slate-500 dark:text-slate-400">{t ? `${t.start}–${t.end}` : ''}</span>
                      {s.links.map((l) => (
                        <a
                          key={l.id}
                          href={l.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 px-2.5 py-1 text-sm text-slate-800 dark:text-slate-100"
                        >
                          <FaviconImg url={l.url} className="w-3.5 h-3.5" />
                          {l.label}
                          <ExternalLink className="w-3 h-3 opacity-50" />
                        </a>
                      ))}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      case 'tasks':
        return (
          <section key={id} className="py-3">
            <Label icon={<ListChecks className="w-4 h-4 text-red-500" />} empty={dueTasks.length === 0 ? '3日以内の期限なし' : undefined}>校務の期限</Label>
            {dueTasks.length === 0 ? (
              null
            ) : (
              <ul className="space-y-2">
                {dueTasks.map((t) => {
                  const over = t.dueDate < todayKey;
                  const today = t.dueDate === todayKey;
                  return (
                    <li key={t.id} className="flex items-center gap-3">
                      <span
                        className={`w-[6.25rem] shrink-0 text-center rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                          over
                            ? 'bg-red-600 text-white'
                            : today
                              ? 'bg-amber-500 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {over ? '期限切れ' : today ? '今日' : t.dueDate.slice(5).replace('-', '/')}
                      </span>
                      <span className="min-w-0 truncate text-base font-medium text-slate-900 dark:text-slate-100">{t.title}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      case 'inbox':
        return (
          <section key={id} className="py-3 last:pb-0">
            <Label icon={<Inbox className="w-4 h-4 text-amber-600" />} empty={inboxItems.length === 0 ? '空' : undefined}>あとで受信箱{inboxItems.length > 0 ? `（${inboxItems.length}）` : ''}</Label>
            {inboxItems.length === 0 ? (
              null
            ) : (
              <ul className="space-y-1">
                {inboxItems.slice(0, 5).map((i) => (
                  <li key={i.id} className="text-base truncate text-slate-900 dark:text-slate-100">
                    {i.from && <span className="text-xs text-slate-500 mr-2">{i.from}</span>}
                    {i.text}
                  </li>
                ))}
                {inboxItems.length > 5 && <li className="text-xs text-slate-500">ほか{inboxItems.length - 5}件（画面上部の受信箱で確認）</li>}
              </ul>
            )}
          </section>
        );
    }
  };

  const visibleBlocks = blocks.filter((b) => !b.hidden);
  const leftBlocks = visibleBlocks.filter((b) => LEFT_BLOCKS.includes(b.id));
  const rightBlocks = visibleBlocks.filter((b) => !LEFT_BLOCKS.includes(b.id));

  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex items-baseline gap-4">
        <h2 className="text-3xl font-extrabold text-slate-900 dark:text-slate-50">今日</h2>
        <span className="text-xl font-medium text-slate-600 dark:text-slate-300">{dateLabel}</span>
      </div>

      {isSettingsMode && (
        <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-2.5 text-xs">
          <p className="mb-1.5 font-medium text-slate-600 dark:text-slate-300">表示する項目と順番（この端末に保存。左の列: 秘書・ゴール・定型作業 / 右の列: それ以外）</p>
          <ul className="space-y-1">
            {blocks.map((b, i) => (
              <li key={b.id} className="flex items-center gap-1.5">
                <button type="button" aria-label="上へ" disabled={i === 0} onClick={() => move(i, -1)} className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button type="button" aria-label="下へ" disabled={i === blocks.length - 1} onClick={() => move(i, 1)} className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button type="button" aria-label={b.hidden ? '表示する' : '非表示にする'} onClick={() => toggleHidden(i)} className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                  {b.hidden ? <EyeOff className="w-3.5 h-3.5 text-slate-400" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                <span className={b.hidden ? 'text-slate-400 line-through' : ''}>{BLOCK_LABEL[b.id]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {isSettingsMode && <TodayCardsManager cards={cards} onSave={onSaveCard} onRemove={onRemoveCard} onMove={onMoveCard} onReopen={(id) => onSetCardDone(id, false)} />}

      <div className="grid gap-6 lg:grid-cols-5 items-start">
        <div className="lg:col-span-3 space-y-5">{leftBlocks.map((b) => render(b.id))}</div>
        <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-slate-900 shadow-sm ring-1 ring-slate-200 dark:ring-slate-800 p-5 divide-y divide-slate-100 dark:divide-slate-800">
          {rightBlocks.map((b) => render(b.id))}
        </div>
      </div>
    </div>
  );
}
