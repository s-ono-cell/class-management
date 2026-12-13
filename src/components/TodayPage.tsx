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

function Card({ icon, title, children, accent }: { icon: React.ReactNode; title: string; children: React.ReactNode; accent: string }) {
  return (
    <section className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden border-t-2 ${accent}`}>
      <h3 className="flex items-center gap-1.5 px-3.5 pt-2.5 pb-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
        {icon}
        {title}
      </h3>
      <div className="px-3.5 pb-3">{children}</div>
    </section>
  );
}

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
    goals: goals.map((g) => g.text.trim()).filter(Boolean),
    inboxCount: inboxItems.length,
  };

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
          <Card key={id} icon={<Target className="w-3.5 h-3.5 text-rose-500" />} title="今日のゴール（最大3つ）" accent="border-t-rose-400">
            <ul className="space-y-1.5">
              {goals.map((g, i) => (
                <li key={i} className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={g.done ? '未完了に戻す' : '完了にする'}
                    disabled={!g.text.trim()}
                    onClick={() => setGoals((p) => p.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}
                    className={`w-5 h-5 shrink-0 rounded-full border flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-default ${
                      g.done ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 dark:border-slate-600 text-transparent hover:border-emerald-400'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                  </button>
                  <input
                    value={g.text}
                    maxLength={120}
                    placeholder={i === 0 ? '最優先の1つ' : i === 1 ? '2つ目（任意）' : '3つ目（任意）'}
                    onChange={(e) => setGoals((p) => p.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                    className={`flex-1 min-w-0 bg-transparent text-sm outline-none border-b border-transparent focus:border-slate-300 dark:focus:border-slate-600 py-0.5 ${
                      g.done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-100'
                    }`}
                  />
                </li>
              ))}
            </ul>
          </Card>
        );
      case 'cards':
        return (
          <Card key={id} icon={<ListChecks className="w-3.5 h-3.5 text-emerald-600" />} title={`今日の定型作業（${visibleCards.length}件）`} accent="border-t-emerald-400">
            {visibleCards.length === 0 ? (
              <p className="text-xs text-slate-500">今日の定型作業はありません（または、すべて完了しました）。</p>
            ) : (
              <ul className="space-y-2">
                {visibleCards.map((c) => (
                  <li key={c.id} className="flex items-start gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-800 dark:text-slate-100">{c.title}</div>
                      {c.links.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {c.links.map((l, i) => {
                            const href = fillDate(l.url, now);
                            return (
                              <a
                                key={i}
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                              >
                                <FaviconImg url={href} className="w-3.5 h-3.5" />
                                {l.label}
                                <ExternalLink className="w-3 h-3 opacity-50" />
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSetCardDone(c.id, true)}
                      className="shrink-0 inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-2.5 py-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      完了
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      case 'schedule':
        return (
          <Card key={id} icon={<CalendarDays className="w-3.5 h-3.5 text-blue-500" />} title="一日の予定" accent="border-t-blue-400">
            {!cal.connected ? (
              <button type="button" onClick={onOpenCalendar} className="text-xs text-[#1967D2] dark:text-blue-300 hover:underline cursor-pointer">
                カレンダーを開いてGoogleカレンダーに接続する
              </button>
            ) : todaysEvents.length === 0 ? (
              <p className="text-xs text-slate-500">今日の予定はありません。</p>
            ) : (
              <ul className="space-y-1">
                {todaysEvents.map((e) => (
                  <li key={e.id} className={`flex items-baseline gap-2 text-sm rounded px-1.5 py-0.5 ${e.id === nextEventId ? 'bg-blue-50 dark:bg-blue-950/40 font-semibold' : ''}`}>
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: e.color }} />
                    <span className="w-24 shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {e.allDay ? '終日' : `${hhmm(e.start)}–${hhmm(e.end)}`}
                    </span>
                    <span className="min-w-0 truncate text-slate-800 dark:text-slate-100">{e.title}</span>
                    {e.id === nextEventId && <span className="text-[10px] text-blue-600 dark:text-blue-300 shrink-0">次</span>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      case 'lessons':
        return (
          <Card key={id} icon={<Sun className="w-3.5 h-3.5 text-amber-500" />} title="今日の授業" accent="border-t-amber-400">
            {lessons.length === 0 ? (
              <p className="text-xs text-slate-500">今日の時間割はありません。</p>
            ) : (
              <ul className="space-y-1.5">
                {lessons.map((s) => {
                  const t = bell?.periods.find((p) => p.period === s.period);
                  return (
                    <li key={s.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <span className="w-10 shrink-0 text-xs font-bold text-slate-500">{periodLabel(s.period)}</span>
                      <span className="w-24 shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{t ? `${t.start}–${t.end}` : ''}</span>
                      <button
                        type="button"
                        onClick={() => onOpenSubjectByName(s.subject)}
                        className="font-medium text-slate-800 dark:text-slate-100 hover:underline cursor-pointer"
                      >
                        {s.subject}
                      </button>
                      {s.links.map((l) => (
                        <a
                          key={l.id}
                          href={l.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[11px] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <FaviconImg url={l.url} className="w-3 h-3" />
                          {l.label}
                          <ExternalLink className="w-2.5 h-2.5 opacity-50" />
                        </a>
                      ))}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        );
      case 'tasks':
        return (
          <Card key={id} icon={<ListChecks className="w-3.5 h-3.5 text-red-500" />} title="校務（期限が近いもの）" accent="border-t-red-400">
            {dueTasks.length === 0 ? (
              <p className="text-xs text-slate-500">3日以内に期限のタスクはありません。</p>
            ) : (
              <ul className="space-y-1">
                {dueTasks.map((t) => {
                  const over = t.dueDate < todayKey;
                  return (
                    <li key={t.id} className="flex items-baseline gap-2 text-sm">
                      <span className={`shrink-0 text-xs tabular-nums ${over ? 'text-red-600 font-bold' : t.dueDate === todayKey ? 'text-amber-600 font-bold' : 'text-slate-500'}`}>
                        {over ? '期限切れ' : t.dueDate === todayKey ? '今日' : t.dueDate.slice(5).replace('-', '/')}
                      </span>
                      <span className="min-w-0 truncate text-slate-800 dark:text-slate-100">{t.title}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        );
      case 'inbox':
        return (
          <Card key={id} icon={<Inbox className="w-3.5 h-3.5 text-amber-600" />} title={`あとで受信箱（${inboxItems.length}件）`} accent="border-t-amber-300">
            {inboxItems.length === 0 ? (
              <p className="text-xs text-slate-500">空です。</p>
            ) : (
              <ul className="space-y-1">
                {inboxItems.slice(0, 5).map((i) => (
                  <li key={i.id} className="text-sm truncate text-slate-800 dark:text-slate-100">
                    {i.from && <span className="text-xs text-slate-500 mr-1.5">{i.from}</span>}
                    {i.text}
                  </li>
                ))}
                {inboxItems.length > 5 && <li className="text-xs text-slate-500">ほか{inboxItems.length - 5}件（画面上部の受信箱で確認）</li>}
              </ul>
            )}
          </Card>
        );
    }
  };

  return (
    <div className="space-y-3 max-w-3xl">
      <div className="flex items-baseline gap-3">
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">今日</h2>
        <span className="text-sm text-slate-500 dark:text-slate-400">{dateLabel}</span>
      </div>

      {isSettingsMode && (
        <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-2.5 text-xs">
          <p className="mb-1.5 font-medium text-slate-600 dark:text-slate-300">表示する項目と順番（この端末に保存）</p>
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

      {blocks.filter((b) => !b.hidden).map((b) => render(b.id))}
    </div>
  );
}
