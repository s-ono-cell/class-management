export type Weekday = '月' | '火' | '水' | '木' | '金';

export const WEEKDAYS: Weekday[] = ['月', '火', '水', '木', '金'];

export type TodoCategory = '授業準備' | '採点・評価' | '校務' | 'その他';

export const TODO_CATEGORIES: TodoCategory[] = [
  '授業準備',
  '採点・評価',
  '校務',
  'その他',
];

export type WorkspaceTabId = 'memo' | 'annotator' | 'logs' | 'formatter';

export type CanonicalProgressStatus = '進行中' | '遅れ・繰越' | '単元完了';

export type ProgressStatus =
  | CanonicalProgressStatus
  | '完了'
  | '途中'
  | '次回繰越';

export const PROGRESS_STATUSES: CanonicalProgressStatus[] = [
  '進行中',
  '遅れ・繰越',
  '単元完了',
];

export function normalizeToCanonicalStatus(
  status: string | undefined | null
): CanonicalProgressStatus {
  if (status === '単元完了' || status === '完了') return '単元完了';
  if (status === '遅れ・繰越' || status === '次回繰越') return '遅れ・繰越';
  if (status === '進行中' || status === '途中') return '進行中';
  return '進行中';
}

export const PROGRESS_STATUS_META: Record<
  CanonicalProgressStatus,
  { label: string; shortLabel: string; description: string }
> = {
  進行中: {
    label: '進行中（順調・継続）',
    shortLabel: '進行中',
    description: '予定通り進み、次の授業で続きを実施します',
  },
  '遅れ・繰越': {
    label: '遅れ・繰越（残あり）',
    shortLabel: '遅れ・繰越',
    description: '予定より遅れがあり、次回へ持ち越します',
  },
  単元完了: {
    label: '単元完了（すべて終了）',
    shortLabel: '単元完了',
    description: 'この単元の予定内容をすべて完了しました',
  },
};

export interface SubjectConfig {
  /** 年度（4月始まり）。未設定は旧データ */
  fy?: number;
  id: string;
  name: string;
  classes: string[];
  icon?: string;
  color?: string;
  createdAt: number;
}

export interface SubjectProgressRecord {
  /** 年度（4月始まり）。未設定は旧データ */
  fy?: number;
  id: string;
  subjectId: string;
  date: string;
  className: string;
  lessonNo: string;
  unit: string;
  status: ProgressStatus;
  note: string;
  /** 次回のねらい・目標（「次回へ」） */
  nextAim?: string;
  createdAt: number;
}

export interface QuickLink {
  id: string;
  label: string;
  url: string;
  icon?: string;
}

export interface TimetableLink {
  id: string;
  label: string;
  url: string;
}

export interface TimetableSlot {
  /** 年度（4月始まり）。未設定は旧データ */
  fy?: number;
  id: string;
  day: Weekday;
  period: number;
  subject: string;
  links: TimetableLink[];
}

export interface TodoItem {
  id: string;
  text: string;
  category: TodoCategory;
  done: boolean;
  pinned: boolean;
  createdAt: number;
}

export interface PromptTemplate {
  id: string;
  title: string;
  category: string;
  body: string;
  createdAt: number;
}

export interface LessonLog {
  id: string;
  date: string;
  className: string;
  unit: string;
  note: string;
  createdAt: number;
}

export interface MemoScratchpad {
  content: string;
  updatedAt: number;
}

export interface MemoNote {
  id: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface PeriodTimeRange {
  period: number;
  start: string;
  end: string;
}

export interface BellSchedule {
  /** 年度（4月始まり）。未設定は旧データ */
  fy?: number;
  id: string;
  name: string;
  periods: PeriodTimeRange[];
}

export interface GeneralSettings {
  quickLinks: QuickLink[];
  timetable: TimetableSlot[];
  bellSchedules: BellSchedule[];
  activeScheduleId: string;
}

export function normalizeQuickLink(raw: Partial<QuickLink>): QuickLink {
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    label: typeof raw.label === 'string' ? raw.label : 'リンク',
    url: typeof raw.url === 'string' ? raw.url : 'https://',
    icon: typeof raw.icon === 'string' ? raw.icon : undefined,
  };
}

export function normalizeTimetableSlot(raw: Partial<TimetableSlot>): TimetableSlot {
  const validDay: Weekday = WEEKDAYS.includes(raw.day as Weekday)
    ? (raw.day as Weekday)
    : '月';
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    day: validDay,
    period: typeof raw.period === 'number' && Number.isFinite(raw.period) ? raw.period : 1,
    subject: typeof raw.subject === 'string' ? raw.subject : '情報Ⅰ',
    links: Array.isArray(raw.links) ? raw.links.map(normalizeQuickLink) : [],
  };
}

