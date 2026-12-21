import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  DailyNote,
  GoalSettings,
  PersistedTimerState,
  StudySession,
  StudyStoreData,
  Subject,
  TimerMode,
} from '../types/study';
import {
  computeStreakStats,
  DEFAULT_SETTINGS,
  DEFAULT_SUBJECTS,
  generateSampleStudyData,
  getContextualEncouragement,
  getLocalDateKey,
  INITIAL_STORE,
} from '../utils/studyEngine';
import {getNotificationPermission, showStudyNotification} from '../utils/notifications';

const STORAGE_KEY = 'cadence_study_store_v1';
const TIMER_STORAGE_KEY = 'cadence_timer_state_v1';
const THEME_STORAGE_KEY = 'cadence_theme_v1';

const DEFAULT_TIMER_STATE: PersistedTimerState = {
  status: 'idle',
  mode: 'pomodoro',
  subjectId: DEFAULT_SUBJECTS[0].id,
  targetSeconds: 25 * 60,
  elapsedSeconds: 0,
  lastTickAt: null,
};

function loadStore(): StudyStoreData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STORE;
    const parsed = JSON.parse(raw) as Partial<StudyStoreData>;
    return {
      subjects: Array.isArray(parsed.subjects) ? parsed.subjects : DEFAULT_SUBJECTS,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
      settings: {...DEFAULT_SETTINGS, ...(parsed.settings || {})},
      isSampleData: Boolean(parsed.isSampleData),
    };
  } catch {
    return INITIAL_STORE;
  }
}

function loadTimer(): PersistedTimerState {
  try {
    const raw = localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return DEFAULT_TIMER_STATE;
    const parsed = JSON.parse(raw) as PersistedTimerState;
    if (parsed.status === 'running' && parsed.lastTickAt) {
      const deltaSec = Math.max(0, Math.floor((Date.now() - parsed.lastTickAt) / 1000));
      const nextElapsed = parsed.elapsedSeconds + deltaSec;
      return {
        ...parsed,
        elapsedSeconds:
          parsed.targetSeconds > 0 ? Math.min(parsed.targetSeconds, nextElapsed) : nextElapsed,
        lastTickAt: Date.now(),
      };
    }
    return parsed;
  } catch {
    return DEFAULT_TIMER_STATE;
  }
}

