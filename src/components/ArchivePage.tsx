import { useEffect, useMemo, useState } from 'react';
import { Archive, Check, ClipboardCopy, Download } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { collection, limit, onSnapshot, query, where } from '../lib/firestore';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import { ARCHIVE_KIND_LABEL, fiscalYear, ymdOf, type ArchiveKind } from '../lib/archive';

interface Row {
  id: string;
  kind: ArchiveKind;
  text: string;
  meta: string;
  done: boolean;
  itemAt: string;
  fy: number;
  archivedAt: string;
}

const KINDS = Object.keys(ARCHIVE_KIND_LABEL) as ArchiveKind[];
const csvCell = (v: string) => `"${v.replace(/"/g, '""')}"`;

export function ArchivePage() {
  const { user, authReady } = useAuth();
  const uid = user?.uid ?? null;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [fy, setFy] = useState<number>(() => fiscalYear(ymdOf(Date.now())));
  const [kind, setKind] = useState<ArchiveKind | 'all'>('all');
  const [copied, setCopied] = useState(false);

  // 読み取り回数を抑えるため、開いたときに1回だけ取得する
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = `users/${uid}/archive`;
    let first = true;
    const unsub = onSnapshot(
      query(collection(db, path), where('ownerId', '==', uid), limit(5000)),
      (snap) => {
        if (!first) return;
        first = false;
        setRows(
          snap.docs
            .map((d) => {
              const x = d.data({ serverTimestamps: 'estimate' });
              const at = x.archivedAt && typeof x.archivedAt.toMillis === 'function' ? ymdOf(x.archivedAt.toMillis()) : '';
              return {
                id: d.id,
                kind: (KINDS.includes(x.kind) ? x.kind : 'todo') as ArchiveKind,
                text: String(x.text ?? ''),
                meta: String(x.meta ?? ''),
                done: x.done === true,
                itemAt: String(x.itemAt ?? ''),
                fy: typeof x.fy === 'number' ? x.fy : fiscalYear(String(x.itemAt ?? '')),
                archivedAt: at,
              };
            })
            .sort((a, b) => a.itemAt.localeCompare(b.itemAt))
        );
        setTimeout(() => unsub(), 0);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
    return () => unsub();
  }, [authReady, uid]);

  const years = useMemo(() => {
    const set = new Set<number>(rows?.map((r) => r.fy) ?? []);
    set.add(fiscalYear(ymdOf(Date.now())));
    return [...set].sort((a, b) => b - a);
  }, [rows]);

  const shown = useMemo(() => (rows ?? []).filter((r) => r.fy === fy && (kind === 'all' || r.kind === kind)), [rows, fy, kind]);
  const countOf = (k: ArchiveKind) => (rows ?? []).filter((r) => r.fy === fy && r.kind === k).length;

  const asText = () => {
    const out: string[] = [`# ${fy}年度 仕事の記録（4月〜翌3月）`];
    for (const k of KINDS) {
      const list = shown.filter((r) => r.kind === k);
      if (list.length === 0) continue;
      out.push('', `## ${ARCHIVE_KIND_LABEL[k]}（${list.length}件）`);
      for (const r of list) out.push(`- ${r.done ? '[済]' : '[未]'} ${r.itemAt} ${r.text}${r.meta ? `（${r.meta}）` : ''}`);
    }
    return out.join('\n');
  };

  const download = () => {
    const head = ['年度', '種類', '日付', '内容', '補足', '済み', '保存日'];
    const lines = [head.join(',')].concat(
      shown.map((r) => [String(r.fy), ARCHIVE_KIND_LABEL[r.kind], r.itemAt, r.text, r.meta, r.done ? '済' : '未', r.archivedAt].map(csvCell).join(','))
    );
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `archive_${fy}年度.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(asText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.alert('コピーできませんでした。CSVをダウンロードしてください。');
    }
  };

  const chip = (active: boolean) =>
    `px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${active ? 'bg-[#1A73E8] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'}`;

  return (
    <div className="max-w-4xl space-y-3 pt-1">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="inline-flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-50">
          <Archive className="w-5 h-5 text-slate-500" />アーカイブ
        </h2>
        <select
          value={fy}
          onChange={(e) => setFy(Number(e.target.value))}
          aria-label="年度"
          className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-sm"
        >
          {years.map((y) => (
            <option key={y} value={y}>{y}年度</option>
          ))}
        </select>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={copy} disabled={shown.length === 0} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer">
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
            {copied ? 'コピーしました' : '分析用テキストをコピー'}
          </button>
          <button type="button" onClick={download} disabled={shown.length === 0} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer">
            <Download className="w-3.5 h-3.5" />CSV
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={chip(kind === 'all')} onClick={() => setKind('all')}>
          すべて（{KINDS.reduce((n, k) => n + countOf(k), 0)}）
        </button>
        {KINDS.map((k) => (
          <button key={k} type="button" className={chip(kind === k)} onClick={() => setKind(k)}>
            {ARCHIVE_KIND_LABEL[k]}（{countOf(k)}）
          </button>
        ))}
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        削除したメモ・タスク・やること、完了した定型作業が自動で残ります（年度は4月始まり）。Gemini などに貼り付けて、仕事の傾向を分析できます。
      </p>

      <section className="rounded-md bg-white dark:bg-slate-900 ring-1 ring-slate-200 dark:ring-slate-800 shadow-sm">
        {rows === null ? (
          <p className="p-4 text-sm text-slate-400">読み込み中…</p>
        ) : shown.length === 0 ? (
          <p className="p-4 text-sm text-slate-400">この年度の記録はまだありません</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {[...shown].reverse().map((r) => (
              <li key={r.id} className="grid grid-cols-[5.5rem_6.5rem_minmax(0,1fr)] items-baseline gap-x-3 px-3 py-1.5">
                <span className="tabular-nums text-xs text-slate-400">{r.itemAt}</span>
                <span className="text-xs text-slate-500">{ARCHIVE_KIND_LABEL[r.kind]}</span>
                <span className={`min-w-0 ${r.done ? 'text-slate-500' : 'text-slate-900 dark:text-slate-100'}`}>
                  {r.text}
                  {r.meta && <span className="ml-2 text-xs text-slate-400">{r.meta}</span>}
                  {r.done && <span className="ml-2 text-xs text-emerald-600">済</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
