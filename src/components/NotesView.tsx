import React, {useEffect, useMemo, useState} from 'react';
import {BookOpen, Check, ChevronLeft, ChevronRight} from 'lucide-react';
import {ClarityLevel, DailyNote, StudySession, Subject} from '../types/study';
import {
  addDays,
  formatMinutes,
  formatShortDate,
  getDayAbbrev,
  groupMinutesByDate,
} from '../utils/studyEngine';

interface NotesViewProps {
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
  todayKey: string;
  notes: Record<string, DailyNote>;
  sessions: StudySession[];
  subjects: Subject[];
  onSaveNote: (date: string, patch: Omit<DailyNote, 'date' | 'updatedAt'>) => void;
}

const CLARITY_OPTIONS: Array<{id: ClarityLevel; label: string}> = [
  {id: 'focused', label: 'Focused'},
  {id: 'steady', label: 'Steady'},
  {id: 'struggled', label: 'Struggled'},
];

export const NotesView: React.FC<NotesViewProps> = ({
  selectedDate,
  onSelectDate,
  todayKey,
  notes,
  sessions,
  subjects,
  onSaveNote,
}) => {
  const existing = notes[selectedDate];
  const [studiedSummary, setStudiedSummary] = useState(existing?.studiedSummary || '');
  const [nextMicroStep, setNextMicroStep] = useState(existing?.nextMicroStep || '');
  const [clarity, setClarity] = useState<ClarityLevel>(existing?.clarity || 'steady');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const note = notes[selectedDate];
    setStudiedSummary(note?.studiedSummary || '');
    setNextMicroStep(note?.nextMicroStep || '');
    setClarity(note?.clarity || 'steady');
    setSavedNotice(false);
  }, [selectedDate, notes]);

  const minutesByDate = useMemo(() => groupMinutesByDate(sessions), [sessions]);

  // 7-day strip ending on todayKey (or centered near selectedDate if older)
  const dateStrip = useMemo(() => {
    const days: string[] = [];
    for (let i = 6; i >= 0; i--) {
      days.push(addDays(todayKey, -i));
    }
    return days;
  }, [todayKey]);

  const daySessions = useMemo(
    () => sessions.filter((s) => s.date === selectedDate),
    [sessions, selectedDate]
  );

  const dayMinutes = minutesByDate[selectedDate] || 0;

  // Insight derived from note clarity vs minutes studied
  const reflectionInsight = useMemo(() => {
    const allNotes = Object.values(notes);
    if (allNotes.length < 2) {
      return 'Write a 1-line summary after studying to uncover patterns between your clarity and session length.';
    }
    const focusedMins: number[] = [];
    const struggledMins: number[] = [];
    for (const n of allNotes) {
      const m = minutesByDate[n.date] || 0;
      if (n.clarity === 'focused') focusedMins.push(m);
      if (n.clarity === 'struggled') struggledMins.push(m);
    }
    if (focusedMins.length > 0) {
      const avgFocused = Math.round(focusedMins.reduce((a, b) => a + b, 0) / focusedMins.length);
      return `On days you felt Focused, you averaged ${formatMinutes(avgFocused)} of study. Setting tomorrow's 1st micro-step reduces friction at kickoff.`;
    }
    if (struggledMins.length > 0) {
      return 'Even days that feel hard still build the habit of showing up. Keep your next micro-step tiny enough to start in 2 minutes.';
    }
    return `You have logged ${allNotes.length} daily reflections so far. Consistency grows when you end each day by naming your very first step for tomorrow.`;
  }, [notes, minutesByDate]);

  const recentJournalEntries = useMemo(() => {
    return Object.values(notes)
      .filter((n) => n.studiedSummary.trim() || n.nextMicroStep.trim())
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 10);
  }, [notes]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveNote(selectedDate, {
      studiedSummary: studiedSummary.trim(),
      nextMicroStep: nextMicroStep.trim(),
      clarity,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Daily Study Notes
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Log what you learned and define tomorrow's first micro-step to stay consistent.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectDate(addDays(selectedDate, -1))}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            aria-label="Previous day"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            max={todayKey}
            onChange={(e) => e.target.value && onSelectDate(e.target.value)}
            aria-label="Pick note date"
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          />
          <button
            type="button"
            disabled={selectedDate >= todayKey}
            onClick={() => onSelectDate(addDays(selectedDate, 1))}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            aria-label="Next day"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Horizontal 7-Day Date Scroller */}
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {dateStrip.map((dateKey) => {
          const active = dateKey === selectedDate;
          const mins = minutesByDate[dateKey] || 0;
          const hasNote = Boolean(notes[dateKey]?.studiedSummary);
          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => onSelectDate(dateKey)}
              className={`flex flex-col items-center justify-center rounded-xl border py-2.5 px-1 transition-colors min-h-[64px] ${
                active
                  ? 'border-teal-600 bg-teal-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <span className={`text-[10px] font-semibold ${active ? 'text-teal-100' : 'text-slate-400'}`}>
                {getDayAbbrev(dateKey)}
              </span>
              <span className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                {dateKey.slice(8)}
              </span>
              <span
                className={`mt-1 text-[10px] font-mono tabular-nums ${
                  active ? 'text-white' : mins > 0 ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400'
                }`}
              >
                {mins > 0 ? `${mins}m` : hasNote ? 'note' : '—'}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main Daily Reflection Form */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {selectedDate === todayKey ? 'Today' : formatShortDate(selectedDate)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {formatMinutes(dayMinutes)} studied · {daySessions.length} sessions recorded
              </p>
            </div>
            <BookOpen className="h-5 w-5 text-teal-600 dark:text-teal-400" />
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            <div>
              <label
                htmlFor="daily-studied-summary"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                What did you study today?
              </label>
              <textarea
                id="daily-studied-summary"
                rows={4}
                value={studiedSummary}
                onChange={(e) => setStudiedSummary(e.target.value)}
                placeholder="Summarize key topics, solved problems, or what finally clicked..."
                className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <span className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                How did focus feel?
              </span>
              <div className="mt-2 grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {CLARITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setClarity(opt.id)}
                    className={`rounded-lg py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                      clarity === opt.id
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="next-micro-step"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                Next session's 1st micro-step
              </label>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Shown on your Focus Studio tomorrow so starting requires zero decision fatigue.
              </p>
              <input
                id="next-micro-step"
                type="text"
                value={nextMicroStep}
                onChange={(e) => setNextMicroStep(e.target.value)}
                placeholder="e.g., Review flashcards for 5 mins, then attempt problem #4"
                className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs font-medium text-teal-600 dark:text-teal-400">
                {savedNotice ? 'Saved offline to device' : ''}
              </span>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-700 min-h-[44px]"
              >
                <Check className="h-4 w-4" />
                Save Day Note
              </button>
            </div>
          </form>

          {/* Sessions Logged on Selected Date */}
          {daySessions.length > 0 && (
            <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Study Blocks on {formatShortDate(selectedDate)}
              </h3>
              <ul className="mt-2.5 space-y-2">
                {daySessions.map((sess) => {
                  const subj = subjects.find((s) => s.id === sess.subjectId);
                  return (
                    <li
                      key={sess.id}
                      className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300"
                    >
                      <span className="truncate">
                        {subj?.name || 'Study'}
                        {sess.note ? ` · ${sess.note}` : ''}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-400 shrink-0">
                        {formatMinutes(sess.durationMinutes)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>

        {/* Pattern Insight + Journal History */}
        <aside className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Insight from Your Notes
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {reflectionInsight}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Recent Reflections
            </h2>

            {recentJournalEntries.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                Your saved study notes will appear here so you can trace progress week by week.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {recentJournalEntries.map((entry) => (
                  <li key={entry.date} className="py-3 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => onSelectDate(entry.date)}
                      className="w-full text-left group"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-800 group-hover:text-teal-600 dark:text-slate-200 dark:group-hover:text-teal-400">
                          {formatShortDate(entry.date)}
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatMinutes(minutesByDate[entry.date] || 0)} · {entry.clarity}
                        </span>
                      </div>
                      {entry.studiedSummary && (
                        <p className="mt-1 line-clamp-2 text-sm text-slate-700 dark:text-slate-300">
                          {entry.studiedSummary}
                        </p>
                      )}
                      {entry.nextMicroStep && (
                        <p className="mt-1 text-xs text-teal-700 dark:text-teal-400">
                          Next: {entry.nextMicroStep}
                        </p>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
