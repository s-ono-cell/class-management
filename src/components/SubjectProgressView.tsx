import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit2,
  FileText,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ClassCheckboxGroup } from '../lib/menuIcons';
import { ProgressGrid } from './ProgressGrid';
import {
  PROGRESS_STATUSES,
  PROGRESS_STATUS_META,
  normalizeToCanonicalStatus,
  type CanonicalProgressStatus,
  type ProgressStatus,
  type SubjectConfig,
  type SubjectProgressRecord,
  type UnitPlanItem,
} from '../types/workspace';

interface SubjectProgressViewProps {
  isSettingsMode: boolean;
  subject: SubjectConfig;
  records: SubjectProgressRecord[];
  targetClassName?: string;
  unitPlans: UnitPlanItem[];
  onAddClass: (subjectId: string, className: string) => void;
  onRemoveClass: (subjectId: string, className: string) => void;
  onAddRecord: (
    subjectId: string,
    date: string,
    className: string,
    lessonNo: string,
    unit: string,
    status: ProgressStatus,
    note: string
  ) => void;
  onUpdateStatus: (recordId: string, status: ProgressStatus) => void;
  onRemoveRecord: (recordId: string) => void;
  onAddUnitPlanItem: (
    subjectId: string,
    lessonNo: string,
    unit: string,
    hours?: string,
    description?: string
  ) => void;
  onUpdateUnitPlanItem: (id: string, updates: Partial<UnitPlanItem>) => void;
  onRemoveUnitPlanItem: (id: string) => void;
  onReorderUnitPlanItems: (subjectId: string, orderedIds: string[]) => void;
  onImportUnitPlanPreset: (
    subjectId: string,
    presetType: 'info' | 'sougou' | 'general'
  ) => void;
  onImportUnitPlanFromText: (subjectId: string, rawText: string) => void;
}

const STATUS_BADGE_STYLES: Record<CanonicalProgressStatus, string> = {
  進行中:
    'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  '遅れ・繰越':
    'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  単元完了:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
};

function parsePlannedHours(hoursStr?: string): number {
  if (!hoursStr) return 1;
  const match = hoursStr.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 1;
  const val = Number(match[1]);
  return Number.isFinite(val) && val > 0 ? Math.max(1, Math.round(val)) : 1;
}

function formatLessonNoWithHour(
  baseLessonNo: string,
  hourNo: number,
  plannedHours: number
): string {
  const hourTag = `${hourNo}/${plannedHours}時間目`;
  const cleanBase = baseLessonNo.trim();
  if (!cleanBase) return hourTag;
  const combined = `${cleanBase} (${hourTag})`;
  return combined.length <= 40 ? combined : hourTag;
}

function doesRecordMatchPlan(record: SubjectProgressRecord, plan: UnitPlanItem): boolean {
  const planUnitNorm = plan.unit.trim().toLowerCase();
  const planLessonNorm = plan.lessonNo.trim();
  if (record.unit.trim().toLowerCase() === planUnitNorm) return true;
  if (
    planLessonNorm &&
    (record.lessonNo.trim() === planLessonNorm ||
      record.lessonNo.trim().startsWith(`${planLessonNorm} (`))
  ) {
    return true;
  }
  return false;
}

