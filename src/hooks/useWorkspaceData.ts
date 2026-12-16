import { archiveEntries, ymdOf } from '../lib/archive';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LEGACY_FY, currentFy, fyOf } from '../lib/fiscal';
import {
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from '../lib/firestore';
import { useAuth } from '../contexts/AuthContext';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  LIMITS,
  sanitizeBellSchedule,
  sanitizeBoundedString,
  sanitizeClassesList,
  sanitizeIconKey,
  sanitizeId,
  sanitizeIsoDate,
  sanitizePeriods,
  sanitizeProgressStatus,
  sanitizeTimetableLinks,
  sanitizeTodoCategory,
  sanitizeUrl,
  sanitizeWeekday,
} from '../lib/firestoreValidation';
import { HEX_COLOR_RE } from '../lib/subjectColors';
import {
  DEFAULT_BELL_SCHEDULES,
  SAMPLE_GENERAL_SETTINGS,
  SAMPLE_MEMO,
  SAMPLE_PROGRESS_RECORDS,
  SAMPLE_SUBJECTS,
  SAMPLE_TODOS,
} from '../lib/sampleData';
import type {
  BellSchedule,
  ProgressStatus,
  QuickLink,
  SubjectConfig,
  SubjectProgressRecord,
  TimetableSlot,
  TodoCategory,
  TodoItem,
  UnitPlanItem,
  Weekday,
} from '../types/workspace';
import {
  normalizeBellSchedule,
  normalizeMemoNote,
  normalizeQuickLink,
  normalizeSubjectConfig,
  normalizeSubjectProgressRecord,
  normalizeTimetableSlot,
  normalizeTodoItem,
  normalizeUnitPlanItem,
} from '../types/workspace';

interface OrderedQuickLink extends QuickLink {
  order: number;
}
interface OrderedBellSchedule extends BellSchedule {
  order: number;
}
interface OrderedTodoItem extends TodoItem {
  order: number;
}
interface OrderedSubjectConfig extends SubjectConfig {
  order: number;
}

function toMillis(val: unknown, fallback = Date.now()): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return fallback;
}

function hasLocalBackup(): boolean {
  try {
    return localStorage.getItem('infodesk_initialized_v1') === '1';
  } catch {
    return false;
  }
}

