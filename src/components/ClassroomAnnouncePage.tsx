import { useEffect, useState } from 'react';
import { CalendarClock, Loader2, Megaphone, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { AnnounceTemplate } from '../hooks/useUserState';
import {
  createAnnouncement,
  deleteAnnouncement,
  listMyCourses,
  listScheduled,
  type CourseInfo,
  type ScheduledAnnouncement,
} from '../lib/classroom';

const LEGACY_TPL_KEY = 'infodesk_announce_templates';
/** 以前この端末だけに保存していた定型文（クラウドへ一度だけ移す） */
const loadLegacyTemplates = (): AnnounceTemplate[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(LEGACY_TPL_KEY) || '[]');
    return Array.isArray(raw)
      ? raw
          .filter((t) => t && typeof t.id === 'string' && typeof t.text === 'string')
          .slice(0, 30)
          .map((t) => ({ id: t.id, title: String(t.title ?? '').slice(0, 40), text: String(t.text).slice(0, 5000) }))
      : [];
  } catch {
    return [];
  }
};

/** クラス名から「関連グループ」を決める（学年・クラス記号などを除いた共通部分） */
function groupKey(name: string): string {
  const n = name.trim();
  const y = /^\d{4}\s*(\d+期)/.exec(n);
  if (y) return y[1];
  const base = n
    .replace(/[（(]\s*(?:中|高)?\d[A-Za-z]*\s*[）)]/g, '')
    .replace(/[（(](?:文系|理系)[）)]/g, '')
    .replace(/\s*(?:中|高)\d[A-Za-z]*$/, '')
    .trim();
  return base || n;
}
interface Group {
  key: string;
  items: CourseInfo[];
}
function groupCourses(courses: CourseInfo[]): Group[] {
  const map = new Map<string, CourseInfo[]>();
  for (const c of courses) {
    const k = groupKey(c.name);
    map.set(k, [...(map.get(k) ?? []), c]);
  }
  const multi: Group[] = [];
  const single: CourseInfo[] = [];
  map.forEach((items, key) => {
    if (items.length > 1) multi.push({ key, items });
    else single.push(...items);
  });
  const byName = (a: CourseInfo, b: CourseInfo) => a.name.localeCompare(b.name, 'ja', { numeric: true });
  multi.forEach((g) => g.items.sort(byName));
  multi.sort((a, b) => a.key.localeCompare(b.key, 'ja', { numeric: true }));
  single.sort(byName);
  return single.length ? [...multi, { key: 'その他', items: single }] : multi;
}

