import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Pencil, Plus, Trash2, X } from 'lucide-react';
import { FAVICON_ICON, FaviconImg, MenuIconPicker } from './SidebarMenu';
import { getMenuIconOption } from '../lib/menuIcons';
import {
  type StaffLinkGroup,
  type StaffLink,
  type StaffLinkInput,
  type StaffTodo,
} from '../hooks/useStaffDesk';

interface Props {
  isSettingsMode: boolean;
  todos: StaffTodo[];
  links: StaffLink[];
  groups: StaffLinkGroup[];
  onAddGroup: (name: string) => void;
  onRenameGroup: (id: string, name: string) => void;
  onMoveGroup: (id: string, dir: -1 | 1) => void;
  onRemoveGroup: (id: string) => void;
  onAddTodo: (text: string) => void;
  onUpdateTodo: (id: string, patch: { text?: string; done?: boolean }) => void;
  onRemoveTodo: (id: string) => void;
  onClearDone: () => void;
  onSaveLink: (id: string | null, input: StaffLinkInput) => void;
  onRemoveLink: (id: string) => void;
  onMoveLink: (id: string, dir: -1 | 1) => void;
}

function TodoText({ text, done, onCommit }: { text: string; done: boolean; onCommit: (t: string) => void }) {
  const [draft, setDraft] = useState(text);
  useEffect(() => setDraft(text), [text]);
  const commit = () => {
    const n = draft.trim();
    if (!n) return setDraft(text);
    if (n !== text) onCommit(n);
  };
  return (
    <input
      value={draft}
      title={draft}
      maxLength={300}
      aria-label="やることを編集"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur();
        else if (e.key === 'Escape') {
          setDraft(text);
          e.currentTarget.blur();
        }
      }}
      className={`flex-1 min-w-0 truncate text-xs bg-transparent rounded px-1 py-0.5 -mx-1 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-blue-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none ${
        done ? 'line-through text-slate-400 dark:text-slate-500' : 'text-slate-800 dark:text-slate-100'
      }`}
    />
  );
}

const EMOJI_HEAD = /^\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*/u;
/** 「文字」アイコンのとき、ラベル先頭の絵文字はアイコン側に出す（本文から除く） */
const leadingEmoji = (l: StaffLink): string => (l.icon === '' ? (l.label.trim().match(EMOJI_HEAD)?.[0] ?? '') : '');
const shownLabel = (l: StaffLink): string => {
  const e = leadingEmoji(l);
  return e ? l.label.trim().slice(e.length).trim() || l.label : l.label;
};

function LinkIcon({ link }: { link: StaffLink }) {
  if (link.icon === FAVICON_ICON) return <FaviconImg url={link.url} className="w-3.5 h-3.5 shrink-0" />;
  const opt = getMenuIconOption(link.icon);
  if (opt) return <opt.Icon className={`w-3.5 h-3.5 shrink-0 ${opt.colorClass}`} />;
  // 「文字」: ラベルの先頭の1文字（絵文字も可。例:「🔥Firebase」）
  const first = leadingEmoji(link) || (Array.from(link.label.trim())[0] ?? '');
  return (
    <span className="w-3.5 shrink-0 text-center text-[11px] leading-none font-semibold text-slate-500" aria-hidden>
      {first}
    </span>
  );
}

