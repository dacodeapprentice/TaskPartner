import React, { useEffect, useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { TaskItem, UserPreferences, WeatherData } from "../types";
import {
  formatHumanDate,
  formatLongDate,
  formatTemp,
  formatTimeDisplay,
  PRIORITY_META,
  toLocalDateString,
} from "../utils/storage";
import { WeatherConditionIcon } from "./WatchWeatherBar";

interface CalendarViewProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  tasks: TaskItem[];
  weather: WeatherData | null;
  prefs: UserPreferences;
  onToggleTask: (id: string) => void;
  onPlanSelectedDay: () => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  selectedDate,
  onSelectDate,
  tasks,
  weather,
  prefs,
  onToggleTask,
  onPlanSelectedDay,
}) => {
  const initialDate = new Date(`${selectedDate}T12:00:00`);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  useEffect(() => {
    const dt = new Date(`${selectedDate}T12:00:00`);
    if (!Number.isNaN(dt.getTime())) {
      setViewYear(dt.getFullYear());
      setViewMonth(dt.getMonth());
    }
  }, [selectedDate]);

  const todayStr = toLocalDateString();

  const weatherByDate = useMemo(() => {
    const map = new Map<string, WeatherData["days"][number]>();
    weather?.days.forEach((d) => map.set(d.date, d));
    return map;
  }, [weather]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    tasks.forEach((t) => {
      const list = map.get(t.date) ?? [];
      list.push(t);
      map.set(t.date, list);
    });
    return map;
  }, [tasks]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: Array<{ dateStr: string; dayNum: number; inMonth: boolean }> = [];

    // Previous month padding
    const prevMonthLastDay = new Date(viewYear, viewMonth, 0).getDate();
    for (let i = startWeekday - 1; i >= 0; i--) {
      const dt = new Date(viewYear, viewMonth - 1, prevMonthLastDay - i);
      cells.push({
        dateStr: toLocalDateString(dt),
        dayNum: dt.getDate(),
        inMonth: false,
      });
    }

    // Current month
    for (let day = 1; day <= daysInMonth; day++) {
      const dt = new Date(viewYear, viewMonth, day);
      cells.push({
        dateStr: toLocalDateString(dt),
        dayNum: day,
        inMonth: true,
      });
    }

    // Fill to complete 6 rows or 5 rows cleanly
    const remainder = cells.length % 7;
    if (remainder !== 0) {
      const needed = 7 - remainder;
      for (let i = 1; i <= needed; i++) {
        const dt = new Date(viewYear, viewMonth + 1, i);
        cells.push({
          dateStr: toLocalDateString(dt),
          dayNum: dt.getDate(),
          inMonth: false,
        });
      }
    }

    return cells;
  }, [viewYear, viewMonth]);

  const monthTitle = new Date(viewYear, viewMonth, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectedDayTasks = useMemo(() => {
    return (tasksByDate.get(selectedDate) ?? []).slice().sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      return (a.time || "99:99").localeCompare(b.time || "99:99");
    });
  }, [tasksByDate, selectedDate]);

  const selectedWeather = weatherByDate.get(selectedDate);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Calendar Grid */}
      <section
        aria-label="Monthly Planning Calendar"
        className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 md:p-6"
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
              {monthTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Select any day to plan tasks ahead with the 7-day weather forecast
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setViewYear(now.getFullYear());
                setViewMonth(now.getMonth());
                onSelectDate(todayStr);
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap min-h-[36px]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-w-[36px] min-h-[36px] flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-w-[36px] min-h-[36px] flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-1.5 mt-4 mb-2 text-center">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="text-xs font-medium text-slate-500 dark:text-slate-400 py-1">
              {d}
            </div>
          ))}
        </div>

        {/* Day Cells */}
        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell) => {
            const dayTasks = tasksByDate.get(cell.dateStr) ?? [];
            const dayWeather = weatherByDate.get(cell.dateStr);
            const isSelected = cell.dateStr === selectedDate;
            const isToday = cell.dateStr === todayStr;

            return (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => onSelectDate(cell.dateStr)}
                className={`min-h-[76px] md:min-h-[88px] p-2 rounded-lg border text-left flex flex-col justify-between transition-colors ${
                  isSelected
                    ? "bg-blue-50 dark:bg-blue-950/50 border-blue-600 dark:border-blue-500"
                    : isToday
                    ? "bg-slate-50 dark:bg-slate-950 border-slate-400 dark:border-slate-600"
                    : cell.inMonth
                    ? "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                    : "bg-slate-50/40 dark:bg-slate-950/40 border-slate-100 dark:border-slate-900 text-slate-400 dark:text-slate-600"
                }`}
              >
                <div className="flex items-start justify-between gap-1 w-full">
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      isToday
                        ? "text-blue-700 dark:text-blue-400"
                        : cell.inMonth
                        ? "text-slate-900 dark:text-slate-100"
                        : "text-slate-400 dark:text-slate-600"
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  {dayWeather && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      <WeatherConditionIcon condition={dayWeather.condition} className="w-3 h-3" />
                      <span className="hidden sm:inline">
                        {formatTemp(dayWeather.tempMaxC, prefs.tempUnit)}
                      </span>
                    </span>
                  )}
                </div>

                {/* Priority Dots for Tasks on this Day */}
                {dayTasks.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 mt-1">
                    {dayTasks.slice(0, 4).map((t) => (
                      <span
                        key={t.id}
                        className={`w-2 h-2 rounded-full ${
                          t.completed ? "bg-slate-300 dark:bg-slate-600" : PRIORITY_META[t.priority].dotClass
                        }`}
                        title={`${PRIORITY_META[t.priority].label}: ${t.title}`}
                      />
                    ))}
                    {dayTasks.length > 4 && (
                      <span className="text-[10px] font-mono text-slate-500">
                        +{dayTasks.length - 4}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected Day Agenda & Weather Sidebar */}
      <aside
        aria-label="Selected Day Details"
        className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            {formatHumanDate(selectedDate, todayStr)}
          </p>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
            {formatLongDate(selectedDate)}
          </h3>
        </div>

        {selectedWeather && (
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <WeatherConditionIcon condition={selectedWeather.condition} className="w-5 h-5" />
                <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {selectedWeather.label}
                </span>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatTemp(selectedWeather.tempMaxC, prefs.tempUnit)} /{" "}
                {formatTemp(selectedWeather.tempMinC, prefs.tempUnit)}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">
              {selectedWeather.advice}
            </p>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Scheduled Tasks ({selectedDayTasks.length})
            </span>
            <button
              type="button"
              onClick={onPlanSelectedDay}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add to this day</span>
            </button>
          </div>

          {selectedDayTasks.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
              No tasks scheduled for this date.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {selectedDayTasks.map((t) => {
                const meta = PRIORITY_META[t.priority];
                return (
                  <li key={t.id} className="py-2.5 flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => onToggleTask(t.id)}
                      aria-label={t.completed ? `Uncheck ${t.title}` : `Check off ${t.title}`}
                      className={`mt-0.5 w-6 h-6 rounded border flex items-center justify-center shrink-0 ${
                        t.completed
                          ? "bg-emerald-600 border-emerald-600 text-white"
                          : "border-slate-300 dark:border-slate-600"
                      }`}
                    >
                      {t.completed && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                        <span className={`font-medium ${meta.textClass}`}>{meta.label}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {formatTimeDisplay(t.time, prefs.use24HourClock)}
                        </span>
                      </div>
                      <p
                        className={`text-sm mt-0.5 ${
                          t.completed
                            ? "line-through text-slate-400 dark:text-slate-500"
                            : "text-slate-900 dark:text-slate-100"
                        }`}
                      >
                        {t.title}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
};
