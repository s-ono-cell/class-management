import { matchSubject } from './lib/subjectMatch';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArchivePage } from './components/ArchivePage';
import { Header } from './components/Header';
import { LoginScreen } from './components/LoginScreen';
import { MemoPane } from './components/MemoPane';
import { SidebarMenu, type ActiveNavTarget } from './components/SidebarMenu';
import { SubjectProgressView } from './components/SubjectProgressView';
import { TimerView } from './components/TimerView';
import { TimetableLauncher } from './components/TimetableLauncher';
import { TodoPane } from './components/TodoPane';
import { hadSignedIn, useAuth } from './contexts/AuthContext';
import { StaffBoard } from './components/StaffBoard';
import { StaffNotes } from './components/StaffNotes';
import { LastYearPanel } from './components/LastYearPanel';
import { StudentLogPanel } from './components/StudentLogPanel';
import { useStudentLogs } from './hooks/useStudentLogs';
import type { AdminView } from './types/admin';
import { useStaffCategories } from './hooks/useStaffCategories';
import { useStaffDesk } from './hooks/useStaffDesk';
import { StaffDesk } from './components/StaffDesk';
import { useUserState } from './hooks/useUserState';
import { ClassroomAnnouncePage } from './components/ClassroomAnnouncePage';
import { CalendarPage } from './components/CalendarPage';
import { TodayPage } from './components/TodayPage';
import { useTodayCards } from './hooks/useTodayCards';
import { useInbox } from './hooks/useInbox';
import { InboxBar } from './components/InboxBar';
import { useStaffExtras } from './hooks/useStaffExtras';
import { useStaffTasks } from './hooks/useStaffTasks';
import { useDarkMode } from './hooks/useDarkMode';
import { useWorkspaceData } from './hooks/useWorkspaceData';
import type { SubjectConfig } from './types/workspace';

