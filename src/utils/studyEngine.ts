import {DailyNote, GoalSettings, StudySession, StudyStoreData, Subject} from '../types/study';

export const DEFAULT_SUBJECTS: Subject[] = [
  {id: 'math', name: 'Mathematics', color: '#0d9488'},
  {id: 'cs', name: 'Computer Science', color: '#2563eb'},
  {id: 'reading', name: 'Reading & Theory', color: '#7c3aed'},
  {id: 'practice', name: 'Practice Problems', color: '#d97706'},
  {id: 'language', name: 'Languages', color: '#db2777'},
];

export const DEFAULT_SETTINGS: GoalSettings = {
  dailyGoalMinutes: 90,
  progressiveStepMinutes: 5,
  beatYesterdayEnabled: true,
  reminderEnabled: true,
  reminderTime: '19:30',
  morningKickoffEnabled: false,
  morningKickoffTime: '09:00',
  streakFreezeTokens: 1,
  frozenDates: [],
};

export const INITIAL_STORE: StudyStoreData = {
  subjects: DEFAULT_SUBJECTS,
  sessions: [],
  notes: {},
  settings: DEFAULT_SETTINGS,
  isSampleData: false,
};

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function addDays(dateKey: string, delta: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + delta);
  return getLocalDateKey(dt);
}

export function formatMinutes(totalMinutes: number): string {
  const rounded = Math.round(totalMinutes);
  if (rounded < 60) return `${rounded}m`;
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
}

export function formatClockSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatShortDate(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  return dt.toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
}

export function getDayAbbrev(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  return dt.toLocaleDateString(undefined, {weekday: 'short'}).slice(0, 2);
}

export function groupMinutesByDate(sessions: StudySession[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const s of sessions) {
    map[s.date] = (map[s.date] || 0) + s.durationMinutes;
  }
  return map;
}

export interface StreakStats {
  currentStreak: number;
  bestStreak: number;
  totalMinutes: number;
  todayMinutes: number;
  yesterdayMinutes: number;
  dailyChallengeMinutes: number;
  goalMetDays14d: number;
  activeDays14d: number;
  consistency14d: number;
  canRescueYesterday: boolean;
  beatYesterdayAchieved: boolean;
}

export function computeStreakStats(
  sessions: StudySession[],
  settings: GoalSettings,
  todayKey: string = getLocalDateKey()
): StreakStats {
  const byDate = groupMinutesByDate(sessions);
  const frozenSet = new Set(settings.frozenDates);
  const minActive = 5; // 5+ min counts as showing up to protect consistency

  const isDayCounted = (key: string) => (byDate[key] || 0) >= minActive || frozenSet.has(key);

  const todayMinutes = byDate[todayKey] || 0;
  const yesterdayKey = addDays(todayKey, -1);
  const yesterdayMinutes = byDate[yesterdayKey] || 0;

  // Current streak: include today if active, otherwise count backward from yesterday
  let currentStreak = 0;
  let cursor = isDayCounted(todayKey) ? todayKey : yesterdayKey;
  while (isDayCounted(cursor)) {
    if ((byDate[cursor] || 0) >= minActive) {
      currentStreak += 1;
    } else if (frozenSet.has(cursor)) {
      currentStreak += 1;
    }
    cursor = addDays(cursor, -1);
  }

  // Can rescue yesterday if today is not yet broken, yesterday had 0 min & wasn't frozen, day before yesterday was active, and user has freeze token
  const dayBeforeYesterday = addDays(todayKey, -2);
  const canRescueYesterday =
    (byDate[yesterdayKey] || 0) < minActive &&
    !frozenSet.has(yesterdayKey) &&
    (byDate[dayBeforeYesterday] || 0) >= minActive &&
    settings.streakFreezeTokens > 0;

  // Best streak over all recorded dates
  const allDateKeys = Array.from(new Set([...Object.keys(byDate), ...settings.frozenDates])).sort();
  let bestStreak = currentStreak;
  if (allDateKeys.length > 0) {
    let run = 0;
    let prev: string | null = null;
    for (const k of allDateKeys) {
      if (!isDayCounted(k)) continue;
      if (prev && addDays(prev, 1) === k) {
        run += 1;
      } else {
        run = 1;
      }
      if (run > bestStreak) bestStreak = run;
      prev = k;
    }
  }

  let activeDays14d = 0;
  let goalMetDays14d = 0;
  for (let i = 0; i < 14; i++) {
    const k = addDays(todayKey, -i);
    const mins = byDate[k] || 0;
    if (mins >= minActive || frozenSet.has(k)) activeDays14d += 1;
    if (mins >= settings.dailyGoalMinutes) goalMetDays14d += 1;
  }

  const totalMinutes = sessions.reduce((acc, s) => acc + s.durationMinutes, 0);

  const dailyChallengeMinutes = settings.beatYesterdayEnabled
    ? yesterdayMinutes > 0
      ? Math.min(settings.dailyGoalMinutes + 60, yesterdayMinutes + settings.progressiveStepMinutes)
      : Math.min(settings.dailyGoalMinutes, 25)
    : settings.dailyGoalMinutes;

  const beatYesterdayAchieved = yesterdayMinutes > 0 && todayMinutes >= yesterdayMinutes + settings.progressiveStepMinutes;

  return {
    currentStreak,
    bestStreak,
    totalMinutes,
    todayMinutes,
    yesterdayMinutes,
    dailyChallengeMinutes,
    goalMetDays14d,
    activeDays14d,
    consistency14d: Math.round((activeDays14d / 14) * 100),
    canRescueYesterday,
    beatYesterdayAchieved,
  };
}

