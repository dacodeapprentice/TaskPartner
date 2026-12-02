import React, { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import {
  NavTab,
  PriorityLevel,
  TaskItem,
  UserPreferences,
  WeatherData,
} from "./types";
import {
  loadPreferences,
  loadTasks,
  savePreferences,
  saveTasks,
  toLocalDateString,
} from "./utils/storage";
import {
  buildMailtoHref,
  buildSmsHref,
  playReminderChime,
  showBrowserNotification,
} from "./utils/reminders";
import { WatchWeatherBar } from "./components/WatchWeatherBar";
import { VoiceTaskBar } from "./components/VoiceTaskBar";
import { TodayView } from "./components/TodayView";
import { CalendarView } from "./components/CalendarView";
import { PrintSheetView } from "./components/PrintSheetView";
import { RemindersView } from "./components/RemindersView";

export default function App() {
  const [tasks, setTasks] = useState<TaskItem[]>(() => loadTasks());
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [activeTab, setActiveTab] = useState<NavTab>("today");
  const [selectedDate, setSelectedDate] = useState<string>(() => toLocalDateString());

  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{ message: string; tone: "info" | "error" } | null>(null);
  const [dueAlertTask, setDueAlertTask] = useState<TaskItem | null>(null);
  const [voiceSignal, setVoiceSignal] = useState(0);

  const taskInputRef = useRef<HTMLInputElement | null>(null);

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
    saveTasks(tasks);
  }, [tasks]);

  useEffect(() => {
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

  const fetchWeather = useCallback(
    async (opts?: { city?: string; lat?: number; lon?: number }) => {
      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const params = new URLSearchParams();
        if (opts?.city) {
          params.set("city", opts.city);
        } else if (typeof opts?.lat === "number" && typeof opts?.lon === "number") {
          params.set("lat", String(opts.lat));
          params.set("lon", String(opts.lon));
        } else if (typeof prefs.locationLat === "number" && typeof prefs.locationLon === "number") {
          params.set("lat", String(prefs.locationLat));
          params.set("lon", String(prefs.locationLon));
          if (prefs.locationCity) params.set("label", prefs.locationCity);
        } else if (prefs.locationCity) {
          params.set("city", prefs.locationCity);
        }

        const resp = await fetch(`/api/weather?${params.toString()}`);
        const json = await resp.json();
        if (!resp.ok) {
          setWeatherError(json.error || "Unable to load weather.");
          return;
        }
        const data = json as WeatherData;
        setWeather(data);
        if (opts?.city) {
          updatePrefs({
            locationCity: data.location,
            locationLat: data.latitude,
            locationLon: data.longitude,
          });
        }
      } catch {
        setWeatherError("Weather connection unavailable.");
      } finally {
        setWeatherLoading(false);
      }
    },
    [prefs.locationCity, prefs.locationLat, prefs.locationLon, updatePrefs]
  );

  useEffect(() => {
    void fetchWeather();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const handleCompleteTaskByQuery = useCallback(
    (query: string): boolean => {
      const needle = query.toLowerCase().trim();
      const match = tasks.find(
        (t) => !t.completed && t.title.toLowerCase().includes(needle)
      );
      if (!match) return false;
      handleToggleTask(match.id);
      return true;
    },
    [tasks, handleToggleTask]
  );

  const triggerTaskAlert = useCallback((task: TaskItem) => {
    playReminderChime();
    showBrowserNotification("Daybook Reminder", task.title);
    setDueAlertTask(task);
  }, []);

  // Scheduled reminder watcher (checks every 30s)
  useEffect(() => {
    const checkDueTasks = () => {
      const now = new Date();
      const today = toLocalDateString(now);
      const nowMins = now.getHours() * 60 + now.getMinutes();

      setTasks((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (
            t.completed ||
            t.reminderSent ||
            t.reminderChannel === "none" ||
            t.date !== today ||
            !t.time
          ) {
            return t;
          }
          const [hh, mm] = t.time.split(":").map(Number);
          if (!Number.isFinite(hh) || !Number.isFinite(mm)) return t;
          const triggerMins = hh * 60 + mm - (t.reminderOffsetMinutes || 0);
          if (nowMins >= triggerMins && nowMins <= triggerMins + 2) {
            changed = true;
            playReminderChime();
            showBrowserNotification("Daybook Reminder", t.title);
            setDueAlertTask(t);
            return { ...t, reminderSent: true };
          }
          return t;
        });
        return changed ? next : prev;
      });
    };

    const id = window.setInterval(checkDueTasks, 30000);
    return () => window.clearInterval(id);
  }, []);

  // Power-user keyboard shortcuts (ignored while typing inside inputs)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setActiveTab("today");
        window.setTimeout(() => taskInputRef.current?.focus(), 40);
      } else if (e.key === "v" || e.key === "V") {
        e.preventDefault();
        setActiveTab("today");
        setVoiceSignal((s) => s + 1);
      } else if (e.key === "p" || e.key === "P") {
        e.preventDefault();
        setActiveTab("print");
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  const navItems: Array<{ id: NavTab; label: string }> = [
    { id: "today", label: "Today" },
    { id: "calendar", label: "Calendar" },
    { id: "print", label: "Print Sheet" },
    { id: "reminders", label: "Reminders" },
  ];

  const handlePrimaryNewTask = () => {
    setActiveTab("today");
    window.setTimeout(() => {
      taskInputRef.current?.focus();
    }, 50);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract (Hidden when printing) */}
      <header className="no-print bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab("today")}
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
              onClick={handlePrimaryNewTask}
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
      <main className="max-w-6xl mx-auto px-4 md:px-8 py-6 md:py-8 space-y-6">
        {/* Live Due Reminder Banner */}
        {dueAlertTask && (
          <div
            role="alert"
            className="no-print bg-blue-50 dark:bg-blue-950/60 border border-blue-300 dark:border-blue-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="text-xs font-semibold text-blue-800 dark:text-blue-300">
                Reminder Alert
              </p>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-50 mt-0.5">
                {dueAlertTask.title}
              </p>
            </div>
            <div className="flex items-center gap-2">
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

        {/* Watch & Weather Strip (Always visible in Today & Calendar for planning ahead) */}
        {(activeTab === "today" || activeTab === "calendar") && (
          <div className="no-print">
            <WatchWeatherBar
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              weather={weather}
              weatherLoading={weatherLoading}
              weatherError={weatherError}
              onRefreshWeather={(city) => void fetchWeather(city ? { city } : undefined)}
              use24Hour={prefs.use24HourClock}
              onToggle24Hour={() => updatePrefs({ use24HourClock: !prefs.use24HourClock })}
              tempUnit={prefs.tempUnit}
              onToggleTempUnit={() =>
                updatePrefs({ tempUnit: prefs.tempUnit === "F" ? "C" : "F" })
              }
              isLarge={prefs.comfortMode === "large"}
            />
          </div>
        )}

        {/* Today View */}
        {activeTab === "today" && (
          <div className="space-y-6">
            <VoiceTaskBar
              selectedDate={selectedDate}
              tasks={tasks}
              prefs={prefs}
              inputRef={taskInputRef}
              triggerVoiceSignal={voiceSignal}
              onAddTask={handleAddTask}
              onCompleteTaskByQuery={handleCompleteTaskByQuery}
              onNavigate={setActiveTab}
              onSelectDate={setSelectedDate}
              onFeedback={showToast}
            />

            <TodayView
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              tasks={tasks}
              prefs={prefs}
              onToggleTask={handleToggleTask}
              onDeleteTask={handleDeleteTask}
              onUpdatePriority={handleUpdatePriority}
              onOpenPrint={() => setActiveTab("print")}
              onTriggerAlert={triggerTaskAlert}
            />
          </div>
        )}

        {/* Calendar View */}
        {activeTab === "calendar" && (
          <CalendarView
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            tasks={tasks}
            weather={weather}
            prefs={prefs}
            onToggleTask={handleToggleTask}
            onPlanSelectedDay={() => {
              setActiveTab("today");
              window.setTimeout(() => taskInputRef.current?.focus(), 60);
            }}
          />
        )}

        {/* Print Sheet View */}
        {activeTab === "print" && (
          <PrintSheetView
            selectedDate={selectedDate}
            tasks={tasks}
            weather={weather}
            prefs={prefs}
          />
        )}

        {/* Reminders & Accessibility View */}
        {activeTab === "reminders" && (
          <RemindersView
            prefs={prefs}
            tasks={tasks}
            onUpdatePrefs={updatePrefs}
            onFeedback={showToast}
          />
        )}
      </main>

      {/* Quiet Human Footer */}
      <footer className="no-print max-w-6xl mx-auto px-4 md:px-8 py-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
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