const pad = (n: number) => String(n).padStart(2, '0');
/** datetime-local 用（端末のローカル時刻）。既定は「明日の 8:00」 */
const defaultWhen = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T08:00`;
};
const fmt = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const inputCls =
  'w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-sm text-slate-900 dark:text-slate-100';
const btn =
  'inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-600 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50';

/** 他の画面へ移って戻っても、接続状態・クラス一覧・入力途中の内容を保つ（メモリのみ。再読み込みで消える） */
const keep: {
  courses: CourseInfo[] | null;
  scheduled: ScheduledAnnouncement[];
  picked: string[];
  text: string;
  when: string;
  now: boolean;
  uid: string;
} = { courses: null, scheduled: [], picked: [], text: '', when: '', now: false, uid: '' };

interface PageProps {
  templates: AnnounceTemplate[];
  templatesLoaded: boolean;
  onChangeTemplates: (t: AnnounceTemplate[]) => void;
}

export function ClassroomAnnouncePage({ templates, templatesLoaded, onChangeTemplates }: PageProps) {
  const { isDemo, user } = useAuth();
  // 別のアカウントでログインし直したときは、前の人の一覧・本文を引き継がない
  if (keep.uid !== (user?.uid ?? '')) {
    Object.assign(keep, { courses: null, scheduled: [], picked: [], text: '', when: '', now: false, uid: user?.uid ?? '' });
  }
  const [courses, setCourses] = useState<CourseInfo[] | null>(keep.courses);
  const [picked, setPicked] = useState<string[]>(keep.picked);
  const [text, setText] = useState(keep.text);
  const [when, setWhen] = useState(keep.when || defaultWhen());
  const [now, setNow] = useState(keep.now);
  const [scheduled, setScheduled] = useState<ScheduledAnnouncement[]>(keep.scheduled);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    keep.courses = courses;
    keep.scheduled = scheduled;
    keep.picked = picked;
    keep.text = text;
    keep.when = when;
    keep.now = now;
  }, [courses, scheduled, picked, text, when, now]);

  // 以前の端末内の定型文を、クラウドが空のときだけ一度移す
  useEffect(() => {
    if (!templatesLoaded || templates.length > 0) return;
    const legacy = loadLegacyTemplates();
    if (legacy.length > 0) {
      onChangeTemplates(legacy);
      try {
        localStorage.removeItem(LEGACY_TPL_KEY);
      } catch {
        /* ignore */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templatesLoaded]);

  const courseName = (id: string) => {
    const c = courses?.find((x) => x.id === id);
    return c ? `${c.name}${c.section ? `（${c.section}）` : ''}` : id;
  };

  const loadScheduled = async (list: CourseInfo[]) => {
    const all: ScheduledAnnouncement[] = [];
    for (const c of list) all.push(...(await listScheduled(c.id)));
    all.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
    setScheduled(all);
  };

  const connect = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const list = await listMyCourses();
      setCourses(list);
      await loadScheduled(list);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    const body = text.trim();
    if (!courses || picked.length === 0 || !body) return;
    const at = now ? null : new Date(when);
    if (at && (Number.isNaN(at.getTime()) || at.getTime() < Date.now() + 60_000)) {
      setMsg({ ok: false, text: '予約日時は、今より先の時刻にしてください' });
      return;
    }
    const label = at ? `${fmt(at.toISOString())} に予約` : 'すぐに投稿';
    if (!window.confirm(`${picked.length}クラスに「${label}」します。よろしいですか？\n\n${body.slice(0, 120)}${body.length > 120 ? '…' : ''}`)) return;
    setBusy(true);
    setMsg(null);
    const failed: string[] = [];
    for (const id of picked) {
      try {
        await createAnnouncement(id, body, at);
      } catch (e) {
        failed.push(`${courseName(id)}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    try {
      await loadScheduled(courses);
    } catch {
      /* ignore */
    }
    setBusy(false);
    if (failed.length === 0) {
      setMsg({ ok: true, text: `${picked.length}クラスに${at ? '予約しました' : '投稿しました'}` });
      setText('');
    } else {
      setMsg({ ok: false, text: failed.join(' / ') });
    }
  };

  const cancelOne = async (a: ScheduledAnnouncement) => {
    if (!window.confirm(`${courseName(a.courseId)} の ${fmt(a.scheduledTime)} の予約を取り消しますか？`)) return;
    setBusy(true);
    try {
      await deleteAnnouncement(a.courseId, a.id);
      setScheduled((p) => p.filter((x) => x.id !== a.id));
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const saveTemplate = () => {
    const body = text.trim();
    if (!body) return;
    const title = window.prompt('定型文の名前', body.split('\n')[0].slice(0, 20));
    if (!title?.trim()) return;
    onChangeTemplates([...templates, { id: crypto.randomUUID(), title: title.trim().slice(0, 40), text: body.slice(0, 5000) }].slice(-30));
  };

  return (
    <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 max-w-4xl">
      <div className="mb-3 flex items-center gap-2">
        <Megaphone className="h-4 w-4 text-slate-500" aria-hidden />
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Classroom お知らせ予約</h2>
      </div>

      {isDemo ? (
        <p className="text-sm text-slate-500">体験版では使えません（Googleにログインして使います）。</p>
      ) : !courses ? (
        <div className="py-8 text-center">
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">Google Classroom のクラス一覧を読み込みます（お知らせの作成を許可する画面が出ます）。</p>
          <button type="button" onClick={() => void connect()} disabled={busy} className="rounded bg-[#1A73E8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1765CC] cursor-pointer disabled:opacity-60">
            {busy ? '読み込み中…' : 'Classroom に接続する'}
          </button>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_18rem]">
          <div className="space-y-3">
            <div>
              <p className="mb-1 text-xs font-bold text-slate-500">投稿するクラス（複数可）</p>
              {courses.length === 0 && <span className="text-sm text-slate-400">担当しているクラスがありません</span>}
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded border border-slate-200 dark:border-slate-800">
                {groupCourses(courses).map((g) => {
                  const ids = g.items.map((c) => c.id);
                  const all = ids.every((id) => picked.includes(id));
                  return (
                    <div key={g.key} className="grid grid-cols-[9rem_minmax(0,1fr)] gap-x-3 px-3 py-2">
                      <label className="flex items-start gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer" title="このグループをまとめて選択">
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          checked={all}
                          onChange={() => setPicked((p) => (all ? p.filter((x) => !ids.includes(x)) : Array.from(new Set([...p, ...ids]))))}
                        />
                        {g.key}
                      </label>
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        {g.items.map((c) => (
                          <label key={c.id} className="inline-flex items-center gap-1.5 text-sm cursor-pointer">
                            <input type="checkbox" checked={picked.includes(c.id)} onChange={() => setPicked((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))} />
                            {c.name}
                            {c.section && <span className="text-xs text-slate-400">{c.section}</span>}
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <p className="text-xs font-bold text-slate-500">本文</p>
                {templates.map((t) => (
                  <span key={t.id} className="inline-flex items-center overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 text-xs">
                    <button type="button" onClick={() => setText(t.text)} className="px-2.5 py-0.5 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer" title={t.text}>
                      {t.title}
                    </button>
                    <button type="button" aria-label={`${t.title}を削除`} onClick={() => window.confirm(`定型文「${t.title}」を削除しますか？`) && onChangeTemplates(templates.filter((x) => x.id !== t.id))} className="px-1.5 text-slate-400 hover:text-rose-600 cursor-pointer">
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={7} maxLength={5000} placeholder="お知らせの本文（添付なし）" className={inputCls} />
              <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                <button type="button" onClick={saveTemplate} disabled={!text.trim()} className="inline-flex items-center gap-1 hover:text-slate-700 cursor-pointer disabled:opacity-40">
                  <Plus className="h-3 w-3" />
                  この本文を定型文に登録
                </button>
                <span>{text.length}/5000</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-sm cursor-pointer">
                <input type="checkbox" checked={now} onChange={(e) => setNow(e.target.checked)} />
                予約せず、すぐに投稿する
              </label>
              {!now && (
                <label className="inline-flex items-center gap-1.5 text-sm">
                  <CalendarClock className="h-4 w-4 text-slate-500" aria-hidden />
                  <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-sm" />
                </label>
              )}
              <button
                type="button"
                onClick={() => void submit()}
                disabled={busy || picked.length === 0 || !text.trim()}
                className="ml-auto inline-flex items-center gap-1.5 rounded bg-[#1A73E8] px-4 py-1.5 text-sm font-medium text-white hover:bg-[#1765CC] cursor-pointer disabled:opacity-50"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {now ? '投稿する' : '予約する'}
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center">
              <p className="text-xs font-bold text-slate-500">予約中</p>
              <button type="button" onClick={() => void loadScheduled(courses)} disabled={busy} className={`${btn} ml-auto`}>
                更新
              </button>
            </div>
            {scheduled.length === 0 ? (
              <p className="text-sm text-slate-400">予約はありません</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {scheduled.map((a) => (
                  <li key={a.id} className="flex items-start gap-2 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold tabular-nums text-blue-600 dark:text-blue-400">
                        {fmt(a.scheduledTime)} <span className="font-normal text-slate-500">{courseName(a.courseId)}</span>
                      </p>
                      <p className="line-clamp-2 text-sm text-slate-800 dark:text-slate-100">{a.text}</p>
                    </div>
                    <button type="button" aria-label="予約を取り消す" onClick={() => void cancelOne(a)} disabled={busy} className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {msg && <p className={`mt-3 text-sm ${msg.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{msg.text}</p>}
    </section>
  );
}