export interface EncouragementMessage {
  headline: string;
  body: string;
  actionHint: string;
  tone: 'ignite' | 'momentum' | 'victory' | 'rescue';
}

export function getContextualEncouragement(
  stats: StreakStats,
  settings: GoalSettings,
  notes: Record<string, DailyNote>,
  sessions: StudySession[],
  todayKey: string = getLocalDateKey()
): EncouragementMessage {
  const hour = new Date().getHours();
  const yesterdayKey = addDays(todayKey, -1);
  const yesterdayNote = notes[yesterdayKey];
  const todayGoal = settings.dailyGoalMinutes;
  const remainingToGoal = Math.max(0, todayGoal - stats.todayMinutes);
  const remainingToBeat = Math.max(0, stats.dailyChallengeMinutes - stats.todayMinutes);

  if (stats.todayMinutes === 0) {
    if (yesterdayNote?.nextMicroStep) {
      return {
        headline: 'Pick up right where you left off',
        body: `Yesterday you wrote your next step: "${yesterdayNote.nextMicroStep}". Start with just 5 minutes to cross the starting line.`,
        actionHint: 'Tap 5m Ignition below',
        tone: 'ignite',
      };
    }
    if (stats.currentStreak >= 3) {
      return {
        headline: `Protect your ${stats.currentStreak}-day chain`,
        body:
          hour >= 19
            ? `Evening check-in: even a 10-minute review keeps your ${stats.currentStreak}-day rhythm alive before midnight.`
            : `You have shown up ${stats.currentStreak} days straight. A short morning block locks in momentum early.`,
        actionHint: `${stats.dailyChallengeMinutes}m beats yesterday's pace`,
        tone: hour >= 19 ? 'rescue' : 'ignite',
      };
    }
    if (stats.canRescueYesterday) {
      return {
        headline: 'Missed yesterday? Do not miss twice.',
        body: 'Inconsistency breaks when you return the very next day. Use a 5-minute starter or apply your earned streak shield.',
        actionHint: 'One session restarts your momentum',
        tone: 'rescue',
      };
    }
    return {
      headline: 'Win the first five minutes',
      body: `Your daily goal is ${formatMinutes(todayGoal)}, but starting is 80% of the battle. Commit to five quiet minutes first.`,
      actionHint: 'No perfection required today',
      tone: 'ignite',
    };
  }

  if (stats.todayMinutes >= todayGoal && stats.beatYesterdayAchieved) {
    return {
      headline: 'Daily goal cleared and yesterday beaten',
      body: `You logged ${formatMinutes(stats.todayMinutes)} today—${formatMinutes(
        stats.todayMinutes - stats.yesterdayMinutes
      )} more than yesterday. Capture what clicked in your daily note while it is fresh.`,
      actionHint: `${stats.currentStreak}-day active streak`,
      tone: 'victory',
    };
  }

  if (stats.todayMinutes >= todayGoal) {
    return {
      headline: `Daily target of ${formatMinutes(todayGoal)} complete`,
      body: `Consistency compounds quietly. You finished your commitment for today—rest well or log a reflection note.`,
      actionHint: `${stats.activeDays14d} of last 14 days active`,
      tone: 'victory',
    };
  }

  if (stats.yesterdayMinutes > 0 && remainingToBeat > 0 && remainingToBeat <= 20) {
    return {
      headline: `Only ${remainingToBeat}m to beat yesterday`,
      body: `Yesterday you studied ${formatMinutes(stats.yesterdayMinutes)}. One focused sprint puts today ahead of yesterday.`,
      actionHint: `${formatMinutes(remainingToGoal)} left for full daily goal`,
      tone: 'momentum',
    };
  }

  const recentAvg =
    sessions.length > 0
      ? Math.round(sessions.slice(-10).reduce((sum, s) => sum + s.durationMinutes, 0) / Math.min(10, sessions.length))
      : 25;

  return {
    headline: `${formatMinutes(stats.todayMinutes)} banked today`,
    body: `You are ${formatMinutes(remainingToGoal)} away from your ${formatMinutes(todayGoal)} goal. Your recent sessions average ${recentAvg} minutes.`,
    actionHint: 'Stay steady, one block at a time',
    tone: 'momentum',
  };
}

