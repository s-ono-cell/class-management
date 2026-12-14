export type StaffTaskStatus = 'todo' | 'doing' | 'review' | 'done';
/** ボールの所在: me=自分が持っている / other=相手の返事・対応待ち / ''=指定なし */
export type StaffTaskBall = '' | 'me' | 'other';
export type StaffTaskPriority = 'normal' | 'important' | 'urgent';

export interface StaffTask {
  id: string;
  title: string;
  category: string;
  status: StaffTaskStatus;
  priority: StaffTaskPriority;
  /** YYYY-MM-DD。期限なしは空文字 */
  dueDate: string;
  note: string;
  ball?: StaffTaskBall;
  order: number;
  completedAt?: number;
  createdAt: number;
}

export const STAFF_STATUSES: { id: StaffTaskStatus; label: string; color: string }[] = [
  { id: 'todo', label: '未着手 (To Do)', color: '#94A3B8' },
  { id: 'doing', label: '進行中 (Doing)', color: '#0EA5E9' },
  { id: 'review', label: '確認・決裁待ち', color: '#F59E0B' },
  { id: 'done', label: '完了 (Done)', color: '#22C55E' },
];

export const STAFF_PRIORITIES: { id: StaffTaskPriority; label: string }[] = [
  { id: 'normal', label: '通常' },
  { id: 'important', label: '重要' },
  { id: 'urgent', label: '急ぎ' },
];

export const STAFF_CATEGORIES: { name: string; color: string }[] = [
  { name: '担任・学級', color: '#EC4899' },
  { name: '校務分掌 (教務・探究)', color: '#3B82F6' },
  { name: '部活動 (情報研究部)', color: '#F59E0B' },
  { name: '私学行事・入試広報', color: '#8B5CF6' },
  { name: '運営委員会・会議', color: '#64748B' },
];

export interface StaffCategory {
  id: string;
  name: string;
  color: string;
}

export const DEFAULT_STAFF_CATEGORIES: StaffCategory[] = STAFF_CATEGORIES.map((c, i) => ({
  id: `cat-default-${i + 1}`,
  ...c,
}));

export const CATEGORY_PALETTE = ['#EC4899', '#3B82F6', '#F59E0B', '#8B5CF6', '#64748B', '#10B981', '#EF4444', '#06B6D4'];

export function categoryColor(name: string, categories: StaffCategory[] = DEFAULT_STAFF_CATEGORIES): string {
  return categories.find((c) => c.name === name)?.color ?? '#64748B';
}

export function formatDue(due: string, today = new Date()): { label: string; days: number | null } {
  if (!due) return { label: '期限なし', days: null };
  const [y, m, d] = due.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((target.getTime() - base.getTime()) / 86400000);
  const wd = '日月火水木金土'[target.getDay()];
  if (days === 0) return { label: '本日', days };
  if (days === 1) return { label: '明日', days };
  return { label: `${m}/${d}(${wd})`, days };
}

export type StaffNoteKind = 'meeting' | 'handover';
export interface StaffNote {
  id: string;
  kind: StaffNoteKind;
  title: string;
  body: string;
  /** 会議日など YYYY-MM-DD。なしは空文字 */
  date: string;
  createdAt: number;
  updatedAt: number;
}

export type RecurPeriod = 'early' | 'mid' | 'late';
export const RECUR_PERIODS: { id: RecurPeriod; label: string }[] = [
  { id: 'early', label: '上旬' },
  { id: 'mid', label: '中旬' },
  { id: 'late', label: '下旬' },
];
export interface StaffRecurring {
  id: string;
  title: string;
  category: string;
  month: number;
  period: RecurPeriod;
  note: string;
  /** 今年分を校務タスクへ追加済みの年（未追加は 0） */
  lastAddedYear: number;
}

/** 毎年の予定 → 指定年の期限日 (YYYY-MM-DD)。上旬=10日 / 中旬=20日 / 下旬=月末 */
export function recurDueDate(month: number, period: RecurPeriod, year: number): string {
  const day = period === 'early' ? 10 : period === 'mid' ? 20 : new Date(year, month, 0).getDate();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${year}-${p(month)}-${p(day)}`;
}

export type AdminView = 'board' | 'notes' | 'lastyear' | 'students';

export type StudentLogKind = 'student' | 'parent' | 'other';
export const STUDENT_LOG_KINDS: { id: StudentLogKind; label: string }[] = [
  { id: 'student', label: '生徒対応' },
  { id: 'parent', label: '保護者対応' },
  { id: 'other', label: 'その他' },
];
export const STUDENT_LOG_TAGS = ['面談', '欠席・遅刻', '学習', '生活', '進路', '保護者連絡'];

export interface StudentLog {
  id: string;
  date: string;
  grade: string;
  className: string;
  /** 実名は入れず、イニシャルや出席番号など */
  initials: string;
  kind: StudentLogKind;
  tags: string[];
  body: string;
  followUp: boolean;
  createdAt: number;
}
