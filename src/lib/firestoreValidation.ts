import {
  TODO_CATEGORIES,
  WEEKDAYS,
  normalizeToCanonicalStatus,
  type BellSchedule,
  type CanonicalProgressStatus,
  type PeriodTimeRange,
  type TimetableLink,
  type TodoCategory,
  type Weekday,
} from '../types/workspace';

export const LIMITS = {
  DISPLAY_NAME_MAX: 120,
  QUICK_LINK_LABEL_MAX: 80,
  URL_MAX: 500,
  SUBJECT_MAX: 100,
  TIMETABLE_LINKS_MAX: 4,
  SCHEDULE_NAME_MAX: 40,
  SCHEDULE_PERIODS_MAX: 12,
  TODO_TEXT_MAX: 300,
  MEMO_CONTENT_MAX: 20000,
  SUBJECT_NAME_MAX: 80,
  SUBJECT_CLASSES_MAX: 30,
  CLASS_NAME_MAX: 60,
  LESSON_NO_MAX: 40,
  UNIT_MAX: 150,
  NOTE_MAX: 2000,
  HOURS_MAX: 30,
  DESCRIPTION_MAX: 1000,
  ICON_MAX: 40,
} as const;

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_TIME_RE = /^[0-2][0-9]:[0-5][0-9]$/;
const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function sanitizeId(raw: string | undefined | null): string {
  if (typeof raw === 'string' && VALID_ID_RE.test(raw)) {
    return raw;
  }
  return crypto.randomUUID();
}

export function sanitizeUrl(raw: string): string {
  const trimmed = raw.trim();
  const normalized = !trimmed
    ? 'https://'
    : /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
  return normalized.slice(0, LIMITS.URL_MAX);
}

export function sanitizeBoundedString(raw: string, maxLen: number): string {
  return raw.trim().slice(0, maxLen);
}

export function sanitizeTimetableLinks(links: TimetableLink[]): TimetableLink[] {
  return links
    .slice(0, LIMITS.TIMETABLE_LINKS_MAX)
    .map((l) => ({
      id: sanitizeId(l.id),
      label: sanitizeBoundedString(l.label, LIMITS.QUICK_LINK_LABEL_MAX) || 'リンク',
      url: sanitizeUrl(l.url),
    }));
}

export function sanitizePeriods(periods: PeriodTimeRange[]): PeriodTimeRange[] {
  const cleaned = periods
    .slice(0, LIMITS.SCHEDULE_PERIODS_MAX)
    .map((p, idx) => ({
      period:
        Number.isInteger(p.period) && p.period >= 1 && p.period <= LIMITS.SCHEDULE_PERIODS_MAX
          ? p.period
          : Math.min(LIMITS.SCHEDULE_PERIODS_MAX, idx + 1),
      start: VALID_TIME_RE.test(p.start) ? p.start : '09:05',
      end: VALID_TIME_RE.test(p.end) ? p.end : '09:55',
    }));

  if (cleaned.length === 0) {
    return [{ period: 1, start: '09:05', end: '09:55' }];
  }
  return cleaned.sort((a, b) => a.period - b.period);
}

export function sanitizeBellSchedule(sched: BellSchedule): BellSchedule {
  return {
    id: sanitizeId(sched.id),
    name: sanitizeBoundedString(sched.name, LIMITS.SCHEDULE_NAME_MAX) || '時間割',
    periods: sanitizePeriods(sched.periods),
  };
}

export function sanitizeClassesList(classes: string[]): string[] {
  const unique = Array.from(
    new Set(
      classes
        .map((c) => sanitizeBoundedString(c, LIMITS.CLASS_NAME_MAX))
        .filter((c) => c.length > 0)
    )
  );
  return unique.slice(0, LIMITS.SUBJECT_CLASSES_MAX);
}

export function sanitizeWeekday(day: string): Weekday {
  return WEEKDAYS.includes(day as Weekday) ? (day as Weekday) : '月';
}

export function sanitizeTodoCategory(cat: string): TodoCategory {
  return TODO_CATEGORIES.includes(cat as TodoCategory) ? (cat as TodoCategory) : 'その他';
}

export function sanitizeProgressStatus(status: string): CanonicalProgressStatus {
  return normalizeToCanonicalStatus(status);
}

export function sanitizeIsoDate(date: string): string {
  if (VALID_DATE_RE.test(date)) return date;
  return new Date().toISOString().slice(0, 10);
}

export function sanitizeIconKey(icon: string | undefined): string {
  if (typeof icon !== 'string') return '';
  return icon.trim().slice(0, LIMITS.ICON_MAX);
}
