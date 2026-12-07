import React, { useEffect, useMemo, useState } from 'react';
import { Edit2, Trash2, X } from 'lucide-react';
import type {
  ProgressStatus,
  SubjectConfig,
  SubjectProgressRecord,
  UnitPlanItem,
} from '../types/workspace';
import { matchesPlan } from './ProgressGrid';

interface UnitDetailProps {
  subject: SubjectConfig;
  plan: UnitPlanItem;
  records: SubjectProgressRecord[];
  onUpdate: (id: string, updates: Partial<UnitPlanItem>) => void;
  onRemove: (id: string) => void;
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
  onClose: () => void;
}

const ALL = '__ALL__';
const inputCls =
  'rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-sm';
const today = () => new Date().toISOString().slice(0, 10);

function shortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  return m && d ? `${Number(m)}/${Number(d)}` : iso;
}

export function UnitDetail({
  subject,
  plan,
  records,
  onUpdate,
  onRemove,
  onAddRecord,
  onRemoveRecord,
  onClose,
}: UnitDetailProps) {
  const [editing, setEditing] = useState(false);
  const [no, setNo] = useState(plan.lessonNo);
  const [title, setTitle] = useState(plan.unit);
  const [hours, setHours] = useState(plan.hours ?? '');
  const [desc, setDesc] = useState(plan.description ?? '');

  const [date, setDate] = useState(today());
  const [cls, setCls] = useState(ALL);
  const [note, setNote] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const unitRecords = useMemo(
    () =>
      records
        .filter((r) => matchesPlan(r, plan))
        .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt),
    [records, plan]
  );

  const save = () => {
    if (!title.trim()) return;
    // 記録は単元名/番号で単元と結びつくため、名前を変えたら記録も付け替える
    if (title.trim() !== plan.unit || no.trim() !== plan.lessonNo) {
      const counts = new Map<string, number>();
      for (const r of unitRecords) {
        const n = (counts.get(r.className) ?? 0) + 1;
        counts.set(r.className, n);
        onAddRecord(
          subject.id,
          r.date,
          r.className,
          `${no.trim()} (${n}回目)`.trim(),
          title.trim(),
          r.status,
          r.note
        );
        onRemoveRecord(r.id);
      }
    }
    onUpdate(plan.id, {
      lessonNo: no.trim(),
      unit: title.trim(),
      hours: hours.trim(),
      description: desc.trim(),
    });
    setEditing(false);
  };

  const addEntry = () => {
    const text = note.trim();
    if (!text) return;
    const targets = cls === ALL ? subject.classes : [cls];
    for (const c of targets) {
      const n = unitRecords.filter((r) => r.className === c).length + 1;
      onAddRecord(
        subject.id,
        date,
        c,
        `${plan.lessonNo.trim()} (${n}回目)`.trim(),
        plan.unit,
        '進行中',
        text
      );
    }
    setNote('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 overflow-y-auto"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-label={`${plan.lessonNo} ${plan.unit}`}
        className="w-full max-w-xl rounded-lg bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 my-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex-1 min-w-0">
            {editing ? (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input className={`${inputCls} w-24`} value={no} placeholder="単元1" onChange={(e) => setNo(e.target.value)} />
                  <input className={`${inputCls} flex-1`} value={title} placeholder="単元名" onChange={(e) => setTitle(e.target.value)} />
                  <input className={`${inputCls} w-24`} value={hours} placeholder="目安時間" onChange={(e) => setHours(e.target.value)} />
                </div>
                <textarea className={`${inputCls} w-full`} rows={3} value={desc} placeholder="単元の内容" onChange={(e) => setDesc(e.target.value)} />
                <div className="flex gap-2">
                  <button type="button" onClick={save} className="rounded bg-blue-600 px-3 py-1 text-xs text-white cursor-pointer">保存</button>
                  <button type="button" onClick={() => setEditing(false)} className="rounded border border-slate-300 dark:border-slate-700 px-3 py-1 text-xs cursor-pointer">取消</button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="text-sm text-slate-500">{plan.lessonNo}</span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{plan.unit}</h3>
                  {plan.hours && <span className="text-xs text-slate-500">目安 {plan.hours}時間</span>}
                </div>
                {plan.description && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 whitespace-pre-wrap">{plan.description}</p>
                )}
              </>
            )}
          </div>
          {!editing && (
            <>
              <button type="button" aria-label="編集" onClick={() => setEditing(true)} className="text-slate-400 hover:text-blue-600 cursor-pointer">
                <Edit2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="単元を削除"
                onClick={() => {
                  if (window.confirm(`単元「${plan.unit}」を削除しますか？（書き込んだ記録は残ります）`)) {
                    onRemove(plan.id);
                    onClose();
                  }
                }}
                className="text-slate-400 hover:text-red-500 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
          <button type="button" aria-label="閉じる" onClick={onClose} className="text-slate-400 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-3 space-y-3">
          <div className="flex flex-wrap gap-2">
            <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
            <select className={inputCls} value={cls} onChange={(e) => setCls(e.target.value)} aria-label="クラス">
              <option value={ALL}>全クラス</option>
              {subject.classes.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              autoFocus
              className={`${inputCls} flex-1 min-w-[10rem]`}
              value={note}
              placeholder="内容を書いて Enter（何回でも追加できます）"
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  addEntry();
                }
              }}
            />
            <button type="button" onClick={addEntry} className="rounded bg-blue-600 px-3 py-1 text-sm text-white cursor-pointer">追加</button>
          </div>

          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {unitRecords.map((r) => (
              <li key={r.id} className="group flex items-start gap-2 py-1.5 text-sm">
                <span className="w-12 shrink-0 tabular-nums font-semibold text-slate-700 dark:text-slate-200">{shortDate(r.date)}</span>
                <span className="shrink-0 rounded bg-slate-100 dark:bg-slate-800 px-1.5 text-xs text-slate-600 dark:text-slate-300">{r.className}</span>
                <span className="flex-1 whitespace-pre-wrap break-all text-slate-700 dark:text-slate-200">{r.note}</span>
                <button
                  type="button"
                  aria-label="記録を削除"
                  onClick={() => {
                    if (window.confirm(`${shortDate(r.date)} の記録を削除しますか？`)) onRemoveRecord(r.id);
                  }}
                  className="text-slate-300 hover:text-red-500 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
            {unitRecords.length === 0 && <li className="py-2 text-xs text-slate-400">まだ記録がありません。</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
