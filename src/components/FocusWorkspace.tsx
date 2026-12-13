import React, {useEffect, useState} from 'react';
import {
  Flame,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Square,
  Trash2,
  Volume2,
  Wind,
} from 'lucide-react';
import {
  AmbientSound,
  GoalSettings,
  PersistedTimerState,
  StudySession,
  Subject,
  TimerMode,
} from '../types/study';
import {soundscape} from '../utils/soundscape';
import {
  EncouragementMessage,
  formatClockSeconds,
  formatMinutes,
  StreakStats,
} from '../utils/studyEngine';
import {CompletionDialog} from './CompletionDialog';

interface FocusWorkspaceProps {
  subjects: Subject[];
  sessions: StudySession[];
  todayKey: string;
  stats: StreakStats;
  settings: GoalSettings;
  encouragement: EncouragementMessage;
  timer: PersistedTimerState;
  setTimer: React.Dispatch<React.SetStateAction<PersistedTimerState>>;
  onAddSession: (input: {
    durationMinutes: number;
    subjectId: string;
    mode: TimerMode;
    note?: string;
  }) => void;
  onDeleteSession: (id: string) => void;
  onAddSubject: (name: string, color: string) => Subject | undefined;
  onRescueStreak: () => void;
  onOpenNotes: () => void;
}

const MODE_PRESETS: Array<{mode: Exclude<TimerMode, 'manual'>; label: string; seconds: number}> = [
  {mode: 'ignition', label: '5m Ignition', seconds: 5 * 60},
  {mode: 'pomodoro', label: '25m Focus', seconds: 25 * 60},
  {mode: 'deep', label: '50m Deep', seconds: 50 * 60},
  {mode: 'stopwatch', label: 'Stopwatch', seconds: 0},
];

const SOUND_OPTIONS: Array<{id: AmbientSound; label: string}> = [
  {id: 'off', label: 'Quiet'},
  {id: 'rain', label: 'Soft Rain'},
  {id: 'brown', label: 'Deep Hum'},
  {id: 'alpha', label: 'Alpha Pad'},
  {id: 'library', label: 'Clock Tick'},
];

const SUBJECT_PALETTE = ['#0d9488', '#2563eb', '#7c3aed', '#d97706', '#db2777', '#059669'];

