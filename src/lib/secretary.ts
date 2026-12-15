/**
 * 「今日」の秘書。アプリ内のデータから短い要約テキストを作る。
 * 外部（Gemini）へ送るのは、科目名・クラス名・単元名・時刻・リンクの表示名など、個人情報を含まない項目に限る。
 * URL・生徒に関する記録・メモ欄は、既定では送らない。
 */
import { firebaseApp } from './firebase';
import { periodLabel, type BellSchedule, type SubjectConfig, type SubjectProgressRecord, type TimetableSlot, type UnitPlanItem } from '../types/workspace';
import type { StaffTask } from '../types/admin';

export interface SecretaryConfig {
  enabled: boolean;
  /** カレンダー予定のタイトルも送る（既定: 件数と時刻のみ） */
  sendEventTitles: boolean;
  /** 校務タスクのタイトルも送る（既定: 件数と期限のみ） */
  sendTaskTitles: boolean;
  /** 授業進捗のメモ欄も送る（既定: 送らない） */
  sendProgressNotes: boolean;
  model: string;
}
export const DEFAULT_SECRETARY_CONFIG: SecretaryConfig = {
  enabled: true,
  sendEventTitles: false,
  sendTaskTitles: false,
  sendProgressNotes: false,
  model: 'gemini-2.5-flash-lite',
};
/** 以前の版が自動で保存していたモデル名。現在は初期値（Lite）に戻す */
const AUTO_SAVED_MODELS = ['gemini-3.6-flash', 'gemini-flash-latest', 'gemini-2.5-flash'];
const CFG_KEY = 'infodesk_secretary_cfg';
const BRIEF_KEY = 'infodesk_secretary_brief_v2';

export function loadSecretaryConfig(): SecretaryConfig {
  try {
    const raw = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        enabled: raw.enabled !== false,
        sendEventTitles: Boolean(raw.sendEventTitles),
        sendTaskTitles: Boolean(raw.sendTaskTitles),
        sendProgressNotes: Boolean(raw.sendProgressNotes),
        model:
          typeof raw.model === 'string' && raw.model.trim() && !AUTO_SAVED_MODELS.includes(raw.model.trim())
            ? raw.model.trim().slice(0, 60)
            : DEFAULT_SECRETARY_CONFIG.model,
      };
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_SECRETARY_CONFIG;
}
export const saveSecretaryConfig = (c: SecretaryConfig) => {
  try {
    localStorage.setItem(CFG_KEY, JSON.stringify(c));
  } catch {
    /* ignore */
  }
};

export interface CachedBrief {
  date: string;
  text: string;
  at: number;
  /** 使ったモデルと所要時間（ミリ秒）。表示用 */
  model?: string;
  ms?: number;
}
export function loadBrief(date: string): CachedBrief | null {
  try {
    const raw = JSON.parse(localStorage.getItem(BRIEF_KEY) || 'null');
    if (raw && raw.date === date && typeof raw.text === 'string') return raw as CachedBrief;
  } catch {
    /* ignore */
  }
  return null;
}
export const saveBrief = (b: CachedBrief) => {
  try {
    localStorage.setItem(BRIEF_KEY, JSON.stringify(b));
  } catch {
    /* ignore */
  }
};
export const clearBrief = () => {
  try {
    localStorage.removeItem(BRIEF_KEY);
  } catch {
    /* ignore */
  }
};

export interface SecretaryInput {
  now: Date;
  slots: TimetableSlot[]; // 今日の分
  bell?: BellSchedule;
  subjects: SubjectConfig[];
  unitPlans: UnitPlanItem[];
  progressRecords: SubjectProgressRecord[];
  cards: { title: string; linkLabels: string[] }[]; // 今日表示中の定型カード
  events: { allDay: boolean; start: Date; end: Date; title: string }[];
  tasks: StaffTask[]; // 期限3日以内
  todayKey: string;
  inboxCount: number;
}

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const DONE = new Set(['単元完了', '完了']);

const norm = (t: string) => t.normalize('NFKC').replace(/[\s　()（）・,、_-]/g, '').toLowerCase();

/** 時間割の科目名（例: 「総合 中3B」「情報II 理系」）から、授業進捗の科目とクラスを探す */
function resolveSubject(slotName: string, i: SecretaryInput): { sub: SecretaryInput['subjects'][number]; cls: string | null } | null {
  const n = norm(slotName);
  // 1) 名前が同じ → 2) 科目名で始まる（長い名前を優先）→ 3) 科目名を含む
  const exact = i.subjects.find((s) => norm(s.name) === n);
  const cands = i.subjects.filter((s) => norm(s.name) && (n.startsWith(norm(s.name)) || n.includes(norm(s.name)))).sort((a, b) => norm(b.name).length - norm(a.name).length);
  const sub = exact ?? cands[0];
  if (!sub) return null;
  // クラス名が時間割の名前に含まれていれば、そのクラスだけを見る（長い名前を優先）
  const cls = sub.classes.filter((c) => norm(c) && n.includes(norm(c))).sort((a, b) => norm(b).length - norm(a).length)[0] ?? null;
  return { sub, cls };
}

