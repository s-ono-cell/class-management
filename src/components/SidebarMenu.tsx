import React, { useEffect, useState } from 'react';
import { Archive,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Globe,
  ChevronRight,
  ExternalLink,
  FileText,
  UserRound,
  History,
  LayoutDashboard,
  Plus,
  Smile,
  Timer,
  CalendarDays,
  Megaphone,
  Trash2,
  X,
  Pencil,
} from 'lucide-react';
import { MENU_ICON_OPTIONS, ClassCheckboxGroup, getMenuIconOption } from '../lib/menuIcons';
import type { AdminView, StaffCategory } from '../types/admin';
import type { QuickLink, SubjectConfig, SubjectProgressRecord } from '../types/workspace';

export type ActiveNavTarget =
  | { type: 'workspace' }
  | { type: 'subject'; subjectId: string; targetClassName?: string }
  | { type: 'timer' }
  | { type: 'calendar' }
  | { type: 'announce' }
  | { type: 'archive' }
  | { type: 'today' };

export interface FiscalControl {
  viewFy: number;
  fyList: number[];
  currentFy: number;
  nextFy: number;
  onChange: (fy: number) => void;
  onCreateNext: () => void;
}

interface SidebarMenuProps {
  fiscal?: FiscalControl;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isSettingsMode: boolean;
  activeNav: ActiveNavTarget;
  onSelectWorkspace: () => void;
  onSelectSubject: (subjectId: string) => void;
  onSelectTimer: () => void;
  onSelectCalendar: () => void;
  onSelectAnnounce: () => void;
  onSelectArchive: () => void;
  subjects: SubjectConfig[];
  progressRecords: SubjectProgressRecord[];
  onAddSubject: (name: string, classesText: string, icon?: string) => string | null;
  onUpdateSubjectIcon: (subjectId: string, icon: string) => void;
  onMoveSubject: (subjectId: string, dir: -1 | 1) => void;
  onRemoveSubject: (subjectId: string) => void;
  quickLinks: QuickLink[];
  onAddQuickLink: (label: string, url: string, icon?: string) => void;
  onUpdateQuickLinkIcon: (id: string, icon: string) => void;
  onUpdateQuickLink: (id: string, label: string, url: string) => void;
  onRemoveQuickLink: (id: string) => void;
  onMoveQuickLink?: (id: string, dir: -1 | 1) => void;
  mode?: 'class' | 'admin';
  adminCategory?: string;
  adminCounts?: Record<string, number>;
  onSelectAdminCategory?: (category: string) => void;
  categories?: StaffCategory[];
  onAddCategory?: () => void;
  onUpdateCategory?: (id: string, patch: { name?: string; color?: string }) => void;
  onMoveCategory?: (id: string, dir: -1 | 1) => void;
  onRemoveCategory?: (id: string) => void;
  adminView?: AdminView;
  onSelectAdminView?: (view: Exclude<AdminView, 'board'>) => void;
}

const EMOJI_PATTERN = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{2600}-\u{27BF}]/u;

function extractCollapsedGlyph(text: string): { isEmoji: boolean; value: string } {
  const trimmed = text.trim();
  if (!trimmed) return { isEmoji: false, value: '•' };

  let graphemes: string[];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('ja', { granularity: 'grapheme' });
    graphemes = Array.from(segmenter.segment(trimmed), (s) => s.segment);
  } else {
    graphemes = Array.from(trimmed);
  }

  const emoji = graphemes.find((g) => EMOJI_PATTERN.test(g));
  if (emoji) {
    return { isEmoji: true, value: emoji };
  }
  return { isEmoji: false, value: graphemes[0] ?? '•' };
}

export const FAVICON_ICON = 'favicon';

/** ファビコンの取得元を優先順に返す（Google → サイト自身の favicon.ico → DuckDuckGo。Google系サービスは favicon.ico が共通の「G」になるため Google を先に試す） */
function faviconSources(url: string): string[] {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return [];
    return [
      `https://www.google.com/s2/favicons?domain_url=${encodeURIComponent(u.origin + u.pathname)}&sz=64`,
      `${u.origin}/favicon.ico`,
      `https://icons.duckduckgo.com/ip3/${u.hostname}.ico`,
    ];
  } catch {
    return [];
  }
}

