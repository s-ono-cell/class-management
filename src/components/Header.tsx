import { ReadCounter } from './ReadCounter';
import React, { useEffect, useState } from 'react';
import { CalendarDays, GraduationCap, LogOut, Moon, Settings, Sun } from 'lucide-react';
import type { BellSchedule } from '../types/workspace';
import { PeriodCountdown } from './PeriodCountdown';
import { UpcomingDeadline } from './UpcomingDeadline';
import type { StaffTask } from '../types/admin';

interface HeaderProps {
  isDark: boolean;
  onToggleDark: () => void;
  isSidebarOpen: boolean;
  isTimetableOpen: boolean;
  showTimetableToggle: boolean;
  onToggleTimetable: () => void;
  isSettingsMode: boolean;
  onToggleSettingsMode: () => void;
  userLabel?: string | null;
  onSignOut?: () => void;
  bellSchedules: BellSchedule[];
  activeScheduleId: string;
  workMode: 'class' | 'admin';
  onChangeWorkMode: (mode: 'class' | 'admin') => void;
  isTodayActive: boolean;
  onSelectToday: () => void;
  staffTasks: StaffTask[];
}

const LiveClock = React.memo(function LiveClock() {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const dateText = now.toLocaleDateString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  });
  const timeText = now.toLocaleTimeString('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  return (
    <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
      <span>{dateText}</span>
      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
      <span className="font-semibold text-slate-900 dark:text-slate-100">{timeText}</span>
    </div>
  );
});

export const Header = React.memo(function Header({
  isDark,
  onToggleDark,
  isSidebarOpen,
  isTimetableOpen,
  showTimetableToggle,
  onToggleTimetable,
  isSettingsMode,
  onToggleSettingsMode,
  userLabel,
  onSignOut,
  bellSchedules,
  activeScheduleId,
  workMode,
  onChangeWorkMode,
  isTodayActive,
  onSelectToday,
  staffTasks,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white dark:bg-slate-900">
      <div className="h-[3px] w-full grid grid-cols-4" aria-hidden="true">
        <div className="bg-[#4285F4]" />
        <div className="bg-[#EA4335]" />
        <div className="bg-[#FBBC04]" />
        <div className="bg-[#34A853]" />
      </div>
      <div className="relative w-full h-14 flex items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-5 min-w-0">
          {(() => {
            const adminTitle = workMode === 'admin' && !isTodayActive;
            const inner = (
              <>
                <span className={`inline-flex items-center justify-center w-7 h-7 rounded-md text-white shrink-0 ${adminTitle ? 'bg-[#EA4335]' : 'bg-[#1A73E8]'}`}>
                  <GraduationCap className="w-4 h-4" />
                </span>
                <span>{adminTitle ? '校務ワークスペース' : '授業ワークスペース'}</span>
              </>
            );
            return (
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0">
                {adminTitle ? (
                  <span className="inline-flex items-center gap-2">{inner}</span>
                ) : (
                  <button type="button" onClick={() => onChangeWorkMode('class')} title="授業のトップへ" className="inline-flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity">
                    {inner}
                  </button>
                )}
              </h1>
            );
          })()}
          <div className="flex rounded-md bg-slate-100 dark:bg-slate-800 p-0.5 text-xs shrink-0" role="tablist" aria-label="モード切替">
            <button
              type="button"
              role="tab"
              aria-selected={isTodayActive}
              onClick={onSelectToday}
              className={`px-2.5 py-1 rounded whitespace-nowrap cursor-pointer ${
                isTodayActive ? 'bg-[#188038] text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
              }`}
            >
              今日
            </button>
            {([['class', '授業'], ['admin', '校務']] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={workMode === id && !isTodayActive}
                onClick={() => onChangeWorkMode(id)}
                className={`px-2.5 py-1 rounded whitespace-nowrap cursor-pointer ${
                  workMode === id && !isTodayActive ? (id === 'admin' ? 'bg-[#EA4335] text-white' : 'bg-[#1A73E8] text-white') : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="hidden 2xl:block">
            <LiveClock />
          </div>
        </div>

        <div className="hidden md:flex flex-1 min-w-0 justify-center overflow-hidden">
          {workMode === 'admin' ? (
            <UpcomingDeadline tasks={staffTasks} />
          ) : (
            <PeriodCountdown bellSchedules={bellSchedules} activeScheduleId={activeScheduleId} />
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <ReadCounter />
          {userLabel && (
            <span
              title={userLabel}
              className="hidden md:inline-block max-w-[180px] truncate text-xs text-slate-500 dark:text-slate-400"
            >
              {userLabel}
            </span>
          )}

          {workMode === 'class' && showTimetableToggle && (
            <button
              type="button"
              onClick={onToggleTimetable}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-[#F8F9FA] dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-[#E8F0FE] hover:border-[#D2E3FC] hover:text-[#1967D2] dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>{isTimetableOpen ? '時間割をたたむ' : '時間割を展開'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSettingsMode}
            aria-pressed={isSettingsMode}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isSettingsMode
                ? 'bg-[#1A73E8] text-white border-[#1A73E8] hover:bg-[#1765CC]'
                : 'border-slate-200 dark:border-slate-700 bg-[#F8F9FA] dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-[#E8F0FE] hover:border-[#D2E3FC] hover:text-[#1967D2] dark:hover:bg-slate-700'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>{isSettingsMode ? '設定を終了' : '設定'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDark}
            aria-label={isDark ? 'ライトモードへ切り替え' : 'ダークモードへ切り替え'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-slate-200 dark:border-slate-700 bg-[#F8F9FA] dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              title="ログアウト"
              aria-label="ログアウト"
              className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-slate-200 dark:border-slate-700 bg-[#F8F9FA] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>

        <div
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-0 right-0 h-px bg-slate-200/90 dark:bg-slate-800 left-0 ${
            isSidebarOpen ? 'lg:left-[200px]' : 'lg:left-[60px]'
          }`}
        />
      </div>
    </header>
  );
});