export const FocusWorkspace: React.FC<FocusWorkspaceProps> = ({
  subjects,
  sessions,
  todayKey,
  stats,
  settings,
  encouragement,
  timer,
  setTimer,
  onAddSession,
  onDeleteSession,
  onAddSubject,
  onRescueStreak,
  onOpenNotes,
}) => {
  const [ambient, setAmbient] = useState<AmbientSound>('off');
  const [volume, setVolume] = useState<number>(0.28);
  const [zenMode, setZenMode] = useState<boolean>(false);
  const [breathingOpen, setBreathingOpen] = useState<boolean>(false);
  const [breathPhase, setBreathPhase] = useState<'inhale' | 'hold' | 'exhale'>('inhale');
  const [pendingSaveMinutes, setPendingSaveMinutes] = useState<number | null>(null);
  const [showManualForm, setShowManualForm] = useState<boolean>(false);
  const [manualMinutes, setManualMinutes] = useState<string>('30');
  const [manualNote, setManualNote] = useState<string>('');
  const [newSubjectName, setNewSubjectName] = useState<string>('');
  const [addingSubject, setAddingSubject] = useState<boolean>(false);

  // Sync audio playback with running/paused state and selected ambient sound
  useEffect(() => {
    if (timer.status === 'running' && ambient !== 'off') {
      soundscape.play(ambient, volume);
    } else if (timer.status !== 'running') {
      soundscape.stop();
    }
  }, [timer.status, ambient, volume]);

  useEffect(() => {
    soundscape.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    return () => {
      soundscape.stop();
    };
  }, []);

  // Main 1-second timer ticker
  useEffect(() => {
    if (timer.status !== 'running') return;

    const interval = window.setInterval(() => {
      setTimer((prev) => {
        if (prev.status !== 'running') return prev;
        const now = Date.now();
        const delta = prev.lastTickAt ? Math.max(1, Math.round((now - prev.lastTickAt) / 1000)) : 1;
        const nextElapsed = prev.elapsedSeconds + delta;

        if (prev.targetSeconds > 0 && nextElapsed >= prev.targetSeconds) {
          soundscape.stop();
          soundscape.playCompletionChime();
          const completedMinutes = Math.max(1, Math.round(prev.targetSeconds / 60));
          setPendingSaveMinutes(completedMinutes);
          return {
            ...prev,
            status: 'idle',
            elapsedSeconds: 0,
            lastTickAt: null,
          };
        }

        return {
          ...prev,
          elapsedSeconds: nextElapsed,
          lastTickAt: now,
        };
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [timer.status, setTimer]);

  // Breathing mood cue cycle (4s inhale - 2s hold - 4s exhale)
  useEffect(() => {
    if (!breathingOpen) return;
    let step = 0;
    const cycle = () => {
      step = (step + 1) % 10;
      if (step < 4) setBreathPhase('inhale');
      else if (step < 6) setBreathPhase('hold');
      else setBreathPhase('exhale');
    };
    const id = window.setInterval(cycle, 1000);
    return () => window.clearInterval(id);
  }, [breathingOpen]);

  const activeSubject = subjects.find((s) => s.id === timer.subjectId) || subjects[0];
  const isCountdown = timer.targetSeconds > 0;
  const displaySeconds = isCountdown
    ? Math.max(0, timer.targetSeconds - timer.elapsedSeconds)
    : timer.elapsedSeconds;

  const ringProgress = isCountdown
    ? Math.min(1, timer.elapsedSeconds / Math.max(1, timer.targetSeconds))
    : Math.min(1, (timer.elapsedSeconds % 3600) / 3600);

  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - ringProgress);

  const selectMode = (mode: Exclude<TimerMode, 'manual'>, seconds: number) => {
    if (timer.status === 'running') return;
    setTimer((prev) => ({
      ...prev,
      mode,
      targetSeconds: seconds,
      elapsedSeconds: 0,
      status: 'idle',
      lastTickAt: null,
    }));
  };

  const handleTogglePlay = () => {
    setTimer((prev) => {
      if (prev.status === 'running') {
        return {...prev, status: 'paused', lastTickAt: null};
      }
      return {...prev, status: 'running', lastTickAt: Date.now()};
    });
  };

  const handleFinishEarly = () => {
    const mins = Math.max(1, Math.round(timer.elapsedSeconds / 60));
    soundscape.stop();
    setTimer((prev) => ({
      ...prev,
      status: 'idle',
      elapsedSeconds: 0,
      lastTickAt: null,
    }));
    setPendingSaveMinutes(mins);
  };

  const handleReset = () => {
    soundscape.stop();
    setTimer((prev) => ({
      ...prev,
      status: 'idle',
      elapsedSeconds: 0,
      lastTickAt: null,
    }));
  };

  const handleAddCustomSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjectName.trim()) return;
    const color = SUBJECT_PALETTE[subjects.length % SUBJECT_PALETTE.length];
    const created = onAddSubject(newSubjectName, color);
    if (created) {
      setTimer((prev) => ({...prev, subjectId: created.id}));
    }
    setNewSubjectName('');
    setAddingSubject(false);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number(manualMinutes);
    if (!Number.isFinite(mins) || mins < 1) return;
    onAddSession({
      durationMinutes: mins,
      subjectId: activeSubject.id,
      mode: 'manual',
      note: manualNote,
    });
    setManualNote('');
    setShowManualForm(false);
  };

  const todaySessions = sessions
    .filter((s) => s.date === todayKey)
    .slice()
    .reverse();

  const dailyPct = Math.min(100, Math.round((stats.todayMinutes / Math.max(1, settings.dailyGoalMinutes)) * 100));

  return (
    <div className={zenMode ? 'fixed inset-0 z-50 overflow-y-auto bg-slate-950 text-slate-100 p-4 sm:p-8 flex items-center justify-center' : ''}>
      <div className={zenMode ? 'w-full max-w-xl' : 'grid grid-cols-1 gap-6 lg:grid-cols-12'}>
        {/* Primary Focus Timer Anchor */}
        <section
          className={
            zenMode
              ? 'rounded-3xl border border-slate-800 bg-slate-900 p-6 sm:p-10 shadow-2xl'
              : 'lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 dark:border-slate-800 dark:bg-slate-900'
          }
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {zenMode ? 'Deep Focus Lock' : 'Focus Studio'}
              </h1>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {activeSubject?.name} · {formatMinutes(stats.todayMinutes)} of {formatMinutes(settings.dailyGoalMinutes)} today
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBreathingOpen((b) => !b)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                  breathingOpen
                    ? 'border-teal-600 bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Wind className="h-4 w-4" />
                <span className="hidden sm:inline">Mood Cue</span>
              </button>
              <button
                type="button"
                onClick={() => setZenMode((z) => !z)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label={zenMode ? 'Exit focus lock' : 'Enter focus lock'}
                title={zenMode ? 'Exit focus lock' : 'Fullscreen focus lock'}
              >
                {zenMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Optional Study Mood Breathing Cue */}
          {breathingOpen && (
            <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 dark:border-teal-900 dark:bg-teal-950/40">
              <div>
                <p className="text-sm font-semibold text-teal-900 dark:text-teal-200">
                  {breathPhase === 'inhale'
                    ? 'Breathe in slowly (4s)'
                    : breathPhase === 'hold'
                      ? 'Hold steady (2s)'
                      : 'Exhale and drop distractions (4s)'}
                </p>
                <p className="text-xs text-teal-700 dark:text-teal-400">
                  Two slow cycles shift your mind from resistance into study mood.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBreathingOpen(false)}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 dark:text-teal-300 dark:hover:bg-teal-900/50"
              >
                Done
              </button>
            </div>
          )}

          {/* Mode Segmented Control */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
            {MODE_PRESETS.map((preset) => {
              const active = timer.mode === preset.mode;
              return (
                <button
                  key={preset.mode}
                  type="button"
                  disabled={timer.status === 'running'}
                  onClick={() => selectMode(preset.mode, preset.seconds)}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Radial Timer Display */}
          <div className="my-6 flex flex-col items-center justify-center">
            <div className="relative flex items-center justify-center">
              <svg className="h-64 w-64 -rotate-90 transform" viewBox="0 0 260 260" aria-hidden="true">
                <circle
                  cx="130"
                  cy="130"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  className={zenMode ? 'text-slate-800' : 'text-slate-100 dark:text-slate-800'}
                />
                <circle
                  cx="130"
                  cy="130"
                  r={radius}
                  fill="none"
                  stroke={activeSubject?.color || '#0d9488'}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-[stroke-dashoffset] duration-500 ease-out"
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                  {timer.status === 'running'
                    ? 'Focusing'
                    : timer.status === 'paused'
                      ? 'Paused'
                      : isCountdown
                        ? 'Ready'
                        : 'Stopwatch'}
                </span>
                <span className="mt-1 font-mono text-5xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
                  {formatClockSeconds(displaySeconds)}
                </span>
                <span className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {timer.elapsedSeconds >= 60
                    ? `${Math.floor(timer.elapsedSeconds / 60)}m logged in block`
                    : isCountdown
                      ? `${Math.round(timer.targetSeconds / 60)}m target`
                      : 'Counts up freely'}
                </span>
              </div>
            </div>

            {/* Primary Controls */}
            <div className="mt-5 flex w-full max-w-sm items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleReset}
                disabled={timer.elapsedSeconds === 0 && timer.status === 'idle'}
                className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Reset timer"
                title="Reset timer"
              >
                <RotateCcw className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-teal-600 px-6 text-sm font-semibold text-white shadow-sm transition-transform active:scale-[0.98] hover:bg-teal-700 whitespace-nowrap"
              >
                {timer.status === 'running' ? (
                  <>
                    <Pause className="h-5 w-5" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-5 w-5" />
                    {timer.status === 'paused' ? 'Resume' : 'Start Focus'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleFinishEarly}
                disabled={timer.elapsedSeconds < 60}
                className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                title="Save completed minutes"
              >
                <Square className="h-4 w-4" />
                Save
              </button>
            </div>
          </div>

          {/* Subject Selection */}
          <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Subject
              </span>
              <button
                type="button"
                onClick={() => setAddingSubject((a) => !a)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:text-teal-700 dark:text-teal-400 min-h-[36px]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Subject
              </button>
            </div>

            {addingSubject && (
              <form onSubmit={handleAddCustomSubject} className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={newSubjectName}
                  onChange={(e) => setNewSubjectName(e.target.value)}
                  placeholder="e.g., Organic Chemistry"
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white dark:bg-teal-600"
                >
                  Add
                </button>
              </form>
            )}

            <div className="mt-2.5 flex flex-wrap gap-2">
              {subjects.map((subject) => {
                const selected = subject.id === activeSubject?.id;
                return (
                  <button
                    key={subject.id}
                    type="button"
                    onClick={() => setTimer((prev) => ({...prev, subjectId: subject.id}))}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                      selected
                        ? 'border-teal-600 bg-teal-50 text-teal-900 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{backgroundColor: subject.color}}
                      aria-hidden="true"
                    />
                    <span className="truncate max-w-[140px]">{subject.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Offline Ambient Soundscape */}
          <div className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <Volume2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span>Offline Study Sound</span>
              </div>
              {ambient !== 'off' && (
                <input
                  type="range"
                  min={0.05}
                  max={0.65}
                  step={0.05}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  aria-label="Ambient sound volume"
                  className="w-28 accent-teal-600"
                />
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {SOUND_OPTIONS.map((opt) => {
                const selected = ambient === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAmbient(opt.id)}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                      selected
                        ? 'bg-slate-900 text-white dark:bg-teal-600'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Secondary Column: Encouragement, Daily Target & Session Log */}
        {!zenMode && (
          <aside className="lg:col-span-5 space-y-6">
            {/* Contextual Encouragement Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-teal-700 dark:text-teal-400">
                <span>Daily Coach</span>
                <span>{encouragement.actionHint}</span>
              </div>
              <h2 className="mt-2 text-lg font-bold text-slate-900 dark:text-slate-100">
                {encouragement.headline}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {encouragement.body}
              </p>

              {stats.canRescueYesterday && (
                <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900/60 dark:bg-amber-950/30">
                  <div className="flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>{settings.streakFreezeTokens} streak shield available</span>
                  </div>
                  <button
                    type="button"
                    onClick={onRescueStreak}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 whitespace-nowrap"
                  >
                    Protect Yesterday
                  </button>
                </div>
              )}
            </div>

            {/* Today's Goal + Streak Summary */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Today's Progress
                  </span>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatMinutes(stats.todayMinutes)}
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Goal {formatMinutes(settings.dailyGoalMinutes)} · {dailyPct}%
                  </span>
                </div>

                <div className="border-l border-slate-100 pl-4 dark:border-slate-800">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Active Streak
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <Flame className="h-5 w-5 text-amber-500 self-center" aria-hidden="true" />
                    <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {stats.currentStreak}d
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Best {stats.bestStreak}d · {stats.consistency14d}% (14d)
                  </span>
                </div>
              </div>

              {/* Daily Goal Progress Bar */}
              <div className="mt-4">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-teal-600 transition-all duration-500"
                    style={{width: `${dailyPct}%`}}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {settings.beatYesterdayEnabled && stats.yesterdayMinutes > 0
                      ? `Beat yesterday target: ${formatMinutes(stats.dailyChallengeMinutes)}`
                      : `Yesterday: ${formatMinutes(stats.yesterdayMinutes)}`}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenNotes}
                    className="font-semibold text-teal-600 hover:underline dark:text-teal-400"
                  >
                    Write today's note
                  </button>
                </div>
              </div>
            </div>

            {/* Today's Study Blocks & Quick Manual Log */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Today's Sessions
                </h3>
                <button
                  type="button"
                  onClick={() => setShowManualForm((s) => !s)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 min-h-[38px]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Log Offline Time
                </button>
              </div>

              {showManualForm && (
                <form
                  onSubmit={handleManualSubmit}
                  className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="manual-mins" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                        Minutes
                      </label>
                      <input
                        id="manual-mins"
                        type="number"
                        min={1}
                        max={600}
                        value={manualMinutes}
                        onChange={(e) => setManualMinutes(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="manual-subject" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                        Subject
                      </label>
                      <select
                        id="manual-subject"
                        value={activeSubject?.id}
                        onChange={(e) => setTimer((prev) => ({...prev, subjectId: e.target.value}))}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      >
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={manualNote}
                    onChange={(e) => setManualNote(e.target.value)}
                    placeholder="Optional note (e.g., Solved textbook chapter 5)"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowManualForm(false)}
                      className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 dark:text-slate-400"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      Save Block
                    </button>
                  </div>
                </form>
              )}

              {todaySessions.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                  No blocks recorded yet today. Tap Start Focus or try the 5-minute ignition preset to build momentum.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                  {todaySessions.map((sess) => {
                    const subj = subjects.find((s) => s.id === sess.subjectId);
                    const timeStr = new Date(sess.startedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    return (
                      <li key={sess.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{backgroundColor: subj?.color || '#0d9488'}}
                              aria-hidden="true"
                            />
                            <span className="truncate">{subj?.name || 'Study'}</span>
                            <span className="font-mono text-xs font-bold tabular-nums text-teal-700 dark:text-teal-400">
                              {formatMinutes(sess.durationMinutes)}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {timeStr} · {sess.mode === 'manual' ? 'Manual log' : `${sess.mode} session`}
                            {sess.note ? ` · ${sess.note}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteSession(sess.id)}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800"
                          aria-label="Delete session"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>
        )}
      </div>

      <CompletionDialog
        open={pendingSaveMinutes !== null}
        durationMinutes={pendingSaveMinutes || 0}
        subject={activeSubject}
        mode={timer.mode}
        todayMinutesAfter={stats.todayMinutes + (pendingSaveMinutes || 0)}
        dailyGoalMinutes={settings.dailyGoalMinutes}
        beatYesterdayAchieved={
          stats.yesterdayMinutes > 0 &&
          stats.todayMinutes + (pendingSaveMinutes || 0) >=
            stats.yesterdayMinutes + settings.progressiveStepMinutes
        }
        onSave={(noteText) => {
          if (pendingSaveMinutes) {
            onAddSession({
              durationMinutes: pendingSaveMinutes,
              subjectId: activeSubject.id,
              mode: timer.mode,
              note: noteText,
            });
          }
          setPendingSaveMinutes(null);
        }}
        onDiscard={() => setPendingSaveMinutes(null)}
      />
    </div>
  );
};