export function useStudyStore() {
  const [store, setStore] = useState<StudyStoreData>(() => loadStore());
  const [timer, setTimer] = useState<PersistedTimerState>(() => loadTimer());
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage write error
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignore storage quota error
    }
  }, [store]);

  useEffect(() => {
    try {
      localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(timer));
    } catch {
      // Ignore storage quota error
    }
  }, [timer]);

  const todayKey = getLocalDateKey();

  const stats = useMemo(
    () => computeStreakStats(store.sessions, store.settings, todayKey),
    [store.sessions, store.settings, todayKey]
  );

  const encouragement = useMemo(
    () => getContextualEncouragement(stats, store.settings, store.notes, store.sessions, todayKey),
    [stats, store.settings, store.notes, store.sessions, todayKey]
  );

  const addSession = useCallback(
    (input: {
      durationMinutes: number;
      subjectId: string;
      mode: TimerMode;
      date?: string;
      note?: string;
      startedAt?: string;
    }) => {
      const cleanMinutes = Math.max(1, Math.round(input.durationMinutes));
      const newSession: StudySession = {
        id: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        date: input.date || getLocalDateKey(),
        startedAt: input.startedAt || new Date().toISOString(),
        durationMinutes: cleanMinutes,
        subjectId: input.subjectId,
        mode: input.mode,
        note: input.note?.trim() || undefined,
      };

      setStore((prev) => {
        const nextSessions = [...prev.sessions, newSession];
        const nextStats = computeStreakStats(nextSessions, prev.settings, getLocalDateKey());
        // Earn 1 freeze token every 7-day milestone (up to max 2)
        let nextTokens = prev.settings.streakFreezeTokens;
        if (nextStats.currentStreak > 0 && nextStats.currentStreak % 7 === 0 && nextTokens < 2) {
          nextTokens += 1;
        }
        return {
          ...prev,
          sessions: nextSessions,
          settings: {
            ...prev.settings,
            streakFreezeTokens: nextTokens,
          },
        };
      });

      return newSession;
    },
    []
  );

  const deleteSession = useCallback((sessionId: string) => {
    setStore((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((s) => s.id !== sessionId),
    }));
  }, []);

  const saveDailyNote = useCallback(
    (date: string, patch: Omit<DailyNote, 'date' | 'updatedAt'>) => {
      setStore((prev) => ({
        ...prev,
        notes: {
          ...prev.notes,
          [date]: {
            date,
            ...patch,
            updatedAt: new Date().toISOString(),
          },
        },
      }));
    },
    []
  );

  const updateSettings = useCallback((patch: Partial<GoalSettings>) => {
    setStore((prev) => ({
      ...prev,
      settings: {...prev.settings, ...patch},
    }));
  }, []);

  const addSubject = useCallback((name: string, color: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const newSubject: Subject = {
      id: `subj_${Date.now().toString(36)}`,
      name: trimmed,
      color,
    };
    setStore((prev) => ({
      ...prev,
      subjects: [...prev.subjects, newSubject],
    }));
    return newSubject;
  }, []);

  const updateSubject = useCallback((id: string, name: string, color: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setStore((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.id === id ? {...s, name: trimmed, color} : s)),
    }));
  }, []);

  const removeSubject = useCallback((id: string) => {
    setStore((prev) => {
      const nextSubjects = prev.subjects.filter((s) => s.id !== id);
      return {
        ...prev,
        subjects: nextSubjects,
      };
    });
    setTimer((prev) => (prev.subjectId === id ? {...prev, subjectId: 'general'} : prev));
  }, []);

  const clearAllSubjects = useCallback(() => {
    setStore((prev) => ({
      ...prev,
      subjects: [],
    }));
    setTimer((prev) => ({...prev, subjectId: 'general'}));
  }, []);

  const rescueYesterdayStreak = useCallback(() => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = getLocalDateKey(yesterday);
    setStore((prev) => {
      if (prev.settings.streakFreezeTokens <= 0) return prev;
      if (prev.settings.frozenDates.includes(yesterdayKey)) return prev;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          streakFreezeTokens: prev.settings.streakFreezeTokens - 1,
          frozenDates: [...prev.settings.frozenDates, yesterdayKey],
        },
      };
    });
  }, []);

  const toggleSampleData = useCallback(() => {
    setStore((prev) => {
      if (prev.isSampleData) {
        return {
          ...INITIAL_STORE,
          settings: prev.settings,
        };
      }
      return generateSampleStudyData(getLocalDateKey());
    });
  }, []);

  const exportBackup = useCallback(() => {
    const blob = new Blob([JSON.stringify(store, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadence-study-backup-${getLocalDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [store]);

  const importBackup = useCallback((jsonText: string) => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<StudyStoreData>;
      if (!Array.isArray(parsed.sessions)) return false;
      setStore({
        subjects: parsed.subjects?.length ? parsed.subjects : DEFAULT_SUBJECTS,
        sessions: parsed.sessions,
        notes: parsed.notes || {},
        settings: {...DEFAULT_SETTINGS, ...(parsed.settings || {})},
        isSampleData: false,
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  // Offline reminder check (Android Service Worker compatible) immediately + every 30s while app is open
  useEffect(() => {
    const hasAnyReminder =
      store.settings.reminderEnabled ||
      store.settings.morningKickoffEnabled ||
      (store.settings.nudgeIntervalMinutes || 0) > 0;
    if (!hasAnyReminder) return;
    if (getNotificationPermission() !== 'granted') return;

    const checkReminder = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const currentKey = getLocalDateKey(now);

      const shouldFireEvening =
        store.settings.reminderEnabled &&
        store.settings.lastEveningNotifiedDate !== currentKey &&
        hhmm >= store.settings.reminderTime &&
        stats.todayMinutes < store.settings.dailyGoalMinutes;

      const shouldFireMorning =
        store.settings.morningKickoffEnabled &&
        store.settings.lastMorningNotifiedDate !== currentKey &&
        hhmm >= store.settings.morningKickoffTime &&
        hhmm < '12:00' &&
        stats.todayMinutes === 0;

      const intervalMins = store.settings.nudgeIntervalMinutes || 0;
      const lastNudge = store.settings.lastNudgeTimestamp || 0;
      const shouldFireNudge =
        intervalMins > 0 &&
        stats.todayMinutes < store.settings.dailyGoalMinutes &&
        timer.status !== 'running' &&
        Date.now() - lastNudge >= intervalMins * 60 * 1000;

      if (shouldFireEvening) {
        void showStudyNotification(`Don't lose your ${stats.currentStreak}-day study streak`, {
          body: `Even 5–10 minutes right now keeps your habit alive (${stats.todayMinutes}m logged today).`,
          tag: 'cadence-evening-reminder',
        });
        setStore((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            lastEveningNotifiedDate: currentKey,
            lastNudgeTimestamp: Date.now(),
          },
        }));
      } else if (shouldFireMorning) {
        void showStudyNotification('Time to sit down and study', {
          body: `Start with a quick 5-minute warm-up toward today's ${store.settings.dailyGoalMinutes}m goal.`,
          tag: 'cadence-morning-reminder',
        });
        setStore((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            lastMorningNotifiedDate: currentKey,
            lastNudgeTimestamp: Date.now(),
          },
        }));
      } else if (shouldFireNudge) {
        const remaining = Math.max(1, store.settings.dailyGoalMinutes - stats.todayMinutes);
        void showStudyNotification('Quick study check-in', {
          body: `${remaining}m left to reach today's goal. Sit down for one focused block.`,
          tag: 'cadence-periodic-nudge',
        });
        setStore((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            lastNudgeTimestamp: Date.now(),
          },
        }));
      }
    };

    checkReminder();
    const id = window.setInterval(checkReminder, 30000);
    return () => window.clearInterval(id);
  }, [
    store.settings.reminderEnabled,
    store.settings.reminderTime,
    store.settings.morningKickoffEnabled,
    store.settings.morningKickoffTime,
    store.settings.nudgeIntervalMinutes,
    store.settings.lastEveningNotifiedDate,
    store.settings.lastMorningNotifiedDate,
    store.settings.lastNudgeTimestamp,
    store.settings.dailyGoalMinutes,
    stats.todayMinutes,
    stats.currentStreak,
    timer.status,
  ]);

  return {
    store,
    timer,
    setTimer,
    isDark,
    toggleTheme: () => setIsDark((d) => !d),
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
  };
}
