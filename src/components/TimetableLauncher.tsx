import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Plus, Trash2, X } from 'lucide-react';
import { FaviconImg } from './SidebarMenu';
import { findSubjectColor, hexToRgba } from '../lib/subjectColors';
import {
  WEEKDAYS,
  type BellSchedule,
  type SubjectConfig,
  type TimetableSlot,
  type Weekday,
  periodLabel,
} from '../types/workspace';

const WEEKDAY_BAND_STYLES: Record<Weekday, { band: string; count: string }> = {
  月: {
    band: 'bg-[#E8F0FE] dark:bg-blue-950/45 border-b border-[#D2E3FC] dark:border-blue-900/60 text-[#174EA6] dark:text-blue-200',
    count: 'text-[#1967D2]/80 dark:text-blue-300/80',
  },
  火: {
    band: 'bg-[#FCE8E6] dark:bg-rose-950/45 border-b border-[#FAD2CF] dark:border-rose-900/60 text-[#A50E0E] dark:text-rose-200',
    count: 'text-[#C5221F]/80 dark:text-rose-300/80',
  },
  水: {
    band: 'bg-[#FEF7E0] dark:bg-amber-950/45 border-b border-[#FEEFC3] dark:border-amber-900/60 text-[#8F4E00] dark:text-amber-200',
    count: 'text-[#B06000]/80 dark:text-amber-300/80',
  },
  木: {
    band: 'bg-[#E6F4EA] dark:bg-emerald-950/45 border-b border-[#CEEAD6] dark:border-emerald-900/60 text-[#137333] dark:text-emerald-200',
    count: 'text-[#188038]/80 dark:text-emerald-300/80',
  },
  金: {
    band: 'bg-[#E8F0FE] dark:bg-blue-950/45 border-b border-[#D2E3FC] dark:border-blue-900/60 text-[#174EA6] dark:text-blue-200',
    count: 'text-[#1967D2]/80 dark:text-blue-300/80',
  },
};

const JS_DAY_TO_WEEKDAY: Record<number, Weekday> = {
  1: '月',
  2: '火',
  3: '水',
  4: '木',
  5: '金',
};

