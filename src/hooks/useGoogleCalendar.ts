import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  CalendarAuthError,
  fetchCalendarList,
  fetchEvents,
  requestCalendarToken,
  type CalendarEvent,
  type CalendarInfo,
} from '../lib/googleCalendar';

const SELECTED_KEY = 'infodesk_cal_selected';
const loadSaved = (): string[] | null => {
  try {
    const raw = localStorage.getItem(SELECTED_KEY);
    const arr = raw ? JSON.parse(raw) : null;
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : null;
  } catch {
    return null;
  }
};
const saveSelected = (cals: CalendarInfo[]) => {
  try {
    localStorage.setItem(SELECTED_KEY, JSON.stringify(cals.filter((c) => c.selected).map((c) => c.id)));
  } catch {
    /* ignore */
  }
};
/** 保存済みの選択（この端末のみ）を反映。未保存なら Google 側の既定（メイン等） */
const applySaved = (cals: CalendarInfo[]): CalendarInfo[] => {
  const saved = loadSaved();
  return saved ? cals.map((c) => ({ ...c, selected: saved.includes(c.id) })) : cals;
};

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** 体験版用のサンプル（Google には接続しない） */
function demoData(from: Date): { calendars: CalendarInfo[]; events: CalendarEvent[] } {
  const calendars: CalendarInfo[] = [
    { id: 'demo-main', name: '自分', color: '#1A73E8', selected: true },
    { id: 'demo-school', name: '学校行事', color: '#EA4335', selected: true },
    { id: 'demo-holiday', name: '日本の祝日', color: '#188038', selected: true },
  ];
  const events: CalendarEvent[] = [];
  const mk = (cal: CalendarInfo, title: string, day: Date, h: number | null, len = 1) => {
    const start = h === null ? day : new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, 0);
    const end = h === null ? addDays(day, len) : new Date(day.getFullYear(), day.getMonth(), day.getDate(), h + len, 0);
    events.push({ id: `${cal.id}:${title}:${day.getTime()}`, calendarId: cal.id, title, allDay: h === null, start, end, color: cal.color });
  };
  for (let i = 0; i < 70; i++) {
    const day = addDays(from, i);
    const dow = day.getDay();
    if (dow === 1) mk(calendars[0], '運営委員会', day, 16);
    if (dow === 3) mk(calendars[0], 'ネットワーク定期点検', day, 15);
    if (dow === 3 && i % 14 < 7) mk(calendars[0], '情報科会議', day, 13);
    if (dow === 5) mk(calendars[1], '職員会議', day, 15);
    if (i === 38) ['朝学習', '1限 授業', '2限 授業', '3限 授業', '昼 打合せ', '5限 授業', '放課後 面談', '部活動'].forEach((t, k) => mk(calendars[0], t, day, 8 + k));
    if (i % 17 === 4) mk(calendars[1], '学校説明会', day, null, 1);
    if (i % 23 === 9) mk(calendars[2], '祝日', day, null, 1);
  }
  return { calendars, events };
}

/** Googleカレンダー（読み取り専用）。トークン・予定はメモリのみに保持し、保存しない */
export function useGoogleCalendar(rangeStart: Date, rangeEnd: Date) {
  const { isDemo } = useAuth();
  const tokenRef = useRef<{ token: string; expiresAt: number } | null>(null);
  const [connected, setConnected] = useState(false);
  const [calendars, setCalendars] = useState<CalendarInfo[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fromKey = rangeStart.getTime();
  const toKey = rangeEnd.getTime();

  const connect = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      if (isDemo) {
        const d = demoData(addDays(startOfDay(new Date()), -35));
        setCalendars(applySaved(d.calendars));
        setConnected(true);
        return;
      }
      const t = await requestCalendarToken();
      tokenRef.current = t;
      setCalendars(applySaved(await fetchCalendarList(t.token)));
      setConnected(true);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      setError(
        code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request'
          ? '許可がキャンセルされました。'
          : err instanceof Error && err.message
            ? `接続できませんでした: ${err.message}`
            : '接続できませんでした。'
      );
    } finally {
      setLoading(false);
    }
  }, [isDemo]);

  const toggleCalendar = useCallback((id: string) => {
    setCalendars((prev) => {
      const next = prev.map((c) => (c.id === id ? { ...c, selected: !c.selected } : c));
      saveSelected(next);
      return next;
    });
  }, []);

  const setAllCalendars = useCallback((selected: boolean) => {
    setCalendars((prev) => {
      const next = prev.map((c) => ({ ...c, selected }));
      saveSelected(next);
      return next;
    });
  }, []);

  const selectedKey = calendars.filter((c) => c.selected).map((c) => c.id).join('|');

  useEffect(() => {
    if (!connected) return;
    const selected = calendars.filter((c) => c.selected);
    const from = new Date(fromKey);
    const to = new Date(toKey);
    if (isDemo) {
      const all = demoData(addDays(startOfDay(new Date()), -35)).events;
      const ids = new Set(selected.map((c) => c.id));
      setEvents(all.filter((e) => ids.has(e.calendarId) && e.start < to && e.end > from));
      return;
    }
    const t = tokenRef.current;
    if (!t || t.expiresAt < Date.now()) {
      tokenRef.current = null;
      setConnected(false);
      setEvents([]);
      setError('接続の有効期限が切れました。もう一度「読み込む」を押してください。');
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchEvents(t.token, selected, from, to)
      .then((ev) => {
        if (!cancelled) {
          setEvents(ev);
          setError(null);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof CalendarAuthError) {
          tokenRef.current = null;
          setConnected(false);
          setEvents([]);
        }
        setError(err instanceof Error ? err.message : '取得に失敗しました。');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, fromKey, toKey, selectedKey, isDemo]);

  return { connected, calendars, events, loading, error, connect, toggleCalendar, setAllCalendars };
}