function AuthenticatedWorkspace() {
  const { user, signOutUser, isDemo } = useAuth();
  const { isDark, toggleDarkMode } = useDarkMode();
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isTimetableOpen, setIsTimetableOpen] = useState(true);
  const [isSettingsMode, setIsSettingsMode] = useState(false);
  const [activeNav, setActiveNav] = useState<ActiveNavTarget>(() => {
    // その日の最初に開いたときだけ「今日」を表示（以降は通常の画面）
    try {
      const d = new Date();
      const k = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      if (localStorage.getItem('infodesk_today_seen') !== k) {
        localStorage.setItem('infodesk_today_seen', k);
        return { type: 'today' };
      }
    } catch {
      /* ignore */
    }
    return { type: 'workspace' };
  });
  const [workMode, setWorkMode] = useState<'class' | 'admin'>(() =>
    localStorage.getItem('infodesk_work_mode') === 'admin' ? 'admin' : 'class'
  );
  const [adminCategory, setAdminCategory] = useState('ALL');
  const { tasks: staffTasks, addTask, updateTask, moveTask, setBall, removeTask } = useStaffTasks();
  const { items: inboxAll, addItem: addInboxItem, removeItem: removeInboxItem, setDone: setInboxDone, clearDone: clearInboxDone } = useInbox();
  const inboxItems = useMemo(() => inboxAll.filter((i) => !i.done), [inboxAll]);
  const desk = useStaffDesk();
  const todayCards = useTodayCards();
  const userState = useUserState();
  const [adminView, setAdminView] = useState<AdminView>('board');
  const { logs: studentLogs, saveLog, removeLog } = useStudentLogs();
  const { notes, recurring, saveNote, removeNote, saveRecurring, markRecurringAdded, removeRecurring } = useStaffExtras();
  const { categories, addCategory, updateCategory, moveCategory, removeCategory } = useStaffCategories(staffTasks, recurring);
  const handleUpdateCategory = useCallback(
    (id: string, patch: { name?: string; color?: string }) => {
      const old = categories.find((c) => c.id === id)?.name;
      const applied = updateCategory(id, patch);
      if (old && applied && applied !== old) setAdminCategory((cur) => (cur === old ? applied : cur));
    },
    [categories, updateCategory]
  );
  const handleRemoveCategory = useCallback(
    (id: string) => {
      const old = categories.find((c) => c.id === id)?.name;
      if (removeCategory(id) && old) setAdminCategory((cur) => (cur === old ? 'ALL' : cur));
    },
    [categories, removeCategory]
  );
  const adminCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const t of staffTasks) if (t.status !== 'done') m[t.category] = (m[t.category] ?? 0) + 1;
    return m;
  }, [staffTasks]);
  const changeWorkMode = useCallback((mode: 'class' | 'admin') => {
    setWorkMode(mode);
    localStorage.setItem('infodesk_work_mode', mode);
    setActiveNav({ type: 'workspace' });
  }, []);
  const selectAdminCategory = useCallback((c: string) => {
    setAdminCategory(c);
    setAdminView('board');
    setActiveNav({ type: 'workspace' });
  }, []);
  const selectAdminView = useCallback((v: Exclude<AdminView, 'board'>) => {
    setAdminView(v);
    setActiveNav({ type: 'workspace' });
  }, []);
  const isAdmin = workMode === 'admin';

  const {
    quickLinks,
    timetable,
    bellSchedules,
    activeScheduleId,
    workspaceLoaded,
    dayNotes,
    setDayNote,
    todos,
    subjects,
    progressRecords,
    needsInitialDataPrompt,
    hasLocalBackupData,
    isMigratingOrSeeding,
    importLocalDataToFirestore,
    seedSampleDataToFirestore,
    dismissInitialDataPrompt,
    addQuickLink,
    updateQuickLinkIcon,
    updateQuickLink,
    moveQuickLink,
    removeQuickLink,
    addTimetableSlot,
    removeTimetableSlot,
    addTimetableLink,
    updateTimetableLink,
    removeTimetableLink,
    selectBellSchedule,
    addBellSchedule,
    removeBellSchedule,
    updateBellSchedulePeriodTime,
    addBellSchedulePeriod,
    removeBellSchedulePeriod,
    addTodo,
    toggleTodoDone,
    updateTodoText,
    toggleTodoPin,
    moveTodo,
    removeTodo,
    clearCompletedTodos,
    addSubject,
    updateSubjectIcon,
    moveSubject,
    updateSubjectColor,
    updateSubjectName,
    addClassToSubject,
    removeClassFromSubject,
    removeSubject,
    addProgressRecord,
    removeProgressRecord,
    updateProgressRecord,
    unitPlans,
    addUnitPlanItem,
    updateUnitPlanItem,
    removeUnitPlanItem,
    reorderUnitPlanItems,
    viewFy,
    setViewFy,
    fyList,
    nextFy,
    currentFy: thisFy,
    createNextYear,
  } = useWorkspaceData();

  const toggleSidebar = useCallback(() => {
    setIsSidebarOpen((prev) => !prev);
  }, []);

  const toggleTimetable = useCallback(() => {
    setIsTimetableOpen((prev) => !prev);
  }, []);

  const toggleSettingsMode = useCallback(() => {
    setIsSettingsMode((prev) => !prev);
  }, []);

  const handleSelectWorkspace = useCallback(() => {
    setActiveNav({ type: 'workspace' });
  }, []);

  const handleSelectSubject = useCallback((subjectId: string) => {
    setActiveNav({ type: 'subject', subjectId });
  }, []);

  const handleSelectSubjectByName = useCallback(
    (slotSubject: string) => {
      const hit = matchSubject(slotSubject, subjects);
      if (hit) {
        setActiveNav({
          type: 'subject',
          subjectId: hit.sub.id,
          targetClassName: hit.cls ?? hit.sub.classes[0] ?? '',
        });
      }
    },
    [subjects]
  );

  const handleSelectTimer = useCallback(() => {
    setActiveNav({ type: 'timer' });
  }, []);
  const handleSelectCalendar = useCallback(() => {
    setActiveNav({ type: 'calendar' });
  }, []);
  const handleSelectAnnounce = useCallback(() => {
    setActiveNav({ type: 'announce' });
  }, []);
  const handleChangeFy = useCallback((fy: number) => {
    setViewFy(fy);
    setActiveNav({ type: 'workspace' });
  }, [setViewFy]);
  const handleCreateNextYear = useCallback(async () => {
    if (!window.confirm(`${nextFy}年度を作ります。\n\n・教科、担当クラス、単元計画、時間割、時程（コマの時刻）を、最新の年度からコピーします\n・進捗の記録はコピーしません（前年度は、年度の切り替えでいつでも見られます）\n\nよろしいですか？`)) return;
    if (await createNextYear()) setActiveNav({ type: 'workspace' });
    else window.alert('年度を作れませんでした。もう一度お試しください。');
  }, [createNextYear, nextFy]);
  const handleSelectArchive = useCallback(() => {
    setActiveNav({ type: 'archive' });
  }, []);
  const handleSelectToday = useCallback(() => {
    setActiveNav({ type: 'today' });
  }, []);

  const handleRemoveSubject = useCallback(
    (subjectId: string) => {
      removeSubject(subjectId);
      setActiveNav((prev) =>
        prev.type === 'subject' && prev.subjectId === subjectId
          ? { type: 'workspace' }
          : prev
      );
    },
    [removeSubject]
  );

  const selectedSubject = useMemo(() => {
    if (activeNav.type !== 'subject') return null;
    return subjects.find((s) => s.id === activeNav.subjectId) ?? null;
  }, [activeNav, subjects]);

  const isMainView = activeNav.type !== 'timer' && activeNav.type !== 'calendar' && activeNav.type !== 'today' && activeNav.type !== 'announce' && activeNav.type !== 'archive';
  const isWorkspaceActive =
    activeNav.type === 'workspace' || (activeNav.type === 'subject' && !selectedSubject);

  // 体験版: 初回はサンプルデータを自動投入
  useEffect(() => {
    if (isDemo && needsInitialDataPrompt) void seedSampleDataToFirestore();
  }, [isDemo, needsInitialDataPrompt, seedSampleDataToFirestore]);

  const userLabel = isDemo ? '体験版（この端末のみ保存）' : user?.displayName || user?.email || null;

  return (
    <div className={`min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col bg-[#F0F4F9] dark:bg-slate-950 text-slate-900 dark:text-slate-100`}>
      <Header
        isDark={isDark}
        onToggleDark={toggleDarkMode}
        isSidebarOpen={isSidebarOpen}
        isTimetableOpen={isTimetableOpen}
        showTimetableToggle={isWorkspaceActive && !isAdmin}
        onToggleTimetable={toggleTimetable}
        isSettingsMode={isSettingsMode}
        onToggleSettingsMode={toggleSettingsMode}
        userLabel={userLabel}
        onSignOut={signOutUser}
        bellSchedules={bellSchedules}
        activeScheduleId={activeScheduleId}
        workMode={workMode}
        onChangeWorkMode={changeWorkMode}
        isTodayActive={activeNav.type === 'today'}
        onSelectToday={handleSelectToday}
        staffTasks={staffTasks}
      />

      <InboxBar
        items={inboxAll}
        categories={categories}
        onAdd={addInboxItem}
        onSetDone={setInboxDone}
        onClearDone={clearInboxDone}
        onPromote={addTask}
      />

      <div className="flex-1 min-h-0 w-full flex flex-col lg:flex-row items-stretch">
        <SidebarMenu
          isCollapsed={!isSidebarOpen}
          onToggleCollapse={toggleSidebar}
          isSettingsMode={isSettingsMode}
          activeNav={activeNav}
          onSelectWorkspace={handleSelectWorkspace}
          onSelectSubject={handleSelectSubject}
          onSelectTimer={handleSelectTimer}
          onSelectCalendar={handleSelectCalendar}
          onSelectAnnounce={handleSelectAnnounce}
          onSelectArchive={handleSelectArchive}
          fiscal={{ viewFy, fyList, currentFy: thisFy, nextFy, onChange: handleChangeFy, onCreateNext: handleCreateNextYear }}
          subjects={subjects}
          progressRecords={progressRecords}
          onAddSubject={addSubject}
          onUpdateSubjectIcon={updateSubjectIcon}
          onMoveSubject={moveSubject}
          onRemoveSubject={handleRemoveSubject}
          quickLinks={quickLinks}
          onAddQuickLink={addQuickLink}
          onUpdateQuickLinkIcon={updateQuickLinkIcon}
          onUpdateQuickLink={updateQuickLink}
          onRemoveQuickLink={removeQuickLink}
          onMoveQuickLink={moveQuickLink}
          mode={workMode}
          adminCategory={adminCategory}
          adminCounts={adminCounts}
          onSelectAdminCategory={selectAdminCategory}
          categories={categories}
          onAddCategory={addCategory}
          onUpdateCategory={handleUpdateCategory}
          onMoveCategory={moveCategory}
          onRemoveCategory={handleRemoveCategory}
          adminView={adminView}
          onSelectAdminView={selectAdminView}
        />

        <main className="app-scroll flex-1 min-w-0 min-h-0 lg:overflow-y-auto px-3 sm:px-4 pt-2 pb-3">
          <div className="w-full space-y-3 lg:h-full lg:flex lg:flex-col">
            {!isAdmin && viewFy !== thisFy && (
              <div className="flex flex-wrap items-center gap-3 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3 py-1.5 text-sm text-amber-900 dark:text-amber-100">
                <span className="font-semibold">{viewFy}年度を表示中</span>
                <span className="text-xs">{viewFy < thisFy ? '（前の年度です。確認用の表示です）' : '（まだ始まっていない年度です）'}</span>
                <button type="button" onClick={() => handleChangeFy(thisFy)} className="ml-auto rounded border border-amber-400 bg-white dark:bg-slate-900 px-2 py-0.5 text-xs hover:bg-amber-100 cursor-pointer">
                  {thisFy}年度に戻る
                </button>
              </div>
            )}
            {!isAdmin && needsInitialDataPrompt && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg border border-[#AECBFA] dark:border-blue-800 bg-[#E8F0FE]/70 dark:bg-blue-950/30">
                <p className="text-xs text-slate-700 dark:text-slate-200">
                  Firebaseワークスペースの初期データを読み込みますか？（いつでも設定から編集できます）
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {hasLocalBackupData && (
                    <button
                      type="button"
                      disabled={isMigratingOrSeeding}
                      onClick={() => void importLocalDataToFirestore()}
                      className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#1A73E8] text-white hover:bg-[#1765CC] disabled:opacity-60 cursor-pointer"
                    >
                      {isMigratingOrSeeding ? '移行中...' : 'このブラウザの既存データを移行'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isMigratingOrSeeding}
                    onClick={() => void seedSampleDataToFirestore()}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer disabled:opacity-60 ${
                      hasLocalBackupData
                        ? 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
                        : 'bg-[#1A73E8] text-white hover:bg-[#1765CC]'
                    }`}
                  >
                    サンプルデータで始める
                  </button>
                  <button
                    type="button"
                    disabled={isMigratingOrSeeding}
                    onClick={() => void dismissInitialDataPrompt()}
                    className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                  >
                    空のまま始める
                  </button>
                </div>
              </div>
            )}

            <div className={isWorkspaceActive && !isAdmin ? 'space-y-2 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col' : 'hidden'}>
              <TimetableLauncher
                isOpen={isTimetableOpen}
                isSettingsMode={isSettingsMode}
                slots={timetable}
                bellSchedules={bellSchedules}
                activeScheduleId={activeScheduleId}
                subjects={subjects}
                onSelectSchedule={selectBellSchedule}
                dayNotes={dayNotes}
                onSetDayNote={setDayNote}
                onAddSchedule={addBellSchedule}
                onRemoveSchedule={removeBellSchedule}
                onUpdateSchedulePeriodTime={updateBellSchedulePeriodTime}
                onAddSchedulePeriod={addBellSchedulePeriod}
                onRemoveSchedulePeriod={removeBellSchedulePeriod}
                onAddSlot={addTimetableSlot}
                onRemoveSlot={removeTimetableSlot}
                onAddLink={addTimetableLink}
                onUpdateLink={updateTimetableLink}
                onRemoveLink={removeTimetableLink}
                onSelectSubjectByName={handleSelectSubjectByName}
              />

              <div className="grid grid-cols-1 lg:grid-cols-5 gap-2 items-stretch lg:flex-1 lg:min-h-0 lg:grid-rows-[minmax(0,1fr)]">
                {/* 左ペイン：やることリスト（常時表示・月火幅に合わせる） */}
                <div className="lg:col-span-2 lg:min-h-0">
                  <TodoPane
                    todos={todos}
                    expandAll={!isTimetableOpen}
                    onAdd={addTodo}
                    onToggleDone={toggleTodoDone}
                    onUpdateText={updateTodoText}
                    onTogglePin={toggleTodoPin}
                    onMove={moveTodo}
                    onRemove={removeTodo}
                    onClearCompleted={clearCompletedTodos}
                  />
                </div>

                {/* 右ペイン：メモ（水木金幅に合わせる） */}
                <div className="lg:col-span-3 lg:min-h-0">
                  <MemoPane expandAll={!isTimetableOpen} />
                </div>
              </div>
            </div>

            {isAdmin && isMainView && adminView === 'notes' && (
              <StaffNotes notes={notes} onSave={saveNote} onRemove={removeNote} />
            )}
            {isAdmin && isMainView && adminView === 'students' && (
              <StudentLogPanel logs={studentLogs} onSave={saveLog} onRemove={removeLog} />
            )}
            {isAdmin && isMainView && adminView === 'lastyear' && (
              <LastYearPanel
                tasks={staffTasks}
                categories={categories}
                recurring={recurring}
                onAddTask={addTask}
                onSaveRecurring={saveRecurring}
                onMarkAdded={markRecurringAdded}
                onRemoveRecurring={removeRecurring}
              />
            )}
            {isAdmin && isMainView && adminView === 'board' && (
              <StaffBoard
                isSettingsMode={isSettingsMode}
                tasks={staffTasks}
                categories={categories}
                category={adminCategory}
                onAdd={addTask}
                onUpdate={updateTask}
                onMove={moveTask}
                onSetBall={setBall}
                onRemove={removeTask}
              />
            )}
            {isAdmin && isMainView && adminView === 'board' && (
              <StaffDesk
                isSettingsMode={isSettingsMode}
                links={desk.links}
                groups={desk.groups}
                onAddGroup={desk.addGroup}
                onRenameGroup={desk.renameGroup}
                onMoveGroup={desk.moveGroup}
                onRemoveGroup={desk.removeGroup}
                onSaveLink={desk.saveLink}
                onRemoveLink={desk.removeLink}
                onMoveLink={desk.moveLink}
              />
            )}

            {!isAdmin && selectedSubject && activeNav.type === 'subject' && (
              <SubjectProgressView
                isSettingsMode={isSettingsMode}
                subject={selectedSubject}
                records={progressRecords}
                targetClassName={activeNav.targetClassName}
                unitPlans={unitPlans}
                onAddClass={addClassToSubject}
                onRemoveClass={removeClassFromSubject}
                onUpdateSubjectName={updateSubjectName}
                onUpdateSubjectColor={updateSubjectColor}
                onAddRecord={addProgressRecord}
                onRemoveRecord={removeProgressRecord}
                onUpdateRecord={updateProgressRecord}
                onAddUnitPlanItem={addUnitPlanItem}
                onUpdateUnitPlanItem={updateUnitPlanItem}
                onRemoveUnitPlanItem={removeUnitPlanItem}
                onReorderUnitPlanItems={reorderUnitPlanItems}
              />
            )}

            {activeNav.type === 'calendar' && <CalendarPage isSettingsMode={isSettingsMode} />}
            {activeNav.type === 'archive' && <ArchivePage />}
            {activeNav.type === 'announce' && <ClassroomAnnouncePage templates={userState.state.templates} templatesLoaded={userState.loaded} onChangeTemplates={(t) => userState.update({ templates: t })} />}
            {activeNav.type === 'today' && (
              <TodayPage
                isSettingsMode={isSettingsMode}
                timetable={timetable}
                bellSchedules={bellSchedules}
                activeScheduleId={activeScheduleId}
                staffTasks={staffTasks}
                inboxItems={inboxAll}
                onSetInboxDone={setInboxDone}
                onClearInboxDone={clearInboxDone}
                subjects={subjects}
                unitPlans={unitPlans}
                progressRecords={progressRecords}
                cards={todayCards.cards}
                onSaveCard={todayCards.saveCard}
                onRemoveCard={todayCards.removeCard}
                onMoveCard={todayCards.moveCard}
                onSetCardDone={todayCards.setDone}
                workspaceLoaded={workspaceLoaded}
                userState={userState.state}
                onUpdateUserState={userState.update}
                onOpenCalendar={handleSelectCalendar}
                onOpenSubjectByName={handleSelectSubjectByName}
              />
            )}

            <div className={activeNav.type === 'timer' ? 'block' : 'hidden'}>
              <TimerView isActive={activeNav.type === 'timer'} />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  const { user, authReady } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F0F4F9] dark:bg-slate-950 text-slate-600 dark:text-slate-300 text-sm">
        {hadSignedIn() ? null : '認証状態を確認しています...'}
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return <AuthenticatedWorkspace />;
}
