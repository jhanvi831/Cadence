import React from 'react';
import {Flame, Pause, Play, X} from 'lucide-react';
import {PersistedTimerState} from '../types/study';
import {formatClockSeconds, formatMinutes, StreakStats} from '../utils/studyEngine';

interface FloatingMiniWidgetProps {
  open: boolean;
  timer: PersistedTimerState;
  stats: StreakStats;
  dailyGoalMinutes: number;
  onTogglePlay: () => void;
  onClose: () => void;
  onOpenFocus: () => void;
}

export const FloatingMiniWidget: React.FC<FloatingMiniWidgetProps> = ({
  open,
  timer,
  stats,
  dailyGoalMinutes,
  onTogglePlay,
  onClose,
  onOpenFocus,
}) => {
  if (!open) return null;

  const isCountdown = timer.targetSeconds > 0;
  const displaySeconds = isCountdown
    ? Math.max(0, timer.targetSeconds - timer.elapsedSeconds)
    : timer.elapsedSeconds;
  const pct = Math.min(100, Math.round((stats.todayMinutes / Math.max(1, dailyGoalMinutes)) * 100));

  return (
    <div className="fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-40 w-64 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenFocus}
          className="text-xs font-bold text-teal-600 hover:underline dark:text-teal-400"
        >
          Cadence Mini
        </button>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-amber-500">
            <Flame className="h-3.5 w-3.5" />
            {stats.currentStreak}d
          </span>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            aria-label="Close mini widget"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-3">
        <div>
          <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {formatClockSeconds(displaySeconds)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Today: {formatMinutes(stats.todayMinutes)} ({pct}%)
          </div>
        </div>

        <button
          type="button"
          onClick={onTogglePlay}
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600 text-white hover:bg-teal-700"
          aria-label={timer.status === 'running' ? 'Pause focus timer' : 'Start focus timer'}
        >
          {timer.status === 'running' ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
        </button>
      </div>
    </div>
  );
};
