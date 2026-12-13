import { useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, Eye, EyeOff } from 'lucide-react';
import { useGoogleCalendar } from '../hooks/useGoogleCalendar';
import type { InboxItem } from '../hooks/useInbox';
import type { StaffTask } from '../types/admin';
import { periodLabel, type BellSchedule, type SubjectConfig, type SubjectProgressRecord, type TimetableSlot, type UnitPlanItem, type Weekday } from '../types/workspace';
import { FaviconImg } from './SidebarMenu';
import { SecretaryCard } from './SecretaryCard';
import type { SecretaryInput } from '../lib/secretary';
import { TodayCardsManager } from './TodayCardsManager';
import { fillDate, isCardVisible, type TodayCard, type TodayCardInput } from '../hooks/useTodayCards';

type BlockId = 'secretary' | 'goals' | 'cards' | 'timeline' | 'tasks' | 'inbox';
interface BlockPref {
  id: BlockId;
  hidden: boolean;
}

const BLOCK_LABEL: Record<BlockId, string> = {
  secretary: '秘書（今日のブリーフ）',
  goals: '今日のゴール',
  cards: '定型作業（やること＋直リンク）',
  timeline: '今日の流れ（授業＋予定）',
  tasks: '校務（期限が近いもの）',
  inbox: 'あとで受信箱',
};
const DEFAULT_BLOCKS: BlockPref[] = (Object.keys(BLOCK_LABEL) as BlockId[]).map((id) => ({ id, hidden: false }));
const BLOCKS_KEY = 'infodesk_today_blocks_v2';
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
      for (const b of DEFAULT_BLOCKS) if (!seen.has(b.id)) out.push(b);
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

/** 見出し: 小さく、淡く。箱は使わず、細い線とあき(余白)で区切る */
const TONES = {
  rose: ['text-rose-600 dark:text-rose-400', 'bg-rose-300 dark:bg-rose-800'],
  blue: ['text-blue-600 dark:text-blue-400', 'bg-blue-300 dark:bg-blue-800'],
  emerald: ['text-emerald-600 dark:text-emerald-400', 'bg-emerald-300 dark:bg-emerald-800'],
  red: ['text-red-600 dark:text-red-400', 'bg-red-300 dark:bg-red-800'],
  amber: ['text-amber-600 dark:text-amber-400', 'bg-amber-300 dark:bg-amber-800'],
} as const;
function H({ children, tone }: { children: React.ReactNode; tone: keyof typeof TONES }) {
  return (
    <h3 className={`mb-2 flex items-center gap-2 text-sm font-bold tracking-wide ${TONES[tone][0]}`}>
      {children}
      <span className={`h-0.5 flex-1 rounded ${TONES[tone][1]}`} />
    </h3>
  );
}

const BOX = 'rounded-md bg-white dark:bg-slate-900 ring-1 ring-slate-200 dark:ring-slate-800 shadow-sm p-3.5';

const Muted = ({ children }: { children: React.ReactNode }) => <p className="text-base text-slate-400 dark:text-slate-500">{children}</p>;

interface TLItem {
  key: string;
  sort: number;
  time: string;
  title: string;
  sub?: string;
  past: boolean;
  links?: { id: string; label: string; url: string }[];
  onClick?: () => void;
  kind: 'lesson' | 'event' | 'allday';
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
  workspaceLoaded: boolean;
  onSaveCard: (id: string | null, v: TodayCardInput) => void;
  onRemoveCard: (id: string) => void;
  onMoveCard: (id: string, dir: -1 | 1) => void;
  onSetCardDone: (id: string, done: boolean) => void;
  onOpenCalendar: () => void;
  onOpenSubjectByName: (name: string) => void;
}

