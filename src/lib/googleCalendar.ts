import { GoogleAuthProvider, reauthenticateWithPopup } from 'firebase/auth';
import { ALLOWED_EMAIL_DOMAIN, auth } from './firebase';

export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
const API = 'https://www.googleapis.com/calendar/v3';

export interface CalendarInfo {
  id: string;
  name: string;
  color: string;
  selected: boolean;
}

export interface CalendarEvent {
  id: string;
  calendarId: string;
  title: string;
  allDay: boolean;
  start: Date;
  /** 終日予定は排他的終了（Google の仕様どおり）。時刻付きは実際の終了時刻 */
  end: Date;
  color: string;
  link?: string;
}

export class CalendarAuthError extends Error {}

/** 読み取り専用スコープの許可を求め、アクセストークン（約1時間有効）を得る。保存はしない */
export async function requestCalendarToken(): Promise<{ token: string; expiresAt: number }> {
  const user = auth.currentUser;
  if (!user) throw new CalendarAuthError('ログインしていません');
  const provider = new GoogleAuthProvider();
  provider.addScope(CALENDAR_SCOPE);
  provider.setCustomParameters({ hd: ALLOWED_EMAIL_DOMAIN, login_hint: user.email ?? '' });
  const result = await reauthenticateWithPopup(user, provider);
  const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken;
  if (!token) throw new CalendarAuthError('アクセストークンを取得できませんでした');
  return { token, expiresAt: Date.now() + 55 * 60 * 1000 };
}

async function api<T>(token: string, path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) throw new CalendarAuthError('認証の有効期限が切れました');
  if (!res.ok) {
    let reason = '';
    try {
      const j = (await res.json()) as { error?: { message?: string; errors?: { reason?: string }[]; status?: string } };
      reason = j.error?.errors?.[0]?.reason || j.error?.status || '';
      if (reason === 'accessNotConfigured' || /has not been used|is disabled/i.test(j.error?.message ?? '')) {
        throw new Error('Google Calendar API が、このプロジェクトで有効になっていません（GCPで有効化してください）');
      }
      if (reason === 'insufficientPermissions' || reason === 'PERMISSION_DENIED') {
        throw new Error('カレンダーの閲覧が許可されていません（許可の画面で、カレンダーにチェックが入っているか確認してください）');
      }
    } catch (e) {
      if (e instanceof Error && !(e instanceof SyntaxError)) throw e;
    }
    throw new Error(`カレンダーの取得に失敗しました (${res.status}${reason ? `: ${reason}` : ''})`);
  }
  return (await res.json()) as T;
}

export async function fetchCalendarList(token: string): Promise<CalendarInfo[]> {
  const data = await api<{
    items?: { id: string; summary?: string; summaryOverride?: string; backgroundColor?: string; selected?: boolean; primary?: boolean }[];
  }>(token, '/users/me/calendarList?minAccessRole=reader&fields=items(id,summary,summaryOverride,backgroundColor,selected,primary)');
  return (data.items ?? []).map((c) => ({
    id: c.id,
    name: c.summaryOverride || c.summary || c.id,
    color: c.backgroundColor || '#1A73E8',
    selected: c.selected === true || c.primary === true,
  }));
}

interface RawEvent {
  id: string;
  status?: string;
  summary?: string;
  htmlLink?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
}

const parseDateOnly = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export async function fetchEvents(
  token: string,
  calendars: CalendarInfo[],
  from: Date,
  to: Date
): Promise<CalendarEvent[]> {
  const out: CalendarEvent[] = [];
  await Promise.all(
    calendars.map(async (cal) => {
      const q =
        `?timeMin=${encodeURIComponent(from.toISOString())}&timeMax=${encodeURIComponent(to.toISOString())}` +
        '&singleEvents=true&orderBy=startTime&maxResults=250&fields=items(id,status,summary,htmlLink,start,end)';
      const data = await api<{ items?: RawEvent[] }>(token, `/calendars/${encodeURIComponent(cal.id)}/events${q}`);
      for (const e of data.items ?? []) {
        if (e.status === 'cancelled' || !e.start || !e.end) continue;
        const allDay = !e.start.dateTime;
        const start = allDay ? parseDateOnly(e.start.date ?? '') : new Date(e.start.dateTime as string);
        const end = allDay ? parseDateOnly(e.end.date ?? e.start.date ?? '') : new Date((e.end.dateTime ?? e.start.dateTime) as string);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) continue;
        out.push({
          id: `${cal.id}:${e.id}`,
          calendarId: cal.id,
          title: e.summary?.trim() || '(タイトルなし)',
          allDay,
          start,
          end,
          color: cal.color,
          link: e.htmlLink,
        });
      }
    })
  );
  return out;
}
