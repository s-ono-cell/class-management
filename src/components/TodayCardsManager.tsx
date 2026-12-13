import { useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { MAX_CARD_LINKS, type TodayCard, type TodayCardInput } from '../hooks/useTodayCards';

const DAYS = ['日', '月', '火', '水', '木', '金', '土'];
const empty = (): TodayCardInput => ({ title: '', links: [{ label: '', url: '' }], weekdays: [], startDate: '', endDate: '', once: false });

function ruleText(c: TodayCard): string {
  const parts: string[] = [];
  parts.push(c.weekdays.length === 0 ? '毎日' : c.weekdays.map((d) => DAYS[d]).join('・'));
  if (c.startDate || c.endDate) parts.push(`${c.startDate || '〜'} 〜 ${c.endDate || ''}`);
  parts.push(c.once ? '完了で期間中は非表示' : '毎日リセット');
  return parts.join(' / ');
}

const inputCls =
  'rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs outline-none focus:border-blue-400';

function Editor({ initial, onSave, onCancel }: { initial: TodayCardInput; onSave: (v: TodayCardInput) => void; onCancel: () => void }) {
  const [v, setV] = useState<TodayCardInput>(initial);
  const toggleDay = (d: number) => setV((p) => ({ ...p, weekdays: p.weekdays.includes(d) ? p.weekdays.filter((x) => x !== d) : [...p.weekdays, d] }));
  const setLink = (i: number, patch: Partial<{ label: string; url: string }>) =>
    setV((p) => ({ ...p, links: p.links.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));
  return (
    <form
      className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 p-2.5 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.title.trim()) onSave(v);
      }}
    >
      <input className={`${inputCls} w-full`} placeholder="カードの名前（例: 出席簿の確認）" maxLength={80} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-[11px] text-slate-500 mr-1">曜日（未選択=毎日）</span>
        {DAYS.map((d, i) => (
          <button
            key={d}
            type="button"
            aria-pressed={v.weekdays.includes(i)}
            onClick={() => toggleDay(i)}
            className={`w-6 h-6 rounded-full text-[11px] cursor-pointer border ${
              v.weekdays.includes(i) ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
            }`}
          >
            {d}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
        期間
        <input type="date" className={inputCls} value={v.startDate} onChange={(e) => setV({ ...v, startDate: e.target.value })} aria-label="開始日" />
        〜
        <input type="date" className={inputCls} value={v.endDate} onChange={(e) => setV({ ...v, endDate: e.target.value })} aria-label="終了日" />
        <label className="flex items-center gap-1 cursor-pointer">
          <input type="checkbox" checked={v.once} onChange={(e) => setV({ ...v, once: e.target.checked })} />
          完了したら期間中は表示しない
        </label>
      </div>
      <div className="space-y-1">
        <p className="text-[11px] text-slate-500">
          リンク（URLの <code>{'{date}'}</code>=2026-12-13、<code>{'{date8}'}</code>=20261213 は、開くとき今日の日付に置き換わります）
        </p>
        {v.links.map((l, i) => (
          <div key={i} className="flex items-center gap-1">
            <input className={`${inputCls} w-32 shrink-0`} placeholder="表示名" maxLength={40} value={l.label} onChange={(e) => setLink(i, { label: e.target.value })} />
            <input className={`${inputCls} flex-1 min-w-0`} placeholder="https://..." value={l.url} onChange={(e) => setLink(i, { url: e.target.value })} />
            <button type="button" aria-label="リンクを削除" onClick={() => setV({ ...v, links: v.links.filter((_, j) => j !== i) })} className="p-1 text-slate-400 hover:text-red-500 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
        {v.links.length < MAX_CARD_LINKS && (
          <button type="button" onClick={() => setV({ ...v, links: [...v.links, { label: '', url: '' }] })} className="text-[11px] text-blue-600 dark:text-blue-300 hover:underline cursor-pointer">
            ＋リンクを追加
          </button>
        )}
      </div>
      <div className="flex gap-2">
        <button type="submit" className="rounded-md bg-blue-600 text-white text-xs px-3 py-1 cursor-pointer hover:bg-blue-700">
          保存
        </button>
        <button type="button" onClick={onCancel} className="rounded-md text-xs px-3 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
          キャンセル
        </button>
      </div>
    </form>
  );
}

interface Props {
  cards: TodayCard[];
  onSave: (id: string | null, v: TodayCardInput) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onReopen: (id: string) => void;
}

export function TodayCardsManager({ cards, onSave, onRemove, onMove, onReopen }: Props) {
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  return (
    <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-2.5 text-xs space-y-2">
      <p className="font-medium text-slate-600 dark:text-slate-300">定型カードの管理</p>
      <ul className="space-y-1.5">
        {cards.map((c, i) =>
          editing === c.id ? (
            <li key={c.id}>
              <Editor
                initial={{ title: c.title, links: c.links.length ? c.links : [{ label: '', url: '' }], weekdays: c.weekdays, startDate: c.startDate, endDate: c.endDate, once: c.once }}
                onSave={(v) => {
                  onSave(c.id, v);
                  setEditing(null);
                }}
                onCancel={() => setEditing(null)}
              />
            </li>
          ) : (
            <li key={c.id} className="flex items-center gap-1.5">
              <button type="button" aria-label="上へ" disabled={i === 0} onClick={() => onMove(c.id, -1)} className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button type="button" aria-label="下へ" disabled={i === cards.length - 1} onClick={() => onMove(c.id, 1)} className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="truncate text-slate-800 dark:text-slate-100">{c.title}</div>
                <div className="truncate text-[10px] text-slate-500">
                  {ruleText(c)}（リンク{c.links.length}）{c.doneDate && c.once ? ' ・完了済み' : ''}
                </div>
              </div>
              {c.doneDate && (
                <button type="button" aria-label="再表示" title="完了を取り消す" onClick={() => onReopen(c.id)} className="p-1 text-slate-500 hover:text-blue-600 cursor-pointer">
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              <button type="button" aria-label="編集" onClick={() => setEditing(c.id)} className="p-1 text-slate-500 hover:text-blue-600 cursor-pointer">
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="削除"
                onClick={() => {
                  if (window.confirm(`「${c.title}」を削除しますか？`)) onRemove(c.id);
                }}
                className="p-1 text-slate-500 hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          )
        )}
      </ul>
      {editing === 'new' ? (
        <Editor
          initial={empty()}
          onSave={(v) => {
            onSave(null, v);
            setEditing(null);
          }}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <button type="button" onClick={() => setEditing('new')} className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-300 hover:underline cursor-pointer">
          <Plus className="w-3.5 h-3.5" />
          カードを追加
        </button>
      )}
    </div>
  );
}
