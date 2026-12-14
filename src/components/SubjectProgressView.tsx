import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Layers, Pencil, Plus, Trash2, X } from 'lucide-react';
import { ClassCheckboxGroup } from '../lib/menuIcons';
import type {
  ProgressStatus,
  SubjectConfig,
  SubjectProgressRecord,
  UnitPlanItem,
} from '../types/workspace';
import { SUBJECT_COLORS } from '../lib/subjectColors';
import { ProgressGrid, matchesPlan } from './ProgressGrid';
import { UnitDetail } from './UnitDetail';
import { UnitEditor } from './UnitEditor';

interface SubjectProgressViewProps {
  isSettingsMode: boolean;
  subject: SubjectConfig;
  records: SubjectProgressRecord[];
  targetClassName?: string;
  unitPlans: UnitPlanItem[];
  onAddClass: (subjectId: string, className: string) => void;
  onRemoveClass: (subjectId: string, className: string) => void;
  onUpdateSubjectName: (subjectId: string, name: string) => void;
  onUpdateSubjectColor: (subjectId: string, color: string) => void;
  onAddRecord: (
    subjectId: string,
    date: string,
    className: string,
    lessonNo: string,
    unit: string,
    status: ProgressStatus,
    note: string,
    nextAim?: string
  ) => void;
  onRemoveRecord: (recordId: string) => void;
  onUpdateRecord: (recordId: string, patch: { date: string; note: string; nextAim: string }) => void;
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
}