/** 時間割のコマ名から教科とクラスを引く（授業進捗への遷移用） */
export function matchSubject<T extends { name: string; classes: string[] }>(slotName: string, subjects: T[]): { sub: T; cls: string | null } | null {
  return resolveSubject(slotName, { subjects } as unknown as SecretaryInput) as { sub: T; cls: string | null } | null;
}

/** 科目の「最近の記録」と「次の計画」を文章にする */
function lessonLines(slotName: string, i: SecretaryInput, cfg: SecretaryConfig): string[] {
  const hit = resolveSubject(slotName, i);
  if (!hit) return [];
  const { sub, cls: onlyCls } = hit;
  const out: string[] = [];
  const recs = i.progressRecords.filter((r) => r.subjectId === sub.id);
  for (const cls of (onlyCls ? [onlyCls] : sub.classes).slice(0, 6)) {
    const last = recs.filter((r) => r.className === cls).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!last) continue;
    let line = `  ${cls}: 前回 ${last.date.slice(5)} 第${last.lessonNo}回「${last.unit}」${last.status}`;
    if (cfg.sendProgressNotes && last.note) line += `（メモ: ${last.note.slice(0, 80)}）`;
    if (last.nextAim) line += ` 次回のねらい: ${last.nextAim.slice(0, 120)}`;
    out.push(line);
  }
  const plans = i.unitPlans.filter((p) => p.subjectId === sub.id).sort((a, b) => a.order - b.order);
  const lastAny = (onlyCls ? recs.filter((r) => r.className === onlyCls) : recs).slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  if (plans.length > 0) {
    let idx = 0;
    if (lastAny) {
      const at = plans.findIndex((p) => p.unit === lastAny.unit);
      idx = at < 0 ? 0 : DONE.has(lastAny.status) ? at + 1 : at;
    }
    const next = plans[Math.min(idx, plans.length - 1)];
    out.push(`  次の計画: 第${next.lessonNo}回「${next.unit}」${next.description ? ` 内容: ${next.description.slice(0, 120)}` : ''}`);
  }
  if (out.length === 0) out.push('  （授業進捗の記録は、まだありません）');
  return out;
}

export function buildContext(i: SecretaryInput, cfg: SecretaryConfig): string {
  const L: string[] = [];
  L.push(`日付: ${i.now.getMonth() + 1}月${i.now.getDate()}日（${'日月火水木金土'[i.now.getDay()]}）`);

  L.push('【今日の時間割】');
  if (i.slots.length === 0) L.push('  なし');
  for (const s of i.slots) {
    const t = i.bell?.periods.find((p) => p.period === s.period);
    // リンク名は「朝」の枠だけ送る（授業のリンク名＝Classroom等は、授業内容ではない）
    const links = s.period === 0 && s.links.length ? ` リンク: ${s.links.map((l) => l.label).join('・')}` : '';
    L.push(`${periodLabel(s.period)}${t ? ` ${t.start}-${t.end}` : ''} ${s.subject}${links}`);
    L.push(...lessonLines(s.subject, i, cfg));
  }

  L.push('【今日の定型作業（未完了）】');
  if (i.cards.length === 0) L.push('  なし');
  for (const c of i.cards) L.push(`  ${c.title}${c.linkLabels.length ? `（リンク: ${c.linkLabels.join('・')}）` : ''}`);

  L.push('【予定】');
  if (i.events.length === 0) L.push('  なし/未取得');
  for (const e of i.events.slice(0, 12)) {
    const when = e.allDay ? '終日' : `${hhmm(e.start)}-${hhmm(e.end)}`;
    L.push(`  ${when}${cfg.sendEventTitles ? ` ${e.title.slice(0, 40)}` : ''}`);
  }

  L.push('【校務（期限3日以内）】');
  if (i.tasks.length === 0) L.push('  なし');
  for (const t of i.tasks.slice(0, 10)) {
    const rel = t.dueDate < i.todayKey ? '期限切れ' : t.dueDate === i.todayKey ? '今日' : t.dueDate.slice(5);
    L.push(`  期限 ${rel}${cfg.sendTaskTitles ? ` ${t.title.slice(0, 40)}` : ''}`);
  }

  L.push(`【あとで受信箱】 ${i.inboxCount}件`);
  return L.join('\n');
}

