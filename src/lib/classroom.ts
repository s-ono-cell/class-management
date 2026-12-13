import firebaseConfig from '../../firebase-applet-config.json';
import { ALLOWED_EMAIL_DOMAIN, auth } from './firebase';

/** コース一覧の取得 + お知らせの作成・予約・削除（自分が教師のコースのみ） */
export const CLASSROOM_SCOPES = [
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.announcements',
].join(' ');
const API = 'https://classroom.googleapis.com/v1';

export interface CourseInfo {
  id: string;
  name: string;
  section: string;
}
export interface ScheduledAnnouncement {
  id: string;
  courseId: string;
  text: string;
  scheduledTime: string;
}

interface Token {
  token: string;
  expiresAt: number;
}
let cached: Token | null = null;
export const clearClassroomToken = () => {
  cached = null;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
function loadGis(): Promise<void> {
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const el = document.createElement('script');
    el.src = 'https://accounts.google.com/gsi/client';
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error('Google の認証ライブラリを読み込めませんでした'));
    document.head.appendChild(el);
  });
}

/** アクセストークン（メモリのみ。保存しない） */
export async function getClassroomToken(): Promise<string> {
  if (cached && cached.expiresAt - Date.now() > 120_000) return cached.token;
  await loadGis();
  const user = auth.currentUser;
  cached = await new Promise<Token>((resolve, reject) => {
    const client = (window as any).google.accounts.oauth2.initTokenClient({
      client_id: firebaseConfig.oAuthClientId,
      scope: CLASSROOM_SCOPES,
      hint: user?.email ?? undefined,
      hd: ALLOWED_EMAIL_DOMAIN,
      callback: (resp: any) => {
        if (resp?.access_token) {
          resolve({ token: resp.access_token, expiresAt: Date.now() + (Number(resp.expires_in) || 3600) * 1000 - 60_000 });
        } else {
          reject(new Error(resp?.error === 'access_denied' ? '許可されませんでした' : `認証に失敗しました（${resp?.error || 'no_token'}）`));
        }
      },
      error_callback: (err: any) => reject(new Error(`認証に失敗しました（${err?.type || 'gis_error'}）`)),
    });
    client.requestAccessToken();
  });
  return cached.token;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = await getClassroomToken();
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    clearClassroomToken();
    throw new Error('認証の有効期限が切れました。もう一度お試しください');
  }
  if (!res.ok) {
    let msg = '';
    try {
      const j = (await res.json()) as { error?: { message?: string; status?: string } };
      msg = j.error?.message || j.error?.status || '';
      if (/has not been used|is disabled|accessNotConfigured/i.test(msg)) {
        throw new Error('Google Classroom API が、このプロジェクトで有効になっていません（GCPで有効化してください）');
      }
    } catch (e) {
      if (e instanceof Error && !(e instanceof SyntaxError)) throw e;
    }
    throw new Error(`Classroom の操作に失敗しました (${res.status}${msg ? `: ${msg.slice(0, 200)}` : ''})`);
  }
  return (res.status === 204 ? ({} as T) : ((await res.json()) as T));
}

export async function listMyCourses(): Promise<CourseInfo[]> {
  const out: CourseInfo[] = [];
  let pageToken = '';
  for (let i = 0; i < 5; i++) {
    const r = await call<{ courses?: { id: string; name?: string; section?: string }[]; nextPageToken?: string }>(
      'GET',
      `/courses?teacherId=me&courseStates=ACTIVE&pageSize=100${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`
    );
    for (const c of r.courses ?? []) out.push({ id: c.id, name: c.name || c.id, section: c.section || '' });
    if (!r.nextPageToken) break;
    pageToken = r.nextPageToken;
  }
  return out;
}

/** 予約投稿（scheduledTime あり）か、すぐ投稿（なし）。添付なし */
export async function createAnnouncement(courseId: string, text: string, scheduledTime: Date | null): Promise<void> {
  await call('POST', `/courses/${encodeURIComponent(courseId)}/announcements`, {
    text,
    ...(scheduledTime ? { state: 'DRAFT', scheduledTime: scheduledTime.toISOString() } : { state: 'PUBLISHED' }),
  });
}

/** このアプリが作った、予約中（下書き + 予約時刻あり）のお知らせ */
export async function listScheduled(courseId: string): Promise<ScheduledAnnouncement[]> {
  const r = await call<{ announcements?: { id: string; text?: string; scheduledTime?: string; state?: string }[] }>(
    'GET',
    `/courses/${encodeURIComponent(courseId)}/announcements?announcementStates=DRAFT&pageSize=50`
  );
  return (r.announcements ?? [])
    .filter((a) => a.scheduledTime)
    .map((a) => ({ id: a.id, courseId, text: a.text ?? '', scheduledTime: a.scheduledTime as string }));
}

export async function deleteAnnouncement(courseId: string, id: string): Promise<void> {
  await call('DELETE', `/courses/${encodeURIComponent(courseId)}/announcements/${encodeURIComponent(id)}`);
}