export const SubjectProgressView = React.memo(function SubjectProgressView({
  isSettingsMode,
  subject,
  records,
  targetClassName,
  unitPlans,
  onAddClass,
  onRemoveClass,
  onAddRecord,
  onUpdateStatus,
  onRemoveRecord,
  onAddUnitPlanItem,
  onUpdateUnitPlanItem,
  onRemoveUnitPlanItem,
  onReorderUnitPlanItems,
  onImportUnitPlanPreset,
  onImportUnitPlanFromText,
}: SubjectProgressViewProps) {
  const [showClassForm, setShowClassForm] = useState(false);
  const [showAddUnitModal, setShowAddUnitModal] = useState(false);
  const [showBatchTextModal, setShowBatchTextModal] = useState(false);
  const [isUnitEditMode, setIsUnitEditMode] = useState(false);

  // New unit item form state
  const [newUnitLessonNo, setNewUnitLessonNo] = useState('');
  const [newUnitTitle, setNewUnitTitle] = useState('');
  const [newUnitHours, setNewUnitHours] = useState('1');
  const [newUnitDesc, setNewUnitDesc] = useState('');

  // Editing existing unit item state
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [editLessonNo, setEditLessonNo] = useState('');
  const [editUnitTitle, setEditUnitTitle] = useState('');
  const [editHours, setEditHours] = useState('1');
  const [editDesc, setEditDesc] = useState('');

  // Batch paste state
  const [batchText, setBatchText] = useState('');

  // Record submission form state
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [className, setClassName] = useState(() => targetClassName ?? subject.classes[0] ?? '');
  const [selectedPlanUnitId, setSelectedPlanUnitId] = useState<string>('');
  const [lessonNo, setLessonNo] = useState('');
  const [unit, setUnit] = useState('');
  const [status, setStatus] = useState<CanonicalProgressStatus>('進行中');
  const [note, setNote] = useState('');

  const [classFilter, setClassFilter] = useState('ALL');
  const [keyword, setKeyword] = useState('');

  const recordFormRef = useRef<HTMLDivElement>(null);
  const progressInputRef = useRef<HTMLInputElement>(null);
  const prevSubjectIdRef = useRef<string | null>(null);
  const restoredSubjectIdRef = useRef<string | null>(null);

  // Filter unit plans for current subject
  const subjectUnitPlans = useMemo(
    () =>
      unitPlans
        .filter((u) => u.subjectId === subject.id)
        .sort((a, b) => a.order - b.order),
    [unitPlans, subject.id]
  );

  useEffect(() => {
    if (prevSubjectIdRef.current !== subject.id) {
      prevSubjectIdRef.current = subject.id;
      restoredSubjectIdRef.current = null;
      setSelectedPlanUnitId('');
      setLessonNo('');
      setUnit('');
    }
    if (targetClassName) {
      setClassName(targetClassName);
      setClassFilter(targetClassName);
      setTimeout(() => {
        recordFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        progressInputRef.current?.focus();
      }, 100);
    } else {
      setClassName(subject.classes[0] ?? '');
      setClassFilter('ALL');
    }
    setDate(new Date().toISOString().slice(0, 10));
    setKeyword('');
    setShowClassForm(false);
    setShowAddUnitModal(false);
    setShowBatchTextModal(false);
    setEditingUnitId(null);
  }, [subject.id, targetClassName, subject.classes]);

  useEffect(() => {
    if (!isSettingsMode) {
      setShowClassForm(false);
      setIsUnitEditMode(false);
    }
  }, [isSettingsMode]);

  const subjectRecords = useMemo(
    () =>
      records
        .filter((r) => r.subjectId === subject.id)
        .sort((a, b) => {
          if (a.date !== b.date) return b.date.localeCompare(a.date);
          return b.createdAt - a.createdAt;
        }),
    [records, subject.id]
  );

  // Restore last recorded unit plan selection for this subject
  useEffect(() => {
    if (restoredSubjectIdRef.current === subject.id) return;
    if (subjectUnitPlans.length === 0) return;

    let matchedUnit: UnitPlanItem | undefined;
    try {
      const raw = localStorage.getItem('infodesk_last_recorded_unit_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        const savedId = parsed?.[subject.id];
        if (savedId) {
          matchedUnit = subjectUnitPlans.find((u) => u.id === savedId);
        }
      }
    } catch {
      // ignore localStorage read errors
    }

    if (!matchedUnit && subjectRecords.length > 0) {
      const latest = subjectRecords[0];
      const latestUnitNorm = latest.unit.trim().toLowerCase();
      const latestLessonNorm = latest.lessonNo.trim();
      matchedUnit = subjectUnitPlans.find(
        (u) =>
          u.unit.trim().toLowerCase() === latestUnitNorm ||
          (latestLessonNorm !== '' && u.lessonNo.trim() === latestLessonNorm)
      );
    }

    if (matchedUnit) {
      setSelectedPlanUnitId(matchedUnit.id);
      setLessonNo(matchedUnit.lessonNo);
      setUnit(matchedUnit.unit);
      restoredSubjectIdRef.current = subject.id;
    } else if (subjectRecords.length > 0) {
      restoredSubjectIdRef.current = subject.id;
    }
  }, [subject.id, subjectUnitPlans, subjectRecords]);

  const allKnownClasses = useMemo(() => {
    const set = new Set<string>(subject.classes);
    for (const r of subjectRecords) {
      if (r.className) set.add(r.className);
    }
    return Array.from(set);
  }, [subject.classes, subjectRecords]);

  // Map of unit plan status and cumulative hours per class
  // key: `${className}::${unitPlanId}`
  const { unitStatusMap, recordHourTagMap } = useMemo(() => {
    const map = new Map<
      string,
      {
        record: SubjectProgressRecord;
        status: CanonicalProgressStatus;
        date: string;
        recordedHours: number;
        plannedHours: number;
      }
    >();
    const hourTagMap = new Map<string, string>();

    for (const planItem of subjectUnitPlans) {
      const plannedHours = parsePlannedHours(planItem.hours);

      for (const cls of allKnownClasses) {
        const matchedList = subjectRecords.filter(
          (r) => r.className === cls && doesRecordMatchPlan(r, planItem)
        );
        if (matchedList.length > 0) {
          // Chronological order (oldest first) for assigning 1/8時間目, 2/8時間目...
          const chronological = [...matchedList].sort((a, b) => {
            if (a.date !== b.date) return a.date.localeCompare(b.date);
            return a.createdAt - b.createdAt;
          });
          chronological.forEach((rec, index) => {
            hourTagMap.set(rec.id, `${index + 1}/${plannedHours}時間目`);
          });

          const latest = matchedList[0];
          map.set(`${cls}::${planItem.id}`, {
            record: latest,
            status: normalizeToCanonicalStatus(latest.status),
            date: latest.date,
            recordedHours: matchedList.length,
            plannedHours,
          });
        }
      }
    }
    return { unitStatusMap: map, recordHourTagMap: hourTagMap };
  }, [subjectUnitPlans, allKnownClasses, subjectRecords]);

  // Live auto-hour info for the currently selected (className, selectedPlanUnitId) in the form
  const selectedPlanProgress = useMemo(() => {
    if (!selectedPlanUnitId) return null;
    const plan = subjectUnitPlans.find((u) => u.id === selectedPlanUnitId);
    if (!plan) return null;
    const plannedHours = parsePlannedHours(plan.hours);
    const state = className ? unitStatusMap.get(`${className}::${plan.id}`) : undefined;
    const recordedHours = state?.recordedHours ?? 0;
    const nextHour = recordedHours + 1;
    const suggestedStatus: CanonicalProgressStatus =
      nextHour >= plannedHours ? '単元完了' : '進行中';

    return {
      plan,
      plannedHours,
      recordedHours,
      nextHour,
      isOverPlanned: nextHour > plannedHours,
      isFinalPlannedHour: nextHour === plannedHours,
      latestRecord: state?.record ?? null,
      latestStatus: state?.status ?? null,
      suggestedStatus,
    };
  }, [selectedPlanUnitId, subjectUnitPlans, className, unitStatusMap]);

  // Keep status automatically synced when class or selected unit changes (unless user already changed status manually for this exact pair)
  const lastAutoSyncKeyRef = useRef<string>('');
  useEffect(() => {
    if (!selectedPlanProgress) return;
    const key = `${className}::${selectedPlanProgress.plan.id}::${selectedPlanProgress.recordedHours}`;
    if (lastAutoSyncKeyRef.current !== key) {
      lastAutoSyncKeyRef.current = key;
      setStatus(selectedPlanProgress.suggestedStatus);
    }
  }, [className, selectedPlanProgress]);

  // Calculate completion percentage (hours-based & unit-based) and next upcoming unit per class
  const classProgressSummaries = useMemo(() => {
    return allKnownClasses.map((cls) => {
      let completedCount = 0;
      let inProgressCount = 0;
      let delayedCount = 0;
      let totalPlannedHours = 0;
      let completedHours = 0;
      let nextUpcomingUnit: UnitPlanItem | null = null;

      for (const planItem of subjectUnitPlans) {
        const plannedHours = parsePlannedHours(planItem.hours);
        totalPlannedHours += plannedHours;

        const itemState = unitStatusMap.get(`${cls}::${planItem.id}`);
        if (itemState?.status === '単元完了') {
          completedCount += 1;
          completedHours += plannedHours;
        } else if (itemState?.status === '進行中') {
          inProgressCount += 1;
          completedHours += Math.min(plannedHours, itemState.recordedHours);
          if (!nextUpcomingUnit) nextUpcomingUnit = planItem;
        } else if (itemState?.status === '遅れ・繰越') {
          delayedCount += 1;
          completedHours += Math.min(plannedHours, itemState.recordedHours);
          if (!nextUpcomingUnit) nextUpcomingUnit = planItem;
        } else if (!nextUpcomingUnit) {
          nextUpcomingUnit = planItem;
        }
      }

      const total = subjectUnitPlans.length;
      const percentage =
        totalPlannedHours > 0
          ? Math.round((completedHours / totalPlannedHours) * 100)
          : 0;

      return {
        className: cls,
        completedCount,
        inProgressCount,
        delayedCount,
        total,
        completedHours,
        totalPlannedHours,
        percentage,
        nextUpcomingUnit,
      };
    });
  }, [allKnownClasses, subjectUnitPlans, unitStatusMap]);

  const filteredRecords = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return subjectRecords.filter((r) => {
      if (classFilter !== 'ALL' && r.className !== classFilter) return false;
      if (!q) return true;
      return (
        r.className.toLowerCase().includes(q) ||
        r.lessonNo.toLowerCase().includes(q) ||
        r.unit.toLowerCase().includes(q) ||
        r.note.toLowerCase().includes(q) ||
        r.date.includes(q)
      );
    });
  }, [subjectRecords, classFilter, keyword]);

  const handleSelectPlanUnitInForm = (planId: string) => {
    restoredSubjectIdRef.current = subject.id;
    setSelectedPlanUnitId(planId);
    if (!planId) {
      setLessonNo('');
      setUnit('');
      return;
    }
    const found = subjectUnitPlans.find((u) => u.id === planId);
    if (found) {
      setLessonNo(found.lessonNo);
      setUnit(found.unit);
      const plannedHours = parsePlannedHours(found.hours);
      const state = className ? unitStatusMap.get(`${className}::${found.id}`) : undefined;
      const nextHour = (state?.recordedHours ?? 0) + 1;
      setStatus(nextHour >= plannedHours ? '単元完了' : '進行中');
    }
  };

  const handleStartRecordForUnitAndClass = (planItem: UnitPlanItem, targetCls: string) => {
    restoredSubjectIdRef.current = subject.id;
    setClassName(targetCls);
    setSelectedPlanUnitId(planItem.id);
    setLessonNo(planItem.lessonNo);
    setUnit(planItem.unit);
    setDate(new Date().toISOString().slice(0, 10));
    const existing = unitStatusMap.get(`${targetCls}::${planItem.id}`);
    const plannedHours = parsePlannedHours(planItem.hours);
    const nextHour = (existing?.recordedHours ?? 0) + 1;
    const nextStatus: CanonicalProgressStatus =
      existing?.status === '単元完了'
        ? '単元完了'
        : nextHour >= plannedHours
        ? '単元完了'
        : '進行中';
    lastAutoSyncKeyRef.current = `${targetCls}::${planItem.id}::${existing?.recordedHours ?? 0}`;
    setStatus(nextStatus);
    recordFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      progressInputRef.current?.focus();
    }, 120);
  };

  const handleRecordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlanUnitId) return;
    const plan = subjectUnitPlans.find((u) => u.id === selectedPlanUnitId);
    const targetUnit = plan?.unit || unit;
    const baseLessonNo = plan?.lessonNo || lessonNo;

    if (!targetUnit.trim() || !className.trim()) return;

    const plannedHours = parsePlannedHours(plan?.hours);
    const existingState = unitStatusMap.get(`${className}::${selectedPlanUnitId}`);
    const nextHour = (existingState?.recordedHours ?? 0) + 1;
    const autoLessonNo = formatLessonNoWithHour(baseLessonNo, nextHour, plannedHours);

    try {
      const raw = localStorage.getItem('infodesk_last_recorded_unit_v1');
      const parsed: Record<string, string> = raw ? JSON.parse(raw) : {};
      parsed[subject.id] = selectedPlanUnitId;
      localStorage.setItem('infodesk_last_recorded_unit_v1', JSON.stringify(parsed));
    } catch {
      // ignore localStorage write errors
    }

    restoredSubjectIdRef.current = subject.id;
    onAddRecord(subject.id, date, className, autoLessonNo, targetUnit, status, note);
    setNote('');
  };

  const handleCreateUnitPlanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitTitle.trim()) return;
    onAddUnitPlanItem(
      subject.id,
      newUnitLessonNo,
      newUnitTitle,
      newUnitHours,
      newUnitDesc
    );
    setNewUnitLessonNo('');
    setNewUnitTitle('');
    setNewUnitHours('1');
    setNewUnitDesc('');
    setShowAddUnitModal(false);
  };

  const handleStartEditUnit = (item: UnitPlanItem) => {
    setEditingUnitId(item.id);
    setEditLessonNo(item.lessonNo);
    setEditUnitTitle(item.unit);
    setEditHours(item.hours ?? '1');
    setEditDesc(item.description ?? '');
  };

  const handleSaveEditUnit = (id: string) => {
    onUpdateUnitPlanItem(id, {
      lessonNo: editLessonNo.trim(),
      unit: editUnitTitle.trim(),
      hours: editHours.trim(),
      description: editDesc.trim(),
    });
    setEditingUnitId(null);
  };

  const handleMoveUnit = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= subjectUnitPlans.length) return;
    const reordered = [...subjectUnitPlans];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    onReorderUnitPlanItems(
      subject.id,
      reordered.map((u) => u.id)
    );
  };

  const handleBatchTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchText.trim()) return;
    onImportUnitPlanFromText(subject.id, batchText);
    setBatchText('');
    setShowBatchTextModal(false);
  };

  return (
    <div className="space-y-4">
      {/* 1. 教科ヘッダー & 担当クラス管理 */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#E8F0FE]/75 dark:bg-slate-800/60 border-b border-[#D2E3FC]/70 dark:border-slate-800">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#1A73E8]" />
              <span>{subject.name}</span>
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              進捗記録 {subjectRecords.length}件 / 単元計画 {subjectUnitPlans.length}件
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowClassForm((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showClassForm ? '閉じる' : 'クラスを設定 (A〜F / 追加)'}</span>
            </button>
          </div>
        </div>

        <div className="p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">
              担当クラス:
            </span>
            {subject.classes.length === 0 ? (
              <span className="text-xs text-slate-400 dark:text-slate-500">
                未設定
                <button
                  type="button"
                  onClick={() => setShowClassForm(true)}
                  className="ml-2 text-xs font-medium text-[#1A73E8] hover:underline cursor-pointer"
                >
                  （クラスを設定する）
                </button>
              </span>
            ) : (
              subject.classes.map((cls) => (
                <span
                  key={cls}
                  className="group inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <span>{cls}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveClass(subject.id, cls)}
                    aria-label={`${cls}を削除`}
                    className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))
            )}
          </div>

          {showClassForm && (
            <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <ClassCheckboxGroup
                selectedClasses={subject.classes}
                onChange={(nextClasses) => {
                  const currentSet = new Set(subject.classes);
                  const nextSet = new Set(nextClasses);
                  for (const c of nextSet) {
                    if (!currentSet.has(c)) {
                      onAddClass(subject.id, c);
                    }
                  }
                  for (const c of currentSet) {
                    if (!nextSet.has(c)) {
                      onRemoveClass(subject.id, c);
                    }
                  }
                }}
              />
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setShowClassForm(false)}
                  className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#1A73E8] text-white hover:bg-[#1765CC] cursor-pointer"
                >
                  完了
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 進度グリッド（行=単元 × 列=クラス、セルをクリックして記録） */}
      <ProgressGrid
        subject={subject}
        unitPlans={subjectUnitPlans}
        records={subjectRecords}
        onAddRecord={onAddRecord}
        onRemoveRecord={onRemoveRecord}
      />

      <details className="group rounded-lg border border-slate-200 dark:border-slate-800">
        <summary className="cursor-pointer select-none px-4 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          詳細（単元計画の編集・進度メーター・記録フォーム・履歴）
        </summary>
        <div className="space-y-4 p-2">
      {/* 2. クラス別 単元進度メーター (サマリーカード) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-2xs">
        <div className="px-4 py-2.5 bg-[#E6F4EA]/80 dark:bg-emerald-950/30 border-b border-[#CEEAD6]/80 dark:border-emerald-900/50 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#0D652D] dark:text-emerald-100 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>クラス別 単元進度サマリー</span>
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            単元計画全{subjectUnitPlans.length}回に対する進捗
          </span>
        </div>

        <div className="p-4">
          {classProgressSummaries.length === 0 ? (
            <p className="text-xs text-slate-400 dark:text-slate-500 py-3 text-center">
              クラスが設定されていません。上の「クラスを設定」から担当クラスを追加してください。
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {classProgressSummaries.map((summary) => (
                <div
                  key={summary.className}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100">
                        {summary.className}
                      </span>
                      <span className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        {summary.percentage}%
                      </span>
                    </div>

                    {/* Progress bar */}
                    <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-emerald-500 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${Math.min(100, summary.percentage)}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>
                        実施: {summary.completedHours} / {summary.totalPlannedHours}時間（完了 {summary.completedCount}/{summary.total}単元）
                      </span>
                      <div className="flex items-center gap-2">
                        {summary.inProgressCount > 0 && (
                          <span className="text-sky-600 dark:text-sky-400 font-medium">
                            進行中: {summary.inProgressCount}
                          </span>
                        )}
                        {summary.delayedCount > 0 && (
                          <span className="text-amber-600 dark:text-amber-400 font-medium">
                            遅れ: {summary.delayedCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-1 text-[11px]">
                    <div className="truncate text-slate-600 dark:text-slate-300 min-w-0">
                      <span className="text-slate-400 dark:text-slate-500 mr-1">次回:</span>
                      {summary.nextUpcomingUnit ? (
                        <span className="font-medium text-blue-600 dark:text-blue-400 truncate">
                          {summary.nextUpcomingUnit.lessonNo} {summary.nextUpcomingUnit.unit}
                        </span>
                      ) : summary.total > 0 && summary.completedCount >= summary.total ? (
                        <span className="text-emerald-600 font-medium">全単元修了</span>
                      ) : (
                        <span className="text-slate-400">未設定</span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (summary.nextUpcomingUnit) {
                          handleStartRecordForUnitAndClass(
                            summary.nextUpcomingUnit,
                            summary.className
                          );
                        } else {
                          setClassName(summary.className);
                          recordFormRef.current?.scrollIntoView({ behavior: 'smooth' });
                          progressInputRef.current?.focus();
                        }
                      }}
                      className="px-2 py-0.5 text-[10px] font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      進捗記録
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 3. 単元計画 & クラス進度マトリクス */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#FEF7E0]/90 dark:bg-amber-950/30 border-b border-[#FEEFC3]/80 dark:border-amber-900/50">
          <div className="flex items-baseline gap-2">
            <h3 className="text-sm font-semibold text-[#8F4E00] dark:text-amber-100 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              <span>単元計画 & クラス進度マトリクス</span>
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              全{subjectUnitPlans.length}単元
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAddUnitModal(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-[#1A73E8] text-white hover:bg-[#1765CC] transition-colors whitespace-nowrap cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>単元を追加</span>
            </button>

            {/* Presets dropdown */}
            <div className="relative inline-block text-left group">
              <button
                type="button"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>シラバス読込</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              <div className="hidden group-hover:block group-focus-within:block absolute right-0 z-20 w-48 mt-0 origin-top-right bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md shadow-lg py-1 text-xs">
                <button
                  type="button"
                  onClick={() => onImportUnitPlanPreset(subject.id, 'info')}
                  className="w-full text-left px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  情報科シラバス (全12回)
                </button>
                <button
                  type="button"
                  onClick={() => onImportUnitPlanPreset(subject.id, 'sougou')}
                  className="w-full text-left px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  総合探究シラバス (全8回)
                </button>
                <button
                  type="button"
                  onClick={() => onImportUnitPlanPreset(subject.id, 'general')}
                  className="w-full text-left px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  一般教科シラバス (全8回)
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowBatchTextModal(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>テキスト一括</span>
            </button>

            <button
              type="button"
              onClick={() => setIsUnitEditMode((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                isUnitEditMode
                  ? 'bg-amber-100 border-amber-300 text-amber-800 dark:bg-amber-950/70 dark:border-amber-700 dark:text-amber-200'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500'
              }`}
            >
              <Edit2 className="w-3 h-3" />
              <span>{isUnitEditMode ? '編集完了' : '単元の並替・編集'}</span>
            </button>
          </div>
        </div>

        {/* 単元手動追加フォーム */}
        {showAddUnitModal && (
          <form
            onSubmit={handleCreateUnitPlanSubmit}
            className="p-3.5 bg-amber-50/50 dark:bg-amber-950/20 border-b border-amber-200/80 dark:border-amber-900/40 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-900 dark:text-amber-200">
                新しい計画単元を追加
              </span>
              <button
                type="button"
                onClick={() => setShowAddUnitModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
              <input
                type="text"
                value={newUnitLessonNo}
                onChange={(e) => setNewUnitLessonNo(e.target.value)}
                placeholder={`回 (例: 第${subjectUnitPlans.length + 1}回)`}
                className="sm:col-span-1 px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={newUnitTitle}
                onChange={(e) => setNewUnitTitle(e.target.value)}
                placeholder="単元名・学習内容 (例: アルゴリズム基礎とフローチャート)"
                autoFocus
                className="sm:col-span-3 px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={newUnitHours}
                onChange={(e) => setNewUnitHours(e.target.value)}
                placeholder="時数 (例: 1)"
                className="sm:col-span-1 px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-center"
              />
              <input
                type="text"
                value={newUnitDesc}
                onChange={(e) => setNewUnitDesc(e.target.value)}
                placeholder="学習目標・指導メモ (任意)"
                className="sm:col-span-1 px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddUnitModal(false)}
                className="px-2.5 py-1 text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 cursor-pointer"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="px-3 py-1 text-xs font-medium rounded bg-[#1A73E8] text-white hover:bg-[#1765CC] cursor-pointer"
              >
                計画に追加
              </button>
            </div>
          </form>
        )}

        {/* テキスト一括インポートフォーム */}
        {showBatchTextModal && (
          <form
            onSubmit={handleBatchTextSubmit}
            className="p-3.5 bg-blue-50/50 dark:bg-blue-950/20 border-b border-blue-200/80 dark:border-blue-900/40 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-blue-900 dark:text-blue-200">
                シラバス・指導案テキストから一括登録（1行につき1単元）
              </span>
              <button
                type="button"
                onClick={() => setShowBatchTextModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <textarea
              value={batchText}
              onChange={(e) => setBatchText(e.target.value)}
              rows={4}
              placeholder={`例:\n第1回 情報社会の特質とモラル\n第2回 コンピュータの構成と動作\n第3回 アルゴリズム基礎①`}
              className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBatchTextModal(false)}
                className="px-2.5 py-1 text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 cursor-pointer"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="px-3 py-1 text-xs font-medium rounded bg-[#1A73E8] text-white hover:bg-[#1765CC] cursor-pointer"
              >
                一括インポート
              </button>
            </div>
          </form>
        )}

        {/* 単元マトリクステーブル */}
        <div className="p-4">
          {subjectUnitPlans.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                この教科にはまだ単元計画が作成されていません。
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onImportUnitPlanPreset(subject.id, 'info')}
                  className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#1A73E8] text-white hover:bg-[#1765CC] cursor-pointer shadow-2xs"
                >
                  情報科シラバスを読み込む (全12回)
                </button>
                <button
                  type="button"
                  onClick={() => onImportUnitPlanPreset(subject.id, 'sougou')}
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                >
                  総合探究シラバスを読み込む (全8回)
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddUnitModal(true)}
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                >
                  + 単元を手動で作成
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/90 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 pl-3 pr-2 font-semibold whitespace-nowrap w-16">
                      回
                    </th>
                    <th className="py-2.5 px-3 font-semibold min-w-[220px]">
                      単元計画・学習内容
                    </th>
                    <th className="py-2.5 px-2 font-semibold whitespace-nowrap text-center w-14">
                      時数
                    </th>
                    {allKnownClasses.map((cls) => (
                      <th
                        key={cls}
                        className="py-2.5 px-3 font-semibold whitespace-nowrap text-center min-w-[110px]"
                      >
                        {cls}
                      </th>
                    ))}
                    {isUnitEditMode && (
                      <th className="py-2.5 pl-2 pr-3 font-semibold text-right whitespace-nowrap w-24">
                        並替・操作
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {subjectUnitPlans.map((planItem, idx) => {
                    const isEditingThis = editingUnitId === planItem.id;
                    return (
                      <tr
                        key={planItem.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-middle transition-colors"
                      >
                        {/* 回 */}
                        <td className="py-2 pl-3 pr-2 font-mono font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                          {isEditingThis ? (
                            <input
                              type="text"
                              value={editLessonNo}
                              onChange={(e) => setEditLessonNo(e.target.value)}
                              className="w-14 px-1.5 py-0.5 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                            />
                          ) : (
                            planItem.lessonNo
                          )}
                        </td>

                        {/* 単元名 */}
                        <td className="py-2 px-3">
                          {isEditingThis ? (
                            <div className="space-y-1">
                              <input
                                type="text"
                                value={editUnitTitle}
                                onChange={(e) => setEditUnitTitle(e.target.value)}
                                className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                              />
                              <input
                                type="text"
                                value={editDesc}
                                onChange={(e) => setEditDesc(e.target.value)}
                                placeholder="目標・指導メモ"
                                className="w-full px-2 py-0.5 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                              />
                            </div>
                          ) : (
                            <div>
                              <div className="font-medium text-slate-900 dark:text-slate-100 leading-snug">
                                {planItem.unit}
                              </div>
                              {planItem.description && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight line-clamp-1 mt-0.5">
                                  {planItem.description}
                                </div>
                              )}
                            </div>
                          )}
                        </td>

                        {/* 時数 */}
                        <td className="py-2 px-2 text-center text-slate-500 dark:text-slate-400 font-mono whitespace-nowrap">
                          {isEditingThis ? (
                            <input
                              type="text"
                              value={editHours}
                              onChange={(e) => setEditHours(e.target.value)}
                              className="w-10 px-1 py-0.5 text-xs rounded border border-slate-300 text-center"
                            />
                          ) : (
                            `${planItem.hours ?? '1'}h`
                          )}
                        </td>

                        {/* クラス別進度ステータスセル */}
                        {allKnownClasses.map((cls) => {
                          const state = unitStatusMap.get(`${cls}::${planItem.id}`);
                          const plannedHours = parsePlannedHours(planItem.hours);
                          if (!state) {
                            return (
                              <td key={cls} className="py-2 px-2 text-center whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => handleStartRecordForUnitAndClass(planItem, cls)}
                                  title={`${cls}で「${planItem.unit}」を進捗記録（1/${plannedHours}時間目）`}
                                  className="inline-flex flex-col items-center justify-center px-2 py-1 text-[11px] rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/60 transition-colors cursor-pointer"
                                >
                                  <span>未実施</span>
                                  {plannedHours > 1 && (
                                    <span className="text-[9px] font-mono opacity-80">
                                      0/{plannedHours}h
                                    </span>
                                  )}
                                </button>
                              </td>
                            );
                          }

                          const isDone = state.status === '単元完了';
                          const isProgress = state.status === '進行中';
                          const hourPercent = isDone
                            ? 100
                            : Math.min(
                                100,
                                Math.round((state.recordedHours / state.plannedHours) * 100)
                              );

                          return (
                            <td key={cls} className="py-2 px-2 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleStartRecordForUnitAndClass(planItem, cls)}
                                title={`${cls}: ${PROGRESS_STATUS_META[state.status].label} (${state.recordedHours}/${state.plannedHours}時間目, ${state.date})${state.record.note ? `\n最新進捗: ${state.record.note}` : ''}\nクリックして次の時間を記録`}
                                className={`inline-flex flex-col items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-transform hover:scale-105 cursor-pointer min-w-[92px] ${STATUS_BADGE_STYLES[state.status]}`}
                              >
                                <div className="flex items-center gap-1">
                                  {isDone && <Check className="w-3 h-3 text-emerald-600 shrink-0" />}
                                  <span>{state.status}</span>
                                  <span className="text-[10px] font-mono font-semibold opacity-90">
                                    {state.recordedHours}/{state.plannedHours}h
                                  </span>
                                </div>
                                <div className="w-full flex items-center gap-1">
                                  <div className="flex-1 h-1 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${
                                        isDone
                                          ? 'bg-emerald-500'
                                          : isProgress
                                          ? 'bg-sky-500'
                                          : 'bg-amber-500'
                                      }`}
                                      style={{ width: `${hourPercent}%` }}
                                    />
                                  </div>
                                  <span className="text-[9px] opacity-75 font-mono">
                                    {state.date.slice(5)}
                                  </span>
                                </div>
                              </button>
                            </td>
                          );
                        })}

                        {/* 操作・並替 */}
                        {isUnitEditMode && (
                          <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
                            {isEditingThis ? (
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleSaveEditUnit(planItem.id)}
                                  className="px-2 py-0.5 text-[11px] rounded bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                                >
                                  保存
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingUnitId(null)}
                                  className="px-1.5 py-0.5 text-[11px] text-slate-500 cursor-pointer"
                                >
                                  取消
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-0.5">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveUnit(idx, 'up')}
                                  title="上へ"
                                  className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-20 cursor-pointer"
                                >
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === subjectUnitPlans.length - 1}
                                  onClick={() => handleMoveUnit(idx, 'down')}
                                  title="下へ"
                                  className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-20 cursor-pointer"
                                >
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStartEditUnit(planItem)}
                                  title="編集"
                                  className="p-1 rounded text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRemoveUnitPlanItem(planItem.id)}
                                  title="削除"
                                  className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* 4. 授業進捗の記録フォーム (単元計画連動) */}
      <section
        ref={recordFormRef}
        id="progress-record-form"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-2xs"
      >
        <div className="px-4 py-2.5 bg-[#FEF7E0]/90 dark:bg-amber-950/30 border-b border-[#FEEFC3]/80 dark:border-amber-900/50 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#8F4E00] dark:text-amber-100 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>授業進捗を記録</span>
          </h3>
          {className && (
            <span className="text-xs px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 font-medium">
              対象クラス: {className}
            </span>
          )}
        </div>

        <form onSubmit={handleRecordSubmit} className="p-4 space-y-3">
          {/* 日付の右側はすべてプルダウン (クラス、単元計画、進捗ステータス) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
            {/* 1. 日付 */}
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                授業日
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-label="授業日"
                required
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>

            {/* 2. クラス (プルダウン) */}
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                クラス
              </label>
              <select
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                aria-label="クラス"
                required
                className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              >
                {allKnownClasses.length === 0 ? (
                  <option value="">クラス未設定</option>
                ) : (
                  allKnownClasses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* 3. 単元計画 (プルダウン - 登録された単元計画を必ず選択) */}
            <div className="lg:col-span-5">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1 flex items-center justify-between">
                <span>単元計画（選択必須）</span>
                {subjectUnitPlans.length > 0 && (
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    全{subjectUnitPlans.length}単元
                  </span>
                )}
              </label>
              <select
                value={selectedPlanUnitId}
                onChange={(e) => handleSelectPlanUnitInForm(e.target.value)}
                aria-label="単元計画"
                required
                className={`w-full px-2.5 py-1.5 text-xs rounded border bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${
                  !selectedPlanUnitId
                    ? 'border-amber-400 dark:border-amber-600 bg-amber-50/40 dark:bg-amber-950/20'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                {subjectUnitPlans.length === 0 ? (
                  <option value="">単元計画が未登録です（上の単元計画で追加）</option>
                ) : (
                  <>
                    <option value="">単元計画を選択してください...</option>
                    {subjectUnitPlans.map((u) => {
                      const plannedH = parsePlannedHours(u.hours);
                      const state = unitStatusMap.get(`${className}::${u.id}`);
                      const statusLabel = state
                        ? `【${state.status} ${state.recordedHours}/${plannedH}h】`
                        : `【未実施 0/${plannedH}h】`;
                      return (
                        <option key={u.id} value={u.id}>
                          {u.lessonNo} {u.unit} {statusLabel}
                        </option>
                      );
                    })}
                  </>
                )}
              </select>
            </div>

            {/* 4. 進捗ステータス (プルダウン - 分かりやすい説明付き) */}
            <div className="lg:col-span-3">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                進捗ステータス
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(normalizeToCanonicalStatus(e.target.value))}
                aria-label="進捗ステータス"
                className={`w-full px-2.5 py-1.5 text-xs font-medium rounded border focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${STATUS_BADGE_STYLES[status]}`}
              >
                {PROGRESS_STATUSES.map((st) => (
                  <option key={st} value={st} className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                    {PROGRESS_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 自動時数カウント & ステータスガイド */}
          {selectedPlanProgress && (
            <div className="rounded-md border border-blue-200/80 dark:border-blue-900/50 bg-blue-50/60 dark:bg-blue-950/25 px-3 py-2 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1A73E8] text-white text-xs font-bold tabular-nums">
                    全{selectedPlanProgress.plannedHours}時間中 {selectedPlanProgress.nextHour}時間目
                  </span>
                  {selectedPlanProgress.isFinalPlannedHour && (
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      ※ 計画時数の最終時間です
                    </span>
                  )}
                  {selectedPlanProgress.isOverPlanned && (
                    <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      ※ 計画時数を +{selectedPlanProgress.nextHour - selectedPlanProgress.plannedHours}時間 超過
                    </span>
                  )}
                  <span className="text-[11px] text-slate-600 dark:text-slate-300">
                    （記録済み: {selectedPlanProgress.recordedHours}時間）
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {PROGRESS_STATUS_META[status].description}
                </span>
              </div>

              {/* Visual hour segments bar */}
              <div className="flex items-center gap-1">
                {Array.from({
                  length: Math.max(
                    selectedPlanProgress.plannedHours,
                    selectedPlanProgress.nextHour
                  ),
                }).map((_, i) => {
                  const hourIdx = i + 1;
                  const isAlreadyDone = hourIdx <= selectedPlanProgress.recordedHours;
                  const isCurrentTarget = hourIdx === selectedPlanProgress.nextHour;
                  const isOver = hourIdx > selectedPlanProgress.plannedHours;
                  return (
                    <div
                      key={hourIdx}
                      title={`${hourIdx}時間目`}
                      className={`h-2 flex-1 rounded-sm transition-colors ${
                        isAlreadyDone
                          ? 'bg-emerald-500'
                          : isCurrentTarget
                          ? isOver
                            ? 'bg-amber-500 animate-pulse'
                            : 'bg-[#1A73E8] animate-pulse'
                          : 'bg-slate-200 dark:bg-slate-700'
                      }`}
                    />
                  );
                })}
              </div>

              {selectedPlanProgress.latestRecord && (
                <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    前回（{selectedPlanProgress.latestRecord.date.slice(5)}・{selectedPlanProgress.recordedHours}/{selectedPlanProgress.plannedHours}時間目）:
                  </span>{' '}
                  {selectedPlanProgress.latestRecord.note || 'メモなし'}
                </div>
              )}
            </div>
          )}

          {/* 任意の入力箇所は進捗のみ */}
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              どこまで進んだか・進捗（任意入力）
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                ref={progressInputRef}
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="例: P.35の例題2まで実施、次回は演習問題から"
                aria-label="進捗"
                className="flex-1 px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={!selectedPlanUnitId || !className}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-md bg-[#1A73E8] text-white hover:bg-[#1765CC] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {selectedPlanProgress
                    ? `${selectedPlanProgress.nextHour}/${selectedPlanProgress.plannedHours}時間目を記録`
                    : '進捗を記録'}
                </span>
              </button>
            </div>
            {subjectUnitPlans.length === 0 && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1.5">
                ※ 単元計画が未登録です。上の「単元計画 & クラス進度マトリクス」の「シラバス読込」または「単元を追加」から計画を作成してください。
              </p>
            )}
          </div>
        </form>
      </section>

      {/* 5. 授業進捗履歴一覧 */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#E8F0FE]/70 dark:bg-slate-800/60 border-b border-[#D2E3FC]/70 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            進捗履歴一覧
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="クラスで絞り込み"
              className="px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">すべてのクラス</option>
              {allKnownClasses.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="単元・メモを検索..."
                className="pl-8 pr-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 w-48"
              />
            </div>

            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {filteredRecords.length}件
            </span>
          </div>
        </div>

        <div className="p-4">
          {filteredRecords.length === 0 ? (
            <p className="text-xs text-slate-400 dark:text-slate-500 py-8 text-center">
              該当する進捗記録がありません
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pl-2 pr-3 font-medium whitespace-nowrap">日付</th>
                    <th className="py-2 px-3 font-medium whitespace-nowrap">クラス</th>
                    <th className="py-2 px-3 font-medium whitespace-nowrap">回 / 時間目</th>
                    <th className="py-2 px-3 font-medium whitespace-nowrap">単元・内容</th>
                    <th className="py-2 px-3 font-medium whitespace-nowrap">状況</th>
                    <th className="py-2 px-3 font-medium">進捗・メモ</th>
                    <th className="py-2 pl-2 pr-2 font-medium text-right whitespace-nowrap">削除</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredRecords.map((record) => {
                    const canonicalStatus = normalizeToCanonicalStatus(record.status);
                    const computedHourTag = recordHourTagMap.get(record.id);
                    const hasHourTagInLessonNo =
                      record.lessonNo.includes('時間目');
                    return (
                    <tr
                      key={record.id}
                      className="group hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top"
                    >
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {record.date}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                        {record.className}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        <span>{record.lessonNo || '—'}</span>
                        {computedHourTag && !hasHourTagInLessonNo && (
                          <span className="ml-1.5 inline-block px-1.5 py-0.5 text-[10px] rounded bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-semibold">
                            {computedHourTag}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                        {record.unit}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <select
                          value={canonicalStatus}
                          onChange={(e) =>
                            onUpdateStatus(record.id, e.target.value as ProgressStatus)
                          }
                          aria-label={`${record.unit}のステータス`}
                          className={`px-1.5 py-0.5 text-[11px] font-medium rounded border cursor-pointer ${STATUS_BADGE_STYLES[canonicalStatus]}`}
                        >
                          {PROGRESS_STATUSES.map((st) => (
                            <option key={st} value={st} className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                              {PROGRESS_STATUS_META[st].shortLabel}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-pre-wrap min-w-[220px]">
                        {record.note || '—'}
                      </td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onRemoveRecord(record.id)}
                          aria-label="記録を削除"
                          className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-opacity cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
        </div>
      </details>
    </div>
  );
});
