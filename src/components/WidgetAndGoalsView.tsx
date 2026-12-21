import React, {useRef, useState} from 'react';
import {
  Bell,
  BellRing,
  Download,
  Flame,
  PictureInPicture2,
  Play,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import {DailyNote, GoalSettings} from '../types/study';
import {
  getNotificationPermission,
  requestStudyNotificationPermission,
  showStudyNotification,
} from '../utils/notifications';
import {formatMinutes, StreakStats} from '../utils/studyEngine';
import {PWAInstallButton} from './PWAInstallButton';

interface WidgetAndGoalsViewProps {
  stats: StreakStats;
  settings: GoalSettings;
  todayNote?: DailyNote;
  onUpdateSettings: (patch: Partial<GoalSettings>) => void;
  onQuickLaunchTimer: (minutes: number) => void;
  onToggleFloatingWidget: () => void;
  floatingWidgetOpen: boolean;
  onExportBackup: () => void;
  onImportBackup: (json: string) => boolean;
}

const GOAL_PRESETS = [30, 60, 90, 120, 180];

export const WidgetAndGoalsView: React.FC<WidgetAndGoalsViewProps> = ({
  stats,
  settings,
  todayNote,
  onUpdateSettings,
  onQuickLaunchTimer,
  onToggleFloatingWidget,
  floatingWidgetOpen,
  onExportBackup,
  onImportBackup,
}) => {
  const [notifStatus, setNotifStatus] = useState<string>(() => getNotificationPermission());
  const [notifFeedback, setNotifFeedback] = useState<string>('');
  const [importFeedback, setImportFeedback] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const dailyPct = Math.min(
    100,
    Math.round((stats.todayMinutes / Math.max(1, settings.dailyGoalMinutes)) * 100)
  );

  const requestNotificationAccess = async () => {
    const perm = await requestStudyNotificationPermission();
    setNotifStatus(perm);
    if (perm === 'granted') {
      const ok = await showStudyNotification('Cadence Reminders Active', {
        body: `We will nudge you to study before ${settings.reminderTime} if your goal is still open.`,
        tag: 'cadence-welcome',
      });
      setNotifFeedback(
        ok ? 'Alerts enabled! Check your notification tray.' : 'Permission granted.'
      );
      window.setTimeout(() => setNotifFeedback(''), 3500);
    } else if (perm === 'denied') {
      setNotifFeedback('Notifications are blocked. Enable them in Chrome site settings.');
    }
  };

  const handleSendTestNotification = async () => {
    if (getNotificationPermission() !== 'granted') {
      await requestNotificationAccess();
      return;
    }
    const ok = await showStudyNotification('Time to sit down and study', {
      body: `Test reminder: ${Math.max(
        1,
        settings.dailyGoalMinutes - stats.todayMinutes
      )}m left for today's goal. You got this!`,
      tag: 'cadence-test',
    });
    setNotifFeedback(
      ok ? 'Test notification sent!' : 'Could not send notification on this browser.'
    );
    window.setTimeout(() => setNotifFeedback(''), 3500);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const ok = onImportBackup(text);
    setImportFeedback(ok ? 'Backup restored successfully.' : 'Invalid backup JSON file.');
    window.setTimeout(() => setImportFeedback(''), 3000);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Home Screen Widget & Goals
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Configure daily targets, anti-miss reminders, and your Android home-screen shortcut widget.
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* Live Home Screen Widget Studio */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Android Widget & Mini-Launcher
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Preview your live glanceable widget cards or launch the compact floating mini-widget while studying.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleFloatingWidget}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 min-h-[40px]"
          >
            <PictureInPicture2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            {floatingWidgetOpen ? 'Hide Mini-Widget' : 'Open Floating Mini-Widget'}
          </button>
        </div>

        {/* Simulated Android Home Screen Wallpaper Canvas */}
        <div className="mt-5 rounded-2xl bg-slate-900 p-5 sm:p-7 text-white">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-12 items-start">
            {/* 2x2 Compact Streak Widget */}
            <div className="md:col-span-5 rounded-3xl bg-slate-800/95 p-5 border border-slate-700/80 shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-teal-400">Cadence</span>
                <div className="flex items-center gap-1 font-mono text-xs font-bold text-amber-400">
                  <Flame className="h-3.5 w-3.5" />
                  <span>{stats.currentStreak}d</span>
                </div>
              </div>

              <div className="mt-4">
                <div className="font-mono text-3xl font-bold tabular-nums">
                  {formatMinutes(stats.todayMinutes)}
                </div>
                <div className="mt-0.5 text-xs text-slate-400">
                  of {formatMinutes(settings.dailyGoalMinutes)} daily goal ({dailyPct}%)
                </div>
              </div>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-700">
                <div className="h-full rounded-full bg-teal-500" style={{width: `${dailyPct}%`}} />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onQuickLaunchTimer(5)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-700 py-2.5 text-xs font-semibold text-white hover:bg-slate-600 min-h-[40px]"
                >
                  <Play className="h-3.5 w-3.5" />
                  5m Start
                </button>
                <button
                  type="button"
                  onClick={() => onQuickLaunchTimer(25)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 py-2.5 text-xs font-semibold text-white hover:bg-teal-500 min-h-[40px]"
                >
                  <Play className="h-3.5 w-3.5" />
                  25m Focus
                </button>
              </div>
            </div>

            {/* 4x2 Wide Goal + Note Widget */}
            <div className="md:col-span-7 rounded-3xl bg-slate-800/95 p-5 border border-slate-700/80 shadow-lg">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-300">
                  Today's Target & Next Step
                </span>
                <span className="font-mono text-xs text-teal-400 tabular-nums">
                  Beat yesterday: {formatMinutes(stats.dailyChallengeMinutes)}
                </span>
              </div>

              <p className="mt-3 text-sm text-slate-100 leading-relaxed">
                {todayNote?.nextMicroStep
                  ? `Next step: ${todayNote.nextMicroStep}`
                  : todayNote?.studiedSummary
                    ? `Studied: ${todayNote.studiedSummary}`
                    : stats.todayMinutes === 0
                      ? 'Tap 5m Start to keep your streak alive today.'
                      : 'Strong progress today. Keep building one block at a time.'}
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-700/80 pt-3.5 text-xs text-slate-400">
                <span>14-day rhythm: {stats.consistency14d}%</span>
                <span>{settings.streakFreezeTokens} streak shield saved</span>
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-slate-800/60 px-4 py-3 text-xs text-slate-300">
            <Smartphone className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              On Android Chrome, tap Install App (or Add to Home screen) to place Cadence on your home screen. Long-pressing the home screen icon reveals native quick-launch shortcuts for 5m Start, 25m Focus, and Widget View.
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Daily Goals & Progressive Challenge */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Daily Goal & Progressive Pace
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Choose a sustainable baseline, then nudge yourself slightly higher each day.
          </p>

          <div className="mt-4">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Daily Study Target ({formatMinutes(settings.dailyGoalMinutes)})
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {GOAL_PRESETS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onUpdateSettings({dailyGoalMinutes: mins})}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                    settings.dailyGoalMinutes === mins
                      ? 'border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {formatMinutes(mins)}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={15}
              max={300}
              step={15}
              value={settings.dailyGoalMinutes}
              onChange={(e) => onUpdateSettings({dailyGoalMinutes: Number(e.target.value)})}
              aria-label="Daily study goal slider"
              className="mt-3 w-full accent-teal-600"
            />
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800 space-y-4">
            <label className="flex items-start justify-between gap-4 cursor-pointer">
              <div>
                <span className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Do Better Each Day Challenge
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Sets a stretch target of +{settings.progressiveStepMinutes}m over yesterday's minutes.
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.beatYesterdayEnabled}
                onChange={(e) => onUpdateSettings({beatYesterdayEnabled: e.target.checked})}
                className="mt-1 h-5 w-5 accent-teal-600 rounded"
              />
            </label>

            {settings.beatYesterdayEnabled && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Daily progressive step
                </span>
                <div className="flex gap-1.5">
                  {[5, 10, 15].map((step) => (
                    <button
                      key={step}
                      type="button"
                      onClick={() => onUpdateSettings({progressiveStepMinutes: step})}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        settings.progressiveStepMinutes === step
                          ? 'bg-slate-900 text-white dark:bg-teal-600'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      +{step}m
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-950">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <ShieldCheck className="h-4 w-4 text-amber-500" />
                <span>Streak Shields Earned</span>
              </div>
              <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                {settings.streakFreezeTokens} / 2 (1 per 7-day streak)
              </span>
            </div>
          </div>
        </section>

        {/* Reminders & Offline Backup */}
        <section className="lg:col-span-6 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Anti-Miss Reminders
                </h2>
              </div>
              {notifStatus !== 'granted' ? (
                <button
                  type="button"
                  onClick={() => void requestNotificationAccess()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 min-h-[36px]"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  Enable Alerts
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSendTestNotification()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 min-h-[36px]"
                >
                  <BellRing className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  Send Test
                </button>
              )}
            </div>

            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {notifStatus === 'granted'
                ? 'Device notifications are active on Android Chrome & desktop while Cadence is open or running in background.'
                : notifStatus === 'denied'
                  ? 'Notifications are blocked in browser settings. Enable them in Chrome → Site settings → Notifications.'
                  : 'Tap Enable Alerts to receive study nudges and timer-complete notifications like a native app.'}
            </p>

            {notifFeedback && (
              <p className="mt-2 text-xs font-semibold text-teal-700 dark:text-teal-400">
                {notifFeedback}
              </p>
            )}

            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="evening-reminder-toggle" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Evening rescue reminder
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={settings.reminderTime}
                    onChange={(e) => onUpdateSettings({reminderTime: e.target.value})}
                    aria-label="Evening reminder time"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <input
                    id="evening-reminder-toggle"
                    type="checkbox"
                    checked={settings.reminderEnabled}
                    onChange={(e) => onUpdateSettings({reminderEnabled: e.target.checked})}
                    className="h-5 w-5 accent-teal-600 rounded"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <label htmlFor="morning-kickoff-toggle" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Morning study kickoff
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={settings.morningKickoffTime}
                    onChange={(e) => onUpdateSettings({morningKickoffTime: e.target.value})}
                    aria-label="Morning kickoff time"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <input
                    id="morning-kickoff-toggle"
                    type="checkbox"
                    checked={settings.morningKickoffEnabled}
                    onChange={(e) => onUpdateSettings({morningKickoffEnabled: e.target.checked})}
                    className="h-5 w-5 accent-teal-600 rounded"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <label htmlFor="nudge-interval-select" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Repeat study nudge
                </label>
                <select
                  id="nudge-interval-select"
                  value={settings.nudgeIntervalMinutes || 0}
                  onChange={(e) => onUpdateSettings({nudgeIntervalMinutes: Number(e.target.value)})}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value={0}>Off</option>
                  <option value={60}>Every 1 hour</option>
                  <option value={120}>Every 2 hours</option>
                  <option value={180}>Every 3 hours</option>
                </select>
              </div>
            </div>
          </div>

          {/* 100% Offline Storage & Backup */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Offline Data & Backup
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              No login required. All sessions, streaks, and notes stay locally on your device. Export a JSON backup anytime.
            </p>

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 min-h-[42px]"
              >
                <Download className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                Export JSON Backup
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 min-h-[42px]"
              >
                <Upload className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                Restore Backup
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
              />
            </div>

            {importFeedback && (
              <p className="mt-2.5 text-xs font-medium text-teal-600 dark:text-teal-400">
                {importFeedback}
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
