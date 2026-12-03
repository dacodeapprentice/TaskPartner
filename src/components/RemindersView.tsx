import React, { useState } from "react";
import { Bell, Mail, MessageSquare, Volume2 } from "lucide-react";
import { ComfortMode, ReminderChannel, TaskItem, UserPreferences } from "../types";
import {
  formatHumanDate,
  formatTimeDisplay,
  PRIORITY_META,
  REMINDER_CHANNEL_LABELS,
} from "../utils/storage";
import {
  buildMailtoHref,
  buildSmsHref,
  formatReminderTriggerLabel,
  playReminderChime,
  requestBrowserNotificationPermission,
  showBrowserNotification,
  speakText,
} from "../utils/reminders";

interface RemindersViewProps {
  prefs: UserPreferences;
  tasks: TaskItem[];
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onFeedback: (msg: string, tone?: "info" | "error") => void;
}

export const RemindersView: React.FC<RemindersViewProps> = ({
  prefs,
  tasks,
  onUpdatePrefs,
  onFeedback,
}) => {
  const [permMessage, setPermMessage] = useState("");

  const activeReminders = tasks
    .filter((t) => !t.completed && t.reminderChannel !== "none")
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  const handleTestBrowserReminder = async () => {
    playReminderChime();
    const perm = await requestBrowserNotificationPermission();
    const sent = await showBrowserNotification(
      "Daybook Reminder Test",
      "Your scheduled alerts, sound chime, and reminders are working."
    );
    if (sent) {
      setPermMessage("Notification sent and chime played.");
    } else if (perm === "denied") {
      setPermMessage("Browser popups are blocked, so Daybook will play a chime and show an on-page banner.");
    } else {
      setPermMessage("Played chime and verified on-page alert banner.");
    }
    onFeedback("Test reminder chime and banner triggered.");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Email & Phone Text Reminder Settings */}
      <section
        aria-label="Email and Phone Text Reminder Settings"
        className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 md:p-6 space-y-6"
      >
        <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
            Reminder Delivery &amp; Notifications
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Choose how Daybook reminds you — via Email, Phone Text (SMS), or On-Screen Alert.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="settings-email"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
            >
              Email Address
            </label>
            <input
              id="settings-email"
              type="email"
              value={prefs.emailAddress}
              onChange={(e) => onUpdatePrefs({ emailAddress: e.target.value })}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-[44px]"
            />
          </div>

          <div>
            <label
              htmlFor="settings-phone"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
            >
              Phone Number (for SMS Text)
            </label>
            <input
              id="settings-phone"
              type="tel"
              value={prefs.phoneNumber}
              onChange={(e) => onUpdatePrefs({ phoneNumber: e.target.value })}
              placeholder="+1 555 234 5678"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-[44px]"
            />
          </div>

          <div>
            <label
              htmlFor="settings-channel"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
            >
              Default Channel for New Tasks
            </label>
            <select
              id="settings-channel"
              value={prefs.defaultReminderChannel}
              onChange={(e) =>
                onUpdatePrefs({ defaultReminderChannel: e.target.value as ReminderChannel })
              }
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-[44px]"
            >
              {(Object.keys(REMINDER_CHANNEL_LABELS) as ReminderChannel[]).map((ch) => (
                <option key={ch} value={ch}>
                  {REMINDER_CHANNEL_LABELS[ch]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="settings-offset"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
            >
              Default Reminder Timing
            </label>
            <select
              id="settings-offset"
              value={prefs.defaultReminderOffsetMinutes}
              onChange={(e) =>
                onUpdatePrefs({ defaultReminderOffsetMinutes: Number(e.target.value) })
              }
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-[44px]"
            >
              <option value={0}>At the exact time</option>
              <option value={15}>15 minutes before</option>
              <option value={30}>30 minutes before</option>
              <option value={60}>1 hour before</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => void handleTestBrowserReminder()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-medium hover:bg-slate-800 dark:hover:bg-white min-h-[42px] whitespace-nowrap"
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
            <span>Test Alert &amp; Chime</span>
          </button>
          {permMessage && (
            <span className="text-xs text-slate-600 dark:text-slate-300">{permMessage}</span>
          )}
        </div>

        {/* Scheduled Reminders Queue */}
        <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Active Task Reminders ({activeReminders.length})
          </h3>
          {activeReminders.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No active reminders right now. Add a task with a reminder channel to see it here.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {activeReminders.map((task) => {
                const meta = PRIORITY_META[task.priority];
                return (
                  <li
                    key={task.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className={`w-2.5 h-2.5 rounded-full ${meta.dotClass}`} />
                        <span className={`font-semibold ${meta.textClass}`}>{meta.label}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {formatHumanDate(task.date)} at{" "}
                          {formatTimeDisplay(task.time, prefs.use24HourClock)}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {REMINDER_CHANNEL_LABELS[task.reminderChannel]}
                          {task.time ? ` (Alerts ${formatReminderTriggerLabel(task, prefs.use24HourClock)})` : ""}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                        {task.title}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={buildMailtoHref(task, prefs)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Email</span>
                      </a>
                      <a
                        href={buildSmsHref(task, prefs)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Text</span>
                      </a>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Right: Cross-Generational Comfort & Onboarding Controls */}
      <aside
        aria-label="Comfort and Accessibility Preferences"
        className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 md:p-6 space-y-5"
      >
        <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
            Accessibility &amp; Comfort
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Tailor text size, voice readback, and theme for effortless daily use.
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">
            Display Comfort Mode
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "large", label: "Large & Clear" },
                { id: "balanced", label: "Balanced" },
                { id: "compact", label: "Compact" },
              ] as Array<{ id: ComfortMode; label: string }>
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => onUpdatePrefs({ comfortMode: mode.id })}
                className={`py-2.5 px-2 rounded-lg border text-xs font-medium min-h-[42px] whitespace-nowrap ${
                  prefs.comfortMode === mode.id
                    ? "bg-blue-50 dark:bg-blue-950/60 border-blue-600 text-blue-800 dark:text-blue-300"
                    : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 py-2 border-t border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Speak Voice Confirmations
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Reads back added or completed tasks aloud
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.voiceReadback}
            onClick={() => {
              const next = !prefs.voiceReadback;
              onUpdatePrefs({ voiceReadback: next });
              if (next) speakText("Voice readback is now on.");
            }}
            className={`px-3.5 py-2 rounded-lg border text-xs font-medium min-h-[38px] whitespace-nowrap ${
              prefs.voiceReadback
                ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600 text-emerald-800 dark:text-emerald-300"
                : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              {prefs.voiceReadback ? "On" : "Off"}
            </span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 py-2 border-t border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Color Theme
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between Paper Light and Evening Dark
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpdatePrefs({ darkMode: !prefs.darkMode })}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px] whitespace-nowrap"
          >
            {prefs.darkMode ? "Switch to Light" : "Switch to Dark"}
          </button>
        </div>

      </aside>
    </div>
  );
};
