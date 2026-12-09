export type StaffTaskStatus = 'todo' | 'doing' | 'review' | 'done';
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

export function categoryColor(name: string): string {
  return STAFF_CATEGORIES.find((c) => c.name === name)?.color ?? '#64748B';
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
