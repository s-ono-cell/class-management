import React, { useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, ChevronUp, Copy, Plus, Trash2 } from 'lucide-react';
import { useDebouncedMemo } from '../hooks/useDebouncedMemo';

function parseMemoLines(content: string): { title: string; bodyPreview: string } {
  const lines = content.split(/\r?\n/);
  const title = (lines[0] ?? '').trim() || '（無題）';
  const body = lines
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join(' ');
  return {
    title,
    bodyPreview: body || '—',
  };
}

interface MemoPaneProps {
  expandAll?: boolean;
  /** 保存先。校務は 'staffMemos'（赤系の見た目） */
  collectionName?: 'memos' | 'staffMemos';
  title?: string;
}

export const MemoPane = React.memo(function MemoPane({ expandAll = false, collectionName = 'memos', title = 'メモ' }: MemoPaneProps) {
  const isStaff = collectionName === 'staffMemos';
  const {
    memos,
    activeMemo,
    saveStatus,
    openMemo,
    closeMemo,
    addMemo,
    removeMemo,
    moveMemo,
    updateContent,
  } = useDebouncedMemo(collectionName);

  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const handleAddMemo = () => {
    addMemo();
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const handleOpenMemo = (id: string) => {
    openMemo(id);
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const handleCopy = async () => {
    if (!activeMemo?.content) return;
    await navigator.clipboard.writeText(activeMemo.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section
      aria-label={title}
      className="flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden h-full"
    >
      <div className={`flex flex-wrap items-center justify-between gap-2 px-3 py-1 border-b ${
          isStaff
            ? 'bg-[#FCE8E6]/70 dark:bg-rose-950/30 border-[#FAD2CF]/70 dark:border-rose-900/50'
            : 'bg-[#E8F0FE]/70 dark:bg-blue-950/30 border-[#D2E3FC]/70 dark:border-blue-900/50'
        }`}>
        <div className="flex items-center gap-2">
          <h2 className={`text-sm font-semibold ${isStaff ? 'text-[#EA4335] dark:text-rose-300' : 'text-[#1967D2] dark:text-blue-200'}`}>
            {title}
          </h2>
          <button
            type="button"
            onClick={handleAddMemo}
            aria-label="メモを追加"
            title="メモを追加"
            className={`inline-flex items-center justify-center w-6 h-6 rounded-md border bg-white dark:bg-slate-800 transition-colors cursor-pointer ${
              isStaff
                ? 'border-[#F6B8B2] dark:border-rose-800 text-[#EA4335] dark:text-rose-300 hover:bg-[#FCE8E6] dark:hover:bg-rose-900/40'
                : 'border-[#AECBFA] dark:border-blue-800 text-[#1A73E8] dark:text-blue-200 hover:bg-[#E8F0FE] dark:hover:bg-blue-900/60'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {activeMemo && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[#1967D2]/80 dark:text-blue-300/80">
              {saveStatus === 'saving' ? '保存中...' : '保存済み'}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#1A73E8] transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="w-3 h-3 text-emerald-600" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              <span>{copied ? 'コピー済' : 'コピー'}</span>
            </button>
            <button
              type="button"
              onClick={() => removeMemo(activeMemo.id)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-rose-600 hover:border-rose-300 dark:hover:text-rose-400 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>削除</span>
            </button>
          </div>
        )}
      </div>

      {activeMemo ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40">
            <button
              type="button"
              onClick={closeMemo}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1967D2] dark:text-blue-300 hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>一覧へ戻る</span>
            </button>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              1行目がタイトル・2行目以降が内容
            </span>
          </div>

          <textarea
            ref={textareaRef}
            value={activeMemo.content}
            onChange={(e) => updateContent(e.target.value)}
            placeholder={'1行目：タイトル\n2行目以降：メモ内容を入力...'}
            className={`flex-1 w-full p-4 text-xs leading-relaxed bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 resize-y focus:outline-none ${
              'min-h-[160px] max-h-[320px] lg:max-h-none lg:min-h-0 overflow-y-auto'
            }`}
          />
        </div>
      ) : (
        <div
          className={`flex-1 ${
            'min-h-[160px] max-h-[360px] lg:max-h-none lg:min-h-0 overflow-y-auto'
          }`}
        >
          {memos.length === 0 ? (
            <p className="text-xs text-slate-400 dark:text-slate-500 py-8 px-4 text-center">
              メモがありません（「＋」から追加）
            </p>
          ) : (
            <table className="w-full table-fixed border-collapse">
              <colgroup>
                <col className="w-[36%]" />
                <col />
                <col className="w-20" />
              </colgroup>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {memos.map((memo, idx) => {
                  const { title, bodyPreview } = parseMemoLines(memo.content);
                  return (
                    <tr
                      key={memo.id}
                      className="group hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-4 py-1 align-middle">
                        <button
                          type="button"
                          onClick={() => handleOpenMemo(memo.id)}
                          title={title}
                          className="w-full text-left truncate text-xs font-medium text-[#1967D2] dark:text-blue-300 hover:underline cursor-pointer block"
                        >
                          {title}
                        </button>
                      </td>
                      <td
                        onClick={() => handleOpenMemo(memo.id)}
                        title={bodyPreview}
                        className="px-3 py-1 align-middle truncate text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        {bodyPreview}
                      </td>
                      <td className="px-2 py-1 align-middle text-right">
                        <div className="inline-flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            onClick={() => moveMemo(memo.id, 'up')}
                            disabled={idx === 0}
                            aria-label="上へ移動"
                            title="上へ移動"
                            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveMemo(memo.id, 'down')}
                            disabled={idx === memos.length - 1}
                            aria-label="下へ移動"
                            title="下へ移動"
                            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeMemo(memo.id)}
                            aria-label="メモを削除"
                            title="削除"
                            className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
});
