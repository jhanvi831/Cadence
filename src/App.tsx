import {useEffect, useState} from 'react';
import {
  BarChart3,
  BellRing,
  BookOpen,
  LayoutGrid,
  Moon,
  Sun,
  Timer,
  WifiOff,
} from 'lucide-react';
import {AnalyticsView} from './components/AnalyticsView';
import {FloatingMiniWidget} from './components/FloatingMiniWidget';
import {FocusWorkspace} from './components/FocusWorkspace';
import {NotesView} from './components/NotesView';
import {PWAInstallButton} from './components/PWAInstallButton';
import {WidgetAndGoalsView} from './components/WidgetAndGoalsView';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {useStudyStore} from './hooks/useStudyStore';
import {AppTab} from './types/study';
import {
  getNotificationPermission,
  requestStudyNotificationPermission,
  showStudyNotification,
} from './utils/notifications';
import {formatMinutes} from './utils/studyEngine';

const NAV_ITEMS: Array<{id: AppTab; label: string; icon: typeof Timer}> = [
  {id: 'focus', label: 'Focus', icon: Timer},
  {id: 'analytics', label: 'Analytics', icon: BarChart3},
  {id: 'notes', label: 'Notes', icon: BookOpen},
  {id: 'widget', label: 'Widget', icon: LayoutGrid},
];