function GroupHeader({
  name,
  isFirst,
  isLast,
  onRename,
  onMove,
  onRemove,
}: {
  name: string;
  isFirst: boolean;
  isLast: boolean;
  onRename: (n: string) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  const [draft, setDraft] = useState(name);
  useEffect(() => setDraft(name), [name]);
  const commit = () => {
    const n = draft.trim();
    if (!n || n === name) return setDraft(name);
    onRename(n);
  };
  const btn = 'p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 disabled:cursor-default cursor-pointer';
  return (
    <div className="flex items-center gap-0.5 mb-1 border-b border-slate-100 dark:border-slate-800 pb-0.5">
      <input
        value={draft}
        maxLength={40}
        aria-label="グループ名を編集"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur();
          else if (e.key === 'Escape') {
            setDraft(name);
            e.currentTarget.blur();
          }
        }}
        className="flex-1 min-w-0 text-[11px] font-semibold bg-transparent rounded px-1 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-blue-500 focus:outline-none text-slate-600 dark:text-slate-300"
      />
      <button type="button" disabled={isFirst} onClick={() => onMove(-1)} aria-label={`${name}を前へ`} className={btn}>
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>
      <button type="button" disabled={isLast} onClick={() => onMove(1)} aria-label={`${name}を後ろへ`} className={btn}>
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={onRemove} aria-label={`${name}を削除`} className={`${btn} hover:!text-rose-600`}>
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export const StaffDesk = React.memo(function StaffDesk({
  isSettingsMode,
  todos,
  links,
  groups: groupDocs,
  onAddGroup,
  onRenameGroup,
  onMoveGroup,
  onRemoveGroup,
  onAddTodo,
  onUpdateTodo,
  onRemoveTodo,
  onClearDone,
  onSaveLink,
  onRemoveLink,
  onMoveLink,
}: Props) {
  const [draft, setDraft] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [form, setForm] = useState<{ id: string | null; group: string; label: string; url: string; icon: string } | null>(null);

  const [newGroup, setNewGroup] = useState<string | null>(null);
  const groups = groupDocs.map((g) => g.name);
  links.forEach((l) => {
    if (!groups.includes(l.group)) groups.push(l.group);
  });
  const doneCount = todos.filter((t) => t.done).length;
  const shown = onlyOpen ? todos.filter((t) => !t.done) : todos;

  const submitTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onAddTodo(draft);
    setDraft('');
  };
  const submitLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !form.group.trim() || !form.label.trim() || !form.url.trim()) return;
    onSaveLink(form.id, form);
    setForm(null);
  };

  const panel = 'rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-0';
  const head = 'flex items-center gap-2 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 shrink-0';
  const inp =
    'px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2 lg:h-60 shrink-0">
      <section className={panel}>
        <div className={head}>
          <h2 className="text-sm font-bold text-[#EA4335]">やることリスト（校務）</h2>
          <span className="text-[11px] text-slate-400 tabular-nums">{todos.length - doneCount}件</span>
          <div className="ml-auto flex items-center gap-2 text-xs text-slate-500">
            <label className="flex items-center gap-1 cursor-pointer">
              <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} />
              未完了のみ
            </label>
            {doneCount > 0 && (
              <button type="button" onClick={onClearDone} className="hover:text-rose-600 cursor-pointer">
                完了を削除
              </button>
            )}
          </div>
        </div>
        <form onSubmit={submitTodo} className="px-3 py-1.5 shrink-0">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={300}
            placeholder="やることを追加（Enter）"
            aria-label="校務のやることを追加"
            className={`${inp} w-full`}
          />
        </form>
        <ul className="flex-1 min-h-0 overflow-y-auto px-3 pb-2">
          {shown.length === 0 && <li className="text-xs text-slate-400 py-2">なし</li>}
          {shown.map((t) => (
            <li key={t.id} className="group/t flex items-center gap-2 py-0.5">
              <input
                type="checkbox"
                checked={t.done}
                onChange={() => onUpdateTodo(t.id, { done: !t.done })}
                aria-label={`${t.text}を完了にする`}
                className="shrink-0 cursor-pointer"
              />
              <TodoText text={t.text} done={t.done} onCommit={(text) => onUpdateTodo(t.id, { text })} />
              <button
                type="button"
                onClick={() => onRemoveTodo(t.id)}
                aria-label={`${t.text}を削除`}
                className="opacity-0 group-hover/t:opacity-100 focus-visible:opacity-100 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className={panel}>
        <div className={head}>
          <h2 className="text-sm font-bold text-[#EA4335]">ファイル・資料</h2>
          {isSettingsMode && (
            <button
              type="button"
              onClick={() => setForm({ id: null, group: groups[0], label: '', url: '', icon: FAVICON_ICON })}
              aria-label="リンクを追加"
              className="p-0.5 rounded text-slate-500 hover:text-[#EA4335] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
          {isSettingsMode && (
            <button
              type="button"
              onClick={() => setNewGroup('')}
              className="ml-auto px-2 py-0.5 text-xs rounded border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              ＋グループ
            </button>
          )}
        </div>
        {isSettingsMode && newGroup !== null && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newGroup.trim()) onAddGroup(newGroup);
              setNewGroup(null);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 shrink-0"
          >
            <input
              value={newGroup}
              onChange={(e) => setNewGroup(e.target.value)}
              placeholder="グループ名（例: 校内LAN、アカウント）"
              aria-label="新しいグループ名"
              maxLength={40}
              autoFocus
              className={`${inp} flex-1`}
            />
            <button type="submit" className="px-2.5 py-1 text-xs font-medium rounded bg-[#EA4335] text-white cursor-pointer">
              追加
            </button>
            <button type="button" onClick={() => setNewGroup(null)} className="text-xs text-slate-500 cursor-pointer">
              取消
            </button>
          </form>
        )}
        {isSettingsMode && form && (
          <form onSubmit={submitLink} className="flex flex-wrap items-center gap-1.5 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 shrink-0">
            <select
              value={form.group}
              onChange={(e) => setForm({ ...form, group: e.target.value })}
              aria-label="グループ"
              className={`${inp} w-36`}
            >
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <input
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              placeholder="名前"
              aria-label="リンク名"
              maxLength={80}
              autoFocus
              className={`${inp} w-32`}
            />
            <input
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="URL（Googleドライブのファイル等）"
              aria-label="URL"
              className={`${inp} flex-1 min-w-[10rem]`}
            />
            <button type="submit" className="px-2.5 py-1 text-xs font-medium rounded bg-[#EA4335] text-white cursor-pointer">
              {form.id ? '更新' : '追加'}
            </button>
            <button type="button" onClick={() => setForm(null)} className="text-xs text-slate-500 cursor-pointer">
              取消
            </button>
            <div className="w-full">
              <MenuIconPicker value={form.icon} onChange={(icon) => setForm({ ...form, icon })} allowFavicon />
            </div>
          </form>
        )}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-3 content-start">
          {groups.map((g) => {
            const items = links.filter((l) => l.group === g);
            return (
              <div key={g} className="min-w-0">
                {isSettingsMode && groupDocs.find((d) => d.name === g) ? (
                  <GroupHeader
                    name={g}
                    isFirst={groupDocs[0]?.name === g}
                    isLast={groupDocs[groupDocs.length - 1]?.name === g}
                    onRename={(n) => onRenameGroup(groupDocs.find((d) => d.name === g)!.id, n)}
                    onMove={(dir) => onMoveGroup(groupDocs.find((d) => d.name === g)!.id, dir)}
                    onRemove={() => {
                      if (
                        window.confirm(
                          items.length > 0
                            ? `「${g}」と、中のリンク${items.length}件を削除します。よろしいですか？`
                            : `「${g}」を削除します。よろしいですか？`
                        )
                      )
                        onRemoveGroup(groupDocs.find((d) => d.name === g)!.id);
                    }}
                  />
                ) : (
                  <h3 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1 border-b border-slate-100 dark:border-slate-800 pb-0.5">
                    {g}
                  </h3>
                )}
                {items.length === 0 &&
                  (isSettingsMode ? (
                    <button
                      type="button"
                      onClick={() => setForm({ id: null, group: g, label: '', url: '', icon: FAVICON_ICON })}
                      className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      リンクを追加
                    </button>
                  ) : (
                    <p className="text-[11px] text-slate-400">未登録</p>
                  ))}
                <ul className="space-y-0.5">
                  {items.map((l, idx) => (
                    <li key={l.id} className="group/l flex items-center gap-1 min-w-0">
                      <a
                        href={l.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={l.label}
                        onClick={(e) => {
                          if (!isSettingsMode) return;
                          e.preventDefault();
                          setForm({ id: l.id, group: l.group, label: l.label, url: l.url, icon: l.icon });
                        }}
                        className="min-w-0 flex-1 inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 py-0.5"
                      >
                        <LinkIcon link={l} />
                        <span className="truncate">{shownLabel(l)}</span>
                        {isSettingsMode && <Pencil className="w-3 h-3 shrink-0 text-slate-400" />}
                      </a>
                      {isSettingsMode && (
                        <>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onMoveLink(l.id, -1)}
                            aria-label={`${l.label}を上へ`}
                            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 disabled:cursor-default cursor-pointer shrink-0"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === items.length - 1}
                            onClick={() => onMoveLink(l.id, 1)}
                            aria-label={`${l.label}を下へ`}
                            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 disabled:cursor-default cursor-pointer shrink-0"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {isSettingsMode && (
                        <button
                          type="button"
                          onClick={() => onRemoveLink(l.id)}
                          aria-label={`${l.label}を削除`}
                          className="text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                {isSettingsMode && items.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setForm({ id: null, group: g, label: '', url: '', icon: FAVICON_ICON })}
                    aria-label={`${g}にリンクを追加`}
                    className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-blue-600 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    追加
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
});
