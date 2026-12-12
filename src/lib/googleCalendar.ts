import { GoogleAuthProvider, reauthenticateWithPopup } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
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

interface Token {
  token: string;
  expiresAt: number;
}

/** 画面を離れても保持するための、メモリ上のトークン（保存はしない） */
let cached: Token | null = null;
export const peekToken = (): Token | null => (cached && cached.expiresAt > Date.now() ? cached : null);
export const clearToken = () => {
  cached = null;
};

// ---- Google Identity Services（トークン更新を静かに行える） ----
/* eslint-disable @typescript-eslint/no-explicit-any */
let gisLoading: Promise<void> | null = null;
function loadGis(): Promise<void> {
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve();
  if (gisLoading) return gisLoading;
  gisLoading = new Promise<void>((resolve, reject) => {
    const el = document.createElement('script');
    el.src = 'https://accounts.google.com/gsi/client';
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => {
      gisLoading = null;
      reject(new Error('Google の認証ライブラリを読み込めませんでした'));
    };
    document.head.appendChild(el);
  });
  return gisLoading;
}

async function gisToken(prompt: '' | 'none'): Promise<Token> {
  await loadGis();
  const user = auth.currentUser;
  return new Promise<Token>((resolve, reject) => {
    const client = (window as any).google.accounts.oauth2.initTokenClient({
      client_id: firebaseConfig.oAuthClientId,
      scope: CALENDAR_SCOPE,
      hint: user?.email ?? undefined,
      hd: ALLOWED_EMAIL_DOMAIN,
      prompt,
      callback: (resp: any) => {
        if (resp?.access_token) {
          resolve({ token: resp.access_token, expiresAt: Date.now() + (Number(resp.expires_in) || 3600) * 1000 - 60_000 });
        } else {
          reject(new CalendarAuthError(resp?.error || 'no_token'));
        }
      },
      error_callback: (err: any) => reject(new CalendarAuthError(err?.type || 'gis_error')),
    });
    client.requestAccessToken();
  });
}
/* eslint-enable @typescript-eslint/no-explicit-any */

async function firebasePopupToken(): Promise<Token> {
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

/**
 * アクセストークンを得る。
 * - 有効なものがあれば再利用
 * - なければ Google Identity Services で取得（interactive=false なら画面を出さず静かに更新。できなければ例外）
 * - interactive=true で GIS が使えない場合は、Firebase のポップアップにフォールバック
 */
export async function getCalendarToken(interactive: boolean, force = false): Promise<Token> {
  if (!force) {
    const t = peekToken();
    if (t && t.expiresAt - Date.now() > 120_000) return t;
  }
  try {
    cached = await gisToken(interactive ? '' : 'none');
    return cached;
  } catch (err) {
    if (!interactive) throw err;
  }
  cached = await firebasePopupToken();
  return cached;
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

// ---- 端末内キャッシュ（この端末のブラウザのみ。ログアウト時に削除） ----
const CACHE_KEY = 'infodesk_cal_cache_v1';
const CACHE_MAX_AGE = 30 * 24 * 3600 * 1000;
const CACHE_MAX_ENTRIES = 150;

interface SerEvent extends Omit<CalendarEvent, 'start' | 'end'> {
  start: number;
  end: number;
}
interface CacheEntry {
  from: number;
  to: number;
  at: number;
  events: SerEvent[];
}
interface CacheShape {
  calendars: CalendarInfo[] | null;
  entries: Record<string, CacheEntry>;
}

function readCache(): CacheShape {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const c = JSON.parse(raw) as CacheShape;
      if (c && typeof c === 'object' && c.entries) return c;
    }
  } catch {
    /* ignore */
  }
  return { calendars: null, entries: {} };
}
function writeCache(c: CacheShape) {
  try {
    const now = Date.now();
    const keys = Object.keys(c.entries)
      .filter((k) => now - c.entries[k].at < CACHE_MAX_AGE)
      .sort((a, b) => c.entries[b].at - c.entries[a].at)
      .slice(0, CACHE_MAX_ENTRIES);
    const entries: Record<string, CacheEntry> = {};
    keys.forEach((k) => (entries[k] = c.entries[k]));
    localStorage.setItem(CACHE_KEY, JSON.stringify({ ...c, entries }));
  } catch {
    /* 容量超過などは無視（キャッシュなしで動く） */
  }
}

export const clearCalendarCache = () => {
  try {
    localStorage.removeItem(CACHE_KEY);
    localStorage.removeItem('infodesk_cal_linked');
  } catch {
    /* ignore */
  }
};

export const getCachedCalendars = (): CalendarInfo[] | null => readCache().calendars;
export const putCachedCalendars = (calendars: CalendarInfo[]) => {
  const c = readCache();
  c.calendars = calendars;
  writeCache(c);
};

/** 指定期間を覆うキャッシュがあれば、その範囲の予定を返す（古さ `at` も） */
export function getCachedEvents(calendarId: string, from: number, to: number): { events: CalendarEvent[]; at: number } | null {
  const c = readCache();
  let best: CacheEntry | null = null;
  for (const [k, e] of Object.entries(c.entries)) {
    if (!k.startsWith(`${calendarId}|`)) continue;
    if (e.from <= from && e.to >= to && (!best || e.at > best.at)) best = e;
  }
  if (!best) return null;
  return {
    at: best.at,
    events: best.events
      .map((e) => ({ ...e, start: new Date(e.start), end: new Date(e.end) }))
      .filter((e) => e.start.getTime() < to && e.end.getTime() > from),
  };
}

export function putCachedEvents(calendarId: string, from: number, to: number, events: CalendarEvent[]) {
  const c = readCache();
  c.entries[`${calendarId}|${from}|${to}`] = {
    from,
    to,
    at: Date.now(),
    events: events
      .filter((e) => e.calendarId === calendarId)
      .map((e) => ({ ...e, start: e.start.getTime(), end: e.end.getTime() })),
  };
  writeCache(c);
}
