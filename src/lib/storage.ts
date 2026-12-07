import {
  normalizeBellSchedule,
  normalizeLessonLog,
  normalizeMemo,
  normalizeMemoNote,
  normalizePromptTemplate,
  normalizeQuickLink,
  normalizeSubjectConfig,
  normalizeSubjectProgressRecord,
  normalizeTimetableSlot,
  normalizeTodoItem,
  type GeneralSettings,
  type LessonLog,
  type MemoNote,
  type MemoScratchpad,
  type PromptTemplate,
  type SubjectConfig,
  type SubjectProgressRecord,
  type TodoItem,
} from '../types/workspace';
import {
  DEFAULT_BELL_SCHEDULES,
  SAMPLE_GENERAL_SETTINGS,
  SAMPLE_LESSON_LOGS,
  SAMPLE_MEMO,
  SAMPLE_PROGRESS_RECORDS,
  SAMPLE_PROMPTS,
  SAMPLE_SUBJECTS,
  SAMPLE_TODOS,
} from './sampleData';

const KEYS = {
  initialized: 'infodesk_initialized_v1',
  settings: 'infodesk_settings_v1',
  normalSchedule50Min: 'infodesk_normal_schedule_50min_v1',
  todos: 'infodesk_todos_v1',
  prompts: 'infodesk_prompts_v1',
  lessonLogs: 'infodesk_lesson_logs_v1',
  memo: 'infodesk_memo_v1',
  memos: 'infodesk_memos_v1',
  subjects: 'infodesk_subjects_v1',
  progressRecords: 'infodesk_progress_records_v1',
} as const;

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function ensureSeededStorage(): void {
  if (localStorage.getItem(KEYS.initialized)) return;
  localStorage.setItem(KEYS.settings, JSON.stringify(SAMPLE_GENERAL_SETTINGS));
  localStorage.setItem(KEYS.todos, JSON.stringify(SAMPLE_TODOS));
  localStorage.setItem(KEYS.prompts, JSON.stringify(SAMPLE_PROMPTS));
  localStorage.setItem(KEYS.lessonLogs, JSON.stringify(SAMPLE_LESSON_LOGS));
  localStorage.setItem(KEYS.memo, JSON.stringify(SAMPLE_MEMO));
  localStorage.setItem(KEYS.initialized, '1');
}

export function loadSettings(): GeneralSettings {
  ensureSeededStorage();
  const parsed = safeParse<Partial<GeneralSettings>>(
    localStorage.getItem(KEYS.settings),
    SAMPLE_GENERAL_SETTINGS
  );
  const needsNormalMigration = !localStorage.getItem(KEYS.normalSchedule50Min);

  let bellSchedules =
    Array.isArray(parsed.bellSchedules) && parsed.bellSchedules.length > 0
      ? parsed.bellSchedules.map(normalizeBellSchedule)
      : DEFAULT_BELL_SCHEDULES.map((s) => ({
          ...s,
          periods: s.periods.map((p) => ({ ...p })),
        }));

  if (needsNormalMigration) {
    const normalDefault = {
      ...DEFAULT_BELL_SCHEDULES[0],
      periods: DEFAULT_BELL_SCHEDULES[0].periods.map((p) => ({ ...p })),
    };
    const hasNormal = bellSchedules.some((s) => s.id === 'sched-normal');
    bellSchedules = hasNormal
      ? bellSchedules.map((s) => (s.id === 'sched-normal' ? normalDefault : s))
      : [normalDefault, ...bellSchedules];
  }

  const activeScheduleId = needsNormalMigration
    ? 'sched-normal'
    : typeof parsed.activeScheduleId === 'string' &&
        bellSchedules.some((s) => s.id === parsed.activeScheduleId)
      ? parsed.activeScheduleId
      : (bellSchedules.find((s) => s.id === 'sched-normal')?.id ?? bellSchedules[0].id);

  const settings: GeneralSettings = {
    quickLinks: Array.isArray(parsed.quickLinks)
      ? parsed.quickLinks.map(normalizeQuickLink)
      : SAMPLE_GENERAL_SETTINGS.quickLinks,
    timetable: Array.isArray(parsed.timetable)
      ? parsed.timetable.map(normalizeTimetableSlot)
      : SAMPLE_GENERAL_SETTINGS.timetable,
    bellSchedules,
    activeScheduleId,
  };
  if (needsNormalMigration) {
    saveSettings(settings);
    localStorage.setItem(KEYS.normalSchedule50Min, '1');
  }
  return settings;
}