/** Google Classroom はファビコンが共通の「G」になるため、専用の簡易アイコンを描く */
const isClassroomUrl = (url: string) => {
  try {
    return new URL(url).hostname === 'classroom.google.com';
  } catch {
    return false;
  }
};
function ClassroomIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="1.5" y="3" width="21" height="18" rx="2.5" fill="#0F9D58" />
      <rect x="1.5" y="17.5" width="21" height="3.5" rx="1.5" fill="#F4B400" />
      <circle cx="12" cy="9.5" r="2.6" fill="#fff" />
      <path d="M6.8 16.2c.6-2.4 2.6-3.6 5.2-3.6s4.6 1.2 5.2 3.6z" fill="#fff" />
    </svg>
  );
}

export function FaviconImg({ url, className }: { url: string; className?: string }) {
  const [idx, setIdx] = useState(0);
  const [prevUrl, setPrevUrl] = useState(url);
  if (prevUrl !== url) {
    setPrevUrl(url);
    setIdx(0);
  }
  if (isClassroomUrl(url)) return <ClassroomIcon className={className} />;
  const sources = faviconSources(url);
  const src = sources[idx];
  if (!src) return <Globe className={className} />;
  return (
    <img
      key={src}
      src={src}
      alt=""
      className={className}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setIdx((i) => i + 1)}
    />
  );
}

