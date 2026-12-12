import React, { useState } from 'react';
import {
  BookOpen,
  Calculator,
  Calendar,
  ClipboardCheck,
  FileText,
  Flame,
  FlaskConical,
  FolderOpen,
  Globe,
  KeyRound,
  Laptop,
  FileSpreadsheet,
  Server,
  ShieldCheck,
  Wifi,
  Languages,
  Lightbulb,
  Mail,
  Music,
  Palette,
  PenLine,
  Presentation,
  Trophy,
  Users,
  Video,
  type LucideIcon,
} from 'lucide-react';

export interface MenuIconOption {
  id: string;
  label: string;
  Icon: LucideIcon;
  colorClass: string;
}

export const MENU_ICON_OPTIONS: MenuIconOption[] = [
  { id: 'book', label: '教科書・授業', Icon: BookOpen, colorClass: 'text-[#1A73E8] dark:text-blue-400' },
  { id: 'file', label: 'プリント・資料', Icon: FileText, colorClass: 'text-sky-600 dark:text-sky-400' },
  { id: 'presentation', label: '黒板・スライド', Icon: Presentation, colorClass: 'text-teal-600 dark:text-teal-400' },
  { id: 'clipboard', label: 'テスト・提出', Icon: ClipboardCheck, colorClass: 'text-[#188038] dark:text-emerald-400' },
  { id: 'folder', label: 'フォルダ・教材', Icon: FolderOpen, colorClass: 'text-amber-600 dark:text-amber-400' },
  { id: 'pen', label: '筆記・ノート', Icon: PenLine, colorClass: 'text-indigo-600 dark:text-indigo-400' },
  { id: 'globe', label: '調べ学習・Web', Icon: Globe, colorClass: 'text-cyan-600 dark:text-cyan-400' },
  { id: 'users', label: 'HR・グループ', Icon: Users, colorClass: 'text-violet-600 dark:text-violet-400' },
  { id: 'calculator', label: '数学・算数', Icon: Calculator, colorClass: 'text-blue-700 dark:text-blue-300' },
  { id: 'flask', label: '理科・実験', Icon: FlaskConical, colorClass: 'text-emerald-600 dark:text-emerald-400' },
  { id: 'languages', label: '国語・英語', Icon: Languages, colorClass: 'text-rose-600 dark:text-rose-400' },
  { id: 'music', label: '音楽', Icon: Music, colorClass: 'text-purple-600 dark:text-purple-400' },
  { id: 'palette', label: '美術・制作', Icon: Palette, colorClass: 'text-orange-600 dark:text-orange-400' },
  { id: 'trophy', label: '体育・行事', Icon: Trophy, colorClass: 'text-yellow-600 dark:text-yellow-400' },
  { id: 'lightbulb', label: '総合・探究', Icon: Lightbulb, colorClass: 'text-amber-500 dark:text-amber-300' },
  { id: 'video', label: '動画教材', Icon: Video, colorClass: 'text-red-600 dark:text-red-400' },
  { id: 'calendar', label: '予定・シラバス', Icon: Calendar, colorClass: 'text-green-600 dark:text-green-400' },
  { id: 'flame', label: 'Firebase・開発', Icon: Flame, colorClass: 'text-orange-500 dark:text-orange-400' },
  { id: 'wifi', label: '無線LAN・ネットワーク', Icon: Wifi, colorClass: 'text-sky-700 dark:text-sky-300' },
  { id: 'server', label: 'サーバ・機器', Icon: Server, colorClass: 'text-slate-600 dark:text-slate-300' },
  { id: 'laptop', label: '生徒端末', Icon: Laptop, colorClass: 'text-indigo-700 dark:text-indigo-300' },
  { id: 'key', label: 'アカウント・認証', Icon: KeyRound, colorClass: 'text-amber-700 dark:text-amber-300' },
  { id: 'sheet', label: '表・台帳', Icon: FileSpreadsheet, colorClass: 'text-green-700 dark:text-green-400' },
  { id: 'shield', label: 'セキュリティ', Icon: ShieldCheck, colorClass: 'text-emerald-700 dark:text-emerald-300' },
  { id: 'mail', label: '連絡・お便り', Icon: Mail, colorClass: 'text-pink-600 dark:text-pink-400' },
];

export const MENU_ICON_MAP: Record<string, MenuIconOption> = Object.fromEntries(
  MENU_ICON_OPTIONS.map((item) => [item.id, item])
);

