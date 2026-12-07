import React, { useMemo, useState } from 'react';
import { Check, Copy, RotateCcw, Trash2 } from 'lucide-react';
import {
  addLineNumbers,
  compactWhitespace,
  csvToTsv,
  removeBlankLines,
  toHalfWidthAscii,
  tsvToCsv,
} from '../lib/textTransforms';

export const TextFormatterTab = React.memo(function TextFormatterTab() {
  const [text, setText] = useState('');
  const [previousText, setPreviousText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const stats = useMemo(() => {
    const chars = text.length;
    const lines = text.length === 0 ? 0 : text.split(/\r?\n/).length;
    return { chars, lines };
  }, [text]);

  const applyTransform = (fn: (input: string) => string) => {
    setPreviousText(text);
    setText((prev) => fn(prev));
  };

  const handleUndo = () => {
    if (previousText === null) return;
    setText(previousText);
    setPreviousText(null);
  };

  const handleCopy = async () => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* 変換ボタン群 */}
      <div className="flex flex-wrap items-center gap-1.5 pb-3 border-b border-slate-200 dark:border-slate-800">
        {[
          { label: 'TSV → CSV', action: tsvToCsv },
          { label: 'CSV → TSV', action: csvToTsv },
          { label: '全角英数・空白 → 半角', action: toHalfWidthAscii },
          { label: '余分な空白・改行を整理', action: compactWhitespace },
          { label: '空行を削除', action: removeBlankLines },
          { label: '行番号を付与', action: addLineNumbers },
        ].map((btn) => (
          <button
            key={btn.label}
            type="button"
            onClick={() => applyTransform(btn.action)}
            disabled={!text}
            className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
          >
            {btn.label}
          </button>
        ))}
      </div>

      {/* ステータス＆操作バー */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span>文字数: {stats.chars}</span>
          <span aria-hidden="true">·</span>
          <span>行数: {stats.lines}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={previousText === null}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:border-slate-400 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>変換前に戻す</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPreviousText(text);
              setText('');
            }}
            disabled={!text}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:text-rose-600 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>クリア</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            disabled={!text}
            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'コピー済' : '結果をコピー'}</span>
          </button>
        </div>
      </div>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Excel・スプレッドシートからコピーした名簿データ、成績CSV、配布プリント原稿などを貼り付けて変換します..."
        className="w-full min-h-[360px] p-3 text-xs font-mono leading-relaxed rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 resize-y focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
    </div>
  );
});
