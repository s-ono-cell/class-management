import React, { useMemo, useRef, useState } from 'react';
import { Pencil, Plus, Printer, X } from 'lucide-react';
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
    note: string,
    nextAim?: string
  ) => void;
  onRemoveRecord: (recordId: string) => void;
  onUpdateRecord: (recordId: string, patch: { date: string; note: string; nextAim: string }) => void;
  highlightClass?: string;
  onSelectUnit?: (planId: string) => void;
}

// 区切り日（考査など）として赤太字で強調する備考のキーワード
const MILESTONE_RE = /考査|期末|中間/;

function plannedHours(hours?: string): number {
  const m = hours?.match(/(\d+(?:\.\d+)?)/);
  const v = m ? Math.round(Number(m[1])) : 1;
  return Number.isFinite(v) && v > 0 ? v : 1;
}

export function matchesPlan(r: SubjectProgressRecord, p: UnitPlanItem): boolean {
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
  onUpdateRecord,
  highlightClass,
  onSelectUnit,
}: ProgressGridProps) {
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [nextAim, setNextAim] = useState('');
  // 既存の記録を編集中
  const [editRecId, setEditRecId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editAim, setEditAim] = useState('');
  const tableRef = useRef<HTMLDivElement>(null);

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
    setNextAim('');
    setEditRecId(null);
  };

  const startEdit = (r: SubjectProgressRecord) => {
    setEditingKey(null);
    setEditRecId(r.id);
    setEditDate(r.date);
    setEditNote(r.note);
    setEditAim(r.nextAim ?? '');
  };
  const saveEdit = () => {
    if (!editRecId) return;
    onUpdateRecord(editRecId, { date: editDate, note: editNote, nextAim: editAim });
    setEditRecId(null);
  };

  const submit = (plan: UnitPlanItem, cls: string) => {
    const existing = cellMap.get(`${plan.id}::${cls}`) ?? [];
    const nextHour = existing.length + 1;
    const lessonNo = `${plan.lessonNo.trim()} (${nextHour}回目)`.trim();
    const status: ProgressStatus = '進行中';
    onAddRecord(subject.id, date, cls, lessonNo, plan.unit, status, note.trim(), nextAim.trim());
    setEditingKey(null);
    setNote('');
    setNextAim('');
  };

  const handlePrint = () => {
    const html = tableRef.current?.innerHTML;
    if (!html) return;
    const w = window.open('', '_blank');
    if (!w) {
      window.alert('ポップアップがブロックされました。許可してから再度お試しください。');
      return;
    }
    const doc = w.document;
    doc.title = `${subject.name} 授業進度`;
    const style = doc.createElement('style');
    style.textContent =
      '@page{size:A4 landscape;margin:8mm}body{font-family:sans-serif;font-size:10px}' +
      'table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:2px 4px;vertical-align:top;text-align:left}' +
      'thead th{background:#dbeafe}button,input,svg{display:none!important}.text-red-600{color:#dc2626;font-weight:700}' +
      '.sticky{position:static}';
    doc.head.appendChild(style);
    const h = doc.createElement('h2');
    h.textContent = `${subject.name} 授業進度（${new Date().toLocaleDateString('ja-JP')}）`;
    h.style.fontSize = '14px';
    doc.body.appendChild(h);
    const wrap = doc.createElement('div');
    wrap.innerHTML = html;
    doc.body.appendChild(wrap);
    w.focus();
    w.print();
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
      <div className="flex justify-end px-2 py-1 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-xs text-slate-600 dark:text-slate-300 hover:border-blue-500 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>印刷</span>
        </button>
      </div>
      <div ref={tableRef} className="app-scroll overflow-auto max-h-[calc(100dvh-15rem)] min-h-[16rem]">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-blue-500 text-white">
              <th className="sticky left-0 top-0 z-30 bg-blue-500 px-2 py-1.5 text-left font-semibold min-w-[11rem]">
                項目
              </th>
              {subject.classes.map((cls) => (
                <th
                  key={cls}
                  className={`sticky top-0 z-20 px-2 py-1.5 font-semibold min-w-[9rem] ${
                    cls === highlightClass ? 'bg-blue-700' : 'bg-blue-500'
                  }`}
                >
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
                <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-900 px-2 py-1.5 text-left font-medium text-slate-700 dark:text-slate-200 min-w-[14rem] max-w-[22rem]">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">{plan.lessonNo}</span>
                    <button
                      type="button"
                      onClick={() => onSelectUnit?.(plan.id)}
                      title="クリックで詳細・編集・書き込み"
                      className="font-semibold text-left hover:text-blue-600 hover:underline cursor-pointer"
                    >
                      {plan.unit}
                    </button>
                    {plan.hours && (
                      <span className="ml-auto whitespace-nowrap rounded bg-slate-200/70 dark:bg-slate-700 px-1.5 text-[10px] font-normal text-slate-600 dark:text-slate-300">
                        目安 {plan.hours}時間
                      </span>
                    )}
                  </div>
                  {plan.description && (
                    <div className="mt-0.5 text-[10px] font-normal leading-snug text-slate-400 dark:text-slate-500 whitespace-pre-wrap">
                      {plan.description}
                    </div>
                  )}
                </th>
                {subject.classes.map((cls) => {
                  const key = `${plan.id}::${cls}`;
                  const list = cellMap.get(key) ?? [];

                  return (
                    <td
                      key={key}
                      className={`px-1.5 py-1 border-l border-slate-200 dark:border-slate-800 ${
                        list.length > 0
                          ? 'bg-sky-50/70 dark:bg-sky-950/20'
                          : ''
                      }`}
                    >
                      {list.map((r) =>
                        editRecId === r.id ? (
                          <div key={r.id} className="my-1 space-y-1">
                            <input
                              type="date"
                              value={editDate}
                              onChange={(e) => setEditDate(e.target.value)}
                              className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-1 py-0.5"
                            />
                            <label className="block text-[10px] font-semibold text-slate-500">進捗</label>
                            <input
                              autoFocus
                              type="text"
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                  e.preventDefault();
                                  saveEdit();
                                } else if (e.key === 'Escape') setEditRecId(null);
                              }}
                              className="w-full rounded border border-blue-400 bg-white dark:bg-slate-800 px-1 py-0.5"
                            />
                            <label className="block text-[10px] font-semibold text-indigo-600 dark:text-indigo-300">次回へ</label>
                            <input
                              type="text"
                              value={editAim}
                              onChange={(e) => setEditAim(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                  e.preventDefault();
                                  saveEdit();
                                } else if (e.key === 'Escape') setEditRecId(null);
                              }}
                              className="w-full rounded border border-indigo-300 bg-white dark:bg-slate-800 px-1 py-0.5"
                            />
                            <div className="flex gap-1">
                              <button type="button" onClick={saveEdit} className="rounded bg-blue-600 px-2 py-0.5 text-white cursor-pointer">
                                保存
                              </button>
                              <button type="button" onClick={() => setEditRecId(null)} className="rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 cursor-pointer">
                                キャンセル
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div key={r.id} className="group leading-snug mb-0.5">
                            <div className="flex items-start gap-1">
                              <span className="tabular-nums font-semibold text-slate-700 dark:text-slate-200">{shortDate(r.date)}</span>
                              <button
                                type="button"
                                onClick={() => startEdit(r)}
                                title="クリックで編集"
                                className={`flex-1 break-all text-left cursor-text hover:bg-slate-100 dark:hover:bg-slate-800 rounded ${
                                  MILESTONE_RE.test(r.note) ? 'text-red-600 dark:text-red-400 font-bold' : 'text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {r.note || <span className="text-slate-300">（進捗なし）</span>}
                              </button>
                              <button
                                type="button"
                                aria-label="記録を編集"
                                onClick={() => startEdit(r)}
                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-slate-400 hover:text-blue-600 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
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
                            {r.nextAim && (
                              <button
                                type="button"
                                onClick={() => startEdit(r)}
                                title="クリックで編集"
                                className="ml-8 block text-left text-[11px] text-indigo-600 dark:text-indigo-300 hover:underline cursor-text"
                              >
                                <span className="font-semibold">次回へ</span> {r.nextAim}
                              </button>
                            )}
                          </div>
                        )
                      )}

                      {editingKey === key ? (
                        <div className="mt-1 space-y-1">
                          <input
                            type="date"
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-1 py-0.5"
                          />
                          <label className="block text-[10px] font-semibold text-slate-500">進捗</label>
                          <input
                            autoFocus
                            type="text"
                            value={note}
                            placeholder="今日やったこと（Enterで確定）"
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
                          <label className="block text-[10px] font-semibold text-indigo-600 dark:text-indigo-300">次回へ</label>
                          <input
                            type="text"
                            value={nextAim}
                            placeholder="次回のねらい・目標（Enterで確定）"
                            onChange={(e) => setNextAim(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                e.preventDefault();
                                submit(plan, cls);
                              } else if (e.key === 'Escape') {
                                setEditingKey(null);
                              }
                            }}
                            className="w-full rounded border border-indigo-300 bg-white dark:bg-slate-800 px-1 py-0.5"
                          />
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
          <tfoot>
            <tr className="bg-slate-50 dark:bg-slate-800/60 font-semibold text-slate-700 dark:text-slate-200">
              <th className="sticky left-0 bottom-0 z-20 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 text-left">
                進捗
              </th>
              {subject.classes.map((cls) => {
                let planned = 0;
                let done = 0;
                for (const plan of unitPlans) {
                  planned += plan.hours ? plannedHours(plan.hours) : 0;
                  done += cellMap.get(`${plan.id}::${cls}`)?.length ?? 0;
                }
                const pct = planned > 0 ? Math.min(100, Math.round((done / planned) * 100)) : 0;
                return (
                  <td key={cls} className="sticky bottom-0 z-10 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 border-l border-slate-200 dark:border-slate-800">
                    <span className="tabular-nums">
                      実施{done}回 / 目安{planned}時間
                    </span>
                    <div className="mt-1 h-1.5 rounded bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                    </div>
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
