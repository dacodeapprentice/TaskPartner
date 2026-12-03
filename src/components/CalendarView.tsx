import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Mail,
  MessageSquare,
  Printer,
  Trash2,
  Volume2,
} from "lucide-react";
import {
  DayNote,
  DeviceWeatherData,
  PriorityLevel,
  TaskItem,
  UserPreferences,
  WeatherForecastDay,
} from "../types";
import {
  addDays,
  formatHumanDate,
  formatTemp,
  formatTimeDisplay,
  PRIORITY_META,
  REMINDER_CHANNEL_LABELS,
  toLocalDateString,
} from "../utils/storage";
import { buildMailtoHref, buildSmsHref, speakText } from "../utils/reminders";
import { DayOutlookIcon, WeatherConditionIcon } from "./WatchDayBar";

interface CalendarViewProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  tasks: TaskItem[];
  dayNotes: Record<string, DayNote>;
  prefs: UserPreferences;
  weather: DeviceWeatherData | null;
  weatherLoading: boolean;
  weatherCity: string;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onUpdatePriority: (id: string, priority: PriorityLevel) => void;
  onOpenPrint: () => void;
  onTriggerAlert: (task: TaskItem) => void;
}

type FilterTab = "all" | PriorityLevel | "completed";

export const CalendarView: React.FC<CalendarViewProps> = ({
  selectedDate,
  onSelectDate,
  tasks,
  dayNotes,
  prefs,
  weather,
  weatherLoading,
  weatherCity,
  onToggleTask,
  onDeleteTask,
  onUpdatePriority,
  onOpenPrint,
  onTriggerAlert,
}) => {
  const initialDate = new Date(`${selectedDate}T12:00:00`);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [filter, setFilter] = useState<FilterTab>("all");

  useEffect(() => {
    const dt = new Date(`${selectedDate}T12:00:00`);
    if (!Number.isNaN(dt.getTime())) {
      setViewYear(dt.getFullYear());
      setViewMonth(dt.getMonth());
    }
  }, [selectedDate]);

  const todayStr = toLocalDateString();
  const tempUnit = prefs.tempUnit || "F";
  const use24Hour = prefs.use24HourClock;
  const isLarge = prefs.comfortMode === "large";
  const isCompact = prefs.comfortMode === "compact";

  const tasksByDate = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    tasks.forEach((t) => {
      const list = map.get(t.date) ?? [];
      list.push(t);
      map.set(t.date, list);
    });
    return map;
  }, [tasks]);

  const weatherByDate = useMemo(() => {
    const map = new Map<string, WeatherForecastDay>();
    if (weather?.days) {
      weather.days.forEach((d) => {
        map.set(d.date, d);
      });
    }
    return map;
  }, [weather]);

  const selectedDayWeather = weatherByDate.get(selectedDate);

  const selectedDayTasks = useMemo(() => {
    const list = tasksByDate.get(selectedDate) ?? [];
    return [...list].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const pDiff = PRIORITY_META[a.priority].order - PRIORITY_META[b.priority].order;
      if (pDiff !== 0) return pDiff;
      return (a.time || "99:99").localeCompare(b.time || "99:99");
    });
  }, [tasksByDate, selectedDate]);

  const filteredTasks = useMemo(() => {
    if (filter === "all") return selectedDayTasks;
    if (filter === "completed") return selectedDayTasks.filter((t) => t.completed);
    return selectedDayTasks.filter((t) => t.priority === filter);
  }, [selectedDayTasks, filter]);

  const totalCount = selectedDayTasks.length;
  const completedCount = selectedDayTasks.filter((t) => t.completed).length;
  const progressPct = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: Array<{ dateStr: string; dayNum: number; inMonth: boolean }> = [];

    const prevMonthLastDay = new Date(viewYear, viewMonth, 0).getDate();
    for (let i = startWeekday - 1; i >= 0; i--) {
      const dt = new Date(viewYear, viewMonth - 1, prevMonthLastDay - i);
      cells.push({
        dateStr: toLocalDateString(dt),
        dayNum: dt.getDate(),
        inMonth: false,
      });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dt = new Date(viewYear, viewMonth, day);
      cells.push({
        dateStr: toLocalDateString(dt),
        dayNum: day,
        inMonth: true,
      });
    }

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

  const rawMonthTitle = new Date(viewYear, viewMonth, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
  const monthTitle = rawMonthTitle
    ? rawMonthTitle.charAt(0).toLocaleUpperCase() + rawMonthTitle.slice(1)
    : "";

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

  return (
    <div className="grid grid-cols-1 min-[720px]:grid-cols-12 gap-5 items-stretch">
      {/* Left: Monthly Planning Calendar */}
      <section
        aria-label="Monthly Planning Calendar"
        className="min-[720px]:col-span-7 min-w-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-50">
              {monthTitle}
            </h2>
            {weather ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <WeatherConditionIcon
                  condition={selectedDayWeather ? selectedDayWeather.condition : weather.current.condition}
                  className="w-3.5 h-3.5 shrink-0"
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {weather.location}
                </span>
                <span aria-hidden="true">·</span>
                {selectedDayWeather ? (
                  <span>
                    {selectedDayWeather.label}, High {formatTemp(selectedDayWeather.tempMaxC, tempUnit)} / Low{" "}
                    {formatTemp(selectedDayWeather.tempMinC, tempUnit)}
                  </span>
                ) : (
                  <span>
                    {formatTemp(weather.current.tempC, tempUnit)} {weather.current.label}
                  </span>
                )}
              </p>
            ) : weatherLoading ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Syncing weather for {weatherCity}...
              </p>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Select any day to view its tasks and schedule
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setViewYear(now.getFullYear());
                setViewMonth(now.getMonth());
                onSelectDate(todayStr);
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap min-h-[34px]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-w-[34px] min-h-[34px] flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-w-[34px] min-h-[34px] flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mt-3 mb-1.5 text-center">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 py-1 min-w-0">
              {d}
            </div>
          ))}
        </div>

        {/* Day Cells */}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5 flex-1">
          {calendarCells.map((cell) => {
            const dayTasks = tasksByDate.get(cell.dateStr) ?? [];
            const cellNote = dayNotes[cell.dateStr];
            const dayWeather = weatherByDate.get(cell.dateStr);
            const isSelected = cell.dateStr === selectedDate;
            const isToday = cell.dateStr === todayStr;

            return (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => onSelectDate(cell.dateStr)}
                className={`min-w-0 overflow-hidden min-h-[58px] sm:min-h-[70px] md:min-h-[76px] p-1 sm:p-2 rounded-lg border text-left flex flex-col justify-between transition-colors ${
                  isSelected
                    ? "bg-blue-50 dark:bg-blue-950/50 border-blue-600 dark:border-blue-500"
                    : isToday
                    ? "bg-slate-50 dark:bg-slate-950 border-slate-400 dark:border-slate-600"
                    : cell.inMonth
                    ? "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                    : "bg-slate-50/40 dark:bg-slate-950/40 border-slate-100 dark:border-slate-900 text-slate-400 dark:text-slate-600"
                }`}
              >
                <div className="flex items-start justify-between gap-0.5 sm:gap-1 w-full min-w-0">
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                      isToday
                        ? "text-blue-700 dark:text-blue-400"
                        : cell.inMonth
                        ? "text-slate-900 dark:text-slate-100"
                        : "text-slate-400 dark:text-slate-600"
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  {(dayWeather || cellNote?.outlook || cellNote?.note?.trim()) && (
                    <span className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0 text-slate-500 dark:text-slate-400">
                      {dayWeather ? (
                        <span
                          className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0 text-slate-600 dark:text-slate-300"
                          title={`${dayWeather.label} · High ${formatTemp(dayWeather.tempMaxC, tempUnit)} / Low ${formatTemp(dayWeather.tempMinC, tempUnit)}`}
                        >
                          <WeatherConditionIcon
                            condition={dayWeather.condition}
                            className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0"
                          />
                          <span className="hidden sm:inline font-mono text-[10px] md:text-[11px] font-medium tabular-nums truncate">
                            {formatTemp(dayWeather.tempMaxC, tempUnit)}
                          </span>
                        </span>
                      ) : cellNote?.outlook ? (
                        <DayOutlookIcon outlook={cellNote.outlook} className="w-3.5 h-3.5 shrink-0" />
                      ) : null}
                      {cellNote?.note?.trim() && (
                        <FileText className="w-3 h-3 shrink-0" aria-label="Has personal note" />
                      )}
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

      {/* Right: Daily Plan, Progress, Priority Filters & Tasks */}
      <aside
        aria-label="Daily Tasks and Progress"
        className="min-[720px]:col-span-5 min-w-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 overflow-hidden"
      >
        {/* Header + Controls */}
        <div className="space-y-3 pb-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-1.5">
                <h2
                  className={`font-semibold text-slate-900 dark:text-slate-50 ${
                    isLarge ? "text-xl" : "text-lg sm:text-xl"
                  }`}
                >
                  {formatHumanDate(selectedDate, todayStr)}’s Plan
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  · {selectedDate}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {totalCount === 0
                  ? "No tasks scheduled yet"
                  : `${completedCount} of ${totalCount} checked off (${progressPct}%)`}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onSelectDate(todayStr)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    selectedDate === todayStr
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => onSelectDate(addDays(todayStr, 1))}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    selectedDate === addDays(todayStr, 1)
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Tomorrow
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenPrint}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap min-h-[32px]"
                title="Print Sheet"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Print</span>
              </button>
            </div>
          </div>

          {/* Slim Progress Meter */}
          <div
            className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Daily task completion progress"
          >
            <div
              className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Single-Row Priority Filter Tabs */}
          <div
            className="grid grid-cols-5 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800"
            role="tablist"
            aria-label="Filter tasks by priority"
          >
            {(
              [
                { id: "all", label: "All" },
                { id: "urgent", label: "Urgent" },
                { id: "important", label: "Important" },
                { id: "routine", label: "Routine" },
                { id: "completed", label: "Done" },
              ] as Array<{ id: FilterTab; label: string }>
            ).map((tab) => {
              const active = filter === tab.id;
              const dotClass =
                tab.id === "urgent" || tab.id === "important" || tab.id === "routine"
                  ? PRIORITY_META[tab.id].dotClass
                  : null;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`min-w-0 inline-flex items-center justify-center gap-1 px-1.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {dotClass && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />}
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Task List */}
        <div className="overflow-y-auto flex-1 min-h-[220px] max-h-[420px]">
          {filteredTasks.length === 0 ? (
            <div className="py-12 px-4 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {totalCount === 0
                  ? `No tasks for ${formatHumanDate(selectedDate, todayStr)} yet.`
                  : "No tasks match this filter."}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Use the task bar above to schedule something for this date.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredTasks.map((task) => {
                const meta = PRIORITY_META[task.priority];
                const timeLabel = formatTimeDisplay(task.time, use24Hour);
                return (
                  <li
                    key={task.id}
                    className={`flex items-start justify-between gap-2 transition-colors ${
                      isCompact ? "py-2.5" : isLarge ? "py-3.5" : "py-3"
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onToggleTask(task.id)}
                        aria-label={task.completed ? `Uncheck ${task.title}` : `Check off ${task.title}`}
                        aria-pressed={task.completed}
                        className={`mt-0.5 shrink-0 rounded-lg border-2 flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                          isLarge ? "w-9 h-9" : "w-8 h-8"
                        } ${
                          task.completed
                            ? "bg-emerald-600 border-emerald-600 text-white"
                            : "bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-600 hover:border-blue-600"
                        }`}
                      >
                        {task.completed && <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              const order: PriorityLevel[] = ["urgent", "important", "routine"];
                              const next = order[(order.indexOf(task.priority) + 1) % order.length];
                              onUpdatePriority(task.id, next);
                            }}
                            title="Click to cycle priority color"
                            className={`inline-flex items-center gap-1 text-xs font-semibold ${meta.textClass} hover:underline`}
                          >
                            <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} aria-hidden="true" />
                            <span>{meta.label}</span>
                          </button>

                          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>

                          <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                            {timeLabel}
                          </span>

                          {task.reminderChannel !== "none" && (
                            <>
                              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                {REMINDER_CHANNEL_LABELS[task.reminderChannel]}
                                {task.reminderOffsetMinutes > 0 ? ` (${task.reminderOffsetMinutes}m early)` : ""}
                              </span>
                            </>
                          )}
                        </div>

                        <p
                          className={`mt-1 leading-snug break-words ${
                            isLarge ? "text-base" : "text-sm"
                          } ${
                            task.completed
                              ? "line-through text-slate-400 dark:text-slate-500"
                              : "font-medium text-slate-900 dark:text-slate-50"
                          }`}
                        >
                          {task.title}
                        </p>

                        {task.notes && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                            {task.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Compact Task Actions */}
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          speakText(
                            `${task.title}. Priority ${meta.label}. Scheduled for ${timeLabel}.`
                          )
                        }
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label={`Read aloud: ${task.title}`}
                        title="Read aloud"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>

                      {(task.reminderChannel === "email" || task.reminderChannel === "both") && (
                        <a
                          href={buildMailtoHref(task, prefs)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label={`Send email reminder for ${task.title}`}
                          title="Send Email Reminder"
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </a>
                      )}

                      {(task.reminderChannel === "sms" || task.reminderChannel === "both") && (
                        <a
                          href={buildSmsHref(task, prefs)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label={`Send phone text reminder for ${task.title}`}
                          title="Send Phone Text Reminder"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                        </a>
                      )}

                      {task.reminderChannel === "browser" && (
                        <button
                          type="button"
                          onClick={() => onTriggerAlert(task)}
                          className="px-1.5 py-1 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                          title="Preview alert chime"
                        >
                          Alert
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label={`Delete ${task.title}`}
                        title="Delete task"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
