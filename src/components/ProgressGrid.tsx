import React, { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type {
  ProgressStatus,
  SubjectConfig,
  SubjectProgressRecord,
  UnitPlanItem,
} from '../types/workspace';

interface ProgressGridProps {
  subject: SubjectConfig;
  unitPlans: UnitPlanItem[];
  records: SubjectProgressRecord[];
  onAddRecord: (
    subjectId: string,
    date: string,
    className: string,
    lessonNo: string,
    unit: string,
    status: ProgressStatus,
    note: string
  ) => void;
  onRemoveRecord: (recordId: string) => void;
}

const QUICK_NOTES = ['自習', '課題提出', '小テスト', '次回は教科書から'];

function plannedHours(hours?: string): number {
  const m = hours?.match(/(\d+(?:\.\d+)?)/);
  const v = m ? Math.round(Number(m[1])) : 1;
  return Number.isFinite(v) && v > 0 ? v : 1;
}

function matchesPlan(r: SubjectProgressRecord, p: UnitPlanItem): boolean {
  if (r.unit.trim().toLowerCase() === p.unit.trim().toLowerCase()) return true;
  const no = p.lessonNo.trim();
  const rNo = r.lessonNo.trim();
  return !!no && (rNo === no || rNo.startsWith(`${no} (`));
}

function shortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  return m && d ? `${Number(m)}/${Number(d)}` : iso;
}

const today = () => new Date().toISOString().slice(0, 10);

export function ProgressGrid({
  subject,
  unitPlans,
  records,
  onAddRecord,
  onRemoveRecord,
}: ProgressGridProps) {
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');

  const cellMap = useMemo(() => {
    const map = new Map<string, SubjectProgressRecord[]>();
    for (const plan of unitPlans) {
      for (const cls of subject.classes) {
        const list = records
          .filter((r) => r.className === cls && matchesPlan(r, plan))
          .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
        map.set(`${plan.id}::${cls}`, list);
      }
    }
    return map;
  }, [records, unitPlans, subject.classes]);

  const openEditor = (key: string) => {
    setEditingKey(key);
    setDate(today());
    setNote('');
  };

  const submit = (plan: UnitPlanItem, cls: string) => {
    const existing = cellMap.get(`${plan.id}::${cls}`) ?? [];
    const total = plannedHours(plan.hours);
    const nextHour = existing.length + 1;
    const lessonNo = `${plan.lessonNo.trim()} (${nextHour}/${total}時間目)`.trim();
    const status: ProgressStatus = nextHour >= total ? '単元完了' : '進行中';
    onAddRecord(subject.id, date, cls, lessonNo, plan.unit, status, note.trim());
    setEditingKey(null);
    setNote('');
  };

  if (unitPlans.length === 0 || subject.classes.length === 0) {
    return (
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-sm text-slate-500">
        進度グリッドを使うには、担当クラスと単元計画を登録してください（下の「詳細」内の「単元を追加」「シラバス読込」）。
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-2xs">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-blue-500 text-white">
              <th className="sticky left-0 z-10 bg-blue-500 px-2 py-1.5 text-left font-semibold min-w-[11rem]">
                項目
              </th>
              {subject.classes.map((cls) => (
                <th key={cls} className="px-2 py-1.5 font-semibold min-w-[9rem]">
                  {cls}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {unitPlans.map((plan) => (
              <tr
                key={plan.id}
                className="border-b border-slate-200 dark:border-slate-800 align-top"
              >
                <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-900 px-2 py-1.5 text-left font-medium text-slate-700 dark:text-slate-200">
                  <span className="text-slate-400 tabular-nums mr-1">{plan.lessonNo}</span>
                  {plan.unit}
                </th>
                {subject.classes.map((cls) => {
                  const key = `${plan.id}::${cls}`;
                  const list = cellMap.get(key) ?? [];
                  const total = plannedHours(plan.hours);
                  const done = list.length >= total;
                  return (
                    <td
                      key={key}
                      className={`px-1.5 py-1 border-l border-slate-200 dark:border-slate-800 ${
                        done
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/20'
                          : list.length > 0
                          ? 'bg-sky-50/70 dark:bg-sky-950/20'
                          : ''
                      }`}
                    >
                      {list.map((r) => (
                        <div key={r.id} className="group flex items-start gap-1 leading-snug">
                          <span className="tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                            {shortDate(r.date)}
                          </span>
                          <span className="flex-1 text-slate-600 dark:text-slate-300 break-all">
                            {r.note}
                          </span>
                          <button
                            type="button"
                            aria-label="記録を削除"
                            onClick={() => {
                              if (window.confirm(`${shortDate(r.date)} の記録を削除しますか？`)) {
                                onRemoveRecord(r.id);
                              }
                            }}
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-slate-400 hover:text-red-500 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}

                      {editingKey === key ? (
                        <div className="mt-1 space-y-1">
                          <input
                            type="date"
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-1 py-0.5"
                          />
                          <input
                            autoFocus
                            type="text"
                            value={note}
                            placeholder="ひとこと（Enterで確定）"
                            onChange={(e) => setNote(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                e.preventDefault();
                                submit(plan, cls);
                              } else if (e.key === 'Escape') {
                                setEditingKey(null);
                              }
                            }}
                            className="w-full rounded border border-blue-400 bg-white dark:bg-slate-800 px-1 py-0.5"
                          />
                          <div className="flex flex-wrap gap-1">
                            {QUICK_NOTES.map((q) => (
                              <button
                                key={q}
                                type="button"
                                onClick={() => setNote(q)}
                                className="rounded-full border border-slate-300 dark:border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-600 dark:text-slate-300 hover:border-blue-500 cursor-pointer"
                              >
                                {q}
                              </button>
                            ))}
                          </div>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => submit(plan, cls)}
                              className="rounded bg-blue-600 px-2 py-0.5 text-white cursor-pointer"
                            >
                              記録
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingKey(null)}
                              className="rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 cursor-pointer"
                            >
                              閉じる
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openEditor(key)}
                          aria-label={`${cls} ${plan.unit} に記録を追加`}
                          className="mt-0.5 inline-flex items-center gap-0.5 text-slate-400 hover:text-blue-600 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          {list.length === 0 && <span>記録</span>}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