export default function App() {
  const {
    store,
    timer,
    setTimer,
    isDark,
    toggleTheme,
    todayKey,
    stats,
    encouragement,
    addSession,
    deleteSession,
    saveDailyNote,
    updateSettings,
    addSubject,
    updateSubject,
    removeSubject,
    clearAllSubjects,
    rescueYesterdayStreak,
    toggleSampleData,
    exportBackup,
    importBackup,
  } = useStudyStore();

  const isOnline = useOnlineStatus();
  const [activeTab, setActiveTab] = useState<AppTab>('focus');
  const [selectedNoteDate, setSelectedNoteDate] = useState<string>(todayKey);
  const [floatingWidgetOpen, setFloatingWidgetOpen] = useState<boolean>(false);
  const [notifPerm, setNotifPerm] = useState<string>(() => getNotificationPermission());
  const [notifPromptDismissed, setNotifPromptDismissed] = useState<boolean>(false);

  // Handle Android home-screen shortcut URL actions
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    const tab = params.get('tab');

    if (tab === 'widget' || tab === 'analytics' || tab === 'notes' || tab === 'focus') {
      setActiveTab(tab);
    }

    if (action === 'focus25') {
      setActiveTab('focus');
      setTimer((prev) => ({
        ...prev,
        mode: 'pomodoro',
        targetSeconds: 25 * 60,
        elapsedSeconds: 0,
        status: 'running',
        lastTickAt: Date.now(),
      }));
    } else if (action === 'focus5') {
      setActiveTab('focus');
      setTimer((prev) => ({
        ...prev,
        mode: 'ignition',
        targetSeconds: 5 * 60,
        elapsedSeconds: 0,
        status: 'running',
        lastTickAt: Date.now(),
      }));
    }
  }, [setTimer]);

  const handleQuickLaunchTimer = (minutes: number) => {
    setActiveTab('focus');
    setTimer((prev) => ({
      ...prev,
      mode: minutes <= 5 ? 'ignition' : 'pomodoro',
      targetSeconds: minutes * 60,
      elapsedSeconds: 0,
      status: 'running',
      lastTickAt: Date.now(),
    }));
  };

  // Evening rescue nudge inside the app if reminder is enabled & past reminder time & goal incomplete
  const nowHHMM = `${String(new Date().getHours()).padStart(2, '0')}:${String(
    new Date().getMinutes()
  ).padStart(2, '0')}`;
  const showEveningBanner =
    store.settings.reminderEnabled &&
    nowHHMM >= store.settings.reminderTime &&
    stats.todayMinutes < store.settings.dailyGoalMinutes &&
    timer.status !== 'running';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 pb-20 lg:pb-10">
      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex h-14 lg:h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('focus')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            Cadence
          </button>

          {/* Zone 2: 4 Concise Single-Line Nav Links */}
          <nav className="hidden lg:flex items-center gap-7" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-teal-600 dark:text-teal-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[19px] h-0.5 bg-teal-600 dark:bg-teal-400" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            <PWAInstallButton compact />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
        {/* Compact Workspace Utility Strip (Offline Notice + Theme Toggle) */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
                <WifiOff className="h-3.5 w-3.5" />
                Offline mode active · All data saved locally
              </span>
            )}
            {isOnline && (
              <span>
                Local offline storage · No login required · {stats.currentStreak}d streak
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 min-h-[36px]"
          >
            {isDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
            {isDark ? 'Day Theme' : 'Night Focus'}
          </button>
        </div>

        {/* In-App Evening Anti-Miss Reminder */}
        {showEveningBanner && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
            <span>
              Reminder: You are {formatMinutes(store.settings.dailyGoalMinutes - stats.todayMinutes)} away from today's goal. Even 5 minutes keeps your habit chain unbroken.
            </span>
            <button
              type="button"
              onClick={() => handleQuickLaunchTimer(5)}
              className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 whitespace-nowrap"
            >
              Start 5m Ignition
            </button>
          </div>
        )}

        {/* One-Tap Study Reminders Prompt (when permission hasn't been asked yet) */}
        {notifPerm === 'default' && !notifPromptDismissed && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-xs sm:text-sm text-teal-950 dark:border-teal-900/60 dark:bg-teal-950/35 dark:text-teal-100">
            <div className="flex items-center gap-2.5">
              <BellRing className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>Turn on study alerts to get timer-end chimes and daily reminders on your phone.</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNotifPromptDismissed(true)}
                className="rounded-xl px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 dark:text-teal-200 dark:hover:bg-teal-900/50"
              >
                Later
              </button>
              <button
                type="button"
                onClick={() => {
                  void (async () => {
                    const next = await requestStudyNotificationPermission();
                    setNotifPerm(next);
                    if (next === 'granted') {
                      void showStudyNotification('Study reminders enabled', {
                        body: 'Cadence will nudge you before your day ends and notify you when timers finish.',
                        tag: 'cadence-enabled',
                      });
                    }
                  })();
                }}
                className="rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap"
              >
                Enable Alerts
              </button>
            </div>
          </div>
        )}

        {activeTab === 'focus' && (
          <FocusWorkspace
            subjects={store.subjects}
            sessions={store.sessions}
            todayKey={todayKey}
            stats={stats}
            settings={store.settings}
            encouragement={encouragement}
            timer={timer}
            setTimer={setTimer}
            onAddSession={addSession}
            onDeleteSession={deleteSession}
            onAddSubject={addSubject}
            onUpdateSubject={updateSubject}
            onRemoveSubject={removeSubject}
            onClearAllSubjects={clearAllSubjects}
            onRescueStreak={rescueYesterdayStreak}
            onOpenNotes={() => {
              setSelectedNoteDate(todayKey);
              setActiveTab('notes');
            }}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsView
            subjects={store.subjects}
            sessions={store.sessions}
            notes={store.notes}
            settings={store.settings}
            stats={stats}
            todayKey={todayKey}
            isSampleData={Boolean(store.isSampleData)}
            onToggleSampleData={toggleSampleData}
            onSelectDateForNotes={(dateKey) => {
              setSelectedNoteDate(dateKey);
              setActiveTab('notes');
            }}
          />
        )}

        {activeTab === 'notes' && (
          <NotesView
            selectedDate={selectedNoteDate}
            onSelectDate={setSelectedNoteDate}
            todayKey={todayKey}
            notes={store.notes}
            sessions={store.sessions}
            subjects={store.subjects}
            onSaveNote={saveDailyNote}
          />
        )}

        {activeTab === 'widget' && (
          <WidgetAndGoalsView
            stats={stats}
            settings={store.settings}
            todayNote={store.notes[todayKey]}
            onUpdateSettings={updateSettings}
            onQuickLaunchTimer={handleQuickLaunchTimer}
            onToggleFloatingWidget={() => setFloatingWidgetOpen((o) => !o)}
            floatingWidgetOpen={floatingWidgetOpen}
            onExportBackup={exportBackup}
            onImportBackup={importBackup}
          />
        )}
      </main>

      <FloatingMiniWidget
        open={floatingWidgetOpen && activeTab !== 'focus'}
        timer={timer}
        stats={stats}
        dailyGoalMinutes={store.settings.dailyGoalMinutes}
        onTogglePlay={() =>
          setTimer((prev) =>
            prev.status === 'running'
              ? {...prev, status: 'paused', lastTickAt: null}
              : {...prev, status: 'running', lastTickAt: Date.now()}
          )
        }
        onClose={() => setFloatingWidgetOpen(false)}
        onOpenFocus={() => setActiveTab('focus')}
      />

      {/* Mobile Bottom Thumb-Zone Navigation Bar */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-4 border-t border-slate-200 bg-white/95 pb-safe backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95 lg:hidden"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                active
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[11px] font-semibold tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