export function useWorkspaceData() {
  const { user, authReady } = useAuth();
  const uid = user?.uid ?? null;

  const [quickLinks, setQuickLinks] = useState<OrderedQuickLink[]>([]);
  const [allTimetable, setTimetable] = useState<TimetableSlot[]>([]);
  const [allBellSchedules, setBellSchedules] = useState<OrderedBellSchedule[]>(() =>
    DEFAULT_BELL_SCHEDULES.map((s, idx) => ({ ...s, order: idx }))
  );
  const [rawActiveScheduleId, setActiveScheduleId] = useState<string>('sched-normal');
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  // 時間割・科目・進捗・単元計画の最初の読み込みが済んだか
  const [loadedParts, setLoadedParts] = useState<Record<string, boolean>>({});
  const markLoaded = (k: string) => setLoadedParts((p) => (p[k] ? p : { ...p, [k]: true }));
  const [seeded, setSeeded] = useState<boolean>(true);
  const [dayNotes, setDayNotes] = useState<Record<string, string>>({});
  const [todos, setTodos] = useState<OrderedTodoItem[]>([]);
  const [allSubjects, setSubjects] = useState<OrderedSubjectConfig[]>([]);
  const [allProgressRecords, setProgressRecords] = useState<SubjectProgressRecord[]>([]);
  const [allUnitPlans, setUnitPlans] = useState<UnitPlanItem[]>([]);
  // ---- 年度 ----
  const nowFy = currentFy();
  const [storedFy, setStoredFy] = useState<number | null>(() => {
    try {
      const v = Number(localStorage.getItem('infodesk_view_fy'));
      return Number.isInteger(v) && v >= 2000 ? v : null;
    } catch {
      return null;
    }
  });
  const existingFys = useMemo(() => {
    const set = new Set<number>();
    allSubjects.forEach((x) => set.add(fyOf(x.fy)));
    allTimetable.forEach((x) => set.add(fyOf(x.fy)));
    allBellSchedules.forEach((x) => set.add(fyOf(x.fy)));
    return [...set].sort((a, b) => b - a);
  }, [allSubjects, allTimetable, allBellSchedules]);
  // 保存した年度が無ければ、今年度（データが無ければ、データのある最新の年度）
  const viewFy = storedFy ?? (existingFys.includes(nowFy) || existingFys.length === 0 ? nowFy : existingFys[0]);
  const setViewFy = useCallback((fy: number) => {
    setStoredFy(fy);
    try { localStorage.setItem('infodesk_view_fy', String(fy)); } catch { /* ignore */ }
  }, []);
  const fyList = useMemo(() => [...new Set([...existingFys, viewFy])].sort((a, b) => b - a), [existingFys, viewFy]);
  const nextFy = (existingFys[0] ?? nowFy) + 1;
  const timetable = useMemo(() => allTimetable.filter((x) => fyOf(x.fy) === viewFy), [allTimetable, viewFy]);
  const bellSchedules = useMemo(() => allBellSchedules.filter((x) => fyOf(x.fy) === viewFy), [allBellSchedules, viewFy]);
  const activeScheduleId = bellSchedules.some((b) => b.id === rawActiveScheduleId) ? rawActiveScheduleId : bellSchedules[0]?.id ?? rawActiveScheduleId;
  const subjects = useMemo(() => allSubjects.filter((x) => fyOf(x.fy) === viewFy), [allSubjects, viewFy]);
  const subjectIdsInView = useMemo(() => new Set(subjects.map((x) => x.id)), [subjects]);
  const progressRecords = useMemo(() => allProgressRecords.filter((r) => subjectIdsInView.has(r.subjectId) || (!allSubjects.some((x) => x.id === r.subjectId) && viewFy === LEGACY_FY)), [allProgressRecords, subjectIdsInView, allSubjects, viewFy]);
  const unitPlans = useMemo(() => allUnitPlans.filter((r) => subjectIdsInView.has(r.subjectId) || (!allSubjects.some((x) => x.id === r.subjectId) && viewFy === LEGACY_FY)), [allUnitPlans, subjectIdsInView, allSubjects, viewFy]);
  const unitPlansRef = useRef<UnitPlanItem[]>([]);
  unitPlansRef.current = unitPlans;
  const [isMigratingOrSeeding, setIsMigratingOrSeeding] = useState(false);
  const [hasLocalBackupData] = useState<boolean>(() => hasLocalBackup());

  const initAttemptedUidRef = useRef<string | null>(null);

  // 1. One-time baseline setup (preferences/active + 3 default bell schedules = 4 docs)
  useEffect(() => {
    if (!authReady || !uid) {
      initAttemptedUidRef.current = null;
      return;
    }
    if (initAttemptedUidRef.current === uid) return;
    initAttemptedUidRef.current = uid;

    const ensureBaseline = async () => {
      const prefPath = `users/${uid}/preferences/active`;
      try {
        const prefRef = doc(db, 'users', uid, 'preferences', 'active');
        const prefSnap = await getDoc(prefRef);
        if (!prefSnap.exists()) {
          const batch = writeBatch(db);
          batch.set(prefRef, {
            ownerId: uid,
            activeScheduleId: 'sched-normal',
            seeded: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          DEFAULT_BELL_SCHEDULES.forEach((sched, idx) => {
            const schedRef = doc(db, 'users', uid, 'bellSchedules', sched.id);
            batch.set(schedRef, {
              ownerId: uid,
              name: sched.name,
              periods: sanitizePeriods(sched.periods),
              order: idx,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, prefPath);
      }
    };

    void ensureBaseline();
  }, [authReady, uid]);

  // 2. Real-time scoped Firestore listeners (strictly gated on authReady && uid, bounded with limit)
  useEffect(() => {
    if (!authReady || !uid) {
      setQuickLinks([]);
      setTimetable([]);
      setLoadedParts({});
      setBellSchedules(DEFAULT_BELL_SCHEDULES.map((s, idx) => ({ ...s, order: idx })));
      setActiveScheduleId('sched-normal');
      setPreferencesLoaded(false);
      setSeeded(true);
      setTodos([]);
      setSubjects([]);
      setProgressRecords([]);
      setUnitPlans([]);
      return;
    }

    const unsubscribers: (() => void)[] = [];

    const prefPath = `users/${uid}/preferences`;
    unsubscribers.push(
      onSnapshot(
        query(collection(db, prefPath), where('ownerId', '==', uid), limit(5)),
        (snap) => {
          const activeDoc = snap.docs.find((d) => d.id === 'active') ?? snap.docs[0];
          if (activeDoc) {
            const data = activeDoc.data({ serverTimestamps: 'estimate' });
            setActiveScheduleId(
              typeof data.activeScheduleId === 'string' && data.activeScheduleId
                ? data.activeScheduleId
                : 'sched-normal'
            );
            setSeeded(Boolean(data.seeded));
            const dn: Record<string, string> = {};
            if (data.dayNotes && typeof data.dayNotes === 'object') {
              for (const d of ['月', '火', '水', '木', '金']) {
                const v = (data.dayNotes as Record<string, unknown>)[d];
                if (typeof v === 'string' && v) dn[d] = v.slice(0, 30);
              }
            }
            setDayNotes(dn);
            setPreferencesLoaded(true);
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, prefPath)
      )
    );

    const linksPath = `users/${uid}/quickLinks`;
    unsubscribers.push(
      onSnapshot(
        query(collection(db, linksPath), where('ownerId', '==', uid), limit(100)),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const data = d.data({ serverTimestamps: 'estimate' }) as DocumentData;
              return {
                id: d.id,
                label: typeof data.label === 'string' ? data.label : 'リンク',
                url: typeof data.url === 'string' ? data.url : 'https://',
                icon: typeof data.icon === 'string' ? data.icon : '',
                order: typeof data.order === 'number' ? data.order : 0,
              };
            })
            .sort((a, b) => a.order - b.order);
          setQuickLinks(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, linksPath)
      )
    );

    const slotsPath = `users/${uid}/timetableSlots`;
    unsubscribers.push(
      onSnapshot(
        query(collection(db, slotsPath), where('ownerId', '==', uid), limit(600)),
        (snap) => {
          const list = snap.docs.map((d) => {
            const data = d.data({ serverTimestamps: 'estimate' });
            return {
              ...normalizeTimetableSlot({
                id: d.id,
                day: data.day,
                period: data.period,
                subject: data.subject,
                links: Array.isArray(data.links) ? data.links : [],
              }),
              fy: fyOf(data.fy),
            };
          });
          setTimetable(list);
          markLoaded('timetable');
        },
        (err) => handleFirestoreError(err, OperationType.LIST, slotsPath)
      )
    );

    const schedPath = `users/${uid}/bellSchedules`;
    unsubscribers.push(
      onSnapshot(
        query(collection(db, schedPath), where('ownerId', '==', uid), limit(200)),
        (snap) => {
          if (snap.empty) return;
          const list: OrderedBellSchedule[] = snap.docs
            .map((d) => {
              const data = d.data({ serverTimestamps: 'estimate' });
              const norm = normalizeBellSchedule({
                id: d.id,
                name: data.name,
                periods: data.periods,
              });
              return {
                ...norm,
                fy: fyOf(data.fy),
                order: typeof data.order === 'number' ? data.order : 0,
              };
            })
            .sort((a, b) => a.order - b.order);
          setBellSchedules(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, schedPath)
      )
    );

    const todosPath = `users/${uid}/todos`;
    unsubscribers.push(
      onSnapshot(
        query(collection(db, todosPath), where('ownerId', '==', uid), limit(200)),
        (snap) => {
          const list: OrderedTodoItem[] = snap.docs
            .map((d) => {
              const data = d.data({ serverTimestamps: 'estimate' });
              return {
                id: d.id,
                text: typeof data.text === 'string' ? data.text : '',
                category: sanitizeTodoCategory(String(data.category ?? '')),
                done: Boolean(data.done),
                pinned: Boolean(data.pinned),
                createdAt: toMillis(data.createdAt),
                order: typeof data.order === 'number' ? data.order : 0,
              };
            })
            .sort((a, b) => a.order - b.order);
          setTodos(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, todosPath)
      )
    );

    const subjPath = `users/${uid}/subjects`;
    unsubscribers.push(
      onSnapshot(
        query(collection(db, subjPath), where('ownerId', '==', uid), limit(400)),
        (snap) => {
          const list: OrderedSubjectConfig[] = snap.docs
            .map((d) => {
              const data = d.data({ serverTimestamps: 'estimate' });
              return {
                id: d.id,
                name: typeof data.name === 'string' ? data.name : '無題の教科',
                classes: Array.isArray(data.classes)
                  ? data.classes.filter((c): c is string => typeof c === 'string')
                  : [],
                icon: typeof data.icon === 'string' ? data.icon : '',
                color:
                  typeof data.color === 'string' && HEX_COLOR_RE.test(data.color)
                    ? data.color
                    : undefined,
                createdAt: toMillis(data.createdAt),
                fy: fyOf(data.fy),
                order: typeof data.order === 'number' ? data.order : 0,
              };
            })
            .sort((a, b) => a.order - b.order);
          setSubjects(list);
          markLoaded('subjects');
        },
        (err) => handleFirestoreError(err, OperationType.LIST, subjPath)
      )
    );

    const progPath = `users/${uid}/progressRecords`;
    unsubscribers.push(
      onSnapshot(
        query(collection(db, progPath), where('ownerId', '==', uid), limit(4000)),
        (snap) => {
          const list: SubjectProgressRecord[] = snap.docs
            .map((d) => {
              const data = d.data({ serverTimestamps: 'estimate' });
              return {
                id: d.id,
                subjectId: typeof data.subjectId === 'string' ? data.subjectId : '',
                date: typeof data.date === 'string' ? data.date : '',
                className: typeof data.className === 'string' ? data.className : '',
                lessonNo: typeof data.lessonNo === 'string' ? data.lessonNo : '',
                unit: typeof data.unit === 'string' ? data.unit : '',
                status: sanitizeProgressStatus(String(data.status ?? '')),
                note: typeof data.note === 'string' ? data.note : '',
                nextAim: typeof data.nextAim === 'string' ? data.nextAim : '',
                fy: fyOf(data.fy),
                createdAt: toMillis(data.createdAt),
              };
            })
            .sort((a, b) => b.createdAt - a.createdAt);
          setProgressRecords(list);
          markLoaded('progress');
        },
        (err) => handleFirestoreError(err, OperationType.LIST, progPath)
      )
    );

    const planPath = `users/${uid}/unitPlans`;
    unsubscribers.push(
      onSnapshot(
        query(collection(db, planPath), where('ownerId', '==', uid), limit(3000)),
        (snap) => {
          const list: UnitPlanItem[] = snap.docs
            .map((d) => {
              const data = d.data({ serverTimestamps: 'estimate' });
              return {
                ...normalizeUnitPlanItem({
                  id: d.id,
                  subjectId: data.subjectId,
                  order: data.order,
                  lessonNo: data.lessonNo,
                  unit: data.unit,
                  hours: data.hours ?? '',
                  description: data.description ?? '',
                  createdAt: toMillis(data.createdAt),
                }),
                fy: fyOf(data.fy),
              };
            })
            .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
          setUnitPlans(list);
          markLoaded('plans');

          // 初回のみ: ブラウザ内（localStorage）に残っている旧データを Firestore へ移行
          const flagKey = `infodesk_unit_plans_migrated_${uid}`;
          try {
            if (snap.empty && !localStorage.getItem(flagKey)) {
              localStorage.setItem(flagKey, '1');
              const raw = localStorage.getItem('infodesk_unit_plans_v1');
              const parsed = raw ? JSON.parse(raw) : [];
              if (Array.isArray(parsed)) {
                parsed.forEach((x, idx) => {
                  const item = normalizeUnitPlanItem(x as Partial<UnitPlanItem>);
                  if (!item.subjectId || !item.unit.trim()) return;
                  const id = sanitizeId(item.id);
                  void setDoc(doc(db, 'users', uid, 'unitPlans', id), {
                    ownerId: uid,
                    subjectId: sanitizeId(item.subjectId),
                    order: idx + 1,
                    lessonNo: sanitizeBoundedString(item.lessonNo, LIMITS.LESSON_NO_MAX),
                    unit: sanitizeBoundedString(item.unit, LIMITS.UNIT_MAX),
                    hours: sanitizeBoundedString(item.hours ?? '', LIMITS.HOURS_MAX),
                    description: sanitizeBoundedString(item.description ?? '', LIMITS.DESCRIPTION_MAX),
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  }).catch((err) => console.warn('unit plan migration skipped', id, err));
                });
              }
            } else if (!snap.empty) {
              localStorage.setItem(flagKey, '1');
            }
          } catch {
            // ignore localStorage errors
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, planPath)
      )
    );

    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [authReady, uid]);

  // --- Explicit One-Time Import / Seed Actions ---
  const commitDataToFirestore = useCallback(
    async (payload: {
      quickLinks: QuickLink[];
      timetable: TimetableSlot[];
      bellSchedules: BellSchedule[];
      activeScheduleId: string;
      todos: TodoItem[];
      memos: { id: string; content: string }[];
      subjects: SubjectConfig[];
      progressRecords: SubjectProgressRecord[];
    }) => {
      if (!uid) return;
      setIsMigratingOrSeeding(true);
      try {
        const batch = writeBatch(db);
        const existingSchedIds = new Set(bellSchedules.map((s) => s.id));

        // 1. Bell schedules
        let targetActiveId = sanitizeId(payload.activeScheduleId);
        const validSchedIds = new Set<string>(existingSchedIds);
        payload.bellSchedules.forEach((rawSched, idx) => {
          const clean = sanitizeBellSchedule(rawSched);
          validSchedIds.add(clean.id);
          const ref = doc(db, 'users', uid, 'bellSchedules', clean.id);
          if (existingSchedIds.has(clean.id)) {
            batch.update(ref, {
              periods: clean.periods,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(ref, {
              ownerId: uid,
              name: clean.name,
              periods: clean.periods,
              order: bellSchedules.length + idx,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        });
        if (!validSchedIds.has(targetActiveId)) {
          targetActiveId = bellSchedules[0]?.id ?? 'sched-normal';
        }

        // 2. Quick links
        payload.quickLinks.forEach((link, idx) => {
          const id = sanitizeId(link.id);
          const label = sanitizeBoundedString(link.label, LIMITS.QUICK_LINK_LABEL_MAX);
          if (!label) return;
          batch.set(doc(db, 'users', uid, 'quickLinks', id), {
            ownerId: uid,
            label,
            url: sanitizeUrl(link.url),
            icon: sanitizeIconKey(link.icon),
            order: idx,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        // 3. Timetable slots
        payload.timetable.forEach((slot) => {
          const id = sanitizeId(slot.id);
          const subject = sanitizeBoundedString(slot.subject, LIMITS.SUBJECT_MAX);
          if (!subject) return;
          batch.set(doc(db, 'users', uid, 'timetableSlots', id), {
            ownerId: uid,
            day: sanitizeWeekday(slot.day),
            period: Math.max(0, Math.min(8, Math.round(slot.period) || 0)),
            subject,
            links: sanitizeTimetableLinks(slot.links),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        // 4. Todos
        payload.todos.forEach((todo, idx) => {
          const id = sanitizeId(todo.id);
          const text = sanitizeBoundedString(todo.text, LIMITS.TODO_TEXT_MAX);
          if (!text) return;
          batch.set(doc(db, 'users', uid, 'todos', id), {
            ownerId: uid,
            text,
            category: sanitizeTodoCategory(todo.category),
            done: Boolean(todo.done),
            pinned: Boolean(todo.pinned),
            order: idx,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        // 5. Memos
        payload.memos.forEach((memo, idx) => {
          const id = sanitizeId(memo.id);
          batch.set(doc(db, 'users', uid, 'memos', id), {
            ownerId: uid,
            content: memo.content.slice(0, LIMITS.MEMO_CONTENT_MAX),
            order: idx,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        // 6. Subjects
        const subjectIdMap = new Map<string, string>();
        payload.subjects.forEach((subj, idx) => {
          const id = sanitizeId(subj.id);
          const name = sanitizeBoundedString(subj.name, LIMITS.SUBJECT_NAME_MAX);
          if (!name) return;
          subjectIdMap.set(subj.id, id);
          batch.set(doc(db, 'users', uid, 'subjects', id), {
            ownerId: uid,
            name,
            classes: sanitizeClassesList(subj.classes),
            icon: sanitizeIconKey(subj.icon),
            order: idx,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        // 7. Progress records (only those referencing valid subjects in this batch or existing subjects)
        const existingSubjectIds = new Set(subjects.map((s) => s.id));
        payload.progressRecords.forEach((rec) => {
          const mappedSubjId = subjectIdMap.get(rec.subjectId) ?? rec.subjectId;
          if (!subjectIdMap.has(rec.subjectId) && !existingSubjectIds.has(mappedSubjId)) {
            return;
          }
          const id = sanitizeId(rec.id);
          const className = sanitizeBoundedString(rec.className || '全体', LIMITS.CLASS_NAME_MAX);
          const unit = sanitizeBoundedString(rec.unit || '授業記録', LIMITS.UNIT_MAX);
          batch.set(doc(db, 'users', uid, 'progressRecords', id), {
            ownerId: uid,
            subjectId: mappedSubjId,
            date: sanitizeIsoDate(rec.date),
            className,
            lessonNo: sanitizeBoundedString(rec.lessonNo, LIMITS.LESSON_NO_MAX),
            unit,
            status: sanitizeProgressStatus(rec.status),
            note: rec.note.trim().slice(0, LIMITS.NOTE_MAX),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        // 8. Mark seeded: true
        batch.update(doc(db, 'users', uid, 'preferences', 'active'), {
          activeScheduleId: targetActiveId,
          seeded: true,
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      } finally {
        setIsMigratingOrSeeding(false);
      }
    },
    [uid, bellSchedules, subjects]
  );

  const importLocalDataToFirestore = useCallback(async () => {
    try {
      const parseJson = <T,>(key: string, fallback: T): T => {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        try {
          return JSON.parse(raw) as T;
        } catch {
          return fallback;
        }
      };

      const settingsRaw = parseJson<{
        quickLinks?: unknown[];
        timetable?: unknown[];
        bellSchedules?: unknown[];
        activeScheduleId?: string;
      }>('infodesk_settings_v1', {});

      const quickLinksLocal = Array.isArray(settingsRaw.quickLinks)
        ? settingsRaw.quickLinks.map((x) => normalizeQuickLink(x as Partial<QuickLink>))
        : SAMPLE_GENERAL_SETTINGS.quickLinks;
      const timetableLocal = Array.isArray(settingsRaw.timetable)
        ? settingsRaw.timetable.map((x) => normalizeTimetableSlot(x as Partial<TimetableSlot>))
        : SAMPLE_GENERAL_SETTINGS.timetable;
      const bellSchedulesLocal = Array.isArray(settingsRaw.bellSchedules)
        ? settingsRaw.bellSchedules.map((x) => normalizeBellSchedule(x as Partial<BellSchedule>))
        : DEFAULT_BELL_SCHEDULES;
      const activeIdLocal =
        typeof settingsRaw.activeScheduleId === 'string'
          ? settingsRaw.activeScheduleId
          : 'sched-normal';

      const todosRaw = parseJson<unknown[]>('infodesk_todos_v1', SAMPLE_TODOS);
      const todosLocal = Array.isArray(todosRaw)
        ? todosRaw.map((x) => normalizeTodoItem(x as Partial<TodoItem>))
        : SAMPLE_TODOS;

      const memosRaw = parseJson<unknown[] | null>('infodesk_memos_v1', null);
      let memosLocal: { id: string; content: string }[];
      if (Array.isArray(memosRaw)) {
        memosLocal = memosRaw
          .map((x) => normalizeMemoNote(x as { id?: string; content?: string }))
          .map((m) => ({ id: m.id, content: m.content }));
      } else {
        const legacyMemo = parseJson<{ content?: string }>('infodesk_memo_v1', SAMPLE_MEMO);
        memosLocal = legacyMemo.content?.trim()
          ? [{ id: crypto.randomUUID(), content: legacyMemo.content }]
          : [];
      }

      const subjectsRaw = parseJson<unknown[]>('infodesk_subjects_v1', SAMPLE_SUBJECTS);
      const subjectsLocal = Array.isArray(subjectsRaw)
        ? subjectsRaw.map((x) => normalizeSubjectConfig(x as Partial<SubjectConfig>))
        : SAMPLE_SUBJECTS;

      const progRaw = parseJson<unknown[]>('infodesk_progress_records_v1', SAMPLE_PROGRESS_RECORDS);
      const progressLocal = Array.isArray(progRaw)
        ? progRaw.map((x) => normalizeSubjectProgressRecord(x as Partial<SubjectProgressRecord>))
        : SAMPLE_PROGRESS_RECORDS;

      await commitDataToFirestore({
        quickLinks: quickLinksLocal,
        timetable: timetableLocal,
        bellSchedules: bellSchedulesLocal,
        activeScheduleId: activeIdLocal,
        todos: todosLocal,
        memos: memosLocal,
        subjects: subjectsLocal,
        progressRecords: progressLocal,
      });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('{')) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${uid ?? 'unknown'}`);
    }
  }, [commitDataToFirestore, uid]);

  const seedSampleDataToFirestore = useCallback(async () => {
    await commitDataToFirestore({
      quickLinks: SAMPLE_GENERAL_SETTINGS.quickLinks,
      timetable: SAMPLE_GENERAL_SETTINGS.timetable,
      bellSchedules: DEFAULT_BELL_SCHEDULES,
      activeScheduleId: 'sched-normal',
      todos: SAMPLE_TODOS,
      memos: [{ id: 'memo-sample-1', content: SAMPLE_MEMO.content }],
      subjects: SAMPLE_SUBJECTS,
      progressRecords: SAMPLE_PROGRESS_RECORDS,
    });
  }, [commitDataToFirestore]);

  const dismissInitialDataPrompt = useCallback(async () => {
    if (!uid) return;
    const path = `users/${uid}/preferences/active`;
    try {
      await updateDoc(doc(db, 'users', uid, 'preferences', 'active'), {
        seeded: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }, [uid]);

  // --- CRUD Operations ---
  const addQuickLink = useCallback(
    (label: string, url: string, icon?: string) => {
      if (!uid) return;
      const cleanLabel = sanitizeBoundedString(label, LIMITS.QUICK_LINK_LABEL_MAX);
      if (!cleanLabel) return;
      const id = crypto.randomUUID();
      const maxOrder = quickLinks.reduce((m, l) => Math.max(m, l.order), -1);
      const path = `users/${uid}/quickLinks/${id}`;
      void setDoc(doc(db, 'users', uid, 'quickLinks', id), {
        ownerId: uid,
        label: cleanLabel,
        url: sanitizeUrl(url),
        icon: sanitizeIconKey(icon),
        fy: viewFy,
        order: maxOrder + 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, path));
    },
    [uid, quickLinks]
  );

  const moveQuickLink = useCallback(
    (id: string, dir: -1 | 1) => {
      if (!uid) return;
      const ids = quickLinks.map((l) => l.id);
      const i = ids.indexOf(id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      const byId = new Map(quickLinks.map((l) => [l.id, l]));
      const batch = writeBatch(db);
      ids.forEach((lid, idx) => {
        if (byId.get(lid)?.order === idx) return;
        batch.update(doc(db, 'users', uid, 'quickLinks', lid), { order: idx, updatedAt: serverTimestamp() });
      });
      void batch
        .commit()
        .catch((err) => handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/quickLinks`));
    },
    [uid, quickLinks]
  );

  const updateQuickLinkIcon = useCallback(
    (id: string, icon: string) => {
      if (!uid) return;
      const path = `users/${uid}/quickLinks/${id}`;
      void updateDoc(doc(db, 'users', uid, 'quickLinks', id), {
        icon: sanitizeIconKey(icon),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid]
  );

  const updateQuickLink = useCallback(
    (id: string, label: string, url: string) => {
      if (!uid) return;
      const cleanLabel = sanitizeBoundedString(label, LIMITS.QUICK_LINK_LABEL_MAX);
      if (!cleanLabel) return;
      const path = `users/${uid}/quickLinks/${id}`;
      void updateDoc(doc(db, 'users', uid, 'quickLinks', id), {
        label: cleanLabel,
        url: sanitizeUrl(url),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid]
  );

  const removeQuickLink = useCallback(
    (id: string) => {
      if (!uid) return;
      const path = `users/${uid}/quickLinks/${id}`;
      void deleteDoc(doc(db, 'users', uid, 'quickLinks', id)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, path)
      );
    },
    [uid]
  );

  const addTimetableSlot = useCallback(
    (day: Weekday, period: number, subject: string) => {
      if (!uid) return;
      const cleanSubject = sanitizeBoundedString(subject, LIMITS.SUBJECT_MAX);
      if (!cleanSubject) return;
      const id = crypto.randomUUID();
      const path = `users/${uid}/timetableSlots/${id}`;
      void setDoc(doc(db, 'users', uid, 'timetableSlots', id), {
        ownerId: uid,
        day: sanitizeWeekday(day),
        period: Math.max(0, Math.min(8, Math.round(period) || 0)),
        subject: cleanSubject,
        links: [],
        fy: viewFy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, path));
    },
    [uid]
  );

  const removeTimetableSlot = useCallback(
    (slotId: string) => {
      if (!uid) return;
      const path = `users/${uid}/timetableSlots/${slotId}`;
      void deleteDoc(doc(db, 'users', uid, 'timetableSlots', slotId)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, path)
      );
    },
    [uid]
  );

  const addTimetableLink = useCallback(
    (slotId: string, label: string, url: string) => {
      if (!uid) return;
      const cleanLabel = sanitizeBoundedString(label, LIMITS.QUICK_LINK_LABEL_MAX);
      if (!cleanLabel) return;
      const target = timetable.find((s) => s.id === slotId);
      if (!target || target.links.length >= LIMITS.TIMETABLE_LINKS_MAX) return;
      const nextLinks = sanitizeTimetableLinks([
        ...target.links,
        { id: crypto.randomUUID(), label: cleanLabel, url: sanitizeUrl(url) },
      ]);
      const path = `users/${uid}/timetableSlots/${slotId}`;
      void updateDoc(doc(db, 'users', uid, 'timetableSlots', slotId), {
        links: nextLinks,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid, timetable]
  );

  const updateTimetableLink = useCallback(
    (slotId: string, linkId: string, label: string, url: string) => {
      if (!uid) return;
      const cleanLabel = sanitizeBoundedString(label, LIMITS.QUICK_LINK_LABEL_MAX);
      if (!cleanLabel) return;
      const target = timetable.find((s) => s.id === slotId);
      if (!target) return;
      const nextLinks = sanitizeTimetableLinks(
        target.links.map((l) =>
          l.id === linkId ? { ...l, label: cleanLabel, url: sanitizeUrl(url) } : l
        )
      );
      const path = `users/${uid}/timetableSlots/${slotId}`;
      void updateDoc(doc(db, 'users', uid, 'timetableSlots', slotId), {
        links: nextLinks,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid, timetable]
  );

  const removeTimetableLink = useCallback(
    (slotId: string, linkId: string) => {
      if (!uid) return;
      const target = timetable.find((s) => s.id === slotId);
      if (!target) return;
      const nextLinks = sanitizeTimetableLinks(target.links.filter((l) => l.id !== linkId));
      const path = `users/${uid}/timetableSlots/${slotId}`;
      void updateDoc(doc(db, 'users', uid, 'timetableSlots', slotId), {
        links: nextLinks,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid, timetable]
  );

  const setDayNote = useCallback(
    (day: string, text: string) => {
      if (!uid || !['月', '火', '水', '木', '金'].includes(day)) return;
      const next: Record<string, string> = { ...dayNotes };
      const clean = text.replace(/\s+/g, ' ').trim().slice(0, 30);
      if (clean) next[day] = clean;
      else delete next[day];
      setDayNotes(next);
      const path = `users/${uid}/preferences/active`;
      void updateDoc(doc(db, 'users', uid, 'preferences', 'active'), {
        dayNotes: next,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid, dayNotes]
  );

  const selectBellSchedule = useCallback(
    (scheduleId: string) => {
      if (!uid || activeScheduleId === scheduleId) return;
      const cleanId = sanitizeId(scheduleId);
      setActiveScheduleId(cleanId);
      const path = `users/${uid}/preferences/active`;
      void updateDoc(doc(db, 'users', uid, 'preferences', 'active'), {
        activeScheduleId: cleanId,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid, activeScheduleId]
  );

  const addBellSchedule = useCallback(
    (name: string) => {
      if (!uid) return null;
      const cleanName = sanitizeBoundedString(name, LIMITS.SCHEDULE_NAME_MAX);
      if (!cleanName) return null;
      const newId = crypto.randomUUID();
      const template =
        bellSchedules.find((s) => s.id === activeScheduleId) ?? bellSchedules[0];
      const maxOrder = bellSchedules.reduce((m, s) => Math.max(m, s.order), -1);
      const periods = sanitizePeriods(
        template ? template.periods : DEFAULT_BELL_SCHEDULES[0].periods
      );

      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid, 'bellSchedules', newId), {
        ownerId: uid,
        name: cleanName,
        periods,
        fy: viewFy,
        order: maxOrder + 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', uid, 'preferences', 'active'), {
        activeScheduleId: newId,
        updatedAt: serverTimestamp(),
      });
      void batch.commit().catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/bellSchedules/${newId}`)
      );
      return newId;
    },
    [uid, bellSchedules, activeScheduleId]
  );

  const removeBellSchedule = useCallback(
    (scheduleId: string) => {
      if (!uid || bellSchedules.length <= 1) return;
      const remaining = bellSchedules.filter((s) => s.id !== scheduleId);
      if (remaining.length === 0) return;

      const batch = writeBatch(db);
      batch.delete(doc(db, 'users', uid, 'bellSchedules', scheduleId));
      if (activeScheduleId === scheduleId) {
        batch.update(doc(db, 'users', uid, 'preferences', 'active'), {
          activeScheduleId: remaining[0].id,
          updatedAt: serverTimestamp(),
        });
      }
      void batch.commit().catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/bellSchedules/${scheduleId}`)
      );
    },
    [uid, bellSchedules, activeScheduleId]
  );

  const updateBellSchedulePeriodTime = useCallback(
    (scheduleId: string, period: number, field: 'start' | 'end', value: string) => {
      if (!uid || !/^[0-2][0-9]:[0-5][0-9]$/.test(value)) return;
      const target = bellSchedules.find((s) => s.id === scheduleId);
      if (!target) return;
      const nextPeriods = sanitizePeriods(
        target.periods.map((p) => (p.period === period ? { ...p, [field]: value } : p))
      );
      const path = `users/${uid}/bellSchedules/${scheduleId}`;
      void updateDoc(doc(db, 'users', uid, 'bellSchedules', scheduleId), {
        periods: nextPeriods,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid, bellSchedules]
  );

  const addBellSchedulePeriod = useCallback(
    (scheduleId: string, asMorning?: boolean) => {
      if (!uid) return;
      const target = bellSchedules.find((s) => s.id === scheduleId);
      if (!target || target.periods.length >= LIMITS.SCHEDULE_PERIODS_MAX) return;
      if (asMorning && target.periods.some((p) => p.period === 0)) return;
      const nextPeriod = asMorning
        ? 0
        : target.periods.length > 0
          ? Math.max(...target.periods.map((p) => p.period)) + 1
          : 1;
      if (nextPeriod > LIMITS.SCHEDULE_PERIODS_MAX) return;
      const nextPeriods = sanitizePeriods([
        ...target.periods,
        asMorning ? { period: 0, start: '08:30', end: '08:45' } : { period: nextPeriod, start: '15:40', end: '16:30' },
      ]);
      const path = `users/${uid}/bellSchedules/${scheduleId}`;
      void updateDoc(doc(db, 'users', uid, 'bellSchedules', scheduleId), {
        periods: nextPeriods,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid, bellSchedules]
  );

  const removeBellSchedulePeriod = useCallback(
    (scheduleId: string, period: number) => {
      if (!uid) return;
      const target = bellSchedules.find((s) => s.id === scheduleId);
      if (!target || target.periods.length <= 1) return;
      const nextPeriods = sanitizePeriods(target.periods.filter((p) => p.period !== period));
      const path = `users/${uid}/bellSchedules/${scheduleId}`;
      void updateDoc(doc(db, 'users', uid, 'bellSchedules', scheduleId), {
        periods: nextPeriods,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid, bellSchedules]
  );

  const addTodo = useCallback(
    (text: string, category: TodoCategory = 'その他') => {
      if (!uid) return;
      const cleanText = sanitizeBoundedString(text, LIMITS.TODO_TEXT_MAX);
      if (!cleanText) return;
      const id = crypto.randomUUID();
      const minOrder = todos.reduce((m, t) => Math.min(m, t.order), 0);
      const path = `users/${uid}/todos/${id}`;
      void setDoc(doc(db, 'users', uid, 'todos', id), {
        ownerId: uid,
        text: cleanText,
        category: sanitizeTodoCategory(category),
        done: false,
        pinned: false,
        order: minOrder - 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, path));
    },
    [uid, todos]
  );

  const toggleTodoDone = useCallback(
    (id: string) => {
      if (!uid) return;
      const target = todos.find((t) => t.id === id);
      if (!target) return;
      const path = `users/${uid}/todos/${id}`;
      void updateDoc(doc(db, 'users', uid, 'todos', id), {
        done: !target.done,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid, todos]
  );

  const updateTodoText = useCallback(
    (id: string, text: string) => {
      if (!uid) return;
      const clean = sanitizeBoundedString(text, LIMITS.TODO_TEXT_MAX);
      const target = todos.find((t) => t.id === id);
      if (!target || !clean || clean === target.text) return;
      const path = `users/${uid}/todos/${id}`;
      void updateDoc(doc(db, 'users', uid, 'todos', id), {
        text: clean,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid, todos]
  );

  const toggleTodoPin = useCallback(
    (id: string) => {
      if (!uid) return;
      const target = todos.find((t) => t.id === id);
      if (!target) return;
      const nextPinned = !target.pinned;
      const path = `users/${uid}/todos/${id}`;
      if (nextPinned) {
        const minOrder = todos.reduce((m, t) => Math.min(m, t.order), 0);
        void updateDoc(doc(db, 'users', uid, 'todos', id), {
          pinned: true,
          order: minOrder - 1,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
      } else {
        void updateDoc(doc(db, 'users', uid, 'todos', id), {
          pinned: false,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
      }
    },
    [uid, todos]
  );

  const moveTodo = useCallback(
    (id: string, direction: 'up' | 'down', visibleIds?: string[]) => {
      if (!uid) return;
      const ids = visibleIds ?? todos.map((t) => t.id);
      const visIdx = ids.indexOf(id);
      if (visIdx === -1) return;
      const targetVisIdx = direction === 'up' ? visIdx - 1 : visIdx + 1;
      if (targetVisIdx < 0 || targetVisIdx >= ids.length) return;

      const targetId = ids[targetVisIdx];
      const fromItem = todos.find((t) => t.id === id);
      const toItem = todos.find((t) => t.id === targetId);
      if (!fromItem || !toItem) return;

      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid, 'todos', fromItem.id), {
        order: toItem.order,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', uid, 'todos', toItem.id), {
        order: fromItem.order,
        updatedAt: serverTimestamp(),
      });
      void batch.commit().catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/todos`)
      );
    },
    [uid, todos]
  );

  const removeTodo = useCallback(
    (id: string) => {
      if (!uid) return;
      const t = todos.find((x) => x.id === id);
      if (t) archiveEntries(uid, [{ kind: 'todo', text: t.text, meta: t.category, done: t.done, itemAt: ymdOf(t.createdAt) }]);
      const path = `users/${uid}/todos/${id}`;
      void deleteDoc(doc(db, 'users', uid, 'todos', id)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, path)
      );
    },
    [uid, todos]
  );

  const clearCompletedTodos = useCallback(() => {
    if (!uid) return;
    const completed = todos.filter((t) => t.done);
    if (completed.length === 0) return;
    archiveEntries(uid, completed.map((t) => ({ kind: 'todo' as const, text: t.text, meta: t.category, done: true, itemAt: ymdOf(t.createdAt) })));
    const batch = writeBatch(db);
    completed.forEach((t) => {
      batch.delete(doc(db, 'users', uid, 'todos', t.id));
    });
    void batch.commit().catch((err) =>
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/todos`)
    );
  }, [uid, todos]);

  const addSubject = useCallback(
    (name: string, classesText: string, icon?: string) => {
      if (!uid) return null;
      const cleanName = sanitizeBoundedString(name, LIMITS.SUBJECT_NAME_MAX);
      if (!cleanName) return null;
      const classes = sanitizeClassesList(
        classesText
          .split(/[,、\s]+/)
          .map((c) => c.trim())
          .filter((c) => c.length > 0)
      );
      const id = crypto.randomUUID();
      const maxOrder = subjects.reduce((m, s) => Math.max(m, s.order), -1);
      const path = `users/${uid}/subjects/${id}`;
      void setDoc(doc(db, 'users', uid, 'subjects', id), {
        ownerId: uid,
        name: cleanName,
        classes,
        icon: sanitizeIconKey(icon),
        order: maxOrder + 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, path));
      return id;
    },
    [uid, subjects]
  );

  const updateSubjectIcon = useCallback(
    (subjectId: string, icon: string) => {
      if (!uid) return;
      const path = `users/${uid}/subjects/${subjectId}`;
      void updateDoc(doc(db, 'users', uid, 'subjects', subjectId), {
        icon: sanitizeIconKey(icon),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid]
  );

  const updateSubjectColor = useCallback(
    (subjectId: string, color: string) => {
      if (!uid) return;
      const path = `users/${uid}/subjects/${subjectId}`;
      const ref = doc(db, 'users', uid, 'subjects', subjectId);
      const request = HEX_COLOR_RE.test(color)
        ? updateDoc(ref, { color, updatedAt: serverTimestamp() })
        : updateDoc(ref, { color: deleteField(), updatedAt: serverTimestamp() });
      void request.catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid]
  );

  const moveSubject = useCallback(
    (subjectId: string, dir: -1 | 1) => {
      if (!uid) return;
      const i = subjects.findIndex((s) => s.id === subjectId);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= subjects.length) return;
      const next = [...subjects];
      [next[i], next[j]] = [next[j], next[i]];
      const batch = writeBatch(db);
      next.forEach((s, idx) => {
        if (s.order !== idx) {
          batch.update(doc(db, 'users', uid, 'subjects', s.id), { order: idx, updatedAt: serverTimestamp() });
        }
      });
      void batch.commit().catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/subjects`)
      );
    },
    [uid, subjects]
  );

  const updateSubjectName = useCallback(
    (subjectId: string, name: string) => {
      if (!uid) return;
      const target = subjects.find((s) => s.id === subjectId);
      const cleanName = sanitizeBoundedString(name, LIMITS.SUBJECT_NAME_MAX);
      if (!target || !cleanName || cleanName === target.name) return;
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid, 'subjects', subjectId), {
        name: cleanName,
        updatedAt: serverTimestamp(),
      });
      // 時間割のコマは「教科名＋クラス名」の文字列で教科と結びつくため、一緒に付け替える
      timetable.forEach((slot) => {
        if (slot.subject.startsWith(target.name)) {
          const next = `${cleanName}${slot.subject.slice(target.name.length)}`.slice(0, 100);
          batch.update(doc(db, 'users', uid, 'timetableSlots', slot.id), {
            subject: next,
            updatedAt: serverTimestamp(),
          });
        }
      });
      void batch.commit().catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/subjects/${subjectId}`)
      );
    },
    [uid, subjects, timetable]
  );

  const addClassToSubject = useCallback(
    (subjectId: string, className: string) => {
      if (!uid) return;
      const cleanClass = sanitizeBoundedString(className, LIMITS.CLASS_NAME_MAX);
      if (!cleanClass) return;
      const target = subjects.find((s) => s.id === subjectId);
      if (!target || target.classes.includes(cleanClass)) return;
      const nextClasses = sanitizeClassesList([...target.classes, cleanClass]);
      const path = `users/${uid}/subjects/${subjectId}`;
      void updateDoc(doc(db, 'users', uid, 'subjects', subjectId), {
        classes: nextClasses,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid, subjects]
  );

  const removeClassFromSubject = useCallback(
    (subjectId: string, className: string) => {
      if (!uid) return;
      const target = subjects.find((s) => s.id === subjectId);
      if (!target) return;
      const nextClasses = sanitizeClassesList(target.classes.filter((c) => c !== className));
      const path = `users/${uid}/subjects/${subjectId}`;
      void updateDoc(doc(db, 'users', uid, 'subjects', subjectId), {
        classes: nextClasses,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid, subjects]
  );

  const removeSubject = useCallback(
    (subjectId: string) => {
      if (!uid) return;
      const batch = writeBatch(db);
      batch.delete(doc(db, 'users', uid, 'subjects', subjectId));
      progressRecords
        .filter((r) => r.subjectId === subjectId)
        .forEach((r) => {
          batch.delete(doc(db, 'users', uid, 'progressRecords', r.id));
        });
      void batch.commit().catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/subjects/${subjectId}`)
      );
    },
    [uid, progressRecords]
  );

  const addProgressRecord = useCallback(
    (
      subjectId: string,
      date: string,
      className: string,
      lessonNo: string,
      unit: string,
      status: ProgressStatus,
      note: string,
      nextAim = ''
    ) => {
      if (!uid) return;
      const cleanAim = nextAim.trim().slice(0, 500);
      const cleanClass = sanitizeBoundedString(className, LIMITS.CLASS_NAME_MAX);
      const cleanUnit = sanitizeBoundedString(unit, LIMITS.UNIT_MAX);
      const cleanNo = sanitizeBoundedString(lessonNo, LIMITS.LESSON_NO_MAX);
      const cleanNote = note.trim().slice(0, LIMITS.NOTE_MAX);
      if (!subjectId || (!cleanUnit && !cleanNo && !cleanNote)) return;

      const id = crypto.randomUUID();
      const path = `users/${uid}/progressRecords/${id}`;
      void setDoc(doc(db, 'users', uid, 'progressRecords', id), {
        ownerId: uid,
        subjectId: sanitizeId(subjectId),
        date: sanitizeIsoDate(date),
        className: cleanClass || '全体',
        lessonNo: cleanNo,
        unit: cleanUnit || '授業記録',
        status: sanitizeProgressStatus(status),
        note: cleanNote,
        ...(cleanAim ? { nextAim: cleanAim } : {}),
        fy: viewFy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, path));
    },
    [uid]
  );

  /** 既存の記録の日付・進捗（note）・次回へ（nextAim）を編集する */
  const updateProgressRecord = useCallback(
    (recordId: string, patch: { date: string; note: string; nextAim: string }) => {
      if (!uid) return;
      const path = `users/${uid}/progressRecords/${recordId}`;
      void updateDoc(doc(db, 'users', uid, 'progressRecords', recordId), {
        date: sanitizeIsoDate(patch.date),
        note: patch.note.trim().slice(0, LIMITS.NOTE_MAX),
        nextAim: patch.nextAim.trim().slice(0, 500),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid]
  );

  const updateProgressStatus = useCallback(
    (recordId: string, status: ProgressStatus) => {
      if (!uid) return;
      const path = `users/${uid}/progressRecords/${recordId}`;
      void updateDoc(doc(db, 'users', uid, 'progressRecords', recordId), {
        status: sanitizeProgressStatus(status),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
    },
    [uid]
  );

  const removeProgressRecord = useCallback(
    (recordId: string) => {
      if (!uid) return;
      const path = `users/${uid}/progressRecords/${recordId}`;
      void deleteDoc(doc(db, 'users', uid, 'progressRecords', recordId)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, path)
      );
    },
    [uid]
  );

  const addUnitPlanItem = useCallback(
    (
      subjectId: string,
      lessonNo: string,
      unit: string,
      hours = '',
      description = ''
    ) => {
      if (!uid) return;
      const cleanUnit = sanitizeBoundedString(unit, LIMITS.UNIT_MAX);
      if (!subjectId || !cleanUnit) return;
      const subjectCount = unitPlansRef.current.filter((u) => u.subjectId === subjectId).length;
      const id = crypto.randomUUID();
      const path = `users/${uid}/unitPlans/${id}`;
      void setDoc(doc(db, 'users', uid, 'unitPlans', id), {
        ownerId: uid,
        subjectId: sanitizeId(subjectId),
        order: subjectCount + 1,
        lessonNo:
          sanitizeBoundedString(lessonNo, LIMITS.LESSON_NO_MAX) || `単元${subjectCount + 1}`,
        unit: cleanUnit,
        hours: sanitizeBoundedString(hours, LIMITS.HOURS_MAX),
        description: sanitizeBoundedString(description, LIMITS.DESCRIPTION_MAX),
        fy: viewFy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, path));
    },
    [uid, viewFy]
  );

  const updateUnitPlanItem = useCallback(
    (id: string, updates: Partial<UnitPlanItem>) => {
      if (!uid) return;
      const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (updates.lessonNo !== undefined)
        payload.lessonNo = sanitizeBoundedString(updates.lessonNo, LIMITS.LESSON_NO_MAX);
      if (updates.unit !== undefined) {
        const u = sanitizeBoundedString(updates.unit, LIMITS.UNIT_MAX);
        if (!u) return;
        payload.unit = u;
      }
      if (updates.hours !== undefined)
        payload.hours = sanitizeBoundedString(updates.hours, LIMITS.HOURS_MAX);
      if (updates.description !== undefined)
        payload.description = sanitizeBoundedString(updates.description, LIMITS.DESCRIPTION_MAX);
      const path = `users/${uid}/unitPlans/${id}`;
      void updateDoc(doc(db, 'users', uid, 'unitPlans', id), payload).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, path)
      );
    },
    [uid]
  );

  const removeUnitPlanItem = useCallback(
    (id: string) => {
      if (!uid) return;
      const path = `users/${uid}/unitPlans/${id}`;
      void deleteDoc(doc(db, 'users', uid, 'unitPlans', id)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, path)
      );
    },
    [uid]
  );

  const reorderUnitPlanItems = useCallback(
    (subjectId: string, orderedIds: string[]) => {
      if (!uid) return;
      const valid = new Set(
        unitPlansRef.current.filter((u) => u.subjectId === subjectId).map((u) => u.id)
      );
      const batch = writeBatch(db);
      orderedIds.forEach((id, idx) => {
        if (!valid.has(id)) return;
        batch.update(doc(db, 'users', uid, 'unitPlans', id), {
          order: idx + 1,
          updatedAt: serverTimestamp(),
        });
      });
      void batch.commit().catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/unitPlans`)
      );
    },
    [uid]
  );

  /** 新年度を作る: 最新の年度の教科・クラス・単元計画・時間割・時程を、新年度へコピーする（進捗記録はコピーしない） */
  const createNextYear = useCallback(async (): Promise<boolean> => {
    if (!uid) return false;
    const src = existingFys[0] ?? nowFy;
    const dst = src + 1;
    const srcSubjects = allSubjects.filter((x) => fyOf(x.fy) === src);
    const srcSlots = allTimetable.filter((x) => fyOf(x.fy) === src);
    const srcBells = allBellSchedules.filter((x) => fyOf(x.fy) === src);
    const idMap = new Map<string, string>();
    const bellMap = new Map<string, string>();
    type Op = (b: ReturnType<typeof writeBatch>) => void;
    const ops: Op[] = [];
    const base = (c: string, id: string) => doc(db, 'users', uid, c, id);
    for (const sb of srcSubjects) {
      const id = crypto.randomUUID();
      idMap.set(sb.id, id);
      ops.push((b) => b.set(base('subjects', id), {
        ownerId: uid,
        name: sb.name,
        classes: sb.classes,
        ...(sb.icon ? { icon: sb.icon } : {}),
        ...(sb.color ? { color: sb.color } : {}),
        fy: dst,
        order: sb.order,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
    }
    for (const u of allUnitPlans) {
      const to = idMap.get(u.subjectId);
      if (!to) continue;
      const id = crypto.randomUUID();
      ops.push((b) => b.set(base('unitPlans', id), {
        ownerId: uid,
        subjectId: to,
        order: u.order,
        lessonNo: u.lessonNo,
        unit: u.unit,
        hours: u.hours ?? '',
        description: u.description ?? '',
        fy: dst,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
    }
    for (const sl of srcSlots) {
      const id = crypto.randomUUID();
      ops.push((b) => b.set(base('timetableSlots', id), {
        ownerId: uid,
        day: sl.day,
        period: sl.period,
        subject: sl.subject,
        links: sl.links,
        fy: dst,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
    }
    for (const bs of srcBells) {
      const id = crypto.randomUUID();
      bellMap.set(bs.id, id);
      ops.push((b) => b.set(base('bellSchedules', id), {
        ownerId: uid,
        name: bs.name,
        periods: bs.periods,
        fy: dst,
        order: bs.order,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
    }
    const newActive = bellMap.get(activeScheduleId);
    if (newActive) {
      ops.push((b) => b.update(doc(db, 'users', uid, 'preferences', 'active'), { activeScheduleId: newActive, updatedAt: serverTimestamp() }));
    }
    try {
      for (let i = 0; i < ops.length; i += 400) {
        const batch = writeBatch(db);
        ops.slice(i, i + 400).forEach((op) => op(batch));
        await batch.commit();
      }
      setViewFy(dst);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/subjects`);
      return false;
    }
  }, [uid, existingFys, nowFy, allSubjects, allTimetable, allBellSchedules, allUnitPlans, activeScheduleId, setViewFy]);

  return {
    viewFy,
    setViewFy,
    fyList,
    nextFy,
    currentFy: nowFy,
    createNextYear,
    quickLinks,
    timetable,
    bellSchedules,
    activeScheduleId,
    todos,
    subjects,
    progressRecords,
    unitPlans,
    needsInitialDataPrompt: preferencesLoaded && !seeded,
    workspaceLoaded: Boolean(loadedParts.timetable && loadedParts.subjects && loadedParts.progress && loadedParts.plans),
    hasLocalBackupData,
    isMigratingOrSeeding,
    importLocalDataToFirestore,
    seedSampleDataToFirestore,
    dismissInitialDataPrompt,
    addQuickLink,
    updateQuickLinkIcon,
    moveQuickLink,
    updateQuickLink,
    removeQuickLink,
    addTimetableSlot,
    removeTimetableSlot,
    addTimetableLink,
    updateTimetableLink,
    removeTimetableLink,
    selectBellSchedule,
    dayNotes,
    setDayNote,
    addBellSchedule,
    removeBellSchedule,
    updateBellSchedulePeriodTime,
    addBellSchedulePeriod,
    removeBellSchedulePeriod,
    addTodo,
    toggleTodoDone,
    updateTodoText,
    toggleTodoPin,
    moveTodo,
    removeTodo,
    clearCompletedTodos,
    addSubject,
    updateSubjectIcon,
    moveSubject,
    updateSubjectColor,
    updateSubjectName,
    addClassToSubject,
    removeClassFromSubject,
    removeSubject,
    addProgressRecord,
    updateProgressStatus,
    updateProgressRecord,
    removeProgressRecord,
    addUnitPlanItem,
    updateUnitPlanItem,
    removeUnitPlanItem,
    reorderUnitPlanItems,
  };
}