function parseTimeToSeconds(hhmm: string): number | null {
  const parts = hhmm.split(':');
  if (parts.length !== 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 3600 + m * 60;
}

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface TimetableLauncherProps {
  isOpen: boolean;
  isSettingsMode: boolean;
  slots: TimetableSlot[];
  bellSchedules: BellSchedule[];
  activeScheduleId: string;
  subjects?: SubjectConfig[];
  onSelectSchedule: (scheduleId: string) => void;
  dayNotes?: Record<string, string>;
  onSetDayNote?: (day: string, text: string) => void;
  onAddSchedule: (name: string) => string | null;
  onRemoveSchedule: (scheduleId: string) => void;
  onUpdateSchedulePeriodTime: (
    scheduleId: string,
    period: number,
    field: 'start' | 'end',
    value: string
  ) => void;
  onAddSchedulePeriod: (scheduleId: string, asMorning?: boolean) => void;
  onRemoveSchedulePeriod: (scheduleId: string, period: number) => void;
  onAddSlot: (day: Weekday, period: number, subject: string) => void;
  onRemoveSlot: (slotId: string) => void;
  onAddLink: (slotId: string, label: string, url: string) => void;
  onUpdateLink: (slotId: string, linkId: string, label: string, url: string) => void;
  onRemoveLink: (slotId: string, linkId: string) => void;
  onSelectSubjectByName?: (subjectName: string) => void;
}

export const TimetableLauncher = React.memo(function TimetableLauncher({
  isOpen,
  isSettingsMode,
  slots,
  bellSchedules,
  activeScheduleId,
  subjects = [],
  onSelectSchedule,
  dayNotes = {},
  onSetDayNote,
  onAddSchedule,
  onRemoveSchedule,
  onUpdateSchedulePeriodTime,
  onAddSchedulePeriod,
  onRemoveSchedulePeriod,
  onAddSlot,
  onRemoveSlot,
  onAddLink,
  onUpdateLink,
  onRemoveLink,
  onSelectSubjectByName,
}: TimetableLauncherProps) {
  const [showSlotForm, setShowSlotForm] = useState(false);
  const [showScheduleEditor, setShowScheduleEditor] = useState(false);
  const [editingNoteDay, setEditingNoteDay] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [editingScheduleId, setEditingScheduleId] = useState(activeScheduleId);
  const [newScheduleName, setNewScheduleName] = useState('');

  const [newDay, setNewDay] = useState<Weekday>('月');
  const [newPeriod, setNewPeriod] = useState<number>(1);
  const [newSubject, setNewSubject] = useState('');

  const [addingLinkForSlot, setAddingLinkForSlot] = useState<string | null>(null);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);

  const [inlineSlotKey, setInlineSlotKey] = useState<string | null>(null);
  const [inlineSubject, setInlineSubject] = useState('');

  const [isCustomSlotSubject, setIsCustomSlotSubject] = useState(false);
  const [isCustomInlineSubject, setIsCustomInlineSubject] = useState(false);

  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    if (!isOpen) return;
    setNow(new Date());
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isSettingsMode) {
      setShowSlotForm(false);
      setShowScheduleEditor(false);
      setAddingLinkForSlot(null);
      setEditingLinkId(null);
      setInlineSlotKey(null);
    }
  }, [isSettingsMode]);

  useEffect(() => {
    setEditingScheduleId(activeScheduleId);
  }, [activeScheduleId]);

  const activeSchedule = useMemo(
    () => bellSchedules.find((s) => s.id === activeScheduleId) ?? bellSchedules[0] ?? null,
    [bellSchedules, activeScheduleId]
  );

  const editingSchedule = useMemo(
    () => bellSchedules.find((s) => s.id === editingScheduleId) ?? activeSchedule,
    [bellSchedules, editingScheduleId, activeSchedule]
  );

  const currentPeriodState = useMemo(() => {
    const weekday = JS_DAY_TO_WEEKDAY[now.getDay()] ?? null;
    if (!activeSchedule) {
      return { weekday, activePeriod: null as number | null, remainingSeconds: 0, start: '', end: '', nextPeriod: null as { period: number; start: string } | null };
    }
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

    let nextPeriod: { period: number; start: string } | null = null;
    let earliestNextSec = Infinity;

    for (const p of activeSchedule.periods) {
      const startSec = parseTimeToSeconds(p.start);
      const endSec = parseTimeToSeconds(p.end);
      if (startSec === null || endSec === null) continue;

      if (nowSec >= startSec && nowSec < endSec) {
        return {
          weekday,
          activePeriod: p.period,
          remainingSeconds: endSec - nowSec,
          start: p.start,
          end: p.end,
          nextPeriod: null,
        };
      }
      if (startSec > nowSec && startSec < earliestNextSec) {
        earliestNextSec = startSec;
        nextPeriod = { period: p.period, start: p.start };
      }
    }

    return {
      weekday,
      activePeriod: null as number | null,
      remainingSeconds: 0,
      start: '',
      end: '',
      nextPeriod,
    };
  }, [now, activeSchedule]);

  const periodTimeMap = useMemo(() => {
    const map: Record<number, { start: string; end: string }> = {};
    if (activeSchedule) {
      for (const p of activeSchedule.periods) {
        map[p.period] = { start: p.start, end: p.end };
      }
    }
    return map;
  }, [activeSchedule]);

  const maxPeriod = useMemo(() => {
    let max = 6;
    for (const slot of slots) {
      if (slot.period > max) max = slot.period;
    }
    if (activeSchedule) {
      for (const p of activeSchedule.periods) {
        if (p.period > max) max = p.period;
      }
    }
    return max;
  }, [slots, activeSchedule]);

  const hasMorning = useMemo(
    () => slots.some((s) => s.period === 0) || Boolean(activeSchedule?.periods.some((p) => p.period === 0)),
    [slots, activeSchedule]
  );
  const periods = useMemo(
    () => Array.from({ length: maxPeriod + (hasMorning ? 1 : 0) }, (_, i) => i + (hasMorning ? 0 : 1)),
    [maxPeriod, hasMorning]
  );

  const slotMapByDayAndPeriod = useMemo(() => {
    const map: Record<Weekday, Record<number, TimetableSlot[]>> = {
      月: {},
      火: {},
      水: {},
      木: {},
      金: {},
    };
    for (const slot of slots) {
      if (!map[slot.day][slot.period]) {
        map[slot.day][slot.period] = [];
      }
      map[slot.day][slot.period].push(slot);
    }
    return map;
  }, [slots]);

  const countByDay = useMemo(() => {
    const counts: Record<Weekday, number> = { 月: 0, 火: 0, 水: 0, 木: 0, 金: 0 };
    for (const slot of slots) {
      counts[slot.day] += 1;
    }
    return counts;
  }, [slots]);

  // 教科の色（コマの背景・左線に反映）
  const slotColorStyle = (slotSubject: string): React.CSSProperties | undefined => {
    const color = findSubjectColor(slotSubject, subjects);
    return color
      ? { backgroundColor: hexToRgba(color, 0.18), borderLeftColor: color, borderLeftWidth: 5 }
      : undefined;
  };

  const isFreeSlot = (name: string) =>
    !findSubjectColor(name, subjects) && !subjectClassOptions.includes(name);

  const subjectClassOptions = useMemo(() => {
    const list: string[] = [];
    for (const sub of subjects) {
      if (sub.classes.length === 0) {
        list.push(sub.name);
      } else {
        for (const cls of sub.classes) {
          list.push(`${sub.name}${cls}`);
        }
      }
    }
    return list;
  }, [subjects]);

  const handleAddSlotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim()) return;
    onAddSlot(newDay, newPeriod, newSubject);
    setNewSubject('');
    setShowSlotForm(false);
  };

  const handleAddScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newScheduleName.trim()) return;
    const createdId = onAddSchedule(newScheduleName);
    setNewScheduleName('');
    if (createdId) {
      setEditingScheduleId(createdId);
    }
  };

  const handleInlineSlotSubmit = (
    e: React.FormEvent,
    day: Weekday,
    period: number
  ) => {
    e.preventDefault();
    if (!inlineSubject.trim()) return;
    onAddSlot(day, period, inlineSubject);
    setInlineSubject('');
    setInlineSlotKey(null);
  };

  const handleAddLinkSubmit = (e: React.FormEvent, slotId: string) => {
    e.preventDefault();
    if (!linkLabel.trim() || !linkUrl.trim()) return;
    if (editingLinkId) {
      onUpdateLink(slotId, editingLinkId, linkLabel, linkUrl);
    } else {
      onAddLink(slotId, linkLabel, linkUrl);
    }
    setLinkLabel('');
    setLinkUrl('');
    setEditingLinkId(null);
    setAddingLinkForSlot(null);
  };

  if (!isOpen) return null;

  return (
    <section
      aria-label="時間割"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#E8F0FE]/70 dark:bg-slate-800/60 border-b border-[#D2E3FC]/70 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            時間割
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            全{slots.length}コマ
          </span>

          {/* 時間割モード切り替えボタン（通常・短縮・小テスト等） */}
          <div
            role="group"
            aria-label="時程モード切り替え"
            className="flex flex-wrap items-center gap-1 ml-1"
          >
            {bellSchedules.map((sched) => {
              const isSelected = sched.id === activeSchedule?.id;
              return (
                <button
                  key={sched.id}
                  type="button"
                  onClick={() => onSelectSchedule(sched.id)}
                  aria-pressed={isSelected}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? 'bg-[#1A73E8] text-white border-[#1A73E8] shadow-2xs'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#1A73E8] hover:text-[#1A73E8]'
                  }`}
                >
                  {sched.name}
                </button>
              );
            })}
          </div>
        </div>

        {isSettingsMode && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowScheduleEditor((prev) => !prev)}
              aria-expanded={showScheduleEditor}
              className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showScheduleEditor
                  ? 'bg-[#1A73E8] text-white border-[#1A73E8]'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>時程設定</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSlotForm((prev) => !prev)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>授業コマ追加</span>
            </button>
          </div>
        )}
      </div>

      <div className="p-2">
        {/* 時程（時間割の時間）設定パネル */}
        {isSettingsMode && showScheduleEditor && editingSchedule && (
          <div className="mb-4 p-3.5 rounded-md border border-[#D2E3FC] dark:border-blue-900/60 bg-slate-50/80 dark:bg-slate-800/50 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 mr-1">
                  編集対象:
                </span>
                {bellSchedules.map((sched) => (
                  <button
                    key={sched.id}
                    type="button"
                    onClick={() => setEditingScheduleId(sched.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
                      sched.id === editingSchedule.id
                        ? 'bg-[#E8F0FE] text-[#1967D2] border-[#AECBFA] dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {sched.name}
                  </button>
                ))}
                {bellSchedules.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveSchedule(editingSchedule.id)}
                    title={`${editingSchedule.name}を削除`}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>この時間割を削除</span>
                  </button>
                )}
              </div>

              <form onSubmit={handleAddScheduleSubmit} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newScheduleName}
                  onChange={(e) => setNewScheduleName(e.target.value)}
                  placeholder="新しい時間割名 (例: 行事)"
                  className="w-44 px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1A73E8]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-[#1A73E8] text-white hover:bg-[#1765CC] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>時間割追加</span>
                </button>
              </form>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
              {editingSchedule.periods.map((p) => (
                <div
                  key={p.period}
                  className="p-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold font-mono tabular-nums text-[#1A73E8] dark:text-blue-300">
                      {periodLabel(p.period)}
                    </span>
                    {editingSchedule.periods.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onRemoveSchedulePeriod(editingSchedule.id, p.period)}
                        title={`${periodLabel(p.period)}を削除`}
                        aria-label={`${periodLabel(p.period)}を削除`}
                        className="p-0.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <input
                      type="time"
                      value={p.start}
                      aria-label={`${periodLabel(p.period)}開始時刻`}
                      onChange={(e) =>
                        onUpdateSchedulePeriodTime(
                          editingSchedule.id,
                          p.period,
                          'start',
                          e.target.value
                        )
                      }
                      className="w-full min-w-0 px-1.5 py-1 text-[11px] font-mono tabular-nums rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                    <span className="text-[11px] text-slate-400 shrink-0">〜</span>
                    <input
                      type="time"
                      value={p.end}
                      aria-label={`${periodLabel(p.period)}終了時刻`}
                      onChange={(e) =>
                        onUpdateSchedulePeriodTime(
                          editingSchedule.id,
                          p.period,
                          'end',
                          e.target.value
                        )
                      }
                      className="w-full min-w-0 px-1.5 py-1 text-[11px] font-mono tabular-nums rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => onAddSchedulePeriod(editingSchedule.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#1A73E8] hover:text-[#1A73E8] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>時限を追加</span>
              </button>
              {slots.some((s) => s.period === 0) && (
                <button
                  type="button"
                  onClick={() => {
                    const morning = slots.filter((s) => s.period === 0);
                    if (window.confirm(`朝のコマ（${morning.length}件）をすべて削除しますか？`)) {
                      morning.forEach((s) => onRemoveSlot(s.id));
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>朝のコマをすべて削除</span>
                </button>
              )}
              {!slots.some((s) => s.period === 0) && !editingSchedule.periods.some((p) => p.period === 0) && (
                <button
                  type="button"
                  onClick={() => onAddSchedulePeriod(editingSchedule.id, true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#1A73E8] hover:text-[#1A73E8] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>朝（1限の前）を追加</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowScheduleEditor(false)}
                className="px-3 py-1 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                閉じる
              </button>
            </div>
          </div>
        )}

        {isSettingsMode && showSlotForm && (
          <form
            onSubmit={handleAddSlotSubmit}
            className="mb-4 p-3 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 flex flex-wrap items-center gap-2"
          >
            <select
              value={newDay}
              onChange={(e) => setNewDay(e.target.value as Weekday)}
              className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              {WEEKDAYS.map((day) => (
                <option key={day} value={day}>
                  {day}曜
                </option>
              ))}
            </select>

            <select
              value={newPeriod}
              onChange={(e) => setNewPeriod(Number(e.target.value))}
              className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 tabular-nums"
            >
              {periods.map((p) => (
                <option key={p} value={p}>
                  {p}限
                </option>
              ))}
            </select>

            {isCustomSlotSubject ? (
              <div className="flex-1 flex items-center gap-1.5 min-w-[200px]">
                <input
                  type="text"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="科目・クラス名 (例: 選択情報, HR)"
                  autoFocus
                  className="flex-1 px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomSlotSubject(false);
                    setNewSubject('');
                  }}
                  className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  一覧から選択
                </button>
              </div>
            ) : (
              <select
                value={newSubject}
                onChange={(e) => {
                  if (e.target.value === '__custom__') {
                    setIsCustomSlotSubject(true);
                    setNewSubject('');
                  } else {
                    setNewSubject(e.target.value);
                  }
                }}
                className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">登録された教科・クラスを選択...</option>
                {subjects.map((sub) => {
                  if (sub.classes.length === 0) {
                    return (
                      <option key={sub.id} value={sub.name}>
                        {sub.name}
                      </option>
                    );
                  }
                  return (
                    <optgroup key={sub.id} label={sub.name}>
                      {sub.classes.map((cls) => (
                        <option key={`${sub.id}-${cls}`} value={`${sub.name}${cls}`}>
                          {sub.name}{cls}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
                <option value="__custom__">自由入力（直接入力）...</option>
              </select>
            )}

            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              登録
            </button>
            <button
              type="button"
              onClick={() => setShowSlotForm(false)}
              className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
            >
              閉じる
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-2">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className={`flex flex-col rounded-md border bg-slate-50/90 dark:bg-slate-950/50 overflow-hidden ${
                currentPeriodState.weekday === day
                  ? 'border-2 border-[#1A73E8] dark:border-blue-400 shadow-md ring-2 ring-[#1A73E8]/20'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div
                className={`flex items-center justify-between px-2 py-1 ${WEEKDAY_BAND_STYLES[day].band}`}
              >
                <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold">
                  <span className="shrink-0">{day}曜日</span>
                  {currentPeriodState.weekday === day && (
                    <span className="shrink-0 rounded bg-[#1A73E8] px-1 py-px text-[10px] font-semibold text-white">今日</span>
                  )}
                  {editingNoteDay === day ? (
                    <input
                      autoFocus
                      value={noteDraft}
                      maxLength={30}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      onBlur={() => {
                        onSetDayNote?.(day, noteDraft);
                        setEditingNoteDay(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur();
                        else if (e.key === 'Escape') {
                          setNoteDraft(dayNotes[day] ?? '');
                          setEditingNoteDay(null);
                        }
                      }}
                      placeholder="例: 放送礼拝"
                      className="min-w-0 flex-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-1 py-px text-xs font-medium text-slate-900 dark:text-slate-100"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (!onSetDayNote) return;
                        setNoteDraft(dayNotes[day] ?? '');
                        setEditingNoteDay(day);
                      }}
                      title="クリックでメモを入力（例: 放送礼拝）"
                      className={`min-w-0 truncate text-left cursor-text rounded px-1 ${
                        dayNotes[day] ? 'font-bold' : 'font-normal opacity-40 hover:opacity-100'
                      }`}
                    >
                      {dayNotes[day] || '＋メモ'}
                    </button>
                  )}
                </span>
                <span className={`text-[11px] tabular-nums ${WEEKDAY_BAND_STYLES[day].count}`}>
                  {countByDay[day]}コマ
                </span>
              </div>

              <div className="flex flex-col gap-1 p-1.5">
                {periods.flatMap((period) => {
                  const cellOut = ((): React.ReactNode => {
                  const periodSlots = slotMapByDayAndPeriod[day][period] ?? [];
                  const cellKey = `${day}-${period}`;
                  const isCurrentCellActive =
                    currentPeriodState.weekday === day &&
                    currentPeriodState.activePeriod === period;
                  const timeInfo = periodTimeMap[period];
                  const timeLabel = timeInfo ? `${timeInfo.start}〜${timeInfo.end}` : undefined;

                  if (periodSlots.length === 0) {
                    const isEditingThis = inlineSlotKey === cellKey;
                    return (
                      <div
                        key={cellKey}
                        title={timeLabel}
                        className={`group/empty min-h-[44px] flex flex-col rounded-md p-1.5 transition-colors ${
                          isCurrentCellActive
                            ? 'border border-[#1A73E8] bg-[#E8F0FE]/90 dark:bg-blue-950/55 dark:border-blue-400 ring-2 ring-[#1A73E8]/25'
                            : 'border border-dashed border-slate-200 dark:border-slate-800 bg-slate-100/50 dark:bg-slate-900/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5 min-h-[20px] mb-0.5">
                          <div
                            className={`text-xs font-mono tabular-nums truncate ${
                              isCurrentCellActive
                                ? 'font-bold text-[#1967D2] dark:text-blue-200'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {periodLabel(period)}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {isCurrentCellActive && (
                              <span className="px-1.5 py-0.5 rounded bg-[#1A73E8] text-white text-[10px] font-mono font-bold tabular-nums">
                                残り {formatCountdown(currentPeriodState.remainingSeconds)}
                              </span>
                            )}

                            {isSettingsMode && (
                              <button
                                type="button"
                                onClick={() => {
                                  setInlineSlotKey((prev) =>
                                    prev === cellKey ? null : cellKey
                                  );
                                  setInlineSubject('');
                                  setIsCustomInlineSubject(false);
                                }}
                                title="このコマに授業・予定を追加"
                                aria-label={`${day}曜${periodLabel(period)}に授業を追加`}
                                className="opacity-0 group-hover/empty:opacity-100 focus-visible:opacity-100 p-1 rounded text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-opacity cursor-pointer shrink-0"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {isSettingsMode && isEditingThis ? (
                          <form
                            onSubmit={(e) => handleInlineSlotSubmit(e, day, period)}
                            className="flex flex-col gap-1 mt-auto pt-1"
                          >
                            {isCustomInlineSubject ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={inlineSubject}
                                  onChange={(e) => setInlineSubject(e.target.value)}
                                  placeholder="タイトル（会議・行事など自由入力）"
                                  autoFocus
                                  className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsCustomInlineSubject(false);
                                    setInlineSubject('');
                                  }}
                                  className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
                                >
                                  教科から選ぶ
                                </button>
                              </div>
                            ) : (
                              <select
                                value={inlineSubject}
                                onChange={(e) => {
                                  if (e.target.value === '__custom__') {
                                    setIsCustomInlineSubject(true);
                                    setInlineSubject('');
                                  } else {
                                    setInlineSubject(e.target.value);
                                  }
                                }}
                                autoFocus
                                className="w-full px-1.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                              >
                                <option value="">教科・クラスを選択...</option>
                                {subjects.map((sub) => {
                                  if (sub.classes.length === 0) {
                                    return (
                                      <option key={sub.id} value={sub.name}>
                                        {sub.name}
                                      </option>
                                    );
                                  }
                                  return (
                                    <optgroup key={sub.id} label={sub.name}>
                                      {sub.classes.map((cls) => (
                                        <option key={`${sub.id}-${cls}`} value={`${sub.name}${cls}`}>
                                          {sub.name}{cls}
                                        </option>
                                      ))}
                                    </optgroup>
                                  );
                                })}
                                <option value="__custom__">自由入力（会議・行事など）...</option>
                              </select>
                            )}
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setInlineSlotKey(null);
                                  setInlineSubject('');
                                  setIsCustomInlineSubject(false);
                                }}
                                className="px-2 py-0.5 text-[10px] text-slate-500 hover:text-slate-700 dark:text-slate-400 cursor-pointer"
                              >
                                取消
                              </button>
                              <button
                                type="submit"
                                className="px-2.5 py-0.5 text-[11px] font-medium rounded bg-blue-600 text-white hover:bg-blue-700 shrink-0 cursor-pointer"
                              >
                                追加
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="flex-1 min-h-[36px]" />
                        )}
                      </div>
                    );
                  }

                  return periodSlots.map((slot) => (
                    <div
                      key={slot.id}
                      title={timeLabel}
                      style={isFreeSlot(slot.subject) ? { borderLeftColor: '#F59E0B', borderLeftWidth: 5 } : slotColorStyle(slot.subject)}
                      onClick={(e) => {
                        if (isFreeSlot(slot.subject) || !onSelectSubjectByName) return;
                        if ((e.target as HTMLElement).closest('a,button,input,textarea,select')) return;
                        onSelectSubjectByName(slot.subject);
                      }}
                      className={`group/card min-h-[44px] flex flex-col rounded-md border p-1.5 transition-colors ${
                        isFreeSlot(slot.subject) ? '' : 'cursor-pointer'
                      } ${
                        isCurrentCellActive
                          ? 'border-[#1A73E8] bg-[#E8F0FE]/90 dark:bg-blue-950/60 dark:border-blue-400 ring-2 ring-[#1A73E8]/25'
                          : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 min-h-[20px] mb-0.5">
                        {isFreeSlot(slot.subject) ? (
                          <div
                            className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug truncate"
                            title={timeLabel ? `${slot.subject} (${timeLabel})` : slot.subject}
                          >
                            <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400 mr-1.5">
                              {periodLabel(slot.period)}
                            </span>
                            <span>{slot.subject}</span>
                          </div>
                        ) : (
                        <div
                            role="button"
                            tabIndex={0}
                            onClick={() => {
                              if (onSelectSubjectByName) {
                                onSelectSubjectByName(slot.subject);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && onSelectSubjectByName) {
                                onSelectSubjectByName(slot.subject);
                              }
                            }}
                            className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug truncate cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 hover:underline transition-colors"
                            title={
                              timeLabel
                                ? `${slot.subject} (${timeLabel}) — クリックして進捗入力へ`
                                : `${slot.subject} — クリックして進捗入力へ`
                            }
                          >
                            <span className="font-mono tabular-nums text-[#1A73E8] dark:text-[#8AB4F8] mr-1.5">
                              {periodLabel(slot.period)}
                            </span>
                            <span>{slot.subject}</span>
                          </div>
                        )}

                        <div className="flex items-center gap-0.5 shrink-0">
                          {isCurrentCellActive && (
                            <span className="px-1.5 py-0.5 rounded bg-[#1A73E8] text-white text-[10px] font-mono font-bold tabular-nums mr-0.5">
                              残り {formatCountdown(currentPeriodState.remainingSeconds)}
                            </span>
                          )}

                          {isSettingsMode && (
                            <>
                              {slot.links.length < 4 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAddingLinkForSlot((prev) =>
                                      prev === slot.id ? null : slot.id
                                    );
                                    setEditingLinkId(null);
                                    setLinkLabel('');
                                    setLinkUrl('');
                                  }}
                                  title="リンクを追加"
                                  aria-label={`${slot.subject}にリンクを追加`}
                                  className="p-1 rounded text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onRemoveSlot(slot.id)}
                                title="コマを削除"
                                aria-label={`${slot.subject}を削除`}
                                className="opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100 p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-opacity cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex-1 min-h-[36px]">
                        {slot.links.length > 0 && (
                          <ul className="grid grid-cols-2 grid-rows-2 grid-flow-col gap-x-2 gap-y-1">
                            {slot.links.slice(0, 4).map((link) => (
                              <li
                                key={link.id}
                                className={`group/link min-w-0 flex items-center justify-between gap-1 text-xs leading-4 pl-2 border-l ${
                                  isCurrentCellActive
                                    ? 'border-[#AECBFA] dark:border-blue-700'
                                    : 'border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                <a
                                  href={link.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={link.label}
                                  onClick={(e) => {
                                    // 設定画面では、リンクをクリックすると開かずに編集フォームを表示
                                    if (!isSettingsMode) return;
                                    e.preventDefault();
                                    setAddingLinkForSlot(slot.id);
                                    setEditingLinkId(link.id);
                                    setLinkLabel(link.label);
                                    setLinkUrl(link.url);
                                  }}
                                  className="min-w-0 inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 truncate"
                                >
                                  <FaviconImg url={link.url} className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">{link.label}</span>
                                </a>
                                {isSettingsMode && (
                                  <button
                                    type="button"
                                    onClick={() => onRemoveLink(slot.id, link.id)}
                                    aria-label={`${link.label}を削除`}
                                    className="opacity-0 group-hover/link:opacity-100 focus-visible:opacity-100 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 shrink-0 cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {isSettingsMode && addingLinkForSlot === slot.id && (
                        <form
                          onSubmit={(e) => handleAddLinkSubmit(e, slot.id)}
                          className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5"
                        >
                          <input
                            type="text"
                            value={linkLabel}
                            onChange={(e) => setLinkLabel(e.target.value)}
                            placeholder="リンク名 (例: Classroom)"
                            autoFocus
                            className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                          />
                          <input
                            type="text"
                            value={linkUrl}
                            onChange={(e) => setLinkUrl(e.target.value)}
                            placeholder="URL"
                            className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                          />
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setAddingLinkForSlot(null);
                                setEditingLinkId(null);
                                setLinkLabel('');
                                setLinkUrl('');
                              }}
                              className="px-2 py-0.5 text-[11px] text-slate-500 hover:text-slate-700 dark:text-slate-400 cursor-pointer"
                            >
                              取消
                            </button>
                            <button
                              type="submit"
                              className="px-2.5 py-0.5 text-[11px] font-medium rounded bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                            >
                              {editingLinkId ? '保存' : '追加'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  ));
                  })();
                  // 4限と5限の間は、昼休みをはさむので少しあける
                  return period === 5 ? [<div key="lunch-gap" className="h-3" aria-hidden="true" />, cellOut] : [cellOut];
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
});