export const SubjectProgressView = React.memo(function SubjectProgressView({
  isSettingsMode,
  subject,
  records,
  targetClassName,
  unitPlans,
  onAddClass,
  onRemoveClass,
  onUpdateSubjectName,
  onUpdateSubjectColor,
  onAddRecord,
  onRemoveRecord,
  onUpdateRecord,
  onAddUnitPlanItem,
  onUpdateUnitPlanItem,
  onRemoveUnitPlanItem,
  onReorderUnitPlanItems,
}: SubjectProgressViewProps) {
  const [showClassForm, setShowClassForm] = useState(false);
  const [showUnitEditor, setShowUnitEditor] = useState(false);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [showSubjectEdit, setShowSubjectEdit] = useState(false);
  const [nameDraft, setNameDraft] = useState(subject.name);

  useEffect(() => {
    setShowClassForm(false);
    setShowUnitEditor(false);
    setSelectedUnitId(null);
    setShowSubjectEdit(false);
    setNameDraft(subject.name);
  }, [subject.id, subject.name]);

  useEffect(() => {
    if (!isSettingsMode) {
      setShowClassForm(false);
      setShowUnitEditor(false);
      setShowSubjectEdit(false);
    }
  }, [isSettingsMode]);

  const subjectUnitPlans = useMemo(
    () =>
      unitPlans
        .filter((u) => u.subjectId === subject.id)
        .sort((a, b) => a.order - b.order),
    [unitPlans, subject.id]
  );

  const subjectRecords = useMemo(
    () => records.filter((r) => r.subjectId === subject.id),
    [records, subject.id]
  );

  // グリッドに表示されない記録（単元またはクラスが一致しない）
  const orphanRecords = useMemo(
    () =>
      subjectRecords
        .filter(
          (r) =>
            !subject.classes.includes(r.className) ||
            !subjectUnitPlans.some((p) => matchesPlan(r, p))
        )
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [subjectRecords, subject.classes, subjectUnitPlans]
  );

  return (
    <div className="space-y-4">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#E8F0FE]/75 dark:bg-slate-800/60 border-b border-[#D2E3FC]/70 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#1A73E8]" style={subject.color ? { color: subject.color } : undefined} />
            <span>{subject.name}</span>
            {isSettingsMode && (
            <button
              type="button"
              onClick={() => setShowSubjectEdit((v) => !v)}
              aria-label="教科名・色を編集"
              title="教科名・色を編集"
              className="text-slate-400 hover:text-blue-600 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            )}
          </h2>
          {isSettingsMode && <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowUnitEditor((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{showUnitEditor ? '単元編集を閉じる' : '単元を編集'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowClassForm((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showClassForm ? '閉じる' : 'クラスを設定'}</span>
            </button>
          </div>}
        </div>

        <div className="p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">担当クラス:</span>
            {subject.classes.length === 0 ? (
              <span className="text-xs text-slate-400">未設定</span>
            ) : (
              subject.classes.map((cls) => (
                <span
                  key={cls}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <span>{cls}</span>
                  {isSettingsMode && (
                    <button
                      type="button"
                      onClick={() => onRemoveClass(subject.id, cls)}
                      aria-label={`${cls}を削除`}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))
            )}
          </div>

          {showSubjectEdit && (
            <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">教科名</label>
                <input
                  className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-sm"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      onUpdateSubjectName(subject.id, nameDraft);
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => onUpdateSubjectName(subject.id, nameDraft)}
                  disabled={!nameDraft.trim() || nameDraft.trim() === subject.name}
                  className="rounded bg-blue-600 px-3 py-1 text-xs text-white disabled:opacity-40 cursor-pointer"
                >
                  名前を保存
                </button>
                <span className="text-[11px] text-slate-400">時間割のコマも一緒に更新されます</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">色</span>
                {SUBJECT_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label}
                    aria-label={`色: ${c.label}`}
                    aria-pressed={subject.color === c.hex}
                    onClick={() => onUpdateSubjectColor(subject.id, c.hex)}
                    className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                      subject.color === c.hex ? 'border-slate-900 dark:border-white scale-110' : 'border-white dark:border-slate-700'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => onUpdateSubjectColor(subject.id, '')}
                  className="rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  色なし
                </button>
              </div>
            </div>
          )}

          {showClassForm && (
            <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <ClassCheckboxGroup
                selectedClasses={subject.classes}
                onChange={(nextClasses) => {
                  const cur = new Set(subject.classes);
                  const next = new Set(nextClasses);
                  for (const c of next) if (!cur.has(c)) onAddClass(subject.id, c);
                  for (const c of cur) if (!next.has(c)) onRemoveClass(subject.id, c);
                }}
              />
            </div>
          )}
        </div>
      </section>

      {showUnitEditor && (
        <UnitEditor
          subjectId={subject.id}
          unitPlans={subjectUnitPlans}
          onAdd={onAddUnitPlanItem}
          onUpdate={onUpdateUnitPlanItem}
          onRemove={onRemoveUnitPlanItem}
          onReorder={onReorderUnitPlanItems}
          onClose={() => setShowUnitEditor(false)}
        />
      )}

      <ProgressGrid
        subject={subject}
        unitPlans={subjectUnitPlans}
        records={subjectRecords}
        onAddRecord={onAddRecord}
        onRemoveRecord={onRemoveRecord}
        onUpdateRecord={onUpdateRecord}
        highlightClass={targetClassName}
        onSelectUnit={setSelectedUnitId}
      />

      {selectedUnitId && subjectUnitPlans.some((u) => u.id === selectedUnitId) && (
        <UnitDetail
          key={selectedUnitId}
          subject={subject}
          plan={subjectUnitPlans.find((u) => u.id === selectedUnitId)!}
          records={subjectRecords}
          onUpdate={onUpdateUnitPlanItem}
          onRemove={onRemoveUnitPlanItem}
          onAddRecord={onAddRecord}
          onRemoveRecord={onRemoveRecord}
          onClose={() => setSelectedUnitId(null)}
        />
      )}

      {orphanRecords.length > 0 && (
        <OrphanRecords
          subject={subject}
          unitPlans={subjectUnitPlans}
          orphans={orphanRecords}
          onAddRecord={onAddRecord}
          onRemoveRecord={onRemoveRecord}
        />
      )}
    </div>
  );
});

function OrphanRecords({
  subject,
  unitPlans,
  orphans,
  onAddRecord,
  onRemoveRecord,
}: {
  subject: SubjectConfig;
  unitPlans: UnitPlanItem[];
  orphans: SubjectProgressRecord[];
  onAddRecord: SubjectProgressViewProps['onAddRecord'];
  onRemoveRecord: (id: string) => void;
}) {
  const [cls, setCls] = useState<Record<string, string>>({});
  const [plan, setPlan] = useState<Record<string, string>>({});

  const move = (r: SubjectProgressRecord) => {
    const target = unitPlans.find((p) => p.id === plan[r.id]);
    const targetCls = cls[r.id] ?? (subject.classes.includes(r.className) ? r.className : '');
    if (!target || !targetCls) return;
    const lessonNo = `${target.lessonNo.trim()} (移行)`.trim();
    onAddRecord(subject.id, r.date, targetCls, lessonNo, target.unit, r.status, r.note);
    onRemoveRecord(r.id);
  };

  return (
    <section className="rounded-lg border border-amber-300 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 p-3 text-xs">
      <h3 className="font-semibold text-amber-800 dark:text-amber-200 mb-2">
        未分類の記録（{orphans.length}件）— 単元とクラスを選んで「移す」と、グリッドに入ります
      </h3>
      <ul className="space-y-1.5">
        {orphans.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums text-slate-600 dark:text-slate-300">{r.date}</span>
            <span className="text-slate-500">{r.className}</span>
            <span className="text-slate-700 dark:text-slate-200">{r.unit}</span>
            <span className="flex-1 min-w-[6rem] text-slate-500 break-all">{r.note}</span>
            <select
              value={cls[r.id] ?? (subject.classes.includes(r.className) ? r.className : '')}
              onChange={(e) => setCls((m) => ({ ...m, [r.id]: e.target.value }))}
              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-1 py-0.5"
              aria-label="移動先クラス"
            >
              <option value="">クラス</option>
              {subject.classes.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={plan[r.id] ?? ''}
              onChange={(e) => setPlan((m) => ({ ...m, [r.id]: e.target.value }))}
              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-1 py-0.5 max-w-[14rem]"
              aria-label="移動先単元"
            >
              <option value="">単元</option>
              {unitPlans.map((p) => (
                <option key={p.id} value={p.id}>{`${p.lessonNo} ${p.unit}`}</option>
              ))}
            </select>
            <button type="button" onClick={() => move(r)} className="rounded bg-blue-600 px-2 py-0.5 text-white cursor-pointer">移す</button>
            <button
              type="button"
              aria-label="削除"
              onClick={() => {
                if (window.confirm('この記録を削除しますか？')) onRemoveRecord(r.id);
              }}
              className="text-slate-400 hover:text-red-500 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
