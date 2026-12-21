export type TimerMode = 'pomodoro' | 'deep' | 'ignition' | 'stopwatch' | 'manual';

export type ClarityLevel = 'focused' | 'steady' | 'struggled';

export type AmbientSound = 'off' | 'rain' | 'brown' | 'alpha' | 'library';

export type AppTab = 'focus' | 'analytics' | 'notes' | 'widget';

export interface Subject {
  id: string;
  name: string;
  color: string;
}

export interface StudySession {
  id: string;
  date: string; // YYYY-MM-DD in local time
  startedAt: string; // ISO timestamp
  durationMinutes: number;
  subjectId: string;
  mode: TimerMode;
  note?: string;
}

export interface DailyNote {
  date: string; // YYYY-MM-DD
  studiedSummary: string;
  nextMicroStep: string;
  clarity: ClarityLevel;
  updatedAt: string;
}

export interface GoalSettings {
  dailyGoalMinutes: number;
  progressiveStepMinutes: number;
  beatYesterdayEnabled: boolean;
  reminderEnabled: boolean;
  reminderTime: string; // HH:MM
  morningKickoffEnabled: boolean;
  morningKickoffTime: string; // HH:MM
  nudgeIntervalMinutes?: number; // 0 = off, else repeat nudge every N min while open & goal unmet
  streakFreezeTokens: number;
  frozenDates: string[];
  lastNotifiedDate?: string;
  lastEveningNotifiedDate?: string;
  lastMorningNotifiedDate?: string;
  lastNudgeTimestamp?: number;
}

export interface PersistedTimerState {
  status: 'idle' | 'running' | 'paused' | 'break';
  mode: Exclude<TimerMode, 'manual'>;
  subjectId: string;
  targetSeconds: number;
  elapsedSeconds: number;
  lastTickAt: number | null;
}

export interface StudyStoreData {
  subjects: Subject[];
  sessions: StudySession[];
  notes: Record<string, DailyNote>;
  settings: GoalSettings;
  isSampleData?: boolean;
}
