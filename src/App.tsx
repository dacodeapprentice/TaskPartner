import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import {
  DayNote,
  DeviceWeatherData,
  NavTab,
  PriorityLevel,
  TaskItem,
  UserPreferences,
} from "./types";
import {
  formatTimeDisplay,
  loadDayNotes,
  loadPreferences,
  loadTasks,
  PRIORITY_META,
  savePreferences,
  saveTasks,
  toLocalDateString,
} from "./utils/storage";
import {
  buildMailtoHref,
  buildSmsHref,
  computeReminderTriggerMs,
  playReminderChime,
  registerNotificationServiceWorker,
  showBrowserNotification,
  speakText,
} from "./utils/reminders";
import { WatchDayBar } from "./components/WatchDayBar";
import { TaskInputBar } from "./components/TaskInputBar";
import { CalendarView } from "./components/CalendarView";
import { PrintSheetView } from "./components/PrintSheetView";
import { getCitiesForCountry } from "./utils/locations";

export default function App() {
  const [tasks, setTasks] = useState<TaskItem[]>(() => loadTasks());
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [dayNotes] = useState<Record<string, DayNote>>(() => loadDayNotes());
  const [activeTab, setActiveTab] = useState<NavTab>("calendar");
  const [selectedDate, setSelectedDate] = useState<string>(() => toLocalDateString());

  const [feedback, setFeedback] = useState<{ message: string; tone: "info" | "error" } | null>(null);
  const [dueAlertTask, setDueAlertTask] = useState<TaskItem | null>(null);

  const [weather, setWeather] = useState<DeviceWeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const weatherReqSeqRef = useRef(0);

  const taskInputRef = useRef<HTMLInputElement | null>(null);
  const tasksRef = useRef<TaskItem[]>(tasks);
  const prefsRef = useRef<UserPreferences>(prefs);

  useEffect(() => {
    void registerNotificationServiceWorker();
  }, []);

  const weatherCountry = prefs.weatherCountry || "US";
  const activeWeatherCity = useMemo(() => {
    const cities = getCitiesForCountry(weatherCountry);
    const savedCity = prefs.weatherCity || "New York";
    return cities.includes(savedCity) ? savedCity : cities[0];
  }, [weatherCountry, prefs.weatherCity]);

  const fetchWeather = useCallback(async (country: string, city: string) => {
    const seq = ++weatherReqSeqRef.current;
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const params = new URLSearchParams({ country, city });
      const resp = await fetch(`/api/weather?${params.toString()}`);
      const json = await resp.json().catch(() => ({}));
      if (seq !== weatherReqSeqRef.current) return;
      if (!resp.ok) {
        setWeatherError(json.error || "Could not load weather for this city.");
        return;
      }
      setWeather(json as DeviceWeatherData);
    } catch {
      if (seq === weatherReqSeqRef.current) {
        setWeatherError("Weather service could not be reached.");
      }
    } finally {
      if (seq === weatherReqSeqRef.current) {
        setWeatherLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void fetchWeather(weatherCountry, activeWeatherCity);
  }, [weatherCountry, activeWeatherCity, fetchWeather]);

  // Sync dark mode on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (prefs.darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [prefs.darkMode]);

  useEffect(() => {
    tasksRef.current = tasks;
    saveTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    prefsRef.current = prefs;
    savePreferences(prefs);
  }, [prefs]);

  const showToast = useCallback((message: string, tone: "info" | "error" = "info") => {
    setFeedback({ message, tone });
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const id = window.setTimeout(() => setFeedback(null), 5000);
    return () => window.clearTimeout(id);
  }, [feedback]);

  const updatePrefs = useCallback((patch: Partial<UserPreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  // Task operations
  const handleAddTask = useCallback((draft: Omit<TaskItem, "id" | "createdAt">) => {
    const newTask: TaskItem = {
      ...draft,
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    setTasks((prev) => [newTask, ...prev]);
    if (draft.date) {
      setSelectedDate(draft.date);
    }
  }, []);

  const handleToggleTask = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  }, []);

  const handleDeleteTask = useCallback((id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleUpdatePriority = useCallback((id: string, priority: PriorityLevel) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, priority } : t))
    );
  }, []);

  const triggerTaskAlert = useCallback((task: TaskItem) => {
    playReminderChime();
    const priorityLabel = PRIORITY_META[task.priority].label;
    const timeLabel = formatTimeDisplay(task.time, prefsRef.current.use24HourClock);
    void showBrowserNotification(
      `Daybook · ${priorityLabel} Reminder`,
      `${task.title} (${timeLabel})`,
      task.id
    );
    setDueAlertTask(task);
  }, []);

  // Exact-time scheduled reminder engine (runs immediately, on exact timeout, every 30s, and on visibilitychange)
  useEffect(() => {
    let exactTimeoutId: number | undefined;

    const scheduleNextExactTimeout = () => {
      if (exactTimeoutId !== undefined) {
        window.clearTimeout(exactTimeoutId);
        exactTimeoutId = undefined;
      }

      const nowMs = Date.now();
      let earliestUpcomingMs: number | null = null;

      for (const t of tasksRef.current) {
        if (t.completed || t.reminderSent || t.reminderChannel === "none" || !t.time) {
          continue;
        }
        const triggerMs = computeReminderTriggerMs(t);
        if (triggerMs !== null && triggerMs > nowMs) {
          if (earliestUpcomingMs === null || triggerMs < earliestUpcomingMs) {
            earliestUpcomingMs = triggerMs;
          }
        }
      }

      if (earliestUpcomingMs !== null) {
        const delayMs = Math.max(0, Math.min(earliestUpcomingMs - nowMs, 2_147_483_647));
        exactTimeoutId = window.setTimeout(checkDueTasks, delayMs);
      }
    };

    const checkDueTasks = () => {
      const nowMs = Date.now();
      const graceMs = 5 * 60_000;

      const dueTasks = tasksRef.current.filter((t) => {
        if (t.completed || t.reminderSent || t.reminderChannel === "none" || !t.time) {
          return false;
        }
        const triggerMs = computeReminderTriggerMs(t);
        return triggerMs !== null && nowMs >= triggerMs && nowMs <= triggerMs + graceMs;
      });

      if (dueTasks.length > 0) {
        const dueIds = new Set(dueTasks.map((t) => t.id));
        setTasks((prev) =>
          prev.map((t) => (dueIds.has(t.id) ? { ...t, reminderSent: true } : t))
        );
        playReminderChime();
        dueTasks.forEach((t) => {
          const priorityLabel = PRIORITY_META[t.priority].label;
          const timeLabel = formatTimeDisplay(t.time, prefsRef.current.use24HourClock);
          void showBrowserNotification(
            `Daybook · ${priorityLabel} Reminder`,
            `${t.title} (${timeLabel})`,
            t.id
          );
        });
        setDueAlertTask(dueTasks[0]);
        if (prefsRef.current.voiceReadback) {
          speakText(`Reminder: ${dueTasks.map((t) => t.title).join(". ")}`);
        }
      }

      scheduleNextExactTimeout();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkDueTasks();
      }
    };

    checkDueTasks();
    const intervalId = window.setInterval(checkDueTasks, 30000);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      if (exactTimeoutId !== undefined) {
        window.clearTimeout(exactTimeoutId);
      }
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [tasks]);

  // Power-user keyboard shortcuts (ignored while typing inside inputs)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setActiveTab("calendar");
        window.setTimeout(() => {
          taskInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
          taskInputRef.current?.focus();
        }, 40);
      } else if (e.key === "p" || e.key === "P") {
        e.preventDefault();
        setActiveTab("print");
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  const navItems: Array<{ id: NavTab; label: string }> = [
    { id: "calendar", label: "Calendar" },
    { id: "print", label: "Print Sheet" },
  ];

  const focusTaskInput = () => {
    setActiveTab("calendar");
    window.setTimeout(() => {
      taskInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      taskInputRef.current?.focus();
    }, 50);
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract (Hidden when printing) */}
      <header className="no-print bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1200px] mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab("calendar")}
            className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
          >
            Daybook
          </button>

          {/* Zone 2: 4 single-line text navigation links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? "text-slate-900 dark:text-white border-blue-700 dark:border-blue-400"
                      : "text-slate-600 dark:text-slate-300 border-transparent hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={focusTaskInput}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              + New Task
            </button>
          </div>
        </div>

        {/* Mobile single-row nav strip */}
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Container */}
      <main className="max-w-[1200px] mx-auto px-4 md:px-8 py-5 sm:py-6 space-y-5">
        {/* Live Due Reminder Banner */}
        {dueAlertTask && (
          <div
            role="alert"
            className="no-print bg-blue-50 dark:bg-blue-950/60 border border-blue-300 dark:border-blue-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-blue-800 dark:text-blue-300">
                Reminder Alert
              </p>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-50 mt-0.5 break-words">
                {dueAlertTask.title}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={buildMailtoHref(dueAlertTask, prefs)}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap"
              >
                Send Email
              </a>
              <a
                href={buildSmsHref(dueAlertTask, prefs)}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap"
              >
                Send Phone Text
              </a>
              <button
                type="button"
                onClick={() => setDueAlertTask(null)}
                aria-label="Dismiss reminder alert"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Transient Action Feedback */}
        {feedback && (
          <div
            role="status"
            className={`no-print rounded-xl px-4 py-3 border text-sm flex items-center justify-between gap-3 ${
              feedback.tone === "error"
                ? "bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300"
                : "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200"
            }`}
          >
            <span>{feedback.message}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Close message"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Unified Calendar & Daily Planner Tab */}
        {activeTab === "calendar" && (
          <div className="space-y-5">
            <div className="no-print">
              <WatchDayBar
                use24Hour={prefs.use24HourClock}
                onToggle24Hour={() => updatePrefs({ use24HourClock: !prefs.use24HourClock })}
                tempUnit={prefs.tempUnit || "F"}
                onToggleTempUnit={() =>
                  updatePrefs({ tempUnit: (prefs.tempUnit || "F") === "F" ? "C" : "F" })
                }
                weatherCountry={weatherCountry}
                weatherCity={activeWeatherCity}
                onChangeWeatherLocation={(country, city) =>
                  updatePrefs({ weatherCountry: country, weatherCity: city })
                }
                weather={weather}
                weatherLoading={weatherLoading}
                weatherError={weatherError}
                onRefreshWeather={() => void fetchWeather(weatherCountry, activeWeatherCity)}
                isLarge={prefs.comfortMode === "large"}
              />
            </div>

            <TaskInputBar
              selectedDate={selectedDate}
              prefs={prefs}
              inputRef={taskInputRef}
              onAddTask={handleAddTask}
              onFeedback={showToast}
            />

            <CalendarView
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              tasks={tasks}
              dayNotes={dayNotes}
              prefs={prefs}
              weather={weather}
              weatherLoading={weatherLoading}
              weatherCity={activeWeatherCity}
              onToggleTask={handleToggleTask}
              onDeleteTask={handleDeleteTask}
              onUpdatePriority={handleUpdatePriority}
              onOpenPrint={() => setActiveTab("print")}
              onTriggerAlert={triggerTaskAlert}
            />
          </div>
        )}

        {/* Print Sheet View */}
        {activeTab === "print" && (
          <PrintSheetView
            selectedDate={selectedDate}
            tasks={tasks}
            dayNotes={dayNotes}
            prefs={prefs}
          />
        )}
      </main>

      {/* Quiet Human Footer */}
      <footer className="no-print max-w-[1200px] mx-auto px-4 md:px-8 py-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
        <span>Daybook · Built for effortless daily planning across generations</span>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setActiveTab("print")}
            className="hover:text-slate-900 dark:hover:text-white underline underline-offset-4"
          >
            Printable Edition
          </button>
        </div>
      </footer>
    </div>
  );
}