export function MenuIconPicker({
  value,
  onChange,
  allowFavicon = false,
}: {
  value: string;
  onChange: (iconId: string) => void;
  allowFavicon?: boolean;
}) {
  return (
    <div className="pt-1">
      <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-1">
        アイコン選択
      </div>
      <div className="grid grid-cols-6 gap-1">
        {MENU_ICON_OPTIONS.map(({ id, label, Icon, colorClass }) => {
          const isSelected = value === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              title={label}
              aria-label={label}
              aria-pressed={isSelected}
              className={`inline-flex items-center justify-center h-7 rounded border transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[#1A73E8] bg-[#E8F0FE] dark:bg-blue-950/70'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${colorClass}`} />
            </button>
          );
        })}
        {allowFavicon && (
          <button
            type="button"
            onClick={() => onChange(FAVICON_ICON)}
            title="サイトのファビコンを表示"
            aria-label="ファビコン"
            aria-pressed={value === FAVICON_ICON}
            className={`col-span-4 inline-flex items-center justify-center gap-1 h-7 rounded border text-[10px] font-medium transition-colors cursor-pointer ${
              value === FAVICON_ICON
                ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#1967D2] dark:bg-blue-950/70 dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Globe className="w-3 h-3" />
            ファビコン
          </button>
        )}
        <button
          type="button"
          onClick={() => onChange('')}
          title="アイコンなし（名前の先頭文字・絵文字を使用）"
          aria-label="アイコンなし（文字・絵文字）"
          aria-pressed={value === ''}
          className={`col-span-2 inline-flex items-center justify-center h-7 rounded border text-[10px] font-medium transition-colors cursor-pointer ${
            value === ''
              ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#1967D2] dark:bg-blue-950/70 dark:text-blue-300'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          文字
        </button>
      </div>
    </div>
  );
}

function CategoryEditRow({
  category,
  index,
  total,
  onUpdate,
  onMove,
  onRemove,
}: {
  category: StaffCategory;
  index: number;
  total: number;
  onUpdate?: (id: string, patch: { name?: string; color?: string }) => void;
  onMove?: (id: string, dir: -1 | 1) => void;
  onRemove?: (id: string) => void;
}) {
  const [name, setName] = useState(category.name);
  useEffect(() => setName(category.name), [category.name]);
  const commit = () => {
    if (name.trim() && name !== category.name) onUpdate?.(category.id, { name });
    else setName(category.name);
  };
  const arrow =
    'p-0.5 rounded text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-20 cursor-pointer';
  return (
    <li className="flex items-center gap-1">
      <input
        type="color"
        value={category.color}
        onChange={(e) => onUpdate?.(category.id, { color: e.target.value })}
        aria-label={`${category.name}の色`}
        className="w-5 h-5 shrink-0 rounded border-0 bg-transparent p-0 cursor-pointer"
      />
      <input
        value={name}
        maxLength={40}
        onChange={(e) => setName(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) (e.target as HTMLInputElement).blur();
        }}
        aria-label="カテゴリ名"
        className="flex-1 min-w-0 px-1.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <span className="flex flex-col shrink-0">
        <button type="button" disabled={index === 0} onClick={() => onMove?.(category.id, -1)} aria-label="上へ" className={arrow}>
          <ChevronUp className="w-3 h-3" />
        </button>
        <button type="button" disabled={index === total - 1} onClick={() => onMove?.(category.id, 1)} aria-label="下へ" className={arrow}>
          <ChevronDown className="w-3 h-3" />
        </button>
      </span>
      <button
        type="button"
        disabled={total <= 1}
        onClick={() => {
          if (window.confirm(`「${category.name}」を削除しますか？\n所属タスクは先頭のカテゴリに移動します。`)) onRemove?.(category.id);
        }}
        aria-label={`${category.name}を削除`}
        className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-20 shrink-0 cursor-pointer"
      >
        <X className="w-3 h-3" />
      </button>
    </li>
  );
}

export const SidebarMenu = React.memo(function SidebarMenu({
  fiscal,
  isCollapsed,
  onToggleCollapse,
  isSettingsMode,
  activeNav,
  onSelectWorkspace,
  onSelectSubject,
  onSelectTimer,
  onSelectCalendar,
  onSelectAnnounce,
  onSelectArchive,
  subjects,
  progressRecords,
  onAddSubject,
  onUpdateSubjectIcon,
  onMoveSubject,
  onRemoveSubject,
  quickLinks,
  onAddQuickLink,
  onUpdateQuickLinkIcon,
  onUpdateQuickLink,
  onRemoveQuickLink,
  onMoveQuickLink,
  mode = 'class',
  adminCategory = 'ALL',
  adminCounts = {},
  onSelectAdminCategory,
  categories = [],
  onAddCategory,
  onUpdateCategory,
  onMoveCategory,
  onRemoveCategory,
  adminView = 'board',
  onSelectAdminView,
}: SidebarMenuProps) {
  const isAdmin = mode === 'admin';
  const [isAddingSubject, setIsAddingSubject] = useState(false);
  const [newName, setNewName] = useState('');
  const [newClasses, setNewClasses] = useState<string[]>(['A', 'B', 'C', 'D', 'E', 'F']);
  const [newSubjectIcon, setNewSubjectIcon] = useState('book');

  const [isAddingLink, setIsAddingLink] = useState(false);
  const [editingQuickLinkId, setEditingQuickLinkId] = useState<string | null>(null);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [newLinkIcon, setNewLinkIcon] = useState('globe');

  const [editingIconTarget, setEditingIconTarget] = useState<string | null>(null);

  useEffect(() => {
    if (!isSettingsMode || isCollapsed) {
      setIsAddingSubject(false);
      setIsAddingLink(false);
      setEditingQuickLinkId(null);
      setEditingIconTarget(null);
    }
  }, [isSettingsMode, isCollapsed]);

  const handleSubjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const classesText = newClasses.join(', ');
    const createdId = onAddSubject(newName, classesText, newSubjectIcon);
    setNewName('');
    setNewClasses(['A', 'B', 'C', 'D', 'E', 'F']);
    setNewSubjectIcon('book');
    setIsAddingSubject(false);
    if (createdId) {
      onSelectSubject(createdId);
    }
  };

  const handleLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkLabel.trim() || !linkUrl.trim()) return;
    if (editingQuickLinkId) {
      onUpdateQuickLink(editingQuickLinkId, linkLabel, linkUrl);
      if (quickLinks.find((l) => l.id === editingQuickLinkId)?.icon !== newLinkIcon) {
        onUpdateQuickLinkIcon(editingQuickLinkId, newLinkIcon);
      }
    } else {
      onAddQuickLink(linkLabel, linkUrl, newLinkIcon);
    }
    setLinkLabel('');
    setLinkUrl('');
    setNewLinkIcon('globe');
    setEditingQuickLinkId(null);
    setIsAddingLink(false);
  };

  return (
    <aside
      aria-label="左カラムメニュー"
      className={`w-full shrink-0 bg-white dark:bg-slate-900 border-b lg:border-b-0 lg:border-r border-slate-200/90 dark:border-slate-800 pt-2 pb-3 flex flex-col justify-between app-scroll lg:min-h-0 lg:overflow-y-auto ${
        isCollapsed ? 'lg:w-[60px] px-2' : 'lg:w-[200px] px-2.5'
      }`}
    >
      <div className="flex flex-col gap-2">
        <nav aria-label="メインナビゲーション" className="space-y-1">
          <button
            type="button"
            onClick={isAdmin ? () => onSelectAdminCategory?.('ALL') : onSelectWorkspace}
            title={isAdmin ? 'トップ（全業務）' : 'トップ'}
            aria-label="トップ"
            className={`w-full flex items-center text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              isCollapsed ? 'justify-center px-0 py-1.5' : 'gap-2 px-2.5 py-1.5'
            } ${
              (isAdmin ? activeNav.type !== 'timer' && activeNav.type !== 'calendar' && activeNav.type !== 'today' && activeNav.type !== 'announce' && activeNav.type !== 'archive' && adminView === 'board' && adminCategory === 'ALL' : activeNav.type === 'workspace')
                ? 'bg-[#E8F0FE] text-[#1967D2] dark:bg-blue-950/70 dark:text-blue-300'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span>{isAdmin ? 'トップ（全業務）' : 'トップ'}</span>}
          </button>
        </nav>

        {!isAdmin && isSettingsMode && fiscal && !isCollapsed && (
          <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
            <div className="px-1 space-y-1.5">
              <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                表示する年度
                <select
                  value={fiscal.viewFy}
                  onChange={(e) => fiscal.onChange(Number(e.target.value))}
                  aria-label="表示する年度"
                  className="flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-1.5 py-1 text-xs font-normal"
                >
                  {fiscal.fyList.map((y) => (
                    <option key={y} value={y}>{y}年度{y === fiscal.currentFy ? '（今年度）' : ''}</option>
                  ))}
                </select>
              </label>
              {!fiscal.fyList.includes(fiscal.nextFy) && (
                <button
                  type="button"
                  onClick={fiscal.onCreateNext}
                  className="w-full rounded border border-dashed border-slate-300 dark:border-slate-600 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300 hover:border-blue-500 hover:text-blue-600 cursor-pointer"
                >
                  ＋ {fiscal.nextFy}年度を作る
                </button>
              )}
            </div>
          </div>
        )}

        {!isAdmin && (
        <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
          {!isCollapsed && (
            <div className="flex items-center justify-between px-2.5 py-1 mb-1.5 rounded-md bg-[#FEF7E0] dark:bg-amber-950/35 border border-[#FEEFC3]/80 dark:border-amber-900/50">
              <span className="text-[11px] font-semibold text-[#8F4E00] dark:text-amber-200">
                教科別 授業進捗
              </span>
              {isSettingsMode && (
                <button
                  type="button"
                  onClick={() => setIsAddingSubject((prev) => !prev)}
                  title="教科を追加"
                  aria-label="教科を追加"
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] font-medium rounded text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>追加</span>
                </button>
              )}
            </div>
          )}

          {!isCollapsed && isSettingsMode && isAddingSubject && (
            <form
              onSubmit={handleSubjectSubmit}
              className="mb-2.5 p-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 space-y-1.5"
            >
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="教科名 (例: 高1 現代文)"
                autoFocus
                required
                className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <ClassCheckboxGroup
                selectedClasses={newClasses}
                onChange={setNewClasses}
              />
              <MenuIconPicker value={newSubjectIcon} onChange={setNewSubjectIcon} />
              <div className="flex items-center justify-end gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingSubject(false);
                    setNewName('');
                    setNewClasses(['A', 'B', 'C', 'D', 'E', 'F']);
                  }}
                  className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-800 dark:text-slate-400 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-2.5 py-1 text-[11px] font-medium rounded bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                >
                  登録
                </button>
              </div>
            </form>
          )}

          {subjects.length === 0 ? (
            !isCollapsed && (
              <p className="px-2 py-2 text-xs text-slate-400 dark:text-slate-500">
                「追加」から担当教科を設定できます
              </p>
            )
          ) : (
            <ul className="space-y-1">
              {subjects.map((subject, subjIdx) => {
                const isSelected =
                  activeNav.type === 'subject' && activeNav.subjectId === subject.id;
                const recordCount = progressRecords.filter(
                  (r) => r.subjectId === subject.id
                ).length;
                const iconOpt = getMenuIconOption(subject.icon);
                const glyph = extractCollapsedGlyph(subject.name);
                const pickerKey = `subj:${subject.id}`;
                const isEditingIcon = editingIconTarget === pickerKey;

                return (
                  <li key={subject.id} className="space-y-1">
                    <div className="group flex items-center gap-1">
                      {!isCollapsed && isSettingsMode && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingIconTarget((prev) =>
                              prev === pickerKey ? null : pickerKey
                            )
                          }
                          title="アイコンを変更"
                          aria-label={`${subject.name}のアイコンを変更`}
                          className={`p-1 rounded border transition-colors shrink-0 cursor-pointer ${
                            isEditingIcon
                              ? 'border-[#1A73E8] bg-[#E8F0FE] dark:bg-blue-950/70'
                              : 'border-transparent hover:border-slate-200 dark:hover:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {iconOpt ? (
                            <iconOpt.Icon className={`w-3.5 h-3.5 ${iconOpt.colorClass}`} />
                          ) : (
                            <Smile className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onSelectSubject(subject.id)}
                        title={`${subject.name}（${recordCount}件）`}
                        aria-label={subject.name}
                        className={`flex-1 min-w-0 flex items-center text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          isCollapsed
                            ? 'justify-center px-0 py-2'
                            : 'justify-between gap-2 px-2 py-2'
                        } ${
                          isSelected
                            ? 'bg-[#E8F0FE] text-[#1967D2] dark:bg-blue-950/70 dark:text-blue-300'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {isCollapsed ? (
                          iconOpt ? (
                            <iconOpt.Icon className={`w-4 h-4 ${iconOpt.colorClass}`} />
                          ) : (
                            <span
                              className={
                                glyph.isEmoji
                                  ? 'text-base leading-none'
                                  : 'text-xs font-bold leading-none'
                              }
                            >
                              {glyph.value}
                            </span>
                          )
                        ) : (
                          <>
                            <span className="min-w-0 flex items-center gap-2">
                              {iconOpt && !isSettingsMode && (
                                <iconOpt.Icon
                                  className={`w-4 h-4 shrink-0 ${iconOpt.colorClass}`}
                                />
                              )}
                              {subject.color && (
                                <span
                                  className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: subject.color }}
                                  aria-hidden="true"
                                />
                              )}
                              <span className="truncate">{subject.name}</span>
                            </span>
                            <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                              {recordCount}
                            </span>
                          </>
                        )}
                      </button>

                      {!isCollapsed && isSettingsMode && (
                        <span className="flex flex-col shrink-0">
                          <button type="button" disabled={subjIdx === 0} onClick={() => onMoveSubject(subject.id, -1)} aria-label={`${subject.name}を上へ`} className="p-0.5 rounded text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-20 cursor-pointer">
                            <ChevronUp className="w-3 h-3" />
                          </button>
                          <button type="button" disabled={subjIdx === subjects.length - 1} onClick={() => onMoveSubject(subject.id, 1)} aria-label={`${subject.name}を下へ`} className="p-0.5 rounded text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-20 cursor-pointer">
                            <ChevronDown className="w-3 h-3" />
                          </button>
                        </span>
                      )}

                      {!isCollapsed && isSettingsMode && (
                        <button
                          type="button"
                          onClick={() => onRemoveSubject(subject.id)}
                          title={`${subject.name}を削除`}
                          aria-label={`${subject.name}を削除`}
                          className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1.5 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-opacity shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {!isCollapsed && isSettingsMode && isEditingIcon && (
                      <div className="p-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70">
                        <MenuIconPicker
                          value={subject.icon ?? ''}
                          onChange={(iconId) => {
                            onUpdateSubjectIcon(subject.id, iconId);
                            setEditingIconTarget(null);
                          }}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        )}

        {isAdmin && (
          <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
            {!isCollapsed && (
              <div className="flex items-center justify-between px-2.5 py-1 mb-1.5 rounded-md bg-[#FCE8E6] dark:bg-red-950/35 border border-[#F6AEA9]/80 dark:border-red-900/50">
                <span className="text-[11px] font-semibold text-[#C5221F] dark:text-red-200">校務カテゴリ</span>
                <span className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSelectAdminCategory?.('ALL')}
                  aria-pressed={activeNav.type !== 'timer' && activeNav.type !== 'calendar' && activeNav.type !== 'today' && activeNav.type !== 'announce' && activeNav.type !== 'archive' && adminView === 'board' && adminCategory === 'ALL'}
                  title="すべてのカテゴリのタスクを表示"
                  className={`px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer ${
                    activeNav.type !== 'timer' && activeNav.type !== 'calendar' && activeNav.type !== 'today' && activeNav.type !== 'announce' && activeNav.type !== 'archive' && adminView === 'board' && adminCategory === 'ALL'
                      ? 'bg-[#EA4335] text-white'
                      : 'text-[#C5221F] dark:text-red-200 hover:bg-white/70 dark:hover:bg-slate-800'
                  }`}
                >
                  すべて
                </button>
                {isSettingsMode && (
                  <button
                    type="button"
                    onClick={onAddCategory}
                    title="カテゴリを追加"
                    aria-label="カテゴリを追加"
                    className="inline-flex items-center px-1 py-0.5 text-[11px] font-medium rounded text-slate-600 dark:text-slate-300 hover:text-blue-600 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
                </span>
              </div>
            )}
            <ul className="space-y-1">
              {!isCollapsed && isSettingsMode
                ? categories.map((c, i) => (
                    <CategoryEditRow
                      key={c.id}
                      category={c}
                      index={i}
                      total={categories.length}
                      onUpdate={onUpdateCategory}
                      onMove={onMoveCategory}
                      onRemove={onRemoveCategory}
                    />
                  ))
                : categories.map((c) => {
                const selected = activeNav.type !== 'timer' && activeNav.type !== 'calendar' && activeNav.type !== 'today' && activeNav.type !== 'announce' && activeNav.type !== 'archive' && adminView === 'board' && adminCategory === c.name;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => onSelectAdminCategory?.(c.name)}
                      title={c.name}
                      className={`w-full flex items-center text-xs rounded-md transition-colors cursor-pointer ${
                        isCollapsed ? 'justify-center py-1.5' : 'gap-2 px-2.5 py-1.5 text-left'
                      } ${
                        selected
                          ? 'bg-[#E8F0FE] text-[#1967D2] dark:bg-blue-950/70 dark:text-blue-300'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                      {!isCollapsed && (
                        <>
                          <span className="flex-1 min-w-0 truncate">{c.name}</span>
                          <span className="text-[10px] tabular-nums text-slate-400">{adminCounts[c.name] ?? 0}</span>
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            <ul className="mt-1.5 space-y-0.5 border-t border-slate-100 dark:border-slate-800 pt-1.5">
              {([['notes', '提案・引き継ぎメモ', FileText], ['lastyear', '去年の今頃・毎年の予定', History], ['students', '生徒・保護者対応ログ', UserRound]] as const).map(([v, label, Icon]) => (
                <li key={v}>
                  <button
                    type="button"
                    onClick={() => onSelectAdminView?.(v)}
                    title={label}
                    className={`w-full flex items-center text-xs rounded-md transition-colors cursor-pointer ${isCollapsed ? 'justify-center py-1.5' : 'gap-2 px-2.5 py-1.5 text-left'} ${
                      activeNav.type !== 'timer' && activeNav.type !== 'calendar' && activeNav.type !== 'today' && activeNav.type !== 'announce' && activeNav.type !== 'archive' && adminView === v
                        ? 'bg-[#E8F0FE] text-[#1967D2] dark:bg-blue-950/70 dark:text-blue-300'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!isCollapsed && <span className="truncate">{label}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* クイックアクセス */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
          {!isCollapsed && (
            <div className="flex items-center justify-between px-2.5 py-1 mb-1.5 rounded-md bg-[#E6F4EA] dark:bg-emerald-950/35 border border-[#CEEAD6]/80 dark:border-emerald-900/50">
              <span className="text-[11px] font-semibold text-[#137333] dark:text-emerald-200">
                クイックアクセス
              </span>
              {isSettingsMode && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingQuickLinkId(null);
                    setLinkLabel('');
                    setLinkUrl('');
                    setNewLinkIcon('globe');
                    setIsAddingLink((prev) => !prev);
                  }}
                  title="リンクを追加"
                  aria-label="クイックリンクを追加"
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] font-medium rounded text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>追加</span>
                </button>
              )}
            </div>
          )}

          {!isCollapsed && isSettingsMode && isAddingLink && (
            <form
              onSubmit={handleLinkSubmit}
              className="mb-2.5 p-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 space-y-1.5"
            >
              <input
                type="text"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="表示名 (例: 授業スライド)"
                autoFocus
                required
                className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <input
                type="text"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="URL (https://...)"
                required
                className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <MenuIconPicker value={newLinkIcon} onChange={setNewLinkIcon} allowFavicon />
              <div className="flex items-center justify-end gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingLink(false);
                    setEditingQuickLinkId(null);
                    setLinkLabel('');
                    setLinkUrl('');
                    setNewLinkIcon('globe');
                  }}
                  className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-800 dark:text-slate-400 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-2.5 py-1 text-[11px] font-medium rounded bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                >
                  {editingQuickLinkId ? '保存' : '追加'}
                </button>
              </div>
            </form>
          )}

          {quickLinks.length === 0 ? (
            !isCollapsed && (
              <p className="px-2 py-2 text-xs text-slate-400 dark:text-slate-500">
                リンクがありません
              </p>
            )
          ) : (
            <ul className="space-y-1">
              {quickLinks.map((link, qIdx) => {
                const isFavicon = link.icon === FAVICON_ICON;
                const iconOpt = isFavicon ? undefined : getMenuIconOption(link.icon);
                const glyph = extractCollapsedGlyph(link.label);
                const pickerKey = `link:${link.id}`;
                const isEditingIcon = editingIconTarget === pickerKey;

                return (
                  <li key={link.id} className="space-y-1">
                    <div className="group flex items-center gap-1">
                      {!isCollapsed && isSettingsMode && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingIconTarget((prev) =>
                              prev === pickerKey ? null : pickerKey
                            )
                          }
                          title="アイコンを変更"
                          aria-label={`${link.label}のアイコンを変更`}
                          className={`p-1 rounded border transition-colors shrink-0 cursor-pointer ${
                            isEditingIcon
                              ? 'border-[#1A73E8] bg-[#E8F0FE] dark:bg-blue-950/70'
                              : 'border-transparent hover:border-slate-200 dark:hover:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {isFavicon ? (
                            <FaviconImg url={link.url} className="w-3.5 h-3.5" />
                          ) : iconOpt ? (
                            <iconOpt.Icon className={`w-3.5 h-3.5 ${iconOpt.colorClass}`} />
                          ) : (
                            <Smile className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </button>
                      )}

                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={link.label}
                        aria-label={link.label}
                        onClick={(e) => {
                          // 設定モードでは、リンクを開かずに編集フォームを表示
                          if (!isSettingsMode || isCollapsed) return;
                          e.preventDefault();
                          setEditingQuickLinkId(link.id);
                          setNewLinkIcon(link.icon ?? '');
                          setLinkLabel(link.label);
                          setLinkUrl(link.url);
                          setIsAddingLink(true);
                        }}
                        className={`flex-1 min-w-0 flex items-center text-xs font-medium rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-blue-400 transition-colors ${
                          isCollapsed
                            ? 'justify-center px-0 py-2'
                            : 'justify-between gap-2 px-2 py-1'
                        }`}
                      >
                        {isCollapsed ? (
                          isFavicon ? (
                            <FaviconImg url={link.url} className="w-4 h-4" />
                          ) : iconOpt ? (
                            <iconOpt.Icon className={`w-4 h-4 ${iconOpt.colorClass}`} />
                          ) : (
                            <span
                              className={
                                glyph.isEmoji
                                  ? 'text-base leading-none'
                                  : 'text-xs font-bold leading-none'
                              }
                            >
                              {glyph.value}
                            </span>
                          )
                        ) : (
                          <>
                            <span className="min-w-0 flex items-center gap-2">
                              {isFavicon && !isSettingsMode && (
                                <FaviconImg url={link.url} className="w-4 h-4 shrink-0" />
                              )}
                              {iconOpt && !isSettingsMode && (
                                <iconOpt.Icon
                                  className={`w-4 h-4 shrink-0 ${iconOpt.colorClass}`}
                                />
                              )}
                              <span className="truncate">{link.label}</span>
                            </span>
                            {isSettingsMode ? (
                              <Pencil className="w-3 h-3 shrink-0 opacity-60" />
                            ) : (
                              <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
                            )}
                          </>
                        )}
                      </a>

                      {!isCollapsed && isSettingsMode && onMoveQuickLink && (
                        <span className="flex flex-col shrink-0">
                          <button
                            type="button"
                            onClick={() => onMoveQuickLink(link.id, -1)}
                            disabled={qIdx === 0}
                            title="上へ"
                            aria-label={`${link.label}を上へ`}
                            className="p-0.5 rounded text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-20 disabled:hover:text-slate-400 cursor-pointer"
                          >
                            <ChevronUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onMoveQuickLink(link.id, 1)}
                            disabled={qIdx === quickLinks.length - 1}
                            title="下へ"
                            aria-label={`${link.label}を下へ`}
                            className="p-0.5 rounded text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-20 disabled:hover:text-slate-400 cursor-pointer"
                          >
                            <ChevronDown className="w-3 h-3" />
                          </button>
                        </span>
                      )}

                      {!isCollapsed && isSettingsMode && (
                        <button
                          type="button"
                          onClick={() => onRemoveQuickLink(link.id)}
                          title={`${link.label}を削除`}
                          aria-label={`${link.label}を削除`}
                          className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1.5 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-opacity shrink-0 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {!isCollapsed && isSettingsMode && isEditingIcon && (
                      <div className="p-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70">
                        <MenuIconPicker
                          allowFavicon
                          value={link.icon ?? ''}
                          onChange={(iconId) => {
                            onUpdateQuickLinkIcon(link.id, iconId);
                            setEditingIconTarget(null);
                          }}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* カレンダー・タイマー */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-2 space-y-0.5">
          <button
            type="button"
            onClick={onSelectCalendar}
            title="カレンダー"
            aria-label="カレンダー"
            className={`w-full flex items-center text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              isCollapsed ? 'justify-center px-0 py-1.5' : 'gap-2 px-2.5 py-1.5'
            } ${
              activeNav.type === 'calendar'
                ? 'bg-[#E8F0FE] text-[#1967D2] dark:bg-blue-950/70 dark:text-blue-300'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <CalendarDays className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span>カレンダー</span>}
          </button>
          <button
            type="button"
            onClick={onSelectAnnounce}
            title="Classroomお知らせ予約"
            aria-label="Classroomお知らせ予約"
            className={`w-full flex items-center text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              isCollapsed ? 'justify-center px-0 py-1.5' : 'gap-2 px-2.5 py-1.5'
            } ${
              activeNav.type === 'announce'
                ? 'bg-[#E8F0FE] text-[#1967D2] dark:bg-blue-950/70 dark:text-blue-300'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Megaphone className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span>お知らせ予約</span>}
          </button>
          <button
            type="button"
            onClick={onSelectArchive}
            title="アーカイブ"
            aria-label="アーカイブ"
            className={`w-full flex items-center text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              isCollapsed ? 'justify-center px-0 py-1.5' : 'gap-2 px-2.5 py-1.5'
            } ${
              activeNav.type === 'archive'
                ? 'bg-[#E8F0FE] text-[#1967D2] dark:bg-blue-950/70 dark:text-blue-300'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Archive className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span>アーカイブ</span>}
          </button>
          <button
            type="button"
            onClick={onSelectTimer}
            title="タイマー"
            aria-label="タイマー"
            className={`w-full flex items-center text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              isCollapsed ? 'justify-center px-0 py-1.5' : 'gap-2 px-2.5 py-1.5'
            } ${
              activeNav.type === 'timer'
                ? 'bg-[#E8F0FE] text-[#1967D2] dark:bg-blue-950/70 dark:text-blue-300'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Timer className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span>タイマー</span>}
          </button>
        </div>
      </div>

      <div
        className={`pt-3 mt-4 border-t border-slate-100 dark:border-slate-800 flex items-center ${
          isCollapsed ? 'justify-center' : 'justify-end'
        }`}
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? '左メニューを展開' : '左メニューを畳む'}
          title={isCollapsed ? '左メニューを展開' : '左メニューを畳む'}
          className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-slate-200 dark:border-slate-700 bg-[#F8F9FA] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-[#E8F0FE] hover:border-[#D2E3FC] hover:text-[#1967D2] dark:hover:bg-slate-700 transition-colors cursor-pointer"
        >
          {isCollapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <ChevronLeft className="w-4 h-4" />
          )}
        </button>
      </div>
    </aside>
  );
});