export function TodayPage({ isSettingsMode, timetable, bellSchedules, activeScheduleId, staffTasks, inboxItems, subjects, unitPlans, progressRecords, cards, workspaceLoaded, onSaveCard, onRemoveCard, onMoveCard, onSetCardDone, onOpenCalendar, onOpenSubjectByName }: Props) {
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

  const toggleHidden = (id: BlockId) => setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, hidden: !b.hidden } : b)));
  const shown = (id: BlockId) => !blocks.find((b) => b.id === id)?.hidden;

  const dateNum = `${now.getMonth() + 1}月${now.getDate()}日`;
  const dow = `${'日月火水木金土'[now.getDay()]}曜日`;

  // 授業と予定を、1本の時間の流れにまとめる
  const toMin = (hm?: string) => {
    const m = /^(\d{1,2}):(\d{2})/.exec(hm ?? '');
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const timeline: TLItem[] = [];
  for (const e of todaysEvents) {
    if (e.allDay) {
      timeline.push({ key: 'e' + e.id, sort: -1, time: '終日', title: e.title, past: false, kind: 'allday' });
    } else {
      timeline.push({ key: 'e' + e.id, sort: e.start.getHours() * 60 + e.start.getMinutes(), time: hhmm(e.start), title: e.title, sub: `〜${hhmm(e.end)}`, past: e.end <= now, kind: 'event' });
    }
  }
  for (const sl of lessons) {
    const t = bell?.periods.find((q) => q.period === sl.period);
    const st = toMin(t?.start);
    const en = toMin(t?.end);
    timeline.push({
      key: 'l' + sl.id,
      sort: st ?? 480 + sl.period * 60,
      time: t?.start ?? '',
      title: sl.subject,
      sub: periodLabel(sl.period),
      past: en != null && en <= nowMin,
      links: sl.links,
      onClick: () => onOpenSubjectByName(sl.subject),
      kind: 'lesson',
    });
  }
  timeline.sort((a, b) => a.sort - b.sort);
  const nextKey = timeline.find((x) => x.kind !== 'allday' && !x.past)?.key;

  const goalsPanel = (
    <section className={BOX}>
      <H tone="rose">今日のゴール</H>
      <ul className="space-y-1.5">
        {goals.map((g, i) => (
          <li key={i} className="flex items-center gap-3">
            <button
              type="button"
              aria-label={g.done ? '未完了に戻す' : '完了にする'}
              disabled={!g.text.trim()}
              onClick={() => setGoals((p) => p.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold cursor-pointer disabled:cursor-default ${
                g.done ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 hover:bg-emerald-100 hover:text-emerald-600'
              }`}
            >
              {g.done ? <Check className="h-4 w-4" /> : i + 1}
            </button>
            <input
              value={g.text}
              maxLength={120}
              placeholder={i === 0 ? '最優先の1つ' : i === 1 ? '2つ目（任意）' : '3つ目（任意）'}
              onChange={(e) => setGoals((p) => p.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
              className={`min-w-0 flex-1 bg-transparent py-1 outline-none border-b border-transparent focus:border-slate-300 dark:focus:border-slate-600 placeholder:text-slate-400 dark:placeholder:text-slate-600 ${
                i === 0 ? 'text-xl font-bold' : 'text-lg font-medium'
              } ${g.done ? 'text-slate-400 line-through' : 'text-slate-900 dark:text-slate-50'}`}
            />
          </li>
        ))}
      </ul>
      {goalCandidates.length > 0 && goals.some((g) => !g.text.trim()) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 pl-10 text-sm text-slate-500 dark:text-slate-400">
          <span className="text-xs text-slate-400">候補</span>
          {goalCandidates.map((c) => (
            <button key={c.text} type="button" onClick={() => adoptGoal(c.text)} className="max-w-[18rem] truncate hover:text-slate-900 dark:hover:text-slate-100 hover:underline cursor-pointer" title={c.text}>
              ＋ {c.text}
              <span className="ml-1 text-xs text-slate-400">{c.hint}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );

  const cardsPanel = (
    <section className={BOX}>
      <H tone="emerald">定型作業</H>
      {visibleCards.length === 0 ? (
        <Muted>今日の定型作業はありません</Muted>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {visibleCards.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-1.5">
              <button
                type="button"
                aria-label="完了にする"
                title="完了にする"
                onClick={() => onSetCardDone(c.id, true)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-slate-300 dark:border-slate-600 text-transparent hover:border-emerald-500 hover:text-emerald-500 cursor-pointer"
              >
                <Check className="h-4 w-4" />
              </button>
              <span className="text-base font-semibold text-slate-900 dark:text-slate-50">{c.title}</span>
              <span className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-x-4 gap-y-1">
                {c.links.map((l, i) => {
                  const href = fillDate(l.url, now);
                  return (
                    <a key={i} href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 dark:text-blue-300 hover:underline">
                      <FaviconImg url={href} className="h-4 w-4" />
                      {l.label}
                      <ExternalLink className="h-3 w-3 opacity-50" />
                    </a>
                  );
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  const timelinePanel = (
    <section className={BOX}>
      <H tone="blue">今日の流れ</H>
      {!cal.connected && timeline.length === 0 ? (
        <button type="button" onClick={onOpenCalendar} className="text-base text-blue-700 dark:text-blue-300 hover:underline cursor-pointer">
          カレンダーに接続すると、予定もここに並びます
        </button>
      ) : timeline.length === 0 ? (
        <Muted>授業・予定はありません</Muted>
      ) : (
        <ol>
          {timeline.map((x) => {
            const isNext = x.key === nextKey;
            return (
              <li key={x.key} className={`grid grid-cols-[3.75rem_minmax(0,1fr)] items-baseline gap-x-3 py-1 ${x.past ? 'opacity-40' : ''}`}>
                <span className={`text-sm font-semibold tabular-nums ${isNext ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'}`}>{x.time}</span>
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                  {x.kind === 'lesson' && <span className="text-xs font-bold text-amber-600 dark:text-amber-400">{x.sub}</span>}
                  {x.onClick ? (
                    <button type="button" onClick={x.onClick} className="truncate text-left text-base font-bold text-slate-900 dark:text-slate-50 hover:underline cursor-pointer" title={x.title}>
                      {x.title}
                    </button>
                  ) : (
                    <span className={`truncate text-base ${isNext ? 'font-bold' : 'font-medium'} text-slate-900 dark:text-slate-50`} title={x.title}>
                      {x.title}
                    </span>
                  )}
                  {x.kind === 'event' && x.sub && <span className="text-xs tabular-nums text-slate-400">{x.sub}</span>}
                  {x.links?.map((l) => (
                    <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-blue-700 dark:text-blue-300 hover:underline">
                      <FaviconImg url={l.url} className="h-3.5 w-3.5" />
                      {l.label}
                    </a>
                  ))}
                  {isNext && <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">次</span>}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );

  const tasksPanel = (
    <section className={BOX}>
      <H tone="red">校務の期限</H>
      {dueTasks.length === 0 ? (
        <Muted>3日以内の期限はありません</Muted>
      ) : (
        <ul>
          {dueTasks.map((t) => {
            const over = t.dueDate < todayKey;
            const today = t.dueDate === todayKey;
            return (
              <li key={t.id} className="grid grid-cols-[3.75rem_minmax(0,1fr)] items-baseline gap-x-3 py-1">
                <span className={`text-sm font-bold tabular-nums ${over ? 'text-red-600' : today ? 'text-amber-600' : 'text-slate-400 dark:text-slate-500'}`}>
                  {over ? '期限切れ' : today ? '今日' : t.dueDate.slice(5).replace('-', '/')}
                </span>
                <span className="truncate text-base font-medium text-slate-900 dark:text-slate-50" title={t.title}>
                  {t.title}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  const inboxPanel = (
    <section className={BOX}>
      <H tone="amber">{inboxItems.length > 0 ? `あとで受信箱（${inboxItems.length}）` : 'あとで受信箱'}</H>
      {inboxItems.length === 0 ? (
        <Muted>空です</Muted>
      ) : (
        <ul>
          {inboxItems.slice(0, 4).map((i) => (
            <li key={i.id} className="grid grid-cols-[3.75rem_minmax(0,1fr)] items-baseline gap-x-3 py-1">
              <span className="truncate text-xs text-slate-400" title={i.from}>{i.from}</span>
              <span className="truncate text-base text-slate-800 dark:text-slate-100" title={i.text}>{i.text}</span>
            </li>
          ))}
          {inboxItems.length > 4 && <li className="pt-1 text-xs text-slate-400">ほか{inboxItems.length - 4}件</li>}
        </ul>
      )}
    </section>
  );

  const bright = (x: React.ReactNode, id: BlockId) => (shown(id) ? <div key={id}>{x}</div> : null);

  return (
    <div className="max-w-[88rem] pt-1">
      {isSettingsMode && (
        <div className="mb-5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-2.5 text-xs">
          <p className="mb-1.5 font-medium text-slate-600 dark:text-slate-300">表示する項目（この端末に保存）</p>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {blocks.map((b) => (
              <button key={b.id} type="button" onClick={() => toggleHidden(b.id)} className="inline-flex items-center gap-1.5 cursor-pointer">
                {b.hidden ? <EyeOff className="h-3.5 w-3.5 text-slate-400" /> : <Eye className="h-3.5 w-3.5" />}
                <span className={b.hidden ? 'text-slate-400 line-through' : ''}>{BLOCK_LABEL[b.id]}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {isSettingsMode && (
        <div className="mb-5">
          <TodayCardsManager cards={cards} onSave={onSaveCard} onRemove={onRemoveCard} onMove={onMoveCard} onReopen={(id) => onSetCardDone(id, false)} />
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-[9rem_minmax(0,1.3fr)_minmax(0,1fr)] lg:items-stretch">
        <header className="lg:row-start-1 lg:pt-1">
          <h2 className="text-2xl whitespace-nowrap font-black tracking-tight leading-none text-slate-900 dark:text-slate-50">{dateNum}</h2>
          <p className="mt-1 text-base font-medium text-slate-500 dark:text-slate-400">{dow}</p>
        </header>
        {shown('secretary') && (
          <div className="lg:col-start-2 lg:col-span-2 lg:row-start-1">
            <SecretaryCard input={secretaryInput} ready={!cal.loading && workspaceLoaded} isSettingsMode={isSettingsMode} />
          </div>
        )}
        {shown('goals') && <div className="lg:col-start-2 lg:row-start-2 [&>section]:h-full">{goalsPanel}</div>}
        {shown('timeline') && <div className="lg:col-start-3 lg:row-start-2 [&>section]:h-full">{timelinePanel}</div>}
        {shown('cards') && <div className="lg:col-start-2 lg:row-start-3">{cardsPanel}</div>}
        {(shown('tasks') || shown('inbox')) && (
          <div className="lg:col-start-3 lg:row-start-3 space-y-3">
            {shown('tasks') && tasksPanel}
            {shown('inbox') && inboxPanel}
          </div>
        )}
      </div>
    </div>
  );
}
