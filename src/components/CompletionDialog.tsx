import React, {useState} from 'react';
import {CheckCircle2, Sparkles, VolumeX, X} from 'lucide-react';
import {Subject, TimerMode} from '../types/study';
import {formatMinutes} from '../utils/studyEngine';

interface CompletionDialogProps {
  open: boolean;
  durationMinutes: number;
  subject: Subject | undefined;
  mode: TimerMode;
  todayMinutesAfter: number;
  dailyGoalMinutes: number;
  beatYesterdayAchieved: boolean;
  alarmRinging?: boolean;
  onStopAlarm?: () => void;
  onSave: (noteText: string) => void;
  onDiscard: () => void;
}

export const CompletionDialog: React.FC<CompletionDialogProps> = ({
  open,
  durationMinutes,
  subject,
  todayMinutesAfter,
  dailyGoalMinutes,
  beatYesterdayAchieved,
  alarmRinging = false,
  onStopAlarm,
  onSave,
  onDiscard,
}) => {
  const [noteText, setNoteText] = useState('');

  if (!open) return null;

  const pct = Math.min(100, Math.round((todayMinutesAfter / Math.max(1, dailyGoalMinutes)) * 100));

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm text-slate-900 dark:text-slate-100"
      role="dialog"
      aria-modal="true"
      aria-labelledby="completion-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/70 dark:text-teal-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h3
                id="completion-title"
                className="text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                {formatMinutes(durationMinutes)} complete
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {subject?.name || 'General Study'} · {pct}% of daily goal reached
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onStopAlarm?.();
              onDiscard();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            aria-label="Discard session"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {alarmRinging && onStopAlarm && (
          <button
            type="button"
            onClick={onStopAlarm}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200 dark:hover:bg-amber-900/60"
          >
            <VolumeX className="h-4 w-4" />
            Stop Ringing Sound
          </button>
        )}

        {beatYesterdayAchieved && (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-teal-50 px-3.5 py-2.5 text-xs font-medium text-teal-900 dark:bg-teal-950/60 dark:text-teal-200">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>You surpassed yesterday's study total. Momentum is on your side.</span>
          </div>
        )}

        <div className="mt-5">
          <label
            htmlFor="session-quick-note"
            className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
          >
            What did you cover in this block?
          </label>
          <textarea
            id="session-quick-note"
            rows={3}
            value={noteText}
            onChange={(e) => {
              if (alarmRinging) onStopAlarm?.();
              setNoteText(e.target.value);
            }}
            placeholder="e.g., Finished chapter 3 notes and solved 4 practice problems..."
            className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 caret-teal-600 placeholder:text-slate-500 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-teal-400 dark:focus:bg-slate-950"
          />
        </div>

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              onStopAlarm?.();
              onDiscard();
            }}
            className="flex-1 rounded-xl border border-slate-300 bg-white py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 min-h-[44px]"
          >
            Discard
          </button>
          <button
            type="button"
            onClick={() => {
              onStopAlarm?.();
              onSave(noteText);
              setNoteText('');
            }}
            className="flex-[2] rounded-xl bg-teal-600 py-3 text-sm font-semibold text-white hover:bg-teal-700 min-h-[44px]"
          >
            Save Session
          </button>
        </div>
      </div>
    </div>
  );
};
