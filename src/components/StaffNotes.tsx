import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { StaffNoteInput } from '../hooks/useStaffExtras';
import type { StaffNote, StaffNoteKind } from '../types/admin';

interface Props {
  notes: StaffNote[];
  onSave: (id: string | null, input: StaffNoteInput) => string | null;
  onRemove: (id: string) => void;
}

const KIND_LABEL: Record<StaffNoteKind, string> = { meeting: '提案メモ', handover: '引き継ぎメモ' };
const TEMPLATE: Record<StaffNoteKind, string> = {
  meeting: '■ 提案内容（何を・なぜ）\n\n■ 根拠・準備した資料\n\n■ 結果（採用 / 修正 / 見送り）と理由\n\n■ 次にやること（かんばんへ転記）\n',
  handover: '■ 概要\n\n■ 年間の流れ\n\n■ 注意点・過去のトラブル\n\n■ 関連資料・連絡先\n',
};
const cls = 'w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-sm';

export const StaffNotes = React.memo(function StaffNotes({ notes, onSave, onRemove }: Props) {
  const [filter, setFilter] = useState<'all' | StaffNoteKind>('all');
  const [selId, setSelId] = useState<string | null>(null); // null = 新規
  const [draft, setDraft] = useState<StaffNoteInput>({ kind: 'meeting', title: '', body: TEMPLATE.meeting, date: '' });

  const list = notes.filter((n) => filter === 'all' || n.kind === filter);
  const sel = notes.find((n) => n.id === selId) ?? null;

  useEffect(() => {
    if (sel) setDraft({ kind: sel.kind, title: sel.title, body: sel.body, date: sel.date });
    // 選択切替時のみ読み込み（編集中の内容を上書きしない）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selId]);

  const startNew = (kind: StaffNoteKind) => {
    setSelId(null);
    setDraft({ kind, title: '', body: TEMPLATE[kind], date: '' });
  };
  const save = () => {
    const id = onSave(selId, draft);
    if (id) setSelId(id);
  };
  const dirty = sel
    ? sel.title !== draft.title || sel.body !== draft.body || sel.date !== draft.date || sel.kind !== draft.kind
    : draft.title.trim() !== '';

  return (
    <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h2 className="text-sm font-bold">提案・引き継ぎメモ</h2>
        <div className="flex rounded-md bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
          {([['all', 'すべて'], ['meeting', '提案'], ['handover', '引き継ぎ']] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setFilter(id)}
              className={`px-2.5 py-1 rounded cursor-pointer ${filter === id ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex gap-2">
          {(['meeting', 'handover'] as const).map((k) => (
            <button key={k} type="button" onClick={() => startNew(k)}
              className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 cursor-pointer">
              <Plus className="w-3.5 h-3.5" />{KIND_LABEL[k]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[16rem_1fr] gap-3 lg:flex-1 lg:min-h-0">
        <ul className="app-scroll max-h-60 md:max-h-none overflow-y-auto space-y-1.5 md:min-h-0">
          {list.length === 0 && <li className="py-4 text-center text-xs text-slate-400">メモなし</li>}
          {list.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => setSelId(n.id)}
                className={`w-full rounded-md border px-2.5 py-2 text-left text-xs cursor-pointer ${
                  n.id === selId ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-950/40' : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}>
                <span className={`mr-1.5 rounded px-1.5 py-px text-[10px] font-semibold ${n.kind === 'meeting' ? 'bg-sky-100 text-sky-700' : 'bg-emerald-100 text-emerald-700'}`}>
                  {n.kind === 'meeting' ? '提案' : '引継'}
                </span>
                <span className="font-semibold">{n.title}</span>
                {n.date && <span className="block mt-0.5 text-[11px] text-slate-400">{n.date}</span>}
              </button>
            </li>
          ))}
        </ul>

        <div className="flex flex-col gap-2 min-h-[18rem] md:min-h-0">
          <div className="grid grid-cols-[1fr_8rem_9rem] gap-2">
            <input className={cls} placeholder="タイトル（例: 運営委員会 12/20 提案: ○○）" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            <select className={cls} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as StaffNoteKind })}>
              <option value="meeting">提案</option>
              <option value="handover">引き継ぎ</option>
            </select>
            <input type="date" className={cls} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
          </div>
          <textarea className={`${cls} flex-1 min-h-[12rem] resize-none font-mono leading-relaxed`} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
          <div className="flex items-center gap-2">
            {sel && (
              <button type="button" onClick={() => { if (window.confirm('このメモを削除しますか？')) { onRemove(sel.id); startNew(draft.kind); } }}
                className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1.5 text-xs text-red-600 cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" />削除
              </button>
            )}
            <button type="button" onClick={save} disabled={!draft.title.trim() || !dirty}
              className="ml-auto rounded bg-indigo-600 px-4 py-1.5 text-xs text-white disabled:opacity-40 cursor-pointer">
              {sel ? '保存' : '新規保存'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
});
