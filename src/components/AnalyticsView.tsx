import React, {useMemo, useState} from 'react';
import {BarChart3, Calendar, Clock, Flame, Sparkles, TrendingUp} from 'lucide-react';
import {DailyNote, GoalSettings, StudySession, Subject} from '../types/study';
import {
  addDays,
  computeTimeOfDayInsights,
  formatMinutes,
  formatShortDate,
  getDayAbbrev,
  groupMinutesByDate,
  StreakStats,
} from '../utils/studyEngine';

interface AnalyticsViewProps {
  subjects: Subject[];
  sessions: StudySession[];
  notes: Record<string, DailyNote>;
  settings: GoalSettings;
  stats: StreakStats;
  todayKey: string;
  isSampleData: boolean;
  onToggleSampleData: () => void;
  onSelectDateForNotes: (dateKey: string) => void;
}

type RangeDays = 7 | 14 | 30;

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  subjects,
  sessions,
  notes,
  settings,
  stats,
  todayKey,
  isSampleData,
  onToggleSampleData,
  onSelectDateForNotes,
}) => {
  const [rangeDays, setRangeDays] = useState<RangeDays>(14);
  const [inspectedDate, setInspectedDate] = useState<string>(todayKey);

  const minutesByDate = useMemo(() => groupMinutesByDate(sessions), [sessions]);
  const frozenSet = useMemo(() => new Set(settings.frozenDates), [settings.frozenDates]);

  const series = useMemo(() => {
    const items: Array<{
      date: string;
      minutes: number;
      rollingAvg: number;
      isFrozen: boolean;
      goalMet: boolean;
    }> = [];

    for (let i = rangeDays - 1; i >= 0; i--) {
      const date = addDays(todayKey, -i);
      const minutes = minutesByDate[date] || 0;
      // 3-day trailing average
      const prev1 = minutesByDate[addDays(date, -1)] || 0;
      const prev2 = minutesByDate[addDays(date, -2)] || 0;
      const rollingAvg = Math.round((minutes + prev1 + prev2) / 3);
      items.push({
        date,
        minutes,
        rollingAvg,
        isFrozen: frozenSet.has(date),
        goalMet: minutes >= settings.dailyGoalMinutes,
      });
    }
    return items;
  }, [rangeDays, todayKey, minutesByDate, frozenSet, settings.dailyGoalMinutes]);

  const maxChartMinutes = useMemo(() => {
    const peak = Math.max(
      settings.dailyGoalMinutes,
      ...series.map((d) => d.minutes),
      30
    );
    return Math.ceil(peak / 30) * 30;
  }, [series, settings.dailyGoalMinutes]);

  // 84-day (12 weeks) streak pattern matrix
  const heatmapWeeks = useMemo(() => {
    const weeks: Array<Array<{date: string; minutes: number; isFrozen: boolean}>> = [];
    // Align end to todayKey
    const totalDays = 84;
    const startDate = addDays(todayKey, -(totalDays - 1));
    let currentWeek: Array<{date: string; minutes: number; isFrozen: boolean}> = [];
    for (let i = 0; i < totalDays; i++) {
      const date = addDays(startDate, i);
      currentWeek.push({
        date,
        minutes: minutesByDate[date] || 0,
        isFrozen: frozenSet.has(date),
      });
      if (currentWeek.length === 7) {
        weeks.push(currentWeek);
        currentWeek = [];
      }
    }
    if (currentWeek.length > 0) weeks.push(currentWeek);
    return weeks;
  }, [todayKey, minutesByDate, frozenSet]);

  const subjectBreakdown = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const s of sessions) {
      totals[s.subjectId] = (totals[s.subjectId] || 0) + s.durationMinutes;
    }
    const grandTotal = Math.max(1, Object.values(totals).reduce((a, b) => a + b, 0));
    const knownIds = new Set(subjects.map((subj) => subj.id));
    const rows = subjects.map((subj) => ({
      ...subj,
      minutes: totals[subj.id] || 0,
      pct: Math.round(((totals[subj.id] || 0) / grandTotal) * 100),
    }));

    let otherMinutes = 0;
    for (const [subjId, mins] of Object.entries(totals)) {
      if (!knownIds.has(subjId)) otherMinutes += mins;
    }
    if (otherMinutes > 0 || rows.length === 0) {
      rows.push({
        id: 'general',
        name: 'General Study',
        color: '#64748b',
        minutes: otherMinutes,
        pct: Math.round((otherMinutes / grandTotal) * 100),
      });
    }

    return rows.sort((a, b) => b.minutes - a.minutes);
  }, [sessions, subjects]);

  const timeInsights = useMemo(
    () => computeTimeOfDayInsights(sessions, notes),
    [sessions, notes]
  );

  const inspectedMinutes = minutesByDate[inspectedDate] || 0;
  const inspectedNote = notes[inspectedDate];
  const inspectedSessions = sessions.filter((s) => s.date === inspectedDate);

  // SVG chart geometry
  const svgW = 680;
  const svgH = 220;
  const padL = 42;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const barSlot = plotW / series.length;
  const barWidth = Math.max(6, Math.min(28, barSlot * 0.62));
  const goalY = padT + plotH - (settings.dailyGoalMinutes / maxChartMinutes) * plotH;

  const avgPoints = series
    .map((d, idx) => {
      const x = padL + idx * barSlot + barSlot / 2;
      const y = padT + plotH - (d.rollingAvg / maxChartMinutes) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="space-y-6">
      {/* Header + Sample Preview Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Study Analytics & Patterns
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Track consistency, daily improvement, and peak focus windows offline.
          </p>
        </div>

        {(sessions.length === 0 || isSampleData) && (
          <button
            type="button"
            onClick={onToggleSampleData}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 min-h-[40px]"
          >
            <Sparkles className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            {isSampleData ? 'Clear Sample Data' : 'Preview 14-Day Sample'}
          </button>
        )}
      </div>

      {/* 4-Column KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Total Studied</span>
            <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {formatMinutes(stats.totalMinutes)}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {sessions.length} total blocks
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Current Streak</span>
            <Flame className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {stats.currentStreak} days
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Best run: {stats.bestStreak} days
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>14-Day Rhythm</span>
            <TrendingUp className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {stats.consistency14d}%
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {stats.activeDays14d} of 14 days active
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Full Goals Met</span>
            <BarChart3 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {stats.goalMetDays14d} / 14
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Target: {formatMinutes(settings.dailyGoalMinutes)}/day
          </p>
        </div>
      </div>

      {/* Main Bar & Moving Average Analytical Chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Daily Focus Time vs. Goal
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bars show daily minutes · Teal line shows 3-day moving average · Dashed line marks your {formatMinutes(settings.dailyGoalMinutes)} goal
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {([7, 14, 30] as RangeDays[]).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setRangeDays(days)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors min-h-[36px] ${
                  rangeDays === days
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {days}D
              </button>
            ))}
          </div>
        </div>

        {/* Selected Day Inspection Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-2.5 text-xs dark:bg-slate-950">
          <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-white">
              {formatShortDate(inspectedDate)} ({getDayAbbrev(inspectedDate)})
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono font-bold tabular-nums text-teal-700 dark:text-teal-400">
              {formatMinutes(inspectedMinutes)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{inspectedSessions.length} blocks</span>
            {inspectedNote?.studiedSummary && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[260px] sm:max-w-md text-slate-500 dark:text-slate-400">
                  "{inspectedNote.studiedSummary}"
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => onSelectDateForNotes(inspectedDate)}
            className="font-semibold text-teal-600 hover:underline dark:text-teal-400"
          >
            Open Day Note
          </button>
        </div>

        {/* SVG Analytical Chart */}
        <div className="mt-4 w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="h-56 w-full min-w-[460px]"
            role="img"
            aria-label="Daily study minutes bar chart with goal threshold and moving average"
          >
            {/* Horizontal grid lines */}
            {[0, 0.5, 1].map((frac) => {
              const val = Math.round(maxChartMinutes * frac);
              const y = padT + plotH - frac * plotH;
              return (
                <g key={frac}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={svgW - padR}
                    y2={y}
                    stroke="currentColor"
                    strokeOpacity={0.08}
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-400 text-[10px] font-mono"
                  >
                    {val}m
                  </text>
                </g>
              );
            })}

            {/* Daily Goal Dashed Threshold */}
            <line
              x1={padL}
              y1={goalY}
              x2={svgW - padR}
              y2={goalY}
              stroke="#0d9488"
              strokeWidth="1.5"
              strokeDasharray="5 4"
              strokeOpacity={0.7}
            />

            {/* Daily Bars */}
            {series.map((d, idx) => {
              const x = padL + idx * barSlot + (barSlot - barWidth) / 2;
              const h = Math.max(d.minutes > 0 ? 4 : 2, (d.minutes / maxChartMinutes) * plotH);
              const y = padT + plotH - h;
              const isSelected = d.date === inspectedDate;

              let fill = '#cbd5e1';
              if (d.goalMet) fill = '#0d9488';
              else if (d.minutes > 0) fill = '#5eead4';
              else if (d.isFrozen) fill = '#fbbf24';

              const showLabel =
                rangeDays <= 14 || idx === 0 || idx === series.length - 1 || idx % 5 === 0;

              return (
                <g
                  key={d.date}
                  className="cursor-pointer"
                  onClick={() => setInspectedDate(d.date)}
                  onMouseEnter={() => setInspectedDate(d.date)}
                >
                  <rect
                    x={padL + idx * barSlot}
                    y={padT}
                    width={barSlot}
                    height={plotH}
                    fill="transparent"
                  />
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={h}
                    rx={Math.min(6, barWidth / 2)}
                    fill={fill}
                    opacity={isSelected ? 1 : 0.85}
                    stroke={isSelected ? '#0f172a' : 'none'}
                    strokeWidth={isSelected ? 1.5 : 0}
                  />
                  {showLabel && (
                    <text
                      x={padL + idx * barSlot + barSlot / 2}
                      y={svgH - 8}
                      textAnchor="middle"
                      className={`text-[10px] font-mono ${
                        isSelected ? 'fill-teal-600 font-bold' : 'fill-slate-400'
                      }`}
                    >
                      {d.date.slice(8)}
                    </text>
                  )}
                </g>
              );
            })}

            {/* 3-day Moving Average Trend Line */}
            <polyline
              fill="none"
              stroke="#2563eb"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={avgPoints}
            />
          </svg>
        </div>
      </section>

      {/* Streak Heatmap + Subject & Time Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 12-Week Streak Pattern Grid */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                12-Week Streak Pattern
              </h2>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Last 84 days
            </span>
          </div>

          <div className="mt-4 overflow-x-auto pb-1">
            <div className="inline-grid grid-flow-col gap-1.5">
              {heatmapWeeks.map((week, wIdx) => (
                <div key={wIdx} className="grid grid-rows-7 gap-1.5">
                  {week.map((cell) => {
                    let colorCls = 'bg-slate-100 dark:bg-slate-800';
                    if (cell.isFrozen && cell.minutes < 5) {
                      colorCls = 'bg-amber-300 dark:bg-amber-600';
                    } else if (cell.minutes >= settings.dailyGoalMinutes) {
                      colorCls = 'bg-teal-600 dark:bg-teal-500';
                    } else if (cell.minutes >= settings.dailyGoalMinutes * 0.5) {
                      colorCls = 'bg-teal-400 dark:bg-teal-700';
                    } else if (cell.minutes >= 5) {
                      colorCls = 'bg-teal-200 dark:bg-teal-900';
                    }

                    const isSelected = cell.date === inspectedDate;

                    return (
                      <button
                        key={cell.date}
                        type="button"
                        onClick={() => setInspectedDate(cell.date)}
                        title={`${formatShortDate(cell.date)}: ${formatMinutes(cell.minutes)}`}
                        className={`h-4 w-4 sm:h-5 sm:w-5 rounded-[4px] transition-transform hover:scale-110 ${colorCls} ${
                          isSelected ? 'ring-2 ring-slate-900 dark:ring-white' : ''
                        }`}
                        aria-label={`${formatShortDate(cell.date)}: ${cell.minutes} minutes`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Tap any square to inspect that day's study log.</span>
            <div className="flex items-center gap-1.5">
              <span>Less</span>
              <span className="h-3 w-3 rounded-[3px] bg-slate-100 dark:bg-slate-800" />
              <span className="h-3 w-3 rounded-[3px] bg-teal-200 dark:bg-teal-900" />
              <span className="h-3 w-3 rounded-[3px] bg-teal-400 dark:bg-teal-700" />
              <span className="h-3 w-3 rounded-[3px] bg-teal-600 dark:bg-teal-500" />
              <span>Goal+</span>
            </div>
          </div>
        </section>

        {/* Subject Distribution & Best Window */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Subject Distribution
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {timeInsights.bestWindow
              ? `Strongest study window: ${timeInsights.bestWindow}`
              : 'Log sessions to uncover your strongest study window'}
          </p>

          <div className="mt-4 space-y-3.5">
            {subjectBreakdown.map((subj) => (
              <div key={subj.id}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {subj.name}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {formatMinutes(subj.minutes)} · {subj.pct}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{width: `${subj.pct}%`, backgroundColor: subj.color}}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Time of Day Pattern Mini-Bars */}
          <div className="mt-6 border-t border-slate-100 pt-4 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Time-of-Day Rhythm
            </h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              {timeInsights.buckets.map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-950"
                >
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{b.label}</div>
                  <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatMinutes(b.minutes)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