export function saveSettings(settings: GeneralSettings): void {
  localStorage.setItem(KEYS.settings, JSON.stringify(settings));
}

export function loadTodos(): TodoItem[] {
  ensureSeededStorage();
  const parsed = safeParse<Partial<TodoItem>[]>(localStorage.getItem(KEYS.todos), SAMPLE_TODOS);
  return Array.isArray(parsed) ? parsed.map(normalizeTodoItem) : SAMPLE_TODOS;
}

export function saveTodos(todos: TodoItem[]): void {
  localStorage.setItem(KEYS.todos, JSON.stringify(todos));
}

export function loadPrompts(): PromptTemplate[] {
  ensureSeededStorage();
  const parsed = safeParse<Partial<PromptTemplate>[]>(
    localStorage.getItem(KEYS.prompts),
    SAMPLE_PROMPTS
  );
  return Array.isArray(parsed) ? parsed.map(normalizePromptTemplate) : SAMPLE_PROMPTS;
}

export function savePrompts(prompts: PromptTemplate[]): void {
  localStorage.setItem(KEYS.prompts, JSON.stringify(prompts));
}

export function loadLessonLogs(): LessonLog[] {
  ensureSeededStorage();
  const parsed = safeParse<Partial<LessonLog>[]>(
    localStorage.getItem(KEYS.lessonLogs),
    SAMPLE_LESSON_LOGS
  );
  return Array.isArray(parsed) ? parsed.map(normalizeLessonLog) : SAMPLE_LESSON_LOGS;
}

export function saveLessonLogs(logs: LessonLog[]): void {
  localStorage.setItem(KEYS.lessonLogs, JSON.stringify(logs));
}

export function loadMemo(): MemoScratchpad {
  ensureSeededStorage();
  const parsed = safeParse<Partial<MemoScratchpad>>(
    localStorage.getItem(KEYS.memo),
    SAMPLE_MEMO
  );
  return normalizeMemo(parsed);
}

export function saveMemo(memo: MemoScratchpad): void {
  localStorage.setItem(KEYS.memo, JSON.stringify(memo));
}

export function loadMemos(): MemoNote[] {
  ensureSeededStorage();
  const raw = localStorage.getItem(KEYS.memos);
  if (raw === null) {
    const legacy = loadMemo();
    const initial: MemoNote[] = legacy.content.trim()
      ? [
          {
            id: crypto.randomUUID(),
            content: legacy.content,
            createdAt: legacy.updatedAt,
            updatedAt: legacy.updatedAt,
          },
        ]
      : [];
    localStorage.setItem(KEYS.memos, JSON.stringify(initial));
    return initial;
  }
  const parsed = safeParse<Partial<MemoNote>[]>(raw, []);
  return Array.isArray(parsed) ? parsed.map(normalizeMemoNote) : [];
}

export function saveMemos(memos: MemoNote[]): void {
  localStorage.setItem(KEYS.memos, JSON.stringify(memos));
}

export function loadSubjects(): SubjectConfig[] {
  ensureSeededStorage();
  const raw = localStorage.getItem(KEYS.subjects);
  if (raw === null) {
    localStorage.setItem(KEYS.subjects, JSON.stringify(SAMPLE_SUBJECTS));
    return SAMPLE_SUBJECTS;
  }
  const parsed = safeParse<Partial<SubjectConfig>[]>(raw, SAMPLE_SUBJECTS);
  return Array.isArray(parsed) ? parsed.map(normalizeSubjectConfig) : SAMPLE_SUBJECTS;
}

export function saveSubjects(subjects: SubjectConfig[]): void {
  localStorage.setItem(KEYS.subjects, JSON.stringify(subjects));
}

export function loadProgressRecords(): SubjectProgressRecord[] {
  ensureSeededStorage();
  const raw = localStorage.getItem(KEYS.progressRecords);
  if (raw === null) {
    localStorage.setItem(
      KEYS.progressRecords,
      JSON.stringify(SAMPLE_PROGRESS_RECORDS)
    );
    return SAMPLE_PROGRESS_RECORDS;
  }
  const parsed = safeParse<Partial<SubjectProgressRecord>[]>(
    raw,
    SAMPLE_PROGRESS_RECORDS
  );
  return Array.isArray(parsed)
    ? parsed.map(normalizeSubjectProgressRecord)
    : SAMPLE_PROGRESS_RECORDS;
}

export function saveProgressRecords(records: SubjectProgressRecord[]): void {
  localStorage.setItem(KEYS.progressRecords, JSON.stringify(records));
}