export function normalizeTodoItem(raw: Partial<TodoItem>): TodoItem {
  const validCat: TodoCategory = TODO_CATEGORIES.includes(raw.category as TodoCategory)
    ? (raw.category as TodoCategory)
    : 'その他';
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    text: typeof raw.text === 'string' ? raw.text : '',
    category: validCat,
    done: Boolean(raw.done),
    pinned: Boolean(raw.pinned),
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
  };
}

export function normalizePromptTemplate(raw: Partial<PromptTemplate>): PromptTemplate {
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    title: typeof raw.title === 'string' ? raw.title : '無題のプロンプト',
    category: typeof raw.category === 'string' && raw.category ? raw.category : '授業設計',
    body: typeof raw.body === 'string' ? raw.body : '',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
  };
}

export function normalizeLessonLog(raw: Partial<LessonLog>): LessonLog {
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    date: typeof raw.date === 'string' && raw.date ? raw.date : new Date().toISOString().slice(0, 10),
    className: typeof raw.className === 'string' ? raw.className : '',
    unit: typeof raw.unit === 'string' ? raw.unit : '',
    note: typeof raw.note === 'string' ? raw.note : '',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
  };
}

export function normalizeMemo(raw: Partial<MemoScratchpad> | null | undefined): MemoScratchpad {
  return {
    content: typeof raw?.content === 'string' ? raw.content : '',
    updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

export function normalizeMemoNote(raw: Partial<MemoNote>): MemoNote {
  const now = Date.now();
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    content: typeof raw.content === 'string' ? raw.content : '',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  };
}

export function normalizeSubjectConfig(raw: Partial<SubjectConfig>): SubjectConfig {
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    name: typeof raw.name === 'string' && raw.name ? raw.name : '無題の教科',
    classes: Array.isArray(raw.classes)
      ? raw.classes.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
      : [],
    icon: typeof raw.icon === 'string' ? raw.icon : undefined,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
  };
}

export function normalizeSubjectProgressRecord(
  raw: Partial<SubjectProgressRecord>
): SubjectProgressRecord {
  const validStatus: CanonicalProgressStatus = normalizeToCanonicalStatus(raw.status);
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    subjectId: typeof raw.subjectId === 'string' ? raw.subjectId : '',
    date:
      typeof raw.date === 'string' && raw.date
        ? raw.date
        : new Date().toISOString().slice(0, 10),
    className: typeof raw.className === 'string' ? raw.className : '',
    lessonNo: typeof raw.lessonNo === 'string' ? raw.lessonNo : '',
    unit: typeof raw.unit === 'string' ? raw.unit : '',
    status: validStatus,
    note: typeof raw.note === 'string' ? raw.note : '',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
  };
}

export function normalizeBellSchedule(raw: Partial<BellSchedule>): BellSchedule {
  const periods = Array.isArray(raw.periods)
    ? raw.periods
        .filter((p: unknown): p is Partial<PeriodTimeRange> => Boolean(p && typeof p === 'object'))
        .map((p, idx) => ({
          period:
            typeof p.period === 'number' && Number.isFinite(p.period)
              ? p.period
              : idx + 1,
          start: typeof p.start === 'string' && /^\d{2}:\d{2}$/.test(p.start) ? p.start : '09:05',
          end: typeof p.end === 'string' && /^\d{2}:\d{2}$/.test(p.end) ? p.end : '09:55',
        }))
        .sort((a, b) => a.period - b.period)
    : [];

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : '時間割',
    periods,
  };
}

export interface UnitPlanItem {
  /** 年度（4月始まり）。未設定は旧データ */
  fy?: number;
  id: string;
  subjectId: string;
  order: number;
  lessonNo: string;
  unit: string;
  hours?: string;
  description?: string;
  createdAt: number;
}

export function normalizeUnitPlanItem(raw: Partial<UnitPlanItem>): UnitPlanItem {
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    subjectId: typeof raw.subjectId === 'string' ? raw.subjectId : '',
    order: typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : 1,
    lessonNo: typeof raw.lessonNo === 'string' ? raw.lessonNo : '',
    unit: typeof raw.unit === 'string' ? raw.unit : '単元',
    hours: typeof raw.hours === 'string' ? raw.hours : '1',
    description: typeof raw.description === 'string' ? raw.description : '',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
  };
}


/** 0限は「朝」（1限の前の枠）として扱う */
export const periodLabel = (n: number): string => (n === 0 ? '朝' : `${n}限`);
