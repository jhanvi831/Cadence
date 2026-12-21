import React, {useEffect, useRef, useState} from 'react';
import {
  BellRing,
  Check,
  Flame,
  Maximize2,
  Minimize2,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Square,
  Trash2,
  Volume2,
  Wind,
  X,
} from 'lucide-react';
import {
  AmbientSound,
  GoalSettings,
  PersistedTimerState,
  StudySession,
  Subject,
  TimerMode,
} from '../types/study';
import {showStudyNotification} from '../utils/notifications';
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
  onUpdateSubject: (id: string, name: string, color: string) => void;
  onRemoveSubject: (id: string) => void;
  onClearAllSubjects: () => void;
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
  {id: 'brown', label: 'Warm Drone'},
  {id: 'alpha', label: 'Calm Pad'},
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
  onUpdateSubject,
  onRemoveSubject,
  onClearAllSubjects,
  onRescueStreak,
  onOpenNotes,
}) => {
  const [ambient, setAmbient] = useState<AmbientSound>('off');
  const [volume, setVolume] = useState<number>(0.6);
  const [zenMode, setZenMode] = useState<boolean>(false);
  const [breathingOpen, setBreathingOpen] = useState<boolean>(false);
  const [breathPhase, setBreathPhase] = useState<'inhale' | 'hold' | 'exhale'>('inhale');
  const [pendingSaveMinutes, setPendingSaveMinutes] = useState<number | null>(null);
  const [alarmRinging, setAlarmRinging] = useState<boolean>(false);
  const [showManualForm, setShowManualForm] = useState<boolean>(false);
  const [manualMinutes, setManualMinutes] = useState<string>('30');
  const [manualNote, setManualNote] = useState<string>('');
  const [newSubjectName, setNewSubjectName] = useState<string>('');
  const [newSubjectColor, setNewSubjectColor] = useState<string>(SUBJECT_PALETTE[0]);
  const [addingSubject, setAddingSubject] = useState<boolean>(false);
  const [managingSubjects, setManagingSubjects] = useState<boolean>(false);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<string>('');
  const [editingColor, setEditingColor] = useState<string>(SUBJECT_PALETTE[0]);

  const timerRef = useRef(timer);
  timerRef.current = timer;

  const activeSubject = subjects.find((s) => s.id === timer.subjectId) || subjects[0];
  const activeSubjectId = activeSubject?.id || 'general';
  const activeSubjectName = activeSubject?.name || 'General Study';
  const activeSubjectColor = activeSubject?.color || '#0d9488';

  const triggerTimerComplete = (completedMinutes: number, subjectName: string) => {
    soundscape.stop();
    soundscape.startCompletionAlarm();
    setAlarmRinging(true);
    setPendingSaveMinutes(completedMinutes);
    void showStudyNotification(`${completedMinutes}m study session complete!`, {
      body: `Great work on ${subjectName}. Tap to log what you studied.`,
      tag: 'cadence-timer-complete',
      vibrate: [250, 120, 250, 120, 400],
    });
  };

  // Stop ambient sound on unmount
  useEffect(() => {
    return () => {
      soundscape.stop();
      soundscape.stopCompletionAlarm();
    };
  }, []);

  // Keep ambient audio strictly synced with selected sound + volume
  useEffect(() => {
    if (ambient === 'off') {
      soundscape.stop();
    } else if (timer.status === 'running') {
      soundscape.play(ambient, volume);
    }
  }, [ambient, timer.status, volume]);

  useEffect(() => {
    soundscape.setVolume(volume);
  }, [volume]);

  // Main 1-second timer ticker (side-effects kept OUTSIDE setTimer updater)
  useEffect(() => {
    if (timer.status !== 'running') return;

    const interval = window.setInterval(() => {
      const current = timerRef.current;
      if (current.status !== 'running') return;

      const now = Date.now();
      const delta = current.lastTickAt
        ? Math.max(1, Math.round((now - current.lastTickAt) / 1000))
        : 1;
      const nextElapsed = current.elapsedSeconds + delta;

      if (current.targetSeconds > 0 && nextElapsed >= current.targetSeconds) {
        const completedMinutes = Math.max(1, Math.round(current.targetSeconds / 60));
        setTimer((prev) => ({
          ...prev,
          status: 'idle',
          elapsedSeconds: 0,
          lastTickAt: null,
        }));
        triggerTimerComplete(completedMinutes, activeSubjectName);
        return;
      }

      setTimer((prev) => {
        if (prev.status !== 'running') return prev;
        return {
          ...prev,
          elapsedSeconds: nextElapsed,
          lastTickAt: now,
        };
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [timer.status, setTimer, activeSubjectName]);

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
    // Unlock audio immediately inside user tap gesture for Android Chrome
    soundscape.unlock();
    soundscape.stopCompletionAlarm();
    setAlarmRinging(false);

    if (timer.status === 'running') {
      soundscape.stop();
      setTimer((prev) => ({...prev, status: 'paused', lastTickAt: null}));
    } else {
      if (ambient !== 'off') {
        soundscape.play(ambient, volume);
      }
      setTimer((prev) => ({...prev, status: 'running', lastTickAt: Date.now()}));
    }
  };

  const handleSelectSound = (mode: AmbientSound) => {
    soundscape.unlock();
    if (mode === 'off') {
      // Immediately kill any active sound synchronously
      soundscape.stop();
      setAmbient('off');
      return;
    }
    setAmbient(mode);
    // Let user preview & listen immediately when choosing a calming track
    soundscape.play(mode, volume);
  };

  const handleTestAlarm = () => {
    soundscape.unlock();
    soundscape.playCompletionChime();
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([180, 90, 180]);
      } catch {
        // Ignore
      }
    }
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
    soundscape.stopCompletionAlarm();
    setAlarmRinging(false);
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
    const created = onAddSubject(newSubjectName, newSubjectColor);
    if (created) {
      setTimer((prev) => ({...prev, subjectId: created.id}));
    }
    setNewSubjectName('');
    setNewSubjectColor(SUBJECT_PALETTE[(subjects.length + 1) % SUBJECT_PALETTE.length]);
    setAddingSubject(false);
  };

  const startEditingSubject = (subject: Subject) => {
    setEditingSubjectId(subject.id);
    setEditingName(subject.name);
    setEditingColor(subject.color);
  };

  const handleSaveEditSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSubjectId || !editingName.trim()) return;
    onUpdateSubject(editingSubjectId, editingName, editingColor);
    setEditingSubjectId(null);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number(manualMinutes);
    if (!Number.isFinite(mins) || mins < 1) return;
    onAddSession({
      durationMinutes: mins,
      subjectId: activeSubjectId,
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

  const dailyPct = Math.min(
    100,
    Math.round((stats.todayMinutes / Math.max(1, settings.dailyGoalMinutes)) * 100)
  );

  return (
    <>
      <div
        className={
          zenMode
            ? 'fixed inset-0 z-50 overflow-y-auto bg-slate-950 text-slate-100 p-4 sm:p-8 flex items-center justify-center'
            : ''
        }
      >
        <div className={zenMode ? 'w-full max-w-xl' : 'grid grid-cols-1 gap-6 lg:grid-cols-12'}>
          {/* Primary Focus Timer Anchor */}
          <section
            className={
              zenMode
                ? 'rounded-3xl border border-slate-800 bg-slate-900 text-slate-100 p-6 sm:p-10 shadow-2xl'
                : 'lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 dark:border-slate-800 dark:bg-slate-900'
            }
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h1
                  className={`text-xl sm:text-2xl font-bold tracking-tight ${
                    zenMode ? 'text-white' : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {zenMode ? 'Deep Focus Lock' : 'Focus Studio'}
                </h1>
                <p
                  className={`mt-0.5 text-xs sm:text-sm ${
                    zenMode ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {activeSubjectName} · {formatMinutes(stats.todayMinutes)} of{' '}
                  {formatMinutes(settings.dailyGoalMinutes)} today
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBreathingOpen((b) => !b)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                    breathingOpen
                      ? 'border-teal-600 bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                      : zenMode
                        ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Wind className="h-4 w-4" />
                  <span className="hidden sm:inline">Mood Cue</span>
                </button>
                <button
                  type="button"
                  onClick={() => setZenMode((z) => !z)}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                    zenMode
                      ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                  aria-label={zenMode ? 'Exit focus lock' : 'Enter focus lock'}
                  title={zenMode ? 'Exit focus lock' : 'Fullscreen focus lock'}
                >
                  {zenMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Optional Study Mood Breathing Cue */}
            {breathingOpen && (
              <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-teal-200 bg-teal-50/80 px-4 py-3 text-teal-900 dark:border-teal-900 dark:bg-teal-950/50 dark:text-teal-100">
                <div>
                  <p className="text-sm font-semibold">
                    {breathPhase === 'inhale'
                      ? 'Breathe in slowly (4s)'
                      : breathPhase === 'hold'
                        ? 'Hold steady (2s)'
                        : 'Exhale and drop distractions (4s)'}
                  </p>
                  <p className="text-xs text-teal-700 dark:text-teal-300">
                    Two slow cycles shift your mind from resistance into study mood.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBreathingOpen(false)}
                  className="rounded-lg px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 dark:text-teal-200 dark:hover:bg-teal-900/50"
                >
                  Done
                </button>
              </div>
            )}

            {/* Mode Segmented Control */}
            <div
              className={`mt-5 grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-xl p-1 ${
                zenMode ? 'bg-slate-800' : 'bg-slate-100 dark:bg-slate-800/80'
              }`}
            >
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
                        ? zenMode
                          ? 'bg-slate-950 text-white shadow-sm'
                          : 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                        : zenMode
                          ? 'text-slate-300 hover:text-white disabled:opacity-50'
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
                    stroke={activeSubjectColor}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    className="transition-[stroke-dashoffset] duration-500 ease-out"
                  />
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span
                    className={`text-xs font-semibold tracking-wide ${
                      zenMode ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {timer.status === 'running'
                      ? 'Focusing'
                      : timer.status === 'paused'
                        ? 'Paused'
                        : isCountdown
                          ? 'Ready'
                          : 'Stopwatch'}
                  </span>
                  <span
                    className={`mt-1 font-mono text-5xl font-bold tracking-tight tabular-nums ${
                      zenMode ? 'text-white' : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {formatClockSeconds(displaySeconds)}
                  </span>
                  <span
                    className={`mt-2 text-xs font-medium ${
                      zenMode ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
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
                  className={`flex h-12 w-12 items-center justify-center rounded-xl border transition-colors disabled:opacity-40 ${
                    zenMode
                      ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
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
                  className={`flex h-12 items-center justify-center gap-1.5 rounded-xl border px-4 text-xs font-semibold transition-colors disabled:opacity-40 whitespace-nowrap ${
                    zenMode
                      ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                  title="Save completed minutes"
                >
                  <Square className="h-4 w-4" />
                  Save
                </button>
              </div>
            </div>

            {/* Subject Selection & Full Edit/Remove Controls */}
            <div
              className={`border-t pt-5 ${
                zenMode ? 'border-slate-800' : 'border-slate-100 dark:border-slate-800'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`text-xs font-semibold ${
                    zenMode ? 'text-slate-300' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Subject {subjects.length === 0 ? '(none added yet)' : ''}
                </span>
                <div className="flex items-center gap-3">
                  {subjects.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setManagingSubjects((m) => !m);
                        setEditingSubjectId(null);
                      }}
                      className={`inline-flex items-center gap-1 text-xs font-semibold min-h-[36px] ${
                        managingSubjects
                          ? 'text-teal-600 dark:text-teal-400'
                          : zenMode
                            ? 'text-slate-300 hover:text-white'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      {managingSubjects ? 'Done' : 'Manage'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setAddingSubject((a) => !a)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:text-teal-700 dark:text-teal-400 min-h-[36px]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Subject
                  </button>
                </div>
              </div>

              {addingSubject && (
                <form onSubmit={handleAddCustomSubject} className="mt-2.5 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newSubjectName}
                      onChange={(e) => setNewSubjectName(e.target.value)}
                      placeholder="e.g., Organic Chemistry"
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-teal-600 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Color
                    </span>
                    {SUBJECT_PALETTE.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewSubjectColor(c)}
                        aria-label={`Select color ${c}`}
                        className={`h-5 w-5 rounded-full transition-transform ${
                          newSubjectColor === c ? 'scale-110 ring-2 ring-offset-2 ring-teal-500 dark:ring-offset-slate-950' : ''
                        }`}
                        style={{backgroundColor: c}}
                      />
                    ))}
                  </div>
                </form>
              )}

              {/* Manage Mode: Rename, recolor, delete individual or clear all */}
              {managingSubjects ? (
                <div className="mt-3 space-y-2">
                  {subjects.map((subject) => {
                    const isEditing = editingSubjectId === subject.id;
                    return (
                      <div
                        key={subject.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-950"
                      >
                        {isEditing ? (
                          <form onSubmit={handleSaveEditSubject} className="space-y-2">
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                                autoFocus
                              />
                              <button
                                type="submit"
                                className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 text-white hover:bg-teal-700"
                                aria-label="Save subject rename"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingSubjectId(null)}
                                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                                aria-label="Cancel rename"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                            <div className="flex items-center gap-2">
                              {SUBJECT_PALETTE.map((c) => (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() => setEditingColor(c)}
                                  aria-label={`Set color ${c}`}
                                  className={`h-5 w-5 rounded-full ${
                                    editingColor === c ? 'ring-2 ring-offset-2 ring-teal-500 dark:ring-offset-slate-950' : ''
                                  }`}
                                  style={{backgroundColor: c}}
                                />
                              ))}
                            </div>
                          </form>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="h-3 w-3 rounded-full shrink-0"
                                style={{backgroundColor: subject.color}}
                                aria-hidden="true"
                              />
                              <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                                {subject.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditingSubject(subject)}
                                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-white hover:text-teal-600 dark:text-slate-300 dark:hover:bg-slate-800"
                                aria-label={`Rename ${subject.name}`}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveSubject(subject.id)}
                                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-rose-600 dark:text-slate-400 dark:hover:bg-slate-800"
                                aria-label={`Delete ${subject.name}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllSubjects();
                        setManagingSubjects(false);
                        setAddingSubject(true);
                      }}
                      className="text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
                    >
                      Remove all subjects
                    </button>
                  </div>
                </div>
              ) : subjects.length === 0 ? (
                <div className="mt-2.5 rounded-xl border border-dashed border-slate-300 px-3.5 py-3 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  No custom subjects yet. Timer sessions will log under <strong>General Study</strong> until you tap <strong>Add Subject</strong>.
                </div>
              ) : (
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
                            : zenMode
                              ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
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
              )}
            </div>

            {/* Offline Ambient Soundscape + Test Alarm Ring */}
            <div
              className={`mt-5 border-t pt-5 ${
                zenMode ? 'border-slate-800' : 'border-slate-100 dark:border-slate-800'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  className={`flex items-center gap-2 text-xs font-semibold ${
                    zenMode ? 'text-slate-300' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Volume2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  <span>Calming Study Sound</span>
                </div>

                <div className="flex items-center gap-3">
                  {ambient !== 'off' && (
                    <input
                      type="range"
                      min={0.1}
                      max={1.0}
                      step={0.05}
                      value={volume}
                      onChange={(e) => setVolume(Number(e.target.value))}
                      aria-label="Ambient sound volume"
                      className="w-24 accent-teal-600"
                    />
                  )}
                  <button
                    type="button"
                    onClick={handleTestAlarm}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors min-h-[32px] ${
                      zenMode
                        ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                    title="Preview timer completion ring"
                  >
                    <BellRing className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                    Test Ring
                  </button>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {SOUND_OPTIONS.map((opt) => {
                  const selected = ambient === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectSound(opt.id)}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                        selected
                          ? 'bg-slate-900 text-white dark:bg-teal-600'
                          : zenMode
                            ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <p
                className={`mt-2 text-[11px] ${
                  zenMode ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Tap any track to preview it live. Tap Quiet anytime to stop immediately.
              </p>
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
                        <label
                          htmlFor="manual-mins"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          Minutes
                        </label>
                        <input
                          id="manual-mins"
                          type="number"
                          min={1}
                          max={600}
                          value={manualMinutes}
                          onChange={(e) => setManualMinutes(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="manual-subject"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          Subject
                        </label>
                        <select
                          id="manual-subject"
                          value={activeSubjectId}
                          onChange={(e) => setTimer((prev) => ({...prev, subjectId: e.target.value}))}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                        >
                          {subjects.length === 0 ? (
                            <option value="general">General Study</option>
                          ) : (
                            subjects.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))
                          )}
                        </select>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={manualNote}
                      onChange={(e) => setManualNote(e.target.value)}
                      placeholder="Optional note (e.g., Solved textbook chapter 5)"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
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
                        <li
                          key={sess.id}
                          className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{backgroundColor: subj?.color || '#0d9488'}}
                                aria-hidden="true"
                              />
                              <span className="truncate">{subj?.name || 'General Study'}</span>
                              <span className="font-mono text-xs font-bold tabular-nums text-teal-700 dark:text-teal-400">
                                {formatMinutes(sess.durationMinutes)}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {timeStr} ·{' '}
                              {sess.mode === 'manual' ? 'Manual log' : `${sess.mode} session`}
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
      </div>

      {/* Rendered outside zenMode container so text color never leaks */}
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
        alarmRinging={alarmRinging}
        onStopAlarm={() => {
          soundscape.stopCompletionAlarm();
          setAlarmRinging(false);
        }}
        onSave={(noteText) => {
          soundscape.stopCompletionAlarm();
          setAlarmRinging(false);
          if (pendingSaveMinutes) {
            onAddSession({
              durationMinutes: pendingSaveMinutes,
              subjectId: activeSubjectId,
              mode: timer.mode,
              note: noteText,
            });
          }
          setPendingSaveMinutes(null);
        }}
        onDiscard={() => {
          soundscape.stopCompletionAlarm();
          setAlarmRinging(false);
          setPendingSaveMinutes(null);
        }}
      />
    </>
  );
};