export function getMenuIconOption(iconId?: string): MenuIconOption | null {
  if (!iconId) return null;
  return MENU_ICON_MAP[iconId] ?? null;
}

export const DEFAULT_SCHOOL_CLASSES = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export function ClassCheckboxGroup({
  selectedClasses,
  onChange,
}: {
  selectedClasses: string[];
  onChange: (classes: string[]) => void;
}) {
  const [customInput, setCustomInput] = useState('');

  const handleToggle = (cls: string) => {
    if (selectedClasses.includes(cls)) {
      onChange(selectedClasses.filter((c) => c !== cls));
    } else {
      onChange([...selectedClasses, cls]);
    }
  };

  const handleApplyPreset = (preset: 'junior' | 'senior' | 'clear') => {
    const customOnly = selectedClasses.filter((c) => !DEFAULT_SCHOOL_CLASSES.includes(c as any));
    if (preset === 'junior') {
      onChange(['A', 'B', 'C', 'D', ...customOnly]);
    } else if (preset === 'senior') {
      onChange(['A', 'B', 'C', 'D', 'E', 'F', ...customOnly]);
    } else {
      onChange([...customOnly]);
    }
  };

  const handleAddCustom = () => {
    const trimmed = customInput.trim();
    if (!trimmed || selectedClasses.includes(trimmed)) return;
    onChange([...selectedClasses, trimmed]);
    setCustomInput('');
  };

  return React.createElement(
    'div',
    { className: 'space-y-1.5' },
    React.createElement(
      'div',
      { className: 'flex flex-wrap items-center justify-between gap-1.5' },
      React.createElement(
        'div',
        { className: 'text-[10px] font-medium text-slate-500 dark:text-slate-400' },
        '担当クラス（A〜F組または選択授業名）'
      ),
      React.createElement(
        'div',
        { className: 'flex items-center gap-1' },
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () => handleApplyPreset('junior'),
            className:
              'px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer text-[10px]',
          },
          '中学 (A〜D)'
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () => handleApplyPreset('senior'),
            className:
              'px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer text-[10px]',
          },
          '高校 (A〜F)'
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () => handleApplyPreset('clear'),
            className:
              'px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer text-[10px]',
          },
          'クリア'
        )
      )
    ),
    React.createElement(
      'div',
      { className: 'flex flex-wrap gap-1.5' },
      DEFAULT_SCHOOL_CLASSES.map((cls) => {
        const checked = selectedClasses.includes(cls);
        return React.createElement(
          'label',
          {
            key: cls,
            className: `inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border cursor-pointer transition-colors ${
              checked
                ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#1967D2] dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
            }`,
          },
          React.createElement('input', {
            type: 'checkbox',
            checked,
            onChange: () => handleToggle(cls),
            className: 'sr-only',
          }),
          React.createElement('span', null, `${cls}組`)
        );
      })
    ),
    selectedClasses.filter((c) => !DEFAULT_SCHOOL_CLASSES.includes(c as any)).length > 0 &&
      React.createElement(
        'div',
        { className: 'flex flex-wrap gap-1 pt-1' },
        selectedClasses
          .filter((c) => !DEFAULT_SCHOOL_CLASSES.includes(c as any))
          .map((customCls) =>
            React.createElement(
              'span',
              {
                key: customCls,
                className:
                  'inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded border border-[#AECBFA] dark:border-blue-800 bg-[#E8F0FE] text-[#1967D2] dark:bg-blue-950/70 dark:text-blue-300',
              },
              React.createElement('span', null, customCls),
              React.createElement(
                'button',
                {
                  type: 'button',
                  onClick: () => onChange(selectedClasses.filter((c) => c !== customCls)),
                  className: 'text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer',
                },
                '×'
              )
            )
          )
      ),
    React.createElement(
      'div',
      { className: 'flex items-center gap-1.5 pt-1' },
      React.createElement('input', {
        type: 'text',
        value: customInput,
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => setCustomInput(e.target.value),
        placeholder: '選択授業・その他クラス名を追加 (例: 選択情報)',
        className:
          'flex-1 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100',
      }),
      React.createElement(
        'button',
        {
          type: 'button',
          onClick: handleAddCustom,
          className:
            'px-2.5 py-1 text-xs font-medium rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer',
        },
        '追加'
      )
    )
  );
}