const SYSTEM = [
  'あなたは教員付きの事務的な秘書です。以下のデータだけを根拠に、今朝のブリーフを日本語で作ります。',
  '形式: 箇条書きや番号・見出しは付けず、短い文を改行で区切る。全体で最大6行、1行は45字以内（長い場合は要点だけに削る）。敬体だが簡潔に。挨拶・前置き・感想は不要。',
  '内容の優先順（該当するものだけ書く。データにない項目は、「なし」とも書かず、触れない）:',
  '時間割に「朝」の枠がある場合だけ、そのリンク名から朝のやることを書く（「朝」の枠がなければ朝には触れない）。',
  '授業は、時限ごとに、データにある「前回」の進み具合・「次回のねらい」・「次の計画」をもとに、今日やることを1行で具体的に書く（例: 3限 総合中3B: ○○の続き。△△）。「前回は〜」の長い説明は避ける。授業の「リンク」（Classroom等）は書かない。進捗の記録がない授業は、時限と科目名だけを短く並べる。',
  '最後に、山場（予定の時刻・期限が近い校務）。ゴールの入力状況や提案には触れない。',
  '授業も予定もない日は、1〜2行で終える。',
  'データにない事実は書かない。生徒・保護者の個人情報を推測しない。',
].join('\n');

/** そのモデルが使えない（見つからない404／無料枠の上限429）エラーか。次のモデルを試す対象 */
export const isModelUnavailable = (e: unknown): boolean =>
  /404|429|NOT_FOUND|RESOURCE_EXHAUSTED|quota|is not found|no longer available|not supported for generateContent/i.test(
    e instanceof Error ? e.message : String(e)
  );

/** 設定のモデルを先頭に、使えるモデルが見つかるまで順に試す */
const FALLBACK_MODELS = ['gemini-flash-lite-latest', 'gemini-2.5-flash', 'gemini-3.6-flash'];

/** 思考を最小にして、短い要約を速く返させる（モデル系列ごとに指定方法が違う） */
const thinkingFor = (name: string): Record<string, unknown> | undefined =>
  /2\.5/.test(name) ? { thinkingBudget: 0 } : /(^|-)3(\.|-)|latest/.test(name) ? { thinkingLevel: 'minimal' } : undefined;

export async function generateBrief(
  input: SecretaryInput,
  cfg: SecretaryConfig
): Promise<{ text: string; model: string; ms: number }> {
  const { getAI, getGenerativeModel, GoogleAIBackend } = await import('firebase/ai');
  const ai = getAI(firebaseApp, { backend: new GoogleAIBackend() });
  const prompt = buildContext(input, cfg);
  const candidates = [cfg.model, ...FALLBACK_MODELS.filter((m) => m !== cfg.model)];
  const failures: string[] = [];

  const call = async (name: string, thinking: Record<string, unknown> | undefined) => {
    const model = getGenerativeModel(ai, {
      model: name,
      systemInstruction: SYSTEM,
      generationConfig: { maxOutputTokens: 2500, temperature: 0.3, ...(thinking ? { thinkingConfig: thinking } : {}) },
    });
    const res = await model.generateContent(prompt);
    const text = res.response.text().trim();
    if (!text) throw new Error('empty');
    // 出力枠の不足で途中終了した場合は、そのモデルの結果を採用しない
    if (res.response.candidates?.[0]?.finishReason === 'MAX_TOKENS') throw new Error('MAX_TOKENS');
    return text;
  };

  for (const name of candidates) {
    const t0 = Date.now();
    try {
      let text: string;
      try {
        text = await call(name, thinkingFor(name) as never);
      } catch (e) {
        // 思考の指定が通らないモデルは、指定なしでやり直す
        if (thinkingFor(name) && /thinking|INVALID_ARGUMENT|400/i.test(e instanceof Error ? e.message : '') && !isModelUnavailable(e)) {
          text = await call(name, undefined);
        } else throw e;
      }
      return { text, model: name, ms: Date.now() - t0 };
    } catch (e) {
      if (!isModelUnavailable(e)) throw e;
      const code = /429|RESOURCE_EXHAUSTED|quota/i.test(e instanceof Error ? e.message : '') ? '上限' : '未提供';
      failures.push(`${name}:${code}`);
    }
  }
  throw new Error(`NOT_FOUND 試したモデル: ${failures.join(', ')}`);
}

/** AIを使えない/準備中のときの、決まった形の要約 */
export function localBrief(i: SecretaryInput): string {
  const L: string[] = [];
  const morning = i.slots.find((s) => s.period === 0);
  if (morning) L.push(`朝: ${morning.subject}${morning.links.length ? `（${morning.links.map((l) => l.label).join('・')}）` : ''}`);
  const lessons = i.slots.filter((s) => s.period !== 0);
  L.push(lessons.length ? `授業: ${lessons.length}コマ（${lessons.map((s) => `${periodLabel(s.period)} ${s.subject}`).join('、')}）` : '授業: なし');
  const timed = i.events.filter((e) => !e.allDay);
  if (timed.length) L.push(`予定: ${timed.length}件（最初は${hhmm(timed[0].start)}）`);
  if (i.tasks.length) L.push(`校務: 期限3日以内が${i.tasks.length}件`);
  if (i.cards.length) L.push(`定型作業: ${i.cards.length}件が未完了`);
  return L.join('\n');
}