export function computeTimeOfDayInsights(sessions: StudySession[], notes: Record<string, DailyNote>) {
  const buckets = [
    {id: 'morning', label: 'Morning (5a–12p)', minutes: 0, count: 0},
    {id: 'afternoon', label: 'Afternoon (12p–5p)', minutes: 0, count: 0},
    {id: 'evening', label: 'Evening (5p–9p)', minutes: 0, count: 0},
    {id: 'night', label: 'Night (9p–5a)', minutes: 0, count: 0},
  ];

  for (const s of sessions) {
    const h = new Date(s.startedAt).getHours();
    if (h >= 5 && h < 12) {
      buckets[0].minutes += s.durationMinutes;
      buckets[0].count += 1;
    } else if (h >= 12 && h < 17) {
      buckets[1].minutes += s.durationMinutes;
      buckets[1].count += 1;
    } else if (h >= 17 && h < 21) {
      buckets[2].minutes += s.durationMinutes;
      buckets[2].count += 1;
    } else {
      buckets[3].minutes += s.durationMinutes;
      buckets[3].count += 1;
    }
  }

  const bestBucket = [...buckets].sort((a, b) => b.minutes - a.minutes)[0];
  const noteValues = Object.values(notes);
  const focusedDays = noteValues.filter((n) => n.clarity === 'focused').length;

  return {
    buckets,
    bestWindow: bestBucket && bestBucket.minutes > 0 ? bestBucket.label : null,
    totalNotes: noteValues.length,
    focusedDays,
  };
}

export function generateSampleStudyData(todayKey: string = getLocalDateKey()): StudyStoreData {
  const sessions: StudySession[] = [];
  const notes: Record<string, DailyNote> = {};
  const pattern = [40, 55, 0, 35, 60, 75, 80, 95, 50, 90, 105, 110, 65, 45];
  const subjectIds = DEFAULT_SUBJECTS.map((s) => s.id);
  const sampleNotes = [
    {studied: 'Linear algebra eigenvalues and practice sets', next: 'Solve 5 matrix diagonalization problems', clarity: 'focused' as const},
    {studied: 'Data structures: graph traversal BFS/DFS', next: 'Implement Dijkstra cleanly without notes', clarity: 'steady' as const},
    {studied: 'Read two chapters on memory consolidation', next: 'Write 3 flashcard summaries', clarity: 'focused' as const},
    {studied: 'Timed problem set under 45-minute clock', next: 'Review two missed edge cases', clarity: 'struggled' as const},
  ];

  for (let i = 13; i >= 0; i--) {
    const dateKey = addDays(todayKey, -i);
    const totalMin = pattern[13 - i];
    if (totalMin === 0) continue;

    const dt = parseDateKey(dateKey);
    const block1 = Math.round(totalMin * 0.6);
    const block2 = totalMin - block1;

    const t1 = new Date(dt);
    t1.setHours(9, 15, 0, 0);
    sessions.push({
      id: `sample-${dateKey}-1`,
      date: dateKey,
      startedAt: t1.toISOString(),
      durationMinutes: block1,
      subjectId: subjectIds[(13 - i) % subjectIds.length],
      mode: 'pomodoro',
      note: 'Morning focus block',
    });

    if (block2 >= 10) {
      const t2 = new Date(dt);
      t2.setHours(18, 30, 0, 0);
      sessions.push({
        id: `sample-${dateKey}-2`,
        date: dateKey,
        startedAt: t2.toISOString(),
        durationMinutes: block2,
        subjectId: subjectIds[(14 - i) % subjectIds.length],
        mode: 'deep',
      });
    }

    if (i > 0 && i % 2 === 1) {
      const sample = sampleNotes[(13 - i) % sampleNotes.length];
      notes[dateKey] = {
        date: dateKey,
        studiedSummary: sample.studied,
        nextMicroStep: sample.next,
        clarity: sample.clarity,
        updatedAt: t1.toISOString(),
      };
    }
  }

  return {
    subjects: DEFAULT_SUBJECTS,
    sessions,
    notes,
    settings: {...DEFAULT_SETTINGS, streakFreezeTokens: 2},
    isSampleData: true,
  };
}
