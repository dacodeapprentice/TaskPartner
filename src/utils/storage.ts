import { DayNote, DayOutlook, PriorityLevel, ReminderChannel, TaskItem, UserPreferences } from "../types";

const TASKS_KEY = "daybook_tasks_v1";
const PREFS_KEY = "daybook_prefs_v1";
const DAY_NOTES_KEY = "daybook_day_notes_v1";

export function toLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return toLocalDateString(dt);
}

export function formatHumanDate(dateStr: string, todayStr: string = toLocalDateString()): string {
  if (dateStr === todayStr) return "Today";
  if (dateStr === addDays(todayStr, 1)) return "Tomorrow";
  if (dateStr === addDays(todayStr, -1)) return "Yesterday";
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function formatLongDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function formatTimeDisplay(time24: string, use24Hour: boolean): string {
  if (!time24) return "Anytime";
  const [hhStr, mmStr] = time24.split(":");
  const hh = Number(hhStr);
  const mm = Number(mmStr || "0");
  if (!Number.isFinite(hh)) return time24;
  if (use24Hour) {
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  }
  const period = hh >= 12 ? "PM" : "AM";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, "0")} ${period}`;
}

export function formatTemp(tempC: number, unit: "F" | "C"): string {
  if (unit === "C") return `${Math.round(tempC)}°C`;
  return `${Math.round((tempC * 9) / 5 + 32)}°F`;
}

export const DAY_OUTLOOK_LABELS: Record<DayOutlook, string> = {
  clear: "Sunny",
  "partly-cloudy": "Mild",
  cloudy: "Cloudy",
  rain: "Rainy",
  snow: "Cold / Snow",
};

export const PRIORITY_META: Record<
  PriorityLevel,
  {
    label: string;
    description: string;
    printSymbol: string;
    dotClass: string;
    textClass: string;
    surfaceClass: string;
    borderClass: string;
    order: number;
  }
> = {
  urgent: {
    label: "Urgent",
    description: "Health, critical deadlines, must-do today",
    printSymbol: "[!]",
    dotClass: "bg-red-600 dark:bg-red-500",
    textClass: "text-red-700 dark:text-red-400",
    surfaceClass: "bg-red-50 dark:bg-red-950/40",
    borderClass: "border-red-200 dark:border-red-900/60",
    order: 0,
  },
  important: {
    label: "Important",
    description: "Appointments, calls, key work or family plans",
    printSymbol: "[*]",
    dotClass: "bg-amber-600 dark:bg-amber-500",
    textClass: "text-amber-700 dark:text-amber-400",
    surfaceClass: "bg-amber-50 dark:bg-amber-950/40",
    borderClass: "border-amber-200 dark:border-amber-900/60",
    order: 1,
  },
  routine: {
    label: "Routine",
    description: "Everyday habits, errands, flexible tasks",
    printSymbol: "[ ]",
    dotClass: "bg-emerald-600 dark:bg-emerald-500",
    textClass: "text-emerald-700 dark:text-emerald-400",
    surfaceClass: "bg-emerald-50 dark:bg-emerald-950/40",
    borderClass: "border-emerald-200 dark:border-emerald-900/60",
    order: 2,
  },
};

export const REMINDER_CHANNEL_LABELS: Record<ReminderChannel, string> = {
  none: "No alert",
  browser: "On-screen alert",
  email: "Email reminder",
  sms: "Phone text (SMS)",
  both: "Email + Phone text",
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  userName: "",
  comfortMode: "balanced",
  darkMode: false,
  use24HourClock: false,
  tempUnit: "F",
  weatherCountry: "US",
  weatherCity: "New York",
  voiceReadback: true,
  emailAddress: "",
  phoneNumber: "",
  defaultReminderChannel: "browser",
  defaultReminderOffsetMinutes: 15,
  onboardingCompleted: true,
};

export function createStarterTasks(): TaskItem[] {
  const today = toLocalDateString();
  const tomorrow = addDays(today, 1);
  const nowIso = new Date().toISOString();
  return [
    {
      id: "starter-1",
      title: "Take morning vitamins & drink a full glass of water",
      date: today,
      time: "08:30",
      priority: "urgent",
      completed: true,
      reminderChannel: "browser",
      reminderOffsetMinutes: 0,
      createdAt: nowIso,
    },
    {
      id: "starter-2",
      title: "Review afternoon calendar and tomorrow's plan",
      date: today,
      time: "10:00",
      priority: "important",
      completed: false,
      reminderChannel: "email",
      reminderOffsetMinutes: 15,
      createdAt: nowIso,
    },
    {
      id: "starter-3",
      title: "Pick up groceries before dinner",
      date: today,
      time: "16:30",
      priority: "routine",
      completed: false,
      reminderChannel: "sms",
      reminderOffsetMinutes: 30,
      createdAt: nowIso,
    },
    {
      id: "starter-4",
      title: "Confirm dentist appointment for next week",
      date: tomorrow,
      time: "09:30",
      priority: "important",
      completed: false,
      reminderChannel: "both",
      reminderOffsetMinutes: 30,
      createdAt: nowIso,
    },
  ];
}

export function loadTasks(): TaskItem[] {
  try {
    const raw = localStorage.getItem(TASKS_KEY);
    if (!raw) {
      const seeded = createStarterTasks();
      localStorage.setItem(TASKS_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return createStarterTasks();
  }
}

export function saveTasks(tasks: TaskItem[]): void {
  try {
    localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  } catch {
    // ignore quota errors
  }
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PREFERENCES, ...parsed };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

export function loadDayNotes(): Record<string, DayNote> {
  try {
    const raw = localStorage.getItem(DAY_NOTES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveDayNotes(notes: Record<string, DayNote>): void {
  try {
    localStorage.setItem(DAY_NOTES_KEY, JSON.stringify(notes));
  } catch {
    // ignore quota errors
  }
}
