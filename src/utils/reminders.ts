import { TaskItem, UserPreferences } from "../types";
import { formatHumanDate, formatTimeDisplay, PRIORITY_META } from "./storage";

export function playReminderChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // C5 E5 G5 gentle chime
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.11;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  } catch {
    // ignore audio restriction errors
  }
}

export function speakText(text: string): void {
  try {
    if (!("speechSynthesis" in window) || !text.trim()) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.95;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  } catch {
    // ignore speech synthesis errors
  }
}

export async function registerNotificationServiceWorker(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("/sw.js");
  } catch {
    // ignore service worker registration errors in restricted contexts
  }
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!("Notification" in window)) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showBrowserNotification(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return false;
  }
  try {
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        await registration.showNotification(title, {
          body,
          tag,
        });
        return true;
      }
    }
  } catch {
    // fallback to standard Notification constructor below
  }

  try {
    new Notification(title, { body, tag });
    return true;
  } catch {
    return false;
  }
}

export function computeReminderTriggerMs(task: TaskItem): number | null {
  if (!task.date || !task.time) return null;
  const [y, m, d] = task.date.split("-").map(Number);
  const [hh, mm] = task.time.split(":").map(Number);
  if (
    !Number.isFinite(y) ||
    !Number.isFinite(m) ||
    !Number.isFinite(d) ||
    !Number.isFinite(hh) ||
    !Number.isFinite(mm)
  ) {
    return null;
  }
  const scheduledMs = new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
  return scheduledMs - (task.reminderOffsetMinutes || 0) * 60_000;
}

export function formatReminderTriggerLabel(task: TaskItem, use24Hour: boolean): string {
  const triggerMs = computeReminderTriggerMs(task);
  if (triggerMs === null) return "Scheduled when time is set";
  const dt = new Date(triggerMs);
  const hh = String(dt.getHours()).padStart(2, "0");
  const mm = String(dt.getMinutes()).padStart(2, "0");
  const dateStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate()
  ).padStart(2, "0")}`;
  return `${formatHumanDate(dateStr)} at ${formatTimeDisplay(`${hh}:${mm}`, use24Hour)}`;
}

export function buildMailtoHref(task: TaskItem, prefs: UserPreferences): string {
  const priorityLabel = PRIORITY_META[task.priority].label;
  const dateLabel = formatHumanDate(task.date);
  const timeLabel = formatTimeDisplay(task.time, prefs.use24HourClock);
  const subject = `[Daybook ${priorityLabel}] Reminder: ${task.title}`;
  const bodyLines = [
    `Hello${prefs.userName ? ` ${prefs.userName}` : ""},`,
    "",
    `This is your Daybook reminder:`,
    `Task: ${task.title}`,
    `When: ${dateLabel} at ${timeLabel}`,
    `Priority: ${priorityLabel}`,
    task.notes ? `Notes: ${task.notes}` : "",
    "",
    "Open Daybook to check it off when finished.",
  ].filter(Boolean);

  const to = encodeURIComponent(prefs.emailAddress.trim());
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyLines.join("\n"))}`;
}

export function buildSmsHref(task: TaskItem, prefs: UserPreferences): string {
  const priorityLabel = PRIORITY_META[task.priority].label;
  const dateLabel = formatHumanDate(task.date);
  const timeLabel = formatTimeDisplay(task.time, prefs.use24HourClock);
  const text = `Daybook (${priorityLabel}): ${task.title} — ${dateLabel} at ${timeLabel}`;
  const phone = prefs.phoneNumber.replace(/[^\d+]/g, "");
  return `sms:${phone}?body=${encodeURIComponent(text)}`;
}

export function buildPrintableTextDownload(tasks: TaskItem[], title: string, use24Hour: boolean): string {
  const lines = [
    title.toUpperCase(),
    "=".repeat(title.length),
    "",
  ];
  if (tasks.length === 0) {
    lines.push("No tasks scheduled.");
  } else {
    tasks.forEach((task) => {
      const box = task.completed ? "[x]" : "[ ]";
      const prio = PRIORITY_META[task.priority].label.toUpperCase();
      const time = formatTimeDisplay(task.time, use24Hour);
      lines.push(`${task.date} ${box} ${task.title}  (${prio} · ${time})`);
    });
  }
  return lines.join("\n");
}
